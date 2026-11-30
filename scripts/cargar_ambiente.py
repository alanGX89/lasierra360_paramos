"""Valida una capa preparada; --publicar transfiere y registra SOLO esa capa por SSH.

No guarda contraseñas. OpenSSH usa la clave configurada o solicita la contraseña.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tarfile
import tempfile
import uuid


REMOTE = r'''
import datetime, fcntl, hashlib, json, os, shutil, tarfile, tempfile, urllib.error, urllib.request
from pathlib import Path
config = CONFIG_PLACEHOLDER
archive = Path(config['archive'])
volume = Path(config['volume'])
registry = volume/'registro.json'
with archive.open('rb') as stream:
 assert hashlib.file_digest(stream, 'sha256').hexdigest() == config['sha256'], 'Transferencia incompleta'
try:
 volume.mkdir(parents=True, exist_ok=True)
 with (volume/'.registro.lock').open('a') as lock:
  fcntl.flock(lock, fcntl.LOCK_EX)
  # Primera publicación en este volumen: aún no existe registro.json.
  original = registry.read_bytes() if registry.exists() else b'[]'
  entries = json.loads(original)
  with tarfile.open(archive, 'r:gz') as tar, tempfile.TemporaryDirectory(prefix='.ambiente-', dir=volume) as staging:
   members = tar.getmembers()
   metadata = [m for m in members if m.name == 'capa.json']
   assert len(metadata) == 1 and metadata[0].isfile() and metadata[0].size < 65536
   entry = json.load(tar.extractfile(metadata[0]))
   assert entry == config['entry'], 'Metadatos inesperados'
   name = entry['nombre']
   assert not (volume/name).exists(), 'La carpeta ya existe; no se sobrescribe'
   assert not any(e.get('nombre') == name or (e.get('tema') == entry['tema'] and e.get('lote') == entry['lote']) for e in entries), 'El lote ya tiene una capa registrada'
   staging = Path(staging)
   count = 0
   for member in members:
    if member.name == 'capa.json': continue
    parts = Path(member.name).parts
    assert member.isfile() and len(parts) == 4 and parts[0] == name
    assert all(p.isdigit() for p in parts[1:3]) and parts[3].endswith('.png') and parts[3][:-4].isdigit()
    assert 14 <= int(parts[1]) <= 21
    assert 0 <= int(parts[2]) < 2**int(parts[1]) and 0 <= int(parts[3][:-4]) < 2**int(parts[1])
    target = staging.joinpath(*parts)
    assert not target.exists(), 'Tesela repetida'
    target.parent.mkdir(parents=True, exist_ok=True)
    with tar.extractfile(member) as src, target.open('xb') as dst:
     shutil.copyfileobj(src, dst)
    assert target.read_bytes()[:8] == b'\x89PNG\r\n\x1a\n'
    count += 1
   assert count == config['count'] and count > 0
   backup = Path('/root/backups')/('ambiente-'+name+'-'+datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ'))
   backup.mkdir(parents=True)
   (backup/'registro.json').write_bytes(original)
   os.replace(staging/name, volume/name)
   sample = max((volume/name).glob('*/*/*.png'), key=lambda p:p.stat().st_size)
   sample_url = 'http://127.0.0.1:'+str(config['puerto'])+'/tiles/'+sample.relative_to(volume).as_posix()
   try:
    with urllib.request.urlopen(sample_url, timeout=20) as response:
     assert response.read() == sample.read_bytes()
   except urllib.error.HTTPError as http_err:
    # Algunos despliegues (AgroParamo) exigen sesión para /tiles/*: un 401 aquí
    # confirma que la app está viva y la protección activa, no un error real.
    if http_err.code != 401:
     raise
   entry['creado_en'] = datetime.datetime.now(datetime.timezone.utc).isoformat()
   if entry.get('tema') == 'ortofoto':
    position = next((i for i, e in enumerate(entries) if e.get('tema') == 'mapa-de-ambientes'), len(entries))
    entries.insert(position, entry)
   else:
    entries.append(entry)
   pending = volume/('.registro-'+name+'.tmp')
   pending.write_text(json.dumps(entries, ensure_ascii=False, indent=2), encoding='utf-8')
   actual = registry.read_bytes() if registry.exists() else b'[]'
   assert actual == original, 'El registro cambió; reintentar tras revisar'
   os.replace(pending, registry)
   print(json.dumps(dict(resultado='publicado', capa=name, teselas=count, respaldo=str(backup)), ensure_ascii=False))
finally:
 archive.unlink(missing_ok=True)
'''


def validar(carpeta, tema='mapa-de-ambientes'):
    entry = json.loads((carpeta/'capa.json').read_text(encoding='utf-8'))
    name = entry['nombre']
    prefixes = {'mapa-de-ambientes': 'ambientes', 'ortofoto': 'ortofoto', 'ndvi': 'ndvi'}
    prefix = prefixes[tema]
    if not re.fullmatch(prefix + r'-[a-z0-9]+(?:-[a-z0-9]+)*-z21', name):
        raise ValueError('Nombre de capa inválido o zoom distinto de 21.')
    if entry['minZoom'] != 14 or entry['maxZoom'] != 21 or entry.get('tema') != tema:
        raise ValueError('Tema o rango de zoom inesperado.')
    if entry['url'] != f'/tiles/{name}/{{z}}/{{x}}/{{y}}.png' or entry.get('seleccionable') is not True or entry.get('visiblePorDefecto') is not False:
        raise ValueError('Configuración del selector inesperada.')
    b = entry['bounds']
    if not (-180 <= b['west'] < b['east'] <= 180 and -90 <= b['south'] < b['north'] <= 90):
        raise ValueError('Límites geográficos inválidos.')
    tiles = sorted((carpeta/name).glob('*/*/*.png'))
    if not tiles or {int(p.relative_to(carpeta/name).parts[0]) for p in tiles} != set(range(14,22)):
        raise ValueError('Faltan niveles de zoom de la pirámide.')
    for p in tiles:
        z, x, y = p.relative_to(carpeta/name).parts
        if not (x.isdigit() and y[:-4].isdigit() and 0 <= int(x) < 2**int(z) and 0 <= int(y[:-4]) < 2**int(z)):
            raise ValueError(f'Coordenadas de tesela inválidas: {p}')
        with p.open('rb') as f:
            header = f.read(24)
        if len(header) != 24 or header[:8] != b'\x89PNG\r\n\x1a\n' or header[16:24] != (256).to_bytes(4,'big')*2:
            raise ValueError(f'Cabecera PNG inválida: {p}')
    return entry, tiles


PROYECTOS = {
    'lasierra360': dict(volume='/var/lib/docker/volumes/lasierra360-rasters/_data/tiles', puerto=3012),
    'agroparamo':  dict(volume='/var/lib/docker/volumes/agroparamo_cartography/_data/tiles', puerto=3018),
}


def main(tema='mapa-de-ambientes'):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('carpeta', type=Path)
    parser.add_argument('--proyecto', choices=sorted(PROYECTOS), default='lasierra360',
                         help='A qué despliegue se publica: cada uno tiene su propio volumen Docker y puerto.')
    parser.add_argument('--servidor', default='root@76.13.233.243')
    parser.add_argument('--publicar', action='store_true', help='Transferir y registrar la capa validada.')
    parser.add_argument('--known-hosts', type=Path, help='Archivo de claves SSH de host verificadas, opcional.')
    args = parser.parse_args()
    if not re.fullmatch(r'[a-zA-Z0-9_.-]+@[a-zA-Z0-9_.-]+', args.servidor):
        parser.error('Usa un servidor con formato usuario@host.')
    entry, tiles = validar(args.carpeta, tema)
    print(json.dumps(dict(capa=entry['nombre'], lote=entry['lote'], teselas=len(tiles),
                         bytes=sum(p.stat().st_size for p in tiles), publicar=args.publicar,
                         proyecto=args.proyecto), ensure_ascii=False), flush=True)
    if not args.publicar:
        print('Validación local terminada. No se ha conectado al servidor ni publicado nada.')
        return
    with tempfile.TemporaryDirectory(prefix='ambiente-envio-') as temporary:
        archive = Path(temporary)/'capa.tar.gz'
        with tarfile.open(archive, 'w:gz') as tar:
            tar.add(args.carpeta/'capa.json', arcname='capa.json')
            for p in tiles:
                tar.add(p, arcname=p.relative_to(args.carpeta).as_posix())
        remote_path = '/tmp/ambiente-'+uuid.uuid4().hex+'.tar.gz'
        ssh_options = ['-o', 'StrictHostKeyChecking=yes']
        if args.known_hosts:
            if not args.known_hosts.is_file():
                raise ValueError('No existe el archivo known_hosts indicado.')
            ssh_options += ['-o', 'UserKnownHostsFile='+str(args.known_hosts.resolve())]
        subprocess.run(['scp', *ssh_options, str(archive), args.servidor+':'+remote_path], check=True)
        with archive.open('rb') as stream:
            checksum = hashlib.file_digest(stream, 'sha256').hexdigest()
        destino = PROYECTOS[args.proyecto]
        config = dict(archive=remote_path, sha256=checksum, entry=entry, count=len(tiles),
                      volume=destino['volume'], puerto=destino['puerto'])
        code = REMOTE.replace('CONFIG_PLACEHOLDER', repr(config))
        subprocess.run(['ssh', *ssh_options, args.servidor, 'python3 -'], input=code.encode('utf-8'), check=True)


if __name__ == '__main__':
    main()

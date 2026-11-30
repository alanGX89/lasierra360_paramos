"""Prepara un paquete validado para transporte SFTP. No conecta ni publica.

Usa el mismo publicador remoto que cargar_ortofoto.py; permite reutilizar una
sesión SSH/SFTP al cargar muchos lotes sin almacenar contraseñas.
"""
import argparse
import hashlib
import json
from pathlib import Path
import tarfile
import uuid

from cargar_ambiente import REMOTE, validar


def main(tema='ortofoto'):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('carpeta', type=Path)
    parser.add_argument('salida', type=Path)
    args = parser.parse_args()
    entry, tiles = validar(args.carpeta, tema=tema)
    if args.salida.exists():
        parser.error('La carpeta de paquete debe ser nueva.')
    args.salida.mkdir(parents=True)
    archive = args.salida/'capa.tar.gz'
    with tarfile.open(archive, 'w:gz') as tar:
        tar.add(args.carpeta/'capa.json', arcname='capa.json')
        for p in tiles:
            tar.add(p, arcname=p.relative_to(args.carpeta).as_posix())
    with archive.open('rb') as stream:
        checksum = hashlib.file_digest(stream, 'sha256').hexdigest()
    remote_prefix = '/tmp/ortofoto-'+uuid.uuid4().hex
    config = dict(archive=remote_prefix+'.tar.gz', sha256=checksum,
                  entry=entry, count=len(tiles))
    script = args.salida/'publicar.py'
    script.write_text(REMOTE.replace('CONFIG_PLACEHOLDER', repr(config)), encoding='utf-8')
    package = dict(capa=entry['nombre'], archivo=entry['archivo_origen'],
                   teselas=len(tiles), bytes=sum(p.stat().st_size for p in tiles),
                   archivo_local=str(archive.resolve()), archivo_remoto=config['archive'],
                   script_local=str(script.resolve()), script_remoto=remote_prefix+'.py',
                   sha256=checksum)
    # Este marcador solo se escribe cuando el paquete completo está preparado.
    (args.salida/'paquete.json').write_text(json.dumps(package,indent=2),encoding='utf-8')
    print(json.dumps(package), flush=True)


if __name__ == '__main__':
    main()

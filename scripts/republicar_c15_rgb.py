"""Republica exclusivamente C15N/C15P desde un paquete con hashes verificados.

Ejecutar en el servidor: python3 republicar_c15_rgb.py paquete.tar.gz
Conserva las carpetas anteriores y el registro como respaldo. Publica nuevas
direcciones de teselas para evitar respuestas antiguas almacenadas en cache.
"""
import copy
import datetime
import fcntl
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tarfile
import uuid


def digest(data):
    return hashlib.sha256(data).hexdigest()


def main():
    root = Path('/var/lib/docker/volumes/lasierra360-rasters/_data/tiles')
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    backup = Path('/root/backups') / ('republicacion-c15-rgb-' + stamp)
    backup.mkdir()
    with (root / '.registro.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        original = (root / 'registro.json').read_bytes()
        registry = json.loads(original)
        revised = copy.deepcopy(registry)
        (backup / 'registro.json').write_bytes(original)
        report = dict(fecha=stamp, respaldo=str(backup), capas=[])
        with tarfile.open(sys.argv[1], 'r:gz') as archive:
            config = json.load(archive.extractfile('manifiesto.json'))
            expected = {'ortofoto-analisis-de-cultivo-rgb-c15n-z21',
                        'ortofoto-analisis-de-cultivo-rgb-c15p-z21'}
            assert set(config) == expected
            for name, files in config.items():
                entries = [entry for entry in revised if entry['nombre'] == name]
                assert len(entries) == 1
                entry = entries[0]
                assert entry['categoria'] == 'analisis de cultivo rgb'
                assert len(files) > 0
                folder = name + '-rev-' + stamp
                target = root / folder
                target.mkdir()
                same = 0
                for relative, checksum in files.items():
                    parts = relative.split('/')
                    assert len(parts) == 3 and parts[0].isdigit() and parts[1].isdigit()
                    assert parts[2].endswith('.png') and parts[2][:-4].isdigit()
                    assert 14 <= int(parts[0]) <= 21
                    data = archive.extractfile(name + '/' + relative).read()
                    assert digest(data) == checksum
                    assert data[:8] == b'\x89PNG\r\n\x1a\n'
                    old = root / name / relative
                    same += old.exists() and digest(old.read_bytes()) == checksum
                    output = target / relative
                    output.parent.mkdir(parents=True, exist_ok=True)
                    output.write_bytes(data)
                assert {p.split('/')[0] for p in files} == {str(z) for z in range(14, 22)}
                old_url = entry['url']
                entry['url'] = '/tiles/' + folder + '/{z}/{x}/{y}.png'
                report['capas'].append(dict(nombre=name, teselas=len(files),
                    coincidentes_anteriores=same, url_anterior=old_url,
                    url_nueva=entry['url'], http_publico=[]))
        assert len(registry) == len(revised)
        assert [e for e in registry if e['nombre'] not in expected] == [e for e in revised if e['nombre'] not in expected]
        assert (root / 'registro.json').read_bytes() == original
        temporary = root / ('registro-' + uuid.uuid4().hex + '.tmp')
        temporary.write_text(json.dumps(revised, ensure_ascii=False, indent=2), encoding='utf-8')
        os.replace(temporary, root / 'registro.json')
        try:
            for layer in report['capas']:
                files = config[layer['nombre']]
                for zoom in range(14, 22):
                    candidates = [p for p in files if p.startswith(str(zoom) + '/')]
                    folder = layer['url_nueva'].split('/')[2]
                    sample = max(candidates, key=lambda p: (root / folder / p).stat().st_size)
                    url = 'https://lasierra360.hswaretecnologia.com/tiles/' + folder + '/' + sample
                    data = subprocess.check_output(['curl', '--fail', '--silent', '--show-error', '--retry', '2', '--max-time', '30', url])
                    assert digest(data) == files[sample], url
                    layer['http_publico'].append(dict(zoom=zoom, url=url, sha256=digest(data)))
        except BaseException:
            temporary.write_bytes(original)
            os.replace(temporary, root / 'registro.json')
            raise
        report['total_registro'] = len(revised)
        report['otras_capas_sin_cambios'] = len(revised) - 2
        (backup / 'verificacion.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
        print(json.dumps(report), flush=True)


if __name__ == '__main__':
    main()

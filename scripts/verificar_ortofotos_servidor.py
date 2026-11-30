"""Comprueba en el servidor una tanda publicada, conservando el registro anterior.

No modifica teselas ni registro. Escribe evidencias HTTP por SHA-256.
"""
import argparse
import datetime
import hashlib
import json
from pathlib import Path
import subprocess


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest', type=Path, required=True)
    parser.add_argument('--respaldo', type=Path, required=True)
    parser.add_argument('--salida', type=Path, required=True)
    parser.add_argument('--final', action='store_true')
    parser.add_argument('--tema', choices=('ortofoto', 'ndvi'), default='ortofoto')
    parser.add_argument('--capa', help='Comprobacion incremental de una sola capa; omitir en la revision final.')
    parser.add_argument('--categoria', help='Categoria de interfaz esperada, si la tanda utiliza una.')
    args = parser.parse_args()
    volume = Path('/var/lib/docker/volumes/lasierra360-rasters/_data/tiles')
    original = json.loads(args.respaldo.read_text())
    registry_bytes = (volume/'registro.json').read_bytes()
    registry = json.loads(registry_bytes)
    manifest = json.loads(args.manifest.read_text())
    expected = {item['capa']: item for item in manifest}
    assert len(expected) == len(manifest), 'Manifiesto duplicado'
    assert [e for e in registry if e.get('nombre') not in expected] == original, 'Cambios en las capas anteriores'
    assert not any(e.get('nombre') in expected for e in original), 'La tanda ya estaba registrada'
    entries = {e['nombre']: e for e in registry if e.get('nombre') in expected}
    assert len(entries) == len(registry)-len(original), 'Registro duplicado'
    report = json.loads(args.salida.read_text()) if args.salida.exists() else {}
    assert set(report) <= set(entries), 'Evidencias sin registro'
    for name, entry in entries.items():
        if args.capa and name != args.capa:
            continue
        item = expected[name]
        assert entry['tema'] == args.tema and entry['bloque'] == item['bloque']
        assert entry['lote'] == item['lote'] and entry['archivo_origen'] == item.get('archivo_origen', item['archivo'])
        if args.categoria:
            assert entry.get('categoria') == args.categoria
            assert entry.get('lote_origen') == item['lote_origen']
        assert entry['seleccionable'] is True and entry['visiblePorDefecto'] is False
        assert entry['minZoom'] == 14 and entry['maxZoom'] == 21
        tiles = list((volume/name).glob('*/*/*.png'))
        assert {int(p.relative_to(volume/name).parts[0]) for p in tiles} == set(range(14, 22))
        count, size = len(tiles), sum(p.stat().st_size for p in tiles)
        if name in report:
            assert (count, size) == (report[name]['teselas'], report[name]['bytes'])
            continue
        checks = []
        for zoom in range(14, 22):
            sample = max((volume/name/str(zoom)).glob('*/*.png'), key=lambda p: p.stat().st_size)
            url = 'https://lasierra360.hswaretecnologia.com/tiles/'+sample.relative_to(volume).as_posix()
            data = subprocess.run(['curl', '--fail', '--silent', '--show-error', '--retry', '2',
                                   '--max-time', '30', url], check=True, capture_output=True).stdout
            digest = hashlib.sha256(sample.read_bytes()).hexdigest()
            assert hashlib.sha256(data).hexdigest() == digest, 'Respuesta publica diferente: '+url
            checks.append(dict(zoom=zoom, url=url, sha256=digest))
        report[name] = dict(bloque=entry['bloque'], lote=entry['lote'], archivo=entry['archivo_origen'],
                            teselas=count, bytes=size, bounds=entry['bounds'], creado_en=entry['creado_en'],
                            verificado_en=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                            http_publico=checks)
        if args.categoria:
            report[name].update(categoria=entry['categoria'], lote_origen=entry['lote_origen'])
        args.salida.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    assert (volume/'registro.json').read_bytes() == registry_bytes, 'El registro cambio durante la comprobacion'
    if args.final:
        assert len(report) == len(expected), 'Faltan ortofotos'
    print(json.dumps(dict(verificados=len(report), total=len(expected), registro=len(registry),
                          teselas=sum(e['teselas'] for e in report.values()),
                          bytes=sum(e['bytes'] for e in report.values()), anteriores_intactas=len(original))))


if __name__ == '__main__':
    main()

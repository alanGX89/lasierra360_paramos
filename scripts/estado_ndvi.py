"""Consulta paquetes listos y actualiza el inventario desde evidencias publicas."""
import argparse
import json
from pathlib import Path
import re


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest', type=Path, required=True)
    parser.add_argument('--report', type=Path, required=True)
    parser.add_argument('--preparados', type=Path, required=True)
    parser.add_argument('--paquetes', type=Path, required=True)
    parser.add_argument('--lista', type=Path, required=True)
    parser.add_argument('--actualizar', action='store_true')
    args = parser.parse_args()
    manifest = json.loads(args.manifest.read_text(encoding='utf-8'))
    expected = {e['capa']: e for e in manifest}
    report = json.loads(args.report.read_text(encoding='utf-8')) if args.report.exists() else {}
    assert len(expected) == len(manifest) and set(report) <= set(expected)
    ready = []
    for name, item in expected.items():
        assert re.fullmatch(r'ndvi-[a-z0-9]+(?:-[a-z0-9]+)*-z21', name)
        if name in report:
            e = report[name]
            local = json.loads((args.preparados/name/'proceso.json').read_text(encoding='utf-8'))
            assert e['archivo'] == item['archivo_origen'] and e['bloque'] == item['bloque']
            assert (e['teselas'], e['bytes']) == (local['resultado']['teselas'], local['resultado']['bytes'])
            assert {c['zoom'] for c in e['http_publico']} == set(range(14, 22)) and len(e['http_publico']) == 8
            continue
        path = args.paquetes/name/'paquete.json'
        if not path.exists():
            continue
        package = json.loads(path.read_text(encoding='utf-8'))
        assert package['capa'] == name and package['archivo'] == item['archivo_origen']
        assert re.fullmatch(r'/tmp/ortofoto-[0-9a-f]{32}\.tar\.gz', package['archivo_remoto'])
        assert package['script_remoto'] == package['archivo_remoto'][:-7]+'.py'
        for field, filename in [('archivo_local', 'capa.tar.gz'), ('script_local', 'publicar.py')]:
            target = (args.paquetes/name/filename).resolve()
            assert Path(package[field]).resolve() == target and target.is_file()
        ready.append(package)
    if args.actualizar:
        lines = ['# NDVI Rio Verde', '', 'Origen: `F:\\NDVI RIO VERDE`.', '',
                 'Una capa por mapa NDVI RGB, sin duplicar A2N. Orden: menor a mayor peso.', '',
                 '| Nº | Lote | Archivo | MB de origen | Estado |', '|---:|---|---|---:|---|']
        for e in manifest:
            status = 'Cargado y verificado' if e['capa'] in report else 'Pendiente'
            lines.append(f"| {e['numero']} | {e['lote']} | {e['archivo']} | {e['bytes']/1e6:.2f} | {status} |")
        lines += ['', f'Total: **{len(manifest)} mapas**, **{sum(e["bytes"] for e in manifest)/1e9:.3f} GB de origen**.',
                  f'Cargados: **{len(report)}**. Pendientes: **{len(manifest)-len(report)}**.', '',
                  'Se excluyen los RGB de fotografía, el TIFF numérico `.data` y la copia de A2N con píxeles y georreferenciación idénticos.',
                  'Ver [duplicados comprobados](DUPLICADOS.json) y [evidencias públicas](VERIFICACION.json).', '']
        args.lista.write_text('\n'.join(lines), encoding='utf-8')
    print(json.dumps(dict(total=len(manifest), verificados=len(report),
                          teselas=sum(e['teselas'] for e in report.values()),
                          bytes=sum(e['bytes'] for e in report.values()), listos=ready)))


if __name__ == '__main__':
    main()

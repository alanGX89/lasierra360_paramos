"""Cola RGB: valida evidencias, lista pendientes y limpia solo transporte verificado."""
import argparse
import json
from pathlib import Path
import re

from preparar_cola_cultivo_rgb import carpeta_preparada


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest', type=Path, required=True)
    parser.add_argument('--inventario', type=Path, required=True)
    parser.add_argument('--report', type=Path, required=True)
    parser.add_argument('--preparados', type=Path, required=True)
    parser.add_argument('--paquetes', type=Path, required=True)
    parser.add_argument('--lista', type=Path, required=True)
    parser.add_argument('--actualizar', action='store_true')
    args = parser.parse_args()
    manifest = json.loads(args.manifest.read_text(encoding='utf-8'))
    expected = {e['capa']: e for e in manifest}
    inventory = json.loads(args.inventario.read_text(encoding='utf-8'))
    report = json.loads(args.report.read_text(encoding='utf-8')) if args.report.exists() else {}
    assert len(expected) == len(manifest) and set(report) <= set(expected)
    ready = []
    root = args.paquetes.resolve()
    for name, item in expected.items():
        assert re.fullmatch(r'ortofoto-analisis-de-cultivo-rgb-[a-z0-9]+(?:-[a-z0-9]+)*-z21', name)
        if name in report:
            evidence = report[name]
            process = json.loads((carpeta_preparada(item, args.preparados)/'proceso.json').read_text(encoding='utf-8'))
            assert evidence['archivo'] == item['archivo_origen'] and evidence['lote_origen'] == item['lote_origen']
            assert evidence['categoria'] == 'analisis de cultivo rgb'
            assert (evidence['teselas'], evidence['bytes']) == (process['resultado']['teselas'], process['resultado']['bytes'])
            assert len(evidence['http_publico']) == 8 and {e['zoom'] for e in evidence['http_publico']} == set(range(14, 22))
            if args.actualizar:
                for filename in ('capa.tar.gz', 'publicar.py'):
                    target = (root/name/filename).resolve()
                    assert target.is_relative_to(root)
                    target.unlink(missing_ok=True)
            continue
        metadata = root/name/'paquete.json'
        if not metadata.exists():
            continue
        package = json.loads(metadata.read_text(encoding='utf-8'))
        assert package['capa'] == name and package['archivo'] == item['archivo_origen']
        assert re.fullmatch(r'/tmp/ortofoto-[0-9a-f]{32}\.tar\.gz', package['archivo_remoto'])
        assert package['script_remoto'] == package['archivo_remoto'][:-7]+'.py'
        for field, filename in [('archivo_local', 'capa.tar.gz'), ('script_local', 'publicar.py')]:
            target = (root/name/filename).resolve()
            assert Path(package[field]).resolve() == target and target.is_relative_to(root) and target.is_file()
        ready.append(package)
    if args.actualizar:
        by_file = {e['archivo']: e for e in manifest}
        lines = ['# Analisis de cultivo RGB — Rio Verde', '', 'Origen: `F:\\NDVI RIO VERDE`.', '',
                 'Seleccion: nombres LOTE*.rgb.tif; no incluye archivos NDVI. Orden del TIFF mas liviano al mas pesado.', '',
                 '| N | Archivo | MB de origen | Estado |', '|---:|---|---:|---|']
        for i, item in enumerate(inventory, 1):
            filename = item['archivo']
            if filename == 'LOTE  A2N/LOTE A2N.rgb.tif':
                status = 'Cargado y verificado (A2N anterior)'
            elif filename == 'LOTE A2N/LOTE A2N RECORTADO.rgb.tif':
                status = 'Excluido: copia de A2N con pixeles y georreferenciacion identicos'
            else:
                entry = by_file[filename]
                status = 'Cargado y verificado' if entry['capa'] in report else 'Pendiente'
            lines.append(f"| {i} | {filename} | {item['bytes']/1e6:.2f} | {status} |")
        lines += ['', f'70 archivos distintos; **{1+len(report)} cargados y verificados**, **{len(manifest)-len(report)} pendientes**.',
                  'Una copia A2N excluida. Las dos variantes B20 se conservan por su diferente geometria.',
                  'A16P conserva el nombre original B16P en archivo_origen; se identifico A16P por carpeta y coincidencia geometrica con su NDVI.', '',
                  'Ver [manifiesto de la tanda](MANIFIESTO_CARGA_RGB.json) y [evidencias publicas](VERIFICACION_CARGA_RGB.json).', '']
        args.lista.write_text('\n'.join(lines), encoding='utf-8')
    print(json.dumps(dict(total=len(manifest), verificados=len(report), categoria_total=1+len(report),
                          teselas=sum(e['teselas'] for e in report.values()),
                          bytes=sum(e['bytes'] for e in report.values()), listos=ready)))


if __name__ == '__main__':
    main()

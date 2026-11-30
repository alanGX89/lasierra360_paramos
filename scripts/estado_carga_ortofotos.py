"""Estado de una cola local de paquetes; actualiza inventario desde pruebas públicas.

No conecta ni publica. La limpieza opcional elimina solo los dos archivos de
transporte creados por empaquetar_ortofoto.py, tras su verificación pública.
Conserva las teselas, los originales y los metadatos del paquete.
"""
import argparse
import json
from pathlib import Path
import re
import subprocess
import sys


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest', type=Path, required=True)
    parser.add_argument('--report', type=Path, required=True)
    parser.add_argument('--paquetes', type=Path, required=True)
    parser.add_argument('--origen', type=Path, required=True)
    parser.add_argument('--lista', type=Path, required=True)
    parser.add_argument('--actualizar', action='store_true')
    args = parser.parse_args()
    manifest = json.loads(args.manifest.read_text(encoding='utf-8'))
    expected = {e['capa']: e for e in manifest}
    assert len(expected) == len(manifest)
    report = json.loads(args.report.read_text(encoding='utf-8')) if args.report.exists() else {}
    assert set(report) <= set(expected)
    ready = []
    root = args.paquetes.resolve()
    for name, item in expected.items():
        assert re.fullmatch(r'ortofoto-[a-z0-9]+(?:-[a-z0-9]+)*-z21', name)
        if name in report:
            evidence = report[name]
            assert evidence['archivo'] == item['archivo'] and evidence['bloque'] == item['bloque']
            assert len(evidence['http_publico']) == 8
            assert {v['zoom'] for v in evidence['http_publico']} == set(range(14,22))
            if args.actualizar:
                # Archivos propios de transporte, con destino absoluto comprobado.
                for filename in ('capa.tar.gz', 'publicar.py'):
                    target = root/name/filename
                    assert target.resolve().is_relative_to(root)
                    target.unlink(missing_ok=True)
            continue
        metadata = root/name/'paquete.json'
        if not metadata.is_file():
            continue
        package = json.loads(metadata.read_text(encoding='utf-8'))
        assert package['capa'] == name and package['archivo'] == item['archivo']
        assert re.fullmatch(r'/tmp/ortofoto-[0-9a-f]{32}\.tar\.gz', package['archivo_remoto'])
        assert package['script_remoto'] == package['archivo_remoto'][:-7]+'.py'
        assert Path(package['archivo_local']).resolve() == root/name/'capa.tar.gz'
        assert Path(package['script_local']).resolve() == root/name/'publicar.py'
        assert Path(package['archivo_local']).is_file() and Path(package['script_local']).is_file()
        ready.append(package)
    if args.actualizar:
        command = [sys.executable, str(Path(__file__).with_name('listar_ortofotos.py')),
                   str(args.origen), '--salida', str(args.lista)]
        for item in report.values():
            command.extend(['--cargado', item['archivo']])
        subprocess.run(command, check=True, stdout=subprocess.DEVNULL)
    print(json.dumps(dict(total=len(expected), verificados=len(report),
                          bytes=sum(v['bytes'] for v in report.values()),
                          teselas=sum(v['teselas'] for v in report.values()),
                          listos=ready)), flush=True)


if __name__ == '__main__':
    main()

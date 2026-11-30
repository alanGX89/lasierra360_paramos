"""Prepara y empaqueta secuencialmente el manifiesto NDVI, sin publicar."""
import argparse
import json
from pathlib import Path
import subprocess
import sys


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest', type=Path, required=True)
    parser.add_argument('--origen', type=Path, required=True)
    parser.add_argument('--preparados', type=Path, required=True)
    parser.add_argument('--paquetes', type=Path, required=True)
    args = parser.parse_args()
    scripts = Path(__file__).parent
    for item in json.loads(args.manifest.read_text(encoding='utf-8')):
        name = item['capa']
        prepared, package = args.preparados/name, args.paquetes/name
        print('PREPARANDO '+name, flush=True)
        if not (prepared/'proceso.json').exists():
            subprocess.run([sys.executable, str(scripts/'preparar_ndvi.py'),
                            str(args.origen/item['archivo']), str(prepared), '--lote', item['lote'],
                            '--bloque', item['bloque']], check=True)
        if not (package/'paquete.json').exists():
            subprocess.run([sys.executable, str(scripts/'empaquetar_ndvi.py'), str(prepared), str(package)], check=True)
        print('LISTO '+name, flush=True)
    print('COLA_COMPLETA', flush=True)


if __name__ == '__main__':
    main()

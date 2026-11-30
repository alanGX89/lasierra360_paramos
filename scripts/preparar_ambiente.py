"""Convierte UN TIFF a zoom 21 usando una copia temporal local. No publica nada."""
import argparse
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('origen', type=Path)
    parser.add_argument('salida', type=Path)
    parser.add_argument('--lote')
    args = parser.parse_args()
    if not args.origen.is_file() or args.origen.suffix.lower() not in ('.tif', '.tiff'):
        parser.error('Selecciona un solo archivo TIFF existente.')
    if args.salida.exists():
        parser.error('La carpeta de salida debe ser nueva.')
    # Comprobar dependencias antes de copiar un TIFF potencialmente grande.
    from osgeo import gdal
    import numpy
    from osgeo_utils import gdal2tiles
    with tempfile.TemporaryDirectory(prefix='ambiente-origen-') as temporary:
        cached = Path(temporary)/args.origen.name
        print(f'Copiando temporalmente {args.origen.name} al disco local...', flush=True)
        with args.origen.open('rb') as src, cached.open('wb') as dst:
            shutil.copyfileobj(src, dst, length=16*1024*1024)
        if cached.stat().st_size != args.origen.stat().st_size:
            raise RuntimeError('La copia temporal tiene un tamaño inesperado.')
        command = [sys.executable, str(Path(__file__).with_name('generar_ambientes.py')),
                   str(cached), str(args.salida), '--maxzoom', '21']
        if args.lote:
            command.extend(['--lote', args.lote])
        subprocess.run(command, check=True)
    print('Preparación terminada. El TIFF original se conserva y la copia temporal se eliminó.')


if __name__ == '__main__':
    main()

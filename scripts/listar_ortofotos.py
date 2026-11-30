"""Lista TIFF por tamaño, sin leer píxeles ni incluir sus auxiliares .ovr/.xml."""
import argparse
from pathlib import Path
import re


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('carpeta', type=Path)
    parser.add_argument('--salida', type=Path, required=True)
    parser.add_argument('--cargado', action='append', default=[], help='Nombre de archivo cuya publicación ya fue verificada.')
    args = parser.parse_args()
    if not args.carpeta.is_dir():
        parser.error('No existe la carpeta de origen.')
    files = sorted((p for p in args.carpeta.rglob('*') if p.is_file() and p.suffix.lower() in ('.tif', '.tiff')),
                   key=lambda p: (p.stat().st_size, p.name.lower()))
    loaded = set(args.cargado)
    if loaded - {p.relative_to(args.carpeta).as_posix() for p in files}:
        parser.error('Hay archivos marcados como cargados que no existen en el inventario.')
    blocks = sorted({match.group(1) for p in files
                     if (match := re.match(r'^(ER|[A-EZ])(?=[\d\s-]|$)', p.stem.upper()))})
    lines = [f'# Ortofotos — {args.carpeta.name.title()}', '', f'Origen: `{args.carpeta}`.', '']
    if len(blocks) > 1:
        lines += [f'Esta carpeta contiene imágenes de los bloques **{", ".join(blocks)}**.',
                  'El nombre de la carpeta no reemplaza el bloque identificado por cada archivo.', '']
    lines += [
             'Orden: del TIFF más liviano al más pesado. Tamaños en GB decimales.',
             'Los archivos `.ovr` y `.aux.xml` acompañan al TIFF; no son ortofotos adicionales.', '',
             '| Nº | Archivo | GB de origen | Estado |', '|---:|---|---:|---|']
    for i, p in enumerate(files, 1):
        relative = p.relative_to(args.carpeta).as_posix()
        status = 'Cargado y verificado' if relative in loaded else 'Pendiente'
        lines.append(f'| {i} | {relative} | {p.stat().st_size/1e9:.3f} | {status} |')
    lines += ['', f'Total: **{len(files)} TIFF**, **{sum(p.stat().st_size for p in files)/1e9:.3f} GB de origen**.',
              f'Cargados de esta carpeta: **{len(loaded)}**. Pendientes: **{len(files)-len(loaded)}**.', '',
              'El peso del TIFF no es el peso de las teselas publicadas.',
              'Los nombres compuestos se conservan como una sola imagen; no se dividen ni fusionan lotes automáticamente.', '']
    args.salida.parent.mkdir(parents=True, exist_ok=True)
    args.salida.write_text('\n'.join(lines), encoding='utf-8')
    print(f'Inventario: {len(files)} TIFF; {len(files)-len(loaded)} pendientes. {args.salida}')


if __name__ == '__main__':
    main()

"""Inventario de TIFF por tamaño, sin leer píxeles ni subir datos."""
import argparse
import csv
import io
from pathlib import Path


def inventario(origen):
    return sorted((p for p in origen.iterdir() if p.is_file() and p.suffix.lower() in ('.tif', '.tiff')),
                  key=lambda p: (p.stat().st_size, p.name.casefold()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('origen', type=Path)
    parser.add_argument('--salida', type=Path, default=Path('docs/ambientes'))
    args = parser.parse_args()
    files = inventario(args.origen)
    args.salida.mkdir(parents=True, exist_ok=True)
    text = ['# Inventario de mapas de ambientes', '', f'Carpeta: `{args.origen.resolve()}`', '',
            f'{len(files)} TIFF; {sum(p.stat().st_size for p in files)/1e9:.2f} GB en total (unidades decimales).', '',
            'Ordenados por peso del archivo original. Este peso no predice el peso final de las teselas.', '',
            'Los nombres y tamaños iguales son posibles duplicados; no se ha comparado su contenido.', '',
            '| Orden | Archivo | MB | Observación |', '|---:|---|---:|---|']
    sizes = {}
    for p in files:
        sizes.setdefault(p.stat().st_size, []).append(p.name)
    output = io.StringIO(newline='')
    writer = csv.writer(output)
    writer.writerow(['orden', 'archivo', 'bytes', 'MB_decimal', 'ruta', 'mismo_peso_que'])
    for i, p in enumerate(files, 1):
        size = p.stat().st_size
        matches = [name for name in sizes[size] if name != p.name]
        note = 'Mismo peso: ' + ', '.join(matches) if matches else ''
        text.append(f'| {i} | {p.name.replace("|", "&#124;")} | {size/1e6:.2f} | {note} |')
        writer.writerow([i, p.name, size, f'{size/1e6:.2f}', str(p.resolve()), '; '.join(matches)])
    (args.salida/'LISTA_AMBIENTES.md').write_text('\n'.join(text)+'\n', encoding='utf-8')
    (args.salida/'inventario.csv').write_text(output.getvalue(), encoding='utf-8-sig', newline='')
    print(f'TIFF: {len(files)} | GB: {sum(p.stat().st_size for p in files)/1e9:.2f}')
    print(args.salida/'LISTA_AMBIENTES.md')


if __name__ == '__main__':
    main()

"""Convierte/empaqueta el manifiesto de cultivo RGB sin publicar.

El tema tecnico sigue siendo ortofoto; categoria y lote_origen definen el selector.
Reutiliza muestras locales completas, validando origen y nombres antes de renombrar.
"""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys

from cargar_ambiente import validar


def carpeta_preparada(item, preparados):
    return Path(item['muestra_local']) if item.get('muestra_local') else preparados/item['capa']


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest', type=Path, required=True)
    parser.add_argument('--origen', type=Path, required=True)
    parser.add_argument('--preparados', type=Path, required=True)
    parser.add_argument('--paquetes', type=Path, required=True)
    args = parser.parse_args()
    scripts = Path(__file__).parent
    temporary = Path(os.environ['TEMP']).resolve()
    for item in json.loads(args.manifest.read_text(encoding='utf-8')):
        name = item['capa']
        prepared = carpeta_preparada(item, args.preparados)
        assert prepared.resolve().is_relative_to(temporary)
        package = args.paquetes/name
        print('PREPARANDO '+name, flush=True)
        if not (prepared/'proceso.json').exists():
            subprocess.run([sys.executable, str(scripts/'preparar_ortofoto.py'),
                            str(args.origen/item['archivo']), str(prepared),
                            '--lote', item['lote'], '--bloque', item['bloque']], check=True)
        process = json.loads((prepared/'proceso.json').read_text(encoding='utf-8'))
        assert Path(process['origen']['archivo']).resolve() == (args.origen/item['archivo']).resolve()
        assert process['origen']['bytes'] == item['bytes']
        entry = json.loads((prepared/'capa.json').read_text(encoding='utf-8'))
        if entry['nombre'] != name:
            assert item.get('muestra_local'), 'La capa preparada no coincide'
            validar(prepared, tema='ortofoto')
            previous, target = prepared/entry['nombre'], prepared/name
            assert previous.resolve().is_relative_to(prepared.resolve())
            assert target.resolve().is_relative_to(prepared.resolve()) and not target.exists()
            previous.rename(target)
        entry.update(nombre=name, titulo=item['lote_origen'], lote=item['lote'],
                     lote_origen=item['lote_origen'], categoria='analisis de cultivo rgb',
                     bloque=item['bloque'], archivo_origen=item['archivo_origen'],
                     url=f'/tiles/{name}/{{z}}/{{x}}/{{y}}.png')
        (prepared/'capa.json').write_text(json.dumps(entry, ensure_ascii=False, indent=2), encoding='utf-8')
        _, tiles = validar(prepared, tema='ortofoto')
        assert len(tiles) == process['resultado']['teselas']
        assert sum(p.stat().st_size for p in tiles) == process['resultado']['bytes']
        if not (package/'paquete.json').exists():
            subprocess.run([sys.executable, str(scripts/'empaquetar_ortofoto.py'), str(prepared), str(package)], check=True)
        print('LISTO '+name, flush=True)
    print('COLA_COMPLETA', flush=True)


if __name__ == '__main__':
    main()

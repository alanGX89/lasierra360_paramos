"""Genera una capa XYZ de ambientes (clases 1/2/3), sin tocar el registro activo.

Uso: python scripts/generar_ambientes.py origen.tif carpeta_salida
Requiere GDAL y NumPy. Conserva el CRS del origen al reproyectar y NoData transparente.
"""
import argparse
import json
import math
import re
import unicodedata
from pathlib import Path

import numpy as np
from osgeo import gdal, osr
from osgeo_utils import gdal2tiles


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('origen', type=Path)
    parser.add_argument('salida', type=Path)
    parser.add_argument('--maxzoom', type=int, choices=(19, 20, 21), default=21)
    parser.add_argument('--lote', help='Nombre del lote; por defecto se obtiene del nombre del TIFF sin CLAS.')
    parser.add_argument('--propiedad', default='Rio Verde')
    args = parser.parse_args()
    if args.salida.exists():
        parser.error('La carpeta de salida debe ser nueva para evitar sobrescrituras.')
    gdal.UseExceptions()
    gdal.SetCacheMax(128 * 1024 * 1024)
    zoom = args.maxzoom
    lote = args.lote or re.sub(r'^CLAS\s+', '', args.origen.stem, flags=re.IGNORECASE)
    slug = unicodedata.normalize('NFKD', lote).encode('ascii', 'ignore').decode().lower()
    slug = re.sub(r'[^a-z0-9]+', '-', slug).strip('-')
    if not slug:
        parser.error('El lote debe tener un nombre identificable.')
    name = f'ambientes-{slug}-z{zoom}'
    source = gdal.Open(str(args.origen), gdal.GA_ReadOnly)
    if source.RasterCount != 1 or not source.GetProjection():
        raise ValueError('Se requiere una clasificación de una banda con CRS definido.')
    source_srs = osr.SpatialReference(wkt=source.GetProjection())
    source_srs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    target_srs = osr.SpatialReference()
    target_srs.ImportFromEPSG(4326)
    target_srs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    transform = osr.CoordinateTransformation(source_srs, target_srs)
    gt = source.GetGeoTransform()
    points = [transform.TransformPoint(*gdal.ApplyGeoTransform(gt, x, y))
              for x in (0, source.RasterXSize) for y in (0, source.RasterYSize)]
    bounds = dict(west=min(p[0] for p in points), east=max(p[0] for p in points),
                  south=min(p[1] for p in points), north=max(p[1] for p in points))
    args.salida.mkdir(parents=True)
    resolution = 156543.03392804097 / 2**zoom
    # Leer una sola vez las filas necesarias: evita que Warp recorra repetidamente
    # el TIFF original en franjas. La resolución intermedia conserva más detalle
    # que el zoom de destino; nunca se interpolan números de clase.
    if source_srs.IsProjected() and source_srs.GetLinearUnits() == 1 and gt[2] == 0 and gt[4] == 0:
        latitude = (bounds['south'] + bounds['north']) / 2
        ground_resolution = resolution * math.cos(math.radians(latitude))
        factor = max(1, int(ground_resolution / max(abs(gt[1]), abs(gt[5]))))
        if factor > 1:
            print('Leyendo muestra a resolución temática...', flush=True)
            width = math.ceil(source.RasterXSize / factor)
            height = math.ceil(source.RasterYSize / factor)
            data = source.ReadAsArray(buf_xsize=width, buf_ysize=height,
                                      resample_alg=gdal.GRIORA_NearestNeighbour)
            reduced = gdal.GetDriverByName('MEM').Create('', width, height, 1, gdal.GDT_Float32)
            reduced.SetProjection(source.GetProjection())
            reduced.SetGeoTransform((gt[0], gt[1]*source.RasterXSize/width, 0,
                                     gt[3], 0, gt[5]*source.RasterYSize/height))
            nodata = source.GetRasterBand(1).GetNoDataValue()
            if nodata is not None:
                reduced.GetRasterBand(1).SetNoDataValue(nodata)
            reduced.GetRasterBand(1).WriteArray(data)
            source = reduced
            del data
    print(f'Reproyectando con vecino más cercano al detalle de zoom {zoom}...', flush=True)
    classified = gdal.Warp(str(args.salida / 'clasificacion-proyectada.tif'), source,
                           format='GTiff', dstSRS='EPSG:3857',
                           xRes=resolution, yRes=resolution, resampleAlg='near',
                           dstNodata=-9999, multithread=False, warpMemoryLimit=128,
                           creationOptions=['TILED=YES', 'COMPRESS=DEFLATE', 'BIGTIFF=IF_SAFER'])
    source = None
    rgba_path = args.salida / 'ambientes-rgba.tif'
    rgba = gdal.GetDriverByName('GTiff').Create(str(rgba_path), classified.RasterXSize,
            classified.RasterYSize, 4, gdal.GDT_Byte,
            options=['TILED=YES', 'COMPRESS=DEFLATE', 'PHOTOMETRIC=RGB', 'ALPHA=YES'])
    rgba.SetGeoTransform(classified.GetGeoTransform())
    rgba.SetProjection(classified.GetProjection())
    colors = {1: (227, 26, 28), 2: (246, 238, 43), 3: (24, 228, 65)}
    counts = {str(v): 0 for v in colors}
    out_of_range = 0
    for y in range(0, classified.RasterYSize, 256):
        height = min(256, classified.RasterYSize-y)
        data = classified.ReadAsArray(0, y, classified.RasterXSize, height)
        valid = data != -9999
        out_of_range += int((valid & (data > 3)).sum())
        # La rampa QGIS no recorta los valores superiores: usa el color final.
        # Algunos píxeles residuales del archivo superan 3; conservar ese aspecto.
        data = np.where(valid, np.minimum(data, 3), data)
        if np.any(valid & ~np.isin(data, list(colors))):
            raise ValueError('Hay valores distintos de las clases 1, 2 y 3.')
        pixels = np.zeros((4, height, classified.RasterXSize), dtype=np.uint8)
        for value, color in colors.items():
            mask = data == value
            counts[str(value)] += int(mask.sum())
            for band, component in enumerate(color):
                pixels[band][mask] = component
            pixels[3][mask] = 255
        for band in range(4):
            rgba.GetRasterBand(band+1).WriteArray(pixels[band], 0, y)
    rgba = None
    classified = None
    print(f'Generando teselas XYZ 14–{zoom}...', flush=True)
    tiles = args.salida / name
    gdal2tiles.main(['gdal2tiles', '--xyz', '-z', f'14-{zoom}', '-r', 'near',
                     '-w', 'none', '--processes=1', str(rgba_path), str(tiles)])
    entry = dict(nombre=name, titulo=lote,
                 tema='mapa-de-ambientes', lote=lote, propiedad=args.propiedad,
                 archivo_origen=args.origen.name,
                 url=f'/tiles/{name}/{{z}}/{{x}}/{{y}}.png', bounds=bounds,
                 minZoom=14, maxZoom=zoom, seleccionable=True, visiblePorDefecto=False,
                 opacidad=1, leyenda=[dict(valor=v, color='#%02x%02x%02x' % c)
                                    for v, c in colors.items()])
    (args.salida / 'capa.json').write_text(json.dumps(entry, ensure_ascii=False, indent=2), encoding='utf-8')
    images = list(tiles.glob('*/*/*.png'))
    print(json.dumps(dict(teselas=len(images), bytes=sum(p.stat().st_size for p in images),
                          clases_pixeles=counts, pixeles_sobre_rango=out_of_range,
                          bounds=bounds), indent=2))


if __name__ == '__main__':
    main()

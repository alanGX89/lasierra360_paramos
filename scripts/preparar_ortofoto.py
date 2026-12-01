"""Convierte UN GeoTIFF RGB/RGBA a PNG XYZ 14-21 sin publicar ni alterar el original.

Lee por bloques, conserva alfa y CRS; interpola la fotografía con bilinear.
Los intermedios viven en una carpeta temporal local y se eliminan al terminar.
"""
import argparse
import json
import re
import tempfile
import unicodedata
from pathlib import Path

from osgeo import gdal
from osgeo_utils import gdal2tiles


def main(tema='ortofoto'):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('origen', type=Path)
    parser.add_argument('salida', type=Path)
    parser.add_argument('--lote')
    parser.add_argument('--bloque', help='Bloque de la imagen; por defecto se deduce del nombre del lote.')
    parser.add_argument('--propiedad', default='Rio Verde')
    parser.add_argument('--procesos', type=int, default=1, help='Procesos paralelos para gdal2tiles (por defecto 1).')
    args = parser.parse_args()
    if not args.origen.is_file() or args.origen.suffix.lower() not in ('.tif', '.tiff'):
        parser.error('Indica un TIFF existente.')
    if args.salida.exists():
        parser.error('La carpeta de salida debe ser nueva.')
    gdal.UseExceptions()
    gdal.SetCacheMax(256 * 1024 * 1024)
    source = gdal.Open(str(args.origen), gdal.GA_ReadOnly)
    if source.RasterCount not in (3, 4) or not source.GetProjection():
        raise ValueError('Se requiere GeoTIFF RGB o RGBA con CRS definido.')
    expected = [gdal.GCI_RedBand, gdal.GCI_GreenBand, gdal.GCI_BlueBand]
    if source.RasterCount == 4:
        expected.append(gdal.GCI_AlphaBand)
    for i, interpretation in enumerate(expected, 1):
        band = source.GetRasterBand(i)
        if band.DataType != gdal.GDT_Byte or band.GetColorInterpretation() != interpretation:
            raise ValueError('Se requieren bandas Byte RGB y alfa opcional, sin recolorear.')
    lote = args.lote or args.origen.stem
    if tema == 'ndvi' and not args.lote:
        lote = re.sub(r'^NDVI\s+(?:LOTE\s+)?', '', lote, flags=re.I)
        lote = re.sub(r'\.rgb$', '', lote, flags=re.I)
    match = re.match(r'^(ER|[A-EZ])(?=[\d\s-]|$)', lote.upper())
    bloque = args.bloque or (match.group(1) if match else None)
    if not bloque:
        parser.error('No se pudo identificar el bloque; indícalo con --bloque.')
    slug = unicodedata.normalize('NFKD', lote).encode('ascii', 'ignore').decode().lower()
    slug = re.sub('[^a-z0-9]+', '-', slug).strip('-')
    if not slug:
        raise ValueError('Nombre del lote inválido.')
    if tema not in ('ortofoto', 'ndvi'):
        raise ValueError('Tema no admitido.')
    name = f'{tema}-{slug}-z21'
    original_info = dict(archivo=str(args.origen.resolve()), bytes=args.origen.stat().st_size,
                         ancho=source.RasterXSize, alto=source.RasterYSize,
                         bandas=source.RasterCount, geotransform=source.GetGeoTransform(),
                         crs=source.GetProjection())
    args.salida.mkdir(parents=True)
    with tempfile.TemporaryDirectory(prefix='ortofoto-proceso-') as temporary:
        # El original está organizado en filas. Una copia por bloques evita
        # releer filas completas en cada tesela de la reproyección.
        print('1/3 Preparando lectura por bloques...', flush=True)
        if tema == 'ndvi' and source.GetRasterBand(1).GetBlockSize()[1] > 1:
            # Los NDVI RGB ya son TIFF por bloques: no duplicar su lectura.
            tiled = source
        else:
            tiled = gdal.Translate(str(Path(temporary)/'bloques.tif'), source,
                               callback=gdal.TermProgress_nocb,
                               creationOptions=['TILED=YES', 'COMPRESS=LZW', 'NUM_THREADS=2', 'BIGTIFF=IF_SAFER'])
        source = None
        print('2/3 Reproyectando fotografía y alfa a EPSG:3857...', flush=True)
        projected_path = Path(temporary)/'proyectado.tif'
        projected = gdal.Warp(str(projected_path), tiled, dstSRS='EPSG:3857',
                              xRes=156543.03392804097/2**21,
                              yRes=156543.03392804097/2**21,
                              resampleAlg='near' if tema == 'ndvi' else 'bilinear',
                              overviewLevel='NONE' if tema == 'ndvi' else 'AUTO',
                              dstAlpha=True, warpMemoryLimit=256,
                              callback=gdal.TermProgress_nocb,
                              creationOptions=['TILED=YES', 'COMPRESS=LZW', 'NUM_THREADS=2', 'BIGTIFF=IF_SAFER'])
        tiled = None
        # GDAL obtiene la envolvente WGS84 del raster reproyectado,
        # incluyendo la curvatura de los bordes, para limitar las solicitudes.
        extent = gdal.Info(projected, format='json')['wgs84Extent']['coordinates'][0]
        bounds = dict(west=min(p[0] for p in extent), east=max(p[0] for p in extent),
                      south=min(p[1] for p in extent), north=max(p[1] for p in extent))
        projected = None
        print('3/3 Generando PNG XYZ 14-21 con transparencia...', flush=True)
        result = gdal2tiles.main(['gdal2tiles', '--xyz', '-z', '14-21', '-r', 'near' if tema == 'ndvi' else 'average',
                                 '-w', 'none', f'--processes={args.procesos}',
                                 str(projected_path), str(args.salida/name)])
        if result not in (None, 0):
            raise RuntimeError(f'gdal2tiles terminó con código {result}')
    entry = dict(nombre=name, titulo=lote, tema=tema, lote=lote,
                 propiedad=args.propiedad, bloque=bloque, archivo_origen=args.origen.name,
                 url=f'/tiles/{name}/{{z}}/{{x}}/{{y}}.png', bounds=bounds,
                 minZoom=14, maxZoom=21, seleccionable=True, visiblePorDefecto=False,
                 opacidad=1)
    tiles = list((args.salida/name).glob('*/*/*.png'))
    if not tiles:
        raise RuntimeError('No se generaron teselas.')
    summary = dict(teselas=len(tiles), bytes=sum(p.stat().st_size for p in tiles), bounds=bounds)
    (args.salida/'capa.json').write_text(json.dumps(entry, ensure_ascii=False, indent=2), encoding='utf-8')
    (args.salida/'proceso.json').write_text(json.dumps(dict(origen=original_info, resultado=summary), ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(summary, indent=2), flush=True)


if __name__ == '__main__':
    main()

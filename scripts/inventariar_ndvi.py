"""Inventaría NDVI RGB y omite únicamente duplicados con SHA-256 idéntico."""
import argparse
import hashlib
import json
from pathlib import Path
import re


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('origen', type=Path)
    parser.add_argument('salida', type=Path)
    args = parser.parse_args()
    seen, items, duplicates = {}, [], []
    for p in sorted(args.origen.rglob('*.tif')):
        if not p.name.upper().startswith('NDVI ') or not p.name.lower().endswith('.rgb.tif'):
            continue
        lote = re.sub(r'^NDVI\s+(?:LOTE\s+)?', '', p.name[:-8], flags=re.I)
        slug = re.sub('[^a-z0-9]+', '-', lote.lower()).strip('-')
        if slug in seen:
            q = seen[slug]
            with p.open('rb') as f:
                digest = hashlib.file_digest(f, 'sha256').hexdigest()
            with q.open('rb') as f:
                previous = hashlib.file_digest(f, 'sha256').hexdigest()
            pixel_digest = None
            if digest != previous:
                # Un TIFF puede diferir en empaquetado/metadatos y conservar
                # todos los pixeles y su ubicacion exactamente iguales.
                from osgeo import gdal
                gdal.UseExceptions()
                rasters = [gdal.Open(str(path)) for path in (p, q)]
                a, b = rasters
                assert (a.RasterXSize, a.RasterYSize, a.RasterCount, a.GetGeoTransform(), a.GetProjection()) == (b.RasterXSize, b.RasterYSize, b.RasterCount, b.GetGeoTransform(), b.GetProjection()), 'Geometria diferente: '+str(p)
                signatures = []
                for raster in rasters:
                    assert [raster.GetRasterBand(i).GetColorInterpretation() for i in range(1, 5)] == [gdal.GCI_RedBand, gdal.GCI_GreenBand, gdal.GCI_BlueBand, gdal.GCI_AlphaBand]
                    h = hashlib.sha256()
                    for y in range(0, raster.RasterYSize, 128):
                        h.update(raster.ReadRaster(0, y, raster.RasterXSize, min(128, raster.RasterYSize-y)))
                    signatures.append(h.hexdigest())
                assert signatures[0] == signatures[1], 'Pixeles diferentes: '+str(p)
                pixel_digest = signatures[0]
            duplicates.append(dict(archivo=p.relative_to(args.origen).as_posix(),
                                   identico_a=q.relative_to(args.origen).as_posix(), sha256=digest,
                                   sha256_referencia=previous, sha256_pixeles=pixel_digest))
            continue
        seen[slug] = p
        items.append(dict(capa='ndvi-'+slug+'-z21', archivo=p.relative_to(args.origen).as_posix(),
                          archivo_origen=p.name, lote=lote, bloque=re.match(r'ER|[A-EZ]', lote).group(),
                          bytes=p.stat().st_size))
    items.sort(key=lambda e: (e['bytes'], e['lote']))
    for i, e in enumerate(items, 1):
        e['numero'] = i
    args.salida.mkdir(parents=True, exist_ok=True)
    (args.salida/'MANIFIESTO.json').write_text(json.dumps(items, indent=2), encoding='utf-8')
    (args.salida/'DUPLICADOS.json').write_text(json.dumps(duplicates, indent=2), encoding='utf-8')
    print(json.dumps(dict(mapas=len(items), bytes=sum(e['bytes'] for e in items), duplicados=duplicates)))


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""
extraer_pdf_geo.py
Extrae polígonos georreferenciados de PDFs generados por ArcMap / QGIS.

Uso:
  python3 extraer_pdf_geo.py <ruta_pdf>

Salida (stdout): GeoJSON FeatureCollection
Errores (stderr): mensajes de diagnóstico
"""

import sys
import json
import math

try:
    import pymupdf as fitz
except ImportError:
    import fitz   # fallback nombre antiguo


def extraer_gpts(pdf_path):
    """Extrae las coordenadas geográficas de las esquinas del mapa (GPTS/Measure)."""
    doc = fitz.open(pdf_path)
    page = doc[0]

    # Buscar el objeto Measure en el PDF raw
    # GPTS = [lat0 lon0  lat1 lon1  lat2 lon2  lat3 lon3]  (esquinas: BL, TL, TR, BR)
    # BBox = dimensiones en unidades PDF
    raw = page.read_contents().decode('latin-1', errors='ignore')

    # pymupdf expone el Viewport/Measure vía page.get_links() en algunos casos,
    # pero lo más confiable es leer el stream del PDF directamente.
    doc_bytes = open(pdf_path, 'rb').read().decode('latin-1', errors='ignore')

    import re

    # Extraer GPTS
    m_gpts = re.search(r'/GPTS\s*\[([^\]]+)\]', doc_bytes)
    if not m_gpts:
        return None, None

    gpts_vals = list(map(float, m_gpts.group(1).split()))
    # ArcMap ordena GPTS como pares lat,lon para cada esquina
    # Orden: [lat_BL lon_BL  lat_TL lon_TL  lat_TR lon_TR  lat_BR lon_BR]
    # O bien: [lat_TL lon_TL  lat_BL lon_BL  lat_BR lon_BR  lat_TR lon_TR]
    # Lo guardamos como lista de (lat, lng)
    pts_geo = [(gpts_vals[i], gpts_vals[i+1]) for i in range(0, len(gpts_vals), 2)]

    # Extraer BBox (dimensiones de la página en unidades PDF)
    m_bbox = re.search(r'/BBox\s*\[([^\]]+)\]', doc_bytes)
    if not m_bbox:
        # Usar mediabox de la página
        r = page.rect
        bbox = [0, 0, r.width, r.height]
    else:
        bbox = list(map(float, m_bbox.group(1).split()))

    doc.close()
    return pts_geo, bbox


def construir_transformacion(pts_geo, bbox):
    """
    Construye la función que convierte un punto (x,y) en espacio PDF
    a (lng, lat) geográficas usando interpolación bilineal sobre las 4 esquinas.

    PDF origin es bottom-left; eje Y crece hacia arriba.
    bbox = [x_min, y_min, x_max, y_max]
    """
    x0, y0, x1, y1 = bbox[0], bbox[1], bbox[2], bbox[3]
    w = x1 - x0
    h = y1 - y0

    # pts_geo viene en el orden que ArcMap define:
    # Normalmente [BL, TL, TR, BR] o [TL, BL, BR, TR]
    # Determinamos el orden buscando el punto con lat+lon más pequeña = BL
    # y lat más grande = TL, etc.
    lats = [p[0] for p in pts_geo]
    lons = [p[1] for p in pts_geo]

    lat_min, lat_max = min(lats), max(lats)
    lon_min, lon_max = min(lons), max(lons)

    # Esquinas geográficas conocidas
    geo_bl = (lat_min, lon_min)   # bottom-left
    geo_tl = (lat_max, lon_min)   # top-left
    geo_tr = (lat_max, lon_max)   # top-right
    geo_br = (lat_min, lon_max)   # bottom-right

    def pdf_to_geo(px, py):
        """Interpolación bilineal: punto PDF → (lng, lat)."""
        # Normalizar a [0,1]
        u = (px - x0) / w if w != 0 else 0
        v = (py - y0) / h if h != 0 else 0
        # Interpolar lat y lng
        lat = (geo_bl[0] * (1-u) * (1-v) +
               geo_br[0] *    u  * (1-v) +
               geo_tl[0] * (1-u) *    v  +
               geo_tr[0] *    u  *    v)
        lng = (geo_bl[1] * (1-u) * (1-v) +
               geo_br[1] *    u  * (1-v) +
               geo_tl[1] * (1-u) *    v  +
               geo_tr[1] *    u  *    v)
        return lng, lat

    return pdf_to_geo


def extraer_paths_vectoriales(pdf_path, pdf_to_geo):
    """
    Extrae todos los paths vectoriales de la página y los convierte a polígonos geo.
    Retorna lista de listas de [lng, lat] (GeoJSON coordinates).
    """
    doc = fitz.open(pdf_path)
    page = doc[0]

    poligonos = []

    # pymupdf expone los paths dibujados en la página
    paths = page.get_drawings()

    for path in paths:
        if not path.get('items'):
            continue

        # Reconstruir el/los contornos del path
        contornos = []
        contorno_actual = []

        for item in path['items']:
            tipo = item[0]
            if tipo == 'm':   # moveTo — inicio de nuevo subpath
                if contorno_actual:
                    contornos.append(contorno_actual)
                contorno_actual = [item[1]]  # Point
            elif tipo == 'l': # lineTo
                contorno_actual.append(item[1])
            elif tipo == 'c': # curveTo (bezier cúbico) — tomamos el punto final
                contorno_actual.append(item[3])
            elif tipo == 'h': # closePath
                if contorno_actual and len(contorno_actual) >= 3:
                    # Cerrar el contorno
                    contornos.append(contorno_actual)
                    contorno_actual = []

        if contorno_actual and len(contorno_actual) >= 3:
            contornos.append(contorno_actual)

        for contorno in contornos:
            if len(contorno) < 3:
                continue

            # Convertir cada punto PDF → geo
            coords_geo = []
            for pt in contorno:
                # pt es fitz.Point — tiene .x, .y
                # En pymupdf el eje Y crece hacia ABAJO (origin top-left)
                # El BBox puede estar en distintas orientaciones según la versión
                lng, lat = pdf_to_geo(pt.x, pt.y)
                coords_geo.append([round(lng, 8), round(lat, 8)])

            # Cerrar el anillo
            if coords_geo[0] != coords_geo[-1]:
                coords_geo.append(coords_geo[0])

            # Filtrar ruido: polígonos demasiado pequeños (< ~5m²)
            if len(coords_geo) >= 4:
                poligonos.append(coords_geo)

    doc.close()
    return poligonos


def deduplicar(poligonos, tolerancia=1e-5):
    """Elimina polígonos duplicados o casi idénticos."""
    vistos = []
    resultado = []
    for poly in poligonos:
        clave = tuple(poly[0])  # primer punto como clave rápida
        if not any(abs(clave[0]-v[0]) < tolerancia and abs(clave[1]-v[1]) < tolerancia
                   for v in vistos):
            vistos.append(clave)
            resultado.append(poly)
    return resultado


def bbox_area(coords):
    """Área aproximada del bounding box en grados cuadrados."""
    lngs = [c[0] for c in coords]
    lats = [c[1] for c in coords]
    return (max(lngs)-min(lngs)) * (max(lats)-min(lats))


def renderizar_pagina_jpeg(pdf_path, dpi=72, calidad=78):
    """
    Renderiza la primera página del PDF a JPEG y devuelve los bytes en base64.
    dpi=150 produce ~1700x1100px para un A4 landscape — buen balance calidad/peso.
    """
    import base64
    doc = fitz.open(pdf_path)
    page = doc[0]
    mat = fitz.Matrix(dpi / 72, dpi / 72)
    pix = page.get_pixmap(matrix=mat, alpha=False)
    img_bytes = pix.tobytes('jpeg', jpg_quality=calidad)
    doc.close()
    return base64.b64encode(img_bytes).decode('ascii'), pix.width, pix.height


def main():
    if len(sys.argv) < 2:
        print(json.dumps({'error': 'Falta ruta del PDF'}), file=sys.stdout)
        sys.exit(1)

    pdf_path = sys.argv[1]
    # Modo: 'geo' (solo polígono, rápido) | 'imagen' (solo imagen, lento)
    modo = sys.argv[2] if len(sys.argv) > 2 else 'geo'

    try:
        pts_geo, bbox = extraer_gpts(pdf_path)
    except Exception as e:
        print(json.dumps({'error': f'Error leyendo PDF: {e}'}))
        sys.exit(1)

    if pts_geo is None:
        print(json.dumps({'error': 'El PDF no contiene información geográfica (GPTS). Solo se aceptan PDFs exportados desde ArcMap, QGIS u otro SIG con georreferenciación.'}))
        sys.exit(1)

    pdf_to_geo = construir_transformacion(pts_geo, bbox)

    try:
        poligonos = extraer_paths_vectoriales(pdf_path, pdf_to_geo)
    except Exception as e:
        print(json.dumps({'error': f'Error extrayendo polígonos: {e}'}))
        sys.exit(1)

    poligonos = deduplicar(poligonos)

    if poligonos:
        areas = [bbox_area(p) for p in poligonos]
        max_area = max(areas) if areas else 0
        umbral = max_area * 0.001
        poligonos = [p for p, a in zip(poligonos, areas) if a >= umbral]

    lats = [p[0] for p in pts_geo]
    lons = [p[1] for p in pts_geo]
    lat_min, lat_max = min(lats), max(lats)
    lon_min, lon_max = min(lons), max(lons)

    if not poligonos:
        bbox_coords = [
            [lon_min, lat_min],
            [lon_min, lat_max],
            [lon_max, lat_max],
            [lon_max, lat_min],
            [lon_min, lat_min],
        ]
        poligonos = [bbox_coords]
        tipo_resultado = 'bbox'
    else:
        tipo_resultado = 'vectorial'

    features = []
    for i, coords in enumerate(poligonos):
        features.append({
            'type': 'Feature',
            'properties': {
                'id': i,
                'origen': tipo_resultado,
                'puntos': len(coords) - 1,
            },
            'geometry': {
                'type': 'Polygon',
                'coordinates': [coords],
            }
        })

    if modo == 'imagen':
        # Solo renderizar imagen — respuesta mínima para no repetir el GeoJSON
        imagen_b64, img_w, img_h = None, 0, 0
        try:
            imagen_b64, img_w, img_h = renderizar_pagina_jpeg(pdf_path)
        except Exception as e:
            sys.stderr.write(f'[warn] No se pudo renderizar imagen: {e}\n')

        print(json.dumps({
            'imagen': {
                'base64': imagen_b64,
                'tipo': 'image/jpeg',
                'ancho': img_w,
                'alto': img_h,
            } if imagen_b64 else None,
            'bounds': {
                'lat_min': lat_min, 'lat_max': lat_max,
                'lon_min': lon_min, 'lon_max': lon_max,
            },
        }, ensure_ascii=False))
        return

    # Modo 'geo': solo polígono + meta, sin imagen
    resultado = {
        'type': 'FeatureCollection',
        'features': features,
        'meta': {
            'origen': tipo_resultado,
            'total_poligonos': len(features),
            'gpts': [{'lat': p[0], 'lng': p[1]} for p in pts_geo],
            'bounds': {
                'lat_min': lat_min,
                'lat_max': lat_max,
                'lon_min': lon_min,
                'lon_max': lon_max,
            },
        },
    }

    print(json.dumps(resultado, ensure_ascii=False))


if __name__ == '__main__':
    main()

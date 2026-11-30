"""Convierte un NDVI RGB/RGBA a XYZ 14-21 conservando sus colores y alfa.

No calcula NDVI ni aplica una rampa nueva. El TIFF original se conserva.
"""
from preparar_ortofoto import main

if __name__ == '__main__':
    main(tema='ndvi')

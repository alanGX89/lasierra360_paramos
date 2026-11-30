# Flujo — Ortofoto de dron a mapa liviano (teselado)

De la foto pesada del dron a una capa que carga rápido en la web y en la
app móvil, sin descargar nunca el archivo completo.

```mermaid
%%{init: {'flowchart': {'curve': 'linear'}}}%%
flowchart TD
    A([Foto de dron: GeoTIFF / PNG + world file]) --> B{¿Ya está en un equipo con GDAL?}
    B -->|No| C[Instalar GDAL o usar QGIS como generador]
    B -->|Sí| D[gdal_translate: agrega SRS + TILED=YES + bloques 256x256]
    C --> D
    D --> E[GeoTIFF intermedio, organizado en bloques]
    E --> F[gdal2tiles.py -z 14-21 --xyz]
    F --> G[Pirámide de teselas: carpeta z/x/y.png]
    G --> H[Copiar la carpeta al servidor: uploads/tiles/nombre/]
    H --> I[Registrar en uploads/tiles/registro.json — bounds + zoom]

    I --> J{¿Dónde se usa?}
    J --> K[Web: GET /api/mapas/tiles]
    J --> L[App móvil: mismo endpoint]

    K --> M[configurarMapa agrega L.tileLayer automático]
    L --> N[flutter_map agrega TileLayer + tileBounds]

    M --> O[Ver Mapas / Editor de Lotes / Trazabilidad / Asignar Análisis]
    N --> P[Mapa de Lotes móvil, con caché FMTC offline]

    O --> Q[Solo se descargan las teselas visibles en pantalla]
    P --> Q
    Q --> R([Carga rápida, sin trabarse, sin importar el tamaño real de la finca])

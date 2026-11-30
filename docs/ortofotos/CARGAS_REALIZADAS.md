# Ortofotos publicadas — Bloque A

## 1. A4N

Publicada el **2026-11-04, hora de Bolivia** (2026-11-05 00:06 UTC).

| Dato | Resultado |
|---|---|
| Origen | `F:\BLOQUE A\A4N.tif` |
| Tamaño del TIFF | 1.976.665.809 bytes — 1,977 GB |
| Imagen original | 32.206 × 15.342; RGB + alfa, Byte |
| CRS original | EPSG:32720 — WGS 84 / UTM 20S |
| Resolución original | Aproximadamente 3,35 cm/píxel |
| Capa | `ortofoto-a4n-z21` |
| Teselado | PNG RGBA 256 × 256, XYZ, zoom 14–21 |
| Teselas | **1.193** |
| Peso publicado | **136.048.295 bytes — 136,05 MB / 0,136 GB** |
| Comportamiento actual | Seleccionable en Capas → Ortomosaicos, apagada inicialmente; opacidad 1 |
| Límites WGS84 | Oeste -63.6102273; este -63.600108; sur -16.3176684; norte -16.3129911 |

El zoom 21 representa aproximadamente 7,2 cm/píxel sobre el terreno en esta
latitud. La fotografía se remuestrea a ese nivel: el TIFF conserva más detalle
que las teselas, y permanece intacto en su carpeta de origen.

## Publicación y comprobación

Destino: volumen `lasierra360-rasters`, carpeta
`/var/lib/docker/volumes/lasierra360-rasters/_data/tiles/ortofoto-a4n-z21`.
La conversión y los scripts se prepararon primero localmente. Se transfirieron
las teselas y se actualizó únicamente el registro de capas; no se cambió el
frontend ni se reiniciaron servicios.

- Validación local de cabeceras PNG, coordenadas XYZ y los ocho niveles de zoom.
- Revisión visual del original reducido y de una tesela de zoom 21.
- Comprobación de alfa con píxeles transparentes y opacos.
- Integridad SHA-256 del archivo de transferencia.
- Una tesela de cada nivel 14–21 descargada por el dominio público y comparada
  por SHA-256 con su archivo del servidor.
- Las 140 entradas anteriores se conservaron idénticas, incluida `tif1` y los
  139 ambientes. Registro final: 141 capas, con dos ortofotos.
- No se realizó una sesión visual autenticada en el navegador de producción.

Respaldo del registro previo y comprobación pública:
`/root/backups/ambiente-ortofoto-a4n-z21-20261105T000636441171Z/`.
El prefijo `ambiente-` del respaldo proviene del publicador compartido;
la capa está registrada con tema `ortofoto`.

Preparación local reutilizable:
`%TEMP%\ortofoto-A4N-z21`, con `capa.json` y `proceso.json`.
Los intermedios de conversión se eliminaron automáticamente.

## Selector de ortomosaicos

Actualizado el 2026-11-04, hora de Bolivia. A4N y la capa original `tif1`
son seleccionables y empiezan apagadas. `tif1` conserva su URL, límites y teselas,
y se muestra como **Ortofoto original (tif1)** porque su lote no está identificado.
Los 139 registros de ambientes no cambiaron.

El panel flotante incluye búsqueda independiente, ojo para centrar sin activar,
casillas por imagen y activación de todas las ortofotos. El orden de dibujo
garantiza que los ambientes queden sobre las fotografías.

Se prepararon localmente `mapas.js`, `mapas.css` y `mapas.html`; se compararon
con producción y se publicaron tanto en el repositorio del servidor como en el
contenedor activo, sin reiniciarlo. Se probaron selección, búsqueda, centrado,
independencia de grupos y orden de capas mediante simulación del DOM y Leaflet.

Respaldo previo del código y registro:
`/root/backups/selector-ortomosaicos-20261105T001529Z`.

## 2. A10N

Publicada el **2026-11-04, hora de Bolivia** (2026-11-05 00:18 UTC).

| Dato | Resultado |
|---|---|
| Origen | `F:\BLOQUE A\A10N.tif` |
| Tamaño del TIFF | 3.900.456.292 bytes — 3,900 GB |
| Imagen original | 45.819 × 21.280; RGB + alfa, Byte |
| CRS original | EPSG:32720 — WGS 84 / UTM 20S |
| Resolución original | Aproximadamente 3,28 cm/píxel |
| Capa | `ortofoto-a10n-z21` |
| Teselado | PNG RGBA 256 × 256, XYZ, zoom 14–21 |
| Teselas | **1.586** |
| Peso publicado | **165.280.375 bytes — 165,28 MB / 0,165 GB** |
| Comportamiento | Seleccionable en Capas → Ortomosaicos, apagada inicialmente; opacidad 1 |
| Límites WGS84 | Oeste -63.6296743; este -63.615586; sur -16.3103951; norte -16.3040436 |

Validación local de las 1.586 teselas y todos los niveles de zoom. Se revisó
visualmente una tesela de zoom 21. La transferencia se verificó por SHA-256;
se descargó una tesela de cada nivel desde el dominio público y se comparó
su SHA-256 con el archivo del servidor. Las 141 entradas anteriores quedaron
intactas. Resultado: **142 capas registradas, 139 ambientes y 3 ortofotos**.
Las tres ortofotos están registradas como seleccionables, apagadas inicialmente.

Respaldo y comprobaciones:
`/root/backups/ambiente-ortofoto-a10n-z21-20261105T001809919827Z/`.
Salida local: `%TEMP%\ortofoto-A10N-z21`; intermedios eliminados automáticamente.

Al cerrar la carga 2, de `F:\BLOQUE A` había **2 TIFF cargados, 20 pendientes**. A4N y A10N suman
**301.328.670 bytes de teselas (301,33 MB)**. La ortofoto original `tif1` es adicional.
La siguiente imagen del inventario era **A9P-A10P-A11P.tif**, número 3.

## 3–12. Tanda completada

Publicada y verificada el 2026-11-04, hora de Bolivia:
**10 ortofotos, 22.485 teselas, 2.609.070.793 bytes (2,609 GB)**.
Todas son seleccionables en **Capas → Ortomosaicos**, apagadas inicialmente,
con zoom máximo 21. Se conservaron intactas las 142 entradas anteriores.

Registro final: **139 ambientes y 13 ortofotos**. Del inventario de Bloque A:
**12 TIFF cargados, 10 pendientes**. Siguiente: **13 — A5P.tif**.

Ver [detalle de la tanda 3–12](CARGA_3_12.md) y
[comprobaciones públicas por SHA-256](VERIFICACION_3_12.json).

## 13–22. Tanda completada y cierre de Bloque A

Publicada y verificada el 2026-11-04, hora de Bolivia:
**10 ortofotos, 40.292 teselas, 4.954.304.533 bytes (4,954 GB)**.
Las 152 entradas anteriores se conservaron intactas.

**Inventario completo: 22 TIFF cargados, 0 pendientes**. Las ortofotos de
`F:\BLOQUE A` suman **65.556 teselas y 7.864.703.996 bytes (7,865 GB)**,
sin incluir `tif1`. Registro final: **139 ambientes y 23 ortofotos**.
Se activan desde **Capas → Ortomosaicos**, apagadas inicialmente, hasta zoom 21.

Ver [detalle de la tanda 13–22](CARGA_13_22.md) y
[comprobaciones públicas por SHA-256](VERIFICACION_13_22.json).

## Carpeta BLOQUE B — completada

El 2026-11-05 se publicaron y verificaron los **48 TIFF** de `F:\BLOQUE B`,
incluidos los bloques B, C, D, E y ER, según confirmó el usuario.
Resultado: **158.233 teselas y 20.079.232.106 bytes (20,079 GB)**;
**48 cargados, 0 pendientes**. Se conservaron intactas las 162 entradas previas.

Registro final: **210 capas**, con **139 ambientes y 71 ortofotos**.
Disponibles en **Capas → Ortomosaicos**, hasta zoom 21, apagadas inicialmente.

Ver [inventario de la carpeta](bloque_b/LISTA_ORTOFOTOS.md),
[detalle de cargas y evidencias](bloque_b/CARGAS_REALIZADAS.md) y
[384 comprobaciones públicas](bloque_b/VERIFICACION.json).

## Carpeta BLOQUE Z — completada

El 2026-11-05 se publicaron y verificaron los **3 TIFF** de `F:\BLOQUE Z`:
Z9-Z10-Z11, Z5-Z6 y Z1 AL Z7. Resultado: **9.810 teselas y
1.148.945.468 bytes (1,149 GB)**; **3 cargados, 0 pendientes**.
Las 210 entradas anteriores se conservaron intactas.

Registro final: **213 capas, 139 ambientes y 74 ortofotos**.
Disponibles en **Capas → Ortomosaicos**, hasta zoom 21, apagadas inicialmente.

Ver [inventario](bloque_z/LISTA_ORTOFOTOS.md),
[detalle y evidencias](bloque_z/CARGAS_REALIZADAS.md) y
[24 comprobaciones públicas](bloque_z/VERIFICACION.json).

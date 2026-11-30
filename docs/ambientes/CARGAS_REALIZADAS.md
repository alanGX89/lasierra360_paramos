# Cargas verificadas en producción

Origen: `F:\AMBIENTES\CLASIFICACION`. Fecha: 2026-11-04.

| Orden del inventario | Lote | Capa registrada | Zoom nativo | Teselas | Bytes PNG |
|---:|---|---|---:|---:|---:|
| 1 | ER7N | ambientes-er7n-z21 | 21 | 147 | 583554 |
| 2 | A11P | ambientes-a11p-z21 | 21 | 443 | 669906 |
| 3 | ER10P | ambientes-er10p-z21 | 21 | 173 | 390991 |
| 4 | B25 | ambientes-b25-z21 | 21 | 186 | 626679 |
| 5 | ER3N | ambientes-er3n-z21 | 21 | 226 | 718779 |

Total: 1175 teselas, 2989909 bytes de imágenes (2,99 MB decimales).

Se comprobaron la decodificación de todas las imágenes, los colores, la
transparencia, las coordenadas XYZ y los metadatos. Para cada lote se verificó
una tesela de zoom 21 por HTTPS en el dominio público. No se reiniciaron servicios.
Las entradas previas (`tif1` y `ambientes-a13-1-z21`) se conservaron sin cambios.

Cada actualización del registro tiene respaldo en `/root/backups/`:

- `ambiente-ambientes-er7n-z21-20261104T181745153482Z`
- `ambiente-ambientes-a11p-z21-20261104T181745283555Z`
- `ambiente-ambientes-er10p-z21-20261104T181745338477Z`
- `ambiente-ambientes-b25-z21-20261104T181745413548Z`
- `ambiente-ambientes-er3n-z21-20261104T181745486841Z`

Disponibles en **Ver Mapas → Capas → Mapas de ambientes**, apagados inicialmente.
Regenerar el inventario puede reemplazar sus anotaciones: este
documento conserva el historial de publicación.

## Segunda carga: lotes 6–10 (2026-11-04)

| Orden | Lote | Capa registrada | Teselas | Bytes PNG |
|---:|---|---|---:|---:|
| 6 | A10P | ambientes-a10p-z21 | 590 | 1626702 |
| 7 | C12P | ambientes-c12p-z21 | 212 | 338105 |
| 8 | ER7P | ambientes-er7p-z21 | 258 | 422969 |
| 9 | ER6N | ambientes-er6n-z21 | 244 | 767889 |
| 10 | ER4N | ambientes-er4n-z21 | 265 | 449941 |

Se agregaron 1569 teselas (3605606 bytes, 3,61 MB). Los 10 lotes del
inventario publicados suman 2744 teselas y 6595515 bytes; aparte se conserva
la muestra A13-1. Se validaron todas las imágenes y una tesela de detalle por
lote desde el dominio público. El siguiente archivo es **11 — CLAS C14N.tif**.

Los títulos del registro ahora contienen solo el nombre de cada lote. El
generador mantiene ese criterio para las cargas posteriores. El panel Capas
ofrece **Activar todos los lotes**, con estado intermedio si solo algunos están
activos; tras esa tanda agrupaba 11 mapas de ambientes, incluyendo A13-1. La lista
tiene desplazamiento para conservar el tamaño del panel.

Respaldo de interfaz y registro anterior:
`/root/backups/ambientes-todos-20261104T182351Z`.
Los registros previos a cada carga nueva se respaldaron bajo `/root/backups/`:

- `ambiente-ambientes-a10p-z21-20261104T182351611207Z`
- `ambiente-ambientes-c12p-z21-20261104T182351699954Z`
- `ambiente-ambientes-er7p-z21-20261104T182351765962Z`
- `ambiente-ambientes-er6n-z21-20261104T182351829586Z`
- `ambiente-ambientes-er4n-z21-20261104T182351897913Z`

## Tercera carga: lotes 11–20 (2026-11-04)

| Orden | Lote | Capa registrada | Teselas | Bytes PNG |
|---:|---|---|---:|---:|
| 11 | C14N | ambientes-c14n-z21 | 238 | 1012564 |
| 12 | B22 | ambientes-b22-z21 | 273 | 947868 |
| 13 | ER6P | ambientes-er6p-z21 | 259 | 610636 |
| 14 | C9P | ambientes-c9p-z21 | 294 | 503387 |
| 15 | ER2N | ambientes-er2n-z21 | 318 | 1033811 |
| 16 | ER5N | ambientes-er5n-z21 | 310 | 871160 |
| 17 | C8P | ambientes-c8p-z21 | 283 | 503813 |
| 18 | ER9 | ambientes-er9-z21 | 289 | 760016 |
| 19 | E17 | ambientes-e17-z21 | 223 | 1119465 |
| 20 | ER1N | ambientes-er1n-z21 | 287 | 304520 |

Se agregaron 2774 teselas (7667240 bytes, 7,67 MB). Los 20 lotes del
inventario publicados suman 5518 teselas y 14262755 bytes; aparte se conserva
la muestra A13-1. El selector agrupa 21 mapas de ambientes. Todos usan títulos
con solo el nombre del lote y participan de **Activar todos los lotes**.

Se validaron la decodificación, colores y transparencia de todos los PNG, la
pirámide XYZ y sus metadatos. Para cada lote se descargó y comparó una tesela
de zoom 21 por el dominio público. Las 12 entradas anteriores del registro
permanecen sin cambios. No se reiniciaron servicios.

Cada registro previo se respaldó bajo `/root/backups/`:

- `ambiente-ambientes-c14n-z21-20261104T182824735425Z`
- `ambiente-ambientes-b22-z21-20261104T182824815182Z`
- `ambiente-ambientes-er6p-z21-20261104T182824875856Z`
- `ambiente-ambientes-c9p-z21-20261104T182824946497Z`
- `ambiente-ambientes-er2n-z21-20261104T182825032646Z`
- `ambiente-ambientes-er5n-z21-20261104T182825118235Z`
- `ambiente-ambientes-c8p-z21-20261104T182825182460Z`
- `ambiente-ambientes-er9-z21-20261104T182825260463Z`
- `ambiente-ambientes-e17-z21-20261104T182825333428Z`
- `ambiente-ambientes-er1n-z21-20261104T182825409041Z`

El siguiente archivo pendiente del inventario es **21 — CLAS C6P.tif**.

## Cuarta carga: lotes 21–40 (2026-11-04)

| Orden | Lote | Capa registrada | Teselas | Bytes PNG |
|---:|---|---|---:|---:|
| 21 | C6P | ambientes-c6p-z21 | 316 | 533256 |
| 22 | B26 | ambientes-b26-z21 | 293 | 648557 |
| 23 | C7N | ambientes-c7n-z21 | 315 | 1086014 |
| 24 | C7P | ambientes-c7p-z21 | 321 | 461711 |
| 25 | C11P | ambientes-c11p-z21 | 327 | 654146 |
| 26 | E14 | ambientes-e14-z21 | 207 | 800516 |
| 27 | C5P | ambientes-c5p-z21 | 335 | 827649 |
| 28 | A9P | ambientes-a9p-z21 | 899 | 1304039 |
| 29 | B24 | ambientes-b24-z21 | 280 | 872892 |
| 30 | ER2P | ambientes-er2p-z21 | 381 | 962124 |
| 31 | C4P | ambientes-c4p-z21 | 366 | 466751 |
| 32 | C15N | ambientes-c15n-z21 | 388 | 1412924 |
| 33 | C15P | ambientes-c15p-z21 | 285 | 475980 |
| 34 | C9N | ambientes-c9n-z21 | 368 | 1333842 |
| 35 | ER1P | ambientes-er1p-z21 | 292 | 723534 |
| 36 | C14P | ambientes-c14p-z21 | 326 | 714171 |
| 37 | ER8P | ambientes-er8p-z21 | 406 | 1202290 |
| 38 | ER3P | ambientes-er3p-z21 | 418 | 1397016 |
| 39 | E15 | ambientes-e15-z21 | 251 | 1003385 |
| 40 | C6N | ambientes-c6n-z21 | 482 | 1925288 |

Se agregaron 7256 teselas (18806085 bytes, 18,81 MB). Los 40 lotes del
inventario publicados suman 12774 teselas y 33068840 bytes; aparte se conserva
la muestra A13-1. El selector agrupa 41 mapas de ambientes y la casilla
Activar todos los lotes los incluye sin cambios de interfaz.

Se validaron todos los PNG, colores, transparencia, coordenadas XYZ y metadatos.
Se verificó una tesela de zoom 21 por lote mediante HTTPS y comparación de bytes.
Las 22 entradas previas del registro se conservaron sin cambios. No se reiniciaron servicios.

Cada carga tiene respaldo en `/root/backups/ambiente-<nombre-capa>-<fechaUTC>/`.
Los respaldos de esta tanda abarcan desde
`ambiente-ambientes-c6p-z21-20261104T183453252877Z` hasta
`ambiente-ambientes-c6n-z21-20261104T183455287049Z`.

El siguiente archivo pendiente es **41 — CLAS B10.tif**.

## Quinta carga: lotes 41–111 (2026-11-04)

| Orden | Lote | Capa registrada | Teselas | Bytes PNG |
|---:|---|---|---:|---:|
| 41 | B10 | ambientes-b10-z21 | 568 | 1169339 |
| 42 | A8P | ambientes-a8p-z21 | 1200 | 2003411 |
| 43 | C8N | ambientes-c8n-z21 | 496 | 1846090 |
| 44 | C13P | ambientes-c13p-z21 | 474 | 1049565 |
| 45 | ER5P | ambientes-er5p-z21 | 495 | 1766159 |
| 46 | C11N | ambientes-c11n-z21 | 588 | 926202 |
| 47 | ER17 | ambientes-er17-z21 | 403 | 564547 |
| 48 | C4N | ambientes-c4n-z21 | 532 | 1291007 |
| 49 | ER4P | ambientes-er4p-z21 | 586 | 1614707 |
| 50 | C1 | ambientes-c1-z21 | 526 | 823892 |
| 51 | B12 | ambientes-b12-z21 | 411 | 686522 |
| 52 | ER16 | ambientes-er16-z21 | 397 | 698509 |
| 53 | C5N | ambientes-c5n-z21 | 578 | 1653624 |
| 54 | ER15 | ambientes-er15-z21 | 399 | 664912 |
| 55 | ER14 | ambientes-er14-z21 | 408 | 917856 |
| 56 | A7P | ambientes-a7p-z21 | 1449 | 1708304 |
| 57 | E13 | ambientes-e13-z21 | 733 | 1279119 |
| 58 | ER13 | ambientes-er13-z21 | 401 | 1007816 |
| 59 | A2C | ambientes-a2c-z21 | 335 | 547731 |
| 60 | C2 | ambientes-c2-z21 | 537 | 1116001 |
| 61 | A6N | ambientes-a6n-z21 | 595 | 887014 |
| 62 | B11 | ambientes-b11-z21 | 634 | 1662089 |
| 63 | A5N | ambientes-a5n-z21 | 576 | 647571 |
| 64 | C12N | ambientes-c12n-z21 | 521 | 1151585 |
| 65 | B18 | ambientes-b18-z21 | 724 | 1066183 |
| 66 | A11N | ambientes-a11n-z21 | 1672 | 2564938 |
| 67 | A3P | ambientes-a3p-z21 | 707 | 984376 |
| 68 | E3 | ambientes-e3-z21 | 374 | 1728657 |
| 69 | ER12 | ambientes-er12-z21 | 408 | 1123273 |
| 70 | B5 | ambientes-b5-z21 | 600 | 1466469 |
| 71 | B7 | ambientes-b7-z21 | 708 | 939138 |
| 72 | A4N | ambientes-a4n-z21 | 688 | 705957 |
| 73 | B19 | ambientes-b19-z21 | 735 | 703437 |
| 74 | B9 | ambientes-b9-z21 | 755 | 1512002 |
| 75 | B13N | ambientes-b13n-z21 | 943 | 2356477 |
| 76 | E16 | ambientes-e16-z21 | 640 | 2788088 |
| 77 | B21 | ambientes-b21-z21 | 840 | 2290602 |
| 78 | B16 | ambientes-b16-z21 | 913 | 1376621 |
| 79 | C3 | ambientes-c3-z21 | 759 | 1926078 |
| 80 | A7N | ambientes-a7n-z21 | 724 | 1000489 |
| 81 | E5 | ambientes-e5-z21 | 653 | 815031 |
| 82 | B13P | ambientes-b13p-z21 | 986 | 2229026 |
| 83 | C10 | ambientes-c10-z21 | 1021 | 3473362 |
| 84 | B8 | ambientes-b8-z21 | 1068 | 1609885 |
| 85 | E2 | ambientes-e2-z21 | 784 | 3906694 |
| 86 | E11 | ambientes-e11-z21 | 746 | 1129844 |
| 87 | E4 | ambientes-e4-z21 | 428 | 523333 |
| 88 | ER11 | ambientes-er11-z21 | 1200 | 3032590 |
| 89 | B15 | ambientes-b15-z21 | 1046 | 2354669 |
| 90 | B6 | ambientes-b6-z21 | 763 | 1835756 |
| 91 | C13N | ambientes-c13n-z21 | 1193 | 2904621 |
| 92 | A8N | ambientes-a8n-z21 | 872 | 1219510 |
| 93 | E1 | ambientes-e1-z21 | 883 | 3437949 |
| 94 | E10 | ambientes-e10-z21 | 1057 | 1005351 |
| 95 | 16P | ambientes-16p-z21 | 1135 | 2845713 |
| 96 | A3C | ambientes-a3c-z21 | 938 | 1022514 |
| 97 | B4 | ambientes-b4-z21 | 1021 | 1634644 |
| 98 | B3 | ambientes-b3-z21 | 1064 | 1810893 |
| 99 | E6 | ambientes-e6-z21 | 1056 | 1774085 |
| 100 | A9N | ambientes-a9n-z21 | 1000 | 1306263 |
| 101 | E7 | ambientes-e7-z21 | 1120 | 1672497 |
| 102 | C16 | ambientes-c16-z21 | 1742 | 3642477 |
| 103 | A3N | ambientes-a3n-z21 | 712 | 945431 |
| 104 | E12 | ambientes-e12-z21 | 1421 | 4630075 |
| 105 | E9 | ambientes-e9-z21 | 1378 | 1586967 |
| 106 | E8 | ambientes-e8-z21 | 1291 | 2161550 |
| 107 | B14N | ambientes-b14n-z21 | 2009 | 3759835 |
| 108 | A12 | ambientes-a12-z21 | 1839 | 1935027 |
| 109 | 10N | ambientes-10n-z21 | 1285 | 1575849 |
| 110 | B2 | ambientes-b2-z21 | 1857 | 4865245 |
| 111 | B17 | ambientes-b17-z21 | 2349 | 4153461 |

Se publicaron los 71 lotes solicitados: 61949 teselas y 123016504 bytes
(123,02 MB decimales de PNG). Los 111 lotes del inventario publicados suman
74723 teselas y 156085344 bytes; aparte se conserva la muestra A13-1.
El selector ofrece 112 mapas de ambientes, con nombres de lote y la casilla
Activar todos los lotes. Todos conservan zoom nativo 21 y comienzan apagados.

Comprobaciones completadas: decodificación y paleta de todos los PNG,
canal transparente, coordenadas XYZ, metadatos y SHA-256 de la transferencia.
Se descargó y comparó una tesela de detalle por lote mediante el dominio
público; las 42 entradas previas del registro se conservaron sin cambios.
No se reiniciaron servicios ni se modificaron TIFF originales.

La primera conexión de transferencia expiró; se reintentó correctamente sin
repetir conversiones y se verificó la integridad antes de publicar.

Los respaldos individuales están en `/root/backups/ambiente-<nombre-capa>-<fechaUTC>/`.
Esta tanda abarca desde `ambiente-ambientes-b10-z21-20261104T185935122885Z`
hasta `ambiente-ambientes-b17-z21-20261104T185954684982Z`.
El registro de publicación y verificación de esta tanda está en
`/tmp/rio-verde-lotes-41-111-20261104/publicacion.log` y `verificacion.json`
en el servidor; los respaldos permanentes permanecen en `/root/backups/`.

El siguiente archivo pendiente es **112 — CLAS 15.tif**. Tiene el mismo
peso que **113 — CLAS A15.tif**; todavía no se ha comprobado si son duplicados.

## Sexta carga: lotes 112–141, excluyendo duplicaciones (2026-11-04)

Se resolvieron los 30 archivos: 27 capas nuevas, dos archivos omitidos por
duplicación o variante del mismo lote, y A13-1 que ya estaba publicado.

| Orden | Lote | Capa registrada | Teselas | Bytes PNG |
|---:|---|---|---:|---:|
| 112 | 15 | ambientes-15-z21 | 2112 | 3424639 |
| 113 | A15 | ambientes-a15-z21 | 2112 | 2614930 |
| 114 | B1 | ambientes-b1-z21 | 2085 | 6376816 |
| 115 | C20 | ambientes-c20-z21 | 1647 | 2284432 |
| 116 | B14P | ambientes-b14p-z21 | 2737 | 5335879 |
| 117 | C19 | ambientes-c19-z21 | 1648 | 2483534 |
| 118 | A6P | ambientes-a6p-z21 | 1562 | 1876555 |
| 119 | C18 | ambientes-c18-z21 | 1790 | 2948145 |
| 120 | B23 | ambientes-b23-z21 | 2458 | 6319829 |
| 121 | C21 | ambientes-c21-z21 | 1735 | 2336443 |
| 122 | A5P | ambientes-a5p-z21 | 1694 | 2235392 |
| 123 | C22 | ambientes-c22-z21 | 1856 | 3804075 |
| 124 | A2P | ambientes-a2p-z21 | 1884 | 2228191 |
| 125 | 14-2 | ambientes-14-2-z21 | 1171 | 2221240 |
| 126 | A4P | ambientes-a4p-z21 | 1827 | 1983687 |
| 127 | A14 | ambientes-a14-z21 | 2405 | 2742012 |
| 128 | A13-2 | ambientes-a13-2-z21 | 1807 | 1811320 |
| 130 | C23 | ambientes-c23-z21 | 2019 | 4143857 |
| 132 | B20 | ambientes-b20-z21 | 3524 | 8002466 |
| 133 | C24 | ambientes-c24-z21 | 2283 | 5167064 |
| 135 | A16N | ambientes-a16n-z21 | 5362 | 8036974 |
| 136 | A16N-A16P | ambientes-a16n-a16p-z21 | 5362 | 7347496 |
| 137 | C25 | ambientes-c25-z21 | 2483 | 5051808 |
| 138 | A2N | ambientes-a2n-z21 | 1601 | 2575259 |
| 139 | C17 | ambientes-c17-z21 | 5374 | 11319179 |
| 140 | A1N | ambientes-a1n-z21 | 5377 | 9029422 |
| 141 | A1P | ambientes-a1p-z21 | 6759 | 11428324 |

Total de esta tanda: 72674 teselas y 125128968 bytes de PNG (125,13 MB).
Quedan 139 mapas de ambientes registrados. Las 113 entradas previas del registro
se conservaron sin cambios; no se reiniciaron servicios ni se modificaron TIFF originales.

### Exclusiones y mapas distintos

- **129, CLAS A13.tif**: misma clasificación visible que 128, A13-2 (cero diferencias en todos los píxeles).
- **134, A16N-A16P.tif**: variante del mismo nombre de lote que 136. Se conserva el archivo CLAS; no son idénticos: difieren 4151 píxeles (0,00080716 %).
- **131, A13-1.tif**: ya publicado; límites geográficos comprobados, sin volver a cargar.
- **112 y 113, 15 y A15**: conservados ambos; diferencia visible del 33,76205 %.
- **135 y 136, A16N y A16N-A16P**: conservados ambos; diferencia visible del 29,92219 %.

El detalle y los hashes están en [Revisión de duplicados](REVISION_DUPLICADOS_112_141.md)
y `PRUEBAS_DUPLICADOS_112_141.json`. Se compararon todos los píxeles de los grupos,
además de sus georreferencias; no se descartaron archivos solo por tamaño.

Todos los PNG nuevos se decodificaron y validaron en color, transparencia, coordenadas XYZ
y metadatos. La transferencia se verificó por SHA-256 y se comparó una tesela de detalle
por capa desde el dominio público.

Cada alta tiene respaldo individual en `/root/backups/ambiente-<capa>-<fechaUTC>/`.
Esta tanda abarca desde `ambiente-ambientes-15-z21-20261104T194753340332Z`
hasta `ambiente-ambientes-a1p-z21-20261104T194815980866Z`.
El registro de publicación y verificación está en
`/tmp/rio-verde-lotes-112-141-20261104/publicacion.log` y `verificacion.json` en el servidor.

Los **141 archivos del inventario quedaron evaluados y con estado documentado**.

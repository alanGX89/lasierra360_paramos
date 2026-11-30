# Ortofotos de BLOQUE Z

Origen: `F:\BLOQUE Z`. Carga autorizada el 2026-11-05, siguiendo el proceso
de las carpetas anteriores. Ver [inventario](LISTA_ORTOFOTOS.md).

Son tres TIFF, ordenados de menor a mayor peso: `Z9-Z10-Z11.tif`,
`Z5-Z6.tif` y `Z1 AL Z7.tif`. Se conserva cada nombre compuesto como una capa;
los nombres que comparten lotes no prueban que las fotografías sean duplicadas.
Los auxiliares `.aux.xml`, `.ovr` y los polígonos no son ortofotos adicionales.
`ORTOMOSAICO BLOQUE Z.tif.aux.xml` no tiene un TIFF correspondiente en la carpeta.

Los tres originales tienen cuatro bandas y CRS WGS 84 / UTM zona 20S.
La conversión conserva RGB y transparencia, reproyecta a EPSG:3857 y genera
PNG XYZ de 256 × 256 en niveles 14–21. Se ejecuta una conversión por vez,
sin modificar los TIFF originales, con los scripts del repositorio.

Las capas se registran como bloque Z, seleccionables y apagadas inicialmente
en **Capas → Ortomosaicos**. No requieren cambios de interfaz ni reinicios.

Se reutilizan `preparar_ortofoto.py`, `empaquetar_ortofoto.py` y el publicador
compartido de `cargar_ambiente.py`. Se transportan mediante SFTP con clave de
host verificada. El publicador valida SHA-256, rechaza sobrescrituras,
respalda el registro y lo actualiza con bloqueo y reemplazo atómico.
Las contraseñas no se guardan en archivos.

Antes de publicar había **210 entradas: 139 ambientes y 71 ortofotos**.
Respaldo de referencia:
`/root/backups/ortofotos-bloque-z-20261105T141703Z/registro.json`.

`verificar_ortofotos_servidor.py` comprueba que todas esas entradas anteriores
permanezcan idénticas, cuenta teselas y bytes y compara mediante SHA-256
una tesela pública por nivel y capa. El manifiesto está en
[MANIFIESTO.json](MANIFIESTO.json). Solo se marca una imagen como cargada
después de su publicación y comprobación pública.

Teselas preparadas en `%TEMP%\ortofoto-<nombre>-z21`; paquetes de transporte
en `%TEMP%\ortofotos-z-envios`. Los metadatos y teselas locales se conservan.

Carga finalizada: **3 TIFF cargados y verificados, 0 pendientes**;
**9.810 teselas y 1.148.945.468 bytes**. Registro final: **213 entradas**,
139 ambientes y 74 ortofotos. Ver [resultados](CARGAS_REALIZADAS.md).

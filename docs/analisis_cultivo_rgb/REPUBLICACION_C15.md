# Republicación C15N y C15P

Realizada el 6 de noviembre de 2026 a las 17:45 (Bolivia).

- C15N: 412 teselas; C15P: 349 teselas.
- Se volvieron a transferir las teselas locales preparadas de los TIFF originales, sin regenerarlas ni modificar sus colores o georreferenciación.
- La comparación SHA-256 de las 761 teselas anteriores coincidió con las locales: no se detectaron archivos faltantes o corruptos en esa carga.
- Se publicaron carpetas nuevas con sufijo `-rev-20261106T214513Z` y se actualizaron únicamente las URL de estas dos capas. Esto evita reutilizar la caché de las direcciones anteriores.
- Se verificó una descarga pública por cada nivel 14–21 de ambas capas (16 comprobaciones), comparando sus hashes con los archivos transferidos.
- Permanecen 353 entradas en el registro; las otras 351 no se modificaron. Se conservaron las carpetas anteriores.

Respaldo del registro anterior y comprobaciones: `/root/backups/republicacion-c15-rgb-20261106T214513Z/`.
Evidencia local: [VERIFICACION_REPUBLICACION_C15.json](VERIFICACION_REPUBLICACION_C15.json).
Script ejecutado: [republicar_c15_rgb.py](../../scripts/republicar_c15_rgb.py).

## Calidad del origen

Los archivos `LOTE C15N SATELITE RECORTADO.rgb.tif` y `LOTE C15P SATELITE RECORTADO.rgb.tif` tienen 67 × 65 y 66 × 63 píxeles, respectivamente, y aproximadamente 5 metros por píxel. Se inspeccionaron visualmente: la pixelación ya está presente en el origen y generar teselas hasta nivel 21 no añade detalle. No se atribuye la incidencia reportada a una causa confirmada en la interfaz; la verificación comprueba integridad y entrega de teselas.

Para usar las nuevas URL, recargar la aplicación y activar C15N o C15P en «analisis de cultivo rgb». Otras capas superpuestas pueden cubrir la imagen RGB si también están activadas.

# Boceto de siembra en mapa

En Campaña → Planificación, la pestaña **Boceto en mapa** permite dibujar opciones de arroz, soya, sorgo y girasol. También se puede usar antes de crear el Programa Maestro formal.

1. Elegir el cultivo o agregar otra opción de variedad/semilla. Las variedades activas del catálogo se sugieren por cultivo; también se puede escribir una opción sin modificar ese catálogo.
2. Marcar un lote completo, dibujar polígonos/rectángulos, pintar con pincel o partir el lote y pintar sus partes. El botón Mover permite volver a navegar. Los cortes son ayudas temporales; las áreas pintadas sí se guardan.
3. Guardar el boceto por campaña. Se pueden añadir notas y consultar las hectáreas aproximadas por lote. Las superposiciones se avisan; no se suman dos veces en el total cubierto.

El boceto es una propuesta ajustable incluso si el Programa Maestro está aprobado. No cambia su línea base, sus cifras ni las siembras reales. No genera movimientos de inventario.

## Conservación de información

- La migración `040_plan_bocetos.sql` únicamente crea `plan_bocetos`; no altera tablas existentes. La relación con `campanias` no tiene borrado en cascada.
- Los endpoints nuevos son GET y PUT `/api/produccion/planes/:campania_id/boceto`. Solo el PUT escribe, exclusivamente en `plan_bocetos`, con permiso `plan:editar` y revisión concurrente para evitar sobrescrituras entre tablets.
- Los lotes y las teselas existentes se consultan como referencia. El motor `MapaAplicacion` se reutiliza con un adaptador local, sin modificarlo ni guardar geometría en el módulo Mapas.
- Combustible, monitoreo, inventario general, transporte autorizado y comedor no reciben escrituras desde esta función.
- Los cambios sin guardar se mantienen en memoria al cambiar de pestaña/campaña en la sesión. Al cerrar o recargar se muestra el aviso del navegador. Guardar conserva el trabajo en el servidor. Descargar produce una copia JSON, útil también si hay un conflicto de versiones; no hay importación automática de esa copia.
- El respaldo habitual de la base incluye la tabla nueva. No se necesitan ortofotos en el respaldo para guardar estos bocetos. No se modifica el procedimiento habitual de despliegue.

## Verificación sin datos de producción

```bash
node --test tests/plan-boceto.unit.cjs
node tests/plan-boceto.browser.cjs
```

La primera prueba usa una base simulada; no carga `.env`. La segunda inicia un servidor local con datos ficticios y Chrome oculto; necesita conexión para las librerías CDN del editor. En otro sistema, configurar `CHROME_PATH` con la ruta del navegador. Ninguna ejecuta el servidor ERP ni sus migraciones. No usar la suite general `npm test` sobre producción.

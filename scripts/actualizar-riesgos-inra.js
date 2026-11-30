/**
 * Descarga manual de las capas de amenaza climática del INRA (SINACAR):
 * inundación, sequía, helada, granizo y CUMAT para toda Bolivia.
 *
 * Uso: node scripts/actualizar-riesgos-inra.js
 *
 * Esto mismo corre solo, automáticamente, el día 1 de cada mes (ver
 * RiesgosInraService.iniciar() en src/backend/init.js) — este script es para
 * forzar una actualización manual sin esperar al próximo mes, por ejemplo
 * después de enterarse de que el INRA publicó una versión nueva de una capa.
 */
// OJO: este archivo ES el proceso hijo que RiesgosInraService lanza aparte
// (para no tumbar el servidor API si se queda sin memoria — ver el
// comentario en ese archivo). Por eso llama a actualizarTodas() directo y
// no a servicio.actualizarAhora(), que relanzaría este mismo script en un
// bucle infinito de procesos hijos.
const { actualizarTodas } = require('../src/backend/services/RiesgosInraService');

(async () => {
    await actualizarTodas();
    process.exit(0);
})().catch((err) => {
    console.error('Error actualizando capas de riesgo del INRA:', err);
    process.exit(1);
});

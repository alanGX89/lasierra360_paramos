/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * INFORME DE APLICACIONES FITOSANITARIAS EN PDF — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Una fila por Orden de Aplicación con el estado de todo su ciclo:
 * OA → Nota de Salida → Devolución → Descargo. Respeta los mismos filtros
 * (estado, fechas, campaña) y el mismo recorte por rol que la pantalla
 * "Aplicaciones Fitosanitarias" (OrdenAplicacionController.flujoCompleto).
 *
 * Datos ya resueltos por OrdenAplicacionService.obtenerFlujoCompleto(filtros).
 */
'use strict';

const { C, num, fecha, ahora, crearDocumento, encabezado, Pagina, columnas } = require('./ReportePdfBase');

const TEXTO_ESTADO = {
    oa: { borrador: 'Borrador', pendiente: 'Pendiente', aprobada: 'Aprobada', rechazada: 'Rechazada', ejecutada: 'Ejecutada', cancelada: 'Cancelada' },
    ns: { pendiente: 'Pendiente', despachada: 'Despachada', entregada: 'Entregada', cancelada: 'Cancelada' },
    dev: { pendiente: 'Pendiente', aprobada: 'Aprobada', rechazada: 'Rechazada', procesada: 'Procesada' },
    da: { borrador: 'Borrador', registrado: 'Registrado', pendiente_aprobacion: 'Pend. aprobación', validado: 'Validado' }
};
const COLOR_ESTADO = {
    oa: { aprobada: C.azul, ejecutada: C.verde, rechazada: C.rojo, cancelada: C.rojo },
    ns: { entregada: C.verde, despachada: C.azul, cancelada: C.rojo },
    dev: { procesada: C.verde, aprobada: C.azul, rechazada: C.rojo },
    da: { validado: C.verde, pendiente_aprobacion: C.ambar, registrado: C.azul }
};
const texto = (tipo, estado) => (estado ? (TEXTO_ESTADO[tipo][estado] || estado) : '—');
const color = (tipo, estado) => (estado && COLOR_ESTADO[tipo][estado]) || C.tenue;

const nombreFiltro = (filtros) => {
    const f = [];
    if (filtros.estado) f.push(`Estado OA: ${TEXTO_ESTADO.oa[filtros.estado] || filtros.estado}`);
    if (filtros.fechaDesde) f.push(`Desde ${fecha(filtros.fechaDesde)}`);
    if (filtros.fechaHasta) f.push(`Hasta ${fecha(filtros.fechaHasta)}`);
    if (filtros.campania) f.push(`Campaña: ${filtros.campania}`);
    return f;
};

class SeguimientoFlujoPdfService {
    static async generar(datos = [], filtros = {}, usuario = '') {
        const generado = ahora();
        const totalOA = datos.length;
        const conNS = datos.filter(d => d.ns_id).length;
        const conDev = datos.filter(d => d.dev_id).length;
        const cicloCompleto = datos.filter(d => d.da_estado === 'validado').length;

        const buffer = await crearDocumento(
            'Informe de Aplicaciones Fitosanitarias',
            `Informe de Aplicaciones Fitosanitarias · generado el ${generado}`,
            (doc) => {
                const p = new Pagina(doc);
                encabezado(doc, {
                    titulo: 'Informe de Aplicaciones Fitosanitarias',
                    periodo: 'Orden de Aplicación → Nota de Salida → Devolución → Descargo',
                    formato: 'FLUJO_APLICACIONES',
                    filtros: nombreFiltro(filtros),
                    usuario, generado
                });

                p.tarjetas([
                    ['Órdenes', num(totalOA, 0), C.titulo],
                    ['Con nota de salida', num(conNS, 0), C.azul],
                    ['Con devolución', num(conDev, 0), C.ambar],
                    ['Ciclo completo (descargo validado)', num(cicloCompleto, 0), C.verde]
                ]);

                p.titulo('Detalle por orden');
                if (!datos.length) { p.vacio('No hay órdenes con estos filtros.'); return; }

                const cols = columnas([
                    { t: 'Orden', w: 68 }, { t: 'Fecha', w: 58 }, { t: 'Técnico', w: 95 }, { t: 'Cultivo', w: 70 },
                    { t: 'Área (ha)', w: 52, a: 'right' },
                    { t: 'OA', w: 70 }, { t: 'Nota de salida', w: 100 }, { t: 'Devolución', w: 100 }, { t: 'Descargo', w: 0 }
                ]);
                p.tabla(cols, datos.map(d => ({
                    celdas: [
                        { texto: d.numero_orden || '—', negrita: true },
                        fecha(d.fecha_orden),
                        d.tecnico || '—',
                        d.cultivo || '—',
                        num(d.area_total, 2),
                        { texto: texto('oa', d.oa_estado), color: color('oa', d.oa_estado), negrita: true },
                        d.ns_id ? { texto: `${texto('ns', d.ns_estado)} · ${d.numero_ns || ''}`, color: color('ns', d.ns_estado) } : { texto: '— sin crear', color: C.tenue },
                        d.dev_id ? { texto: `${texto('dev', d.dev_estado)} · ${d.numero_dev || ''}`, color: color('dev', d.dev_estado) } : { texto: '— sin crear', color: C.tenue },
                        d.da_id ? { texto: `${texto('da', d.da_estado)} · ${d.numero_da || ''}`, color: color('da', d.da_estado) } : { texto: '— sin crear', color: C.tenue }
                    ]
                })));
                p.nota('OA = Orden de Aplicación. "— sin crear" indica que esa etapa todavía no se registró para esa orden.');
                p.firmas(['Elaborado por', 'Revisado por']);
            });
        return { buffer, nombre: `aplicaciones_fitosanitarias_${new Date().toISOString().slice(0, 10)}.pdf` };
    }
}

module.exports = SeguimientoFlujoPdfService;

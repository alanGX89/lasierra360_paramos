/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * PDF DE PRODUCCIÓN — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *   siembra(campaña)        Control de Siembra (RV.FPRO.03.1): resumen por variedad y
 *                           una fila por lote con DDS y fecha estimada de cosecha
 *   preparacion(campaña)    Preparación del Área (RV.FPRO.02.1): la tabla del formulario
 *                           (Nº, lote, área, fechas, condición inicial, labor y máquina,
 *                           oportunidades, V°B°); con ?id, la orden completa en 4 bloques
 *   plan(campaña)           Programa Maestro de Campaña (RV.FPRO.01.1): las 5 pestañas,
 *                           necesidad de insumos, cronograma y presupuesto
 * A4 apaisado con la base común (ReportePdfBase) y el recuadro de control de Río Verde.
 */
'use strict';

const db = require('../config/database');
const SiembraService = require('./SiembraService');
const PreparacionService = require('./PreparacionService');
const PlanCampaniaService = require('./PlanCampaniaService');
const { ErrorProduccion } = require('./ProduccionComun');
const { MARGEN, UTIL, C, num, fecha, ahora, crearDocumento, encabezado, Pagina, columnas } = require('./ReportePdfBase');

const norm = (v) => String(v ?? '').trim().toLowerCase();
const ha = (v) => (v === null || v === undefined || v === '' ? '—' : num(v, 2));
const bs = (v) => (v === null || v === undefined ? '—' : 'Bs ' + num(v, 0));
const CAL = { bien: 'Bien', atencion: 'Atención', mal: 'Mal' };
const CAL_COLOR = { bien: C.verde, atencion: C.ambar, mal: C.rojo };

async function campania(id) {
    const c = (await db.query('SELECT id, codigo, nombre FROM campanias WHERE id = $1', [id])).rows[0];
    if (!c) throw new ErrorProduccion(404, 'Campaña no encontrada');
    return c;
}
const archivo = (pre, c) => `${pre}_${c.codigo.replace(/[^A-Za-z0-9-]/g, '_')}.pdf`;

class ProduccionPdfService {
    // ── Control de Siembra ───────────────────────────────────────────────────
    static async siembra(campaniaId, usuario) {
        const c = await campania(campaniaId);
        const [filas, r] = await Promise.all([SiembraService.listar({ campania_id: campaniaId }), SiembraService.resumen(campaniaId)]);
        const generado = ahora();
        const buffer = await crearDocumento(`Control de Siembra ${c.codigo}`, `Control de Siembra · ${c.codigo} · generado el ${generado}`, (doc) => {
            const p = new Pagina(doc);
            encabezado(doc, { titulo: 'Control de Siembra', periodo: `Campaña ${c.codigo} · ${c.nombre}`, formato: 'CONTROL_SIEMBRA', usuario, generado });
            const t = r.totales;
            p.titulo('Resumen de la campaña', 80);
            p.tarjetas([
                ['Ha planificadas', ha(t.ha_plan)], ['Ha habilitadas', ha(t.ha_habilitada)], ['Ha sembradas', ha(t.ha_sembrada), C.titulo],
                ['Avance de siembra', t.avance_pct === null ? '—' : num(t.avance_pct, 1) + ' %', C.verde], ['Ha perdidas', ha(t.ha_perdida), t.ha_perdida ? C.rojo : null],
                ['Ha cosechadas', ha(t.ha_cosechada)]
            ]);
            p.titulo('Por variedad', 80);
            p.tabla(columnas([{ t: 'Variedad', w: 150 }, { t: 'Cultivo', w: 90 }, { t: 'Lotes', w: 55, a: 'right' }, { t: 'Ha plan', w: 85, a: 'right' },
                { t: 'Ha habilitadas', w: 90, a: 'right' }, { t: 'Ha sembradas', w: 90, a: 'right' }, { t: 'Avance', w: 70, a: 'right' }, { t: 'Ha perdidas', w: 70, a: 'right' }, { t: 'Ha cosechadas', a: 'right' }]),
                r.por_variedad.map(g => ({ celdas: [{ texto: g.variedad, negrita: true }, g.cultivo, g.lotes, ha(g.ha_plan), ha(g.ha_habilitada), ha(g.ha_sembrada),
                    g.avance_pct === null ? '—' : num(g.avance_pct, 1) + ' %', ha(g.ha_perdida), ha(g.ha_cosechada)] })),
                { total: ['TOTAL', '', t.lotes, ha(t.ha_plan), ha(t.ha_habilitada), ha(t.ha_sembrada), t.avance_pct === null ? '—' : num(t.avance_pct, 1) + ' %', ha(t.ha_perdida), ha(t.ha_cosechada)] });

            p.titulo('Siembra por lote', 80);
            if (!filas.length) p.vacio('Todavía no hay siembras registradas en esta campaña.');
            else {
                p.tabla(columnas([{ t: 'Lote', w: 52 }, { t: 'Á. habil.', w: 48, a: 'right' }, { t: 'Cultivo · uso', w: 70 }, { t: 'Variedad', w: 70 }, { t: 'Ha sembr.', w: 50, a: 'right' },
                    { t: 'Siembra inicial', w: 62 }, { t: 'Siembra final', w: 62 }, { t: 'Ciclo', w: 34, a: 'right' }, { t: 'DDS', w: 32, a: 'right' }, { t: 'Cosecha est.', w: 60 },
                    { t: 'Estado del cultivo', w: 82 }, { t: 'Ha perd.', w: 42, a: 'right' }, { t: 'Ha a cosechar', w: 55, a: 'right' }, { t: 'Liberado' }]),
                    filas.map(s => ({ celdas: [{ texto: s.lote, negrita: true }, ha(s.area_habilitada), [s.cultivo, s.uso].filter(Boolean).join(' · '), s.variedad || '—', ha(s.area_ha),
                        fecha(s.fecha_siembra), fecha(s.fecha_siembra_final), s.ciclo, s.dds === null ? '—' : s.dds,
                        { texto: fecha(s.fecha_estimada_cosecha), color: s.dias_para_cosecha !== null && s.dias_para_cosecha <= 15 ? C.ambar : null },
                        s.estado_cultivo_mostrado ? s.estado_cultivo_mostrado + (s.estado_cultivo_auto ? ' *' : '') : '—', ha(s.ha_perdidas), ha(s.ha_a_cosechar),
                        s.sin_liberar ? { texto: 'No', color: C.rojo } : { texto: 'Sí', color: C.verde }] })));
                p.nota('Fecha estimada de cosecha = siembra final + ciclo de la variedad + 5 días. DDS: días desde la siembra inicial. * Estado sugerido por los DDS (nadie lo anotó).');
            }
            const sinLib = r.alertas.sin_liberar;
            if (sinLib.length) {
                p.titulo('Sembrados sin lote liberado (RV.PPRO.04 · requisitos previos)', 80);
                p.tabla(columnas([{ t: 'Lote', w: 80 }, { t: 'Variedad', w: 110 }, { t: 'Motivo registrado' }]),
                    sinLib.map(a => ({ celdas: [a.lote, a.variedad || '—', a.motivo || { texto: 'Sin motivo', color: C.rojo }] })));
            }
            p.firmas(['Administrador de Campo', 'Coordinador de Campo', 'Gerencia']);
        });
        return { buffer, nombre: archivo('Control_Siembra', c) };
    }

    // ── Preparación del Área ─────────────────────────────────────────────────
    static async preparacion(campaniaId, id, usuario) {
        if (id) return this._preparacionDetalle(id, usuario);
        const c = await campania(campaniaId);
        const lista = (await PreparacionService.listar({ campania_id: campaniaId })).filter(x => x.estado !== 'anulada');
        const t = PreparacionService.resumir(lista);
        const generado = ahora();
        const buffer = await crearDocumento(`Preparación del Área ${c.codigo}`, `Preparación del Área · ${c.codigo} · generado el ${generado}`, (doc) => {
            const p = new Pagina(doc);
            encabezado(doc, { titulo: 'Preparación del Área', periodo: `Campaña ${c.codigo} · ${c.nombre}`, formato: 'PREPARACION_AREA', usuario, generado });
            p.tarjetas([['Órdenes', num(t.ordenes, 0)], ['Programadas', num(t.programadas, 0)], ['En labores', num(t.en_labores, 0), C.ambar], ['Liberadas', num(t.liberadas, 0), C.verde],
                ['Ha liberadas', ha(t.ha_liberadas), C.titulo], ['Horas máquina', num(t.horas, 1)], ['Diésel (L)', num(t.diesel_l, 0)]]);
            if (!lista.length) { p.vacio('No hay órdenes de preparación en esta campaña.'); return; }
            const cond = (x) => {
                const partes = [];
                if (x.insp_accesos) partes.push('Accesos: ' + CAL[x.insp_accesos]);
                if (x.insp_malezas) partes.push('Malezas: ' + CAL[x.insp_malezas]);
                if (x.clima) partes.push('Clima: ' + x.clima);
                return partes.join(' · ') || (x.insp_fecha ? 'Inspeccionado' : 'Sin inspección');
            };
            p.tabla(columnas([{ t: 'Nº', w: 28, a: 'right' }, { t: 'Lote', w: 55 }, { t: 'Área (ha)', w: 50, a: 'right' }, { t: 'Fechas (inicio - fin)', w: 92 },
                { t: 'Condición inicial (accesos / malezas / clima)', w: 175 }, { t: 'Labor y maq. (OK?)', w: 150 }, { t: 'Oportunidades', w: 130 }, { t: 'V°B° / firma' }]),
                lista.map(x => ({ celdas: [x.numero, { texto: x.lote, negrita: true }, ha(x.lib_area_habilitada || x.area_ha),
                    `${fecha(x.fecha_inicio)} - ${fecha(x.fecha_fin)}`, cond(x),
                    x.labores ? `${x.labores_hechas} (OK)` : 'Sin labores', x.oportunidades || '—',
                    x.estado === 'liberada' ? { texto: 'Liberado · ' + (x.liberado_por || ''), color: C.verde } : { texto: x.estado === 'en_labores' ? 'En labores' : 'Programada', color: C.ambar }] })));
            p.nota('"OK" en labor y maquinaria: cada labor registrada pasó la revisión de la máquina (RV.PPRO.02 §4.8). El detalle de cada orden sale en su propio PDF.');
            p.firmas(['Coordinador de Campo', 'Administrador de Campo', 'Gerencia']);
        });
        return { buffer, nombre: archivo('Preparacion_Area', c) };
    }

    static async _preparacionDetalle(id, usuario) {
        const x = await PreparacionService.detalle(id);
        const generado = ahora();
        const buffer = await crearDocumento(`Preparación del Área ${x.lote}`, `Preparación del Área · ${x.campania} · lote ${x.lote} · generado el ${generado}`, (doc) => {
            const p = new Pagina(doc);
            encabezado(doc, { titulo: 'Control Integral de Preparación del Área', periodo: `Orden N° ${x.numero} · Lote ${x.lote} · Campaña ${x.campania}`, formato: 'PREPARACION_AREA', usuario, generado });
            p.titulo('Bloque 1 · Contexto y planificación', 80);
            p.tabla(columnas([{ t: 'Lote', w: 80 }, { t: 'Área (ha)', w: 70, a: 'right' }, { t: 'Cultivo a establecer', w: 110 }, { t: 'Sistema de preparación', w: 120 },
                { t: 'Fechas', w: 120 }, { t: 'Clima', w: 110 }, { t: 'Cultivo anterior' }]),
                [{ celdas: [{ texto: x.lote, negrita: true }, ha(x.area_ha), x.cultivo_establecer || '—', x.sistema_preparacion || '—', `${fecha(x.fecha_inicio)} - ${fecha(x.fecha_fin)}`, x.clima || '—', x.cultivo_anterior || '—'] }]);

            p.titulo('Bloque 2 · Inspección inicial', 80);
            p.tabla(columnas([{ t: 'Fecha', w: 70 }, { t: 'Accesos', w: 80 }, { t: 'Drenajes', w: 80 }, { t: 'Erosión', w: 80 }, { t: 'Compactación', w: 90 }, { t: 'Malezas', w: 80 }, { t: 'Observaciones' }]),
                [{ celdas: [fecha(x.insp_fecha), ...['accesos', 'drenajes', 'erosion', 'compactacion', 'malezas'].map(k => {
                    const v = x['insp_' + k]; return v ? { texto: CAL[v], color: CAL_COLOR[v] } : '—'; }), x.insp_observaciones || '—'] }]);
            const riesgos = x.riesgos.filter(r => r.tipo === 'riesgo'), ops = x.riesgos.filter(r => r.tipo === 'oportunidad');
            p.titulo('Riesgos operativos y su medida (6.1.2)', 80);
            if (!riesgos.length) p.vacio('Sin riesgos identificados.');
            else p.tabla(columnas([{ t: 'Riesgo', w: 230 }, { t: 'Medida de mitigación', w: 230 }, { t: 'Estado', w: 70 }, { t: 'Cómo quedó' }]),
                riesgos.map(r => ({ celdas: [r.descripcion, r.accion || '—', r.estado === 'cerrado' ? { texto: 'Cerrado', color: C.verde } : { texto: 'Abierto', color: C.rojo }, r.resultado || '—'] })));
            p.titulo('Oportunidades de mejora y evaluación de su eficacia (6.1.3)', 80);
            if (!ops.length) p.vacio('Sin oportunidades registradas.');
            else p.tabla(columnas([{ t: 'Oportunidad', w: 230 }, { t: 'Cómo se evalúa su eficacia', w: 230 }, { t: 'Estado', w: 70 }, { t: 'Resultado' }]),
                ops.map(r => ({ celdas: [r.descripcion, r.accion || '—', r.estado === 'cerrado' ? 'Evaluada' : 'En seguimiento', r.resultado || '—'] })));
            if (x.suelo_requerido || x.suelo_fecha) {
                p.titulo('Muestreo y análisis de suelo', 80);
                p.tabla(columnas([{ t: 'Fecha', w: 70 }, { t: 'Laboratorio', w: 120 }, { t: 'pH', w: 45, a: 'right' }, { t: 'Textura', w: 90 }, { t: 'M.O. %', w: 55, a: 'right' },
                    { t: 'Salinidad', w: 80 }, { t: 'Nutrientes', w: 150 }, { t: 'Enmiendas requeridas' }]),
                    [{ celdas: [fecha(x.suelo_fecha), x.suelo_laboratorio || '—', x.suelo_ph ?? '—', x.suelo_textura || '—', x.suelo_mo ?? '—', x.suelo_salinidad || '—', x.suelo_nutrientes || '—', x.suelo_enmiendas || '—'] }]);
            }

            p.titulo('Bloque 3 · Ejecución y maquinaria', 80);
            const labores = x.labores.filter(l => !l.anulada);
            if (!labores.length) p.vacio('Sin labores registradas.');
            else p.tabla(columnas([{ t: 'Fecha', w: 60 }, { t: 'Labor', w: 100 }, { t: 'Máquina', w: 100 }, { t: 'Implemento', w: 85 }, { t: 'Operador', w: 100 },
                { t: 'Ha', w: 50, a: 'right' }, { t: 'Horas', w: 45, a: 'right' }, { t: 'Diésel L', w: 55, a: 'right' }, { t: 'Costo Bs', w: 65, a: 'right' }, { t: 'Revisión máq.' }]),
                labores.map(l => ({ celdas: [fecha(l.fecha), l.labor, l.tractor || l.maquina || '—', l.implemento || '—', l.operador || '—', ha(l.ha), l.horas ?? '—', l.diesel_l ?? '—',
                    l.costo_bs === null ? '—' : num(l.costo_bs, 0), Object.keys(l.checklist || {}).length ? { texto: 'OK (7/7)', color: C.verde } : 'No aplica'] })),
                { total: ['', 'TOTAL', '', '', '', ha(labores.reduce((t, l) => t + Number(l.ha || 0), 0)), num(labores.reduce((t, l) => t + Number(l.horas || 0), 0), 1),
                    num(labores.reduce((t, l) => t + Number(l.diesel_l || 0), 0), 0), num(labores.reduce((t, l) => t + Number(l.costo_bs || 0), 0), 0), ''] });
            const enm = x.enmiendas.filter(e => !e.anulada);
            if (enm.length) {
                p.tabla(columnas([{ t: 'Fecha', w: 60 }, { t: 'Enmienda', w: 120 }, { t: 'Producto', w: 180 }, { t: 'Cantidad', w: 80, a: 'right' }, { t: 'Ha', w: 60, a: 'right' }, { t: 'Nota de salida', w: 100 }, { t: 'Observaciones' }]),
                    enm.map(e => ({ celdas: [fecha(e.fecha), e.enmienda, e.producto || '—', `${num(e.cantidad, 2)} ${e.unidad || ''}`, ha(e.ha), e.nota_salida || '—', e.observaciones || '—'] })));
            }
            p.titulo('Desvíos y contingencias', 80);
            if (!x.desvios.length) p.vacio('Sin desvíos registrados.');
            else p.tabla(columnas([{ t: 'Fecha', w: 60 }, { t: 'Tipo', w: 95 }, { t: 'Qué pasó', w: 200 }, { t: 'Impacto / acción', w: 170 }, { t: 'Estado', w: 60 }, { t: 'Cierre' }]),
                x.desvios.map(d => ({ celdas: [fecha(d.fecha), d.tipo, d.descripcion, [d.impacto, d.accion].filter(Boolean).join(' · ') || '—',
                    d.estado === 'cerrado' ? { texto: 'Cerrado', color: C.verde } : { texto: 'Abierto', color: C.rojo }, d.cierre ? `${d.cierre} (${d.cerrado_por || ''})` : '—'] })));

            p.titulo('Bloque 4 · Inspección final y liberación', 80);
            const ok = (v) => (v ? { texto: 'OK', color: C.verde } : '—');
            p.tabla(columnas([{ t: 'Nivelación', w: 75 }, { t: 'Drenajes', w: 70 }, { t: 'Humedad', w: 70 }, { t: 'Sin obstáculos', w: 85 }, { t: 'Condiciones', w: 80 },
                { t: 'Área habilitada', w: 90, a: 'right' }, { t: 'Estado', w: 110 }, { t: 'Observaciones' }]),
                [{ celdas: [ok(x.lib_nivelacion), ok(x.lib_drenajes), ok(x.lib_humedad), ok(x.lib_obstaculos), ok(x.lib_condiciones), ha(x.lib_area_habilitada),
                    x.estado === 'liberada' ? { texto: 'LIBERADO', color: C.verde, negrita: true } : { texto: x.estado === 'anulada' ? 'Anulada' : 'Pendiente', color: C.ambar }, x.lib_observaciones || '—'] }]);
            if (x.estado === 'liberada') {
                p.espacio(80);
                const y = doc.y + 4;
                if (x.lib_firma) {
                    try { doc.image(Buffer.from(x.lib_firma.split(',')[1], 'base64'), MARGEN, y, { fit: [200, 55] }); } catch (_) { /* firma ilegible: queda el nombre */ }
                }
                doc.moveTo(MARGEN, y + 58).lineTo(MARGEN + 220, y + 58).lineWidth(0.8).strokeColor(C.texto).stroke();
                doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.texto).text(`V°B° ${x.liberado_por || ''}`, MARGEN, y + 62, { width: 300 });
                doc.font('Helvetica').fontSize(7.5).fillColor(C.tenue).text(`Coordinador de Campo · liberado el ${new Date(x.liberado_en).toLocaleString('es-BO', { timeZone: 'America/La_Paz' })}`, MARGEN, y + 74, { width: 400 });
                doc.y = y + 92; doc.x = MARGEN;
            } else if (x.requisitos.length) {
                p.nota('Falta para liberar: ' + x.requisitos.join(' · '));
            }
        });
        return { buffer, nombre: `Preparacion_Area_${x.campania.replace(/[^A-Za-z0-9-]/g, '_')}_${x.lote.replace(/\s+/g, '_')}.pdf` };
    }

    // ── Programa Maestro de Campaña ──────────────────────────────────────────
    static async plan(campaniaId, usuario) {
        const c = await campania(campaniaId);
        const pl = await PlanCampaniaService.plan(campaniaId);
        if (!pl) throw new ErrorProduccion(404, 'Esta campaña todavía no tiene Programa Maestro');
        const generado = ahora();
        const t = pl.totales;
        const buffer = await crearDocumento(`Programa Maestro ${c.codigo}`, `Programa Maestro de Campaña · ${c.codigo} · generado el ${generado}`, (doc) => {
            const p = new Pagina(doc);
            encabezado(doc, { titulo: 'Programa Maestro de Campaña Agrícola', periodo: `Campaña ${c.codigo} · ${c.nombre}`, formato: 'PROGRAMA_MAESTRO', usuario, generado,
                filtros: [pl.estado === 'aprobado' ? `APROBADO por ${pl.aprobado_por} el ${new Date(pl.aprobado_en).toLocaleDateString('es-BO', { timeZone: 'America/La_Paz' })}` : 'BORRADOR (proyección, sin aprobar)',
                    `Tipo de cambio Bs ${num(pl.tipo_cambio, 2)} por US$`] });
            p.tarjetas([['Lotes', num(t.lotes, 0)], ['Ha planificadas', ha(t.ha), C.titulo], ['Producción esperada', t.produccion_t ? num(t.produccion_t, 0) + ' t' : '—'],
                ['Costo directo', bs(t.costo_bs)], ['Costo por ha', bs(t.costo_ha_bs)], ['Ingreso esperado', bs(t.ingreso_bs)], ['Margen esperado', bs(t.margen_bs), t.margen_bs < 0 ? C.rojo : C.verde]]);
            p.titulo('Índice del programa', 80);
            p.tabla(columnas([{ t: 'Módulo de planificación', w: 220 }, { t: 'Responsable', w: 200 }, { t: '% de llenado', w: 90, a: 'right' }, { t: 'Detalle' }]),
                pl.indice.map(i => ({ celdas: [{ texto: i.modulo, negrita: true }, i.responsable, { texto: i.avance + ' %', color: i.avance >= 100 ? C.verde : (i.avance ? C.ambar : C.rojo) }, i.detalle] })));

            p.titulo('1. Plan de siembra', 80);
            if (!pl.lotes.length) p.vacio('Sin lotes en el plan.');
            else p.tabla(columnas([{ t: 'Lote', w: 50 }, { t: 'Ha', w: 48, a: 'right' }, { t: 'Cultivo · uso', w: 72 }, { t: 'Variedad', w: 70 }, { t: 'Preparación', w: 75 },
                { t: 'Siembra est.', w: 60 }, { t: 'Densidad', w: 60 }, { t: 'Rend. meta', w: 52, a: 'right' }, { t: 'Producción t', w: 60, a: 'right' }, { t: 'Paquete', w: 100 }, { t: 'Costo/ha Bs', w: 60, a: 'right' }, { t: 'Maquinaria' }]),
                pl.lotes.map(l => ({ celdas: [{ texto: l.lote, negrita: true }, ha(l.area_ha), [l.cultivo, l.uso].filter(Boolean).join(' · '), l.variedad || '—', l.sistema_preparacion || '—',
                    fecha(l.fecha_siembra_est), l.densidad || '—', l.rendimiento_meta ?? '—', l.produccion_t === null ? '—' : num(l.produccion_t, 1), l.paquete || '—',
                    l.costo_ha_bs === null ? '—' : num(l.costo_ha_bs, 0), l.maquinaria || '—'] })),
                { total: ['TOTAL', ha(t.ha), '', '', '', '', '', t.rend_meta ?? '', num(t.produccion_t, 1), '', t.costo_ha_bs === null ? '' : num(t.costo_ha_bs, 0), ''] });

            p.titulo('2. Preparación del suelo', 80);
            if (!pl.preparacion.length) p.vacio('Sin labores de preparación previstas.');
            else p.tabla(columnas([{ t: 'Lote', w: 70 }, { t: 'Cultivo', w: 70 }, { t: 'Sistema', w: 100 }, { t: 'Labor', w: 120 }, { t: 'HP', w: 45, a: 'right' }, { t: 'Ha/día', w: 50, a: 'right' },
                { t: 'Diésel L/ha', w: 60, a: 'right' }, { t: 'Días', w: 45, a: 'right' }, { t: 'Diésel total', w: 65, a: 'right' }, { t: 'Inicio', w: 60 }, { t: 'Fin' }]),
                pl.preparacion.map(x => ({ celdas: [x.lote || 'Todos', x.cultivo || '—', x.sistema_preparacion || '—', x.labor, x.potencia_hp ?? '—', x.rendimiento_ha_dia ?? '—',
                    x.diesel_l_ha ?? '—', x.dias ?? '—', x.diesel_total === null ? '—' : num(x.diesel_total, 0), fecha(x.fecha_inicio), fecha(x.fecha_fin)] })));

            p.titulo('3 y 5. Recursos: personal y maquinaria', 80);
            const pers = pl.recursos.filter(r => r.clase === 'personal'), maq = pl.recursos.filter(r => r.clase === 'maquinaria');
            if (pers.length) p.tabla(columnas([{ t: 'Nombre', w: 170 }, { t: 'Cargo / rol', w: 150 }, { t: 'Especialidad / labor', w: 160 }, { t: 'Tipo de contrato', w: 120 }, { t: 'Estatus' }]),
                pers.map(r => ({ celdas: [r.nombre, r.detalle1 || '—', r.detalle2 || '—', r.detalle3 || '—', r.estatus || '—'] })));
            if (maq.length) p.tabla(columnas([{ t: 'Código', w: 100 }, { t: 'Equipo / modelo', w: 170 }, { t: 'Implemento', w: 150 }, { t: 'Potencia / ancho', w: 110 }, { t: 'Horas máq. / ha', w: 100 }, { t: 'Cantidad' }]),
                maq.map(r => ({ celdas: [r.nombre, r.detalle1 || '—', r.detalle2 || '—', r.detalle3 || '—', r.estatus || '—', r.cantidad ?? '—'] })));
            if (!pers.length && !maq.length) p.vacio('Sin recursos asignados.');

            p.titulo('4. Programación de insumos: necesidad contra stock', 80);
            if (!pl.insumos.length) p.vacio('Ningún lote tiene paquete tecnológico asignado.');
            else p.tabla(columnas([{ t: 'Insumo', w: 230 }, { t: 'Tipo', w: 80 }, { t: 'Etapas', w: 160 }, { t: 'Necesario', w: 75, a: 'right' }, { t: 'Stock', w: 70, a: 'right' }, { t: 'A comprar', w: 70, a: 'right' }, { t: 'Costo Bs', a: 'right' }]),
                pl.insumos.map(i => ({ celdas: [i.descripcion + (i.producto_id ? '' : ' (no está en el catálogo)'), i.tipo || '—', i.etapas, `${num(i.cantidad, 1)} ${i.unidad || ''}`,
                    i.stock === null ? '—' : num(i.stock, 1), i.faltante === null ? '—' : (i.faltante > 0 ? { texto: num(i.faltante, 1), color: C.rojo, negrita: true } : { texto: '0', color: C.verde }),
                    i.sin_precio ? { texto: 'sin precio', color: C.ambar } : num(i.costo_bs, 0)] })));

            if (pl.cronograma.length) {
                p.titulo('Cronograma previsto (siembra estimada + DDS de cada etapa)', 80);
                p.tabla(columnas([{ t: 'Fecha', w: 70 }, { t: 'Etapa', w: 110 }, { t: 'DDS', w: 45, a: 'right' }, { t: 'Ha', w: 60, a: 'right' }, { t: 'Lotes' }]),
                    pl.cronograma.map(x => ({ celdas: [fecha(x.fecha), x.etapa, x.dds, ha(x.ha), x.lotes.join(', ')] })));
            }
            if (t.ingreso_bs) {
                p.titulo('Escenarios (rendimiento o precio ±10 %)', 80);
                p.tabla(columnas([{ t: 'Escenario', w: 200 }, { t: 'Ingreso', w: 160, a: 'right' }, { t: 'Costo', w: 160, a: 'right' }, { t: 'Margen', a: 'right' }]),
                    pl.escenarios.map(e => ({ celdas: [e.pct === 0 ? 'Esperado' : (e.pct > 0 ? '+10 %' : '-10 %'), bs(e.ingreso_bs), bs(t.costo_bs), { texto: bs(e.margen_bs), color: e.margen_bs < 0 ? C.rojo : C.verde }] })));
            }
            p.firmas(['Elaborado: Coordinador de Campo', 'Revisado: Contabilidad', 'Aprobado: Gerente General']);
        });
        return { buffer, nombre: archivo('Programa_Maestro', c) };
    }

    // Colores por cultivo — los mismos que usa el Boceto en mapa de Planificación
    // (produccion-plan-mapa.js), para que el PDF se vea igual que la pantalla.
    static COLOR_CULTIVO = { arroz: '#0284c7', soya: '#16a34a', sorgo: '#ea580c', girasol: '#ca8a04' };

    /** Dibuja los lotes como polígonos (no una foto del mapa): evita depender de
     * capturar tiles satelitales en el navegador (riesgo de CORS/canvas) o de una
     * librería nativa de imágenes en el servidor. Usa la geometría real del lote. */
    static _dibujarMapaLotes(doc, p, lotes) {
        const conGeo = lotes.filter((l) => Array.isArray(l.coordenadas) && l.coordenadas.length >= 3);
        if (!conGeo.length) return;
        const ALTO = 260;
        p.titulo('Mapa de los lotes', ALTO + 40);
        const yBase = doc.y;
        doc.roundedRect(MARGEN, yBase, UTIL, ALTO, 6).lineWidth(0.6).strokeColor(C.linea).stroke();

        const todos = conGeo.flatMap((l) => l.coordenadas);
        const lons = todos.map((pt) => pt[0]), lats = todos.map((pt) => pt[1]);
        const minLon = Math.min(...lons), maxLon = Math.max(...lons), minLat = Math.min(...lats), maxLat = Math.max(...lats);
        const PAD = 14;
        const anchoDisp = UTIL - PAD * 2, altoDisp = ALTO - PAD * 2;
        const escala = Math.min(anchoDisp / (maxLon - minLon || 1), altoDisp / (maxLat - minLat || 1));
        // Longitud = x (crece a la derecha); latitud = y, pero en PDF "y" crece hacia abajo, así que se invierte.
        const px = (lon) => MARGEN + PAD + (lon - minLon) * escala + (anchoDisp - (maxLon - minLon) * escala) / 2;
        const py = (lat) => yBase + PAD + (maxLat - lat) * escala + (altoDisp - (maxLat - minLat) * escala) / 2;

        for (const l of conGeo) {
            const color = this.COLOR_CULTIVO[norm(l.cultivo)] || C.titulo;
            const puntos = l.coordenadas.map((pt) => [px(pt[0]), py(pt[1])]);
            doc.polygon(...puntos).fillOpacity(0.55).fillAndStroke(color, color);
            const cx = puntos.reduce((t, pt) => t + pt[0], 0) / puntos.length;
            const cy = puntos.reduce((t, pt) => t + pt[1], 0) / puntos.length;
            doc.fillOpacity(1).font('Helvetica-Bold').fontSize(6.5).fillColor('#ffffff')
                .text(l.lote, cx - 20, cy - 3, { width: 40, align: 'center', lineBreak: false });
        }
        doc.y = yBase + ALTO + 10;
    }

    // ── Plan de siembra filtrado (todo lo que se planea cultivar de un cultivo,
    // variedad o lote puntual) con el mapa de esos lotes — RV.FPRO.01.1 recortado ──
    static async planFiltrado(campaniaId, usuario, filtros) {
        const c = await campania(campaniaId);
        const pl = await PlanCampaniaService.planFiltrado(campaniaId, filtros || {});
        if (!pl) throw new ErrorProduccion(404, 'Esta campaña todavía no tiene Programa Maestro');
        const generado = ahora();
        const t = pl.totales;
        const etiqueta = [pl.filtros.cultivo, pl.filtros.variedad].filter(Boolean).join(' · ') || null;
        const loteFiltrado = pl.filtros.lote_id ? pl.lotes[0]?.lote : null;
        const buffer = await crearDocumento(`Plan de siembra ${etiqueta || c.codigo}`, `Programa Maestro · ${c.codigo}${etiqueta ? ' · ' + etiqueta : ''} · generado el ${generado}`, (doc) => {
            const p = new Pagina(doc);
            encabezado(doc, { titulo: 'Plan de siembra' + (etiqueta ? ` · ${etiqueta}` : ''), periodo: `Campaña ${c.codigo} · ${c.nombre}`, formato: 'PLAN_FILTRADO', usuario, generado,
                filtros: [etiqueta ? `Filtrado por ${etiqueta}` : 'Todo lo planificado', loteFiltrado ? `Lote: ${loteFiltrado}` : null].filter(Boolean) });

            p.tarjetas([['Lotes', num(t.lotes, 0)], ['Hectáreas', ha(t.ha), C.titulo], ['Producción esperada', t.produccion_t ? num(t.produccion_t, 0) + ' t' : '—'],
                ['Costo directo', bs(t.costo_bs)], ['Ingreso esperado', bs(t.ingreso_bs)], ['Margen esperado', bs(t.margen_bs), t.margen_bs < 0 ? C.rojo : C.verde]]);

            this._dibujarMapaLotes(doc, p, pl.lotes);

            p.titulo('Lotes', 80);
            if (!pl.lotes.length) p.vacio('No hay lotes que coincidan con el filtro elegido.');
            else p.tabla(columnas([{ t: 'Lote', w: 55 }, { t: 'Ha', w: 48, a: 'right' }, { t: 'Cultivo · uso', w: 75 }, { t: 'Variedad', w: 75 }, { t: 'Siembra est.', w: 65 },
                { t: 'Densidad', w: 65 }, { t: 'Rend. meta', w: 55, a: 'right' }, { t: 'Producción t', w: 65, a: 'right' }, { t: 'Ha sembradas (real)' }]),
                pl.lotes.map(l => ({ celdas: [{ texto: l.lote, negrita: true }, ha(l.area_ha), [l.cultivo, l.uso].filter(Boolean).join(' · '), l.variedad || '—',
                    fecha(l.fecha_siembra_est), l.densidad || '—', l.rendimiento_meta ?? '—', l.produccion_t === null ? '—' : num(l.produccion_t, 1),
                    ha((pl.plan_vs_real.find(r => r.lote_id === l.lote_id)?.ha_real))] })),
                { total: ['TOTAL', ha(t.ha), '', '', '', '', '', num(t.produccion_t, 1), ha(t.ha_sembradas)] });
        });
        return { buffer, nombre: archivo('Plan_de_siembra' + (etiqueta ? '_' + etiqueta.replace(/[^A-Za-z0-9]+/g, '_') : ''), c) };
    }
}

module.exports = ProduccionPdfService;

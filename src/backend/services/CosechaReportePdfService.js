/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPORTE DE COSECHA Y DESPACHOS EN PDF — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Para contabilidad: lo despachado en un periodo, con las secciones que se elijan:
 *
 *   resumen         · camiones, toneladas (campo, balanza, industria), merma, ha, rendimiento
 *   detalle         · cada Orden de Carga con sus pesos
 *   destinos        · por silo o cliente (lo que entregó y lo que descontó la industria)
 *   transportadoras · viajes y toneladas por empresa (para pagar los fletes)
 *   lotes           · toneladas y rendimiento por cultivo y lote
 *   pendientes      · órdenes en borrador o sin balanza / guía de la industria
 *   firmas          · elaborado, revisado y aprobado
 *
 * A4 apaisado con la base común de reportes (ReportePdfBase). Datos de CosechaReporteService.
 */
'use strict';

const CosechaReporteService = require('./CosechaReporteService');
const { MARGEN, C, num, fecha, ahora, crearDocumento, encabezado, Pagina, columnas } = require('./ReportePdfBase');

const SECCIONES = ['detalle', 'destinos', 'transportadoras', 'lotes', 'pendientes', 'firmas'];
const tn = (kg) => (kg == null ? '—' : num(kg / 1000, 2));
const pct = (v) => (v == null ? '—' : num(v, 2) + ' %');

class CosechaReportePdfService {
    static async generar(filtros = {}, usuario = '') {
        const r = await CosechaReporteService.reporte(filtros);
        const pedidas = String(filtros.secciones || '').split(',').map(s => s.trim()).filter(s => SECCIONES.includes(s));
        const secciones = new Set(pedidas.length ? pedidas : SECCIONES);
        const generado = ahora();
        const periodo = `${fecha(r.desde)} al ${fecha(r.hasta)}`;
        const buffer = await crearDocumento(
            `Reporte de cosecha y despachos ${periodo}`,
            `Reporte de cosecha y despachos · ${periodo} · generado el ${generado}`,
            (doc) => {
                const p = new Pagina(doc);
                encabezado(doc, { titulo: 'Reporte de cosecha y despachos', periodo: `Del ${periodo}`,
                    formato: 'COSECHA', filtros: r.filtros, usuario, generado });
                this._resumen(p, r);
                if (secciones.has('detalle')) this._detalle(p, r);
                if (secciones.has('destinos')) this._grupo(p, 'Por destino (silo o cliente)', 'Destino', r.por_destino);
                if (secciones.has('transportadoras')) this._grupo(p, 'Por transportadora (fletes)', 'Transportadora', r.por_transportadora, true);
                if (secciones.has('lotes')) this._lotes(p, r);
                if (secciones.has('pendientes')) this._pendientes(p, r);
                if (secciones.has('firmas')) p.firmas();
            });
        return { buffer, nombre: `reporte_cosecha_${r.desde}_al_${r.hasta}.pdf` };
    }

    static _resumen(p, r) {
        const t = r.totales;
        p.titulo('Resumen del periodo');
        p.tarjetas([
            ['Camiones (órdenes)', `${t.ordenes}${t.ordenes !== t.completas ? ` (${t.completas} completas)` : ''}`],
            ['Neto en campo (t)', tn(t.campo_kg)],
            ['Neto en balanza (t)', tn(t.balanza_kg)],
            ['Neto en industria (t)', tn(t.industria_kg)],
            ['Peso líquido (t)', tn(t.liquido_kg), C.verde],
            ['Merma en industria', t.merma_pct == null ? '—' : `${tn(t.merma_kg)} t · ${pct(t.merma_pct)}`, t.merma_kg > 0 ? C.rojo : C.texto]
        ]);
        p.tarjetas([
            ['Toneladas que valen', tn(t.valido_kg), C.titulo],
            ['Hectáreas cosechadas', num(t.ha)],
            ['Rendimiento', t.rendimiento_tn_ha == null ? '—' : `${num(t.rendimiento_tn_ha)} t/ha`],
            ['Humedad / impurezas', `${pct(t.humedad)} / ${pct(t.impurezas)}`],
            ['Uso propio: semilla / ind.', t.uso_propio_tn ? `${num(t.uso_propio_semilla_tn, 2)} / ${num(t.uso_propio_industria_tn, 2)} t` : '—'],
            ['Pendientes de completar', String(t.pendientes), t.pendientes ? C.ambar : C.verde]
        ]);
        p.nota(`"Toneladas que valen": el peso líquido (lo que paga la industria); si la orden no lo tiene, el neto de industria, de balanza o de campo. ` +
            `Merma = balanza - neto de industria. Descuento de la industria (neto - líquido): ${tn(t.descuento_kg)} t.`);
        p.doc.y += 4;
    }

    static _detalle(p, r) {
        p.titulo(`Órdenes de carga (${r.ordenes.length})`, 60);
        if (!r.ordenes.length) return p.vacio('No hay órdenes de carga con estos filtros.');
        const cols = columnas([
            { t: 'N° OC', w: 44 }, { t: 'Fecha', w: 50 }, { t: 'Cultivo', w: 40 }, { t: 'Lotes', w: 54 }, { t: 'Placa', w: 52 },
            { t: 'Transporte', w: 78 }, { t: 'Destino', w: 76 }, { t: 'Campo t', w: 52, a: 'right' }, { t: 'Balanza t', w: 56, a: 'right' },
            { t: 'Industria t', w: 60, a: 'right' }, { t: 'Líquido t', w: 58, a: 'right' }, { t: 'Merma', w: 42, a: 'right' }, { t: 'Hum. %', w: 38, a: 'right' }, { t: 'Guía', w: 0 }
        ]);
        const t = r.totales;
        p.tabla(cols, r.ordenes.map(o => ({
            celdas: [
                { texto: o.numero, negrita: true }, fecha(o.fecha), o.cultivo || '—', o.lotes || '—', o.placa || '—', o.transportadora || '—', o.destino || '—',
                tn(o.campo), tn(o.balanza), tn(o.industria), { texto: tn(o.liquido), negrita: o.liquido != null, color: C.verde },
                { texto: o.merma_pct == null ? '—' : pct(o.merma_pct), color: o.merma > 0 ? C.rojo : C.texto }, o.humedad == null ? '—' : num(o.humedad),
                o.estado !== 'completa' ? { texto: 'Borrador', color: C.ambar, negrita: true } : (o.guia ? 'Guía ' + o.guia : { texto: 'Sin guía', color: C.ambar })
            ]
        })), { total: ['TOTAL', '', '', '', String(t.ordenes) + ' camiones', '', '', tn(t.campo_kg), tn(t.balanza_kg), tn(t.industria_kg), tn(t.liquido_kg), pct(t.merma_pct), '', ''] });
    }

    static _grupo(p, titulo, etiqueta, grupos, conPlacas = false) {
        p.titulo(titulo, 60);
        if (!grupos.length) return p.vacio('Sin datos con estos filtros.');
        const cols = columnas([
            { t: etiqueta, w: 170 }, { t: 'Viajes', w: 50, a: 'right' }, { t: 'Balanza (t)', w: 74, a: 'right' },
            { t: 'Industria (t)', w: 80, a: 'right' }, { t: 'Líquido (t)', w: 74, a: 'right' }, { t: 'Merma (t)', w: 64, a: 'right' }, { t: 'Merma %', w: 58, a: 'right' },
            { t: conPlacas ? 'Placas' : 'Toneladas que valen', w: 0, a: conPlacas ? 'left' : 'right' }
        ]);
        const sum = (k) => grupos.reduce((s, g) => s + (g[k] || 0), 0);
        p.tabla(cols, grupos.map(g => ({
            celdas: [{ texto: g.nombre, negrita: true }, String(g.viajes), tn(g.balanza_kg), tn(g.industria_kg), { texto: tn(g.liquido_kg), negrita: true, color: C.verde },
                { texto: tn(g.merma_kg), color: g.merma_kg > 0 ? C.rojo : C.texto }, pct(g.merma_pct),
                conPlacas ? g.placas.join(', ') || '—' : { texto: tn(g.valido_kg), negrita: true }]
        })), { total: ['TOTAL', String(sum('viajes')), tn(sum('balanza_kg')), tn(sum('industria_kg')), tn(sum('liquido_kg')), tn(sum('merma_kg')),
            pct(sum('balanza_con_guia_kg') ? sum('merma_kg') / sum('balanza_con_guia_kg') * 100 : null), conPlacas ? '' : tn(sum('valido_kg'))] });
        if (conPlacas) p.nota('Para pagar fletes: viajes y toneladas de balanza por empresa de transporte.');
    }

    static _lotes(p, r) {
        p.titulo('Por cultivo y lote (rendimiento)', 60);
        if (!r.por_lote.length) return p.vacio('Sin datos con estos filtros.');
        const cols = columnas([
            { t: 'Cultivo · lotes', w: 220 }, { t: 'Viajes', w: 52, a: 'right' }, { t: 'Hectáreas', w: 70, a: 'right' }, { t: 'Balanza (t)', w: 80, a: 'right' },
            { t: 'Industria (t)', w: 84, a: 'right' }, { t: 'Toneladas que valen', w: 110, a: 'right' }, { t: 'Rendimiento (t/ha)', w: 0, a: 'right' }
        ]);
        p.tabla(cols, r.por_lote.map(g => ({
            celdas: [{ texto: g.nombre, negrita: true }, String(g.viajes), g.ha ? num(g.ha) : '—', tn(g.balanza_kg), tn(g.industria_kg),
                { texto: tn(g.valido_kg), negrita: true }, { texto: g.rendimiento_tn_ha == null ? '—' : num(g.rendimiento_tn_ha), negrita: true, color: C.titulo }]
        })), { total: ['TOTAL', String(r.totales.ordenes), num(r.totales.ha), tn(r.totales.balanza_kg), tn(r.totales.industria_kg), tn(r.totales.valido_kg),
            r.totales.rendimiento_tn_ha == null ? '—' : num(r.totales.rendimiento_tn_ha)] });
        p.nota('Las hectáreas son las anotadas en cada orden de carga; el rendimiento usa las toneladas que valen.');
    }

    static _pendientes(p, r) {
        p.titulo('Pendientes de completar', 28 + (r.pendientes.length ? 50 : 20));
        if (!r.pendientes.length) {
            p.doc.font('Helvetica').fontSize(9).fillColor(C.verde).text('Todas las órdenes del periodo tienen balanza y guía de la industria.', MARGEN, p.doc.y);
            p.doc.y += 6;
            return;
        }
        const cols = columnas([{ t: 'N° OC', w: 60 }, { t: 'Fecha', w: 64 }, { t: 'Placa', w: 70 }, { t: 'Destino', w: 150 }, { t: 'Qué falta', w: 0 }]);
        p.tabla(cols, r.pendientes.map(o => ({
            celdas: [{ texto: o.numero, negrita: true }, fecha(o.fecha), o.placa || '—', o.destino || '—', { texto: o.faltan.join(' · '), color: C.ambar }]
        })));
    }
}

module.exports = CosechaReportePdfService;

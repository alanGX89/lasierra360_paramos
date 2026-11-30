/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPORTE DE COMEDOR EN PDF — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Para contabilidad, con las secciones que se elijan:
 *
 *   resumen     · raciones por comida y por tipo, gasto en víveres, costo por ración
 *   dias        · raciones de cada día (desayuno, almuerzo, cena; internos, externos, visitas)
 *   comensales  · raciones de cada persona o grupo
 *   externos    · raciones y monto a cobrar a cada empresa externa
 *   visitas     · quién vino, de dónde y qué comió
 *   viveres     · consumo de víveres valorizado y compras por proveedor
 *   firmas
 *
 * A4 apaisado con la base común (ReportePdfBase). Datos de ComedorService.reporte().
 */
'use strict';

const ComedorService = require('./ComedorService');
const { C, num, fecha, ahora, crearDocumento, encabezado, Pagina, columnas } = require('./ReportePdfBase');

const SECCIONES = ['dias', 'comensales', 'externos', 'visitas', 'viveres', 'firmas'];
const bs = (v) => (v == null ? '—' : 'Bs ' + num(v, 2));
const TIPO_COLOR = { interno: C.verde, externo: C.ambar, visita: C.azul };

class ComedorReportePdfService {
    static async generar(filtros = {}, usuario = '') {
        const r = await ComedorService.reporte(filtros);
        const pedidas = String(filtros.secciones || '').split(',').map(s => s.trim()).filter(s => SECCIONES.includes(s));
        const secciones = new Set(pedidas.length ? pedidas : SECCIONES);
        const generado = ahora();
        const periodo = `${fecha(r.desde)} al ${fecha(r.hasta)}`;
        const buffer = await crearDocumento(
            `Reporte de comedor ${periodo}`,
            `Reporte de comedor · ${periodo} · generado el ${generado}`,
            (doc) => {
                const p = new Pagina(doc);
                encabezado(doc, { titulo: 'Reporte de comedor', periodo: `Del ${periodo}`, formato: 'COMEDOR', filtros: r.filtros, usuario, generado });
                this._resumen(p, r);
                if (secciones.has('dias')) this._dias(p, r);
                if (secciones.has('comensales')) this._comensales(p, r);
                if (secciones.has('externos')) this._externos(p, r);
                if (secciones.has('visitas')) this._visitas(p, r);
                if (secciones.has('viveres')) this._viveres(p, r);
                if (secciones.has('firmas')) p.firmas();
            });
        return { buffer, nombre: `reporte_comedor_${r.desde}_al_${r.hasta}.pdf` };
    }

    static _resumen(p, r) {
        const t = r.totales;
        p.titulo('Resumen del periodo');
        p.tarjetas([
            ['Raciones servidas', num(t.raciones, 0), C.titulo],
            ['Desayunos', num(t.desayuno, 0)], ['Almuerzos', num(t.almuerzo, 0)], ['Cenas', num(t.cena, 0)],
            ['Promedio por día', t.promedio_dia == null ? '—' : num(t.promedio_dia, 1) + ` (${t.dias} días)`]
        ]);
        p.tarjetas([
            ['Internos', num(t.interno, 0), C.verde], ['Externos', num(t.externo, 0), C.ambar], ['Visitas', num(t.visita, 0), C.azul],
            ['Víveres usados en la cocina', bs(t.gasto_cocina)], ['Costo por ración', bs(t.costo_racion), C.titulo]
        ]);
        p.franja(`Compras de víveres del periodo: ${bs(t.compras)}  ·  A cobrar a empresas externas: ${bs(t.a_cobrar)}` +
            (t.salidas_sin_precio ? `  ·  ${t.salidas_sin_precio} salida(s) de productos sin precio de compra (no suman al costo)` : ''));
        p.nota('Costo por ración = víveres que salieron a la cocina en el periodo (al costo promedio de compra de cada producto) ÷ todas las raciones del periodo' +
            (r.tipo || r.empresa ? ` (${num(t.raciones_todas, 0)} raciones, sin filtros).` : '.'));
        p.doc.y += 4;
    }

    static _dias(p, r) {
        p.titulo('Raciones por día', 60);
        if (!r.por_dia.length) return p.vacio('No hay raciones registradas con estos filtros.');
        const cols = columnas([{ t: 'Fecha', w: 90 }, { t: 'Desayuno', w: 90, a: 'right' }, { t: 'Almuerzo', w: 90, a: 'right' }, { t: 'Cena', w: 90, a: 'right' },
            { t: 'Internos', w: 90, a: 'right' }, { t: 'Externos', w: 90, a: 'right' }, { t: 'Visitas', w: 90, a: 'right' }, { t: 'Total', w: 0, a: 'right' }]);
        const dia = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('es-BO', { weekday: 'short', timeZone: 'UTC' });
        const t = r.totales;
        p.tabla(cols, r.por_dia.map(d => ({
            celdas: [`${dia(d.fecha)} ${fecha(d.fecha)}`, num(d.desayuno, 0), num(d.almuerzo, 0), num(d.cena, 0),
                { texto: num(d.interno, 0), color: C.verde }, { texto: num(d.externo, 0), color: C.ambar }, { texto: num(d.visita, 0), color: C.azul }, { texto: num(d.total, 0), negrita: true }]
        })), { total: ['TOTAL', num(t.desayuno, 0), num(t.almuerzo, 0), num(t.cena, 0), num(t.interno, 0), num(t.externo, 0), num(t.visita, 0), num(t.raciones, 0)] });
    }

    static _comensales(p, r) {
        p.titulo('Raciones por comensal', 60);
        if (!r.por_comensal.length) return p.vacio('No hay raciones registradas con estos filtros.');
        const cols = columnas([{ t: 'Comensal', w: 190 }, { t: 'Tipo', w: 60 }, { t: 'Empresa / de dónde', w: 150 }, { t: 'Días', w: 50, a: 'right' },
            { t: 'Desayunos', w: 70, a: 'right' }, { t: 'Almuerzos', w: 70, a: 'right' }, { t: 'Cenas', w: 60, a: 'right' }, { t: 'Total', w: 0, a: 'right' }]);
        p.tabla(cols, r.por_comensal.map(c => ({
            celdas: [{ texto: c.nombre + (c.es_grupo ? ' (grupo)' : ''), negrita: true }, { texto: ComedorService.TIPOS[c.tipo], color: TIPO_COLOR[c.tipo], negrita: true },
                c.empresa || '—', String(c.dias), num(c.desayuno, 0), num(c.almuerzo, 0), num(c.cena, 0), { texto: num(c.total, 0), negrita: true }]
        })), { total: ['TOTAL', '', '', '', num(r.totales.desayuno, 0), num(r.totales.almuerzo, 0), num(r.totales.cena, 0), num(r.totales.raciones, 0)] });
    }

    static _externos(p, r) {
        p.titulo('Personal externo: a cobrar por empresa', 60);
        if (!r.por_empresa.length) return p.vacio('No hubo raciones de personal externo con estos filtros.');
        const cols = columnas([{ t: 'Empresa', w: 180 }, { t: 'Desayunos', w: 70, a: 'right' }, { t: 'Almuerzos', w: 70, a: 'right' }, { t: 'Cenas', w: 60, a: 'right' },
            { t: 'Raciones', w: 70, a: 'right' }, { t: 'Monto', w: 90, a: 'right' }, { t: 'Comensales', w: 0 }]);
        p.tabla(cols, r.por_empresa.map(e => ({
            celdas: [{ texto: e.empresa, negrita: true }, num(e.desayuno, 0), num(e.almuerzo, 0), num(e.cena, 0), { texto: num(e.total, 0), negrita: true },
                { texto: bs(e.monto), negrita: true, color: C.titulo }, e.comensales.join(', ')]
        })), { total: ['TOTAL', '', '', '', num(r.totales.externo, 0), bs(r.totales.a_cobrar), ''] });
        p.nota(`Monto = raciones × costo por ración del periodo (${bs(r.totales.costo_racion)}).`);
    }

    static _visitas(p, r) {
        p.titulo('Visitas', 60);
        if (!r.visitas.length) return p.vacio('No hubo visitas en el periodo.');
        const cols = columnas([{ t: 'Fecha', w: 70 }, { t: 'Comida', w: 70 }, { t: 'Visita', w: 190 }, { t: 'De dónde', w: 170 }, { t: 'Raciones', w: 60, a: 'right' }, { t: 'Motivo', w: 0 }]);
        p.tabla(cols, r.visitas.map(v => ({
            celdas: [fecha(v.fecha), ComedorService.NOMBRE_COMIDA[v.comida], { texto: v.nombre, negrita: true }, v.empresa || '—', String(v.cantidad), v.cargo || '—']
        })), { total: ['TOTAL', '', '', '', String(r.totales.visita), ''] });
    }

    static _viveres(p, r) {
        p.titulo('Víveres usados en la cocina', 60);
        if (!r.consumo.length) p.vacio('No hubo salidas de víveres a la cocina en el periodo.');
        else {
            const cols = columnas([{ t: 'Producto', w: 220 }, { t: 'Categoría', w: 110 }, { t: 'Cantidad', w: 90, a: 'right' }, { t: 'Unidad', w: 70 },
                { t: 'Costo promedio', w: 110, a: 'right' }, { t: 'Valor', w: 0, a: 'right' }]);
            p.tabla(cols, r.consumo.map(c => ({
                celdas: [{ texto: c.producto, negrita: true }, c.categoria, num(c.cantidad, 3), c.unidad, c.costo_promedio == null ? { texto: 'sin precio', color: C.ambar } : bs(c.costo_promedio), { texto: bs(c.valor), negrita: true }]
            })), { total: ['TOTAL', '', '', '', '', bs(r.totales.gasto_cocina)] });
        }
        p.titulo('Compras por proveedor', 50);
        if (!r.por_proveedor.length) return p.vacio('No hubo compras de víveres en el periodo.');
        const cols = columnas([{ t: 'Proveedor', w: 260 }, { t: 'Compras', w: 80, a: 'right' }, { t: 'Monto', w: 120, a: 'right' }, { t: 'Facturas', w: 0 }]);
        p.tabla(cols, r.por_proveedor.map(x => ({
            celdas: [{ texto: x.proveedor, negrita: true }, String(x.compras), { texto: bs(x.monto), negrita: true }, x.facturas.join(', ') || '—']
        })), { total: ['TOTAL', String(r.por_proveedor.reduce((s, x) => s + x.compras, 0)), bs(r.totales.compras), ''] });
    }
}

ComedorReportePdfService.SECCIONES = SECCIONES;
module.exports = ComedorReportePdfService;

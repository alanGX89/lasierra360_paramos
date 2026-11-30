/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPORTE DE COSECHA Y DESPACHOS — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Para que la administración pase a contabilidad lo despachado en un periodo,
 * a partir de las Órdenes de Carga (tabla ordenes_carga, migración 019):
 *
 *   peso en campo     → peso_neto_campo (lo que se estimó al cargar)
 *   peso en balanza   → peso_neto_balanza (o bruto − tara de la balanza planchada)
 *   peso en industria → peso_neto_industria (guía de recepción)
 *   peso líquido      → peso_liquido_industria (el neto menos los descuentos por humedad e impurezas: lo que se paga)
 *   merma             = balanza − industria (lo que descuenta la industria)
 *   descuento         = neto en industria − líquido
 *   toneladas que valen = el líquido si lo hay; si no, el neto de industria, la balanza o el campo
 *
 * Agrupa por destino (silo / cliente), por transportadora (para pagar fletes) y
 * por cultivo y lote (rendimiento t/ha), y lista lo que falta completar.
 * Solo lectura.
 */
'use strict';

const XLSX = require('xlsx');
const db = require('../config/database');

const n2 = (v) => Math.round(Number(v || 0) * 100) / 100;
const n3 = (v) => Math.round(Number(v || 0) * 1000) / 1000;
const texto = (v, max = 120) => (v === undefined || v === null ? null : String(v).trim().slice(0, max) || null);
const fechaValida = (v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(String(v).slice(0, 10)) ? String(v).slice(0, 10) : null);
const hoyBolivia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
const numOrNull = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const tn = (kg) => (kg == null ? null : n3(kg / 1000));

class ErrorReporte extends Error {
    constructor(status, message) { super(message); this.status = status; }
}

class CosechaReporteService {
    /**
     * f: { desde, hasta, estado: todas|completa|borrador, cultivo, destino, transportadora, placa, lote, orden: fecha|oc|destino|transportadora }
     */
    static async reporte(f = {}) {
        const hoy = hoyBolivia();
        const desde = fechaValida(f.desde) || `${hoy.slice(0, 7)}-01`;
        const hasta = fechaValida(f.hasta) || hoy;
        if (hasta < desde) throw new ErrorReporte(400, 'La fecha "hasta" es anterior a "desde"');
        if ((Date.parse(hasta) - Date.parse(desde)) / 86400000 > 731) throw new ErrorReporte(400, 'El periodo puede ser de hasta 2 años');
        const estado = ['completa', 'borrador'].includes(f.estado) ? f.estado : null;
        const cultivo = texto(f.cultivo), destino = texto(f.destino), transportadora = texto(f.transportadora), lote = texto(f.lote);
        const placa = texto(f.placa) ? String(f.placa).toUpperCase().replace(/[^A-Z0-9]/g, '') : null;
        const orden = ['fecha', 'oc', 'destino', 'transportadora'].includes(f.orden) ? f.orden : 'fecha';

        const conds = [`COALESCE(fecha_despacho, fecha_creacion::date) BETWEEN $1 AND $2`];
        const params = [desde, hasta];
        // Cada "?" de la condición usa el mismo valor
        const agregar = (sql, valor) => { params.push(valor); conds.push(sql.split('?').join('$' + params.length)); };
        if (estado) agregar('estado = ?', estado);
        if (cultivo) agregar('cultivo ILIKE ?', '%' + cultivo + '%');
        if (destino) agregar(`(COALESCE(silo_destino, '') ILIKE ? OR COALESCE(cliente, '') ILIKE ?)`, '%' + destino + '%');
        if (transportadora) agregar('transportadora ILIKE ?', '%' + transportadora + '%');
        if (placa) agregar(`regexp_replace(upper(COALESCE(placa, '')), '[^A-Z0-9]', '', 'g') = ?`, placa);
        if (lote) agregar('lotes_cosechados ILIKE ?', '%' + lote + '%');
        const ordenSql = {
            fecha: 'COALESCE(fecha_despacho, fecha_creacion::date), nro_orden NULLS LAST, id',
            oc: 'nro_orden NULLS LAST, id',
            destino: `COALESCE(silo_destino, cliente, '~'), COALESCE(fecha_despacho, fecha_creacion::date), id`,
            transportadora: `COALESCE(transportadora, '~'), COALESCE(fecha_despacho, fecha_creacion::date), id`
        }[orden];

        const filas = (await db.query(
            `SELECT *, to_char(COALESCE(fecha_despacho, fecha_creacion::date), 'YYYY-MM-DD') AS fecha,
                    to_char(fecha_recepcion_industria, 'YYYY-MM-DD') AS fecha_industria
               FROM ordenes_carga WHERE ${conds.join(' AND ')} ORDER BY ${ordenSql}`, params)).rows;

        const ordenes = filas.map(o => {
            const balanza = o.peso_neto_balanza != null ? Number(o.peso_neto_balanza)
                : (o.peso_bruto_balanza != null && o.peso_tara_balanza != null ? Number(o.peso_bruto_balanza) - Number(o.peso_tara_balanza) : null);
            const industria = numOrNull(o.peso_neto_industria);
            const campo = numOrNull(o.peso_neto_campo);
            const liquido = numOrNull(o.peso_liquido_industria);
            const valido = liquido ?? industria ?? balanza ?? campo;
            const faltan = [];
            if (o.estado !== 'completa') faltan.push('está en borrador');
            if (balanza == null) faltan.push('falta el peso de balanza');
            if (industria == null) faltan.push('falta la guía de la industria');
            if (!o.placa) faltan.push('sin placa');
            return {
                id: o.id, nro: o.nro_orden, numero: o.nro_orden ? String(o.nro_orden).padStart(6, '0') : `#${o.id}`,
                estado: o.estado, fecha: o.fecha, cultivo: o.cultivo, lotes: o.lotes_cosechados, ha: numOrNull(o.ha_cosechadas),
                placa: o.placa, chofer: o.nombre_chofer, transportadora: o.transportadora, tipo_camion: o.tipo_camion,
                destino: o.silo_destino || o.cliente || null, cliente: o.cliente, silo: o.silo_destino, precinto: o.codigo_precinto,
                guia: o.nro_guia_recepcion, fecha_industria: o.fecha_industria,
                humedad: numOrNull(o.humedad), impurezas: numOrNull(o.impurezas), uso_propio_tn: numOrNull(o.uso_propio_tn),
                uso_propio_destino: o.uso_propio_destino,
                campo, balanza, industria, liquido, valido,
                descuento: industria != null && liquido != null ? n2(industria - liquido) : null,
                merma: balanza != null && industria != null ? n2(balanza - industria) : null,
                merma_pct: balanza && industria != null ? n2((balanza - industria) / balanza * 100) : null,
                faltan
            };
        });

        const suma = (lista, k) => n2(lista.reduce((s, o) => s + (o[k] || 0), 0));
        const conAmbos = ordenes.filter(o => o.merma != null);
        const promedio = (k) => {
            const v = ordenes.filter(o => o[k] != null);
            return v.length ? n2(v.reduce((s, o) => s + o[k], 0) / v.length) : null;
        };
        const ha = suma(ordenes, 'ha');
        const totales = {
            ordenes: ordenes.length, completas: ordenes.filter(o => o.estado === 'completa').length,
            campo_kg: suma(ordenes, 'campo'), balanza_kg: suma(ordenes, 'balanza'), industria_kg: suma(ordenes, 'industria'), liquido_kg: suma(ordenes, 'liquido'), valido_kg: suma(ordenes, 'valido'),
            descuento_kg: suma(ordenes.filter(o => o.descuento != null), 'descuento'),
            merma_kg: suma(conAmbos, 'merma'),
            merma_pct: conAmbos.length ? n2(suma(conAmbos, 'merma') / suma(conAmbos, 'balanza') * 100) : null,
            ha, rendimiento_tn_ha: ha ? n2(suma(ordenes, 'valido') / 1000 / ha) : null,
            humedad: promedio('humedad'), impurezas: promedio('impurezas'), uso_propio_tn: n3(ordenes.reduce((s, o) => s + (o.uso_propio_tn || 0), 0)),
            uso_propio_semilla_tn: n3(ordenes.filter(o => o.uso_propio_destino === 'semilla').reduce((s, o) => s + (o.uso_propio_tn || 0), 0)),
            uso_propio_industria_tn: n3(ordenes.filter(o => o.uso_propio_destino === 'industria').reduce((s, o) => s + (o.uso_propio_tn || 0), 0)),
            pendientes: ordenes.filter(o => o.faltan.length).length
        };

        const agrupar = (clave, extra = () => ({})) => {
            const m = new Map();
            for (const o of ordenes) {
                const k = clave(o) || 'Sin indicar';
                if (!m.has(k.toUpperCase())) m.set(k.toUpperCase(), { nombre: k, ordenes: [], ...extra(o) });
                m.get(k.toUpperCase()).ordenes.push(o);
            }
            return [...m.values()].map(g => {
                const ambos = g.ordenes.filter(o => o.merma != null);
                return {
                    ...g, viajes: g.ordenes.length, ha: suma(g.ordenes, 'ha'),
                    campo_kg: suma(g.ordenes, 'campo'), balanza_kg: suma(g.ordenes, 'balanza'), industria_kg: suma(g.ordenes, 'industria'), liquido_kg: suma(g.ordenes, 'liquido'), valido_kg: suma(g.ordenes, 'valido'),
                    merma_kg: suma(ambos, 'merma'), merma_pct: ambos.length ? n2(suma(ambos, 'merma') / suma(ambos, 'balanza') * 100) : null,
                    balanza_con_guia_kg: suma(ambos, 'balanza'),   // base de la merma, para sumar grupos
                    placas: [...new Set(g.ordenes.map(o => o.placa).filter(Boolean))],
                    ordenes: undefined
                };
            }).sort((a, b) => b.valido_kg - a.valido_kg);
        };
        const porLote = agrupar(o => [o.cultivo, o.lotes].filter(Boolean).join(' · ') || null, o => ({ cultivo: o.cultivo, lotes: o.lotes }))
            .map(g => ({ ...g, rendimiento_tn_ha: g.ha ? n2(g.valido_kg / 1000 / g.ha) : null }));

        const filtros = [
            estado ? { completa: 'Solo completas', borrador: 'Solo borradores' }[estado] : 'Completas y borradores',
            cultivo ? `Cultivo: ${cultivo}` : null, destino ? `Destino: ${destino}` : null,
            transportadora ? `Transportadora: ${transportadora}` : null, placa ? `Placa: ${f.placa}` : null, lote ? `Lote: ${lote}` : null,
            { fecha: 'Ordenado por fecha', oc: 'Ordenado por N° de orden', destino: 'Ordenado por destino', transportadora: 'Ordenado por transportadora' }[orden]
        ].filter(Boolean);

        return {
            desde, hasta, orden, filtros, ordenes, totales,
            por_destino: agrupar(o => o.destino),
            por_transportadora: agrupar(o => o.transportadora),
            por_lote: porLote,
            pendientes: ordenes.filter(o => o.faltan.length)
        };
    }

    /** El mismo reporte en Excel, una hoja por sección (pesos en kg y en toneladas) */
    static async excel(f = {}, usuario = '') {
        const r = await this.reporte(f);
        const libro = XLSX.utils.book_new();
        const fmt = (d) => (d ? d.split('-').reverse().join('/') : '');
        const hoja = (nombre, filas, anchos) => {
            const h = XLSX.utils.json_to_sheet(filas.length ? filas : [{ 'Sin datos': 'No hay órdenes de carga con estos filtros' }]);
            if (anchos) h['!cols'] = anchos.map(w => ({ wch: w }));
            XLSX.utils.book_append_sheet(libro, h, nombre);
        };
        const t = r.totales;
        hoja('Resumen', [
            { 'Concepto': 'Periodo', 'Valor': `${fmt(r.desde)} al ${fmt(r.hasta)}` },
            { 'Concepto': 'Filtros', 'Valor': r.filtros.join(' · ') },
            { 'Concepto': 'Órdenes de carga (camiones)', 'Valor': t.ordenes },
            { 'Concepto': 'Completas', 'Valor': t.completas },
            { 'Concepto': 'Peso neto en campo (t)', 'Valor': tn(t.campo_kg) },
            { 'Concepto': 'Peso neto en balanza (t)', 'Valor': tn(t.balanza_kg) },
            { 'Concepto': 'Peso neto en industria (t)', 'Valor': tn(t.industria_kg) },
            { 'Concepto': 'Peso líquido en industria (t)', 'Valor': tn(t.liquido_kg) },
            { 'Concepto': 'Descuento de la industria: neto − líquido (t)', 'Valor': tn(t.descuento_kg) },
            { 'Concepto': 'Toneladas que valen (líquido; si falta, neto de industria, balanza o campo)', 'Valor': tn(t.valido_kg) },
            { 'Concepto': 'Merma balanza → industria (t)', 'Valor': tn(t.merma_kg) },
            { 'Concepto': 'Merma balanza → industria (%)', 'Valor': t.merma_pct },
            { 'Concepto': 'Hectáreas cosechadas', 'Valor': t.ha },
            { 'Concepto': 'Rendimiento (t/ha)', 'Valor': t.rendimiento_tn_ha },
            { 'Concepto': 'Humedad promedio (%)', 'Valor': t.humedad },
            { 'Concepto': 'Impurezas promedio (%)', 'Valor': t.impurezas },
            { 'Concepto': 'Uso propio (t)', 'Valor': t.uso_propio_tn },
            { 'Concepto': 'Uso propio para semilla (t)', 'Valor': t.uso_propio_semilla_tn },
            { 'Concepto': 'Uso propio para industria (t)', 'Valor': t.uso_propio_industria_tn },
            { 'Concepto': 'Órdenes con datos pendientes', 'Valor': t.pendientes },
            { 'Concepto': 'Generado', 'Valor': `${new Date().toLocaleString('es-BO', { timeZone: 'America/La_Paz' })}${usuario ? ' por ' + usuario : ''}` }
        ], [62, 40]);
        hoja('Órdenes de carga', r.ordenes.map(o => ({
            'N° OC': o.numero, 'Estado': o.estado === 'completa' ? 'Completa' : 'Borrador', 'Fecha despacho': fmt(o.fecha),
            'Cultivo': o.cultivo, 'Lotes': o.lotes, 'Ha': o.ha, 'Placa': o.placa, 'Chofer': o.chofer, 'Transportadora': o.transportadora,
            'Tipo de camión': o.tipo_camion, 'Silo destino': o.silo, 'Cliente': o.cliente, 'Precinto': o.precinto,
            'Neto campo (kg)': o.campo, 'Neto balanza (kg)': o.balanza, 'Neto industria (kg)': o.industria, 'Peso líquido (kg)': o.liquido, 'Descuento industria (kg)': o.descuento,
            'Merma (kg)': o.merma, 'Merma (%)': o.merma_pct, 'Humedad (%)': o.humedad, 'Impurezas (%)': o.impurezas,
            'Uso propio (t)': o.uso_propio_tn, 'Uso propio para': o.uso_propio_destino ? (o.uso_propio_destino === 'semilla' ? 'Semilla' : 'Industria') : '', 'Guía de recepción': o.guia, 'Fecha en industria': fmt(o.fecha_industria),
            'Pendiente': o.faltan.join('; ')
        })), [9, 10, 12, 10, 22, 7, 11, 22, 22, 14, 18, 18, 12, 14, 15, 16, 10, 9, 10, 11, 12, 16, 14, 40]);
        const grupo = (g, etiqueta) => ({
            [etiqueta]: g.nombre, 'Viajes': g.viajes, 'Placas': g.placas.join(', '),
            'Neto campo (t)': tn(g.campo_kg), 'Neto balanza (t)': tn(g.balanza_kg), 'Neto industria (t)': tn(g.industria_kg), 'Peso líquido (t)': tn(g.liquido_kg),
            'Toneladas que valen': tn(g.valido_kg), 'Merma (t)': tn(g.merma_kg), 'Merma (%)': g.merma_pct
        });
        hoja('Por destino', r.por_destino.map(g => grupo(g, 'Destino (silo / cliente)')), [28, 8, 30, 14, 15, 16, 18, 10, 10]);
        hoja('Por transportadora', r.por_transportadora.map(g => grupo(g, 'Transportadora')), [28, 8, 30, 14, 15, 16, 18, 10, 10]);
        hoja('Por lote', r.por_lote.map(g => ({ ...grupo(g, 'Cultivo · lotes'), 'Hectáreas': g.ha, 'Rendimiento (t/ha)': g.rendimiento_tn_ha })),
            [30, 8, 30, 14, 15, 16, 18, 10, 10, 10, 16]);
        hoja('Pendientes', r.pendientes.map(o => ({
            'N° OC': o.numero, 'Fecha': fmt(o.fecha), 'Placa': o.placa, 'Destino': o.destino, 'Qué falta': o.faltan.join('; ')
        })), [9, 12, 11, 24, 60]);
        return { buffer: XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }), nombre: `reporte_cosecha_${r.desde}_al_${r.hasta}.xlsx` };
    }
}

CosechaReporteService.ErrorReporte = ErrorReporte;
CosechaReporteService.tn = tn;
module.exports = CosechaReporteService;

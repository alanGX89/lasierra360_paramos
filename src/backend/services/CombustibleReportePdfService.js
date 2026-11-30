/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPORTE DE COMBUSTIBLE EN PDF — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Para la administración: un periodo con filtros (combustible, tipo, máquina,
 * persona, proveedor) y las secciones que se elijan:
 *
 *   resumen   · saldo al inicio y al cierre de cada tanque, ingresos, salidas, ajustes
 *   detalle   · cada movimiento con el saldo del tanque después de él
 *   maquinas  · litros, cargas y rendimiento por máquina
 *   personas  · litros por persona que recibió
 *   compras   · ingresos por proveedor, con monto si se cargó el precio
 *   control   · vales que faltan en la numeración y movimientos anulados
 *   firmas    · elaborado, revisado y aprobado
 *
 * A4 apaisado; encabezado de tabla repetido en cada página; "Página X de Y".
 * Los datos salen de CombustibleService.reporte().
 */
'use strict';

const CombustibleService = require('./CombustibleService');
const { MARGEN, UTIL, C: BASE, num, fecha, ahora, crearDocumento, encabezado, Pagina } = require('./ReportePdfBase');

const SECCIONES = ['resumen', 'detalle', 'maquinas', 'personas', 'compras', 'control', 'firmas'];

const C = { ...BASE, diesel: '#b45309', gasolina: '#2563eb' };
const NOMBRE = { diesel: 'Diésel', gasolina: 'Gasolina' };

const litros = (v) => (v == null ? '—' : num(v) + ' L');

class CombustibleReportePdfService {
    static get SECCIONES() { return SECCIONES; }

    /**
     * @param {Object} filtros  los de CombustibleService.reporte() + secciones: 'resumen,detalle,…'
     * @param {string} usuario  quién lo genera
     * @returns {Promise<{buffer: Buffer, nombre: string}>}
     */
    static async generar(filtros = {}, usuario = '') {
        const r = await CombustibleService.reporte(filtros);
        const pedidas = String(filtros.secciones || '').split(',').map(s => s.trim()).filter(s => SECCIONES.includes(s));
        const secciones = new Set(pedidas.length ? pedidas : SECCIONES);
        secciones.add('resumen');
        const generado = ahora();

        const periodo = `${fecha(r.desde)} al ${fecha(r.hasta)}`;
        const buffer = await crearDocumento(
            `Reporte de combustible ${periodo}`,
            `Reporte de combustible · ${periodo} · generado el ${generado}`,
            (doc) => {
                const p = new Pagina(doc);
                encabezado(doc, { titulo: 'Reporte de combustible', periodo: `Del ${periodo}`,
                    formato: 'COMBUSTIBLE', filtros: r.filtros, usuario, generado });
                this._resumen(p, r);
                if (secciones.has('detalle')) this._detalle(p, r);
                if (secciones.has('maquinas')) this._maquinas(p, r);
                if (secciones.has('personas')) this._personas(p, r);
                if (secciones.has('compras')) this._compras(p, r);
                if (secciones.has('control')) this._control(p, r);
                if (secciones.has('firmas')) p.firmas();
            });
        return { buffer, nombre: `reporte_combustible_${r.desde}_al_${r.hasta}.pdf` };
    }

    // ── Secciones ───────────────────────────────────────────────────────────
    static _resumen(p, r) {
        const doc = p.doc;
        p.titulo('Resumen del periodo');
        const tanques = Object.entries(r.tanques);
        const gap = 10;
        const ancho = (UTIL - gap * (tanques.length - 1)) / tanques.length;
        const y = doc.y;
        const alto = 74;
        tanques.forEach(([c, t], i) => {
            const x = MARGEN + i * (ancho + gap);
            doc.roundedRect(x, y, ancho, alto, 5).lineWidth(0.7).strokeColor(C.linea).stroke();
            doc.rect(x, y + 6, 3, alto - 12).fill(C[c]);
            doc.font('Helvetica-Bold').fontSize(10.5).fillColor(C[c]).text(t.nombre.toUpperCase(), x + 12, y + 8, { characterSpacing: 0.6 });
            const celdas = [['Saldo al inicio', litros(t.saldo_inicial)], ['Ingresos', '+' + litros(t.ingresos)], ['Salidas', '-' + litros(t.egresos)],
                ['Ajustes', (t.ajustes > 0 ? '+' : '') + litros(t.ajustes)], ['Saldo al cierre', litros(t.saldo_final)]];
            const ac = (ancho - 24) / celdas.length;
            celdas.forEach(([e, v], k) => {
                const cx = x + 12 + k * ac;
                doc.font('Helvetica').fontSize(7).fillColor(C.tenue).text(e.toUpperCase(), cx, y + 28, { width: ac - 4, characterSpacing: 0.3 });
                doc.font('Helvetica-Bold').fontSize(k === 4 ? 12 : 10.5).fillColor(k === 2 ? C.rojo : k === 1 ? C.verde : C.texto)
                    .text(v, cx, y + 40, { width: ac - 4, lineBreak: false });
            });
            doc.font('Helvetica').fontSize(7.5).fillColor(t.vales_faltantes.length ? C.rojo : C.tenue)
                .text(`${t.vales} vale(s) en el periodo${t.vales_anulados.length ? ` · anulados: ${t.vales_anulados.map(a => a.numero_vale).join(', ')}` : ''}${t.vales_faltantes.length ? ` · faltan en la numeración: ${t.vales_faltantes.join(', ')}` : ''}`,
                    x + 12, y + 58, { width: ancho - 24, height: 10, ellipsis: true });
        });
        doc.y = y + alto + 8;
        const tt = r.totales;
        const linea = [`${tt.movimientos} movimiento(s) con estos filtros`, `ingresos ${litros(tt.ingresos)}`, `salidas ${litros(tt.egresos)} en ${tt.vales} vale(s)`,
            tt.ajustes ? `ajustes ${litros(tt.ajustes)}` : null, tt.monto_compras ? `compras Bs ${num(tt.monto_compras)}` : null,
            tt.anulados ? `${tt.anulados} anulado(s) incluidos` : null].filter(Boolean).join('  ·  ');
        doc.rect(MARGEN, doc.y, UTIL, 18).fill(C.resumen);
        doc.font('Helvetica').fontSize(8.5).fillColor(C.texto).text(linea, MARGEN + 8, doc.y + 5, { width: UTIL - 16, lineBreak: false });
        doc.y += 22;
        if (r.filtrado) {
            doc.font('Helvetica').fontSize(7.5).fillColor(C.tenue)
                .text('Los recuadros muestran el tanque completo; la franja verde, solo lo que cumple los filtros.', MARGEN, doc.y, { width: UTIL });
            doc.y += 4;
        }
        doc.y += 6;
    }

    static _detalle(p, r) {
        const conSaldo = r.orden === 'fecha';
        const cols = [
            { t: 'Fecha', w: 54 }, { t: 'Comb.', w: 46 }, { t: 'Movimiento', w: 66 }, { t: 'Litros', w: 56, a: 'right' },
            ...(conSaldo ? [{ t: 'Saldo (L)', w: 62, a: 'right' }] : []),
            { t: 'Máquina / proveedor', w: 132 }, { t: 'Entregado a', w: 96 }, { t: 'Labor', w: 78 }, { t: 'Lectura', w: 48, a: 'right' }
        ];
        const usado = cols.reduce((s, c) => s + c.w, 0);
        cols.push({ t: 'Documento / observaciones', w: UTIL - usado });
        p.titulo(`Detalle de movimientos (${r.movimientos.length})`, 60);
        if (!r.movimientos.length) return p.vacio('No hay movimientos con estos filtros.');
        p.tabla(cols, r.movimientos.map(m => {
            const signo = m.tipo === 'egreso' ? '-' : m.litros > 0 ? '+' : '';
            const mov = { ingreso: 'Ingreso', egreso: `Vale ${m.numero_vale}`, ajuste: 'Ajuste' }[m.tipo];
            const obs = [m.documento ? 'Doc. ' + m.documento : null, m.precio_litro ? `Bs ${num(m.precio_litro)}/L` : null, m.observaciones,
                m.anulado ? `ANULADO: ${m.motivo_anulacion || ''}` : null].filter(Boolean).join(' · ');
            return {
                tachada: m.anulado,
                celdas: [
                    fecha(m.fecha), { texto: NOMBRE[m.combustible], color: C[m.combustible], negrita: true }, mov,
                    { texto: `${signo}${num(Math.abs(m.litros))}`, negrita: true, color: m.tipo === 'egreso' ? C.rojo : m.tipo === 'ingreso' ? C.verde : C.texto },
                    ...(conSaldo ? [m.saldo_tanque == null ? '—' : num(m.saldo_tanque)] : []),
                    [m.tipo === 'ingreso' ? m.proveedor : m.tipo === 'egreso' ? (m.equipo_nombre || 'Sin máquina') : '—', m.equipo_placa].filter(Boolean).join(' · '),
                    m.entregado_a || '—', m.labor || '—', m.lectura == null ? '—' : num(m.lectura, 1), obs || '—'
                ]
            };
        }), {
            total: [
                'TOTAL', '', '', { texto: `+${num(r.totales.ingresos)} / -${num(r.totales.egresos)}`, negrita: true },
                ...(conSaldo ? [''] : []), '', '', '', '', `Ajustes: ${num(r.totales.ajustes)} L`
            ]
        });
        if (!conSaldo) p.nota('El saldo del tanque se muestra solo cuando el detalle está ordenado por fecha.' +
            (r.orden === 'vale' ? ' Ordenado por número: si se cambió de talonario, los números nuevos pueden quedar antes que los anteriores.' : ''));
    }

    static _maquinas(p, r) {
        p.titulo('Consumo por máquina o vehículo', 60);
        if (!r.por_equipo.length) return p.vacio('No hubo salidas con estos filtros.');
        const cols = [{ t: 'Máquina / vehículo', w: 180 }, { t: 'Comb.', w: 60 }, { t: 'Cargas', w: 52, a: 'right' }, { t: 'Litros', w: 76, a: 'right' },
            { t: 'Promedio / carga', w: 86, a: 'right' }, { t: 'Rendimiento', w: 100 }];
        cols.push({ t: 'Operadores', w: UTIL - cols.reduce((s, c) => s + c.w, 0) });
        const total = r.por_equipo.reduce((s, e) => s + e.litros, 0);
        p.tabla(cols, r.por_equipo.map(e => ({
            celdas: [
                { texto: e.nombre, negrita: true }, { texto: NOMBRE[e.combustible], color: C[e.combustible], negrita: true }, String(e.cargas), num(e.litros),
                num(e.promedio), e.rendimiento ? `${num(e.rendimiento.valor)} ${e.rendimiento.unidad} (en ${e.rendimiento.tramo})` : '—', e.operadores.join(', ') || '—'
            ]
        })), { total: ['TOTAL', '', String(r.por_equipo.reduce((s, e) => s + e.cargas, 0)), { texto: num(total), negrita: true }, '', '', ''] });
        p.nota('El rendimiento sale cuando en los vales se anota el horómetro o el kilometraje.');
    }

    static _personas(p, r) {
        p.titulo('Combustible entregado por persona', 60);
        if (!r.por_persona.length) return p.vacio('No hubo salidas con estos filtros.');
        const cols = [{ t: 'Entregado a', w: 180 }, { t: 'Cargas', w: 60, a: 'right' }, { t: 'Diésel (L)', w: 86, a: 'right' },
            { t: 'Gasolina (L)', w: 86, a: 'right' }, { t: 'Total (L)', w: 86, a: 'right' }];
        cols.push({ t: 'Máquinas', w: UTIL - cols.reduce((s, c) => s + c.w, 0) });
        const sum = (k) => num(r.por_persona.reduce((s, x) => s + x[k], 0));
        p.tabla(cols, r.por_persona.map(x => ({
            celdas: [{ texto: x.persona, negrita: true }, String(x.cargas), x.diesel ? num(x.diesel) : '—', x.gasolina ? num(x.gasolina) : '—',
                { texto: num(x.total), negrita: true }, x.maquinas.join(', ') || '—']
        })), { total: ['TOTAL', String(r.por_persona.reduce((s, x) => s + x.cargas, 0)), sum('diesel'), sum('gasolina'), { texto: sum('total'), negrita: true }, ''] });
    }

    static _compras(p, r) {
        p.titulo('Ingresos por proveedor', 60);
        if (!r.por_proveedor.length) return p.vacio('No hubo ingresos con estos filtros.');
        const cols = [{ t: 'Proveedor', w: 190 }, { t: 'Comb.', w: 64 }, { t: 'Ingresos', w: 60, a: 'right' }, { t: 'Litros', w: 86, a: 'right' },
            { t: 'Monto (Bs)', w: 90, a: 'right' }, { t: 'Precio prom. (Bs/L)', w: 100, a: 'right' }];
        cols.push({ t: 'Hojas de ruta / facturas', w: UTIL - cols.reduce((s, c) => s + c.w, 0) });
        p.tabla(cols, r.por_proveedor.map(x => ({
            celdas: [{ texto: x.proveedor, negrita: true }, { texto: NOMBRE[x.combustible], color: C[x.combustible], negrita: true }, String(x.ingresos),
                num(x.litros), x.monto ? num(x.monto) : '—', x.litros_con_precio ? num(x.monto / x.litros_con_precio) : '—', x.documentos.join(', ') || '—']
        })), { total: ['TOTAL', '', String(r.por_proveedor.reduce((s, x) => s + x.ingresos, 0)), { texto: num(r.por_proveedor.reduce((s, x) => s + x.litros, 0)), negrita: true },
            r.totales.monto_compras ? num(r.totales.monto_compras) : '—', '', ''] });
        if (r.por_proveedor.some(x => x.litros_con_precio < x.litros)) p.nota('El monto suma solo los ingresos que tienen el precio por litro cargado.');
    }

    static _control(p, r) {
        // Título, una línea por tanque y el primer renglón de anulados van juntos en la misma página
        p.titulo('Control: numeración de vales y anulaciones', 28 + Object.keys(r.tanques).length * 26 + (r.anulados_periodo.length ? 48 : 20));
        const doc = p.doc;
        Object.values(r.tanques).forEach(t => {
            p.espacio(16);
            doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.texto).text(`${t.nombre}: `, MARGEN, doc.y, { continued: true })
                .font('Helvetica').fillColor(t.vales_faltantes.length ? C.rojo : C.verde)
                .text(t.vales_faltantes.length ? `faltan los vales ${t.vales_faltantes.join(', ')} (¿se perdieron o no se registraron?)` : 'la numeración de vales del periodo está completa');
            doc.y += 3;
            if (t.vales_anulados.length) {
                p.espacio(12);
                doc.font('Helvetica').fontSize(8).fillColor(C.tenue).text(
                    'Vales anulados en el talonario: ' + t.vales_anulados.map(a => `N° ${a.numero_vale} (${fecha(a.fecha)}: ${a.motivo})`).join(' · '), MARGEN + 10, doc.y, { width: UTIL - 10 });
                doc.y += 3;
            }
        });
        if (!r.anulados_periodo.length) {
            doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.texto).text('Anulados: ', MARGEN, doc.y, { continued: true })
                .font('Helvetica').fillColor(C.verde).text('no hay movimientos anulados en el periodo');
            doc.y += 6;
            return;
        }
        doc.y += 6;
        const cols = [{ t: 'Fecha', w: 60 }, { t: 'Comb.', w: 54 }, { t: 'Movimiento', w: 76 }, { t: 'Litros', w: 60, a: 'right' }, { t: 'Anuló', w: 120 }];
        cols.push({ t: 'Motivo', w: UTIL - cols.reduce((s, c) => s + c.w, 0) });
        p.tabla(cols, r.anulados_periodo.map(m => ({
            celdas: [fecha(m.fecha), { texto: NOMBRE[m.combustible], color: C[m.combustible], negrita: true },
                { ingreso: 'Ingreso', egreso: `Vale ${m.numero_vale}`, ajuste: 'Ajuste' }[m.tipo], num(Math.abs(m.litros)), m.anulado_por || '—', m.motivo_anulacion || '—']
        })));
    }
}

module.exports = CombustibleReportePdfService;

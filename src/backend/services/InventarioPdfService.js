/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SERVICIO: PDF DEL INVENTARIO ACTUAL - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Foto del inventario en el momento de generarlo, para comparar antes y después
 * de un flujo (OA → NS → DA → DEV) y ver si el stock se movió como debía:
 *   1. Resumen: productos, con stock, totales en L y kg, vencidos.
 *   2. Tabla de productos (código, nombre, ingrediente, categoría, envase,
 *      stock, vencimiento, estado), con el encabezado repetido en cada página.
 *   3. Últimos movimientos de stock (qué documento movió cuánto).
 *
 * A4 apaisado, sin dependencias nuevas (pdfkit ya está en el proyecto).
 */

'use strict';

const PDFDocument = require('pdfkit');
const db = require('../config/database');
const Marca = require('./MarcaDocumento');

const ANCHO = 841.89;           // A4 apaisado
const ALTO = 595.28;
const MARGEN = 36;
const UTIL = ANCHO - MARGEN * 2;
const PIE = 28;                 // espacio reservado al pie de página

const C = {
    titulo: '#1a472a',
    texto: '#1f2937',
    tenue: '#6b7280',
    linea: '#d1d5db',
    cabecera: '#e8f4ea',
    cebra: '#f7faf8',
    rojo: '#b91c1c',
    ambar: '#b45309'
};

// Columnas de la tabla de productos (anchos suman UTIL = 769.89)
const COLUMNAS = [
    { titulo: 'N°', ancho: 26, alinear: 'right' },
    { titulo: 'Código', ancho: 66 },
    { titulo: 'Producto', ancho: 168 },
    { titulo: 'Ingrediente activo', ancho: 150 },
    { titulo: 'Categoría', ancho: 74 },
    { titulo: 'Envase', ancho: 52, alinear: 'right' },
    { titulo: 'Stock', ancho: 74, alinear: 'right' },
    { titulo: 'Unid.', ancho: 34 },
    { titulo: 'Vence', ancho: 62 },
    { titulo: 'Estado', ancho: 63.89 }
];

const COLUMNAS_MOV = [
    { titulo: 'Fecha', ancho: 92 },
    { titulo: 'Tipo', ancho: 58 },
    { titulo: 'Documento', ancho: 92 },
    { titulo: 'Producto', ancho: 170 },
    { titulo: 'Cantidad', ancho: 74, alinear: 'right' },
    { titulo: 'Stock antes', ancho: 76, alinear: 'right' },
    { titulo: 'Stock después', ancho: 80, alinear: 'right' },
    { titulo: 'Motivo', ancho: 127.89 }
];

const num = (v, dec = 2) => {
    const n = parseFloat(v);
    if (!Number.isFinite(n)) return '—';
    return n.toLocaleString('es-BO', { minimumFractionDigits: 0, maximumFractionDigits: dec });
};
const fecha = (d) => d ? new Date(d).toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/La_Paz' }) : '—';
const fechaHora = (d) => d ? new Date(d).toLocaleString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/La_Paz' }) : '—';

class InventarioPdfService {

    async _datos(soloConStock) {
        const productos = (await db.query(`
            SELECT p.id, p.codigo, p.nombre, p.ingrediente_activo, p.capacidad_envase,
                   c.nombre AS categoria, u.codigo AS unidad,
                   COALESCE(ist.stock_total, 0)::float AS stock,
                   COALESCE((SELECT MIN(li.fecha_vencimiento) FROM lotes_ingreso li WHERE li.producto_id = p.id),
                            p.fecha_vencimiento) AS vence
            FROM productos p
            LEFT JOIN inventario_stock ist ON ist.producto_id = p.id
            LEFT JOIN categorias_producto c ON c.id = p.categoria_id
            LEFT JOIN unidades_medida u ON u.id = p.unidad_medida_id
            WHERE p.activo ${soloConStock ? 'AND COALESCE(ist.stock_total, 0) > 0' : ''}
            ORDER BY lower(p.nombre)
        `)).rows;

        const movimientos = (await db.query(`
            SELECT m.created_at, m.tipo, m.documento_tipo, m.documento_id, m.cantidad::float AS cantidad,
                   m.stock_anterior::float AS antes, m.stock_resultante::float AS despues, m.motivo,
                   p.nombre AS producto, u.codigo AS unidad,
                   CASE m.documento_tipo
                       WHEN 'NS'  THEN (SELECT numero_ns  FROM notas_salida WHERE id = m.documento_id)
                       WHEN 'DEV' THEN (SELECT numero_dev FROM devoluciones WHERE id = m.documento_id)
                   END AS numero_doc
            FROM movimientos_inventario m
            JOIN productos p ON p.id = m.producto_id
            LEFT JOIN unidades_medida u ON u.id = p.unidad_medida_id
            WHERE COALESCE(m.documento_tipo, '') <> 'INICIAL'
            ORDER BY m.created_at DESC, m.id DESC
            LIMIT 60
        `)).rows;

        return { productos, movimientos };
    }

    /**
     * @param {Object} opciones { soloConStock: boolean, usuario: string }
     * @returns {Promise<Buffer>}
     */
    async generar({ soloConStock = false, usuario = '' } = {}) {
        const { productos, movimientos } = await this._datos(soloConStock);
        const generado = new Date();
        const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
        const en60 = new Date(hoy); en60.setDate(en60.getDate() + 60);

        const estadoDe = (p) => {
            if (p.stock <= 0) return { texto: 'Sin stock', color: C.tenue };
            if (p.vence && new Date(p.vence) < hoy) return { texto: 'Vencido', color: C.rojo };
            if (p.vence && new Date(p.vence) <= en60) return { texto: 'Por vencer', color: C.ambar };
            return { texto: '', color: C.texto };
        };

        const conStock = productos.filter(p => p.stock > 0);
        const totalL = conStock.filter(p => (p.unidad || 'L') === 'L').reduce((s, p) => s + p.stock, 0);
        const totalKg = conStock.filter(p => p.unidad === 'kg').reduce((s, p) => s + p.stock, 0);
        const otros = conStock.filter(p => !['L', 'kg'].includes(p.unidad || 'L')).reduce((s, p) => s + p.stock, 0);
        const vencidos = conStock.filter(p => estadoDe(p).texto === 'Vencido').length;

        return new Promise((resolve, reject) => {
            const doc = new PDFDocument({
                size: 'A4', layout: 'landscape', margin: MARGEN, bufferPages: true,
                info: { Title: 'Inventario actual', Producer: 'ERP LaSierra360', Creator: 'ERP LaSierra360' }
            });
            const chunks = [];
            doc.on('data', c => chunks.push(c));
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);

            try {
                this._encabezado(doc, generado, usuario, soloConStock);
                this._resumen(doc, [
                    ['Productos', num(productos.length, 0)],
                    ['Con stock', num(conStock.length, 0)],
                    ['Stock total (L)', num(totalL)],
                    ['Stock total (kg)', num(totalKg)],
                    ...(otros > 0 ? [['Otras unidades', num(otros)]] : []),
                    ['Vencidos con stock', num(vencidos, 0)]
                ]);

                this._titulo(doc, 'Productos');
                this._tabla(doc, COLUMNAS, productos.map((p, i) => {
                    const est = estadoDe(p);
                    return {
                        tenue: p.stock <= 0,
                        celdas: [
                            String(i + 1), p.codigo || '—', p.nombre, p.ingrediente_activo || '—',
                            p.categoria || '—', p.capacidad_envase ? num(p.capacidad_envase) : '—',
                            num(p.stock), p.unidad || 'L', fecha(p.vence),
                            { texto: est.texto, color: est.color, negrita: est.texto === 'Vencido' }
                        ]
                    };
                }));

                doc.moveDown(1);
                this._titulo(doc, `Movimientos recientes (${movimientos.length ? 'últimos ' + movimientos.length : 'ninguno'} — sin contar el saldo inicial)`);
                if (movimientos.length) {
                    this._tabla(doc, COLUMNAS_MOV, movimientos.map(m => {
                        // Un ajuste (inventario físico) guarda la diferencia con su signo
                        const ajuste = m.tipo === 'ajuste';
                        const baja = m.tipo === 'salida' || (ajuste && m.cantidad < 0);
                        const etiqueta = m.tipo === 'salida' ? 'Salida' : m.tipo === 'ingreso' ? 'Ingreso' : ajuste ? 'Ajuste' : m.tipo;
                        return {
                            celdas: [
                                fechaHora(m.created_at),
                                { texto: etiqueta, color: baja ? C.rojo : C.titulo, negrita: true },
                                m.numero_doc || (m.documento_tipo === 'INVENTARIO' ? 'Inventario físico'
                                    : m.documento_tipo ? `${m.documento_tipo} #${m.documento_id || ''}` : '—'),
                                m.producto,
                                `${baja ? '-' : '+'}${num(Math.abs(m.cantidad))} ${m.unidad || ''}`,   // '-' ASCII: Helvetica no tiene el signo menos tipográfico
                                num(m.antes), num(m.despues), m.motivo || '—'
                            ]
                        };
                    }));
                } else {
                    doc.fontSize(9).font('Helvetica').fillColor(C.tenue)
                       .text('Todavía no hay movimientos de notas de salida ni devoluciones.', MARGEN, doc.y);
                }

                this._pies(doc, generado);
                doc.end();
            } catch (err) {
                try { doc.end(); } catch (_) { /* ya cerrado */ }
                reject(err);
            }
        });
    }

    // ── Piezas ────────────────────────────────────────────────────────────────

    /** Recuadro de control con el logo de Río Verde (MarcaDocumento) y, debajo, quién lo generó */
    _encabezado(doc, generado, usuario, soloConStock) {
        const y = Marca.cabecera(doc, { x: MARGEN, y: MARGEN - 8, ancho: UTIL, formato: 'INVENTARIO',
            subtitulo: soloConStock ? 'Solo productos con stock' : 'Todos los productos', alto: 54 });
        doc.fontSize(8).font('Helvetica').fillColor(C.tenue)
           .text(`Generado el ${fechaHora(generado)}${usuario ? ' por ' + usuario : ''}`, MARGEN, y + 6);
        doc.y = y + 22;
    }

    _resumen(doc, items) {
        const gap = 8;
        const ancho = (UTIL - gap * (items.length - 1)) / items.length;
        const y = doc.y;
        items.forEach(([etiqueta, valor], i) => {
            const x = MARGEN + i * (ancho + gap);
            doc.roundedRect(x, y, ancho, 42, 4).lineWidth(0.6).strokeColor(C.linea).stroke();
            doc.fontSize(7.5).font('Helvetica').fillColor(C.tenue)
               .text(etiqueta.toUpperCase(), x + 8, y + 7, { width: ancho - 16, characterSpacing: 0.4 });
            doc.fontSize(14).font('Helvetica-Bold').fillColor(C.texto)
               .text(valor, x + 8, y + 19, { width: ancho - 16 });
        });
        doc.y = y + 42 + 14;
    }

    _titulo(doc, texto) {
        if (doc.y > ALTO - MARGEN - PIE - 60) doc.addPage();
        doc.fontSize(11).font('Helvetica-Bold').fillColor(C.titulo).text(texto, MARGEN, doc.y);
        doc.y += 4;
    }

    _cabeceraTabla(doc, columnas) {
        const y = doc.y;
        doc.rect(MARGEN, y, UTIL, 18).fill(C.cabecera);
        let x = MARGEN;
        doc.fontSize(7.5).font('Helvetica-Bold').fillColor(C.titulo);
        columnas.forEach(col => {
            doc.text(col.titulo.toUpperCase(), x + 4, y + 6, {
                width: col.ancho - 8, align: col.alinear || 'left', lineBreak: false, characterSpacing: 0.3
            });
            x += col.ancho;
        });
        doc.y = y + 18;
    }

    _tabla(doc, columnas, filas) {
        const alto = 15;
        this._cabeceraTabla(doc, columnas);
        filas.forEach((fila, i) => {
            if (doc.y + alto > ALTO - MARGEN - PIE) {
                doc.addPage();
                doc.y = MARGEN;
                this._cabeceraTabla(doc, columnas);
            }
            const y = doc.y;
            if (i % 2 === 1) doc.rect(MARGEN, y, UTIL, alto).fill(C.cebra);
            let x = MARGEN;
            columnas.forEach((col, j) => {
                const celda = fila.celdas[j];
                const obj = typeof celda === 'object' && celda !== null ? celda : { texto: celda };
                doc.fontSize(8)
                   .font(obj.negrita ? 'Helvetica-Bold' : 'Helvetica')
                   .fillColor(obj.color || (fila.tenue ? C.tenue : C.texto))
                   .text(String(obj.texto ?? ''), x + 4, y + 4, {
                       width: col.ancho - 8, height: alto - 4, align: col.alinear || 'left', ellipsis: true   // una sola línea por celda
                   });
                x += col.ancho;
            });
            doc.moveTo(MARGEN, y + alto).lineTo(ANCHO - MARGEN, y + alto).lineWidth(0.3).strokeColor(C.linea).stroke();
            doc.y = y + alto;
        });
        doc.x = MARGEN;
    }

    _pies(doc, generado) {
        Marca.piesEnTodas(doc, { x: MARGEN, ancho: UTIL, y: ALTO - MARGEN - 10, texto: `Inventario actual · ${fechaHora(generado)}` });
    }
}

module.exports = new InventarioPdfService();

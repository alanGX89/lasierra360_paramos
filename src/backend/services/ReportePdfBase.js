/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * BASE DE LOS REPORTES EN PDF — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Lo que comparten los reportes para la administración y contabilidad
 * (combustible, cosecha…), para que todos se vean igual:
 *
 *   crearDocumento(titulo, dibujar)  → Buffer de un A4 apaisado con "Página X de Y"
 *   encabezado(doc, {...})            → recuadro de control (logo de Río Verde, título, código
 *                                       del formato), filtros y quién lo generó
 *   Pagina                            → títulos de sección, tablas con el encabezado
 *                                       repetido en cada página, totales, notas, firmas
 */
'use strict';

const PDFDocument = require('pdfkit');

const ANCHO = 841.89;
const ALTO = 595.28;
const MARGEN = 36;
const UTIL = ANCHO - MARGEN * 2;   // 769.89
const PIE = 30;
const Marca = require('./MarcaDocumento');

const C = {
    titulo: '#0f3a12', texto: '#1f2937', tenue: '#6b7280', linea: '#d1d5db',
    cabecera: '#0f3a12', cebra: '#f6f8f5', lima: '#80c500', rojo: '#b91c1c', verde: '#15803d',
    ambar: '#b45309', azul: '#2563eb', resumen: '#eef6e3'
};

const num = (v, dec = 2) => {
    const n = parseFloat(v);
    if (!Number.isFinite(n)) return '—';
    return n.toLocaleString('es-BO', { minimumFractionDigits: 0, maximumFractionDigits: dec });
};
const fecha = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—');
const ahora = () => new Date().toLocaleString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/La_Paz' });

/**
 * Arma el PDF: dibujar(doc) pone el contenido; al final se agrega el pie de cada página.
 * pie: texto de la izquierda del pie (a la derecha va "Página X de Y").
 */
function crearDocumento(titulo, pie, dibujar) {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({
            size: 'A4', layout: 'landscape', margin: MARGEN, bufferPages: true,
            info: { Title: titulo, Author: 'LaSierra360', Creator: 'ERP LaSierra360' }
        });
        const partes = [];
        doc.on('data', c => partes.push(c));
        doc.on('end', () => resolve(Buffer.concat(partes)));
        doc.on('error', reject);
        Promise.resolve()
            .then(() => dibujar(doc))
            .then(() => { pies(doc, pie); doc.end(); })
            .catch(e => { try { doc.end(); } catch (_) { /* ya cerrado */ } reject(e); });
    });
}

/** Encabezado: logo y documento a la izquierda; título y periodo a la derecha; filtros abajo */
/**
 * Encabezado: recuadro de control con el logo de Río Verde, el título y el código
 * del formato (MarcaDocumento); debajo, los filtros y quién lo generó.
 * formato: clave de config/documentos.js ('COMBUSTIBLE', 'COSECHA', …)
 */
function encabezado(doc, { titulo, periodo, formato, filtros = [], usuario, generado }) {
    let y = Marca.cabecera(doc, { x: MARGEN, y: MARGEN - 8, ancho: UTIL, formato, titulo, subtitulo: periodo, alto: 54 });
    y += 7;
    if (filtros.length) {
        doc.font('Helvetica-Bold').fontSize(8).fillColor(C.titulo).text('FILTROS: ', MARGEN, y, { continued: true, characterSpacing: 0.4 })
            .font('Helvetica').fillColor(C.texto).text(filtros.join('  ·  '), { characterSpacing: 0 });
        y = doc.y + 2;
    }
    doc.font('Helvetica').fontSize(7.5).fillColor(C.tenue).text(`Generado el ${generado || ahora()}${usuario ? ' por ' + usuario : ''}`, MARGEN, y);
    doc.y += 8;
}

/** Pie de todas las páginas: "Generado con LaSierra360 · texto" y "Página X de Y" */
function pies(doc, texto) {
    Marca.piesEnTodas(doc, { x: MARGEN, ancho: UTIL, y: ALTO - MARGEN - 8, texto });
}

/** Ayudas de maquetación: títulos, tablas con encabezado repetido, tarjetas, notas, firmas */
class Pagina {
    constructor(doc) { this.doc = doc; }
    get limite() { return ALTO - MARGEN - PIE; }

    espacio(alto) {
        if (this.doc.y + alto > this.limite) { this.doc.addPage(); this.doc.y = MARGEN; }
    }

    titulo(texto, minimo = 40) {
        const doc = this.doc;
        this.espacio(minimo);
        if (doc.y > MARGEN + 5) doc.y += 6;
        doc.font('Helvetica-Bold').fontSize(11.5).fillColor(C.titulo).text(texto, MARGEN, doc.y);
        doc.moveTo(MARGEN, doc.y + 2).lineTo(MARGEN + 40, doc.y + 2).lineWidth(2).strokeColor(C.lima).stroke();
        doc.y += 8;
    }

    nota(texto) {
        this.espacio(14);
        this.doc.font('Helvetica').fontSize(7.5).fillColor(C.tenue).text(texto, MARGEN, this.doc.y + 3, { width: UTIL });
        this.doc.y += 4;
    }

    vacio(texto) {
        this.espacio(20);
        this.doc.font('Helvetica').fontSize(9).fillColor(C.tenue).text(texto, MARGEN, this.doc.y + 2, { width: UTIL });
        this.doc.y += 6;
    }

    /** Fila de indicadores: [[etiqueta, valor, color?], …] en recuadros del mismo ancho */
    tarjetas(items, alto = 44) {
        const doc = this.doc;
        this.espacio(alto + 10);
        const gap = 8;
        const ancho = (UTIL - gap * (items.length - 1)) / items.length;
        const y = doc.y;
        items.forEach(([etiqueta, valor, color], i) => {
            const x = MARGEN + i * (ancho + gap);
            doc.roundedRect(x, y, ancho, alto, 4).lineWidth(0.6).strokeColor(C.linea).stroke();
            doc.font('Helvetica').fontSize(6.8).fillColor(C.tenue).text(etiqueta.toUpperCase(), x + 7, y + 7, { width: ancho - 14, height: 16, characterSpacing: 0.3 });
            doc.font('Helvetica-Bold').fontSize(12.5).fillColor(color || C.texto).text(valor, x + 7, y + alto - 21, { width: ancho - 14, lineBreak: false });
        });
        doc.y = y + alto + 10;
    }

    /** Franja verde con una línea de texto (totales de lo filtrado, aclaraciones) */
    franja(texto) {
        const doc = this.doc;
        this.espacio(24);
        doc.rect(MARGEN, doc.y, UTIL, 18).fill(C.resumen);
        doc.font('Helvetica').fontSize(8.5).fillColor(C.texto).text(texto, MARGEN + 8, doc.y + 5, { width: UTIL - 16, lineBreak: false, ellipsis: true });
        doc.y += 24;
    }

    _cabecera(cols) {
        const doc = this.doc;
        const y = doc.y;
        doc.font('Helvetica-Bold').fontSize(7);
        // Si algún título no entra en una línea, la cabecera crece a dos (en vez de montarse sobre la primera fila)
        const dosLineas = cols.some(c => doc.widthOfString(c.t.toUpperCase(), { characterSpacing: 0.3 }) > c.w - 8);
        const alto = dosLineas ? 26 : 18;
        doc.rect(MARGEN, y, UTIL, alto).fill(C.cabecera);
        let x = MARGEN;
        doc.fillColor('#ffffff');
        cols.forEach(c => {
            doc.text(c.t.toUpperCase(), x + 4, y + (dosLineas ? 5 : 6), { width: c.w - 8, height: alto - 4, align: c.a || 'left', characterSpacing: 0.3, lineGap: 0.5, ellipsis: true });
            x += c.w;
        });
        doc.y = y + alto;
    }

    _fila(cols, celdas, y, alto, estilo = {}) {
        const doc = this.doc;
        let x = MARGEN;
        cols.forEach((c, j) => {
            const v = celdas[j];
            const o = typeof v === 'object' && v !== null ? v : { texto: v };
            doc.font(o.negrita || estilo.negrita ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.8)
                .fillColor(estilo.tenue ? C.tenue : (o.color || C.texto))
                .text(String(o.texto ?? ''), x + 4, y + 4, { width: c.w - 8, height: alto - 4, align: c.a || 'left', ellipsis: true });
            x += c.w;
        });
    }

    /**
     * cols: [{ t: 'Título', w: ancho, a: 'right' }] (la última puede tomar el resto con anchoResto)
     * filas: [{ celdas: [...], tachada }] · celda: texto o { texto, color, negrita }
     * opciones.total: celdas de la fila de totales
     */
    tabla(cols, filas, opciones = {}) {
        const doc = this.doc;
        const alto = 15;
        this.espacio(18 + alto * 2);
        this._cabecera(cols);
        filas.forEach((f, i) => {
            if (doc.y + alto > this.limite) { doc.addPage(); doc.y = MARGEN; this._cabecera(cols); }
            const y = doc.y;
            if (i % 2 === 1) doc.rect(MARGEN, y, UTIL, alto).fill(C.cebra);
            this._fila(cols, f.celdas, y, alto, { tenue: f.tachada });
            if (f.tachada) doc.moveTo(MARGEN + 2, y + alto / 2).lineTo(ANCHO - MARGEN - 2, y + alto / 2).lineWidth(0.5).strokeColor(C.tenue).stroke();
            doc.moveTo(MARGEN, y + alto).lineTo(ANCHO - MARGEN, y + alto).lineWidth(0.3).strokeColor(C.linea).stroke();
            doc.y = y + alto;
        });
        if (opciones.total) {
            if (doc.y + alto > this.limite) { doc.addPage(); doc.y = MARGEN; this._cabecera(cols); }
            const y = doc.y;
            doc.rect(MARGEN, y, UTIL, alto + 2).fill(C.resumen);
            doc.moveTo(MARGEN, y).lineTo(ANCHO - MARGEN, y).lineWidth(1).strokeColor(C.titulo).stroke();
            this._fila(cols, opciones.total, y + 1, alto, { negrita: true });
            doc.y = y + alto + 2;
        }
        doc.x = MARGEN;
        doc.y += 4;
    }

    firmas(cargos = ['Elaborado por', 'Revisado por', 'Aprobado por']) {
        const doc = this.doc;
        this.espacio(90);
        doc.y += 40;
        const gap = 40;
        const ancho = (UTIL - gap * (cargos.length - 1)) / cargos.length;
        const y = doc.y;
        cargos.forEach((t, i) => {
            const x = MARGEN + i * (ancho + gap);
            doc.moveTo(x, y).lineTo(x + ancho, y).lineWidth(0.8).strokeColor(C.texto).stroke();
            doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.texto).text(t, x, y + 5, { width: ancho });
            doc.font('Helvetica').fontSize(7.5).fillColor(C.tenue).text('Nombre, cargo y fecha', x, y + 17, { width: ancho });
        });
        doc.y = y + 32;
    }
}

/** Columnas: la última ocupa lo que sobre del ancho útil */
function columnas(lista) {
    const usado = lista.slice(0, -1).reduce((s, c) => s + c.w, 0);
    const ultima = { ...lista[lista.length - 1], w: UTIL - usado };
    return [...lista.slice(0, -1), ultima];
}

module.exports = { ANCHO, ALTO, MARGEN, UTIL, PIE, C, num, fecha, ahora, crearDocumento, encabezado, pies, Pagina, columnas };

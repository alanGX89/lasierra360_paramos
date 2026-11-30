/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SERVICIO: PDF DEL INVENTARIO GENERAL (equipos, herramientas y bienes)
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Todo el inventario activo, ordenado:
 *   1. Encabezado con quién lo descargó y cuándo (hora de Bolivia).
 *   2. Indicadores y resumen por categoría (ítems, unidades, condición, valor).
 *   3. Una sección por categoría, en el orden del catálogo, con una ficha por
 *      equipo ordenada por código: foto principal, datos, condición y ubicación.
 *
 * A4 vertical, con pdfkit (ya está en el proyecto). Las fotos WebP no las
 * dibuja pdfkit: en su lugar va un recuadro que avisa que la foto está en el sistema.
 */

'use strict';

const path = require('path');
const fs = require('fs');
const PDFDocument = require('pdfkit');
const db = require('../config/database');
const Marca = require('./MarcaDocumento');

const ANCHO = 595.28;            // A4 vertical
const ALTO = 841.89;
const MARGEN = 36;
const UTIL = ANCHO - MARGEN * 2;
const PIE = 30;                  // espacio reservado al pie de página
const LIMITE = ALTO - MARGEN - PIE;

const RAIZ = path.join(__dirname, '../../..');           // las URL de fotos empiezan con /public/...

const C = {
    titulo: '#1a472a',
    texto: '#1f2937',
    tenue: '#6b7280',
    linea: '#d1d5db',
    fondo: '#f4f7f5',
    cabecera: '#e8f4ea'
};
const CONDICION = {
    bueno: { texto: 'Bueno', color: '#15803d' },
    regular: { texto: 'Regular', color: '#b45309' },
    malo: { texto: 'Malo', color: '#b91c1c' },
    en_reparacion: { texto: 'En reparación', color: '#c2410c' },
    de_baja: { texto: 'De baja', color: '#6b7280' }
};
const SIN_EVALUAR = { texto: 'Sin evaluar', color: '#6b7280' };
const ROLES = {
    sysadmin: 'Administrador del sistema', gerente: 'Gerente', tecnico_agronomo: 'Técnico agrónomo',
    administrador: 'Administrador', contador: 'Contador', auxiliar_agronomo: 'Auxiliar agrónomo'
};

const num = (v, dec = 2) => {
    const n = parseFloat(v);
    if (!Number.isFinite(n)) return '—';
    return n.toLocaleString('es-BO', { minimumFractionDigits: 0, maximumFractionDigits: dec });
};
const fechaHora = (d) => new Date(d).toLocaleString('es-BO', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/La_Paz'
});
const fecha = (d) => (d ? new Date(d).toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }) : '');

class InventarioGeneralPdfService {

    async _datos() {
        const { rows } = await db.query(`
            SELECT i.*, c.nombre AS categoria, c.color AS categoria_color, c.orden AS categoria_orden,
                   p.nombre AS propiedad_nombre,
                   (SELECT f.url FROM inv_gral_fotos f WHERE f.item_id = i.id ORDER BY f.es_principal DESC, f.id LIMIT 1) AS foto,
                   (SELECT count(*)::int FROM inv_gral_fotos f WHERE f.item_id = i.id) AS fotos
            FROM inv_gral_items i JOIN inv_gral_categorias c ON c.id = i.categoria_id
                 LEFT JOIN inv_gral_propiedades p ON p.id = i.propiedad_id
            WHERE i.activo
            ORDER BY c.orden, i.codigo`);
        const grupos = [];
        for (const r of rows) {
            let g = grupos[grupos.length - 1];
            if (!g || g.nombre !== r.categoria) grupos.push(g = { nombre: r.categoria, color: r.categoria_color || C.titulo, items: [] });
            g.items.push(r);
        }
        return { items: rows, grupos };
    }

    /**
     * @param {Object} usuario { nombre_completo, username, rol } — quien lo descarga
     * @returns {Promise<Buffer>}
     */
    async generar(usuario = {}) {
        const { items, grupos } = await this._datos();
        const generado = new Date();
        const quien = `${usuario.nombre_completo || usuario.username || '—'}${usuario.username ? ' (' + usuario.username + ')' : ''}`;
        const rol = ROLES[usuario.rol] || usuario.rol || '';

        return new Promise((resolve, reject) => {
            const doc = new PDFDocument({
                size: 'A4', margin: MARGEN, bufferPages: true,
                info: { Title: 'Inventario General — Río Verde', Author: quien, Producer: 'ERP LaSierra360', Creator: 'ERP LaSierra360' }
            });
            const chunks = [];
            doc.on('data', c => chunks.push(c));
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);

            try {
                this._encabezado(doc, generado, quien, rol, items.length, grupos.length);
                this._indicadores(doc, items);
                this._resumenCategorias(doc, grupos);
                grupos.forEach(g => this._seccion(doc, g));
                this._pies(doc, generado, quien);
                doc.end();
            } catch (err) {
                try { doc.end(); } catch (_) { /* ya cerrado */ }
                reject(err);
            }
        });
    }

    // ── Portada ───────────────────────────────────────────────────────────────

    _encabezado(doc, generado, quien, rol, nItems, nCategorias) {
        // Recuadro de control con el logo de Río Verde (MarcaDocumento)
        const fin = Marca.cabecera(doc, { x: MARGEN, y: MARGEN, ancho: UTIL, formato: 'INVENTARIO_GENERAL',
            subtitulo: 'Equipos, herramientas y bienes · por categoría y código' });

        // Datos de la descarga
        const y = fin + 12;
        const datos = [
            ['Descargado por', quien],
            ['Perfil', rol || '—'],
            ['Fecha y hora', `${fechaHora(generado)} (hora de Bolivia)`],
            ['Contenido', `${nItems} ítems activos en ${nCategorias} categorías`]
        ];
        const alto = 16 * datos.length + 12;
        doc.roundedRect(MARGEN, y, UTIL, alto, 5).fill(C.fondo);
        datos.forEach(([k, v], i) => {
            const yy = y + 8 + i * 16;
            doc.fontSize(8).font('Helvetica').fillColor(C.tenue).text(k.toUpperCase(), MARGEN + 12, yy + 1, { width: 110, characterSpacing: 0.4 });
            doc.fontSize(10).font('Helvetica-Bold').fillColor(C.texto).text(v, MARGEN + 128, yy, { width: UTIL - 140, lineBreak: false, ellipsis: true });
        });
        doc.y = y + alto + 14;
    }

    _indicadores(doc, items) {
        const cuenta = (c) => items.filter(i => i.condicion === c).length;
        const tarjetas = [
            ['Ítems', num(items.length, 0)],
            ['Unidades', num(items.reduce((s, i) => s + (Number(i.cantidad) || 0), 0), 0)],
            ['Bueno', num(cuenta('bueno'), 0)],
            ['Regular', num(cuenta('regular'), 0)],
            ['Malo o repar.', num(cuenta('malo') + cuenta('en_reparacion'), 0)],
            ['Sin evaluar', num(items.filter(i => !i.condicion).length, 0)],
            ['Valor (Bs)', num(items.reduce((s, i) => s + (Number(i.valor_estimado) || 0), 0), 0)]
        ];
        const gap = 6;
        const ancho = (UTIL - gap * (tarjetas.length - 1)) / tarjetas.length;
        const y = doc.y;
        tarjetas.forEach(([etiqueta, valor], i) => {
            const x = MARGEN + i * (ancho + gap);
            doc.roundedRect(x, y, ancho, 40, 4).lineWidth(0.6).strokeColor(C.linea).stroke();
            doc.fontSize(6.5).font('Helvetica').fillColor(C.tenue).text(etiqueta.toUpperCase(), x + 6, y + 7, { width: ancho - 12, characterSpacing: 0.3, lineBreak: false, ellipsis: true });
            doc.fontSize(13).font('Helvetica-Bold').fillColor(C.texto).text(valor, x + 6, y + 19, { width: ancho - 12, lineBreak: false });
        });
        doc.y = y + 40 + 16;
    }

    _resumenCategorias(doc, grupos) {
        doc.fontSize(11).font('Helvetica-Bold').fillColor(C.titulo).text('Resumen por categoría', MARGEN, doc.y);
        doc.y += 4;
        const cols = [
            { t: 'Categoría', w: 165 }, { t: 'Ítems', w: 40, a: 'right' }, { t: 'Unid.', w: 40, a: 'right' },
            { t: 'Bueno', w: 44, a: 'right' }, { t: 'Regular', w: 46, a: 'right' }, { t: 'Malo', w: 36, a: 'right' },
            { t: 'Repar.', w: 54, a: 'right' }, { t: 'Sin eval.', w: 46, a: 'right' }, { t: 'Valor Bs', w: UTIL - 471, a: 'right' }
        ];
        const fila = (celdas, y, opts = {}) => {
            let x = MARGEN;
            cols.forEach((c, j) => {
                doc.fontSize(opts.cab ? 7 : 8.5).font(opts.cab || opts.total ? 'Helvetica-Bold' : 'Helvetica')
                   .fillColor(opts.cab ? C.titulo : C.texto)
                   .text(String(celdas[j]), x + 4, y + (opts.cab ? 6 : 4), { width: c.w - 8, align: c.a || 'left', lineBreak: false, ellipsis: true });
                x += c.w;
            });
        };
        let y = doc.y;
        doc.rect(MARGEN, y, UTIL, 18).fill(C.cabecera);
        fila(cols.map(c => c.t.toUpperCase()), y, { cab: true });
        y += 18;
        const total = [0, 0, 0, 0, 0, 0, 0, 0];
        grupos.forEach((g, i) => {
            const it = g.items;
            const v = [
                it.length, it.reduce((s, x) => s + (Number(x.cantidad) || 0), 0),
                it.filter(x => x.condicion === 'bueno').length, it.filter(x => x.condicion === 'regular').length,
                it.filter(x => x.condicion === 'malo').length, it.filter(x => x.condicion === 'en_reparacion').length,
                it.filter(x => !x.condicion).length, it.reduce((s, x) => s + (Number(x.valor_estimado) || 0), 0)
            ];
            v.forEach((n, k) => { total[k] += n; });
            if (i % 2 === 1) doc.rect(MARGEN, y, UTIL, 16).fill(C.fondo);
            doc.rect(MARGEN, y + 4, 3, 8).fill(g.color);
            fila([g.nombre, ...v.map((n, k) => num(n, k === 7 ? 2 : 0))], y);
            y += 16;
        });
        doc.moveTo(MARGEN, y).lineTo(MARGEN + UTIL, y).lineWidth(0.8).strokeColor(C.titulo).stroke();
        fila(['TOTAL', ...total.map((n, k) => num(n, k === 7 ? 2 : 0))], y + 1, { total: true });
        doc.y = y + 22;
    }

    // ── Secciones por categoría ───────────────────────────────────────────────

    _cabeceraSeccion(doc, g, continuacion) {
        const y = doc.y;
        doc.rect(MARGEN, y, UTIL, 24).fill(g.color);
        doc.fontSize(11.5).font('Helvetica-Bold').fillColor('#ffffff')
           .text(`${g.nombre}${continuacion ? ' (continuación)' : ''}`, MARGEN + 10, y + 7, { width: UTIL - 120, lineBreak: false, ellipsis: true });
        doc.fontSize(9).font('Helvetica').fillColor('#ffffff')
           .text(`${g.items.length} ítem${g.items.length === 1 ? '' : 's'}`, MARGEN + UTIL - 110, y + 8.5, { width: 100, align: 'right', lineBreak: false });
        doc.y = y + 24 + 8;
    }

    _seccion(doc, g) {
        const ALTO_FICHA = 98;
        doc.addPage();                                  // cada categoría empieza en hoja nueva
        doc.y = MARGEN;
        this._cabeceraSeccion(doc, g, false);
        g.items.forEach(item => {
            if (doc.y + ALTO_FICHA > LIMITE) {
                doc.addPage();
                doc.y = MARGEN;
                this._cabeceraSeccion(doc, g, true);
            }
            const y = doc.y;
            this._ficha(doc, item, y, ALTO_FICHA);
            doc.y = y + ALTO_FICHA + 8;   // los textos de la ficha mueven doc.y: se vuelve a la base
        });
    }

    /** Corta el texto para que entre en una sola línea de ancho anchoMax (con el font/size ya puestos en doc) */
    _aUnaLinea(doc, texto, anchoMax) {
        let t = String(texto == null ? '' : texto);
        if (doc.widthOfString(t) <= anchoMax) return t;
        while (t.length > 1 && doc.widthOfString(t + '…') > anchoMax) t = t.slice(0, -1);
        return t + '…';
    }

    _foto(doc, url, x, y, w, h) {
        doc.save();
        doc.roundedRect(x, y, w, h, 4).clip();
        doc.rect(x, y, w, h).fill('#eef2ef');
        let ok = false;
        if (url) {
            const ruta = path.join(RAIZ, url.replace(/^\/+/, ''));
            if (fs.existsSync(ruta)) {
                try { doc.image(ruta, x, y, { fit: [w, h], align: 'center', valign: 'center' }); ok = true; } catch (_) { /* formato no soportado (WebP) */ }
            }
        }
        doc.restore();
        if (!ok) {
            doc.fontSize(7.5).font('Helvetica').fillColor(C.tenue)
               .text(url ? 'Foto en el sistema' : 'Sin foto', x, y + h / 2 - 4, { width: w, align: 'center' });
        }
    }

    _ficha(doc, it, y, alto) {
        const x = MARGEN;
        const fw = 118;
        doc.roundedRect(x, y, UTIL, alto, 5).lineWidth(0.6).strokeColor(C.linea).stroke();
        this._foto(doc, it.foto, x + 6, y + 6, fw, alto - 12);

        const tx = x + fw + 18;
        const tw = UTIL - fw - 26;
        // Código y condición
        const cond = CONDICION[it.condicion] || SIN_EVALUAR;
        doc.fontSize(8).font('Helvetica-Bold').fillColor(C.tenue)
           .text(`${it.codigo}${it.numero_origen ? '  ·  N° papel ' + it.numero_origen : ''}`, tx, y + 8, { width: tw - 90, lineBreak: false });
        const anchoCond = doc.fontSize(7.5).font('Helvetica-Bold').widthOfString(cond.texto) + 14;
        doc.roundedRect(x + UTIL - 8 - anchoCond, y + 6, anchoCond, 13, 6.5).fill(cond.color);
        doc.fillColor('#ffffff').text(cond.texto, x + UTIL - 8 - anchoCond, y + 9.3, { width: anchoCond, align: 'center', lineBreak: false });

        // Artículo
        doc.fontSize(11).font('Helvetica-Bold').fillColor(C.texto).text(it.articulo || '—', tx, y + 21, { width: tw, lineBreak: false, ellipsis: true });
        const marca = [it.marca, it.modelo, it.numero_serie ? 'Serie ' + it.numero_serie : null].filter(Boolean).join(' · ');
        if (marca) doc.fontSize(8.5).font('Helvetica').fillColor(C.tenue).text(marca, tx, y + 35, { width: tw, lineBreak: false, ellipsis: true });

        // Datos en dos columnas
        const cantidad = it.cantidad == null ? 'Sin confirmar' : `${num(it.cantidad, 2)} ${it.unidad || ''}`.trim();
        const propiedad = it.propiedad_nombre || 'Río Verde';
        const pares = [
            ['Cantidad', cantidad], ['Estado', it.estado || '—'],
            ['Ubicación', it.ubicacion || '—'], ['Responsable', it.responsable || '—'],
            ['Propiedad', propiedad],
            ['Valor', it.valor_estimado == null ? '—' : `${num(it.valor_estimado)} ${it.moneda || 'Bs'}`]
        ];
        const colW = tw / 2;
        pares.forEach(([k, v], i) => {
            const cx = tx + (i % 2) * colW;
            const cy = y + 49 + Math.floor(i / 2) * 11;
            doc.fontSize(7.5).font('Helvetica').fillColor(C.tenue).text(k + ':', cx, cy, { width: 52, lineBreak: false });
            doc.font('Helvetica-Bold').fillColor(C.texto);
            doc.text(this._aUnaLinea(doc, v, colW - 56), cx + 52, cy, { lineBreak: false });
        });

        // Descripción u observaciones, en una línea
        const nota = it.descripcion || it.observaciones;
        const extra = [it.fecha_inventario ? 'Inventariado ' + fecha(it.fecha_inventario) : null, it.fotos > 1 ? `${it.fotos} fotos` : null].filter(Boolean).join(' · ');
        if (nota || extra) {
            doc.fontSize(7.5).font('Helvetica-Oblique').fillColor(C.tenue)
               .text([nota, extra].filter(Boolean).join('  —  '), tx, y + alto - 15, { width: tw, height: 10, ellipsis: true });   // una sola línea
        }
    }

    _pies(doc, generado, quien) {
        Marca.piesEnTodas(doc, { x: MARGEN, ancho: UTIL, y: ALTO - MARGEN - 12, texto: `Inventario General · ${quien} · ${fechaHora(generado)}` });
    }

    // ── Kardex de un ítem (ficha completa sin historial de movimientos) ─────────

    /**
     * @param {Object} item    fila de inv_gral_items (+ categoria, foto) — como la da SELECT_ITEM
     * @param {Array}  fotos   [{ url, es_principal }]
     * @param {Array}  historial Reservado por compatibilidad; no se imprime.
     * @param {Object} usuario quien lo descarga
     * @returns {Promise<Buffer>}
     */
    async generarKardex(item, fotos, historial, usuario = {}) {
        const generado = new Date();
        const quien = `${usuario.nombre_completo || usuario.username || '—'}${usuario.username ? ' (' + usuario.username + ')' : ''}`;
        const foto = (fotos || []).find(f => f.es_principal) || (fotos || [])[0];

        return new Promise((resolve, reject) => {
            const doc = new PDFDocument({
                size: 'A4', margin: MARGEN, bufferPages: true,
                info: { Title: `Kardex ${item.codigo} — Río Verde`, Author: quien, Producer: 'ERP LaSierra360', Creator: 'ERP LaSierra360' }
            });
            const chunks = [];
            doc.on('data', c => chunks.push(c));
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);

            try {
                this._kardexEncabezado(doc, item);
                this._kardexDatos(doc, item, foto);
                Marca.piesEnTodas(doc, { x: MARGEN, ancho: UTIL, texto: `Kardex · ${item.codigo} · ${quien} · ${fechaHora(generado)}` });
                doc.end();
            } catch (err) {
                try { doc.end(); } catch (_) { /* ya cerrado */ }
                reject(err);
            }
        });
    }

    _kardexEncabezado(doc, item) {
        // Logo de la propiedad alineado al margen superior izquierdo.
        const logoPath = item.propiedad_logo ? path.join(RAIZ, item.propiedad_logo.replace(/^\/+/, '')) : Marca.LOGO;
        const altoLogo = 96;
        let anchoLogo = 0, altoReal = 0, hayLogo = fs.existsSync(logoPath);

        if (hayLogo) {
            try {
                const imagen = doc.openImage(logoPath);
                const proporcion = imagen.width / imagen.height;
                anchoLogo = Math.min(230, altoLogo * proporcion);
                altoReal = anchoLogo / proporcion;
            } catch (_) { hayLogo = false; }
        }
        const brechaLogoTexto = hayLogo ? 20 : 0;
        const anchoTexto = UTIL - anchoLogo - brechaLogoTexto;

        const tituloTxt = 'KARDEX DE ÍTEM — INVENTARIO GENERAL';
        let tituloSize = 14;
        while (tituloSize > 8 && doc.font('Helvetica-Bold').fontSize(tituloSize).widthOfString(tituloTxt) > anchoTexto) tituloSize -= 0.5;
        const subTxt = `Kardex · ${item.codigo}`;
        const xGrupo = MARGEN;

        let dibujado = false;
        if (hayLogo) {
            try { doc.image(logoPath, xGrupo, MARGEN, { fit: [anchoLogo, altoLogo], align: 'left', valign: 'top' }); dibujado = true; }
            catch (_) { /* formato no soportado (ej. SVG) */ }
        }
        const tx = xGrupo + (dibujado ? anchoLogo + brechaLogoTexto : 0);

        // Título y subtítulo centrados verticalmente junto al alto real del logo
        const altoTitulo = tituloSize * 1.15, altoSub = 9.5 * 1.2, brecha = 4;
        const altoRef = dibujado ? altoReal : (altoTitulo + brecha + altoSub);
        const yBloque = MARGEN + (altoRef - (altoTitulo + brecha + altoSub)) / 2;
        doc.font('Helvetica-Bold').fontSize(tituloSize).fillColor(C.titulo).text(tituloTxt, tx, yBloque, { lineBreak: false });
        doc.font('Helvetica').fontSize(9.5).fillColor(C.tenue).text(subTxt, tx, yBloque + altoTitulo + brecha, { lineBreak: false });
        doc.y = MARGEN + altoLogo + 10;
        doc.moveTo(MARGEN, doc.y).lineTo(MARGEN + UTIL, doc.y).lineWidth(0.6).strokeColor(C.linea).stroke();
        doc.y += 10;
    }

    _kardexDatos(doc, item, foto) {
        const y = doc.y;
        const fw = 130, fh = 130;
        this._foto(doc, foto ? foto.url : null, MARGEN, y, fw, fh);

        const tx = MARGEN + fw + 20;
        const tw = UTIL - fw - 20;
        doc.fontSize(15).font('Helvetica-Bold').fillColor(C.titulo);
        doc.text(this._aUnaLinea(doc, item.articulo || '—', tw), tx, y, { lineBreak: false });
        const marca = [item.marca, item.modelo, item.numero_serie ? 'Serie ' + item.numero_serie : null].filter(Boolean).join(' · ');
        if (marca) {
            doc.fontSize(9.5).font('Helvetica').fillColor(C.tenue);
            doc.text(this._aUnaLinea(doc, marca, tw), tx, y + 19, { lineBreak: false });
        }

        const cond = CONDICION[item.condicion] || SIN_EVALUAR;
        const cantidad = item.cantidad == null ? 'Sin confirmar' : `${num(item.cantidad, 2)} ${item.unidad || ''}`.trim();
        const propiedad = item.propiedad_nombre || 'Río Verde';
        const moneda = item.moneda || 'Bs';
        const valorTotal = item.valor_estimado == null ? null : Number(item.valor_estimado) * Number(item.cantidad || 1);
        const pares = [
            ['Categoría', item.categoria || '—'], ['Fabricante', item.fabricante || '—'],
            ['Condición', cond.texto], ['Cantidad', cantidad],
            ['Estado', item.estado || '—'], ['Ubicación', item.ubicacion || '—'],
            ['Sección', item.seccion || '—'],
            ['Responsable', item.responsable || '—'], ['Propiedad', propiedad],
            ['Valor unitario', item.valor_estimado == null ? '—' : `${num(item.valor_estimado)} ${moneda}`],
            ['Valor total', valorTotal == null ? '—' : `${num(valorTotal)} ${moneda}`],
            ['Fecha de adquisición', item.fecha_adquisicion ? fecha(item.fecha_adquisicion) : '—'],
            ['Fecha de inventario', item.fecha_inventario ? fecha(item.fecha_inventario) : '—'],
            ['N° en papel', item.numero_origen || '—'],
            ['Activo', item.activo ? 'Sí' : 'No, dado de baja'],
            ['Código activo fijo', item.codigo_activo_fijo || '—'],
            ['Peso', item.peso || '—'], ['Dimensiones (A×a×L)', [item.altura, item.ancho, item.largo].some(Boolean) ? `${item.altura || '—'} × ${item.ancho || '—'} × ${item.largo || '—'}` : '—']
        ];
        const colW = tw / 2;
        let cy = y + 36;
        for (let i = 0; i < pares.length; i += 2) {
            const fila = [pares[i], pares[i + 1]].filter(Boolean);
            doc.font('Helvetica-Bold').fontSize(8);
            const altoFila = Math.max(10, ...fila.map(([, v]) => doc.heightOfString(String(v), { width: colW - 96 })));
            fila.forEach(([k, v], j) => {
                const cx = tx + j * colW;
                doc.fontSize(8).font('Helvetica').fillColor(C.tenue).text(k + ':', cx, cy, { width: 92, lineBreak: false });
                doc.font('Helvetica-Bold').fillColor(C.texto).text(String(v), cx + 92, cy, { width: colW - 96 });
            });
            cy += altoFila + 4;
        }

        let yFinal = Math.max(y + fh, cy) + 6;
        const filasFicha = [];
        if (item.caracteristicas) filasFicha.push(['Características', item.caracteristicas]);
        if (item.funcion) filasFicha.push(['Función', item.funcion]);
        const obs = [item.descripcion, item.observaciones].filter(Boolean).join('  —  ');
        if (obs) filasFicha.push(['Observaciones', obs]);
        if (filasFicha.length) yFinal = this._kardexTablaTexto(doc, yFinal, filasFicha) + 6;
        if (!item.activo && item.motivo_baja) {
            doc.fontSize(8.5).font('Helvetica-Bold').fillColor(CONDICION.de_baja.color).text('Motivo de baja: ', MARGEN, yFinal, { continued: true })
               .font('Helvetica').fillColor(C.texto).text(item.motivo_baja, { width: UTIL - 70 });
            yFinal = doc.y + 8;
        }
        doc.y = yFinal + 6;
    }

    _kardexCabeceraTabla(doc, y, cols) {
        doc.rect(MARGEN, y, UTIL, 16).fill(C.cabecera);
        let x = MARGEN;
        cols.forEach(c => {
            doc.fontSize(7).font('Helvetica-Bold').fillColor(C.titulo).text(c.t.toUpperCase(), x + 5, y + 5, { width: c.w - 8, lineBreak: false, characterSpacing: 0.2 });
            x += c.w;
        });
        return y + 16;
    }

    /** Características/Función/Observaciones como tabla de 2 columnas (Dato | Detalle). Devuelve la y final. */
    _kardexTablaTexto(doc, yInicio, filas) {
        const cols = [{ t: 'Dato', w: 110 }, { t: 'Detalle', w: UTIL - 110 }];
        let y = this._kardexCabeceraTabla(doc, yInicio, cols);
        filas.forEach(([label, valor], i) => {
            doc.fontSize(8.5).font('Helvetica');
            const altoFila = Math.max(16, doc.heightOfString(valor, { width: cols[1].w - 10 }) + 8);
            if (y + altoFila > LIMITE) {
                doc.addPage();
                y = this._kardexCabeceraTabla(doc, MARGEN, cols);
            }
            if (i % 2 === 1) doc.rect(MARGEN, y, UTIL, altoFila).fill(C.fondo);
            doc.fontSize(8).font('Helvetica-Bold').fillColor(C.titulo).text(label, MARGEN + 5, y + 5, { width: cols[0].w - 10 });
            doc.fontSize(8.5).font('Helvetica').fillColor(C.texto).text(valor, MARGEN + cols[0].w + 5, y + 5, { width: cols[1].w - 10 });
            y += altoFila;
            doc.moveTo(MARGEN, y).lineTo(MARGEN + UTIL, y).lineWidth(0.3).strokeColor(C.linea).stroke();
        });
        return y;
    }

    _kardexMovimientos(doc, historial) {
        const TIPO_LABEL = { alta: 'Alta', edicion: 'Edición', baja: 'Baja', reactivacion: 'Reactivación', foto: 'Foto', mantenimiento: 'Mantenim.' };
        doc.fontSize(11).font('Helvetica-Bold').fillColor(C.titulo).text('Movimientos', MARGEN, doc.y);
        doc.y += 4;
        const cols = [{ t: 'Fecha y hora', w: 92 }, { t: 'Tipo', w: 62 }, { t: 'Detalle', w: UTIL - 92 - 62 - 105 }, { t: 'Usuario', w: 105 }];
        let y = this._kardexCabeceraTabla(doc, doc.y, cols);
        if (!historial.length) {
            doc.fontSize(8.5).font('Helvetica-Oblique').fillColor(C.tenue).text('Sin movimientos registrados.', MARGEN + 5, y + 6);
            doc.y = y + 22;
            return;
        }
        historial.forEach((h, i) => {
            const detalle = h.detalle || '—';
            doc.fontSize(8).font('Helvetica');
            const altoFila = Math.max(16, doc.heightOfString(detalle, { width: cols[2].w - 10 }) + 8);
            if (y + altoFila > LIMITE) {
                doc.addPage();
                y = this._kardexCabeceraTabla(doc, MARGEN, cols);
            }
            if (i % 2 === 1) doc.rect(MARGEN, y, UTIL, altoFila).fill(C.fondo);
            let x = MARGEN;
            [fechaHora(h.created_at), TIPO_LABEL[h.tipo] || h.tipo, detalle, h.usuario || '—'].forEach((texto, j) => {
                doc.fontSize(8).font(j === 1 ? 'Helvetica-Bold' : 'Helvetica').fillColor(j === 1 ? C.titulo : C.texto)
                   .text(String(texto), x + 5, y + 5, { width: cols[j].w - 10, lineBreak: j === 2, ellipsis: j !== 2 });
                x += cols[j].w;
            });
            y += altoFila;
            doc.moveTo(MARGEN, y).lineTo(MARGEN + UTIL, y).lineWidth(0.3).strokeColor(C.linea).stroke();
        });
        doc.y = y + 10;
    }
}

module.exports = new InventarioGeneralPdfService();

/**
 * SERVICIO DE GENERACIÓN DE PDF - ERP LaSierra360
 * Genera reportes detallados de Descargos de Aplicación.
 *
 * Hoja 1: el descargo (trazabilidad, datos de campo, consumo, firmas).
 * Anexo:  el mapa de aplicación dibujado (lotes, áreas por receta numeradas,
 *         norte y escala) y en el mismo anexo todos los datos: recetas,
 *         hectáreas por lote, cada área con fecha/máquina/chofer y el resumen
 *         por máquina.
 */

/** '#16a34a' -> [22,163,74], para dibujar líneas de color en el PDF */
function _hexARgb(hex) {
    const limpio = (hex || '#16a34a').replace('#', '');
    const num = parseInt(limpio.length === 3
        ? limpio.split('').map((c) => c + c).join('')
        : limpio, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

const _pdfNum = (n, dec = 2) => (n == null || n === '' || isNaN(n) ? '-' : String(Math.round(Number(n) * 10 ** dec) / 10 ** dec));
const _pdfFecha = (f) => (f ? String(f).slice(0, 10).split('-').reverse().join('/') : '-');

/** Tamaños de hoja que puede elegir quien imprime. Todo el layout lee
 *  pageWidth/pageHeight del propio doc, así que se adapta solo a cada uno. */
const FORMATOS_HOJA = {
    a4: { jspdf: 'a4', nombre: 'A4', medida: '210 × 297 mm' },
    carta: { jspdf: 'letter', nombre: 'Carta', medida: '216 × 279 mm' },
    oficio: { jspdf: [216, 330], nombre: 'Oficio', medida: '216 × 330 mm' }
};

const ReportePDF = {
    /**
     * Genera y descarga el PDF de un Descargo de Aplicación
     * @param {Object} data - Datos completos del descargo (DA + OA + NS + DEV)
     * @param {string} formatoHoja - 'a4' | 'carta' | 'oficio' (por defecto 'carta')
     */
    async generarDescargo(data, formatoHoja = 'carta') {
        const { jsPDF } = window.jspdf;
        const fmt = FORMATOS_HOJA[formatoHoja] || FORMATOS_HOJA.carta;
        const doc = new jsPDF('p', 'mm', fmt.jspdf);
        const pageWidth = doc.internal.pageSize.width;
        const pageHeight = doc.internal.pageSize.height;

        // --- CONFIGURACIÓN DE ESTILO ---
        const primaryColor = [26, 71, 42]; // Verde LaSierra
        const secondaryColor = [120, 120, 120]; // Gris suave
        const borderColor = [200, 200, 200];
        const lightBg = [245, 248, 245];

        // Datos del mapa (recetas, áreas, máquinas): se arman antes para saber si hay anexo
        const informe = await this._informeDelMapa(data);
        await this._cargarMarca();
        // Firmas guardadas en el perfil de cada persona: se estampan solas, sin
        // volver a pedírselas (técnico al registrar, quien valida al dar el OK).
        const firmaTecnico = await this._cargarFirma(data.firma_tecnico);
        const firmaValidacion = await this._cargarFirma(data.firma_validacion);

        // --- CABECERA LIMPIA Y PROFESIONAL ---
        this._cabecera(doc, data, 'DESCARGO DE APLICACIÓN');

        // --- CUADRO DE RESUMEN (LIGERO) ---
        let currentY = 45;
        doc.setDrawColor(...borderColor);
        doc.setLineWidth(0.1);
        doc.setFillColor(...lightBg);
        doc.roundedRect(15, currentY, pageWidth - 30, 25, 2, 2, 'F');

        doc.setFontSize(9);
        doc.setTextColor(...secondaryColor);
        doc.setFont('helvetica', 'bold');
        doc.text('FECHA DE APLICACIÓN', 20, currentY + 8);
        doc.text('TÉCNICO RESPONSABLE', 75, currentY + 8);
        doc.text('ESTADO FLUJO', pageWidth - 55, currentY + 8);

        doc.setFontSize(11);
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'normal');
        const fechas = informe ? [...new Set(informe.areas.map(a => a.trabajo.fecha).filter(Boolean))].sort() : [];
        doc.text(fechas.length > 1 ? `${_pdfFecha(fechas[0])} al ${_pdfFecha(fechas[fechas.length - 1])}` : _pdfFecha(fechas[0] || data.fecha_aplicacion), 20, currentY + 16);
        doc.text(data.ejecutado_por || 'N/A', 75, currentY + 16);

        const estadoLabel = (data.estado || 'pendiente').toUpperCase();
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...(data.estado === 'validado' ? [40, 120, 40] : [120, 120, 40]));
        doc.text(estadoLabel, pageWidth - 55, currentY + 16);

        // --- ICONOS PROFESIONALES (DIBUJADOS) ---
        currentY += 40;

        const drawIcon = (x, y, type) => {
            doc.setDrawColor(...primaryColor);
            doc.setLineWidth(0.5);
            doc.circle(x, y, 3, 'S');
            doc.setFontSize(6);
            doc.setFont('helvetica', 'bold');
            doc.text(type, x, y + 0.5, { align: 'center', baseline: 'middle' });
        };

        doc.setFontSize(11);
        doc.setTextColor(...primaryColor);
        doc.setFont('helvetica', 'bold');
        doc.text('TRAZABILIDAD DEL PROCESO', 15, currentY);
        doc.line(15, currentY + 2, 40, currentY + 2);

        // Los 3 pasos en una sola franja compacta (en vez de sueltos a lo ancho
        // de la hoja), con separadores, para aprovechar mejor el espacio.
        currentY += 7;
        const trazaH = 16;
        const trazaW = pageWidth - 30;
        const colW = trazaW / 3;
        doc.setDrawColor(...borderColor);
        doc.setLineWidth(0.1);
        doc.setFillColor(...lightBg);
        doc.roundedRect(15, currentY, trazaW, trazaH, 2, 2, 'F');

        const traceItems = [
            { id: 'OA', label: 'Orden de Aplicación', value: data.numero_oa || 'N/A' },
            { id: 'NS', label: 'Nota de Salida', value: data.numero_ns || 'N/A' },
            { id: 'DV', label: 'Devolución', value: data.numero_dev || 'N/A' }
        ];

        traceItems.forEach((item, i) => {
            const xPos = 15 + i * colW;
            if (i) {
                doc.setDrawColor(...borderColor);
                doc.setLineWidth(0.1);
                doc.line(xPos, currentY + 2, xPos, currentY + trazaH - 2);
            }
            drawIcon(xPos + 8, currentY + trazaH / 2, item.id);
            doc.setFontSize(9);
            doc.setTextColor(0, 0, 0);
            doc.setFont('helvetica', 'bold');
            doc.text(item.label, xPos + 14, currentY + trazaH / 2 - 2.5);
            doc.setFont('helvetica', 'normal');
            doc.text(item.value, xPos + 14, currentY + trazaH / 2 + 3);
        });

        // --- DATOS DE CAMPO ---
        currentY += trazaH + 10;
        doc.setFontSize(11);
        doc.setTextColor(...primaryColor);
        doc.setFont('helvetica', 'bold');
        doc.text('DETALLES DE CAMPO Y MAQUINARIA', 15, currentY);
        doc.line(15, currentY + 2, 40, currentY + 2);

        currentY += 10;
        doc.setFontSize(9);
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'normal');

        const fieldData = [
            `Área Total: ${data.area_aplicada || 0} ha`,
            `Lotes: ${data.lotes_aplicados || 'N/A'}`,
            `Maquinaria: ${data.maquinaria_utilizada || 'N/A'}`,
            `Operadores: ${data.operadores_campo || 'N/A'}`,
            `Boquilla: ${data.boquilla || 'N/A'}`,
            `Caudal: ${data.caudal_lt_ha != null ? data.caudal_lt_ha + ' Lt/Ha' : 'N/A'}`,
            `Tiempo/Humedad: ${data.tiempo_humedad || 'N/A'}`
        ];

        // Hasta 2 líneas por campo: Maquinaria y Operadores pueden traer más de
        // un valor (ej. "STARA3100, Tractor2") y no deben cortarse con "…".
        const fieldLineas = fieldData.map((text) => {
            const lineas = doc.splitTextToSize(`• ${text}`, 86);
            if (lineas.length > 2) lineas[1] += '…';
            return lineas.slice(0, 2);
        });
        const lineH = 4, filaGap = 3;
        for (let fila = 0; fila * 2 < fieldData.length; fila++) {
            const izq = fieldLineas[fila * 2] || [];
            const der = fieldLineas[fila * 2 + 1] || [];
            izq.forEach((linea, j) => doc.text(linea, 15, currentY + j * lineH));
            der.forEach((linea, j) => doc.text(linea, 105, currentY + j * lineH));
            currentY += Math.max(izq.length, der.length, 1) * lineH + filaGap;
        }

        // --- CROQUIS ANTIGUO (descargos pintados antes de las recetas) ---
        if (!informe) currentY = this._croquisAntiguo(doc, data, currentY);

        // --- TABLA DE PRODUCTOS ---
        currentY += 10;
        doc.setFontSize(11);
        doc.setTextColor(...primaryColor);
        doc.setFont('helvetica', 'bold');
        doc.text('CONSUMO DE INSUMOS', 15, currentY);
        currentY += 5;

        const tableBody = (data.productos_aplicados || []).map(p => [
            p.producto_nombre || p.nombre,
            p.unidad || 'und',
            _pdfNum(p.cantidad_despachada || 0, 1),
            _pdfNum(p.cantidad_devuelta || 0, 1),
            _pdfNum(p.cantidad_aplicada || 0, 1),
            p.area_pintada_ha != null ? _pdfNum(p.area_pintada_ha, 1) : '-',
            p.dosis_real != null ? _pdfNum(p.dosis_real, 1) : '-'
        ]);

        doc.autoTable({
            startY: currentY,
            head: [['Producto', 'Unidad', 'Salió', 'Vuelve', 'Aplicado', 'Área (ha)', 'Dosis real /ha']],
            body: tableBody,
            theme: 'plain',
            headStyles: {
                fillColor: [255, 255, 255],
                textColor: primaryColor,
                fontStyle: 'bold',
                lineWidth: { bottom: 0.5 },
                lineColor: primaryColor
            },
            styles: { fontSize: 8, cellPadding: 3, valign: 'middle' },
            alternateRowStyles: { fillColor: [250, 252, 250] },
            columnStyles: { 0: { fontStyle: 'bold', cellWidth: 50 }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right', fontStyle: 'bold' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
            // bottom reserva el espacio del pie de página: sin esto, en una hoja
            // más baja (carta/oficio) una tabla larga podía terminar pisándolo.
            margin: { left: 15, right: 15, bottom: 18 }
        });

        currentY = doc.lastAutoTable.finalY + 6;
        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'italic');
        doc.setTextColor(...secondaryColor);
        doc.text('Aplicado = lo que salió de bodega menos lo que vuelve. Dosis real = aplicado / área.', 15, currentY);
        currentY += 9;

        // --- OBSERVACIONES ---
        // huboSalto: si para que observaciones o firmas entraran hubo que abrir
        // una hoja nueva. En ese caso NO se las anda a pegar al pie (ver abajo):
        // eso es justo lo que dejaba una hoja casi en blanco con solo un par de
        // líneas arriba y la firma allá abajo ("espacio mal usado" en carta).
        let huboSalto = false;
        if (data.observaciones || data.incidencias) {
            if (currentY > pageHeight - 45) { doc.addPage(); currentY = 20; huboSalto = true; }
            doc.setFillColor(...lightBg);
            doc.rect(15, currentY, pageWidth - 30, 20, 'F');
            doc.setFontSize(9);
            doc.setTextColor(0, 0, 0);
            doc.setFont('helvetica', 'bold');
            doc.text('OBSERVACIONES:', 20, currentY + 7);
            doc.setFont('helvetica', 'normal');

            const obsText = doc.splitTextToSize(`${data.observaciones || ''} ${data.incidencias || ''}`, pageWidth - 40);
            doc.text(obsText.slice(0, 2), 20, currentY + 12);
            currentY += 25;
        }

        // --- FIRMAS ELEGANTES ---
        if (currentY > pageHeight - 20) { doc.addPage(); currentY = 20; huboSalto = true; }
        // Ancladas cerca del pie solo cuando comparten hoja con el resto del
        // descargo (se ve prolijo). Si recién se abrió una hoja para esto,
        // se quedan junto al contenido de arriba en vez de saltar al fondo.
        if (!huboSalto) currentY = Math.max(currentY, pageHeight - 45);
        doc.setDrawColor(...borderColor);
        doc.setLineWidth(0.1);
        doc.line(30, currentY, 85, currentY);
        doc.line(pageWidth - 85, currentY, pageWidth - 30, currentY);

        // Firma guardada de cada persona (si la tiene): estampada sola, encima
        // de su línea, en vez de dejar el espacio en blanco para firmar a mano.
        const dibujarFirma = (firma, cx, yLinea) => {
            if (!firma) return;
            const maxW = 40, maxH = 11;
            let w = maxW, h = w * firma.h / firma.w;
            if (h > maxH) { h = maxH; w = h * firma.w / firma.h; }
            try { doc.addImage(firma.dataUrl, 'PNG', cx - w / 2, yLinea - h - 1, w, h); } catch (_) { /* sin firma */ }
        };
        dibujarFirma(firmaTecnico, 57.5, currentY);
        dibujarFirma(firmaValidacion, pageWidth - 57.5, currentY);

        doc.setFontSize(8);
        doc.setTextColor(...secondaryColor);
        doc.setFont('helvetica', 'normal');
        doc.text('TÉCNICO EN CAMPO', 57.5, currentY + 5, { align: 'center' });
        doc.text('FIRMA AUTORIZADA', pageWidth - 57.5, currentY + 5, { align: 'center' });

        doc.setFont('helvetica', 'italic');
        doc.text(data.ejecutado_por || 'Franklin', 57.5, currentY - 2, { align: 'center' });
        if (data.validado_por) doc.text(data.validado_por, pageWidth - 57.5, currentY - 2, { align: 'center' });

        // --- ANEXO: mapa + datos ---
        if (informe) this._anexo(doc, data, informe);

        // Pie con número de hoja
        const total = doc.internal.getNumberOfPages();
        for (let i = 1; i <= total; i++) {
            doc.setPage(i);
            doc.setFontSize(7);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(...secondaryColor);
            doc.setDrawColor(209, 213, 219);
            doc.setLineWidth(0.15);
            doc.line(15, pageHeight - 13, pageWidth - 15, pageHeight - 13);
            if (this._iconoSistema) { try { doc.addImage(this._iconoSistema, 'PNG', 15, pageHeight - 12.2, 3, 3); } catch (_) { /* sin ícono */ } }
            doc.text(`Generado con LaSierra360  ·  Hacienda Río Verde  ·  ${new Date().toLocaleString('es-BO')}`, this._iconoSistema ? 19.5 : 15, pageHeight - 10);
            doc.text(`${data.numero_da || ''}  ·  Página ${i} de ${total}`, pageWidth - 15, pageHeight - 10, { align: 'right' });
        }

        // Descarga
        doc.save(`Descargo_${data.numero_da || 'DA'}.pdf`);
        return doc;
    },

    /**
     * Pregunta en qué tamaño de hoja imprimir (recuerda la última elección).
     * @returns {Promise<string|null>} 'a4' | 'carta' | 'oficio', o null si cancela.
     */
    elegirFormatoHoja() {
        const guardado = localStorage.getItem('da_formato_hoja');
        const previo = FORMATOS_HOJA[guardado] ? guardado : 'carta';
        return new Promise((resolve) => {
            const anterior = document.activeElement;
            const fondo = document.createElement('div');
            fondo.setAttribute('role', 'presentation');
            fondo.style.cssText = 'position:fixed;inset:0;z-index:20000;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px;';
            fondo.innerHTML = `
                <div role="dialog" aria-modal="true" aria-labelledby="da-fmt-titulo" style="background:#fff;border-radius:14px;width:min(360px,100%);box-shadow:0 24px 60px rgba(15,23,42,.35);overflow:hidden;">
                    <div style="padding:18px 20px 4px;">
                        <h3 id="da-fmt-titulo" style="margin:0 0 4px;font-size:1.05rem;color:#0f172a;display:flex;align-items:center;gap:8px;"><i class="fas fa-file-pdf" style="color:#7c3aed;"></i> Tamaño de hoja</h3>
                        <p style="margin:0 0 14px;color:#64748b;font-size:.85rem;">¿En qué tamaño vas a imprimir este Descargo?</p>
                    </div>
                    <div style="display:flex;flex-direction:column;gap:8px;padding:0 20px 18px;">
                        ${Object.entries(FORMATOS_HOJA).map(([clave, f]) => `
                            <button type="button" class="da-fmt-op" data-fmt="${clave}" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;border:1.5px solid ${clave === previo ? '#15803d' : '#e2e8f0'};border-radius:10px;background:${clave === previo ? '#f0fdf4' : '#fff'};cursor:pointer;font:inherit;font-size:.92rem;color:#0f172a;text-align:left;">
                                <span><strong>${f.nombre}</strong><br><small style="color:#64748b;">${f.medida}</small></span>
                                ${clave === previo ? '<i class="fas fa-check" style="color:#15803d;"></i>' : ''}
                            </button>
                        `).join('')}
                    </div>
                    <div style="display:flex;justify-content:flex-end;padding:12px 20px;border-top:1px solid #e2e8f0;">
                        <button type="button" id="da-fmt-cancelar" style="min-height:38px;padding:0 16px;border-radius:8px;font-weight:600;cursor:pointer;font-size:.88rem;border:1px solid #cbd5e1;background:#fff;color:#334155;">Cancelar</button>
                    </div>
                </div>`;
            document.body.appendChild(fondo);

            let cerrado = false;
            const cerrar = (valor) => {
                if (cerrado) return;
                cerrado = true;
                document.removeEventListener('keydown', teclado, true);
                fondo.remove();
                if (anterior && anterior.focus) { try { anterior.focus(); } catch (_) { /* sin foco previo */ } }
                resolve(valor);
            };
            const teclado = (e) => { if (e.key === 'Escape') { e.preventDefault(); cerrar(null); } };
            document.addEventListener('keydown', teclado, true);
            fondo.querySelectorAll('.da-fmt-op').forEach((btn) => {
                btn.onclick = () => {
                    const clave = btn.dataset.fmt;
                    localStorage.setItem('da_formato_hoja', clave);
                    cerrar(clave);
                };
            });
            fondo.querySelector('#da-fmt-cancelar').onclick = () => cerrar(null);
            fondo.addEventListener('mousedown', (e) => { if (e.target === fondo) fondo.dataset.fuera = '1'; });
            fondo.addEventListener('click', (e) => { if (e.target === fondo && fondo.dataset.fuera) cerrar(null); delete fondo.dataset.fuera; });
            setTimeout(() => fondo.querySelector(`[data-fmt="${previo}"]`).focus(), 30);
        });
    },

    /**
     * Logo de Río Verde, ícono del sistema y código del formato (una vez por sesión).
     * Si algo no carga, el PDF sale igual, solo con el texto.
     */
    async _cargarMarca() {
        // Solo se cachea un resultado exitoso: si falló (ej. hiccup de red), se
        // reintenta en la próxima llamada en vez de quedar sin logo toda la sesión.
        if (!this._logoRV) this._logoRV = await this._dataUrl('/public/assets/images/rio-verde-logo.png').catch(() => null);
        if (!this._iconoSistema) this._iconoSistema = await this._dataUrl('/public/assets/images/lasierra360-icono.png').catch(() => null);
        if (this._formatos === undefined) {
            this._formatos = await fetch('/api/documentos/formatos', { credentials: 'include' }).then(r => r.json()).then(j => j.data.formatos).catch(() => null);
        }
    },

    /** Descarga una imagen propia del servidor y la devuelve como data URL (para doc.addImage). */
    async _dataUrl(url) {
        const r = await fetch(url, { credentials: 'include' });
        if (!r.ok) throw new Error(url);
        const blob = await r.blob();
        return new Promise((ok, mal) => { const lector = new FileReader(); lector.onload = () => ok(lector.result); lector.onerror = mal; lector.readAsDataURL(blob); });
    },

    /** Carga una firma guardada (usuarios.firma_url) con sus proporciones reales, para no deformarla. */
    async _cargarFirma(url) {
        if (!url) return null;
        try {
            const dataUrl = await this._dataUrl(url);
            const dims = await new Promise((ok, mal) => {
                const img = new Image();
                img.onload = () => ok({ w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
                img.onerror = mal;
                img.src = dataUrl;
            });
            return { dataUrl, ...dims };
        } catch (_) { return null; }
    },

    /** Recuadro de control (estilo ISO): logo de Río Verde | título y N° | código, revisión y vigencia */
    _cabecera(doc, data, titulo) {
        const pageWidth = doc.internal.pageSize.width;
        const x = 15, y = 9, ancho = pageWidth - 30, alto = 27;
        const anchoLogo = 46, anchoControl = 44, anchoMedio = ancho - anchoLogo - anchoControl;
        const f = (this._formatos && this._formatos.DA) || {};
        doc.setDrawColor(156, 163, 175);
        doc.setLineWidth(0.25);
        doc.rect(x, y, ancho, alto);
        doc.line(x + anchoLogo, y, x + anchoLogo, y + alto);
        doc.line(x + anchoLogo + anchoMedio, y, x + anchoLogo + anchoMedio, y + alto);
        // Logo de la empresa (proporción 701 × 175)
        if (this._logoRV) {
            const w = anchoLogo - 6, h = w * 175 / 701;
            try { doc.addImage(this._logoRV, 'PNG', x + 3, y + (alto - h) / 2, w, h); } catch (_) { /* sin logo */ }
        } else {
            doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(15, 58, 18);
            doc.text('Río Verde', x + anchoLogo / 2, y + alto / 2 + 2, { align: 'center' });
        }
        // Título y número
        doc.setTextColor(15, 58, 18);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12.5);
        doc.text(titulo, x + anchoLogo + anchoMedio / 2, y + 12, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.setTextColor(31, 41, 55);
        doc.text(`N° ${data.numero_da || 'S/N'}`, x + anchoLogo + anchoMedio / 2, y + 19, { align: 'center' });
        // Control del formato
        const cx = x + anchoLogo + anchoMedio;
        const filas = [['Código', f.codigo || 'en trámite'], ['Revisión', String(f.revision != null ? f.revision : 0)],
            ['Vigente desde', f.fecha ? String(f.fecha).split('-').reverse().join('/') : '—']];
        filas.forEach(([etq, val], i) => {
            const fy = y + i * (alto / 3);
            if (i) doc.line(cx, fy, x + ancho, fy);
            doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(107, 114, 128);
            doc.text(etq + ':', cx + 2, fy + 5.6);
            doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
            if (!f.codigo && i === 0) doc.setTextColor(180, 83, 9); else doc.setTextColor(17, 24, 39);
            doc.text(val, cx + 20, fy + 5.6);
        });
        doc.setTextColor(0, 0, 0);
    },

    /** Recetas, áreas y máquinas a partir de mapa_aplicacion (null si no hay mapa nuevo) */
    async _informeDelMapa(data) {
        const mapa = data.mapa_aplicacion;
        if (!mapa || !Array.isArray(mapa.formas) || !mapa.formas.length) return null;
        if (typeof window.turf === 'undefined' || typeof window.MapaAplicacion === 'undefined') return null;
        let lotes = [];
        try {
            const res = await fetch('/api/mapas/lotes/todos');
            if (res.ok) {
                const { data: filas } = await res.json();
                lotes = (filas || []).map(l => {
                    const meta = typeof l.metadatos === 'string' ? JSON.parse(l.metadatos || '{}') : (l.metadatos || {});
                    return { id: l.id, nombre: l.nombre, ha: parseFloat(meta.area_ha) || 0, coords: (l.coordenadas || []).map(p => [p[1], p[0]]) };
                });
            }
        } catch (_) { /* sin lotes: se dibujan solo las áreas */ }
        const inf = window.MapaAplicacion.informeMapa(window.turf, mapa, lotes);
        // Nombres de producto para las recetas
        const nombres = new Map((data.productos_aplicados || []).map(p => [String(p.producto_id || p.producto_nombre), p.producto_nombre || p.nombre]));
        (data.productos_aplicados || []).forEach(p => nombres.set(String(p.producto_nombre), p.producto_nombre));
        inf.nombreProducto = (id) => nombres.get(String(id)) || String(id);
        inf.unidadProducto = (id) => ((data.productos_aplicados || []).find(p => String(p.producto_id || p.producto_nombre) === String(id)) || {}).unidad || '';
        return inf;
    },

    // ─── ANEXO ────────────────────────────────────────────────────────────────

    _anexo(doc, data, inf) {
        const pageWidth = doc.internal.pageSize.width;
        const pageHeight = doc.internal.pageSize.height;
        const verde = [26, 71, 42];
        doc.addPage();
        this._cabecera(doc, data, 'ANEXO · MAPA DE APLICACIÓN');

        doc.setFontSize(8.5);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(80, 80, 80);
        doc.text(`OA ${data.numero_oa || '-'}  ·  NS ${data.numero_ns || '-'}  ·  Ejecutó: ${data.ejecutado_por || '-'}  ·  Área aplicada: ${_pdfNum(inf.descargo.totalHa)} ha`, 15, 40);

        // --- Mapa --- (alto proporcional a la hoja: más grande en oficio, más chico en carta)
        const caja = { x: 15, y: 44, w: pageWidth - 30, h: Math.round(pageHeight * 0.4) };
        this._dibujarMapa(doc, inf, caja);
        let y = caja.y + caja.h + 5;

        // Recetas con algo realmente aplicado: una receta creada pero nunca
        // pintada (0 ha) es basura y no debe aparecer en el anexo.
        const recetasConArea = inf.recetas.filter(r => (inf.descargo.haReceta[r.id] || 0) > 0.0001);

        // Leyenda de recetas
        doc.setFontSize(8);
        let x = 15;
        recetasConArea.forEach(r => {
            const ha = inf.descargo.haReceta[r.id] || 0;
            const texto = `${r.nombre} · ${_pdfNum(ha)} ha`;
            const ancho = doc.getTextWidth(texto) + 10;
            if (x + ancho > pageWidth - 15) { x = 15; y += 5; }
            doc.setFillColor(..._hexARgb(r.color));
            doc.rect(x, y - 3, 5, 3.5, 'F');
            doc.setTextColor(0, 0, 0);
            doc.setFont('helvetica', 'bold');
            doc.text(texto, x + 7, y);
            x += ancho + 4;
        });
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(110, 110, 110);
        doc.text('Los números del mapa son las áreas de la tabla A3.', pageWidth - 15, y, { align: 'right' });
        y += 7;

        const estiloTabla = (startY, extra = {}) => ({
            startY,
            theme: 'grid',
            headStyles: { fillColor: [236, 243, 238], textColor: verde, fontStyle: 'bold', lineColor: [200, 210, 200], lineWidth: 0.1 },
            styles: { fontSize: 7.5, cellPadding: 1.8, valign: 'middle', lineColor: [220, 220, 220], lineWidth: 0.1 },
            // bottom reserva el espacio del pie de página en cualquier formato de hoja
            margin: { left: 15, right: 15, top: 20, bottom: 18 },
            rowPageBreak: 'avoid',
            ...extra
        });
        // Umbral justo (título + encabezado de tabla), no uno exagerado: así se
        // aprovecha la hoja hasta el final en vez de saltar de página dejando
        // la siguiente sección casi en blanco.
        const titulo = (texto) => {
            if (y > pageHeight - 26) { doc.addPage(); y = 20; }
            doc.setFontSize(10);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(...verde);
            doc.text(texto, 15, y);
            y += 2;
        };
        const recetaDe = (id) => inf.recetas.find(r => String(r.id) === String(id)) || { nombre: '?', color: '#64748b' };
        const muestraColor = (colIdx, colorDeFila) => ({
            didDrawCell: (h) => {
                if (h.section !== 'body' || h.column.index !== colIdx) return;
                const color = colorDeFila(h.row.index);
                if (!color) return;
                doc.setFillColor(..._hexARgb(color));
                doc.rect(h.cell.x + 1.5, h.cell.y + h.cell.height / 2 - 1.5, 3, 3, 'F');
            }
        });

        // A1. Recetas
        titulo('A1. Recetas aplicadas (mezcla de tanque)');
        const filasRecetas = recetasConArea.map(r => [
            r.nombre,
            r.caudal ? `${_pdfNum(r.caudal, 0)} L/ha` : '-',
            (r.productos || []).map(p => `${inf.nombreProducto(p.id)}: ${p.dosis != null && p.dosis !== '' ? _pdfNum(p.dosis, 4) : '-'} ${inf.unidadProducto(p.id)}/ha`.trim()).join('\n') || '-',
            _pdfNum(inf.descargo.haReceta[r.id] || 0),
            r.caudal && inf.descargo.haReceta[r.id] ? `${_pdfNum(r.caudal * inf.descargo.haReceta[r.id], 0)} L` : '-'
        ]);
        doc.autoTable(estiloTabla(y, {
            head: [['Receta', 'Caudal (Q)', 'Productos y dosis', 'Área (ha)', 'Caldo aprox.']],
            body: filasRecetas,
            columnStyles: { 0: { fontStyle: 'bold', cellWidth: 32, cellPadding: { top: 1.8, bottom: 1.8, right: 1.8, left: 6.5 } }, 1: { cellWidth: 20 }, 3: { halign: 'right', cellWidth: 18 }, 4: { halign: 'right', cellWidth: 22 } },
            ...muestraColor(0, (i) => recetasConArea[i] && recetasConArea[i].color)
        }));
        y = doc.lastAutoTable.finalY + 7;

        // A2. Hectáreas por lote (una sola columna de hectáreas: la real que manda,
        // ya sea la dibujada o la escrita a mano — mostrar ambas era ruido)
        titulo('A2. Hectáreas por lote');
        const filasLotes = [];
        const coloresLotes = [];
        inf.descargo.porLote.forEach(l => {
            l.recetas.forEach((rid, i) => {
                const r = recetaDe(rid);
                filasLotes.push([
                    i === 0 ? l.nombre : '',
                    r.nombre,
                    _pdfNum(l.haPorRecetaEfectiva[rid]),
                    i === 0 && l.haLote ? _pdfNum(l.haLote) : ''
                ]);
                coloresLotes.push(r.color);
            });
        });
        filasLotes.push([{ content: 'Total', colSpan: 2, styles: { fontStyle: 'bold', halign: 'right' } }, { content: _pdfNum(inf.descargo.totalHa), styles: { fontStyle: 'bold' } }, '']);
        doc.autoTable(estiloTabla(y, {
            head: [['Lote', 'Receta', 'Ha Aplicada', 'Ha del lote']],
            body: filasLotes,
            columnStyles: { 0: { fontStyle: 'bold', cellWidth: 32 }, 1: { cellPadding: { top: 1.8, bottom: 1.8, right: 1.8, left: 6.5 } }, 2: { halign: 'right', fontStyle: 'bold' }, 3: { halign: 'right' } },
            ...muestraColor(1, (i) => coloresLotes[i])
        }));
        y = doc.lastAutoTable.finalY + 8;

        // A3. Áreas aplicadas
        titulo('A3. Áreas aplicadas: fecha, máquina y chofer');
        const tipos = { poligono: 'Polígono', rectangulo: 'Rectángulo', franja: 'Franja', lote: 'Lote completo' };
        doc.autoTable(estiloTabla(y, {
            head: [['N°', 'Receta', 'Lotes (ha dibujadas)', 'Ha', 'Fecha', 'Máquina', 'Chofer']],
            body: inf.areas.map(a => [
                String(a.n),
                recetaDe(a.receta).nombre,
                a.lotes.map(l => `${l.nombre} ${_pdfNum(l.ha)}`).join(', ') + (tipos[a.tipo] ? `\n${tipos[a.tipo]}` : ''),
                _pdfNum(a.ha),
                _pdfFecha(a.trabajo.fecha),
                (a.trabajo.maquina || '-') + (a.trabajo.propiedad === 'ALQUILADO' ? '\n(alquilada)' : ''),
                a.trabajo.chofer || '-'
            ]),
            columnStyles: { 0: { halign: 'center', fontStyle: 'bold', cellWidth: 9 }, 1: { cellWidth: 28, cellPadding: { top: 1.8, bottom: 1.8, right: 1.8, left: 6.5 } }, 3: { halign: 'right', cellWidth: 13 }, 4: { cellWidth: 19 } },
            ...muestraColor(1, (i) => inf.areas[i] && (inf.areas[i].color || recetaDe(inf.areas[i].receta).color))
        }));
        y = doc.lastAutoTable.finalY + 7;

        // A4. Resumen por máquina
        titulo('A4. Resumen por máquina (ha reales repartidas según lo dibujado en cada lote)');
        doc.autoTable(estiloTabla(y, {
            head: [['Máquina', 'Propiedad', 'Choferes', 'Fechas', 'Áreas', 'Ha']],
            body: inf.maquinas.map(m => [
                m.maquina,
                m.clave ? (m.propiedad === 'ALQUILADO' ? `Alquilada${m.proveedor ? '\n' + m.proveedor : ''}` : 'Propia') : '-',
                m.choferes.join(', ') || '-',
                m.fechas.map(_pdfFecha).join(', ') || '-',
                m.areas.join(', '),
                _pdfNum(m.ha)
            ]),
            columnStyles: { 0: { fontStyle: 'bold' }, 5: { halign: 'right', fontStyle: 'bold', cellWidth: 16 } }
        }));
    },

    /** Mapa vectorial: lotes de fondo, áreas con el color de su receta y su número */
    _dibujarMapa(doc, inf, caja) {
        const turf = window.turf;
        doc.setDrawColor(200, 200, 200);
        doc.setFillColor(248, 250, 248);
        doc.setLineWidth(0.2);
        doc.roundedRect(caja.x, caja.y, caja.w, caja.h, 2, 2, 'FD');

        const formas = inf.formas;
        const b = turf.bbox(turf.featureCollection(formas.map(f => f.feature)));
        // Encuadre: lo pintado más un margen; se muestran los lotes que caen en ese marco
        const mx = (b[2] - b[0]) * 0.12 || 0.002, my = (b[3] - b[1]) * 0.12 || 0.002;
        let [minX, minY, maxX, maxY] = [b[0] - mx, b[1] - my, b[2] + mx, b[3] + my];
        const lotes = inf.lotes.filter(l => {
            const lb = turf.bbox(l.feature);
            return !(lb[2] < minX || lb[0] > maxX || lb[3] < minY || lb[1] > maxY);
        });
        // Lotes tocados por la aplicación: el encuadre los incluye enteros
        const tocados = new Set(inf.descargo.porLote.map(l => l.id));
        lotes.filter(l => tocados.has(l.id)).forEach(l => {
            const lb = turf.bbox(l.feature);
            minX = Math.min(minX, lb[0]); minY = Math.min(minY, lb[1]); maxX = Math.max(maxX, lb[2]); maxY = Math.max(maxY, lb[3]);
        });

        const coslat = Math.cos(((minY + maxY) / 2) * Math.PI / 180);
        const margen = 6;
        const anchoUtil = caja.w - margen * 2, altoUtil = caja.h - margen * 2;
        const k = Math.min(anchoUtil / ((maxX - minX) * coslat || 1e-6), altoUtil / ((maxY - minY) || 1e-6));
        const offX = caja.x + margen + (anchoUtil - (maxX - minX) * coslat * k) / 2;
        const offY = caja.y + margen + (altoUtil - (maxY - minY) * k) / 2;
        const px = (lng) => offX + (lng - minX) * coslat * k;
        const py = (lat) => offY + (maxY - lat) * k;   // norte arriba
        const dentro = (X, Y) => X >= caja.x && X <= caja.x + caja.w && Y >= caja.y && Y <= caja.y + caja.h;

        const anillos = (geom) => (geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : []);
        const trazar = (geom, estilo) => {
            anillos(geom).forEach(poligono => {
                const ops = [];
                poligono.forEach(anillo => {
                    anillo.forEach(([lng, lat], i) => ops.push({ op: i ? 'l' : 'm', c: [px(lng), py(lat)] }));
                    ops.push({ op: 'h', c: [] });
                });
                doc.path(ops);
                if (estilo === 'F') doc.fillEvenOdd(); else if (estilo === 'S') doc.stroke(); else doc.fillStrokeEvenOdd();
            });
        };

        // Todo lo que se dibuja queda dentro del recuadro
        doc.saveGraphicsState();
        doc.rect(caja.x, caja.y, caja.w, caja.h, null);
        doc.clip();
        doc.discardPath();

        // Lotes de fondo (blanco con borde gris; los de la aplicación, borde verde)
        lotes.forEach(l => {
            const tocado = tocados.has(l.id);
            doc.setFillColor(255, 255, 255);
            doc.setDrawColor(...(tocado ? [15, 118, 110] : [170, 178, 189]));
            doc.setLineWidth(tocado ? 0.35 : 0.15);
            trazar(l.feature.geometry, 'FD');
        });

        // Áreas aplicadas, semitransparentes con el color de su receta
        const recetaColor = (f) => f.color || ((inf.recetas.find(r => String(r.id) === String(f.receta)) || {}).color) || '#16a34a';
        const transparente = doc.GState ? new doc.GState({ opacity: 0.5, 'stroke-opacity': 1 }) : null;
        const opaco = doc.GState ? new doc.GState({ opacity: 1, 'stroke-opacity': 1 }) : null;
        formas.forEach(f => {
            const rgb = _hexARgb(recetaColor(f));
            if (transparente) doc.setGState(transparente);
            doc.setFillColor(...rgb);
            trazar(f.feature.geometry, 'F');
            if (opaco) doc.setGState(opaco);
            doc.setDrawColor(...rgb);
            doc.setLineWidth(0.3);
            trazar(f.feature.geometry, 'S');
        });

        // Nombres de lotes
        doc.setFontSize(6.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(60, 70, 80);
        lotes.forEach(l => {
            const c = turf.centroid(l.feature).geometry.coordinates;
            const X = px(c[0]), Y = py(c[1]);
            if (dentro(X, Y - 3.5)) doc.text(l.nombre, X, Y - 3.5, { align: 'center', baseline: 'middle' });
        });

        // Número de cada área (enlaza con la tabla A3)
        inf.areas.forEach((a, i) => {
            const c = turf.pointOnFeature(formas[i].feature).geometry.coordinates;
            const X = px(c[0]), Y = py(c[1]) + 3;
            doc.setFillColor(255, 255, 255);
            doc.setDrawColor(..._hexARgb(recetaColor(formas[i])));
            doc.setLineWidth(0.5);
            doc.circle(X, Y, 2.4, 'FD');
            doc.setFontSize(6.5);
            doc.setTextColor(20, 20, 20);
            doc.text(String(a.n), X, Y, { align: 'center', baseline: 'middle' });
        });

        doc.restoreGraphicsState();

        // Norte
        const nx = caja.x + caja.w - 9, ny = caja.y + 8;
        doc.setFillColor(30, 41, 59);
        doc.triangle(nx, ny - 4, nx - 2.2, ny + 2, nx + 2.2, ny + 2, 'F');
        doc.setFontSize(7);
        doc.setTextColor(30, 41, 59);
        doc.text('N', nx, ny + 5.5, { align: 'center' });

        // Escala
        const mmPorMetro = k / 111320;
        const opciones = [50, 100, 200, 250, 500, 1000, 2000, 5000];
        const metros = opciones.filter(m => m * mmPorMetro <= 35).pop() || opciones[0];
        const largo = metros * mmPorMetro;
        const ex = caja.x + 6, ey = caja.y + caja.h - 6;
        doc.setDrawColor(30, 41, 59);
        doc.setLineWidth(0.4);
        doc.line(ex, ey, ex + largo, ey);
        doc.line(ex, ey - 1.2, ex, ey + 1.2);
        doc.line(ex + largo, ey - 1.2, ex + largo, ey + 1.2);
        doc.setFontSize(6.5);
        doc.setFont('helvetica', 'normal');
        doc.text(metros >= 1000 ? `${metros / 1000} km` : `${metros} m`, ex + largo / 2, ey - 2, { align: 'center' });
    },

    /** Pincel antiguo (lista de trazos por producto) para descargos viejos */
    _croquisAntiguo(doc, data, currentY) {
        const pageWidth = doc.internal.pageSize.width;
        const trazosPdf = [];
        (data.productos_aplicados || []).forEach((p) => {
            if (Array.isArray(p.pintado_geojson)) trazosPdf.push(...p.pintado_geojson);
        });
        if (!trazosPdf.length) return currentY;

        currentY += 8;
        doc.setFontSize(11);
        doc.setTextColor(26, 71, 42);
        doc.setFont('helvetica', 'bold');
        doc.text('CROQUIS DEL ÁREA PINTADA (esquemático)', 15, currentY);
        currentY += 5;

        const cajaX = 15, cajaY = currentY, cajaW = pageWidth - 30, cajaH = 55;
        doc.setDrawColor(200, 200, 200);
        doc.setFillColor(250, 250, 250);
        doc.roundedRect(cajaX, cajaY, cajaW, cajaH, 2, 2, 'FD');

        let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
        trazosPdf.forEach((t) => (t.puntos || []).forEach(([lat, lng]) => {
            if (lat < minLat) minLat = lat; if (lat > maxLat) maxLat = lat;
            if (lng < minLng) minLng = lng; if (lng > maxLng) maxLng = lng;
        }));
        const margen = 4;
        const anchoUtil = cajaW - margen * 2, altoUtil = cajaH - margen * 2;
        const rangoLat = (maxLat - minLat) || 0.0001, rangoLng = (maxLng - minLng) || 0.0001;
        const escala = Math.min(anchoUtil / rangoLng, altoUtil / rangoLat);
        const offX = cajaX + margen + (anchoUtil - rangoLng * escala) / 2;
        const offY = cajaY + margen + (altoUtil - rangoLat * escala) / 2;
        const proyX = (lng) => offX + (lng - minLng) * escala;
        const proyY = (lat) => offY + (maxLat - lat) * escala;

        trazosPdf.forEach((t) => {
            const rgb = _hexARgb(t.color || '#16a34a');
            doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
            doc.setLineWidth(1.1);
            const pts = t.puntos || [];
            for (let i = 1; i < pts.length; i++) {
                doc.line(proyX(pts[i - 1][1]), proyY(pts[i - 1][0]), proyX(pts[i][1]), proyY(pts[i][0]));
            }
        });

        const porProducto = new Map();
        trazosPdf.forEach((t) => { if (!porProducto.has(t.nombre)) porProducto.set(t.nombre, t.color); });
        let leyX = cajaX + 4, leyY = cajaY + cajaH + 6;
        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'normal');
        Array.from(porProducto.entries()).forEach(([nombre, color]) => {
            const rgb = _hexARgb(color || '#16a34a');
            doc.setFillColor(rgb[0], rgb[1], rgb[2]);
            doc.circle(leyX, leyY - 1, 1.3, 'F');
            doc.setTextColor(0, 0, 0);
            doc.text(nombre, leyX + 4, leyY);
            leyX += doc.getTextWidth(nombre) + 14;
            if (leyX > pageWidth - 40) { leyX = cajaX + 4; leyY += 6; }
        });
        return leyY + 2;
    }
};

window.ReportePDF = ReportePDF;

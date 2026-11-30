/* Boceto de siembra por campaña. Reutiliza el motor del descargo en una instancia
 * independiente: los únicos datos que guarda son los de /produccion/.../boceto. */
'use strict';

window.PlanMapa = (() => {
    // Mismo token público que usa el visor de Mapas (mapas.js) para el fondo satelital.
    const MAPBOX_TOKEN = '';
    const CULTIVOS = { Arroz: '#0284c7', Soya: '#16a34a', Sorgo: '#ea580c', Girasol: '#ca8a04' };
    const TOOLS = [
        ['navegar', 'fa-hand-paper', 'Mover', 'Arrastra para mover. Usa dos dedos para acercar o alejar.'],
        ['lote', 'fa-th-large', 'Lote completo', 'Toca el lote que quieres destinar a la opción de siembra elegida.'],
        ['poligono', 'fa-draw-polygon', 'Polígono', 'Toca cada esquina y vuelve a tocar el primer punto para cerrar.'],
        ['rectangulo', 'fa-vector-square', 'Rectángulo', 'Toca una esquina y luego la esquina opuesta.'],
        ['pincel', 'fa-paint-brush', 'Pincel', 'Arrastra el dedo para pintar una franja del ancho indicado.'],
        ['partir', 'fa-cut', 'Partir lote', 'Marca una línea que atraviese el lote; doble toque para terminar. Luego elige Pintar parte.'],
        ['dividir', 'fa-grip-lines-vertical', 'Partes iguales', 'Elige cuántas partes y toca el lote o pedazo que quieres dividir. Después elige Pintar parte.'],
        ['pedazo', 'fa-puzzle-piece', 'Pintar parte', 'Toca una de las partes libres para asignarle la opción de siembra elegida.'],
        ['editar', 'fa-bezier-curve', 'Ajustar bordes', 'Arrastra los puntos de un área pintada para ajustar sus bordes.'],
        ['recortar', 'fa-cut', 'Recortar', 'Dibuja un polígono sobre la zona que quieres quitar de lo pintado.'],
        ['borrar', 'fa-eraser', 'Borrar área', 'Toca un área pintada para quitarla del boceto. Puedes deshacer.']
    ];
    const esc = v => _pdEsc(v);
    const drafts = new Map();
    let actual = null, secuencia = 0;
    const boton = (txt, accion, icono, extra = '') => `<button type="button" class="pd-btn ${accion === 'guardar' ? 'primario' : ''}" data-accion="${accion}" ${extra}><i class="fas ${icono}"></i> ${txt}</button>`;
    const recetaInicial = (cultivo, i) => ({ id: 'siembra-' + i, cultivo, variedad: '', tipo_semilla: '', nombre: cultivo + ' · Por definir', color: CULTIVOS[cultivo], productos: [] });
    const nombre = r => [r.cultivo, r.variedad || 'Por definir', r.tipo_semilla].filter(Boolean).join(' · ');

    function datos(s) {
        const mapa = s.editor.exportar();
        // El motor exporta el formato de descargo. El adaptador agrega las fichas de siembra.
        mapa.recetas = s.editor.recetas.map(r => ({ id: r.id, cultivo: r.cultivo, variedad: r.variedad || '',
            tipo_semilla: r.tipo_semilla || '', nombre: nombre(r), color: r.color, productos: [] }));
        return { revision: s.revision, notas: s.root.querySelector('[name=notas]').value, mapa };
    }

    function conservar(s) {
        if (s && s.editor && s.sucio) drafts.set(s.campania, { ...datos(s), sucio: true });
    }

    function desmontar() {
        secuencia++;
        if (!actual) return;
        conservar(actual);
        actual.resize?.disconnect();
        if (actual.escAmpliar) document.removeEventListener('keydown', actual.escAmpliar);
        actual.editor?.destruir();
        actual.mapa?.remove();
        actual = null;
    }

    function estado(s) {
        const el = s.root.querySelector('[data-estado]');
        el.textContent = s.sucio ? 'Cambios sin guardar' : s.guardado || 'Boceto nuevo';
        s.root.querySelector('[data-accion=guardar]').disabled = !s.editar || s.guardando || !s.sucio;
    }

    function cambio(s) {
        if (s.cargando) return;
        s.sucio = true;
        conservar(s);
        resumen(s);
        fichas(s);
        estado(s);
    }

    function fichas(s) {
        const res = s.editor.resumen(true);
        s.root.querySelector('[data-fichas]').innerHTML = s.editor.recetas.map(r => `
            <button type="button" class="pm-mapa-ficha ${s.editor.recetaActiva === r.id ? 'activa' : ''}" data-ficha="${esc(r.id)}"
                aria-pressed="${s.editor.recetaActiva === r.id}" style="--cultivo:${r.color}">
                <span class="pm-mapa-color"></span><span><b>${esc(r.cultivo)}</b><small>${esc(r.variedad || 'Variedad por definir')}${r.tipo_semilla ? ' · ' + esc(r.tipo_semilla) : ''}</small></span>
                <strong>${_pdN(res.porReceta[r.id] || 0)} ha</strong>
            </button>`).join('');
        const r = s.editor.receta(s.editor.recetaActiva);
        s.root.querySelector('[data-elegida]').textContent = r ? nombre(r) : 'Elige una opción de siembra';
    }

    function resumen(s) {
        const r = s.editor.resumen(true);
        const solape = Math.max(0, Object.values(r.porReceta).reduce((a, b) => a + b, 0) - r.totalHa);
        s.root.querySelector('[data-resumen]').innerHTML = `<b>${_pdN(r.totalHa)} ha dibujadas</b> · ${r.porLote.length} lotes
            ${solape > .01 ? `<span class="pm-mapa-aviso">Hay ${_pdN(solape)} ha con opciones superpuestas. Puedes borrarlas o recortarlas.</span>` : ''}`;
        s.root.querySelector('[data-lotes]').innerHTML = r.porLote.length ? `<div class="pd-tabla-envuelta"><table class="pd-tabla">
            <thead><tr><th>Lote</th><th>Siembra prevista</th><th class="num">Ha aprox.</th></tr></thead><tbody>
            ${r.porLote.flatMap(l => Object.entries(l.haPorReceta).map(([id, ha]) => `<tr><td>${esc(l.nombre)}</td><td>${esc(nombre(s.editor.receta(id)))}</td><td class="num">${_pdN(ha)}</td></tr>`)).join('')}
            </tbody></table></div>` : '<p class="pm-mapa-muted">Todavía no hay áreas pintadas. Elige una opción y toca «Lote completo» para empezar.</p>';
        s.root.querySelector('[data-accion=deshacer]').disabled = !s.editar || !s.editor.puedeDeshacer();
        s.root.querySelector('[data-accion=rehacer]').disabled = !s.editar || !s.editor.puedeRehacer();
    }

    function herramienta(s, id) {
        if (!s.editar && id !== 'navegar') return;
        s.editor.setHerramienta(id);
        s.root.querySelectorAll('[data-tool]').forEach(b => {
            b.classList.toggle('activa', b.dataset.tool === id);
            b.setAttribute('aria-pressed', String(b.dataset.tool === id));
        });
        s.root.querySelector('[data-ayuda]').textContent = TOOLS.find(t => t[0] === id)?.[3] || '';
        s.root.querySelector('.pm-mapa-lienzo').style.touchAction = id === 'pincel' ? 'none' : '';
    }

    function editarFicha(s, nueva = false) {
        if (!s.editar) return;
        const r = nueva ? recetaInicial('Arroz', Date.now().toString(36)) : s.editor.receta(s.editor.recetaActiva);
        const variedades = _pd.ctx.variedades || [];
        const v = _pdVentana(nueva ? 'Otra opción de siembra' : 'Cultivo, variedad y semilla', `
            <p>Una opción puede ocupar un lote entero o solo una parte. Puedes dejar la variedad por definir.</p>
            <div class="pd-form"><label>Cultivo<select name="cultivo">${Object.keys(CULTIVOS).map(c => `<option ${c === r.cultivo ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
            <label>Variedad<input name="variedad" maxlength="100" list="pm-mapa-variedades" value="${esc(r.variedad)}" placeholder="Por definir"><datalist id="pm-mapa-variedades"></datalist><small>Elige del catálogo o escribe una variedad para este boceto.</small></label>
            <label>Tipo de semilla<input name="tipo_semilla" maxlength="100" value="${esc(r.tipo_semilla)}" list="pm-mapa-semillas" placeholder="Por definir"><datalist id="pm-mapa-semillas"><option value="Variedad convencional"><option value="Híbrida"><option value="Certificada"><option value="Semilla propia"></datalist></label>
            <label>Color<input name="color" type="color" value="${r.color}"></label></div>`, [{ texto: 'Cancelar' }, { texto: 'Usar esta opción', clase: 'primario', accion: el => {
                const x = _pdLeer(el);
                s.editor._guardarHistorial();
                const ficha = nueva ? { id: r.id, productos: [] } : r;
                Object.assign(ficha, { cultivo: x.cultivo, variedad: x.variedad.trim(), tipo_semilla: x.tipo_semilla.trim(), color: x.color });
                ficha.nombre = nombre(ficha);
                if (nueva) s.editor.recetas.push(ficha);
                s.editor.recetaActiva = ficha.id;
                s.editor._redibujar();
                s.editor._emitir();
                herramienta(s, s.editor.herramienta);
            } }]);
        const cultivo = v.el.querySelector('[name=cultivo]');
        const actualizar = () => {
            v.el.querySelector('#pm-mapa-variedades').innerHTML = variedades.filter(x => x.cultivo.toLowerCase() === cultivo.value.toLowerCase()).map(x => `<option value="${esc(x.nombre)}"></option>`).join('');
        };
        cultivo.onchange = () => { v.el.querySelector('[name=color]').value = CULTIVOS[cultivo.value]; v.el.querySelector('[name=variedad]').value = ''; actualizar(); };
        actualizar();
    }

    async function guardar(s) {
        if (!s.editar || s.guardando) return;
        // Termina la edición de vértices y evita que el contenido cambie durante la petición.
        herramienta(s, 'navegar');
        const d = datos(s), snapshot = JSON.stringify(d);
        s.guardando = true;
        estado(s);
        try {
            const r = await _pdApi('PUT', `/planes/${s.campania}/boceto`, d);
            const pendiente = actual === s ? datos(s) : drafts.get(s.campania);
            const igual = pendiente && JSON.stringify({ revision: pendiente.revision, notas: pendiente.notas, mapa: pendiente.mapa }) === snapshot;
            s.revision = r.revision;
            s.sucio = !igual;
            s.guardado = `Guardado por ${r.actualizado_por} · ${new Date(r.updated_at).toLocaleString('es-BO', { timeZone: 'America/La_Paz' })}`;
            if (igual) drafts.delete(s.campania);
            else if (actual === s) conservar(s);
            else if (pendiente) drafts.set(s.campania, { ...pendiente, revision: r.revision });
            _pdAviso('Boceto guardado. El plan formal y la siembra real siguen independientes.', 'success');
        } catch (e) { _pdAviso(e.message, 'error'); }
        finally { s.guardando = false; if (actual === s) estado(s); }
    }

    function descargar(s) {
        const url = URL.createObjectURL(new Blob([JSON.stringify({ campania_id: s.campania, ...datos(s) }, null, 2)], { type: 'application/json' }));
        const a = document.createElement('a'); a.href = url; a.download = `boceto-campania-${s.campania}.json`; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    /** Elige qué incluir en el reporte impreso: una opción de siembra sola o varias, y qué tablas mostrar. */
    function abrirOpcionesReporte(s) {
        const r = s.editor.resumen(true);
        const recetasConArea = s.editor.recetas.filter(x => (r.porReceta[x.id] || 0) > 0.001);
        if (!recetasConArea.length) return _pdAviso('Todavía no hay nada pintado para incluir en el reporte.', 'warning');
        const html = `<p style="margin-top:0;color:#475569;font-size:.88rem">Elige qué opciones de siembra incluir (puedes dejar solo un cultivo · variedad) y qué tablas imprimir.</p>
            <div class="pd-form">
            <label class="ancho">Opciones de siembra a incluir
                <div style="display:flex;flex-direction:column;gap:7px;margin-top:6px">
                <label style="display:flex;flex-direction:row;align-items:center;gap:8px;font-weight:700"><input type="checkbox" name="_todas" checked> Todas las opciones</label>
                ${recetasConArea.map(x => `<label style="display:flex;flex-direction:row;align-items:center;gap:8px;padding-left:20px">
                    <input type="checkbox" name="receta-${esc(x.id)}" checked data-receta>
                    <span style="width:12px;height:12px;border-radius:3px;background:${x.color};display:inline-block;flex:none"></span>
                    <span>${esc(nombre(x))}</span><span style="margin-left:auto;color:#64748b">${_pdN(r.porReceta[x.id])} ha</span></label>`).join('')}
                </div></label>
            <label class="ancho" style="display:flex;flex-direction:row;align-items:center;gap:8px;margin-top:12px;font-weight:600"><input type="checkbox" name="resumen_total" checked> Resumen de área total de los lotes incluidos</label>
            <label class="ancho" style="display:flex;flex-direction:row;align-items:center;gap:8px;font-weight:600"><input type="checkbox" name="detalle_lotes" checked> Detalle de hectáreas por lote</label>
            <label class="ancho" style="display:flex;flex-direction:row;align-items:center;gap:8px;font-weight:600"><input type="checkbox" name="incluir_mapa" checked> Mapa con los polígonos dibujados</label>
            <div class="ancho" style="padding-left:20px;display:flex;flex-direction:column;gap:5px">
                <span style="font-size:.76rem;color:#64748b;font-weight:700;text-transform:uppercase;letter-spacing:.02em">Nombres de lote en el mapa</span>
                <label style="display:flex;flex-direction:row;align-items:center;gap:8px"><input type="radio" name="nombres_modo" value="ninguno" data-nombres-modo> No mostrar</label>
                <label style="display:flex;flex-direction:row;align-items:center;gap:8px"><input type="radio" name="nombres_modo" value="todos" checked data-nombres-modo> Todos los lotes visibles</label>
                <label style="display:flex;flex-direction:row;align-items:center;gap:8px"><input type="radio" name="nombres_modo" value="seleccionados" data-nombres-modo> Solo los lotes seleccionados para cultivar</label>
            </div>
            <label class="ancho" style="display:flex;flex-direction:row;align-items:center;gap:8px;font-weight:600"><input type="checkbox" name="mapa_hoja"> Mapa a toda la hoja</label>
            <div class="ancho" style="padding-left:20px;display:flex;flex-direction:column;gap:5px">
                <span style="font-size:.76rem;color:#64748b;font-weight:700;text-transform:uppercase;letter-spacing:.02em">Orientación de la hoja</span>
                <label style="display:flex;flex-direction:row;align-items:center;gap:8px"><input type="radio" name="orientacion_hoja" value="auto" checked data-orientacion> Automática (según la forma del lote)</label>
                <label style="display:flex;flex-direction:row;align-items:center;gap:8px"><input type="radio" name="orientacion_hoja" value="vertical" data-orientacion> Vertical</label>
                <label style="display:flex;flex-direction:row;align-items:center;gap:8px"><input type="radio" name="orientacion_hoja" value="horizontal" data-orientacion> Horizontal</label>
            </div>
            </div>`;
        const v = _pdVentana('Reporte del boceto de siembra', html, [
            { texto: 'Cancelar' },
            { texto: '<i class="fas fa-file-pdf"></i> Generar PDF', clase: 'primario', accion: (el) => {
                const ids = [...el.querySelectorAll('[data-receta]')].filter(i => i.checked).map(i => i.name.slice('receta-'.length));
                if (!ids.length) { _pdAviso('Elige al menos una opción de siembra.', 'warning'); return false; }
                const d = _pdLeer(el);
                return generarReporteBoceto(s, r, ids, { resumenTotal: d.resumen_total, detalleLotes: d.detalle_lotes, incluirMapa: d.incluir_mapa, nombresModo: d.nombres_modo, mapaHoja: d.mapa_hoja, orientacionHoja: d.orientacion_hoja });
            } }
        ], 460);
        const todas = v.el.querySelector('[name=_todas]');
        const individuales = () => [...v.el.querySelectorAll('[data-receta]')];
        todas.onchange = () => individuales().forEach(i => { i.checked = todas.checked; });
        individuales().forEach(i => { i.onchange = () => { todas.checked = individuales().every(x => x.checked); }; });
        const incluirMapa = v.el.querySelector('[name=incluir_mapa]'), mapaHoja = v.el.querySelector('[name=mapa_hoja]');
        const nombresModoInputs = [...v.el.querySelectorAll('[data-nombres-modo]')], orientacionInputs = [...v.el.querySelectorAll('[data-orientacion]')];
        const sincronizarMapa = () => {
            nombresModoInputs.forEach(i => { i.disabled = !incluirMapa.checked; });
            mapaHoja.disabled = !incluirMapa.checked;
            orientacionInputs.forEach(i => { i.disabled = !incluirMapa.checked || !mapaHoja.checked; });
        };
        incluirMapa.onchange = sincronizarMapa;
        mapaHoja.onchange = sincronizarMapa;
        sincronizarMapa();
    }

    // ── Marca del PDF (logo + catálogo de formatos), una sola vez por sesión ──
    let _bocetoMarca = null;
    async function cargarMarcaBoceto() {
        if (_bocetoMarca) return _bocetoMarca;
        const dataUrl = async (url) => {
            try {
                const resp = await fetch(url, { credentials: 'include' });
                if (!resp.ok) return null;
                const blob = await resp.blob();
                return await new Promise((ok, mal) => { const lector = new FileReader(); lector.onload = () => ok(lector.result); lector.onerror = mal; lector.readAsDataURL(blob); });
            } catch (_) { return null; }
        };
        const [logo, formatos] = await Promise.all([
            dataUrl('/public/assets/images/rio-verde-logo.png'),
            fetch('/api/documentos/formatos', { credentials: 'include' }).then(resp => resp.ok ? resp.json() : null).then(j => (j && j.data && j.data.formatos) || {}).catch(() => ({}))
        ]);
        return (_bocetoMarca = { logo, formatos });
    }

    /** Recuadro de control (mismo patrón que el resto de los PDF del sistema): logo | título | código/revisión/vigencia */
    function dibujarCabeceraBocetoPdf(doc, marca, campania, soloUna) {
        const pageWidth = doc.internal.pageSize.getWidth();
        const x = 15, y = 9, ancho = pageWidth - 30, alto = 24;
        const anchoLogo = 44, anchoControl = 42, anchoMedio = ancho - anchoLogo - anchoControl;
        const f = (marca.formatos && marca.formatos.BOCETO_SIEMBRA) || {};
        doc.setDrawColor(156, 163, 175); doc.setLineWidth(0.25);
        doc.rect(x, y, ancho, alto);
        doc.line(x + anchoLogo, y, x + anchoLogo, y + alto);
        doc.line(x + anchoLogo + anchoMedio, y, x + anchoLogo + anchoMedio, y + alto);
        if (marca.logo) {
            const w = anchoLogo - 6, h = w * 175 / 701;
            try { doc.addImage(marca.logo, 'PNG', x + 3, y + (alto - h) / 2, w, h); } catch (_) { /* sin logo */ }
        } else {
            doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(15, 58, 18);
            doc.text('Río Verde', x + anchoLogo / 2, y + alto / 2 + 2, { align: 'center' });
        }
        doc.setTextColor(15, 58, 18); doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
        doc.text('BOCETO DE SIEMBRA', x + anchoLogo + anchoMedio / 2, y + 11, { align: 'center' });
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(31, 41, 55);
        const sub = [campania ? `${campania.codigo} · ${campania.nombre}` : '', soloUna || ''].filter(Boolean).join(' · ');
        doc.text(sub || '—', x + anchoLogo + anchoMedio / 2, y + 18, { align: 'center' });
        const cx = x + anchoLogo + anchoMedio;
        const filas = [['Código', f.codigo || 'en trámite'], ['Revisión', String(f.revision != null ? f.revision : 0)], ['Vigente desde', f.fecha ? String(f.fecha).split('-').reverse().join('/') : '—']];
        filas.forEach(([etq, val], i) => {
            const fy = y + i * (alto / 3);
            if (i) doc.line(cx, fy, x + ancho, fy);
            doc.setFont('helvetica', 'normal'); doc.setFontSize(6); doc.setTextColor(107, 114, 128);
            doc.text(etq + ':', cx + 2, fy + 4.8);
            doc.setFont('helvetica', 'bold'); doc.setFontSize(6.8);
            if (!f.codigo && i === 0) doc.setTextColor(180, 83, 9); else doc.setTextColor(17, 24, 39);
            doc.text(val, cx + 18, fy + 4.8);
        });
        doc.setTextColor(0, 0, 0);
        return y + alto + 8;
    }

    /** Tres cajas con el área total, cantidad de lotes y cantidad de opciones de siembra incluidas */
    function dibujarResumenBocetoPdf(doc, y, totalHa, nLotes, nOpciones) {
        const pageWidth = doc.internal.pageSize.getWidth();
        const x = 15, w = pageWidth - 30, alto = 16, gap = 4;
        const colW = (w - gap * 2) / 3;
        [[`${_pdN(totalHa)} ha`, 'Área total incluida'], [String(nLotes), 'Lotes incluidos'], [String(nOpciones), 'Opciones de siembra']].forEach((it, i) => {
            const bx = x + i * (colW + gap);
            doc.setDrawColor(156, 163, 175); doc.setLineWidth(.2); doc.setFillColor(255, 255, 255);
            doc.roundedRect(bx, y, colW, alto, 1.5, 1.5, 'FD');
            doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(15, 58, 18);
            doc.text(it[0], bx + 4, y + 8);
            doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(107, 114, 128);
            doc.text(it[1].toUpperCase(), bx + 4, y + 13);
        });
        return y + alto + 8;
    }

    /** Encuadre del mapa: el bbox de lo pintado (con margen) ampliado a los lotes tocados enteros,
     * más los lotes que caen dentro de ese marco. Un solo cálculo, reutilizado para decidir la
     * orientación de la hoja, dibujar el mapa y ubicar la leyenda flotante en el mismo sistema. */
    function calcularEncuadreMapa(s, formasIncluidas, filas) {
        const turf = window.turf;
        const b = turf.bbox(turf.featureCollection(formasIncluidas.map(f => f.feature)));
        const mx = (b[2] - b[0]) * 0.12 || 0.002, my = (b[3] - b[1]) * 0.12 || 0.002;
        let [minX, minY, maxX, maxY] = [b[0] - mx, b[1] - my, b[2] + mx, b[3] + my];
        const lotesVisibles = s.editor.lotes.filter(l => {
            if (!l.feature) return false;
            const lb = turf.bbox(l.feature);
            return !(lb[2] < minX || lb[0] > maxX || lb[3] < minY || lb[1] > maxY);
        });
        const tocados = new Set(filas.map(l => l.id));
        lotesVisibles.filter(l => tocados.has(l.id)).forEach(l => {
            const lb = turf.bbox(l.feature);
            minX = Math.min(minX, lb[0]); minY = Math.min(minY, lb[1]); maxX = Math.max(maxX, lb[2]); maxY = Math.max(maxY, lb[3]);
        });
        return { minX, minY, maxX, maxY, coslat: Math.cos(((minY + maxY) / 2) * Math.PI / 180), lotesVisibles, tocados };
    }

    /** Proyección equirectangular (con corrección de latitud) de un encuadre dentro de una caja en mm */
    function proyectorDe(encuadre, caja, margen = 5) {
        const { minX, minY, maxX, maxY, coslat } = encuadre;
        const anchoUtil = caja.w - margen * 2, altoUtil = caja.h - margen * 2;
        const k = Math.min(anchoUtil / ((maxX - minX) * coslat || 1e-6), altoUtil / ((maxY - minY) || 1e-6));
        const offX = caja.x + margen + (anchoUtil - (maxX - minX) * coslat * k) / 2;
        const offY = caja.y + margen + (altoUtil - (maxY - minY) * k) / 2;
        return { px: (lng) => offX + (lng - minX) * coslat * k, py: (lat) => offY + (maxY - lat) * k };
    }

    /** Mapa vectorial dentro del PDF: lotes de fondo y lo pintado, con la misma proyección que ya usa
     * el mapa del descargo (reporte-pdf.js _dibujarMapa), adaptada a las formas y lotes del boceto. */
    function dibujarMapaBocetoPdf(doc, caja, s, formasIncluidas, encuadre, modoNombres) {
        const turf = window.turf;
        doc.setDrawColor(200, 200, 200); doc.setFillColor(238, 243, 238); doc.setLineWidth(0.2);
        doc.roundedRect(caja.x, caja.y, caja.w, caja.h, 2, 2, 'FD');

        const { lotesVisibles, tocados } = encuadre;
        const { px, py } = proyectorDe(encuadre, caja);
        const dentro = (X, Y) => X >= caja.x && X <= caja.x + caja.w && Y >= caja.y && Y <= caja.y + caja.h;

        const anillos = (geom) => (geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : []);
        const trazar = (geom, estilo) => {
            anillos(geom).forEach(poligono => {
                const ops = [];
                poligono.forEach(anillo => { anillo.forEach(([lng, lat], i) => ops.push({ op: i ? 'l' : 'm', c: [px(lng), py(lat)] })); ops.push({ op: 'h', c: [] }); });
                doc.path(ops);
                if (estilo === 'F') doc.fillEvenOdd(); else if (estilo === 'S') doc.stroke(); else doc.fillStrokeEvenOdd();
            });
        };

        doc.saveGraphicsState();
        doc.rect(caja.x, caja.y, caja.w, caja.h, null);
        doc.clip();
        doc.discardPath();

        lotesVisibles.forEach(l => {
            const tocado = tocados.has(l.id);
            doc.setFillColor(255, 255, 255);
            doc.setDrawColor(...(tocado ? [15, 118, 110] : [170, 178, 189]));
            doc.setLineWidth(tocado ? 0.35 : 0.15);
            trazar(l.feature.geometry, 'FD');
        });

        const colorDe = (f) => f.color || (s.editor.receta(f.receta) || {}).color || '#16a34a';
        const transparente = doc.GState ? new doc.GState({ opacity: .55, 'stroke-opacity': 1 }) : null;
        const opaco = doc.GState ? new doc.GState({ opacity: 1, 'stroke-opacity': 1 }) : null;
        formasIncluidas.forEach(f => {
            const rgb = _hexARgb(colorDe(f));
            if (transparente) doc.setGState(transparente);
            doc.setFillColor(...rgb);
            trazar(f.feature.geometry, 'F');
            if (opaco) doc.setGState(opaco);
            doc.setDrawColor(...rgb);
            doc.setLineWidth(.3);
            trazar(f.feature.geometry, 'S');
        });

        if (modoNombres && modoNombres !== 'ninguno') {
            doc.setFontSize(6.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(60, 70, 80);
            lotesVisibles.filter(l => modoNombres === 'todos' || tocados.has(l.id)).forEach(l => {
                const c = turf.centroid(l.feature).geometry.coordinates;
                const X = px(c[0]), Y = py(c[1]);
                if (dentro(X, Y - 3.5)) doc.text(l.nombre, X, Y - 3.5, { align: 'center', baseline: 'middle' });
            });
        }
        doc.restoreGraphicsState();

        // Norte: arriba a la derecha, como en el resto de los mapas impresos del sistema.
        const nx = caja.x + caja.w - 9, ny = caja.y + 8;
        doc.setFillColor(30, 41, 59);
        doc.triangle(nx, ny - 4, nx - 2.2, ny + 2, nx + 2.2, ny + 2, 'F');
        doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(30, 41, 59);
        doc.text('N', nx, ny + 5.5, { align: 'center' });
    }

    /** Busca, entre las 4 esquinas de la caja del mapa, la primera que no se superponga con ningún
     * polígono pintado (arriba-izquierda primero, dejando la derecha libre para la flecha de norte).
     * Si las 4 están ocupadas, devuelve arriba-izquierda igual (la leyenda sale con fondo opaco,
     * sigue siendo legible). La esquina superior derecha arranca más abajo para no tapar el norte. */
    function elegirEsquinaLibre(caja, formasIncluidas, px, py, anchoCaja, altoCaja) {
        const turf = window.turf;
        const margen = 4, reservaNorte = 14;
        const candidatos = [
            { x: caja.x + margen, y: caja.y + margen },
            { x: caja.x + caja.w - margen - anchoCaja, y: caja.y + margen + reservaNorte },
            { x: caja.x + caja.w - margen - anchoCaja, y: caja.y + caja.h - margen - altoCaja },
            { x: caja.x + margen, y: caja.y + caja.h - margen - altoCaja }
        ];
        const anillos = (geom) => (geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : []);
        const poligonosPapel = formasIncluidas.flatMap(f => anillos(f.feature.geometry).map(poligono =>
            poligono[0].map(([lng, lat]) => [px(lng), py(lat)]))).filter(anillo => anillo.length >= 4);
        for (const c of candidatos) {
            const rect = turf.polygon([[[c.x, c.y], [c.x + anchoCaja, c.y], [c.x + anchoCaja, c.y + altoCaja], [c.x, c.y + altoCaja], [c.x, c.y]]]);
            const ocupado = poligonosPapel.some(anillo => { try { return turf.booleanIntersects(rect, turf.polygon([anillo])); } catch (_) { return false; } });
            if (!ocupado) return c;
        }
        return candidatos[0];
    }

    /** Cuadro con el resumen y la leyenda de cultivos, flotando sobre el mapa en una esquina libre
     * (no tapa los polígonos dibujados, salvo que el boceto ocupe las 4 esquinas de su propio encuadre). */
    function dibujarLeyendaSobreMapa(doc, caja, encuadre, formasIncluidas, recetasIncluidas, totalHa, nLotes) {
        const { px, py } = proyectorDe(encuadre, caja);
        const filasLeyenda = recetasIncluidas.slice(0, 6);
        const extra = recetasIncluidas.length - filasLeyenda.length;
        const anchoCaja = 62, altoCaja = 13 + filasLeyenda.length * 4.6 + (extra > 0 ? 4.2 : 0);
        const esquina = elegirEsquinaLibre(caja, formasIncluidas, px, py, anchoCaja, altoCaja);

        doc.setFillColor(255, 255, 255); doc.setDrawColor(100, 116, 139); doc.setLineWidth(.3);
        doc.roundedRect(esquina.x, esquina.y, anchoCaja, altoCaja, 1.5, 1.5, 'FD');

        let ly = esquina.y + 5.5;
        doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(15, 58, 18);
        doc.text(`${_pdN(totalHa)} ha · ${nLotes} lote${nLotes === 1 ? '' : 's'}`, esquina.x + 3, ly);
        ly += 3.2;
        doc.setDrawColor(226, 232, 240); doc.setLineWidth(.2);
        doc.line(esquina.x + 3, ly, esquina.x + anchoCaja - 3, ly);
        ly += 4;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8); doc.setTextColor(30, 41, 59);
        filasLeyenda.forEach(x => {
            doc.setFillColor(..._hexARgb(x.color));
            doc.rect(esquina.x + 3, ly - 2.4, 2.6, 2.6, 'F');
            doc.text(`${x.cultivo} · ${x.variedad || 'Por definir'}`, esquina.x + 7, ly);
            ly += 4.6;
        });
        if (extra > 0) { doc.setFont('helvetica', 'italic'); doc.setFontSize(6.5); doc.setTextColor(107, 114, 128); doc.text(`+${extra} más`, esquina.x + 7, ly); }
    }

    /** Tablas "Opciones de siembra" y, si se pide, "Hectáreas por lote". Devuelve nada: son lo último del PDF. */
    function dibujarTablasBoceto(doc, y, { recetasIncluidas, filas, totalHa, r, s, opciones, verde }) {
        const pageHeight = doc.internal.pageSize.getHeight();
        doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...verde);
        doc.text('OPCIONES DE SIEMBRA INCLUIDAS', 15, y);
        doc.autoTable({
            startY: y + 3,
            head: [['', 'Cultivo', 'Variedad', 'Tipo de semilla', 'Ha']],
            body: recetasIncluidas.map(x => ['', x.cultivo, x.variedad || 'Por definir', x.tipo_semilla || '—', _pdN(r.porReceta[x.id] || 0)]),
            theme: 'plain',
            headStyles: { fillColor: [255, 255, 255], textColor: verde, fontStyle: 'bold', fontSize: 7.5, lineWidth: { bottom: .5 }, lineColor: verde },
            styles: { fontSize: 8, cellPadding: { top: 1.3, right: 2.5, bottom: 1.3, left: 2.5 } },
            columnStyles: { 0: { cellWidth: 6 }, 4: { halign: 'right' } },
            margin: { left: 15, right: 15 },
            didDrawCell: (h) => {
                if (h.section !== 'body' || h.column.index !== 0) return;
                doc.setFillColor(..._hexARgb(recetasIncluidas[h.row.index].color));
                doc.rect(h.cell.x + 1.5, h.cell.y + h.cell.height / 2 - 1.5, 3, 3, 'F');
            }
        });
        y = doc.lastAutoTable.finalY + 6;

        if (opciones.detalleLotes) {
            if (y > pageHeight - 35) { doc.addPage('a4', 'p'); y = 20; }
            doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...verde);
            doc.text('HECTÁREAS POR LOTE', 15, y);
            doc.autoTable({
                startY: y + 2.5,
                head: [['Lote', 'Área oficial', 'Opción(es) de siembra', 'Ha incluidas']],
                body: filas.length ? filas.map(l => [l.nombre,
                    _pdN(l.haLote),
                    l.porReceta.map(([id, ha]) => { const x = s.editor.receta(id); return `${x ? nombre(x) : ''}: ${_pdN(ha)} ha`; }).join('; '),
                    _pdN(l.haIncluida)]) : [['Sin datos', '', '', '']],
                foot: [['', '', 'Total', _pdN(totalHa)]],
                theme: 'plain',
                headStyles: { fillColor: [255, 255, 255], textColor: verde, fontStyle: 'bold', fontSize: 7.5, lineWidth: { bottom: .5 }, lineColor: verde },
                footStyles: { fillColor: [255, 255, 255], textColor: verde, fontStyle: 'bold', fontSize: 8, lineWidth: { top: .5 }, lineColor: verde },
                styles: { fontSize: 8, cellPadding: { top: 1.3, right: 2.5, bottom: 1.3, left: 2.5 }, valign: 'middle' },
                columnStyles: { 0: { fontStyle: 'bold', cellWidth: 26 }, 1: { halign: 'right', cellWidth: 22 }, 3: { halign: 'right', cellWidth: 24 } },
                margin: { left: 15, right: 15 }
            });
        }
    }

    /** Genera y descarga el PDF del boceto (sin imprimir), filtrado a las opciones elegidas. */
    async function generarReporteBoceto(s, r, idsSeleccionados, opciones) {
        if (!window.jspdf) return _pdAviso('No se cargó la librería de PDF. Recarga la página.', 'error');
        const idsSet = new Set(idsSeleccionados.map(String));
        const recetasIncluidas = s.editor.recetas.filter(x => idsSet.has(String(x.id)));
        const filas = r.porLote.map(l => {
            const porReceta = Object.entries(l.haPorReceta).filter(([id]) => idsSet.has(String(id)));
            const haIncluida = porReceta.reduce((a, [, ha]) => a + ha, 0);
            return { ...l, porReceta, haIncluida };
        }).filter(l => l.haIncluida > 0.0001);
        const totalHa = filas.reduce((a, l) => a + l.haIncluida, 0);
        const campania = typeof _pdCampania === 'function' ? _pdCampania() : null;
        const soloUna = recetasIncluidas.length === 1 ? nombre(recetasIncluidas[0]) : null;
        const formasIncluidas = s.editor.formas.filter(f => idsSet.has(String(f.receta)));

        const marca = await cargarMarcaBoceto();
        const { jsPDF } = window.jspdf;
        const verde = [15, 58, 18], gris = [107, 114, 128];
        const usarMapaHoja = opciones.incluirMapa && opciones.mapaHoja && formasIncluidas.length > 0;

        // Con "mapa a toda la hoja": la orientación la elige el usuario, o se decide sola según la
        // forma de lo pintado (más ancho que alto → horizontal, más alto que ancho → vertical).
        let encuadre = null, orientacionInicial = 'p';
        if (usarMapaHoja) {
            encuadre = calcularEncuadreMapa(s, formasIncluidas, filas);
            if (opciones.orientacionHoja === 'vertical') orientacionInicial = 'p';
            else if (opciones.orientacionHoja === 'horizontal') orientacionInicial = 'l';
            else {
                const anchoReal = (encuadre.maxX - encuadre.minX) * encuadre.coslat, altoReal = encuadre.maxY - encuadre.minY;
                orientacionInicial = anchoReal > altoReal ? 'l' : 'p';
            }
        }
        const doc = new jsPDF(orientacionInicial, 'mm', 'a4');

        if (usarMapaHoja) {
            // Página 1: el mapa ocupa toda la hoja; el resumen y la leyenda flotan sobre él, en una
            // esquina sin polígonos. Las tablas van en una página aparte, siempre vertical.
            const pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight();
            const margen = 8;
            const cajaMapa = { x: margen, y: margen, w: pw - margen * 2, h: ph - margen * 2 };
            dibujarMapaBocetoPdf(doc, cajaMapa, s, formasIncluidas, encuadre, opciones.nombresModo);
            if (opciones.resumenTotal) dibujarLeyendaSobreMapa(doc, cajaMapa, encuadre, formasIncluidas, recetasIncluidas, totalHa, filas.length);

            doc.addPage('a4', 'p');
            let y = dibujarCabeceraBocetoPdf(doc, marca, campania, soloUna);
            if (opciones.resumenTotal) y = dibujarResumenBocetoPdf(doc, y, totalHa, filas.length, recetasIncluidas.length);
            dibujarTablasBoceto(doc, y, { recetasIncluidas, filas, totalHa, r, s, opciones, verde });
        } else {
            let y = dibujarCabeceraBocetoPdf(doc, marca, campania, soloUna);
            if (opciones.resumenTotal) y = dibujarResumenBocetoPdf(doc, y, totalHa, filas.length, recetasIncluidas.length);
            if (opciones.incluirMapa && formasIncluidas.length) {
                const alto = 85, pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight();
                if (y + alto > ph - 20) { doc.addPage('a4', 'p'); y = 20; }
                dibujarMapaBocetoPdf(doc, { x: 15, y, w: pw - 30, h: alto }, s, formasIncluidas, calcularEncuadreMapa(s, formasIncluidas, filas), opciones.nombresModo);
                y += alto + 8;
            }
            dibujarTablasBoceto(doc, y, { recetasIncluidas, filas, totalHa, r, s, opciones, verde });
        }

        const totalPaginas = doc.internal.getNumberOfPages();
        for (let i = 1; i <= totalPaginas; i++) {
            doc.setPage(i);
            const pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight();
            doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(...gris);
            doc.setDrawColor(209, 213, 219); doc.setLineWidth(.15);
            doc.line(15, ph - 13, pw - 15, ph - 13);
            doc.text(`Generado con LaSierra360 · Hacienda Río Verde · ${new Date().toLocaleString('es-BO')}`, 15, ph - 10);
            doc.text(`Página ${i} de ${totalPaginas}`, pw - 15, ph - 10, { align: 'right' });
        }

        doc.save(`Boceto_${campania ? campania.codigo : 'siembra'}.pdf`);
    }

    async function montar(root, campania) {
        desmontar();
        const turno = secuencia;
        root.innerHTML = '<div class="pd-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando el mapa y el boceto…</div>';
        try {
            if (!campania) throw new Error('Crea o elige una campaña para dibujar su planificación.');
            if (!window.L || !window.turf || !window.MapaAplicacion) throw new Error('No se cargaron las herramientas del mapa. Revisa la conexión y recarga.');
            const [guardado, respuesta] = await Promise.all([_pdApi('GET', `/planes/${campania}/boceto`), fetch('/api/mapas/lotes/todos')]);
            if (!respuesta.ok) throw new Error('No se pudieron cargar los lotes del mapa.');
            const j = await respuesta.json();
            if (turno !== secuencia || !root.isConnected) return;
            const permitidos = new Set((_pd.ctx.lotes || []).map(l => Number(l.id)));
            const lotes = (j.data || []).filter(l => permitidos.has(Number(l.id))).map(l => {
                const meta = typeof l.metadatos === 'string' ? JSON.parse(l.metadatos || '{}') : l.metadatos || {};
                return { id: l.id, nombre: l.nombre, ha: Number(meta.area_ha) || 0,
                    coords: (l.coordenadas || []).map(p => [p[1], p[0]]), deLaOrden: true };
            }).filter(l => l.coords.length >= 3);
            if (!lotes.length) throw new Error('Todavía no hay lotes con geometría disponibles para este boceto.');
            const d = drafts.get(campania) || (guardado ? { ...guardado.contenido, revision: guardado.revision } : null);
            const s = actual = { root, campania, revision: d?.revision || 0, editar: _pdPuede('plan_editar'), sucio: !!d?.sucio,
                cargando: true, guardado: guardado ? `Guardado por ${guardado.actualizado_por} · ${new Date(guardado.updated_at).toLocaleString('es-BO', { timeZone: 'America/La_Paz' })}` : '' };
            root.innerHTML = `<section class="pm-mapa"><div class="pm-mapa-cab"><div><h3><i class="fas fa-map"></i> Boceto de siembra</h3>
                <p>Explora qué sembrar y cómo repartir los lotes. Es una idea de trabajo: puedes cambiarla sin registrar una siembra ni modificar el plan aprobado.</p></div>
                <div class="pm-mapa-acciones">${boton('Descargar boceto', 'descargar', 'fa-download')}${boton('Imprimir reporte', 'imprimir', 'fa-print')}${boton('Guardar boceto', 'guardar', 'fa-save')}</div></div>
                <div class="pm-mapa-estado" data-estado role="status"></div>
                ${!s.editar ? '<p class="pm-mapa-aviso">Solo consulta: tu rol no permite editar la planificación.</p>' : ''}

                <div class="pm-mapa-mapa-shell">
                <div class="pm-mapa-lienzo" aria-label="Mapa para dibujar la planificación"></div>

                <div class="panel-herramientas pm-panel-sembrar" id="pm-panel-sembrar">
                    <div class="panel-header">
                        <div class="panel-header-left"><i class="fas fa-grip-vertical panel-grip-icon"></i>
                            <div><div class="panel-title">Qué sembrar y cómo dibujar</div><div class="panel-subtitle">Vas a pintar: <b data-elegida></b></div></div>
                        </div>
                        <button id="pm-btn-min-sembrar" class="panel-minimize-btn" type="button" aria-label="Minimizar panel" title="Minimizar" onmousedown="event.stopPropagation()"><i class="fas fa-chevron-left"></i></button>
                    </div>
                    <div class="seccion panel-section">
                        <div class="panel-section-header"><i class="fas fa-seedling"></i><span>1. Elige qué sembrar</span></div>
                        <div data-fichas class="pm-mapa-fichas"></div>
                        <div class="pm-mapa-acciones">${boton('Editar opción', 'editar', 'fa-pen', s.editar ? '' : 'disabled')}${boton('Otra variedad', 'nueva', 'fa-plus', s.editar ? '' : 'disabled')}</div>
                    </div>
                    <div class="seccion panel-section panel-section-flex">
                        <div class="panel-section-header"><i class="fas fa-pen-ruler"></i><span>2. Herramienta y dibujo</span></div>
                        <div class="pm-mapa-tools" role="group" aria-label="Herramientas del boceto">
                        ${TOOLS.map(([id, icono, txt, ayuda]) => `<button type="button" class="pd-btn" data-tool="${id}" title="${ayuda}" aria-pressed="false" ${!s.editar && id !== 'navegar' ? 'disabled' : ''}><i class="fas ${icono}"></i> ${txt}</button>`).join('')}</div>
                        <div class="pm-mapa-opciones"><label>Ancho del pincel (m)<input name="ancho" type="number" min="1" max="500" step="1" value="30" ${s.editar ? '' : 'disabled'}></label>
                        <label>Partes iguales<select name="partes" ${s.editar ? '' : 'disabled'}>${[2,3,4,5,6,8].map(n => `<option>${n}</option>`).join('')}</select></label>
                        ${boton('Deshacer', 'deshacer', 'fa-undo')}${boton('Rehacer', 'rehacer', 'fa-redo')}${boton('Quitar cortes', 'cortes', 'fa-times', s.editar ? '' : 'disabled')}</div>
                        <p class="pm-mapa-ayuda" data-ayuda role="status"></p>
                    </div>
                    <div class="panel-footer" style="flex-direction:column; align-items:stretch; gap:8px;">
                        <details class="pm-mapa-notas"><summary>Notas y alternativas</summary><label>Notas del boceto<textarea name="notas" maxlength="4000" rows="3" placeholder="Ideas, alternativas, zonas a dejar en descanso…" ${s.editar ? '' : 'readonly'}>${esc(d?.notas || '')}</textarea></label>
                        <p class="pm-mapa-muted">Las variedades del catálogo aparecen como sugerencias. Lo que escribas aquí queda en este boceto.</p></details>
                    </div>
                </div>

                <div class="panel-herramientas panel-capas pm-panel-capas" id="pm-panel-capas">
                    <div class="panel-header">
                        <div class="panel-header-left"><i class="fas fa-grip-vertical panel-grip-icon"></i>
                            <div><div class="panel-title">Capas</div><div class="panel-subtitle">Fondo y fotos de dron</div></div>
                        </div>
                        <button id="pm-btn-min-capas" class="panel-minimize-btn" type="button" aria-label="Minimizar panel" title="Minimizar" onmousedown="event.stopPropagation()"><i class="fas fa-chevron-up"></i></button>
                    </div>
                    ${['ortofotos', 'ambientes', 'ndvi', 'cultivo-rgb'].map((cat, i) => `
                    <div class="seccion panel-section colapsada" data-seccion="plan-${cat}">
                        <div class="panel-section-header" onclick="toggleSeccionPanel(this)" title="Mostrar / ocultar">
                            <i class="fas ${['fa-camera', 'fa-seedling', 'fa-leaf', 'fa-image'][i]}"></i>
                            <span>${['Ortomosaicos', 'Mapas de ambientes', 'NDVI', 'Análisis de cultivo RGB'][i]}</span>
                            <i class="fas fa-chevron-down seccion-chevron"></i>
                        </div>
                        <div class="panel-section-body">
                            <div id="plan-${cat}-lista" class="mapas-teselas-lista" aria-label="Capas de ${esc(cat)}"><p class="mapas-capas-nota" role="status">Cargando…</p></div>
                        </div>
                    </div>`).join('')}
                    <div class="panel-footer"><p class="pm-mapa-muted">Mismas fotos de dron del visor de Mapas (solo lectura aquí). Busca un lote y pulsa el ojo para centrar sin activar la capa.</p></div>
                </div>

                <div class="mapas-controles">
                    <div class="mapas-ctrl-fila">
                        <button type="button" title="Alejar" data-accion="alejar"><i class="fas fa-minus"></i></button>
                        <button type="button" title="Acercar" data-accion="acercar"><i class="fas fa-plus"></i></button>
                        <button type="button" title="Ver todos los lotes" data-accion="encuadrar"><i class="fas fa-crosshairs"></i></button>
                        <button id="pm-btn-ampliar" type="button" title="Ampliar mapa" data-accion="ampliar"><i class="fas fa-expand"></i></button>
                    </div>
                </div>
                </div>

                <div class="pm-mapa-resumen" data-resumen></div>
                <details><summary>Ver distribución por lote · hectáreas aproximadas</summary><div data-lotes></div></details></section>`;

            // Sin transición de zoom: el editor puede desmontarse al cambiar de pestaña
            // antes de que Leaflet termine una animación de encuadre.
            s.mapa = L.map(root.querySelector('.pm-mapa-lienzo'), { zoomSnap: .25, maxZoom: 21, zoomAnimation: false }).setView([-17.78, -63.18], 14);
            if (!s.mapa.pm) throw new Error('No se cargó el editor de dibujo. Recarga la página.');
            // Satélite por defecto (igual que el visor de Mapas): sin esto, el fondo es el callejero
            // en blanco de OpenStreetMap, que se ve vacío hasta que se activa alguna capa de dron.
            const satelite = L.tileLayer('https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/{z}/{x}/{y}?access_token=' + MAPBOX_TOKEN, {
                attribution: '© Mapbox © LaSierra360', tileSize: 512, zoomOffset: -1, maxNativeZoom: 20, maxZoom: 21,
            }).addTo(s.mapa);
            const callejero = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxNativeZoom: 19, maxZoom: 21, attribution: '&copy; OpenStreetMap' });
            L.control.layers({ 'Satélite': satelite, 'Callejero': callejero }, {}, { collapsed: true }).addTo(s.mapa);
            // Solo lectura: las mismas teselas de dron del visor de Mapas, agrupadas igual
            // (ortomosaico / ambientes / NDVI / cultivo RGB) con el panel compartido de capas-teselas.js.
            fetch('/api/mapas/tiles').then(r => r.ok ? r.json() : null).then(j => {
                if (actual !== s || !j) return;
                const activo = () => actual === s;
                const capas = j.data || [];
                const esCultivoRgb = c => c.categoria === 'analisis de cultivo rgb';
                window.renderizarCapasTeselas(s.mapa, capas.filter(c => c.tema !== 'mapa-de-ambientes' && c.tema !== 'ndvi' && !esCultivoRgb(c)).map(c =>
                    c.tema === 'ortofoto' || c.nombre === 'tif1'
                        ? { ...c, seleccionable: true, visiblePorDefecto: false, titulo: c.titulo || (c.nombre === 'tif1' ? 'Ortofoto original (tif1)' : c.nombre) }
                        : c), 'plan-ortofotos', 'ortomosaicos', activo);
                window.renderizarCapasTeselas(s.mapa, capas.filter(c => c.tema === 'mapa-de-ambientes'), 'plan-ambientes', 'mapas de ambientes', activo);
                window.renderizarCapasTeselas(s.mapa, capas.filter(c => c.tema === 'ndvi'), 'plan-ndvi', 'mapas NDVI', activo);
                window.renderizarCapasTeselas(s.mapa, capas.filter(esCultivoRgb), 'plan-cultivo-rgb', 'mapas de analisis de cultivo rgb', activo);
            }).catch(() => { /* el dibujo funciona también sin capas opcionales */ });

            // Adaptación local del popup: habla de siembra, sin campos de aplicaciones o maquinaria.
            class EditorBoceto extends MapaAplicacion {
                _dibujarForma(f, abrir) {
                    super._dibujarForma(f, false);
                    const capa = this.capas.get(f.id), r = this.receta(f.receta);
                    const detalle = MapaAplicacion.desgloseForma(turf, f.feature, this.lotes);
                    capa.setPopupContent(`<div class="pm-mapa-popup"><b>${esc(nombre(r))}</b><p>${detalle.filas.map(l => `${esc(l.nombre)}: ${_pdN(l.ha)} ha`).join('<br>')}</p>
                        <small>Área prevista; no representa una siembra ejecutada.</small>${this.soloLectura ? '' : `<label>Cambiar opción<select class="ap-popup-cambiar-receta">${this.recetas.map(x => `<option value="${esc(x.id)}" ${x.id === r.id ? 'selected' : ''}>${esc(nombre(x))}</option>`).join('')}</select></label>
                        <button type="button" class="pd-btn ap-popup-borrar" data-id="${f.id}">Borrar esta área</button>`}</div>`);
                    if (abrir) { const p = turf.pointOnFeature(f.feature).geometry.coordinates; capa.openPopup([p[1], p[0]]); }
                }
            }
            s.editor = new EditorBoceto(s.mapa, { lotes, recetas: Object.keys(CULTIVOS).map(recetaInicial), soloLectura: !s.editar,
                onCambio: () => cambio(s), onAviso: t => _pdAviso(t.replace(/receta/gi, 'opción de siembra')), onHerramienta: id => herramienta(s, id) });
            s.editor.lotes.forEach(l => l.capa?.setStyle({ fillOpacity: .08 }));
            if (d?.mapa) s.editor.cargar(d.mapa);
            s.editor.setAnchoFranja(30);
            s.cargando = false;
            fichas(s); resumen(s); estado(s); herramienta(s, 'navegar');
            root.querySelector('[name=notas]').oninput = () => { s.sucio = true; conservar(s); estado(s); };
            root.querySelector('[name=ancho]').onchange = e => s.editor.setAnchoFranja(Math.min(500, Math.max(1, Number(e.target.value) || 30)));
            root.querySelector('[name=partes]').onchange = e => { s.editor.partesIguales = Number(e.target.value); };
            root.onclick = e => {
                const b = e.target.closest('button'); if (!b || b.disabled) return;
                if (b.dataset.ficha) { s.editor.setRecetaActiva(b.dataset.ficha); fichas(s); return; }
                if (b.dataset.tool) return herramienta(s, b.dataset.tool);
                switch (b.dataset.accion) {
                    case 'guardar': guardar(s); break;
                    case 'descargar': descargar(s); break;
                    case 'imprimir': abrirOpcionesReporte(s); break;
                    case 'editar': editarFicha(s); break;
                    case 'nueva': editarFicha(s, true); break;
                    case 'deshacer': s.editor.deshacer(); fichas(s); break;
                    case 'rehacer': s.editor.rehacer(); fichas(s); break;
                    case 'cortes': s.editor.quitarCortes(); herramienta(s, 'navegar'); break;
                    case 'encuadrar': s.mapa.fitBounds(lotes.flatMap(l => l.coords), { padding: [24,24] }); break;
                    case 'alejar': s.mapa.setZoom(s.mapa.getZoom() - 1); break;
                    case 'acercar': s.mapa.setZoom(s.mapa.getZoom() + 1); break;
                    case 'ampliar': {
                        const ampliado = root.querySelector('.pm-mapa').classList.toggle('ampliado');
                        b.querySelector('i').className = ampliado ? 'fas fa-compress' : 'fas fa-expand';
                        b.title = ampliado ? 'Reducir mapa (Esc)' : 'Ampliar mapa';
                        b.setAttribute('aria-pressed', String(ampliado));
                        setTimeout(() => s.mapa.invalidateSize(), 120);
                        break;
                    }
                }
            };
            document.addEventListener('keydown', s.escAmpliar = (e) => {
                if (e.key !== 'Escape' || actual !== s) return;
                const seccion = root.querySelector('.pm-mapa');
                if (!seccion || !seccion.classList.contains('ampliado')) return;
                root.querySelector('#pm-btn-ampliar')?.click();
            });
            window.hacerPanelArrastrable(root.querySelector('#pm-panel-sembrar'), root.querySelector('#pm-btn-min-sembrar'));
            window.hacerPanelArrastrable(root.querySelector('#pm-panel-capas'), root.querySelector('#pm-btn-min-capas'));
            s.resize = new ResizeObserver(() => { if (root.isConnected) s.mapa.invalidateSize(); });
            s.resize.observe(root.querySelector('.pm-mapa-lienzo'));
            setTimeout(() => { if (actual === s && root.isConnected) s.mapa.invalidateSize(); }, 100);
            if (s.sucio) _pdAviso('Recuperamos tus cambios sin guardar de esta sesión. Pulsa Guardar boceto para conservarlos.', 'info');
        } catch (e) {
            if (turno !== secuencia) return;
            desmontar();
            root.innerHTML = `<div class="pd-vacio">${esc(e.message)}<p>El mapa original y los datos guardados se conservan.</p><button type="button" class="pd-btn">Reintentar</button></div>`;
            root.querySelector('button').onclick = () => montar(root, campania);
        }
    }

    window.addEventListener('beforeunload', e => {
        if (actual?.sucio || [...drafts.values()].some(d => d.sucio)) { e.preventDefault(); e.returnValue = ''; }
    });
    return { montar, desmontar };
})();

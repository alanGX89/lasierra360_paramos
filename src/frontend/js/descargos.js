/**
 * Lógica de UI para Descargos de Agroquímicos
 */

// Global state for DA
let currentNsForDescargo = null;

// ─── Pintado del área aplicada en el mapa ─────────────────────────────────────
let _pintadoInstancia = null;
let _pintadoMapaLeaflet = null;
let _pintadoProductosUI = []; // [{id, nombre, color}] en el mismo orden que los botones
let _pintadoLotesCache = []; // [{id, nombre, coords: [[lat,lng],...]}]
const _PINTADO_COLORES = ['#16a34a', '#dc2626', '#2563eb', '#d97706', '#7c3aed', '#0891b2', '#db2777', '#65a30d'];

// Escapa texto escrito por usuarios antes de insertarlo como HTML
function _escDA(texto) {
    return String(texto ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function _formatearFechaDA(fecha) {
    if (!fecha) return '';
    const soloFecha = String(fecha).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (soloFecha) return `${soloFecha[3]}/${soloFecha[2]}/${soloFecha[1]}`;
    const fechaParseada = new Date(fecha);
    return Number.isNaN(fechaParseada.getTime()) ? String(fecha) : fechaParseada.toLocaleDateString();
}

function _fechaLocalISO_DA(fecha = new Date()) {
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${anio}-${mes}-${dia}`;
}

async function loadDescargoLista(container) {
    try {
        const resHtml = await fetch('/frontend/views/erp/descargos/lista.html');
        const html = await resHtml.text();
        container.innerHTML = html;
        await cargarListaDescargos();
    } catch (error) {
        console.error('Error cargando lista de descargos:', error);
        container.innerHTML = '<div class="alert alert-danger">Error al cargar la vista</div>';
    }
}

async function cargarListaDescargos() {
    try {
        const tbody = document.getElementById('tabla-descargos-body');
        const estado = document.getElementById('filtro-estado-da')?.value || '';
        const busqueda = document.getElementById('filtro-busqueda-da')?.value || '';

        // Gerente, administrador y sysadmin no ejecutan aplicaciones en campo:
        // necesitan ver TODOS los descargos, no solo los propios.
        const rolActual = (window.currentUser && window.currentUser.rol) || '';
        let url = ['gerente', 'administrador', 'sysadmin'].includes(rolActual) ? '/api/descargos' : '/api/descargos/mis-descargos';
        const params = new URLSearchParams();
        if (estado) params.append('estado', estado);
        if (busqueda) params.append('busqueda', busqueda);
        
        if (params.toString()) {
            url += '?' + params.toString();
        }

        const response = await fetch(url);
        const data = await response.json();

        if (data.success && data.data.length > 0) {
            tbody.innerHTML = data.data.map(da => `
                <tr>
                    <td><strong>${da.numero_da}</strong></td>
                    <td>${_formatearFechaDA(da.fecha_aplicacion)}</td>
                    <td>${da.numero_oa || 'N/A'}</td>
                    <td>${da.estado === 'borrador' && da.motivo_rechazo
                        ? `<span class="badge bg-danger" title="${_escDA(da.motivo_rechazo)}">devuelto para corregir</span>
                           <div style="font-size:.8rem;color:#991b1b;margin-top:4px;">${_escDA(da.motivo_rechazo)}</div>`
                        : `<span class="badge bg-${da.estado === 'validado' ? 'success' : da.estado === 'registrado' ? 'info' : 'secondary'}">${da.estado === 'registrado' ? 'en revisión' : da.estado}</span>`}</td>
                    <td>${da.area_aplicada} ha</td>
                    <td style="white-space: nowrap;">
                        <div style="display: flex; gap: 4px; justify-content: flex-end;">
                            ${da.estado === 'borrador' && da.motivo_rechazo && da.orden_aplicacion_id
                                ? `<button class="btn-action warning btn-sm" onclick="abrirDescargoDeOrden(${Number(da.orden_aplicacion_id)})" title="Corregir descargo" aria-label="Corregir descargo"><i class="fas fa-edit"></i></button>`
                                : ''}
                            <button class="btn-action info btn-sm" onclick="verDescargo(${da.id})" title="Ver detalle" aria-label="Ver detalle"><i class="fas fa-eye"></i></button>
                            <button class="btn-action primary btn-sm" onclick="descargarPDFDescargo(${da.id})" title="Descargar PDF" aria-label="Descargar PDF"><i class="fas fa-file-pdf"></i></button>
                        </div>
                    </td>
                </tr>
            `).join('');
        } else {
            tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4"><i class="fas fa-folder-open fa-2x mb-2 d-block"></i> No se encontraron descargos.</td></tr>`;
        }
    } catch (error) {
        console.error('Error:', error);
        document.getElementById('tabla-descargos-body').innerHTML = `<tr><td colspan="6" class="text-center text-danger">Error al cargar datos</td></tr>`;
    }
}

async function loadDescargoNuevo(container) {
    try {
        const resHtml = await fetch('/frontend/views/erp/descargos/nuevo.html');
        const html = await resHtml.text();
        container.innerHTML = html;

        // Cargar Notas de Salida pendientes
        await descargoCargarNotasSalida();
    } catch (error) {
        console.error('Error cargando formulario nuevo descargo:', error);
        container.innerHTML = '<div class="alert alert-danger">Error al cargar la vista nueva</div>';
    }
}

async function descargoCargarNotasSalida() {
    try {
        // En un flujo real llamaríamos a /api/notas-salida/pendientes-descargo
        // Asumiendo que el endpoint devuelve OAs o NS de las que el técnico puede hacer DA
        const res = await fetch('/api/descargos/ordenes-disponibles');
        const data = await res.json();

        const select = document.getElementById('origen-ns-select');
        if (data.success && data.data.length > 0) {
            data.data.forEach(ns => {
                const opt = document.createElement('option');
                opt.value = ns.id;
                opt.textContent = `OA: ${ns.numero_oa || ns.numero_orden || ns.numeroOrden || ns.numero || ns.id} - ${ns.campania || ''}`;
                if (ns.descargo_rechazado) {
                    opt.textContent = `⚠ CORREGIR — ${opt.textContent}`;
                    opt.dataset.motivoRechazo = ns.descargo_rechazado.motivo;
                    opt.dataset.rechazadoPor = ns.descargo_rechazado.rechazado_por || 'Administración';
                }
                select.appendChild(opt);
            });
        }

        // Si viene de "Registrar descargo" en una orden, o solo hay una orden
        // pendiente, se elige sola y se cargan sus productos
        let preElegida = null;
        try { preElegida = sessionStorage.getItem('descargoOrdenId'); sessionStorage.removeItem('descargoOrdenId'); } catch (_) {}
        const opciones = [...select.options].filter(o => o.value);
        const elegir = (preElegida && opciones.find(o => o.value === preElegida)) || (opciones.length === 1 ? opciones[0] : null);
        if (elegir) {
            select.value = elegir.value;
            await descargoCargarDetalleOrigen();
        } else if (!opciones.length) {
            select.insertAdjacentHTML('afterend',
                '<small style="display:block;margin-top:6px;color:#64748b;">No tienes órdenes con productos entregados pendientes de descargo.</small>');
        }
    } catch(e) {
        console.error('Error:', e);
    }
}

async function descargoCargarDetalleOrigen() {
    const ordenId = document.getElementById('origen-ns-select').value;
    if (!ordenId) {
        document.getElementById('descargo-form-container').style.display = 'none';
        return;
    }

    try {
        const res = await fetch(`/api/descargos/resumen-productos/${ordenId}`);
        const data = await res.json();
        
        if (data.success) {
            currentNsForDescargo = data.data;
            document.getElementById('descargo-form-container').style.display = 'block';
            
            // Set defaults
            document.getElementById('da-fecha').value = _fechaLocalISO_DA();

            // Si Mayerly devolvió este descargo, mostrar qué hay que corregir
            const opt = document.getElementById('origen-ns-select').selectedOptions[0];
            let aviso = document.getElementById('da-aviso-rechazo');
            if (!aviso) {
                aviso = document.createElement('div');
                aviso.id = 'da-aviso-rechazo';
                aviso.style.cssText = 'background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:12px 16px;border-radius:8px;margin-bottom:16px;';
                const contenedor = document.getElementById('descargo-form-container');
                contenedor.insertBefore(aviso, contenedor.firstChild);
            }
            aviso.hidden = !(opt && opt.dataset.motivoRechazo);
            if (!aviso.hidden) {
                aviso.textContent = '';
                const titulo = document.createElement('strong');
                titulo.textContent = `Devuelto por ${opt.dataset.rechazadoPor} para corregir: `;
                aviso.append(titulo, opt.dataset.motivoRechazo);
            }

            // Datos de la orden: se muestran, no se vuelven a escribir
            const orden = data.data.orden || {};
            document.getElementById('do-numero').textContent = orden.numero_orden || '—';
            document.getElementById('do-campania').textContent = orden.campania || '—';
            document.getElementById('do-tecnico').textContent = orden.tecnico || '—';
            document.getElementById('do-cultivo').textContent = orden.cultivo || '—';
            document.getElementById('do-variedad').textContent = orden.variedad || '—';
            
            // Productos que salieron de bodega: el aplicado sale de lo que vuelve.
            // Un renglón de la NS en 0 (sin stock, no salió) no se descarga.
            data.data.productos = (data.data.productos || []).filter(p => (parseFloat(p.cantidad_despachada ?? p.cantidad) || 0) > 0);
            const tbody = document.getElementById('tabla-da-productos');
            tbody.innerHTML = data.data.productos.map((p, idx) => {
                const id = String(p.producto_id || p.producto_nombre || p.nombre || ('p' + idx));
                const salio = parseFloat(p.cantidad_despachada || p.cantidad) || 0;
                const unidad = p.unidad || p.um || '';
                return `
                <tr data-pid="${_escDA(id)}" data-producto-id="${_escDA(p.producto_id || '')}" data-nombre="${_escDA(p.producto_nombre || p.nombre)}"
                    data-despachado="${salio}" data-unidad="${_escDA(unidad)}">
                    <td><strong>${_escDA(p.producto_nombre || p.nombre)}</strong><br><small class="text-muted">${_escDA(unidad || 'Unidad')}</small></td>
                    <td class="da-num"><strong>${_daNum(salio)}</strong></td>
                    <td class="da-num producto-area">0.00</td>
                    <td class="da-num"><span class="producto-dosis-receta">—</span><span class="da-sub producto-teorico">—</span></td>
                    <td class="text-center">
                        <input type="number" class="form-control producto-devuelve" value="" step="0.01" min="0" max="${salio}"
                            placeholder="0" aria-label="Vuelve a bodega" oninput="descargoDevuelveEditado(this)">
                        <button type="button" class="da-sugerido" hidden onclick="descargoUsarSugerido(this)"></button>
                    </td>
                    <td class="da-num producto-aplicado fw-bold">${_daNum(salio)}</td>
                    <td class="da-num"><span class="producto-dosis-real">—</span></td>
                </tr>
            `; }).join('');

            await _pintadoInicializar(data.data.productos, data.data.orden, data.data.descargo_previo);
        }
    } catch(e) {
        console.error('Error cargando origen:', e);
    }
}

/** Número corto para tabla: sin decimales sobrantes */
function _daNum(n, dec = 2) {
    const v = Math.round((parseFloat(n) || 0) * 10 ** dec) / 10 ** dec;
    return String(v);
}

// ─── Mapa de aplicación real: dónde se aplicó cada receta ────────────────────
// Herramientas (aplicacion-mapa.js): polígono, rectángulo, pincel con ancho de
// franja, lote completo, editar, recortar, borrar, deshacer/rehacer.
// Cada color es una RECETA de tanque (productos + dosis + caudal), como los
// resaltadores del mapa de papel.

let _mapaAp = null;                 // instancia de MapaAplicacion
let _apEditorAbierto = false;       // formulario de la receta activa desplegado
const _AP_HERRAMIENTAS = [
    { id: 'navegar',    icono: 'fa-hand-paper',      texto: 'Mover',        ayuda: 'Mueve y acerca el mapa' },
    { id: 'poligono',   icono: 'fa-draw-polygon',    texto: 'Polígono',     ayuda: 'Toca cada esquina; doble toque para cerrar' },
    { id: 'rectangulo', icono: 'fa-vector-square',   texto: 'Rectángulo',   ayuda: 'Arrastra de una esquina a la opuesta' },
    { id: 'pincel',     icono: 'fa-paint-brush',     texto: 'Pincel',       ayuda: 'Arrastra por donde pasó el equipo (usa el ancho de franja)' },
    { id: 'lote',       icono: 'fa-th-large',        texto: 'Lote completo', ayuda: 'Toca un lote para marcarlo entero' },
    { id: 'partir',     icono: 'fa-cut fa-rotate-90', texto: 'Partir lote', ayuda: 'Dibuja una línea que cruce el lote (doble toque para terminar) o divídelo en partes iguales' },
    { id: 'pedazo',     icono: 'fa-puzzle-piece',    texto: 'Pedazo',       ayuda: 'Toca un pedazo para pintarlo entero; lo que falta pintar del lote aparece como pedazo' },
    // Sub-modo de "Partir lote" (no tiene botón propio): toca un pedazo y se divide en partes iguales
    { id: 'dividir',    icono: 'fa-grip-lines-vertical', texto: 'Partes iguales', ayuda: 'Toca el pedazo que quieres dividir', oculto: true },
    { id: 'editar',     icono: 'fa-bezier-curve',    texto: 'Editar',       ayuda: 'Arrastra los vértices para ajustar el borde' },
    { id: 'recortar',   icono: 'fa-cut',             texto: 'Recortar',     ayuda: 'Dibuja la zona a quitar de lo pintado' },
    { id: 'borrar',     icono: 'fa-eraser',          texto: 'Borrar',       ayuda: 'Toca un área pintada para borrarla' }
];

const _apNormalizar = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Receta 1 = lo que pidió la orden: los productos que salieron, con la dosis
 * de la OA. Si la OA no la tiene, o si en la Nota de Salida el producto se
 * partió con otro de otra casa comercial (lo pedido ya no es dosis × área),
 * la dosis es lo solicitado en ese renglón ÷ área de la orden.
 */
function _apRecetaInicial(productos, orden) {
    const dosisOA = new Map(((orden && orden.productos) || []).map(p => [_apNormalizar(p.nombre), p.dosis]));
    const areaOA = parseFloat(orden && orden.area_total) || 0;
    const buscarDosis = (nombre) => {
        const n = _apNormalizar(nombre);
        if (dosisOA.has(n)) return dosisOA.get(n);
        for (const [k, v] of dosisOA) if (k && (k.includes(n) || n.includes(k))) return v;
        return null;
    };
    return {
        id: 'r1', nombre: 'Receta 1', color: MapaAplicacion.PALETA[0],
        caudal: parseFloat(document.getElementById('da-caudal')?.value) || null,
        productos: _pintadoProductosUI.map((p, i) => {
            let dosis = buscarDosis(p.nombre);
            const pedido = parseFloat(productos[i].cantidad_solicitada) || 0;
            const partido = dosis != null && areaOA > 0 && pedido > 0 && Math.abs(dosis * areaOA - pedido) > pedido * 0.01;
            if ((dosis == null || partido) && areaOA > 0 && pedido > 0) dosis = Math.round(pedido / areaOA * 10000) / 10000;
            return { id: p.id, dosis: dosis != null ? dosis : null };
        })
    };
}

async function _pintadoInicializar(productos, orden, previo) {
    if (_mapaAp) { _mapaAp.destruir(); _mapaAp = null; }
    if (_pintadoMapaLeaflet) { _pintadoMapaLeaflet.remove(); _pintadoMapaLeaflet = null; }
    _apEditorAbierto = false;

    _pintadoProductosUI = productos.map((p, i) => ({
        id: String(p.producto_id || p.producto_nombre || p.nombre || ('p' + i)),
        nombre: p.producto_nombre || p.nombre,
        unidad: p.unidad || p.um || ''
    }));

    // Si se reabre un descargo devuelto, lo escrito de devolución vuelve a su casilla
    if (previo && Array.isArray(previo.productos)) {
        document.querySelectorAll('#tabla-da-productos tr').forEach(tr => {
            const p = previo.productos.find(x => (x.producto_id && String(x.producto_id) === tr.dataset.productoId) || _apNormalizar(x.nombre) === _apNormalizar(tr.dataset.nombre));
            if (!p) return;
            tr.querySelector('.producto-devuelve').value = p.cantidad_devuelta ? _daNum(p.cantidad_devuelta) : '';
            tr.dataset.manual = '1';
        });
    }

    const contenedor = document.getElementById('mapa-descargo');
    if (!contenedor || typeof L === 'undefined' || typeof MapaAplicacion === 'undefined' || typeof turf === 'undefined') {
        document.querySelectorAll('#tabla-da-productos tr').forEach(tr => descargoRecalcularFila(tr));
        return;
    }

    const mapa = L.map(contenedor, { attributionControl: false, zoomSnap: 0.25, maxZoom: 21 }).setView([-17.7833, -63.1821], 15);
    _pintadoMapaLeaflet = mapa;

    // Lotes del mapa; los de esta orden se resaltan y se encuadran
    const lotesOrden = (orden && orden.lotes) || [];
    const idsOrden = new Set(lotesOrden.map(l => l.lote_mapa_id).filter(Boolean));
    const nombresOrden = new Set(lotesOrden.map(l => String(l.nombre || '').toUpperCase()));
    let lotes = [];
    try {
        const res = await fetch('/api/mapas/lotes/todos');
        if (res.ok) {
            const { data } = await res.json();
            lotes = (data || []).map(l => {
                const meta = typeof l.metadatos === 'string' ? JSON.parse(l.metadatos || '{}') : (l.metadatos || {});
                return {
                    id: l.id, nombre: l.nombre, ha: parseFloat(meta.area_ha) || 0,
                    coords: (l.coordenadas || []).map(p => [p[1], p[0]]),
                    deLaOrden: idsOrden.has(l.id) || nombresOrden.has(String(l.nombre).toUpperCase())
                };
            });
        }
    } catch (_) { /* sin lotes: se puede dibujar igual */ }
    _pintadoLotesCache = lotes;
    await _apCargarMaquinas();

    _mapaAp = new MapaAplicacion(mapa, {
        lotes, productos: _pintadoProductosUI,
        recetas: [_apRecetaInicial(productos, orden)],
        onCambio: _pintadoActualizarResumen,
        // Tras un aviso (p. ej. un corte nuevo) el cartel muestra "Quitar cortes"
        onAviso: (t) => { if (window.showToast) window.showToast(t, 'info'); _apActualizarCartel(); },
        onHerramienta: (id) => pintadoHerramienta(id)
    });
    _mapaAp.setAnchoFranja(document.getElementById('pintado-ancho')?.value);
    _mapaAp.setTrabajo({ fecha: document.getElementById('da-fecha')?.value || null });
    if (previo && previo.mapa_aplicacion) {
        _mapaAp.cargar(previo.mapa_aplicacion);
        // Sigue con la fecha, máquina y chofer de la última área pintada
        const ultima = [..._mapaAp.formas].reverse().find(f => f.trabajo);
        if (ultima) _mapaAp.setTrabajo(ultima.trabajo);
    }

    _apRenderRecetas();
    _apRenderTrabajo();
    _apRenderHerramientas();
    _apSincronizarInterruptores();
    pintadoHerramienta('navegar');
    _pintadoActualizarResumen(_mapaAp.resumen());
    setTimeout(() => mapa.invalidateSize(), 150);
}

// ── Recetas ──────────────────────────────────────────────────────────────────

const _apNombreProducto = (id) => (_pintadoProductosUI.find(p => p.id === String(id)) || {}).nombre || id;

/** Botones de receta (color + nombre + ha pintadas) y "Nueva receta" */
/** @param {boolean} conEditor  false = solo los botones (no se rearma el formulario que se está usando) */
function _apRenderRecetas(conEditor = true) {
    const cont = document.getElementById('pintado-toolbar');
    if (!cont || !_mapaAp) return;
    cont.innerHTML = _mapaAp.recetas.map(r => `
        <button type="button" class="pintado-btn-pincel ${r.id === _mapaAp.recetaActiva ? 'activo' : ''}" data-id="${_escDA(r.id)}" style="--c:${r.color}"
            onclick="pintadoElegirReceta('${_escDA(r.id)}')" aria-pressed="${r.id === _mapaAp.recetaActiva}">
            <span class="pintado-dot"></span>
            <span class="pintado-nom">${_escDA(r.nombre)}</span>
            <span class="ap-receta-chip-info">${(r.productos || []).length} prod.${r.fecha ? ' · ' + _escDA(r.fecha.split('-').reverse().slice(0, 2).join('/')) : ''}</span>
            <span class="pintado-chip-area" data-receta-ha="${_escDA(r.id)}">0.00 ha</span>
        </button>`).join('') + `
        <button type="button" class="pintado-btn-pincel ap-receta-nueva" onclick="pintadoNuevaReceta()"
            title="Otra mezcla en otra zona (otra dosis, otro producto): copia la receta elegida para cambiar solo lo distinto">
            <i class="fas fa-plus"></i> Nueva receta
        </button>`;
    if (conEditor) _apRenderEditorReceta();
    else _pintadoActualizarResumen(_mapaAp.resumen(true));
}

function pintadoElegirReceta(id) {
    if (!_mapaAp) return;
    _mapaAp.setRecetaActiva(id);
    // Máquina y chofer también se recuerdan por receta: se redibuja la barra
    // de Trabajo entera (no solo la fecha) para que el selector no quede
    // mostrando la máquina de la receta anterior.
    _apRenderTrabajo();
    _apRenderRecetas();
    _pintadoActualizarResumen(_mapaAp.resumen(true));
    _apActualizarCartel();
}

function pintadoNuevaReceta() {
    if (!_mapaAp) return;
    const nueva = _mapaAp.agregarReceta(_mapaAp.recetaActiva);
    _apEditorAbierto = true;
    _apRenderRecetas();
    if (_mapaAp.herramienta !== 'navegar') pintadoHerramienta(_mapaAp.herramienta);
    _apActualizarCartel();
    const nombre = document.getElementById('ap-receta-nombre');
    if (nombre) { nombre.focus(); nombre.select(); }
    if (window.showToast) window.showToast(`${nueva.nombre}: copia de la anterior. Ajusta productos y dosis de esta zona`, 'info');
}

/** Texto como en el papel: "Bio Cupper 0,4 · Pac Control 0,03 …" */
function _apTextoMezcla(r) {
    const prods = (r.productos || []);
    if (!prods.length) return '<em>Sin productos: abre "Editar receta"</em>';
    return prods.map(p => `${_escDA(_apNombreProducto(p.id))} <b>${p.dosis != null && p.dosis !== '' ? _escDA(p.dosis) : '¿?'}</b>`).join(' · ');
}

/** Tarjeta de la receta activa: resumen siempre visible, formulario desplegable */
function _apRenderEditorReceta() {
    const cont = document.getElementById('ap-receta-editor');
    if (!cont || !_mapaAp) return;
    const r = _mapaAp.receta(_mapaAp.recetaActiva);
    if (!r) { cont.innerHTML = ''; return; }
    cont.style.setProperty('--c', r.color);
    const enReceta = new Map((r.productos || []).map(p => [String(p.id), p]));
    cont.innerHTML = `
        <div class="ap-receta-cab">
            <strong><span class="pintado-dot" style="background:${r.color};vertical-align:middle"></span> ${_escDA(r.nombre)}</strong>
            <span class="ap-receta-mezcla">${_apTextoMezcla(r)}</span>
            <span class="ap-receta-caldo" id="ap-receta-caldo"></span>
            <button type="button" class="ap-receta-btn" onclick="pintadoToggleEditorReceta()" aria-expanded="${_apEditorAbierto}">
                <i class="fas ${_apEditorAbierto ? 'fa-chevron-up' : 'fa-pen'}"></i> ${_apEditorAbierto ? 'Cerrar' : 'Editar receta'}
            </button>
        </div>
        <div class="ap-receta-form" ${_apEditorAbierto ? '' : 'hidden'}>
            <div class="ap-receta-fila">
                <label>Nombre<input type="text" id="ap-receta-nombre" value="${_escDA(r.nombre)}" maxlength="40"
                    oninput="pintadoRecetaCampo('nombre', this.value)" onchange="_apRenderRecetas(false)"></label>
                <label>Caudal (L/ha)<input type="number" id="ap-receta-caudal" value="${r.caudal ?? ''}" min="0" step="1" placeholder="Q"
                    oninput="pintadoRecetaCampo('caudal', this.value)"></label>
                <label title="Día en que se aplicó esta mezcla: las áreas pintadas con ella toman esta fecha">Fecha de aplicación<input type="date" id="ap-receta-fecha" value="${_escDA(r.fecha || '')}"
                    onchange="pintadoRecetaCampo('fecha', this.value)"></label>
                <div>
                    <div class="ap-popup-sub" style="margin:0 0 4px">Color</div>
                    <div class="ap-receta-colores">${MapaAplicacion.PALETA.map(c => `<button type="button" class="ap-color ${c === r.color ? 'elegido' : ''}" style="background:${c}" aria-label="Color ${c}" onclick="pintadoRecetaColor('${c}')"></button>`).join('')}</div>
                </div>
            </div>
            <div>
                <div class="ap-popup-sub" style="margin:0 0 6px">Productos de esta mezcla y dosis por hectárea</div>
                <div class="ap-receta-prods">
                    ${_pintadoProductosUI.map(p => {
                        const item = enReceta.get(p.id);
                        return `
                        <label class="ap-receta-prod ${item ? '' : 'fuera'}">
                            <input type="checkbox" data-prod="${_escDA(p.id)}" ${item ? 'checked' : ''} onchange="pintadoRecetaProductos()">
                            <span>${_escDA(p.nombre)}</span>
                            <input type="number" data-dosis="${_escDA(p.id)}" value="${item && item.dosis != null ? item.dosis : ''}" min="0" step="0.001"
                                placeholder="dosis" aria-label="Dosis por hectárea de ${_escDA(p.nombre)}" ${item ? '' : 'disabled'} oninput="pintadoRecetaProductos()">
                            <small class="text-muted">${_escDA(p.unidad)}/ha</small>
                        </label>`;
                    }).join('')}
                </div>
            </div>
            <div class="ap-receta-pie">
                ${_mapaAp.recetas.length > 1 ? `<button type="button" class="ap-receta-btn ap-receta-quitar" onclick="pintadoQuitarReceta()"><i class="fas fa-trash-alt"></i> Quitar esta receta</button>` : '<span></span>'}
                <button type="button" class="ap-receta-btn" onclick="pintadoToggleEditorReceta()"><i class="fas fa-check"></i> Listo</button>
            </div>
        </div>`;
    _apActualizarCaldo(_mapaAp.resumen(true));
}

/** Q · A · caldo aproximado, como el recuadro del papel */
function _apActualizarCaldo(resumen) {
    const el = document.getElementById('ap-receta-caldo');
    if (!el || !_mapaAp || !resumen) return;
    const r = _mapaAp.receta(_mapaAp.recetaActiva);
    if (!r) return;
    const ha = (resumen.descargo.haReceta[r.id] || 0);
    const q = parseFloat(r.caudal) || 0;
    el.textContent = `Q ${q || '—'} L/ha · A ${ha.toFixed(2)} ha` + (q && ha ? ` · caldo ≈ ${Math.round(q * ha).toLocaleString('es-BO')} L` : '');
}

function pintadoToggleEditorReceta() {
    _apEditorAbierto = !_apEditorAbierto;
    _apRenderEditorReceta();
}

function pintadoRecetaCampo(campo, valor) {
    if (!_mapaAp) return;
    const cambio = campo === 'caudal' ? { caudal: valor === '' ? null : parseFloat(valor) }
        : campo === 'fecha' ? { fecha: valor || null }
        : { nombre: valor || 'Receta' };
    _mapaAp.actualizarReceta(_mapaAp.recetaActiva, cambio);
    const cab = document.querySelector('#ap-receta-editor .ap-receta-cab strong');
    if (cab && campo === 'nombre') cab.lastChild.textContent = ' ' + (valor || 'Receta');
    if (campo === 'fecha') {
        // La fecha de la receta pasa a sus áreas y a la fecha con que se pinta
        _apSincronizarFechaTrabajo();
        _apRenderRecetas(false);
        _apActualizarCartel();
        if (valor && window.showToast) {
            const n = _mapaAp.formas.filter(f => String(f.receta) === String(_mapaAp.recetaActiva)).length;
            if (n) window.showToast(`${n} área(s) de esta receta quedaron con fecha ${valor.split('-').reverse().join('/')}`, 'info');
        }
    }
}

/** La barra "Trabajo" muestra la fecha con que se está pintando (la de la receta activa) */
function _apSincronizarFechaTrabajo() {
    const el = document.getElementById('ap-tr-fecha');
    if (el && _mapaAp) el.value = _mapaAp.trabajo.fecha || '';
}

function pintadoRecetaColor(color) {
    if (!_mapaAp) return;
    _mapaAp.actualizarReceta(_mapaAp.recetaActiva, { color });
    _apRenderRecetas();
    if (_mapaAp.herramienta !== 'navegar') pintadoHerramienta(_mapaAp.herramienta);
    _apActualizarCartel();
}

/** Lee los productos marcados y sus dosis del formulario */
function pintadoRecetaProductos() {
    if (!_mapaAp) return;
    const form = document.querySelector('#ap-receta-editor .ap-receta-form');
    if (!form) return;
    const productos = [];
    form.querySelectorAll('input[data-prod]').forEach(chk => {
        const dosis = form.querySelector(`input[data-dosis="${CSS.escape(chk.dataset.prod)}"]`);
        dosis.disabled = !chk.checked;
        chk.closest('.ap-receta-prod').classList.toggle('fuera', !chk.checked);
        if (chk.checked) productos.push({ id: chk.dataset.prod, dosis: dosis.value === '' ? null : parseFloat(dosis.value) });
    });
    _mapaAp.actualizarReceta(_mapaAp.recetaActiva, { productos });
    const r = _mapaAp.receta(_mapaAp.recetaActiva);
    const mezcla = document.querySelector('#ap-receta-editor .ap-receta-mezcla');
    if (mezcla) mezcla.innerHTML = _apTextoMezcla(r);
    const chip = document.querySelector(`#pintado-toolbar [data-id="${CSS.escape(r.id)}"] .ap-receta-chip-info`);
    if (chip) chip.textContent = `${productos.length} prod.`;
}

function pintadoQuitarReceta() {
    if (!_mapaAp) return;
    const r = _mapaAp.receta(_mapaAp.recetaActiva);
    const pintadas = _mapaAp.formas.filter(f => f.receta === r.id).length;
    if (!confirm(`¿Quitar "${r.nombre}"${pintadas ? ` y sus ${pintadas} área(s) pintadas` : ''}?\nSe puede recuperar con Deshacer.`)) return;
    _mapaAp.eliminarReceta(r.id);
    _apEditorAbierto = false;
    _apRenderRecetas();
    _apActualizarCartel();
}

// ── Trabajo: fecha, máquina y chofer de cada área ────────────────────────────
// Como la receta: se elige arriba y cada área que se pinta lo toma. En la
// ventanita de un área se puede corregir con "Poner fecha, máquina y chofer actuales".

let _apMaquinas = [];               // catálogo activo: [{ id, identificador, marca, modelo, tipo_propiedad, proveedor, choferes }]
const _apChoferesLocales = {};      // choferes agregados para máquinas escritas a mano (no van al catálogo)

async function _apCargarMaquinas() {
    try {
        const res = await fetch('/api/tractores-gestion/catalogo');
        if (!res.ok) return;
        const { data } = await res.json();
        _apMaquinas = (data || []).filter(t => (t.estado_general || 'ACTIVO') === 'ACTIVO');
    } catch (_) { _apMaquinas = []; }
}

const _apEtiquetaMaquina = (t) => [t.identificador, [t.marca, t.modelo].filter(Boolean).join(' ')].filter(Boolean).join(' · ');

function _apRenderTrabajo() {
    const cont = document.getElementById('ap-trabajo');
    if (!cont || !_mapaAp) return;
    const t = _mapaAp.trabajo;
    const otra = !t.maquina_id && !!t.maquina;
    cont.innerHTML = `
        <div class="ap-trabajo-fila">
            <span class="ap-trabajo-titulo"><i class="fas fa-tractor"></i> Trabajo</span>
            <label>Fecha<input type="date" id="ap-tr-fecha" value="${_escDA(t.fecha || '')}" onchange="pintadoTrabajo()"></label>
            <label>Máquina
                <select id="ap-tr-maquina" onchange="pintadoTrabajoMaquina()">
                    <option value="">— Elegir —</option>
                    ${_apMaquinas.map(m => `<option value="${m.id}" ${String(t.maquina_id) === String(m.id) ? 'selected' : ''}>${_escDA(_apEtiquetaMaquina(m))}${m.tipo_propiedad === 'ALQUILADO' ? ' (alquilada)' : ''}</option>`).join('')}
                    <option value="__otra__" ${otra ? 'selected' : ''}>Otra máquina (escribir)…</option>
                </select>
            </label>
            <label>Chofer
                <select id="ap-tr-chofer" onchange="pintadoTrabajoChofer()"></select>
            </label>
        </div>
        <div class="ap-trabajo-fila ap-trabajo-extra" id="ap-tr-otra" ${otra ? '' : 'hidden'}>
            <label>Máquina<input type="text" id="ap-tr-otra-nombre" maxlength="80" placeholder="Ej: Dron DJI T40, Pulverizadora Jacto" value="${otra ? _escDA(t.maquina) : ''}" oninput="pintadoTrabajo(); _apRenderChoferes()"></label>
            <label>Es
                <select id="ap-tr-otra-prop" onchange="pintadoTrabajo()">
                    <option value="PROPIO" ${t.propiedad !== 'ALQUILADO' ? 'selected' : ''}>Propia</option>
                    <option value="ALQUILADO" ${t.propiedad === 'ALQUILADO' ? 'selected' : ''}>Alquilada</option>
                </select>
            </label>
            <label>Dueño (si es alquilada)<input type="text" id="ap-tr-otra-prov" maxlength="100" value="${otra ? _escDA(t.proveedor || '') : ''}" oninput="pintadoTrabajo()"></label>
        </div>
        <div class="ap-trabajo-fila ap-trabajo-extra" id="ap-tr-nuevo-chofer" hidden>
            <label>Nombre del chofer<input type="text" id="ap-tr-chofer-nuevo" maxlength="120" placeholder="Nombre y apellido"
                onkeydown="if (event.key === 'Enter') { event.preventDefault(); pintadoAgregarChofer(); }"></label>
            <button type="button" class="ap-receta-btn" onclick="pintadoAgregarChofer()"><i class="fas fa-user-plus"></i> Agregar</button>
            <button type="button" class="ap-receta-btn" onclick="_apOcultarNuevoChofer()">Cancelar</button>
        </div>
        <div id="ap-trabajo-resumen" class="ap-trabajo-resumen"></div>`;
    _apRenderChoferes();
}

/** Choferes de la máquina elegida (catálogo o agregados a mano) */
function _apChoferesDe(t) {
    if (t.maquina_id) {
        const m = _apMaquinas.find(x => String(x.id) === String(t.maquina_id));
        return (m && m.choferes) || [];
    }
    return t.maquina ? (_apChoferesLocales[t.maquina.trim().toLowerCase()] || []) : [];
}

function _apRenderChoferes() {
    const sel = document.getElementById('ap-tr-chofer');
    if (!sel || !_mapaAp) return;
    const t = _mapaAp.trabajo;
    const lista = _apChoferesDe(t);
    if (t.chofer && !lista.includes(t.chofer)) lista.push(t.chofer);
    sel.innerHTML = `<option value="">— Elegir —</option>` +
        lista.map(c => `<option ${c === t.chofer ? 'selected' : ''}>${_escDA(c)}</option>`).join('') +
        `<option value="__otro__">＋ Otro chofer…</option>`;
    sel.disabled = !t.maquina_id && !t.maquina;
}

/** Lee la barra y la pasa al mapa: las áreas que se pinten desde ahora la toman */
function pintadoTrabajo() {
    if (!_mapaAp) return;
    const val = (id) => (document.getElementById(id) || {}).value || '';
    const selMaq = val('ap-tr-maquina');
    let maquina = { maquina_id: null, maquina: '', propiedad: '', proveedor: '' };
    if (selMaq === '__otra__') {
        maquina = { maquina_id: null, maquina: val('ap-tr-otra-nombre').trim(), propiedad: val('ap-tr-otra-prop'), proveedor: val('ap-tr-otra-prov').trim() };
    } else if (selMaq) {
        const m = _apMaquinas.find(x => String(x.id) === selMaq);
        if (m) maquina = { maquina_id: m.id, maquina: _apEtiquetaMaquina(m), propiedad: m.tipo_propiedad || 'PROPIO', proveedor: m.proveedor || '' };
    }
    const chofer = val('ap-tr-chofer');
    _mapaAp.setTrabajo({ fecha: val('ap-tr-fecha') || null, ...maquina, chofer: chofer && chofer !== '__otro__' ? chofer : '' });
    _apActualizarCartel();
}

function pintadoTrabajoMaquina() {
    const otra = document.getElementById('ap-tr-maquina').value === '__otra__';
    document.getElementById('ap-tr-otra').hidden = !otra;
    // El chofer elegido era de la máquina anterior
    document.getElementById('ap-tr-chofer').value = '';
    pintadoTrabajo();
    _apRenderChoferes();
    _apOcultarNuevoChofer();
    if (otra) document.getElementById('ap-tr-otra-nombre').focus();
}

function pintadoTrabajoChofer() {
    const sel = document.getElementById('ap-tr-chofer');
    if (sel.value === '__otro__') {
        document.getElementById('ap-tr-nuevo-chofer').hidden = false;
        document.getElementById('ap-tr-chofer-nuevo').focus();
        return;
    }
    _apOcultarNuevoChofer();
    pintadoTrabajo();
}

function _apOcultarNuevoChofer() {
    const caja = document.getElementById('ap-tr-nuevo-chofer');
    if (caja) caja.hidden = true;
    const sel = document.getElementById('ap-tr-chofer');
    if (sel && sel.value === '__otro__') sel.value = (_mapaAp && _mapaAp.trabajo.chofer) || '';
}

/** Chofer nuevo: si la máquina es del catálogo queda guardado allí para la próxima vez */
async function pintadoAgregarChofer() {
    if (!_mapaAp) return;
    const input = document.getElementById('ap-tr-chofer-nuevo');
    const nombre = (input.value || '').replace(/\s+/g, ' ').trim();
    if (!nombre) { input.focus(); return; }
    const t = _mapaAp.trabajo;
    if (t.maquina_id) {
        const m = _apMaquinas.find(x => String(x.id) === String(t.maquina_id));
        try {
            const res = await fetch(`/api/tractores-gestion/catalogo/${t.maquina_id}/choferes`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre })
            });
            const data = await res.json();
            if (data.success && m) m.choferes = data.data.choferes || [...(m.choferes || []), nombre];
            else if (m) m.choferes = [...(m.choferes || []), nombre];
        } catch (_) { if (m) m.choferes = [...(m.choferes || []), nombre]; }
    } else if (t.maquina) {
        const k = t.maquina.trim().toLowerCase();
        _apChoferesLocales[k] = [...(_apChoferesLocales[k] || []), nombre];
    }
    _mapaAp.setTrabajo({ chofer: nombre });
    input.value = '';
    document.getElementById('ap-tr-nuevo-chofer').hidden = true;
    _apRenderChoferes();
    _apActualizarCartel();
    if (window.showToast) window.showToast(`Chofer ${nombre} agregado`, 'success');
}

/** "Tractor-01: 45.0 ha · Dron (alquilada): 12.3 ha" y los campos de la cabecera */
function _apActualizarTrabajoResumen(resumen) {
    if (!_mapaAp) return;
    const porMaquina = resumen.descargo.porMaquina || {};
    const grupos = Object.keys(porMaquina).map(k => {
        const f = _mapaAp.formas.find(x => MapaAplicacion.claveMaquina(x) === k);
        const t = (f && f.trabajo) || {};
        return { k, nombre: t.maquina || 'Sin máquina', alquilada: t.propiedad === 'ALQUILADO', ha: porMaquina[k] };
    });
    const el = document.getElementById('ap-trabajo-resumen');
    if (el) {
        const conMaquina = grupos.filter(g => g.k);
        el.innerHTML = conMaquina.length
            ? '<i class="fas fa-chart-bar"></i> ' + grupos.map(g => `<span class="${g.k ? '' : 'ap-sin-maquina'}"><strong>${_escDA(g.nombre)}</strong>${g.alquilada ? ' (alquilada)' : ''}: ${g.ha.toFixed(2)} ha</span>`).join(' · ')
            : '';
    }

    // Cabecera del descargo: se completa sola con lo que dicen las áreas
    const conTrabajo = _mapaAp.formas.map(f => f.trabajo).filter(Boolean);
    if (!conTrabajo.length) return;
    const unicos = (l) => [...new Set(l.filter(Boolean))];
    const maq = document.getElementById('da-maquinaria');
    const ops = document.getElementById('da-operadores');
    const fecha = document.getElementById('da-fecha');
    const maquinas = unicos(conTrabajo.map(t => (t.maquina || '') && t.maquina + (t.propiedad === 'ALQUILADO' ? ` (alquilada${t.proveedor ? ': ' + t.proveedor : ''})` : '')));
    const choferes = unicos(conTrabajo.map(t => t.chofer));
    const fechas = unicos(conTrabajo.map(t => t.fecha)).sort();
    if (maq && maquinas.length) maq.value = maquinas.join(', ');
    if (ops && choferes.length) ops.value = choferes.join(', ');
    if (fecha && fechas.length) fecha.value = fechas[0];   // la aplicación empezó el primer día
}

// ── Herramientas ─────────────────────────────────────────────────────────────

function _apRenderHerramientas() {
    const barra = document.getElementById('ap-herramientas');
    if (!barra) return;
    barra.innerHTML = _AP_HERRAMIENTAS.filter(h => !h.oculto).map(h => `
        <button type="button" class="ap-herr" data-herr="${h.id}" title="${h.ayuda}" onclick="pintadoHerramienta('${h.id}')">
            <i class="fas ${h.icono}"></i><span>${h.texto}</span>
        </button>`).join('') + `
        <span class="ap-sep"></span>
        <button type="button" class="ap-herr ap-toggle" id="ap-iman" aria-pressed="true" onclick="pintadoToggleIman()"
            title="Imán: al dibujar cerca del borde o de una esquina de un lote, el punto se pega a ese borde">
            <i class="fas fa-magnet"></i><span>Imán</span></button>
        <button type="button" class="ap-herr ap-toggle" id="ap-limitar" aria-pressed="true" onclick="pintadoToggleLimitar()"
            title="Limitar al lote: lo que se dibuje fuera del lote se corta en su borde">
            <i class="fas fa-crop-alt"></i><span>Al lote</span></button>
        <span class="ap-sep"></span>
        <button type="button" class="ap-herr" title="Deshacer" onclick="pintadoDeshacer()"><i class="fas fa-undo"></i><span>Deshacer</span></button>
        <button type="button" class="ap-herr" title="Rehacer" onclick="pintadoRehacer()"><i class="fas fa-redo"></i><span>Rehacer</span></button>
        <button type="button" class="ap-herr ap-herr-peligro" title="Borrar lo pintado" onclick="pintadoLimpiarTodo()"><i class="fas fa-trash-alt"></i><span>Limpiar</span></button>`;
}

function pintadoHerramienta(id) {
    if (!_mapaAp) return;
    _mapaAp.setAnchoFranja(document.getElementById('pintado-ancho')?.value);
    _mapaAp.setHerramienta(id);
    const boton = id === 'dividir' ? 'partir' : id;   // "partes iguales" es parte de Partir lote
    document.querySelectorAll('#ap-herramientas .ap-herr[data-herr]').forEach(b => b.classList.toggle('activo', b.dataset.herr === boton));
    const campoAncho = document.getElementById('pintado-ancho-grupo');
    if (campoAncho) campoAncho.classList.toggle('ap-resaltado', id === 'pincel');
    _apActualizarCartel();
}

function _apActualizarCartel() {
    const cartel = document.getElementById('pintado-cartel');
    if (!cartel || !_mapaAp) return;
    const h = _AP_HERRAMIENTAS.find(x => x.id === _mapaAp.herramienta) || _AP_HERRAMIENTAS[0];
    const r = _mapaAp.receta(_mapaAp.recetaActiva) || { nombre: '', color: '#16a34a' };
    const pinta = ['poligono', 'rectangulo', 'pincel', 'lote', 'pedazo'].includes(h.id);
    // Partir lote: además de la línea, partes iguales de un toque y quitar los cortes
    const partir = ['partir', 'dividir'].includes(h.id);
    const n = _mapaAp.partesIguales;
    const botonesPartir = partir ? `
        <span class="ap-partir-acciones" role="group" aria-label="Dividir en partes iguales">
            <span>Partes iguales:</span>
            ${[2, 3, 4].map(k => `<button type="button" class="ap-partir-btn ${h.id === 'dividir' && n === k ? 'activo' : ''}" onclick="pintadoDividir(${k})" aria-pressed="${h.id === 'dividir' && n === k}">${k === 2 ? 'Mitad' : k === 4 ? 'Cuartos' : 'Tercios'}</button>`).join('')}
            ${_mapaAp.cortes.length ? `<button type="button" class="ap-partir-btn ap-partir-quitar" onclick="pintadoQuitarCortes()"><i class="fas fa-times"></i> Quitar cortes</button>` : ''}
        </span>` : '';
    // Un solo bloque de texto: el cartel es flex y cada nodo suelto quedaría en su propia columna
    cartel.innerHTML = `<i class="fas ${h.icono}"></i><span><strong>${h.texto}:</strong> ${h.ayuda}` +
        (pinta ? ` · <span class="pintado-dot" style="background:${r.color};vertical-align:middle"></span> se pinta con <strong>${_escDA(r.nombre)}</strong>` +
            _apTextoTrabajo(_mapaAp.trabajo) : '') + botonesPartir + '</span>';
    cartel.classList.toggle('activo', pinta || partir);
}

/** Partir lote en partes iguales: el próximo pedazo que se toque se divide en n */
function pintadoDividir(n) {
    if (!_mapaAp) return;
    _mapaAp.partesIguales = n;
    pintadoHerramienta('dividir');
}

function pintadoQuitarCortes() {
    if (!_mapaAp) return;
    _mapaAp.quitarCortes();
    _apActualizarCartel();
}

function _apTextoTrabajo(t) {
    const partes = [t.fecha && t.fecha.split('-').reverse().join('/'), t.maquina, t.chofer].filter(Boolean);
    return partes.length ? ' · ' + partes.map(_escDA).join(' · ') : ' · <em>sin máquina ni chofer</em>';
}

function pintadoDeshacer() { if (_mapaAp) { _mapaAp.deshacer(); _apRenderRecetas(); } }
function pintadoRehacer() { if (_mapaAp) { _mapaAp.rehacer(); _apRenderRecetas(); } }
function pintadoLimpiarTodo() {
    if (!_mapaAp) return;
    if (!_mapaAp.formas.length) {
        if (window.showToast) window.showToast('No hay nada pintado para borrar', 'info');
        return;
    }
    _apAbrirModalLimpiar();
}

function pintadoToggleIman() {
    if (!_mapaAp) return;
    _mapaAp.setIman(!_mapaAp.iman);
    _apSincronizarInterruptores();
}
function pintadoToggleLimitar() {
    if (!_mapaAp) return;
    _mapaAp.setLimitarALotes(!_mapaAp.limitarALotes);
    _apSincronizarInterruptores();
}
function _apSincronizarInterruptores() {
    const iman = document.getElementById('ap-iman');
    const limitar = document.getElementById('ap-limitar');
    if (iman && _mapaAp) { iman.setAttribute('aria-pressed', String(_mapaAp.iman)); iman.classList.toggle('encendido', _mapaAp.iman); }
    if (limitar && _mapaAp) { limitar.setAttribute('aria-pressed', String(_mapaAp.limitarALotes)); limitar.classList.toggle('encendido', _mapaAp.limitarALotes); }
}

/** Ventana para borrar todo lo pintado o solo lo de una receta */
function _apAbrirModalLimpiar() {
    let modal = document.getElementById('ap-modal-limpiar');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'ap-modal-limpiar';
        modal.className = 'ap-modal-fondo';
        modal.addEventListener('click', (e) => { if (e.target === modal) _apCerrarModalLimpiar(); });
        document.body.appendChild(modal);
    }
    const r = _mapaAp.resumen(true);
    const nAreas = _mapaAp.formas.length;
    const opcionesReceta = _mapaAp.recetas.length < 2 ? '' : _mapaAp.recetas
        .filter(x => (r.porReceta[x.id] || 0) > 0)
        .map(x => `
            <label class="ap-modal-opcion">
                <input type="radio" name="ap-limpiar" value="${_escDA(x.id)}">
                <span class="pintado-dot" style="background:${x.color}"></span>
                <span>Solo <strong>${_escDA(x.nombre)}</strong></span>
                <span class="ap-modal-ha">${(r.porReceta[x.id] || 0).toFixed(2)} ha</span>
            </label>`).join('');
    modal.innerHTML = `
        <div class="ap-modal" role="dialog" aria-modal="true" aria-labelledby="ap-modal-titulo">
            <h3 id="ap-modal-titulo"><i class="fas fa-trash-alt"></i> Borrar lo pintado</h3>
            <p class="ap-modal-texto">Hay <strong>${nAreas} área${nAreas === 1 ? '' : 's'}</strong> pintada${nAreas === 1 ? '' : 's'} (${r.totalHa.toFixed(2)} ha). ¿Qué quieres borrar?</p>
            <div class="ap-modal-opciones">
                <label class="ap-modal-opcion">
                    <input type="radio" name="ap-limpiar" value="__todo__" checked>
                    <span class="pintado-dot" style="background:#64748b"></span>
                    <span><strong>Todo</strong> lo pintado</span>
                    <span class="ap-modal-ha">${r.totalHa.toFixed(2)} ha</span>
                </label>
                ${opcionesReceta}
            </div>
            <p class="ap-modal-nota"><i class="fas fa-undo"></i> Las recetas quedan. Si te equivocas, lo recuperas con <strong>Deshacer</strong>.</p>
            <div class="ap-modal-botones">
                <button type="button" class="btn-secondary" onclick="_apCerrarModalLimpiar()">Cancelar</button>
                <button type="button" class="ap-modal-borrar" onclick="_apConfirmarLimpiar()"><i class="fas fa-trash-alt"></i> Borrar</button>
            </div>
        </div>`;
    modal.hidden = false;
    modal.querySelector('.ap-modal-borrar').focus();
    document.addEventListener('keydown', _apEscModal);
}

function _apEscModal(e) { if (e.key === 'Escape') _apCerrarModalLimpiar(); }

function _apCerrarModalLimpiar() {
    const modal = document.getElementById('ap-modal-limpiar');
    if (modal) modal.hidden = true;
    document.removeEventListener('keydown', _apEscModal);
}

function _apConfirmarLimpiar() {
    const elegido = document.querySelector('input[name="ap-limpiar"]:checked');
    if (!elegido || !_mapaAp) return _apCerrarModalLimpiar();
    if (elegido.value === '__todo__') _mapaAp.limpiarTodo();
    else _mapaAp.limpiarReceta(elegido.value);
    _apCerrarModalLimpiar();
    if (window.showToast) window.showToast('Borrado. Puedes recuperarlo con Deshacer', 'success');
}
function pintadoCambioAncho(valor) { if (_mapaAp) _mapaAp.setAnchoFranja(valor); }

// ── Resumen: hectáreas, panel de lotes y tabla de consumo ─────────────────────

function _pintadoActualizarResumen(resumen) {
    if (!resumen) return;
    const d = resumen.descargo;
    document.getElementById('pintado-area-total').textContent = d.totalHa.toFixed(2);
    const campoArea = document.getElementById('da-area');
    if (campoArea) campoArea.value = d.totalHa.toFixed(2);

    // Lotes aplicados se completa solo con los lotes que tocó lo pintado
    const campoLotes = document.getElementById('da-lotes');
    if (campoLotes) campoLotes.value = resumen.porLote.length ? resumen.porLote.map(l => l.nombre).join(', ') : '';

    const fuera = document.getElementById('pintado-fuera');
    if (fuera) {
        fuera.hidden = !(resumen.fueraHa > 0.01);
        fuera.innerHTML = `<i class="fas fa-exclamation-triangle"></i> ${resumen.fueraHa.toFixed(2)} ha pintadas fuera de los lotes no se cuentan`;
    }
    // Dos recetas en el mismo lugar: puede ser una segunda pasada; solo se avisa
    const solape = document.getElementById('pintado-solape');
    if (solape) {
        solape.hidden = !(d.solapeHa > 0.05);
        solape.innerHTML = `<i class="fas fa-layer-group"></i> ${d.solapeHa.toFixed(2)} ha tienen dos recetas encima. Si fue una segunda pasada está bien; si no, recorta una de las dos.`;
    }

    document.querySelectorAll('[data-receta-ha]').forEach(el => {
        el.textContent = (d.haReceta[el.dataset.recetaHa] || 0).toFixed(2) + ' ha';
    });
    _apActualizarCaldo(resumen);
    _apActualizarTrabajoResumen(resumen);

    document.querySelectorAll('#tabla-da-productos tr').forEach(tr => {
        const p = d.porProducto[tr.dataset.pid] || { ha: 0, teorico: 0, dosisReceta: null };
        tr.dataset.area = p.ha;
        tr.dataset.teorico = p.teorico;
        tr.dataset.dosisReceta = p.dosisReceta ?? '';
        tr.dataset.hayMapa = d.totalHa > 0 ? '1' : '';
        tr.querySelector('.producto-area').textContent = p.ha.toFixed(2);
        const varias = (p.recetas || []).length > 1;
        tr.querySelector('.producto-dosis-receta').textContent = p.dosisReceta != null ? _daNum(p.dosisReceta, 3) + (varias ? ' (prom.)' : '') : '—';
        tr.querySelector('.producto-dosis-receta').title = varias
            ? 'Promedio ponderado: ' + p.recetas.map(x => `${(_mapaAp.receta(x.id) || {}).nombre}: ${x.dosis}/ha en ${x.ha.toFixed(2)} ha`).join(' · ')
            : '';
        tr.querySelector('.producto-teorico').textContent = p.ha > 0 ? `teórico ${_daNum(p.teorico)}` : '—';
        descargoRecalcularFila(tr);
    });

    // Mientras se escribe una hectárea no se rearma el panel (perdería el foco)
    const panel = document.getElementById('pintado-lotes-panel-cuerpo');
    if (panel && panel.contains(document.activeElement)) _apActualizarTotalesLotes(d);
    else _pintadoRenderPanelLotes(resumen);

    const deshacer = document.querySelector('#ap-herramientas [onclick="pintadoDeshacer()"]');
    const rehacer = document.querySelector('#ap-herramientas [onclick="pintadoRehacer()"]');
    if (deshacer && _mapaAp) deshacer.disabled = !_mapaAp.puedeDeshacer();
    if (rehacer && _mapaAp) rehacer.disabled = !_mapaAp.puedeRehacer();
}

/**
 * Panel lateral: cada lote de la orden con las ha por receta, que se pueden
 * corregir a mano (como en el papel); los lotes fuera de la orden, aparte.
 */
function _pintadoRenderPanelLotes(resumen) {
    const cont = document.getElementById('pintado-lotes-panel-cuerpo');
    if (!cont || !_mapaAp) return;
    const d = resumen.descargo;
    const aplicado = new Map((d.porLote || []).map(l => [l.id, l]));
    const deLaOrden = _pintadoLotesCache.filter(l => l.deLaOrden);
    const extra = (d.porLote || []).filter(l => !deLaOrden.some(o => o.id === l.id));

    const fila = (lote, a, fuera) => {
        const ha = a ? a.haEfectiva : 0;
        const pct = lote.ha > 0 ? Math.min(100, Math.round(ha / lote.ha * 100)) : (ha > 0 ? 100 : 0);
        const recetas = a ? a.recetas.map(rid => {
            const r = _mapaAp.receta(rid) || { nombre: '?', color: '#64748b' };
            const escrita = _mapaAp.haDeclaradas[`${lote.id}|${rid}`] != null;
            return `
                <div class="ap-lote-receta">
                    <span class="pintado-dot" style="background:${r.color}"></span>
                    <span class="ap-lr-nom" title="${_escDA(r.nombre)}">${_escDA(r.nombre)}</span>
                    <input type="number" min="0" step="0.01" inputmode="decimal" class="${escrita ? 'escrita' : ''}"
                        value="${_daNum(a.haPorRecetaEfectiva[rid])}" data-lote="${_escDA(lote.id)}" data-receta="${_escDA(rid)}"
                        aria-label="Hectáreas de ${_escDA(r.nombre)} en ${_escDA(lote.nombre)}"
                        oninput="pintadoHaLote(this)" onchange="_pintadoRenderPanelLotes(_mapaAp.resumen(true))">
                    <span class="ap-lr-dib" title="Lo dibujado en el mapa">dib. ${a.haPorReceta[rid].toFixed(2)}</span>
                    <button type="button" class="ap-lr-reset" ${escrita ? '' : 'hidden'} title="Volver a lo dibujado"
                        onclick="pintadoHaLoteReset('${_escDA(lote.id)}', '${_escDA(rid)}')"><i class="fas fa-undo"></i></button>
                </div>`;
        }).join('') : '';
        return `
            <div class="ap-lote ${ha > 0 ? 'con-aplicacion' : ''} ${fuera ? 'fuera-orden' : ''}">
                <div class="ap-lote-cab">
                    <strong>${_escDA(lote.nombre)}</strong>
                    <span data-lote-total="${_escDA(lote.id)}">${ha.toFixed(2)}${lote.ha ? ' / ' + lote.ha.toFixed(2) : ''} ha</span>
                </div>
                <div class="ap-barra"><div style="width:${pct}%"></div></div>
                ${recetas}
            </div>`;
    };

    let html = deLaOrden.length
        ? deLaOrden.map(l => fila(l, aplicado.get(l.id), false)).join('')
        : '<p class="ap-vacio">La orden no tiene lotes vinculados al mapa: pinta directamente sobre los lotes.</p>';
    if (extra.length) {
        html += '<div class="pintado-lotes-subtitulo">Fuera de la orden</div>' +
            extra.map(l => fila({ id: l.id, nombre: l.nombre, ha: l.haLote }, l, true)).join('');
    }
    cont.innerHTML = html;
}

/** Al escribir: solo se actualizan los totales de cada lote, sin rearmar el panel */
function _apActualizarTotalesLotes(d) {
    (d.porLote || []).forEach(l => {
        const el = document.querySelector(`[data-lote-total="${CSS.escape(String(l.id))}"]`);
        if (el) el.textContent = `${l.haEfectiva.toFixed(2)}${l.haLote ? ' / ' + l.haLote.toFixed(2) : ''} ha`;
    });
}

function pintadoHaLote(input) {
    if (!_mapaAp) return;
    input.classList.add('escrita');
    const reset = input.parentElement.querySelector('.ap-lr-reset');
    if (reset) reset.hidden = false;
    _mapaAp.setHaDeclarada(input.dataset.lote, input.dataset.receta, input.value === '' ? null : input.value);
}

function pintadoHaLoteReset(loteId, recetaId) {
    if (!_mapaAp) return;
    _mapaAp.setHaDeclarada(loteId, recetaId, null);
    _pintadoRenderPanelLotes(_mapaAp.resumen(true));
}

/**
 * Lo que vuelve a bodega: el sugerido es salió − teórico; un resto chico
 * (fondo de tanque, < 2 % de lo que salió) se toma como aplicado.
 */
function _descargoSugerido(tr) {
    if (!tr.dataset.hayMapa) return null;
    const salio = parseFloat(tr.dataset.despachado) || 0;
    const teorico = parseFloat(tr.dataset.teorico) || 0;
    const resto = salio - teorico;
    const umbral = salio >= 10 ? Math.max(0.5, salio * 0.02) : salio * 0.02;
    if (resto <= umbral) return 0;
    return Math.round(resto * 100) / 100;
}

function descargoDevuelveEditado(input) {
    const tr = input.closest('tr');
    // Escrito a mano (vacío = 0): ya no se rellena solo; 'sugerido' lo devuelve al cálculo
    tr.dataset.manual = '1';
    descargoRecalcularFila(tr);
}

function descargoUsarSugerido(btn) {
    const tr = btn.closest('tr');
    const s = _descargoSugerido(tr);
    tr.querySelector('.producto-devuelve').value = s ? _daNum(s) : '';
    tr.dataset.manual = '';
    descargoRecalcularFila(tr);
}

/** Aplicado = salió − vuelve; dosis real = aplicado ÷ ha, comparada con la receta */
function descargoRecalcularFila(tr) {
    if (!tr) return;
    const salio = parseFloat(tr.dataset.despachado) || 0;
    const input = tr.querySelector('.producto-devuelve');
    const sugerido = _descargoSugerido(tr);
    if (!tr.dataset.manual) input.value = sugerido ? _daNum(sugerido) : '';

    const devuelve = parseFloat(input.value) || 0;
    const aplicado = Math.round((salio - devuelve) * 100) / 100;
    tr.querySelector('.producto-aplicado').textContent = _daNum(Math.max(0, aplicado));

    const btnSug = tr.querySelector('.da-sugerido');
    const difiere = tr.dataset.manual && sugerido != null && Math.abs((sugerido || 0) - devuelve) > 0.005;
    btnSug.hidden = !difiere;
    if (difiere) btnSug.textContent = `sugerido: ${_daNum(sugerido)}`;

    const ha = parseFloat(tr.dataset.area) || 0;
    const dosisReceta = parseFloat(tr.dataset.dosisReceta);
    const celdaReal = tr.querySelector('.producto-dosis-real');
    if (ha > 0 && aplicado > 0) {
        const real = aplicado / ha;
        let html = _escDA(_daNum(real, 1));
        if (dosisReceta > 0) {
            const desvio = (real / dosisReceta - 1) * 100;
            const fuera = Math.abs(desvio) > 10;
            html += ` <span class="da-desvio ${fuera ? 'alerta' : 'ok'}" title="${fuera
                ? `La dosis real quedó ${Math.abs(desvio).toFixed(0)} % ${desvio > 0 ? 'sobre' : 'bajo'} la receta: revisa las hectáreas o lo que vuelve`
                : 'Dentro de ±10 % de la receta'}">${desvio > 0 ? '+' : ''}${desvio.toFixed(1)} %</span>`;
            tr.classList.toggle('fila-desvio', fuera);
        } else tr.classList.remove('fila-desvio');
        celdaReal.innerHTML = html;
    } else {
        celdaReal.textContent = aplicado > 0 && !tr.dataset.hayMapa ? 'sin mapa' : '—';
        tr.classList.remove('fila-desvio');
    }

    const excede = devuelve - salio > 0.005 || devuelve < 0;
    tr.classList.toggle('fila-excede-despacho', excede);
    input.style.borderColor = excede ? '#dc2626' : '';
    _descargoActualizarAvisoExceso();
}

/** Banner arriba de la tabla: aparece si algo vuelve más de lo que salió */
function _descargoActualizarAvisoExceso() {
    const aviso = document.getElementById('descargo-aviso-exceso');
    if (!aviso) return;
    const hayExceso = document.querySelector('#tabla-da-productos tr.fila-excede-despacho') !== null;
    aviso.style.display = hayExceso ? 'flex' : 'none';
}

function descargoSetTime(inputId) {
    const now = new Date();
    const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    document.getElementById(inputId).value = timeStr;
}

function descargoDictar(inputId) {
    if (!('webkitSpeechRecognition' in window)) {
        alert("Tu navegador no soporta dictado por voz (Usa Chrome o Edge).");
        return;
    }
    const recognition = new webkitSpeechRecognition();
    recognition.lang = 'es-ES';
    recognition.start();

    recognition.onresult = function(event) {
        document.getElementById(inputId).value += ' ' + event.results[0][0].transcript;
    };
}

async function descargoGuardar(esBorrador) {
    if (!currentNsForDescargo) return;

    if (document.querySelector('#tabla-da-productos tr.fila-excede-despacho')) {
        alert('Lo que vuelve a bodega no puede ser mayor que lo que salió. Corrige la fila marcada en rojo.');
        return;
    }
    if (!esBorrador) {
        const totalHa = parseFloat(document.getElementById('da-area').value) || 0;
        if (!totalHa && !confirm('No marcaste en el mapa dónde se aplicó: no se podrá calcular la dosis real.\n\n¿Enviar de todas formas?')) return;
        const desvios = [...document.querySelectorAll('#tabla-da-productos tr.fila-desvio')].map(tr => '• ' + tr.dataset.nombre);
        if (desvios.length && !confirm(
            'La dosis real se aleja más de 10 % de la receta en:\n' + desvios.join('\n') +
            '\n\nRevisa las hectáreas por lote o lo que vuelve a bodega. ¿Enviar de todas formas?')) return;
    }

    // Productos: aplicado = lo que salió − lo que vuelve a bodega (no área × dosis).
    // El mapa completo (recetas, áreas, ha por lote) va aparte en mapa_aplicacion.
    const productos = Array.from(document.querySelectorAll('#tabla-da-productos tr')).map(tr => {
        const despachado = parseFloat(tr.dataset.despachado) || 0;
        const areaHa = Math.round((parseFloat(tr.dataset.area) || 0) * 10000) / 10000;
        const devuelve = Math.round((parseFloat(tr.querySelector('.producto-devuelve').value) || 0) * 100) / 100;
        const aplicado = Math.max(0, Math.round((despachado - devuelve) * 100) / 100);
        return {
            nombre: tr.dataset.nombre,
            producto_id: tr.dataset.productoId,
            unidad: tr.dataset.unidad || null,
            cantidad_despachada: despachado,
            cantidad_aplicada: aplicado,
            cantidad_devuelta: devuelve,
            dosis_real: areaHa > 0 ? Math.round(aplicado / areaHa * 1000) / 1000 : null,
            area_pintada_ha: areaHa || null,
            pintado_geojson: null
        };
    });
    const mapaAplicacion = _mapaAp ? _mapaAp.exportar() : null;
    const recetaPrincipal = mapaAplicacion && mapaAplicacion.recetas[0];

    const body = {
        orden_aplicacion_id: currentNsForDescargo.orden_id,
        fecha_aplicacion: document.getElementById('da-fecha').value,
        hora_inicio: document.getElementById('da-hora-inicio').value,
        hora_fin: document.getElementById('da-hora-fin').value,
        lotes_aplicados: document.getElementById('da-lotes').value,
        area_aplicada: parseFloat(document.getElementById('da-area').value),
        maquinaria_utilizada: document.getElementById('da-maquinaria').value,
        operadores_campo: document.getElementById('da-operadores').value,
        boquilla: document.getElementById('da-boquilla').value,
        caudal_lt_ha: parseFloat(document.getElementById('da-caudal').value) || (recetaPrincipal && parseFloat(recetaPrincipal.caudal)) || null,
        tiempo_humedad: document.getElementById('da-tiempo-humedad').value,
        incidencias: document.getElementById('da-incidencias').value,
        observaciones: document.getElementById('da-observaciones').value,
        comentario_tecnico: (document.getElementById('da-comentario-tecnico') || {}).value || '',
        productos_aplicados: productos,
        mapa_aplicacion: mapaAplicacion && mapaAplicacion.formas.length ? mapaAplicacion : null
    };

    try {
        const ordenId = document.getElementById('origen-ns-select').value;
        const res = await fetch(`/api/descargos/desde-orden/${ordenId}`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(body)
        });
        
        const data = await res.json();
        if (data.success) {
            if (esBorrador) {
                await avisoProceso({
                    doc: 'DES', titulo: 'Borrador guardado', tipo: 'info',
                    numero: (data.data && data.data.numero_da) || '',
                    texto: 'El descargo quedó guardado sin enviar. Puedes seguir completándolo y enviarlo cuando termines.'
                });
                return;
            }

            // Registrar lo envía a Mayerly para su OK. El técnico nunca lo valida:
            // si quedó producto sin aplicar, el backend genera sola la Devolución.
            const resReg = await fetch(`/api/descargos/${data.data.id}/registrar`, { method: 'POST' });
            const reg = await resReg.json();
            if (!reg.success) {
                alert('El descargo quedó guardado como borrador, pero no se pudo enviar: ' + (reg.error || (reg.errores || []).join(', ')));
                return;
            }

            const tieneSobrantes = productos.some(p => p.cantidad_despachada > p.cantidad_aplicada);
            alert(tieneSobrantes
                ? 'Descargo enviado a Mayerly para su revisión. Como quedó producto sin aplicar, se generó la Devolución: entregue el sobrante en bodega.'
                : 'Descargo enviado a Mayerly para su revisión.');
            navigateTo('descargo-lista');
        } else {
            alert('Error: ' + data.error);
        }
    } catch(e) {
        console.error(e);
        alert('Error conectando al servidor.');
    }
}

function descargoIrADevolucion() {
    // Cerrar modal local
    const el = document.getElementById('modalDevolucionSugerida');
    if (el) {
        const bsModal = bootstrap.Modal.getInstance(el);
        if (bsModal) bsModal.hide();
    }
    // Redirigir a vista nueva-dev (si existe)
    navigateTo('devolucion-nueva');
}

// ─── Ver Detalle: reabre el descargo con su mapa pintado, de solo lectura ─────

let _verDescargoMapa = null;
let _verDescargoInstancia = null;

async function verDescargo(id) {
    try {
        const res = await fetch(`/api/descargos/${id}`);
        const data = await res.json();
        if (!data.success) { alert('No se pudo cargar el descargo: ' + (data.error || '')); return; }
        _renderModalVerDescargo(data.data);
    } catch (e) {
        console.error('Error al cargar descargo:', e);
        alert('Error conectando al servidor.');
    }
}

function _renderModalVerDescargo(d) {
    const anterior = document.getElementById('modal-ver-descargo');
    if (anterior) anterior.remove();

    const productos = d.productos_aplicados || [];
    const filas = productos.map((p, i) => `
        <tr>
            <td><strong>${p.producto_nombre}</strong></td>
            <td style="text-align:center;">${p.area_pintada_ha != null ? Number(p.area_pintada_ha).toFixed(1) : '—'}</td>
            <td style="text-align:center;">${p.dosis_real != null ? Number(p.dosis_real).toFixed(1) : '—'}</td>
            <td style="text-align:center;">${_daNum(p.cantidad_despachada, 1)}</td>
            <td style="text-align:center;font-weight:700;">${_daNum(p.cantidad_aplicada, 1)}</td>
            <td style="text-align:center;color:${p.cantidad_devuelta > 0 ? '#dc2626' : '#94a3b8'};">${_daNum(p.cantidad_devuelta || 0, 1)}</td>
        </tr>
    `).join('');

    const modal = document.createElement('div');
    modal.id = 'modal-ver-descargo';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.6);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;';
    modal.innerHTML = `
        <div style="background:#fff;border-radius:14px;width:100%;max-width:820px;max-height:92vh;overflow-y:auto;">
            <div style="display:flex;justify-content:space-between;align-items:center;padding:18px 22px;border-bottom:1px solid #e2e8f0;">
                <div>
                    <div style="font-weight:700;font-size:1.1rem;">${d.numero_da || 'Descargo'}</div>
                    <div style="font-size:.82rem;color:#64748b;">
                        OA ${d.numero_oa || '—'} · NS ${d.numero_ns || '—'}${d.numero_dev ? ' · DEV ' + d.numero_dev : ''}
                        · ${_formatearFechaDA(d.fecha_aplicacion)}
                    </div>
                </div>
                <button type="button" onclick="document.getElementById('modal-ver-descargo').remove()"
                    style="background:none;border:none;font-size:26px;cursor:pointer;line-height:1;">&times;</button>
            </div>
            <div style="padding:18px 22px;">
                <div style="display:flex;flex-wrap:wrap;gap:16px;font-size:.85rem;margin-bottom:16px;">
                    <div><span style="color:#94a3b8;">Área total</span><br><strong>${d.area_aplicada || 0} ha</strong></div>
                    <div><span style="color:#94a3b8;">Lotes</span><br><strong>${d.lotes_aplicados || '—'}</strong></div>
                    <div><span style="color:#94a3b8;">Maquinaria</span><br><strong>${d.maquinaria_utilizada || '—'}</strong></div>
                    <div><span style="color:#94a3b8;">Boquilla</span><br><strong>${d.boquilla || '—'}</strong></div>
                    <div><span style="color:#94a3b8;">Caudal (Lt/Ha)</span><br><strong>${d.caudal_lt_ha != null ? d.caudal_lt_ha : '—'}</strong></div>
                    <div><span style="color:#94a3b8;">Tiempo/Humedad</span><br><strong>${d.tiempo_humedad || '—'}</strong></div>
                </div>

                <div style="border-radius:10px;overflow:hidden;border:1px solid #e2e8f0;margin-bottom:8px;">
                    <div id="mapa-ver-descargo" style="height:340px;width:100%;background:#e5e7eb;"></div>
                </div>
                <div id="ver-descargo-leyenda" style="display:flex;flex-wrap:wrap;gap:10px;font-size:.78rem;margin-bottom:18px;"></div>

                <table style="width:100%;border-collapse:collapse;font-size:.85rem;">
                    <thead>
                        <tr style="border-bottom:2px solid #e2e8f0;">
                            <th style="text-align:left;padding:8px;">Producto</th>
                            <th style="padding:8px;">Área pintada</th>
                            <th style="padding:8px;">Dosis real</th>
                            <th style="padding:8px;">Despachado</th>
                            <th style="padding:8px;">Aplicado</th>
                            <th style="padding:8px;">Devuelto</th>
                        </tr>
                    </thead>
                    <tbody>${filas}</tbody>
                </table>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    _pintarMapaVerDescargo(productos, d.mapa_aplicacion);
}

async function _pintarMapaVerDescargo(productos, mapaAplicacion) {
    const contenedor = document.getElementById('mapa-ver-descargo');
    if (!contenedor || typeof L === 'undefined') return;

    if (_verDescargoMapa) { _verDescargoMapa.remove(); _verDescargoMapa = null; }
    const mapa = L.map(contenedor, { attributionControl: false, zoomSnap: 0.25 }).setView([-17.7833, -63.1821], 15);
    _verDescargoMapa = mapa;

    let lotesInforme = [];
    try {
        const res = await fetch('/api/mapas/lotes/todos');
        if (res.ok) {
            const { data: lotes } = await res.json();
            lotesInforme = (lotes || []).map(l => {
                const meta = typeof l.metadatos === 'string' ? JSON.parse(l.metadatos || '{}') : (l.metadatos || {});
                return { id: l.id, nombre: l.nombre, ha: parseFloat(meta.area_ha) || 0, coords: (l.coordenadas || []).map(p => [p[1], p[0]]) };
            });
            const puntos = [];
            (lotes || []).forEach((l) => {
                const coords = (l.coordenadas || []).map((p) => [p[1], p[0]]);
                if (!coords.length) return;
                L.polygon(coords, { color: '#475569', weight: 1, opacity: 0.6, fillColor: '#ffffff', fillOpacity: 1 })
                    .bindTooltip(l.nombre, { permanent: true, direction: 'center', className: 'pintado-lote-etiqueta' }).addTo(mapa);
                puntos.push(...coords);
            });
            if (puntos.length) mapa.fitBounds(puntos, { padding: [20, 20], maxZoom: 16 });
        }
    } catch (e) { /* sin lotes de fondo, se muestra igual el pintado */ }

    // Mapa con recetas (mapa_aplicacion v3), formas sueltas del formato anterior
    // (por producto) o el pincel antiguo (lista de trazos); se muestra el que tenga
    const formasAntiguas = [];
    (productos || []).forEach((p) => {
        const g = p.pintado_geojson;
        if (g && g.version === 2 && Array.isArray(g.formas)) formasAntiguas.push(...g.formas);
    });
    const trazos = [];
    (productos || []).forEach((p) => {
        if (Array.isArray(p.pintado_geojson)) trazos.push(...p.pintado_geojson);
    });

    const leyenda = document.getElementById('ver-descargo-leyenda');
    const conMapa = mapaAplicacion && Array.isArray(mapaAplicacion.formas) && mapaAplicacion.formas.length;
    if ((conMapa || formasAntiguas.length) && typeof MapaAplicacion !== 'undefined') {
        const prods = (productos || []).map((p) => ({ id: String(p.producto_id || p.producto_nombre), nombre: p.producto_nombre }));
        const recetasAntiguas = [{ id: 'r1', nombre: 'Área aplicada', color: '#16a34a', productos: [] }];
        _verDescargoInstancia = new MapaAplicacion(mapa, { productos: prods, recetas: recetasAntiguas, soloLectura: true });
        _verDescargoInstancia.cargar(conMapa ? mapaAplicacion : formasAntiguas);
        if (leyenda) {
            // Con los lotes: las ha escritas a mano cuentan, igual que en el PDF
            const inf = MapaAplicacion.informeMapa(turf, conMapa ? mapaAplicacion : formasAntiguas, lotesInforme);
            const d = inf.descargo;
            const nombre = (id) => (prods.find(p => p.id === String(id)) || {}).nombre || id;
            leyenda.innerHTML = _verDescargoInstancia.recetas.map(r => `
                <div style="display:flex;gap:8px;align-items:flex-start;padding:6px 10px;border:1px solid #e2e8f0;border-radius:8px;">
                    <span style="width:12px;height:12px;border-radius:50%;background:${r.color};display:inline-block;margin-top:3px;flex:none;"></span>
                    <span><strong>${_escDA(r.nombre)}</strong> · ${(d.haReceta[r.id] || 0).toFixed(2)} ha${r.caudal ? ` · Q ${_escDA(r.caudal)} L/ha` : ''}
                        ${(r.productos || []).length ? `<br><span style="color:#64748b;">${r.productos.map(p => `${_escDA(nombre(p.id))} ${p.dosis != null ? _escDA(p.dosis) : '—'}`).join(' · ')}</span>` : ''}
                    </span>
                </div>`).join('') + (inf.maquinas.some(m => m.clave) ? `
                <div style="flex-basis:100%;display:flex;flex-wrap:wrap;gap:6px 14px;color:#475569;">
                    <strong style="color:#334155;"><i class="fas fa-tractor"></i> Por máquina:</strong>
                    ${inf.maquinas.map(m => `<span>${_escDA(m.maquina)}${m.propiedad === 'ALQUILADO' ? ' (alquilada' + (m.proveedor ? ': ' + _escDA(m.proveedor) : '') + ')' : ''}: <b>${m.ha.toFixed(2)} ha</b>${m.choferes.length ? ' · ' + m.choferes.map(_escDA).join(', ') : ''}</span>`).join('')}
                </div>` : '');
        }
    } else {
        _verDescargoInstancia = new PintadoMapa(mapa);
        _verDescargoInstancia.cargarTrazos(trazos);
        const porProducto = new Map();
        trazos.forEach((t) => { if (!porProducto.has(t.nombre)) porProducto.set(t.nombre, t.color); });
        if (leyenda) {
            leyenda.innerHTML = Array.from(porProducto.entries()).map(([nombre, color]) => `
                <span style="display:inline-flex;align-items:center;gap:5px;">
                    <span style="width:10px;height:10px;border-radius:50%;background:${color};display:inline-block;"></span>${_escDA(nombre)}
                </span>
            `).join('') || '<span style="color:#94a3b8;">Este descargo no tiene mapa pintado guardado.</span>';
        }
    }

    setTimeout(() => mapa.invalidateSize(), 150);
}

async function descargarPDFDescargo(id) {
    try {
        const formato = await ReportePDF.elegirFormatoHoja();
        if (!formato) return;

        const response = await fetch(`/api/descargos/${id}`);
        const data = await response.json();

        if (data.success) {
            await ReportePDF.generarDescargo(data.data, formato);
        } else {
            alert('Error al obtener datos del descargo: ' + data.error);
        }
    } catch (error) {
        console.error('Error al generar PDF:', error);
        alert('Error conectando al servidor para generar el PDF.');
    }
}

// Attach these to window so navigation.js can see them if strictly scoped
window.loadDescargoLista = loadDescargoLista;
window.loadDescargoNuevo = loadDescargoNuevo;
window.descargoCargarDetalleOrigen = descargoCargarDetalleOrigen;
window.descargoSetTime = descargoSetTime;
window.descargoRecalcularFila = descargoRecalcularFila;
window.descargoDictar = descargoDictar;
window.descargoGuardar = descargoGuardar;
window.descargoIrADevolucion = descargoIrADevolucion;
window.cargarListaDescargos = cargarListaDescargos;
window.descargarPDFDescargo = descargarPDFDescargo;
window.verDescargo = verDescargo;

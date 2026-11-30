/**
 * Módulo de Tareas Fitosanitarias — ERP LaSierra360
 *
 * Vista técnico agrónomo: gestión + resumen diario
 * Vista auxiliar agrónomo: mis tareas + cambio de estado
 */

// ─── Estado global del módulo ────────────────────────────────────────────────

let tareasData = [];
let tareasFiltradas = [];
let misTareasData = [];

const TAREAS_ESTADO_CONFIG = {
    pendiente:   { label: 'Pendiente',   color: '#94a3b8', bg: 'rgba(148,163,184,.12)', icon: 'fa-clock' },
    en_proceso:  { label: 'En proceso',  color: '#3b82f6', bg: 'rgba(59,130,246,.12)',  icon: 'fa-spinner' },
    completado:  { label: 'Completado',  color: '#22c55e', bg: 'rgba(34,197,94,.12)',   icon: 'fa-check-circle' },
    retrasado:   { label: 'Retrasado',   color: '#ef4444', bg: 'rgba(239,68,68,.12)',   icon: 'fa-exclamation-circle' },
    cancelado:   { label: 'Cancelado',   color: '#6b7280', bg: 'rgba(107,114,128,.12)', icon: 'fa-ban' },
};

const TAREAS_PRIORIDAD_CONFIG = {
    alta:  { label: 'Alta',  color: '#ef4444', icon: 'fa-arrow-up' },
    media: { label: 'Media', color: '#f59e0b', icon: 'fa-minus' },
    baja:  { label: 'Baja',  color: '#22c55e', icon: 'fa-arrow-down' },
};

const TAREAS_TIPO_LABEL = {
    evaluacion: 'Evaluación',
    aplicacion: 'Aplicación',
    monitoreo:  'Monitoreo',
    otro:       'Otro',
};

// ─── Vista: switcher kanban / lista / mapa ────────────────────────────────────

let tcVistaActual = 'mapa';

function tcSwitchVista(v) {
    if (tcVistaActual !== 'mapa' && v !== 'mapa') detenerTrackingInterval?.();
    tcVistaActual = v;
    ['kanban', 'lista', 'mapa'].forEach(n => {
        const el  = document.getElementById('tc-vista-' + n);
        const tab = document.getElementById('tc-tab-' + n);
        if (el)  el.style.display = (n === v) ? '' : 'none';
        if (tab) tab.classList.toggle('active', n === v);
    });
    if (v === 'mapa')   { setTimeout(() => tareasMapInstance?.invalidateSize(), 50); renderTareasMapa(); }
    if (v === 'kanban') { detenerTrackingInterval?.(); renderTareasKanban(); }
    if (v === 'lista')  { detenerTrackingInterval?.(); renderTareasLista(); }
}

// ─── Render: Kanban ───────────────────────────────────────────────────────────

function renderTareasKanban() {
    const container = document.getElementById('tareas-kanban-container');
    if (!container) return;

    const columnas = [
        { key: 'pendiente',  label: 'Pendiente',  color: '#94a3b8', icon: 'fa-hourglass-half' },
        { key: 'en_proceso', label: 'En proceso', color: '#3b82f6', icon: 'fa-person-digging' },
        { key: 'completado', label: 'Completado', color: '#22c55e', icon: 'fa-circle-check' },
        { key: 'retrasado',  label: 'Retrasado',  color: '#ef4444', icon: 'fa-triangle-exclamation' },
    ];

    const grupos = {};
    columnas.forEach(c => { grupos[c.key] = []; });
    (tareasFiltradas.length ? tareasFiltradas : tareasData).forEach(t => {
        const k = t.estado_visual || t.estado;
        if (grupos[k] !== undefined) grupos[k].push(t);
    });

    container.innerHTML = columnas.map(col => {
        const items = grupos[col.key] || [];
        return `
        <div class="tc-col">
            <div class="tc-col-header" style="color:${col.color};">
                <span style="display:flex;align-items:center;gap:7px;"><i class="fas ${col.icon}"></i> ${col.label}</span>
                <span class="tc-col-count" style="color:${col.color};">${items.length}</span>
            </div>
            <div class="tc-col-body" data-estado="${col.key}"
                 ondragover="tcDragOver(event)" ondragleave="tcDragLeave(event)" ondrop="tcDrop(event, '${col.key}')">
                ${items.length
                    ? items.map(t => renderTareaCard(t)).join('')
                    : `<div style="text-align:center;padding:20px 10px;color:#cbd5e1;font-size:.78rem;"><i class="fas fa-inbox" style="font-size:1.4rem;display:block;margin-bottom:6px;"></i>Sin tareas</div>`
                }
            </div>
        </div>`;
    }).join('');
}

function renderTareaCard(t) {
    const prioConf = TAREAS_PRIORIDAD_CONFIG[t.prioridad] || TAREAS_PRIORIDAD_CONFIG.media;
    const tipoLbl  = TAREAS_TIPO_LABEL[t.tipo] || t.tipo;
    const esRetrasada = (t.estado_visual || t.estado) === 'retrasado';
    const vence = calcVenceClass(t.fecha_limite);
    const iniciales = (t.asignado_a_nombre || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
    const hasGps = t.lat && t.lng;
    const puntosCnt = Array.isArray(t.puntos_gps) ? t.puntos_gps.length : (hasGps ? 1 : 0);

    return `
    <div class="tc-card ${t.prioridad} ${esRetrasada ? 'retrasado-flag' : ''}" onclick="verDetalleTarea(${t.id})"
         draggable="true" ondragstart="tcDragStart(event, ${t.id})" ondragend="tcDragEnd(event)">
        ${hasGps ? '<div class="tc-gps-dot" title="Tiene puntos GPS marcados"></div>' : ''}
        <div class="tc-card-type">${tipoLbl}</div>
        <div class="tc-card-titulo">${escapeT(t.titulo)}</div>
        <div class="tc-card-meta">
            ${t.lote_nombre ? `<span><i class="fas fa-map" style="color:#94a3b8;"></i> ${escapeT(t.lote_nombre)}</span>` : ''}
            ${puntosCnt > 1
                ? `<span style="color:${(t.puntos_hechos || 0) >= puntosCnt ? '#16a34a' : '#2e7d32'};font-size:.7rem;font-weight:700;" title="Puntos evaluados"><i class="fas fa-location-dot"></i> ${t.puntos_hechos || 0}/${puntosCnt} puntos</span>`
                : (puntosCnt === 1 ? `<span style="color:#2e7d32;font-size:.7rem;"><i class="fas fa-location-dot"></i> 1 punto</span>` : '')}
            <span style="color:${prioConf.color};font-weight:700;"><i class="fas ${prioConf.icon}"></i> ${prioConf.label}</span>
        </div>
        <div class="tc-card-footer">
            <div style="display:flex;align-items:center;gap:6px;">
                <div class="tc-card-avatar">${iniciales}</div>
                <span style="font-size:.72rem;color:var(--text-secondary,#64748b);max-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeT(t.asignado_a_nombre || '—')}</span>
            </div>
            <span class="tc-vence ${vence.cls}"><i class="fas fa-calendar-day"></i> ${vence.txt}</span>
        </div>
    </div>`;
}

function calcVenceClass(fecha) {
    if (!fecha) return { cls: 'ok', txt: 'Sin fecha' };
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const d = _fechaCal(fecha) || new Date(fecha + 'T00:00:00');
    const diff = Math.round((d - hoy) / 86400000);
    if (diff < 0)   return { cls: 'vencido', txt: `Venció hace ${Math.abs(diff)}d` };
    if (diff === 0) return { cls: 'hoy',     txt: 'Vence hoy' };
    if (diff === 1) return { cls: 'hoy',     txt: 'Mañana' };
    return { cls: 'ok', txt: `${diff}d restantes` };
}

// ─── Render: Lista (tabla) ────────────────────────────────────────────────────

function renderTareasLista() {
    const container = document.getElementById('tareas-lista-container');
    if (!container) return;
    const datos = tareasFiltradas.length ? tareasFiltradas : tareasData;

    if (!datos.length) {
        container.innerHTML = `<div class="tc-empty">
            <i class="fas fa-seedling"></i>
            <p>No hay tareas para los filtros seleccionados.</p>
            <button class="btn btn-primary" onclick="abrirModalNuevaTarea()"><i class="fas fa-plus"></i> Crear primera tarea</button>
        </div>`;
        return;
    }

    container.innerHTML = `
    <div class="tc-tabla-wrap">
        <table class="tc-tabla">
            <thead>
                <tr>
                    <th>Estado</th><th>Prioridad</th><th>Tarea</th>
                    <th>Lote</th><th>Auxiliar</th><th>Vence</th><th>GPS</th><th></th>
                </tr>
            </thead>
            <tbody>${datos.map(t => renderTareaFila(t)).join('')}</tbody>
        </table>
    </div>`;
}

function renderTareaFila(t) {
    const ec = TAREAS_ESTADO_CONFIG[t.estado_visual || t.estado] || TAREAS_ESTADO_CONFIG.pendiente;
    const pc = TAREAS_PRIORIDAD_CONFIG[t.prioridad] || TAREAS_PRIORIDAD_CONFIG.media;
    const vence = calcVenceClass(t.fecha_limite);
    const esRetrasada = (t.estado_visual || t.estado) === 'retrasado';
    const hasGps = t.lat && t.lng;
    const puntosCnt = Array.isArray(t.puntos_gps) ? t.puntos_gps.length : (hasGps ? 1 : 0);
    const puntosCell = puntosCnt > 0
        ? `<span style="color:#2e7d32;font-weight:600;font-size:.8rem;"><i class="fas fa-location-dot"></i> ${puntosCnt}</span>`
        : '<span style="color:#cbd5e1;">—</span>';
    return `
    <tr class="${esRetrasada ? 'retrasado-row' : ''}" onclick="verDetalleTarea(${t.id})">
        <td><span class="badge-estado" style="background:${ec.bg};color:${ec.color};"><i class="fas ${ec.icon}"></i> ${ec.label}</span></td>
        <td><span class="badge-prio" style="color:${pc.color};"><i class="fas ${pc.icon}"></i> ${pc.label}</span></td>
        <td>
            <div style="font-weight:700;color:var(--text-primary,#0f172a);">${escapeT(t.titulo)}</div>
            <div style="font-size:.72rem;color:#94a3b8;">${TAREAS_TIPO_LABEL[t.tipo] || t.tipo}</div>
        </td>
        <td style="color:var(--text-secondary,#64748b);">${escapeT(t.lote_nombre || '—')}</td>
        <td style="color:var(--text-secondary,#64748b);">${escapeT(t.asignado_a_nombre || '—')}</td>
        <td><span class="tc-vence ${vence.cls}">${vence.txt}</span></td>
        <td style="text-align:center;">${puntosCell}</td>
        <td><button class="btn btn-secondary" style="padding:5px 10px;font-size:.75rem;" onclick="event.stopPropagation();verDetalleTarea(${t.id})"><i class="fas fa-eye"></i></button></td>
    </tr>`;
}

// ─── Modal: prioridad radio buttons ──────────────────────────────────────────

function tcUpdatePrioBtns() {
    document.querySelectorAll('.tc-prio-btn span').forEach(s => {
        const inp = s.parentElement.querySelector('input');
        const colors = {
            alta:  ['#fca5a5', '#ef4444', 'rgba(239,68,68,.08)'],
            media: ['#fcd34d', '#f59e0b', 'rgba(245,158,11,.08)'],
            baja:  ['#86efac', '#22c55e', 'rgba(34,197,94,.08)'],
        };
        const c = colors[inp.value] || colors.media;
        s.style.borderColor = c[0];
        s.style.color       = c[1];
        s.style.background  = inp.checked ? c[2] : 'transparent';
        s.style.boxShadow   = inp.checked ? `0 0 0 3px ${c[2]}` : 'none';
    });
}

// ─── Punto de entrada: Vista técnico ─────────────────────────────────────────

async function loadTareasFitosanitarias(container) {
    try {
        const res = await fetch('/frontend/views/erp/fitosanitario/tareas.html');
        if (!res.ok) throw new Error('Error al cargar la vista de tareas');
        container.innerHTML = await res.text();
        // El mapa es la pantalla principal de "Asignar Análisis"
        tcVistaActual = 'mapa';
        tareasMapInstance = null; tareasMapMarkers = []; tareasMapLotePolys = [];
        await Promise.all([loadTareasData(), loadResumenDia(), cargarSelectsNuevaTarea()]);
    } catch (err) {
        console.error(err);
        container.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
    }
}

// Punto de entrada para el botón "Nueva Tarea" (por si navegan directo)
async function loadTareasFitosanitariasNueva(container) {
    await loadTareasFitosanitarias(container);
    // Pequeño delay para que el DOM esté listo antes de abrir el modal
    setTimeout(() => abrirModalNuevaTarea(), 300);
}

// ─── Punto de entrada: Vista auxiliar ────────────────────────────────────────

async function loadTareasMias(container) {
    try {
        const res = await fetch('/frontend/views/erp/fitosanitario/mis-tareas.html');
        if (!res.ok) throw new Error('Error al cargar mis tareas');
        container.innerHTML = await res.text();
        await loadMisTareasData();
    } catch (err) {
        console.error(err);
        container.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
    }
}

// ─── Carga de datos: técnico ──────────────────────────────────────────────────

async function loadTareasData() {
    const container = document.getElementById('tareas-lista-container');
    if (container) container.innerHTML = '<div class="loading-view"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Cargando...</p></div>';

    const params = buildFiltroParams();
    try {
        const res = await fetch(`/api/monitoreo/tareas${params}`);
        if (!res.ok) throw new Error('Error al obtener tareas');
        const data = await res.json();
        tareasData = data.data || [];
        tareasFiltradas = [...tareasData];
        // Renderizar según la vista activa
        if (tcVistaActual === 'lista') renderTareasLista();
        else if (tcVistaActual === 'mapa') renderTareasMapa();
        else renderTareasKanban();
    } catch (err) {
        console.error(err);
        if (container) container.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
    }
}

async function loadResumenDia() {
    try {
        const res = await fetch('/api/monitoreo/tareas/resumen-dia');
        if (!res.ok) return;
        const { data } = await res.json();
        setTxt('resumen-pendientes', data.pendientes || 0);
        setTxt('resumen-en-proceso', data.en_proceso || 0);
        setTxt('resumen-completadas', data.completadas_hoy || 0);
        setTxt('resumen-retrasadas', data.retrasadas || 0);
    } catch (err) {
        console.error('Error resumen-dia:', err.message);
    }
}

// ─── Carga de datos: auxiliar ─────────────────────────────────────────────────

async function loadMisTareasData() {
    const container = document.getElementById('mis-tareas-lista-container');
    if (container) container.innerHTML = '<div class="loading-view"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Cargando...</p></div>';

    try {
        const res = await fetch('/api/monitoreo/tareas/mias');
        if (!res.ok) throw new Error('Error al obtener mis tareas');
        const data = await res.json();
        misTareasData = data.data || [];
        renderMisTareas();
    } catch (err) {
        console.error(err);
        if (container) container.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
    }
}

// ─── Filtros: técnico ─────────────────────────────────────────────────────────

function buildFiltroParams() {
    const estado = document.getElementById('tareas-filter-estado')?.value || '';
    const prioridad = document.getElementById('tareas-filter-prioridad')?.value || '';
    const hasta = document.getElementById('tareas-filter-hasta')?.value || '';
    const p = new URLSearchParams();
    if (estado) p.set('estado', estado);
    if (hasta) p.set('fecha_hasta', hasta);
    const q = p.toString();
    return q ? `?${q}` : '';
}

function applyTareasFiltros() {
    const prioridad = document.getElementById('tareas-filter-prioridad')?.value || '';
    if (prioridad) {
        tareasFiltradas = tareasData.filter(t => t.prioridad === prioridad);
    } else {
        tareasFiltradas = [...tareasData];
    }
    // Para estado y fecha_hasta hacemos llamada al backend
    loadTareasData();
}

function resetTareasFiltros() {
    ['tareas-filter-estado', 'tareas-filter-prioridad', 'tareas-filter-hasta'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    loadTareasData();
}

// ─── Render: mapa de tareas (técnico) ─────────────────────────────────────────
// Un marcador por tarea, coloreado por estado. Reusa el mismo token/tiles de
// Mapbox que mapas.js. Las coordenadas de `lote_coordenadas` vienen en orden
// GeoJSON [lon, lat] — hay que invertir a [lat, lon] igual que en mapas.js.

const TAREAS_MAPBOX_TOKEN = '';
let tareasMapInstance  = null;
let tareasMapMarkers   = [];      // marcadores de tareas
let tareasMapLotePolys = [];      // polígonos de lotes (propiedad)
let tareasMapAuxLayers = [];      // capas de tracking de auxiliares
let _trackingInterval  = null;    // setInterval del auto-refresh

function centroideLote(coordenadas) {
    if (!Array.isArray(coordenadas) || !coordenadas.length) return null;
    const suma = coordenadas.reduce((acc, p) => [acc[0] + p[1], acc[1] + p[0]], [0, 0]);
    return [suma[0] / coordenadas.length, suma[1] / coordenadas.length]; // [lat, lng]
}

// ─── Dibuja polígonos de la propiedad (lotes) ─────────────────────────────────

async function dibujarLotesEnMapa() {
    if (!tareasMapInstance) return;
    tareasMapLotePolys.forEach(l => tareasMapInstance.removeLayer(l));
    tareasMapLotePolys = [];

    try {
        const res = await fetch('/api/mapas/lotes/todos');
        if (!res.ok) return;
        const { data: lotes } = await res.json();
        const todosLosPuntos = [];
        (lotes || []).forEach(lote => {
            const coords = (lote.coordenadas || []).map(p => [p[1], p[0]]);
            if (!coords.length) return;
            // Solo borde: el relleno tapaba la imagen satelital. fill:true con
            // opacidad 0 mantiene el clic dentro del polígono.
            const estiloBase = { color: lote.color || '#fbbf24', weight: 2, opacity: 0.95, fill: true, fillOpacity: 0 };
            const poly = L.polygon(coords, estiloBase).addTo(tareasMapInstance);
            poly.bindTooltip(lote.nombre, { sticky: true, className: 'leaflet-lote-label' });
            poly.on('mouseover', () => poly.setStyle({ weight: 3.5 }));
            poly.on('mouseout',  () => poly.setStyle(estiloBase));
            tcLotesCache.set(lote.id, { id: lote.id, nombre: lote.nombre, coords });
            // Un clic = un punto, también dentro del lote
            poly.on('click', (e) => {
                L.DomEvent.stopPropagation(e);
                tcAgregarPunto(e.latlng.lat, e.latlng.lng);
            });
            tareasMapLotePolys.push(poly);
            todosLosPuntos.push(...coords);
        });
        if (todosLosPuntos.length && !tareasMapMarkers.length) {
            tareasMapInstance.fitBounds(todosLosPuntos, { padding: [20, 20], maxZoom: 16 });
        }
    } catch (_) {}
}

// ─── Dibuja posiciones en tiempo real + recorridos de auxiliares ───────────────

async function actualizarTrackingAuxiliares() {
    if (!tareasMapInstance) return;
    tareasMapAuxLayers.forEach(l => tareasMapInstance.removeLayer(l));
    tareasMapAuxLayers = [];

    const panelEl = document.getElementById('tc-tracking-panel');

    try {
        const res = await fetch('/api/monitoreo/posiciones');
        if (!res.ok) return;
        const { data: posiciones } = await res.json();

        if (panelEl) {
            panelEl.innerHTML = posiciones.length
                ? posiciones.map(p => {
                    const hace = Math.round((Date.now() - new Date(p.updated_at)) / 60000);
                    return `<div style="display:flex;align-items:center;gap:7px;padding:5px 0;border-bottom:1px solid rgba(0,0,0,.06);">
                        <span style="width:10px;height:10px;border-radius:50%;background:#22c55e;flex-shrink:0;box-shadow:0 0 0 3px rgba(34,197,94,.25);"></span>
                        <div style="flex:1;min-width:0;">
                            <div style="font-weight:700;font-size:.78rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeT(p.nombre_completo)}</div>
                            <div style="font-size:.7rem;color:#64748b;">${p.tarea_titulo ? escapeT(p.tarea_titulo) : 'Sin tarea activa'} · hace ${hace}min</div>
                        </div>
                    </div>`;
                  }).join('')
                : '<div style="font-size:.75rem;color:#94a3b8;padding:6px 0;">Sin auxiliares con señal activa</div>';
        }

        for (const p of posiciones) {
            const pulseIcon = L.divIcon({
                className: '',
                html: `<div style="width:16px;height:16px;border-radius:50%;background:#22c55e;border:2.5px solid #fff;box-shadow:0 0 0 4px rgba(34,197,94,.3);animation:pulse-aux 1.5s infinite;"></div>`,
                iconSize: [16, 16],
                iconAnchor: [8, 8],
            });
            const marker = L.marker([p.lat, p.lng], { icon: pulseIcon })
                .addTo(tareasMapInstance)
                .bindPopup(
                    `<strong style="color:#16a34a;">${escapeT(p.nombre_completo)}</strong><br>` +
                    (p.tarea_titulo ? `Tarea: ${escapeT(p.tarea_titulo)}<br>` : '') +
                    `GPS: ${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}<br>` +
                    (p.precision ? `Precisión: ±${p.precision.toFixed(0)}m<br>` : '') +
                    `Últ. señal: ${new Date(p.updated_at).toLocaleTimeString('es-BO')}`
                );
            tareasMapAuxLayers.push(marker);

            // Cargar y dibujar recorrido activo del auxiliar
            try {
                const rr = await fetch(`/api/monitoreo/recorridos/activo/${p.usuario_id}`);
                if (rr.ok) {
                    const { data: rec } = await rr.json();
                    if (rec && Array.isArray(rec.puntos) && rec.puntos.length > 1) {
                        const trackCoords = rec.puntos.map(pt => [pt.lat, pt.lng]);
                        const poly = L.polyline(trackCoords, {
                            color: '#22c55e',
                            weight: 3,
                            opacity: 0.7,
                            dashArray: '6 4',
                        }).addTo(tareasMapInstance);
                        tareasMapAuxLayers.push(poly);
                        // Waypoints como puntos pequeños
                        (rec.waypoints || []).forEach(w => {
                            const wp = L.circleMarker([w.lat, w.lng], {
                                radius: 5, color: '#fff', weight: 1.5,
                                fillColor: '#16a34a', fillOpacity: 1,
                            }).addTo(tareasMapInstance)
                              .bindTooltip(w.etiqueta || 'Waypoint', { sticky: true });
                            tareasMapAuxLayers.push(wp);
                        });
                    }
                }
            } catch (_) {}
        }
    } catch (_) {}
}

// ─── Render principal del mapa ────────────────────────────────────────────────

async function renderTareasMapa() {
    const el = document.getElementById('tareas-mapa');
    if (!el || typeof L === 'undefined') return;

    if (!tareasMapInstance) {
        tareasMapInstance = L.map('tareas-mapa', { attributionControl: false }).setView([-17.7833, -63.1821], 14);
        L.tileLayer(
            'https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/{z}/{x}/{y}?access_token=' + TAREAS_MAPBOX_TOKEN,
            { maxZoom: 19 }
        ).addTo(tareasMapInstance);
        // Clic fuera de un lote → punto de visita GPS
        tareasMapInstance.on('click', (e) => tcAgregarPunto(e.latlng.lat, e.latlng.lng));
        // Ortofotos ya teseladas (mismo registro que "Ver Mapas") — se
        // cargan una sola vez, quedan permanentes sobre este mapa.
        fetch('/api/mapas/tiles').then(r => r.ok ? r.json() : { data: [] }).then(({ data }) => {
            (data || []).forEach(capa => {
                if (capa.seleccionable && capa.visiblePorDefecto !== true) return;
                L.tileLayer(capa.url, {
                    minZoom: capa.minZoom || 10,
                    maxZoom: capa.maxZoom || 21,
                    maxNativeZoom: capa.maxZoom || 21,
                    bounds: capa.bounds ? [[capa.bounds.south, capa.bounds.west], [capa.bounds.north, capa.bounds.east]] : undefined,
                }).addTo(tareasMapInstance);
            });
        }).catch(() => {});
    }

    // Limpiar marcadores de tareas anteriores
    tareasMapMarkers.forEach(m => tareasMapInstance.removeLayer(m));
    tareasMapMarkers = [];

    // 1 — Polígonos de lotes (trazado de la propiedad)
    await dibujarLotesEnMapa();

    // 2 — Marcadores de tareas
    const puntos = [];
    tareasData.forEach(t => {
        const centro = (t.lat != null && t.lng != null)
            ? [t.lat, t.lng]
            : centroideLote(t.lote_coordenadas);
        if (!centro) return;

        const cfg = TAREAS_ESTADO_CONFIG[t.estado_visual] || TAREAS_ESTADO_CONFIG.pendiente;
        const marker = L.circleMarker(centro, {
            radius: 9, color: '#fff', weight: 2,
            fillColor: cfg.color, fillOpacity: 0.9,
        }).addTo(tareasMapInstance);

        // Múltiples puntos GPS de la tarea
        const extras = Array.isArray(t.puntos_gps) ? t.puntos_gps : [];
        extras.forEach((gp, i) => {
            if (i === 0) return; // el primero ya es el marcador principal
            const dot = L.circleMarker([gp.lat, gp.lng], {
                radius: 6, color: '#fff', weight: 1.5,
                fillColor: cfg.color, fillOpacity: 0.7,
            }).addTo(tareasMapInstance)
              .bindTooltip(gp.etiqueta || `Punto ${i + 1}`, { sticky: true });
            tareasMapMarkers.push(dot);
            puntos.push([gp.lat, gp.lng]);
        });

        marker.bindPopup(
            `<strong>${escapeT(t.titulo)}</strong><br>` +
            `${escapeT(t.lote_nombre || 'Sin lote')}<br>` +
            `<span style="color:${cfg.color};font-weight:600;">${cfg.label}</span>` +
            `<br><a href="#" onclick="verDetalleTarea(${t.id});return false;">Ver detalle</a>`
        );
        tareasMapMarkers.push(marker);
        puntos.push(centro);
    });

    // Encuadre: todos los lotes trazados + los marcadores de tareas, para no
    // perder de vista la finca cuando hay pocas tareas pendientes.
    const puntosLotes = [];
    tcLotesCache.forEach(l => puntosLotes.push(...(l.coords || [])));
    const puntosEncuadre = puntosLotes.length ? puntosLotes.concat(puntos) : puntos;
    if (puntosEncuadre.length) {
        tareasMapInstance.fitBounds(puntosEncuadre, { padding: [30, 30], maxZoom: 16 });
    }

    // 3 — Tracking de auxiliares (posición + recorridos)
    await actualizarTrackingAuxiliares();

    // Auto-refresh tracking cada 30 segundos
    if (!_trackingInterval) {
        _trackingInterval = setInterval(actualizarTrackingAuxiliares, 30000);
    }

    setTimeout(() => tareasMapInstance.invalidateSize(), 150);
}

// Para limpiar el intervalo cuando se sale de la vista mapa
function detenerTrackingInterval() {
    if (_trackingInterval) {
        clearInterval(_trackingInterval);
        _trackingInterval = null;
    }
}

// ─── Render: lista técnico ────────────────────────────────────────────────────

function renderTareasLista() {
    const container = document.getElementById('tareas-lista-container');
    if (!container) return;

    if (!tareasData.length) {
        container.innerHTML = `
            <div style="text-align:center;padding:60px 20px;color:#94a3b8;">
                <i class="fas fa-tasks fa-2x" style="margin-bottom:12px;opacity:.4;"></i>
                <p>No hay tareas para los filtros seleccionados.</p>
                <button class="btn btn-primary" onclick="abrirModalNuevaTarea()" style="margin-top:14px;">
                    <i class="fas fa-plus"></i> Crear primera tarea
                </button>
            </div>`;
        return;
    }

    container.innerHTML = `
        <div style="overflow-x:auto;">
            <table class="data-table" style="width:100%;border-collapse:collapse;">
                <thead>
                    <tr style="background:#f8fafc;border-bottom:2px solid #e2e8f0;">
                        <th style="padding:12px 16px;text-align:left;font-size:.8rem;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.5px;">Estado</th>
                        <th style="padding:12px 16px;text-align:left;font-size:.8rem;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.5px;">Prioridad</th>
                        <th style="padding:12px 16px;text-align:left;font-size:.8rem;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.5px;">Tarea</th>
                        <th style="padding:12px 16px;text-align:left;font-size:.8rem;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.5px;">Lote</th>
                        <th style="padding:12px 16px;text-align:left;font-size:.8rem;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.5px;">Asignado a</th>
                        <th style="padding:12px 16px;text-align:left;font-size:.8rem;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.5px;">Vence</th>
                        <th style="padding:12px 16px;"></th>
                    </tr>
                </thead>
                <tbody>
                    ${tareasData.map(t => renderTareaFila(t)).join('')}
                </tbody>
            </table>
        </div>`;
}

function renderTareaFila(t) {
    const estadoConf = TAREAS_ESTADO_CONFIG[t.estado_visual] || ESTADO_CONFIG.pendiente;
    const prioConf = TAREAS_PRIORIDAD_CONFIG[t.prioridad] || PRIORIDAD_CONFIG.media;
    const vence = t.fecha_limite ? formatFechaT(t.fecha_limite) : '-';
    const esRetrasada = t.estado_visual === 'retrasado';

    return `
        <tr style="border-bottom:1px solid #f1f5f9;${esRetrasada ? 'background:#fff5f5;' : ''}" onclick="verDetalleTarea(${t.id})" style="cursor:pointer;">
            <td style="padding:12px 16px;">
                <span style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:20px;font-size:.78rem;font-weight:600;background:${estadoConf.bg};color:${estadoConf.color};">
                    <i class="fas ${estadoConf.icon}"></i> ${estadoConf.label}
                </span>
            </td>
            <td style="padding:12px 16px;">
                <span style="display:inline-flex;align-items:center;gap:5px;font-size:.82rem;font-weight:700;color:${prioConf.color};">
                    <i class="fas ${prioConf.icon}"></i> ${prioConf.label}
                </span>
            </td>
            <td style="padding:12px 16px;">
                <div style="font-weight:600;font-size:.9rem;color:#1e293b;">${escapeT(t.titulo)}</div>
                <div style="font-size:.78rem;color:#94a3b8;margin-top:2px;"><i class="fas fa-tag" style="margin-right:3px;"></i>${TAREAS_TIPO_LABEL[t.tipo] || t.tipo}</div>
            </td>
            <td style="padding:12px 16px;font-size:.85rem;color:#475569;">${escapeT(t.lote_nombre || '-')}</td>
            <td style="padding:12px 16px;font-size:.85rem;color:#475569;">${escapeT(t.asignado_a_nombre || '-')}</td>
            <td style="padding:12px 16px;font-size:.85rem;color:${esRetrasada ? '#ef4444' : '#475569'};font-weight:${esRetrasada ? '700' : '400'};">${vence}</td>
            <td style="padding:12px 16px;">
                <button class="btn btn-secondary" style="padding:5px 10px;font-size:.78rem;" onclick="event.stopPropagation();verDetalleTarea(${t.id})">
                    <i class="fas fa-eye"></i>
                </button>
            </td>
        </tr>`;
}

// ─── Render: mis tareas (auxiliar) ────────────────────────────────────────────

function renderMisTareas() {
    const container = document.getElementById('mis-tareas-lista-container');
    if (!container) return;

    // KPIs
    const urgentes = misTareasData.filter(t => t.estado_visual === 'retrasado' || (t.prioridad === 'alta' && t.estado_visual === 'pendiente')).length;
    const enProceso = misTareasData.filter(t => t.estado === 'en_proceso').length;
    const completadas = misTareasData.filter(t => t.estado === 'completado').length;
    setTxt('mis-kpi-urgentes', urgentes);
    setTxt('mis-kpi-en-proceso', enProceso);
    setTxt('mis-kpi-completadas', completadas);

    const activas = misTareasData.filter(t => !['completado', 'cancelado'].includes(t.estado));
    const completadasList = misTareasData.filter(t => t.estado === 'completado');

    if (!misTareasData.length) {
        container.innerHTML = `
            <div style="text-align:center;padding:60px 20px;color:#94a3b8;">
                <i class="fas fa-check-circle fa-2x" style="margin-bottom:12px;opacity:.4;color:#22c55e;"></i>
                <p style="font-size:1.1rem;font-weight:600;">No tienes tareas asignadas</p>
                <p>El técnico agrónomo aún no te ha asignado ninguna tarea de campo.</p>
            </div>`;
        return;
    }

    container.innerHTML = `
        ${activas.length ? `
        <h4 style="font-size:.9rem;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:.5px;margin-bottom:12px;">
            <i class="fas fa-clock"></i> Pendientes (${activas.length})
        </h4>
        <div style="display:grid;gap:12px;margin-bottom:24px;">
            ${activas.map(t => renderMiTareaCard(t)).join('')}
        </div>` : ''}

        ${completadasList.length ? `
        <h4 style="font-size:.9rem;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.5px;margin-bottom:12px;">
            <i class="fas fa-check-circle"></i> Completadas (${completadasList.length})
        </h4>
        <div style="display:grid;gap:10px;opacity:.7;">
            ${completadasList.slice(0, 5).map(t => renderMiTareaCard(t)).join('')}
        </div>` : ''}
    `;
}

function renderMiTareaCard(t) {
    const estadoConf = TAREAS_ESTADO_CONFIG[t.estado_visual] || ESTADO_CONFIG.pendiente;
    const prioConf = TAREAS_PRIORIDAD_CONFIG[t.prioridad] || PRIORIDAD_CONFIG.media;
    const esRetrasada = t.estado_visual === 'retrasado';
    const puedeCambiar = !['completado', 'cancelado'].includes(t.estado);

    return `
        <div class="card" style="padding:18px;border-left:4px solid ${estadoConf.color};${esRetrasada ? 'background:#fff5f5;' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;">
                <div style="flex:1;min-width:200px;">
                    <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px;">
                        <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:20px;font-size:.75rem;font-weight:600;background:${estadoConf.bg};color:${estadoConf.color};">
                            <i class="fas ${estadoConf.icon}"></i> ${estadoConf.label}
                        </span>
                        <span style="font-size:.78rem;font-weight:700;color:${prioConf.color};"><i class="fas ${prioConf.icon}"></i> ${prioConf.label}</span>
                    </div>
                    <div style="font-weight:700;font-size:1rem;color:#1e293b;margin-bottom:4px;">${escapeT(t.titulo)}</div>
                    <div style="font-size:.82rem;color:#64748b;">
                        <span><i class="fas fa-map-marker-alt" style="margin-right:4px;"></i>${escapeT(t.lote_nombre || 'Sin lote')}</span>
                        <span style="margin-left:12px;"><i class="fas fa-calendar-alt" style="margin-right:4px;"></i>Vence: <strong style="color:${esRetrasada ? '#ef4444' : 'inherit'};">${formatFechaT(t.fecha_limite)}</strong></span>
                    </div>
                    ${t.descripcion ? `<div style="font-size:.82rem;color:#475569;margin-top:8px;border-top:1px solid #f1f5f9;padding-top:8px;">${escapeT(t.descripcion)}</div>` : ''}
                </div>
                ${puedeCambiar ? `
                <div style="display:flex;gap:8px;">
                    <button class="btn btn-primary" style="padding:7px 14px;font-size:.82rem;" onclick="abrirModalMisTareaAccion(${t.id}, '${escapeT(t.titulo).replace(/'/g, "\\'")}')">
                        <i class="fas fa-edit"></i> Actualizar
                    </button>
                </div>` : ''}
            </div>
        </div>`;
}

// ─── Modal: Nueva tarea ───────────────────────────────────────────────────────

async function cargarSelectsNuevaTarea() {
    try {
        // Asignables: auxiliares + técnicos agrónomos (Franklin puede asignarse a sí mismo)
        const [auxRes, tecRes] = await Promise.all([
            fetch('/api/usuarios/rol/auxiliar_agronomo'),
            fetch('/api/usuarios/rol/tecnico_agronomo'),
        ]);
        const extraer = async r => { if (!r.ok) return []; const d = await r.json(); return (d.data || d.usuarios || []).filter(u => u.activo !== false); };
        const auxiliares = await extraer(auxRes);
        const tecnicos   = await extraer(tecRes);
        const yo = window.currentUser?.id;
        const opt = u => `<option value="${u.id}">${escapeT(u.nombre_completo)}${u.id === yo ? ' (yo)' : ''}</option>`;
        const sel = document.getElementById('nt-asignado-a');
        if (sel) {
            sel.innerHTML = '<option value="">Seleccionar...</option>'
                + (auxiliares.length ? `<optgroup label="Auxiliares de campo">${auxiliares.map(opt).join('')}</optgroup>` : '')
                + (tecnicos.length   ? `<optgroup label="Técnicos agrónomos">${tecnicos.map(opt).join('')}</optgroup>` : '');
            if (!auxiliares.length && !tecnicos.length) sel.innerHTML = '<option value="">Sin usuarios disponibles</option>';
        }
    } catch (err) {
        console.error('Error cargando selects:', err.message);
    }

    // Poner fecha límite por defecto a mañana
    const mañana = new Date();
    mañana.setDate(mañana.getDate() + 1);
    const fechaEl = document.getElementById('nt-fecha-limite');
    if (fechaEl) fechaEl.value = mañana.toISOString().split('T')[0];
}

let tcPuntos = [];              // [{lat, lng, marker, lote:{id,nombre}|null}]
const tcLotesCache = new Map(); // loteId → { id, nombre, coords:[[lat,lng],...] }

function tcPuntoEnPoligono(lat, lng, coords) {
    let dentro = false;
    for (let i = 0, j = coords.length - 1; i < coords.length; j = i++) {
        const [yi, xi] = coords[i], [yj, xj] = coords[j];
        if (((yi > lat) !== (yj > lat)) && (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi)) dentro = !dentro;
    }
    return dentro;
}
// Lote al que pertenece un punto (o null si cayó fuera de todos)
function tcLoteDePunto(lat, lng) {
    for (const l of tcLotesCache.values()) {
        if (tcPuntoEnPoligono(lat, lng, l.coords)) return { id: l.id, nombre: l.nombre };
    }
    return null;
}
function tcEtiquetaPunto(p, i) {
    return p.lote ? `${p.lote.nombre} · P${i + 1}` : `Fuera de lote · P${i + 1}`;
}
// Lotes distintos que tocan los puntos, en orden de aparición
function tcLotesDePuntos() {
    const vistos = new Map();
    tcPuntos.forEach(p => { if (p.lote && !vistos.has(p.lote.id)) vistos.set(p.lote.id, p.lote); });
    return [...vistos.values()];
}

function tcAgregarPunto(lat, lng) {
    if (!tareasMapInstance) return;
    const n = tcPuntos.length + 1;
    const lote = tcLoteDePunto(lat, lng);
    const icon = L.divIcon({
        className: '',
        html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${lote ? '#ef4444' : '#f97316'};border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;"><span style="transform:rotate(45deg);color:#fff;font-size:.72rem;font-weight:800;">${n}</span></div>`,
        iconSize: [28, 28], iconAnchor: [14, 28],
    });
    const marker = L.marker([lat, lng], { icon }).addTo(tareasMapInstance);
    marker.bindTooltip(lote ? lote.nombre : 'Fuera de lote', { direction: 'top', offset: [0, -26] });
    marker.on('click', (e) => { L.DomEvent.stopPropagation(e); tcQuitarPunto(marker); });
    tcPuntos.push({ lat, lng, marker, lote });
    tcActualizarSeleccion();
}
function tcQuitarPunto(marker) {
    const i = tcPuntos.findIndex(p => p.marker === marker);
    if (i < 0) return;
    tareasMapInstance?.removeLayer(marker);
    tcPuntos.splice(i, 1);
    tcPuntos.forEach((p, k) => {
        const el = p.marker.getElement()?.querySelector('span');
        if (el) el.textContent = k + 1;
    });
    tcActualizarSeleccion();
}
function tcQuitarPuntoIdx(i) { if (tcPuntos[i]) tcQuitarPunto(tcPuntos[i].marker); }
function tcLimpiarSeleccion() {
    tcPuntos.forEach(p => tareasMapInstance?.removeLayer(p.marker));
    tcPuntos = [];
    tcActualizarSeleccion();
}
// Barra flotante sobre el mapa con el resumen de lo marcado
function tcActualizarSeleccion() {
    ntRenderPuntosLista();
    const bar = document.getElementById('tc-seleccion-bar');
    const txt = document.getElementById('tc-seleccion-txt');
    if (!bar) return;
    const nP = tcPuntos.length;
    if (!nP) { bar.style.display = 'none'; return; }
    bar.style.display = 'flex';
    qcSincronizar();
    const lotes = tcLotesDePuntos().map(l => l.nombre);
    const fuera = tcPuntos.filter(p => !p.lote).length;
    txt.innerHTML = `<i class="fas fa-location-dot" style="color:#ef4444;"></i> ${nP} punto${nP > 1 ? 's' : ''}` +
        (lotes.length ? ` &nbsp;·&nbsp; <i class="fas fa-vector-square" style="color:#22c55e;"></i> ${escapeT(lotes.join(', '))}` : '') +
        (fuera ? ` &nbsp;·&nbsp; <span style="color:#f97316;">${fuera} fuera de lote</span>` : '');
}
function ntRenderPuntosLista() {
    const cont = document.getElementById('nt-puntos-lista');
    if (!cont) return;
    cont.innerHTML = tcPuntos.length ? tcPuntos.map((p, i) => `
        <span class="tc-lote-chip" style="${p.lote ? '' : 'background:rgba(249,115,22,.08);border-color:rgba(249,115,22,.35);color:#c2410c;'}">
            <i class="fas fa-location-dot"></i> ${escapeT(tcEtiquetaPunto(p, i))}
            <span style="font-family:monospace;font-weight:500;opacity:.7;">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</span>
            <button type="button" onclick="tcQuitarPuntoIdx(${i})" title="Quitar" style="color:inherit;"><i class="fas fa-times"></i></button>
        </span>`).join('')
        : '<span style="font-size:.78rem;color:#94a3b8;"><i class="fas fa-hand-pointer"></i> Aún no hay puntos: toca el mapa donde quieras el análisis.</span>';
    // Título sugerido con los lotes detectados
    const t = document.getElementById('nt-titulo');
    const lotes = tcLotesDePuntos().map(l => l.nombre);
    const sugerido = lotes.length ? 'Análisis fitosanitario — ' + lotes.join(', ') : (tcPuntos.length ? 'Análisis fitosanitario' : '');
    if (t && (!t.value.trim() || t.dataset.auto === '1')) { t.value = sugerido; t.dataset.auto = '1'; }
}

function ntAsignarmeAMi() {
    const sel = document.getElementById('nt-asignado-a');
    const yo = window.currentUser?.id;
    if (!sel || !yo) return;
    if (![...sel.options].some(o => o.value == yo)) {
        sel.insertAdjacentHTML('beforeend', `<option value="${yo}">${escapeT(window.currentUser?.nombre_completo || 'Yo')} (yo)</option>`);
    }
    sel.value = String(yo);
}

// Abre el formulario con los puntos marcados en el mapa
function abrirModalNuevaTarea() {
    if (!tcPuntos.length) {
        if (window.showToast) window.showToast('Primero toca el mapa donde quieres el análisis (uno o varios puntos).', 'warning');
        else alert('Primero toca el mapa donde quieres el análisis.');
        return;
    }
    ntRenderPuntosLista();
    document.getElementById('modal-nueva-tarea')?.classList.add('show');
    setTimeout(tcUpdatePrioBtns, 80);
}

function cerrarModalNuevaTarea() {
    document.getElementById('modal-nueva-tarea')?.classList.remove('show');
    document.getElementById('form-nueva-tarea')?.reset();
    const t = document.getElementById('nt-titulo'); if (t) delete t.dataset.auto;
}

async function submitNuevaTarea(event) {
    event.preventDefault();

    // Lotes: los que contienen los puntos marcados (detectados automáticamente)
    const lotesPts = tcLotesDePuntos();
    const loteIdsArr = lotesPts.map(l => l.id);
    const loteIdFinal = loteIdsArr[0] || null;
    const loteNombreFinal = lotesPts[0]?.nombre || null;

    const base = {
        titulo:        document.getElementById('nt-titulo')?.value?.trim(),
        tipo:          document.getElementById('nt-tipo')?.value,
        prioridad:     document.querySelector('input[name="nt-prioridad"]:checked')?.value || 'media',
        fecha_limite:  document.getElementById('nt-fecha-limite')?.value,
        asignado_a_id: parseInt(document.getElementById('nt-asignado-a')?.value),
        descripcion:   document.getElementById('nt-descripcion')?.value?.trim() || null,
        lote_id:       loteIdFinal,
        lote_nombre:   loteNombreFinal,
        lotes_ids:     loteIdsArr,
    };

    if (!base.titulo || !base.tipo || !base.fecha_limite || !base.asignado_a_id) {
        alert('Completa todos los campos obligatorios.');
        return;
    }
    if (!tcPuntos.length) {
        alert('Toca el mapa donde quieres el análisis (uno o varios puntos).');
        return;
    }

    // Cada punto marcado es un punto de visita; la app móvil los usa para
    // ubicar la tarea y descargar el mapa offline.
    const puntosGps = tcPuntos.map((p, i) => ({
        lat: p.lat, lng: p.lng,
        etiqueta: tcEtiquetaPunto(p, i),
        lote_id: p.lote?.id ?? null,
        lote_nombre: p.lote?.nombre ?? null,
    }));
    const tareasACrear = [{
        ...base,
        lat: puntosGps[0]?.lat ?? null,
        lng: puntosGps[0]?.lng ?? null,
        puntos_gps: puntosGps,
    }];

    try {
        for (const body of tareasACrear) {
            const res = await fetch('/api/monitoreo/tareas', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.message || 'Error al crear la tarea');
            }
        }
        cerrarModalNuevaTarea();
        tcLimpiarSeleccion();
        // loadTareasData ya vuelve a dibujar el mapa con las visitas nuevas. No se
        // recrea el mapa: Leaflet falla si se inicializa dos veces en el mismo div
        // y, al perder la lista de marcadores, quedaban duplicados en pantalla.
        await Promise.all([loadTareasData(), loadResumenDia()]);
        if (window.showToast) {
            window.showToast(tareasACrear.length > 1 ? `${tareasACrear.length} tareas creadas` : 'Tarea creada', 'success');
        }
    } catch (err) {
        alert(`Error: ${err.message}`);
    }
}

// ─── Creación rápida de visitas desde el mapa ────────────────────────────────
// Al marcar puntos aparece, sobre el mapa, un formulario corto (quién, urgencia,
// fecha). Por debajo reutiliza el formulario completo, así que las validaciones
// y el refresco son los mismos; "Más opciones" abre ese formulario entero.

let qcPrioridad = 'media';

function tcAviso(msg, tipo) {
    if (window.showToast) window.showToast(msg, tipo || 'warning');
    else alert(msg);
}

function qcSetPrio(p) {
    qcPrioridad = p;
    document.querySelectorAll('#qc-prio button').forEach(b => b.classList.toggle('on', b.dataset.prio === p));
}

function qcSincronizar() {
    const sel = document.getElementById('qc-asignado');
    const origen = document.getElementById('nt-asignado-a');
    if (sel && origen && sel.options.length !== origen.options.length) {
        const previo = sel.value;
        sel.innerHTML = origen.innerHTML;
        if (previo) sel.value = previo;
    }
    const fecha = document.getElementById('qc-fecha');
    if (fecha && !fecha.value) {
        const manana = new Date(); manana.setDate(manana.getDate() + 1);
        fecha.value = document.getElementById('nt-fecha-limite')?.value || manana.toISOString().split('T')[0];
    }
    qcSetPrio(qcPrioridad);
}

async function qcCrearVisita() {
    if (!tcPuntos.length) { tcAviso('Primero toca el mapa donde quieres la visita.'); return; }
    const asignado = document.getElementById('qc-asignado')?.value;
    const fecha = document.getElementById('qc-fecha')?.value;
    if (!asignado) { tcAviso('Elige quién hace la visita.'); document.getElementById('qc-asignado')?.focus(); return; }
    if (!fecha) { tcAviso('Elige la fecha límite.'); return; }

    const poner = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    poner('nt-asignado-a', asignado);
    poner('nt-fecha-limite', fecha);
    poner('nt-tipo', 'evaluacion');
    const radio = document.getElementById('prio-' + qcPrioridad);
    if (radio) radio.checked = true;

    const btn = document.getElementById('qc-btn-crear');
    if (btn) btn.disabled = true;
    try {
        await submitNuevaTarea({ preventDefault() {} });
    } finally {
        if (btn) btn.disabled = false;
    }
}

// ─── Kanban: arrastrar tarjetas entre columnas ───────────────────────────────
// Solo con mouse (el arrastre HTML no funciona con el dedo); en tablet el
// estado se sigue cambiando desde el detalle de la visita.

let tcArrastrandoId = null;

function tcDragStart(e, id) {
    tcArrastrandoId = id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(id));
    e.currentTarget.classList.add('tc-arrastrando');
}

function tcDragEnd(e) {
    e.currentTarget.classList.remove('tc-arrastrando');
    document.querySelectorAll('.tc-over').forEach(x => x.classList.remove('tc-over'));
    tcArrastrandoId = null;
}

function tcDragOver(e) {
    if (tcArrastrandoId == null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    e.currentTarget.classList.add('tc-over');
}

function tcDragLeave(e) {
    if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('tc-over');
}

async function tcDrop(e, estadoDestino) {
    e.preventDefault();
    e.currentTarget.classList.remove('tc-over');
    const id = tcArrastrandoId ?? parseInt(e.dataTransfer.getData('text/plain'), 10);
    tcArrastrandoId = null;

    const t = tareasData.find(x => x.id === id);
    if (!t) return;
    const visualActual = t.estado_visual || t.estado;
    if (visualActual === estadoDestino) return;

    if (estadoDestino === 'retrasado') {
        tcAviso('"Retrasado" se calcula solo: es una visita pendiente cuya fecha límite ya pasó.');
        return;
    }
    if (estadoDestino === 'pendiente' && t.estado === 'pendiente') {
        tcAviso('Sigue retrasada porque su fecha límite ya pasó. Cambia la fecha límite para reprogramarla.');
        return;
    }
    const total = parseInt(t.puntos_total, 10) || 1;
    const hechos = parseInt(t.puntos_hechos, 10) || 0;
    if (estadoDestino === 'completado' && total > 1 && hechos < total) {
        if (!confirm(`Solo ${hechos} de ${total} puntos tienen monitoreo. ¿Marcarla como completada igual?`)) return;
    }

    // Se mueve la tarjeta al instante y se confirma con el servidor; si falla, vuelve.
    const previo = { estado: t.estado, estado_visual: t.estado_visual };
    const vencida = t.fecha_limite && new Date(String(t.fecha_limite).slice(0, 10) + 'T00:00:00') < new Date(new Date().setHours(0, 0, 0, 0));
    t.estado = estadoDestino;
    t.estado_visual = (estadoDestino === 'pendiente' && vencida) ? 'retrasado' : estadoDestino;
    renderTareasKanban();

    try {
        const res = await fetch(`/api/monitoreo/tareas/${id}/estado`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estado: estadoDestino }),
        });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || `Error ${res.status}`);
        tcAviso(`Visita movida a "${TAREAS_ESTADO_CONFIG[estadoDestino]?.label || estadoDestino}"`, 'success');
        loadResumenDia();
    } catch (err) {
        t.estado = previo.estado;
        t.estado_visual = previo.estado_visual;
        renderTareasKanban();
        tcAviso('No se pudo mover la visita: ' + err.message, 'error');
    }
}

// ─── Helper: lista de puntos de visita en el modal ───────────────────────────

function renderPuntosVisita(t) {
    const pts = Array.isArray(t.puntos_gps) && t.puntos_gps.length
        ? t.puntos_gps
        : [{ lat: t.lat, lng: t.lng, etiqueta: 'Punto 1' }];
    const hechos = new Set(Array.isArray(t.puntos_evaluados) ? t.puntos_evaluados : []);
    const rows = pts.map((p, i) =>
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 0;${i > 0 ? 'border-top:1px solid rgba(46,125,50,.12);' : ''}">
            <div style="min-width:0;">
                ${hechos.has(i)
                    ? `<span title="Evaluado" style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:#16a34a;color:#fff;font-size:.62rem;margin-right:6px;vertical-align:middle;"><i class="fas fa-check"></i></span>`
                    : `<span title="Pendiente" style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;border:1.5px solid #cbd5e1;color:#94a3b8;font-size:.6rem;font-weight:700;margin-right:6px;vertical-align:middle;">${i + 1}</span>`}
                <span style="font-weight:700;font-size:.8rem;color:${hechos.has(i) ? '#16a34a' : '#2e7d32'};margin-right:8px;">
                    ${escapeT(p.etiqueta || `Punto ${i + 1}`)}
                </span>
                <span style="font-family:monospace;font-size:.72rem;color:#94a3b8;">${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}</span>
            </div>
            <div style="display:flex;gap:5px;flex-shrink:0;">
                <button onclick="ubicarPuntoEnMapa(${p.lat},${p.lng},${JSON.stringify(p.etiqueta || `Punto ${i+1}`)})"
                        style="font-size:.72rem;padding:4px 9px;background:#e8f5e9;color:#2e7d32;border:1px solid rgba(46,125,50,.35);border-radius:5px;cursor:pointer;white-space:nowrap;">
                    <i class="fas fa-crosshairs"></i> Ubicar
                </button>
                <a href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving" target="_blank"
                   style="font-size:.72rem;color:#1565c0;text-decoration:none;white-space:nowrap;padding:4px 9px;border:1px solid rgba(21,101,192,.3);border-radius:5px;background:#e8f0fe;">
                    <i class="fas fa-diamond-turn-right"></i> Navegar
                </a>
            </div>
        </div>`
    ).join('');
    return `
    <div style="margin-bottom:14px;background:rgba(46,125,50,.06);border:1px solid rgba(46,125,50,.18);border-radius:8px;padding:12px;">
        <div style="font-size:.68rem;font-weight:700;color:#2e7d32;text-transform:uppercase;letter-spacing:.06em;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;">
            <span><i class="fas fa-location-dot" style="margin-right:4px;"></i>Puntos de visita (${pts.length})</span>
            ${pts.length > 1 ? `<span style="background:${hechos.size >= pts.length ? '#dcfce7' : '#fef3c7'};color:${hechos.size >= pts.length ? '#15803d' : '#92400e'};border-radius:99px;padding:2px 9px;letter-spacing:0;text-transform:none;">${hechos.size} de ${pts.length} evaluados</span>` : ''}
        </div>
        ${rows}
    </div>`;
}

function ubicarPuntoEnMapa(lat, lng, etiqueta) {
    // Cerrar modal y cambiar a la vista mapa
    document.getElementById('modal-tarea-detalle')?.classList.remove('show');
    tcSwitchVista('mapa');

    // Esperar a que el mapa esté listo y hacer fly-to
    const irAlPunto = () => {
        if (!tareasMapInstance) { setTimeout(irAlPunto, 150); return; }
        tareasMapInstance.invalidateSize();
        tareasMapInstance.flyTo([lat, lng], 17, { duration: 1.2 });

        // Poner un marcador temporal resaltado
        const popup = L.popup({ offset: [0, -10] })
            .setLatLng([lat, lng])
            .setContent(`<div style="font-size:.82rem;font-weight:700;color:#2e7d32;">
                <i class="fas fa-location-dot"></i> ${etiqueta}<br>
                <span style="font-weight:400;font-size:.72rem;color:#64748b;">${lat.toFixed(6)}, ${lng.toFixed(6)}</span>
            </div>`)
            .openOn(tareasMapInstance);

        // Quitar el popup automáticamente después de 5 segundos
        setTimeout(() => { try { tareasMapInstance.closePopup(popup); } catch(_) {} }, 5000);
    };
    setTimeout(irAlPunto, 200);
}

// ─── Modal: Detalle de tarea (técnico) ───────────────────────────────────────

async function verDetalleTarea(id) {
    try {
        const res = await fetch(`/api/monitoreo/tareas/${id}`);
        if (!res.ok) throw new Error('Error al obtener la tarea');
        const { data: t } = await res.json();

        document.getElementById('tarea-detalle-titulo').textContent = t.titulo;

        const estadoConf = TAREAS_ESTADO_CONFIG[t.estado_visual || t.estado] || TAREAS_ESTADO_CONFIG.pendiente;
        const prioConf = TAREAS_PRIORIDAD_CONFIG[t.prioridad] || TAREAS_PRIORIDAD_CONFIG.media;

        // Header del modal coloreado por estado
        const hdr = document.getElementById('tarea-detalle-header');
        if (hdr) {
            hdr.style.background = estadoConf.color;
            hdr.style.borderRadius = '12px 12px 0 0';
            hdr.querySelector('h3').style.color = '#fff';
            const closeBtn = hdr.querySelector('.btn-close');
            if (closeBtn) closeBtn.style.color = 'rgba(255,255,255,.8)';
        }

        const vence = calcVenceClass(t.fecha_limite);
        const hasGps = t.lat && t.lng;

        document.getElementById('tarea-detalle-body').innerHTML = `
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px;align-items:center;">
                <span style="padding:4px 12px;border-radius:20px;font-size:.78rem;font-weight:700;background:${estadoConf.bg};color:${estadoConf.color};">
                    <i class="fas ${estadoConf.icon}"></i> ${estadoConf.label}
                </span>
                <span style="padding:4px 12px;border-radius:20px;font-size:.78rem;font-weight:700;background:rgba(0,0,0,.05);color:${prioConf.color};">
                    <i class="fas ${prioConf.icon}"></i> ${prioConf.label}
                </span>
                <span style="padding:4px 12px;border-radius:20px;font-size:.78rem;background:#f1f5f9;color:#475569;">
                    ${TAREAS_TIPO_LABEL[t.tipo] || t.tipo}
                </span>
                <span class="tc-vence ${vence.cls}" style="margin-left:auto;">
                    <i class="fas fa-calendar-day"></i> ${vence.txt}
                </span>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:18px;">
                <div style="background:var(--bg-color,#f8fafc);border-radius:8px;padding:12px;">
                    <div style="font-size:.68rem;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px;"><i class="fas fa-map" style="margin-right:4px;"></i>Lote</div>
                    <div style="font-size:.9rem;font-weight:600;color:var(--text-primary,#0f172a);">${escapeT(t.lote_nombre || '—')}</div>
                </div>
                <div style="background:var(--bg-color,#f8fafc);border-radius:8px;padding:12px;">
                    <div style="font-size:.68rem;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px;"><i class="fas fa-user-helmet-safety" style="margin-right:4px;"></i>Asignado a</div>
                    <div style="font-size:.9rem;font-weight:600;color:var(--text-primary,#0f172a);">${escapeT(t.asignado_a_nombre || '—')}</div>
                </div>
                <div style="background:var(--bg-color,#f8fafc);border-radius:8px;padding:12px;">
                    <div style="font-size:.68rem;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px;"><i class="fas fa-user-tie" style="margin-right:4px;"></i>Asignado por</div>
                    <div style="font-size:.9rem;font-weight:600;color:var(--text-primary,#0f172a);">${escapeT(t.asignado_por_nombre || '—')}</div>
                </div>
                <div style="background:var(--bg-color,#f8fafc);border-radius:8px;padding:12px;">
                    <div style="font-size:.68rem;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px;"><i class="fas fa-calendar" style="margin-right:4px;"></i>Fecha asignación</div>
                    <div style="font-size:.9rem;font-weight:600;color:var(--text-primary,#0f172a);">${formatFechaT(t.fecha_asignacion)}</div>
                </div>
            </div>
            ${hasGps ? renderPuntosVisita(t) : ''}
            ${t.descripcion ? `<div style="margin-bottom:14px;"><div style="font-size:.72rem;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.06em;margin-bottom:6px;"><i class="fas fa-align-left" style="margin-right:4px;"></i>Descripción / Instrucciones</div><div style="font-size:.88rem;line-height:1.6;color:var(--text-primary,#0f172a);white-space:pre-wrap;">${escapeT(t.descripcion)}</div></div>` : ''}
            ${t.notas_cierre ? `<div style="margin-bottom:14px;background:#f0fdf4;border-radius:8px;padding:12px;"><div style="font-size:.72rem;font-weight:700;color:#15803d;text-transform:uppercase;letter-spacing:.06em;margin-bottom:6px;"><i class="fas fa-note-sticky" style="margin-right:4px;"></i>Notas de cierre</div><div style="font-size:.88rem;line-height:1.6;">${escapeT(t.notas_cierre)}</div></div>` : ''}
            ${!['completado', 'cancelado'].includes(t.estado) ? `
            <div style="border-top:1px solid var(--border-color,#e2e8f0);padding-top:16px;display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;margin-top:6px;">
                <button class="btn btn-secondary" style="color:#ef4444;border-color:#fca5a5;" onclick="cambiarEstadoTarea(${t.id},'cancelado')">
                    <i class="fas fa-ban"></i> Cancelar
                </button>
                <button class="btn btn-primary" onclick="cambiarEstadoTarea(${t.id},'completado')">
                    <i class="fas fa-circle-check"></i> Marcar completado
                </button>
            </div>` : ''}
        `;

        document.getElementById('modal-tarea-detalle')?.classList.add('show');

        // Mostrar/ocultar sección de recorrido
        const secRec = document.getElementById('tarea-recorrido-section');
        if (secRec) secRec.style.display = t.recorrido ? '' : 'none';

        if (t.recorrido) {
            // Meta del recorrido
            const meta = document.getElementById('tarea-recorrido-meta');
            if (meta && t.recorrido.iniciado_en) {
                const ini = new Date(t.recorrido.iniciado_en);
                const fin = t.recorrido.finalizado_en ? new Date(t.recorrido.finalizado_en) : null;
                const dur = fin ? Math.round((fin - ini) / 60000) : null;
                meta.textContent = `${ini.toLocaleDateString('es-BO')} · ${ini.toLocaleTimeString('es-BO', {hour:'2-digit',minute:'2-digit'})}${dur ? ` · ${dur} min` : ''}`;
            }
            // Chips de waypoints
            const wpContainer = document.getElementById('tarea-recorrido-waypoints');
            if (wpContainer) {
                const wps = t.recorrido.waypoints || [];
                wpContainer.innerHTML = wps.length
                    ? wps.map(w => `<span style="display:inline-flex;align-items:center;gap:4px;padding:3px 10px;background:rgba(245,158,11,.1);color:#92400e;border:1px solid #fcd34d;border-radius:20px;font-size:.72rem;font-weight:600;"><i class="fas fa-flag"></i>${escapeT(w.etiqueta || 'Waypoint')}</span>`).join('')
                    : '<span style="font-size:.74rem;color:#94a3b8;">Sin waypoints marcados</span>';
            }
            setTimeout(() => renderRecorridoEnDetalle(t.recorrido), 120);
        }
    } catch (err) {
        alert(`Error: ${err.message}`);
    }
}

// ─── Render: recorrido en modal de detalle ────────────────────────────────────

let _recorridoMapInstance = null;

function renderRecorridoEnDetalle(recorrido) {
    if (!recorrido || typeof L === 'undefined') return;

    const contenedor = document.getElementById('tarea-recorrido-mapa');
    if (!contenedor) return;

    // Destruir instancia previa si existe
    if (_recorridoMapInstance) {
        _recorridoMapInstance.remove();
        _recorridoMapInstance = null;
    }

    _recorridoMapInstance = L.map(contenedor, { attributionControl: false });
    L.tileLayer(
        'https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/{z}/{x}/{y}?access_token=' + TAREAS_MAPBOX_TOKEN,
        { maxZoom: 19 }
    ).addTo(_recorridoMapInstance);

    const puntos = (recorrido.puntos || []).map(p => [p[0], p[1]]);
    const waypoints = recorrido.waypoints || [];

    if (!puntos.length) return;

    // Polyline del track
    const polyline = L.polyline(puntos, {
        color: '#2e7d32',
        weight: 3,
        opacity: 0.85,
        lineJoin: 'round',
    }).addTo(_recorridoMapInstance);

    // Marcador de inicio (verde) y fin (rojo)
    const iconoInicio = L.divIcon({
        className: '',
        html: '<div style="width:12px;height:12px;border-radius:50%;background:#22c55e;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);"></div>',
        iconAnchor: [6, 6],
    });
    const iconoFin = L.divIcon({
        className: '',
        html: '<div style="width:12px;height:12px;border-radius:50%;background:#ef4444;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);"></div>',
        iconAnchor: [6, 6],
    });
    L.marker(puntos[0], { icon: iconoInicio }).addTo(_recorridoMapInstance).bindPopup('Inicio');
    L.marker(puntos[puntos.length - 1], { icon: iconoFin }).addTo(_recorridoMapInstance).bindPopup('Fin');

    // Waypoints con etiqueta
    waypoints.forEach((wp, i) => {
        if (!wp.lat && !wp.lng) return;
        const icono = L.divIcon({
            className: '',
            html: `<div style="background:#f59e0b;color:#fff;font-size:.6rem;font-weight:700;padding:3px 6px;border-radius:4px;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.35);">${escapeT(wp.etiqueta || `WP${i+1}`)}</div>`,
            iconAnchor: [0, 0],
        });
        L.marker([wp.lat, wp.lng], { icon: icono })
            .addTo(_recorridoMapInstance)
            .bindPopup(`<strong>${escapeT(wp.etiqueta || `Waypoint ${i+1}`)}</strong>${wp.timestamp ? '<br><small>' + new Date(wp.timestamp).toLocaleTimeString('es-BO') + '</small>' : ''}`);
    });

    _recorridoMapInstance.fitBounds(polyline.getBounds(), { padding: [20, 20] });
    setTimeout(() => _recorridoMapInstance.invalidateSize(), 100);
}

function cerrarModalTareaDetalle() {
    document.getElementById('modal-tarea-detalle')?.classList.remove('show');
    if (_recorridoMapInstance) {
        _recorridoMapInstance.remove();
        _recorridoMapInstance = null;
    }
}

async function cambiarEstadoTarea(id, estado) {
    if (!confirm(`¿Confirmas cambiar el estado a "${TAREAS_ESTADO_CONFIG[estado]?.label || estado}"?`)) return;
    try {
        const res = await fetch(`/api/monitoreo/tareas/${id}/estado`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estado }),
        });
        if (!res.ok) throw new Error((await res.json()).message);
        cerrarModalTareaDetalle();
        await Promise.all([loadTareasData(), loadResumenDia()]);
    } catch (err) {
        alert(`Error: ${err.message}`);
    }
}

// ─── Modal: Actualizar estado (auxiliar) ──────────────────────────────────────

function abrirModalMisTareaAccion(id, titulo) {
    document.getElementById('mis-tarea-accion-id').value = id;
    document.getElementById('mis-tarea-accion-titulo').textContent = titulo;
    document.getElementById('mis-tarea-notas').value = '';
    document.getElementById('modal-mis-tarea-accion')?.classList.add('show');
}

function cerrarModalMisTareaAccion() {
    document.getElementById('modal-mis-tarea-accion')?.classList.remove('show');
}

async function submitMisTareaEstado() {
    const id = document.getElementById('mis-tarea-accion-id')?.value;
    const estado = document.getElementById('mis-tarea-nuevo-estado')?.value;
    const notas_cierre = document.getElementById('mis-tarea-notas')?.value?.trim() || undefined;

    try {
        const res = await fetch(`/api/monitoreo/tareas/${id}/estado`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estado, notas_cierre }),
        });
        if (!res.ok) throw new Error((await res.json()).message);
        cerrarModalMisTareaAccion();
        await loadMisTareasData();
    } catch (err) {
        alert(`Error: ${err.message}`);
    }
}

// ─── Utilidades ───────────────────────────────────────────────────────────────

function setTxt(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
}

/** Ver _fechaCalendario en fitosanitario.js: las fechas tipo DATE llegan como
 * medianoche UTC y en Bolivia se veían un día antes. */
function _fechaCal(valor) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.0+)?Z?)?$/.exec(String(valor));
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

function formatFechaT(fecha) {
    if (!fecha) return '-';
    const d = _fechaCal(fecha) || new Date(fecha + 'T00:00:00');
    if (isNaN(d.getTime())) return fecha;
    return d.toLocaleDateString('es-BO', { year: 'numeric', month: 'short', day: 'numeric' });
}

function escapeT(str) {
    if (str == null) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ═══════════════════════════════════════════════════════════════════════════
// TRAZABILIDAD — recorridos por capas (Franklin ve por dónde fue cada uno)
// ═══════════════════════════════════════════════════════════════════════════

let trzMapInstance = null;
let trzData = [];                  // recorridos crudos del servidor
const trzCapas = new Map();        // recorridoId -> { polyline, marcadores[] }
const trzColores = ['#2563eb', '#dc2626', '#16a34a', '#d97706', '#7c3aed', '#0891b2', '#db2777', '#65a30d'];

async function loadTrazabilidadFitosanitaria(container) {
    try {
        const res = await fetch('/frontend/views/erp/fitosanitario/trazabilidad.html');
        if (!res.ok) throw new Error('Error al cargar la vista de trazabilidad');
        container.innerHTML = await res.text();
        await trzCargarUsuarios();
        await trzInicializarMapa();
        await trzCargar();
    } catch (err) {
        console.error(err);
        container.innerHTML = '<div class="alert alert-danger">' + err.message + '</div>';
    }
}

async function trzCargarUsuarios() {
    try {
        const [aux, tec] = await Promise.all([
            fetch('/api/usuarios/rol/auxiliar_agronomo').then(r => r.ok ? r.json() : { data: [] }),
            fetch('/api/usuarios/rol/tecnico_agronomo').then(r => r.ok ? r.json() : { data: [] }),
        ]);
        const usuarios = [].concat(aux.data || aux.usuarios || [], tec.data || tec.usuarios || []);
        const sel = document.getElementById('trz-filtro-usuario');
        if (sel) {
            sel.innerHTML = '<option value="">Todos</option>' +
                usuarios.map(function (u) { return '<option value="' + u.id + '">' + escapeT(u.nombre_completo) + '</option>'; }).join('');
        }
    } catch (_) {}
}

async function trzInicializarMapa() {
    const el = document.getElementById('trz-mapa');
    if (!el || typeof L === 'undefined') return;
    trzMapInstance = L.map('trz-mapa', { attributionControl: false }).setView([-17.7833, -63.1821], 14);
    const plantilla = 'https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/{z}/{x}/{y}?access_token=' + TAREAS_MAPBOX_TOKEN;
    L.tileLayer(plantilla, { maxZoom: 19 }).addTo(trzMapInstance);
    await trzDibujarLotesYEncuadrar();
    await trzCargarCapasTeselas();
}

// Ortofotos ya teseladas (mismo registro que usa "Ver Mapas") — capas
// permanentes, se cargan solas cada vez que se abre este mapa.
async function trzCargarCapasTeselas() {
    if (!trzMapInstance) return;
    try {
        const res = await fetch('/api/mapas/tiles');
        if (!res.ok) return;
        const { data } = await res.json();
        (data || []).forEach(function (capa) {
            if (capa.seleccionable && capa.visiblePorDefecto !== true) return;
            L.tileLayer(capa.url, {
                minZoom: capa.minZoom || 10,
                maxZoom: capa.maxZoom || 21,
                maxNativeZoom: capa.maxZoom || 21,
                bounds: capa.bounds ? [[capa.bounds.south, capa.bounds.west], [capa.bounds.north, capa.bounds.east]] : undefined,
            }).addTo(trzMapInstance);
        });
    } catch (e) {
        console.warn('[Trazabilidad] No se pudieron cargar las capas de teselas:', e.message);
    }
}

// Traza el contorno de los lotes (solo borde, igual que en Asignar Análisis)
// y encuadra el mapa a la finca completa, en vez de quedarse en el punto
// genérico de Santa Cruz hasta que se active una capa de recorrido.
async function trzDibujarLotesYEncuadrar() {
    if (!trzMapInstance) return;
    try {
        const res = await fetch('/api/mapas/lotes/todos');
        if (!res.ok) return;
        const { data: lotes } = await res.json();
        const todosLosPuntos = [];
        (lotes || []).forEach(function (lote) {
            const coords = (lote.coordenadas || []).map(function (p) { return [p[1], p[0]]; });
            if (!coords.length) return;
            L.polygon(coords, { color: lote.color || '#fbbf24', weight: 1.5, opacity: 0.6, fill: false })
                .bindTooltip(lote.nombre, { sticky: true, className: 'leaflet-lote-label' })
                .addTo(trzMapInstance);
            todosLosPuntos.push.apply(todosLosPuntos, coords);
        });
        if (todosLosPuntos.length) {
            trzMapInstance.fitBounds(todosLosPuntos, { padding: [20, 20], maxZoom: 16 });
        }
    } catch (_) {}
}

function trzFormatDuracion(seg) {
    if (!seg && seg !== 0) return '—';
    const m = Math.floor(seg / 60), s = seg % 60;
    return m > 0 ? (m + ' min ' + s + 's') : (s + 's');
}

function trzFormatDistancia(m) {
    if (!m && m !== 0) return '—';
    return m >= 1000 ? (m / 1000).toFixed(2) + ' km' : Math.round(m) + ' m';
}

function trzLimpiarFiltros() {
    const usuario = document.getElementById('trz-filtro-usuario');
    const desde = document.getElementById('trz-filtro-desde');
    const hasta = document.getElementById('trz-filtro-hasta');
    if (usuario) usuario.value = '';
    if (desde) desde.value = '';
    if (hasta) hasta.value = '';
    trzCargar();
}

async function trzCargar() {
    const lista = document.getElementById('trz-lista');
    if (lista) lista.innerHTML = '<div class="trz-lista-vacia"><i class="fas fa-spinner fa-spin"></i> Cargando...</div>';

    const usuario = document.getElementById('trz-filtro-usuario') ? document.getElementById('trz-filtro-usuario').value : '';
    const desde = document.getElementById('trz-filtro-desde') ? document.getElementById('trz-filtro-desde').value : '';
    const hasta = document.getElementById('trz-filtro-hasta') ? document.getElementById('trz-filtro-hasta').value : '';
    const params = new URLSearchParams();
    if (usuario) params.set('usuario_id', usuario);
    if (desde) params.set('desde', desde);
    if (hasta) params.set('hasta', hasta);

    // Filtro de un solo uso al venir de "Ver recorrido en el mapa" desde un análisis
    const filtroPendiente = window._trzAbrirFiltro;
    if (filtroPendiente && !usuario && !desde && !hasta) {
        if (filtroPendiente.tarea_id) params.set('tarea_id', filtroPendiente.tarea_id);
        else if (filtroPendiente.evaluacion_id) params.set('evaluacion_id', filtroPendiente.evaluacion_id);
    }

    try {
        const res = await fetch('/api/monitoreo/recorridos?' + params.toString());
        if (!res.ok) throw new Error('Error al obtener recorridos');
        const data = await res.json();
        trzData = data.data || [];
        trzRenderLista();
        if (filtroPendiente) {
            window._trzAbrirFiltro = null;
            if (trzData.length) trzToggleCapa(trzData[0].id, trzColores[0]);
            else if (window.showToast) window.showToast('Ese análisis no tiene un recorrido GPS asociado.', 'warning');
        }
    } catch (err) {
        if (lista) lista.innerHTML = '<div class="alert alert-danger" style="font-size:.8rem;">' + err.message + '</div>';
    }
}

function trzActualizarKpis() {
    const setTxt = function (id, v) { const el = document.getElementById(id); if (el) el.textContent = v; };
    let totalAnalisis = 0, totalDistancia = 0;
    const personas = new Set();
    trzData.forEach(function (r) {
        totalAnalisis += parseInt(r.evaluaciones, 10) || (r.evaluacion_id ? 1 : 0);
        totalDistancia += Number(r.distancia_m) || 0;
        if (r.usuario_id) personas.add(r.usuario_id);
    });
    setTxt('trz-kpi-recorridos', trzData.length);
    setTxt('trz-kpi-analisis', totalAnalisis);
    setTxt('trz-kpi-distancia', trzFormatDistancia(totalDistancia));
    setTxt('trz-kpi-personas', personas.size);
}

function trzRenderLista() {
    const lista = document.getElementById('trz-lista');
    const contador = document.getElementById('trz-contador');
    if (contador) contador.textContent = trzData.length;
    trzActualizarKpis();
    const hint = document.getElementById('trz-mapa-hint');
    if (hint) hint.style.display = trzCapas.size ? 'none' : '';
    if (!lista) return;

    trzCapas.forEach(function (capa, id) { if (!trzData.some(function (r) { return r.id === id; })) trzQuitarCapa(id); });

    if (!trzData.length) {
        lista.innerHTML = '<div class="trz-lista-vacia"><i class="fas fa-route"></i>Sin recorridos para estos filtros.</div>';
        return;
    }

    lista.innerHTML = trzData.map(function (r, i) {
        const activa = trzCapas.has(r.id);
        const color = trzColores[i % trzColores.length];
        const fecha = r.iniciado_en || r.created_at;
        const fechaTxt = fecha ? new Date(fecha).toLocaleString('es-BO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
        const tipoTxt = r.tipo === 'libre' ? 'Recorrido libre' : (r.tarea_titulo || r.titulo || 'Tarea');
        const numAnalisis = parseInt(r.evaluaciones, 10) || (r.evaluacion_id ? 1 : 0);
        const tieneAnalisis = numAnalisis > 0;
        return '' +
        '<div class="trz-capa-row ' + (activa ? 'activa' : '') + '" onclick="trzToggleCapa(' + r.id + ', \'' + color + '\')" data-id="' + r.id + '">' +
            '<div class="trz-capa-color" style="background:' + (activa ? color : '#cbd5e1') + ';"></div>' +
            '<div style="flex:1;min-width:0;">' +
                '<div class="trz-capa-titulo">' + escapeT(r.usuario_nombre || 'Usuario') + (r.lote_nombre ? ' · ' + escapeT(r.lote_nombre) : '') + '</div>' +
                '<div class="trz-capa-meta">' + escapeT(tipoTxt) + '</div>' +
                '<div class="trz-capa-meta">' + fechaTxt + ' · ' + trzFormatDistancia(r.distancia_m) + ' · ' + trzFormatDuracion(r.duracion_s) + ' · ' + (r.n_puntos || 0) + ' puntos GPS</div>' +
                (tieneAnalisis ? '<span class="trz-capa-analisis"><i class="fas fa-clipboard-check"></i>' + numAnalisis + (numAnalisis === 1 ? ' análisis' : ' análisis') + '</span>' : '') +
                (tieneAnalisis ? '<button class="btn btn-secondary trz-btn-analisis" onclick="event.stopPropagation();trzVerAnalisis(' + r.id + ')"><i class="fas fa-clipboard-list"></i> Ver análisis</button>' : '') +
            '</div>' +
        '</div>';
    }).join('');
}

function trzToggleCapa(id, color) {
    if (trzCapas.has(id)) { trzQuitarCapa(id); trzRenderLista(); return; }
    const recorrido = trzData.find(function (r) { return r.id === id; });
    if (!recorrido || !trzMapInstance) return;

    const puntos = (recorrido.puntos || []).map(function (p) { return [p.lat, p.lng]; });
    if (!puntos.length) { if (window.showToast) window.showToast('Este recorrido no tiene puntos GPS.', 'warning'); return; }

    const polyline = L.polyline(puntos, { color: color, weight: 4, opacity: 0.85 }).addTo(trzMapInstance);
    polyline.bindTooltip(escapeT(recorrido.usuario_nombre || '') + ' — ' + trzFormatDistancia(recorrido.distancia_m), { sticky: true });

    const marcadores = [];
    marcadores.push(L.circleMarker(puntos[0], { radius: 7, color: '#fff', weight: 2, fillColor: '#16a34a', fillOpacity: 1 })
        .bindTooltip('Inicio', { direction: 'top' }).addTo(trzMapInstance));
    if (puntos.length > 1) {
        marcadores.push(L.circleMarker(puntos[puntos.length - 1], { radius: 7, color: '#fff', weight: 2, fillColor: '#dc2626', fillOpacity: 1 })
            .bindTooltip('Fin', { direction: 'top' }).addTo(trzMapInstance));
    }
    (recorrido.waypoints || []).forEach(function (w) {
        marcadores.push(L.marker([w.lat, w.lng], {
            icon: L.divIcon({ className: '', html: '<i class="fas fa-flag" style="color:#f59e0b;font-size:16px;text-shadow:0 0 2px #fff;"></i>', iconSize: [16, 16] }),
        }).bindTooltip(escapeT(w.nota || 'Punto de interés')).addTo(trzMapInstance));
    });

    trzCapas.set(id, { polyline: polyline, marcadores: marcadores });
    trzMapInstance.fitBounds(L.featureGroup([polyline].concat(marcadores)).getBounds(), { padding: [30, 30], maxZoom: 17 });
    trzRenderLista();
}

function trzQuitarCapa(id) {
    const capa = trzCapas.get(id);
    if (!capa || !trzMapInstance) return;
    trzMapInstance.removeLayer(capa.polyline);
    capa.marcadores.forEach(function (m) { trzMapInstance.removeLayer(m); });
    trzCapas.delete(id);
}

// Muestra el/los análisis (formulario, hallazgos, fotos, audio) ligados al
// recorrido: por tarea_id si la tenía, si no por evaluacion_id (recorrido
// libre de un auxiliar). Reutiliza el mismo render que "Resumen de Análisis".
async function trzVerAnalisis(recorridoId) {
    const recorrido = trzData.find(function (r) { return r.id === recorridoId; });
    if (!recorrido) return;

    const body = document.getElementById('trz-analisis-body');
    const titulo = document.getElementById('trz-analisis-titulo');
    if (titulo) titulo.textContent = escapeT(recorrido.usuario_nombre || 'Análisis') + ' — ' + (recorrido.lote_nombre || recorrido.tarea_titulo || 'Recorrido libre');
    if (body) body.innerHTML = '<div style="text-align:center;padding:20px;color:#94a3b8;"><i class="fas fa-spinner fa-spin"></i> Cargando análisis...</div>';
    document.getElementById('modal-trz-analisis')?.classList.add('show');

    try {
        const res = await fetch('/api/monitoreo/evaluaciones');
        if (!res.ok) throw new Error('Error al obtener las evaluaciones');
        const data = await res.json();
        const todas = data.data || [];
        const coincidentes = todas.filter(function (ev) {
            if (recorrido.tarea_id) return ev.tarea_id === recorrido.tarea_id;
            if (recorrido.local_uuid && ev.recorrido_local_uuid === recorrido.local_uuid) return true;
            return recorrido.evaluacion_id && ev.id === recorrido.evaluacion_id;
        });

        if (!coincidentes.length) {
            if (body) body.innerHTML = '<p style="color:#94a3b8;">No se encontró un análisis ligado a este recorrido.</p>';
            return;
        }

        if (body) {
            body.innerHTML = coincidentes.map(function (ev, i) {
                const separador = i > 0 ? '<hr style="margin:18px 0;border-color:var(--border-color,#e2e8f0);">' : '';
                return separador + construirDetalleEvaluacionHtml(ev, { ocultarBotonRecorrido: true });
            }).join('');
        }
    } catch (err) {
        if (body) body.innerHTML = '<div class="alert alert-danger">' + err.message + '</div>';
    }
}

function trzCerrarModalAnalisis() {
    document.getElementById('modal-trz-analisis')?.classList.remove('show');
}

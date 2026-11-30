/**
 * Lógica del frontend para el módulo de Monitoreo (evaluaciones fitosanitarias)
 * (evaluaciones capturadas desde la app móvil — plagas, enfermedades, malezas)
 */

let fitoEvaluaciones = [];
let fitoEvaluacionesFiltradas = [];

const TIPO_LABEL = {
    lepidoptero: 'Lepidópteros',
    enfermedad: 'Enfermedades',
    otra_plaga: 'Otras Plagas',
    maleza: 'Malezas',
    plaga: 'Plagas (registro antiguo)', // evaluaciones guardadas antes de separar Lepidópteros/Otras Plagas
};

const TIPO_ICON = {
    lepidoptero: 'fa-worm',
    enfermedad: 'fa-disease',
    otra_plaga: 'fa-bug',
    maleza: 'fa-seedling',
    plaga: 'fa-bug',
};

const NIVEL_ORDEN = { Alto: 3, Medio: 2, Bajo: 1 };
const NIVEL_COLOR = { Alto: '#dc2626', Medio: '#d97706', Bajo: '#16a34a' };

// ─── Mapa general: dónde se hizo cada evaluación ──────────────────────────────
let _fitoMapa = null;
let _fitoLotesCache = [];
let _fitoMarcadores = {}; // evaluacionId -> L.Marker

/**
 * Punto de entrada del módulo (registrado en navigation.js → viewLoaders)
 */
async function loadFitosanitario(container) {
    try {
        const response = await fetch('/frontend/views/erp/fitosanitario/lista.html');
        if (!response.ok) throw new Error('Error al cargar la vista de fitosanitario');

        container.innerHTML = await response.text();

        // navigation.js reemplaza el HTML de este contenedor cada vez que se
        // entra a la vista — el <div id="fito-mapa-general"> viejo (donde
        // vivía el mapa de Leaflet) queda destruido, pero _fitoMapa seguía
        // apuntando a esa instancia vieja. Sin este reseteo, la segunda vez
        // que se entra a Monitoreo, _fitoInicializarMapa() veía _fitoMapa ya
        // "lleno" y no volvía a crear el mapa en el nuevo contenedor — por
        // eso se veía una vez sí y la siguiente no.
        _fitoMapa = null;
        _fitoMarcadores = {};
        _fitoCapas = {};
        _fitoCapaCargada = {};
        _fitoBaseLayer = null;
        _fitoDetenerVivo();

        await loadFitosanitarioEvaluaciones();
    } catch (error) {
        console.error(error);
        container.innerHTML = `<div class="alert alert-danger">${error.message}</div>`;
    }
}

/**
 * Descarga las evaluaciones desde el backend y refresca toda la vista
 */
async function loadFitosanitarioEvaluaciones() {
    const listaContainer = document.getElementById('fito-lista-container');
    if (listaContainer) {
        listaContainer.innerHTML = '<div class="loading-view"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Cargando evaluaciones...</p></div>';
    }

    try {
        const response = await fetch('/api/monitoreo/evaluaciones');
        if (!response.ok) throw new Error('No se pudieron cargar las evaluaciones');

        const data = await response.json();
        fitoEvaluaciones = data.data || [];
        fitoEvaluaciones.forEach((ev) => (ev.hallazgos || []).forEach((h) => {
            if (!h.nivel) h.nivel = _fitoNivelDesdePorcentaje(h.porcentaje);
        }));
        fitoEvaluacionesFiltradas = [...fitoEvaluaciones];

        renderFitosanitarioKPIs();
        renderFitosanitarioFiltroLotes();
        renderFitosanitarioLista();
        await _fitoInicializarMapa();
        _fitoActualizarMarcadores();
    } catch (error) {
        console.error(error);
        if (listaContainer) {
            listaContainer.innerHTML = `<div class="alert alert-danger">${error.message}</div>`;
        }
    }
}

/** Coordenadas de una evaluación: primero el punto GPS propio, si no, la
 * primera foto con GPS de sus hallazgos (evaluaciones antiguas antes de que
 * el punto quedara guardado directo en la evaluación). */
function _fitoUbicacionDe(ev) {
    if (ev.punto_lat != null && ev.punto_lng != null) {
        return { lat: Number(ev.punto_lat), lng: Number(ev.punto_lng) };
    }
    const foto = (ev.hallazgos || []).find((h) => h.lat != null && h.lng != null);
    return foto ? { lat: Number(foto.lat), lng: Number(foto.lng) } : null;
}

/** Plugin de rotación (leaflet-rotate) — se carga solo al entrar a Monitoreo,
 * para no tocar el comportamiento de los mapas de los demás módulos. Si no
 * carga (sin internet, bloqueo), el mapa funciona igual, solo sin girar. */
let _fitoRotatePromesa = null;
function _fitoCargarRotate() {
    if (typeof L !== 'undefined' && L.Map && L.Map.prototype.setBearing) return Promise.resolve(true);
    if (_fitoRotatePromesa) return _fitoRotatePromesa;
    _fitoRotatePromesa = new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = 'https://unpkg.com/leaflet-rotate@0.2.8/dist/leaflet-rotate-src.js';
        s.onload = () => resolve(true);
        s.onerror = () => { _fitoRotatePromesa = null; resolve(false); };
        document.head.appendChild(s);
    });
    return _fitoRotatePromesa;
}

let _fitoMapaPuedeGirar = false;

// Capas: una L.layerGroup por cada cosa que se puede prender/apagar.
let _fitoCapas = {};
let _fitoCapaCargada = {};
let _fitoBaseId = 'sat';
let _fitoBaseLayer = null;
let _fitoVivoTimer = null;

const FITO_CAPAS_DEFECTO = { lotes: true, eval: true, recorridos: false, visitas: false, orto: false, vivo: false };
const FITO_ESTADO_VISITA = { pendiente: '#f59e0b', en_proceso: '#2563eb', completado: '#16a34a', cancelado: '#94a3b8', retrasado: '#dc2626' };
const FITO_COLORES_RECORRIDO = ['#16a34a', '#2563eb', '#db2777', '#f59e0b', '#7c3aed', '#0891b2', '#ea580c'];

function _fitoPref(clave, defecto) {
    try { const v = localStorage.getItem('fito_mapa_' + clave); return v === null ? defecto : JSON.parse(v); } catch (_) { return defecto; }
}
function _fitoGuardarPref(clave, valor) {
    try { localStorage.setItem('fito_mapa_' + clave, JSON.stringify(valor)); } catch (_) { /* opcional */ }
}

/** Nivel Bajo/Medio/Alto derivado del % (mismos umbrales que la app móvil).
 * Las evaluaciones nuevas llegan solo con porcentaje. */
function _fitoNivelDesdePorcentaje(p) {
    if (p == null) return null;
    const n = Number(p);
    if (n >= 66) return 'Alto';
    if (n >= 33) return 'Medio';
    return n > 0 ? 'Bajo' : null;
}

function _fitoCrearBase(id) {
    if (id === 'sat' && typeof TAREAS_MAPBOX_TOKEN !== 'undefined') {
        return L.tileLayer('https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/{z}/{x}/{y}?access_token=' + TAREAS_MAPBOX_TOKEN, { maxZoom: 19 });
    }
    return null; // 'blanco'
}

/** Estilo de los lotes según el fondo. En satélite se dibujan con borde
 * blanco + un contorno oscuro debajo (casing), para que se vean tanto sobre
 * imagen oscura como clara; en blanco, con un relleno gris suave. */
function _fitoEstiloLote(casing) {
    if (_fitoBaseId === 'blanco') {
        return casing
            ? { opacity: 0, fill: false }
            : { color: '#475569', weight: 1.5, opacity: 0.9, fillColor: '#f1f5f9', fillOpacity: 1 };
    }
    return casing
        ? { color: '#0f172a', weight: 5.5, opacity: 0.45, fill: false }
        : { color: '#ffffff', weight: 2.2, opacity: 1, fillColor: '#ffffff', fillOpacity: 0.1 };
}

function fitoCambiarBase(id) {
    if (!_fitoMapa) return;
    _fitoBaseId = id;
    _fitoGuardarPref('base', id);
    if (_fitoBaseLayer) { _fitoMapa.removeLayer(_fitoBaseLayer); _fitoBaseLayer = null; }
    _fitoBaseLayer = _fitoCrearBase(id);
    if (_fitoBaseLayer) _fitoBaseLayer.addTo(_fitoMapa).bringToBack();
    document.getElementById('fito-mapa-general').style.background = id === 'blanco' ? '#ffffff' : '#e5e7eb';
    if (_fitoCapas.lotes) _fitoCapas.lotes.eachLayer((l) => l.setStyle(_fitoEstiloLote(!!l._fitoCasing)));
}

async function fitoToggleCapa(nombre, activa) {
    if (!_fitoMapa || !_fitoCapas[nombre]) return;
    const prefs = _fitoPref('capas', {});
    prefs[nombre] = activa;
    _fitoGuardarPref('capas', prefs);

    if (!activa) {
        _fitoMapa.removeLayer(_fitoCapas[nombre]);
        if (nombre === 'vivo') _fitoDetenerVivo();
        return;
    }
    _fitoCapas[nombre].addTo(_fitoMapa);
    if (nombre === 'recorridos') await _fitoCargarRecorridos();
    if (nombre === 'visitas') await _fitoCargarVisitas();
    if (nombre === 'orto') await _fitoCargarOrtofotos();
    if (nombre === 'vivo') await _fitoCargarVivo();
}

function _fitoAvisar(msg, tipo) {
    if (window.showToast) window.showToast(msg, tipo || 'warning');
}

async function _fitoCargarRecorridos() {
    const grupo = _fitoCapas.recorridos;
    grupo.clearLayers();
    const params = new URLSearchParams({ limit: '100' });
    const desde = document.getElementById('fito-filter-desde')?.value;
    const hasta = document.getElementById('fito-filter-hasta')?.value;
    if (desde) params.set('desde', desde);
    else params.set('desde', new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
    if (hasta) params.set('hasta', hasta);
    try {
        const res = await fetch('/api/monitoreo/recorridos?' + params.toString());
        if (res.status === 403) throw new Error('Tu rol no tiene permiso para ver recorridos.');
        if (!res.ok) throw new Error('No se pudieron cargar los recorridos.');
        const { data } = await res.json();
        (data || []).forEach((r, i) => {
            const pts = (r.puntos || []).map((p) => [p.lat, p.lng]);
            if (pts.length < 2) return;
            L.polyline(pts, { color: FITO_COLORES_RECORRIDO[i % FITO_COLORES_RECORRIDO.length], weight: 4, opacity: 0.85, pane: 'fitoRutas' })
                .bindTooltip(`${escapeHtml(r.usuario_nombre || 'Recorrido')} — ${formatFecha(r.iniciado_en || r.created_at)}`, { sticky: true })
                .addTo(grupo);
        });
        if (!(data || []).length) _fitoAvisar('No hay recorridos en ese rango de fechas.', 'info');
    } catch (err) {
        _fitoAvisar(err.message);
        const cb = document.getElementById('fito-ov-recorridos');
        if (cb) cb.checked = false;
        _fitoMapa.removeLayer(grupo);
    }
}

async function _fitoCargarVisitas() {
    const grupo = _fitoCapas.visitas;
    grupo.clearLayers();
    try {
        const res = await fetch('/api/monitoreo/tareas');
        if (res.status === 403) throw new Error('Tu rol no tiene permiso para ver las visitas asignadas.');
        if (!res.ok) throw new Error('No se pudieron cargar las visitas asignadas.');
        const { data } = await res.json();
        (data || []).forEach((t) => {
            const color = FITO_ESTADO_VISITA[t.estado_visual] || FITO_ESTADO_VISITA.pendiente;
            const puntos = Array.isArray(t.puntos_gps) && t.puntos_gps.length
                ? t.puntos_gps : (t.lat != null && t.lng != null ? [{ lat: t.lat, lng: t.lng }] : []);
            puntos.forEach((p, i) => {
                if (p.lat == null || p.lng == null) return;
                L.circleMarker([Number(p.lat), Number(p.lng)], { radius: i === 0 ? 9 : 6, color: '#fff', weight: 2, fillColor: color, fillOpacity: 0.9, pane: 'fitoPuntos' })
                    .bindPopup(`<strong>${escapeHtml(t.titulo)}</strong><br>${escapeHtml(t.lote_nombre || 'Sin lote')}<br>` +
                        `Asignada a: ${escapeHtml(t.asignado_a_nombre || '-')}<br><span style="color:${color};font-weight:700;">${escapeHtml(t.estado_visual || t.estado)}</span>`)
                    .addTo(grupo);
            });
        });
    } catch (err) {
        _fitoAvisar(err.message);
        const cb = document.getElementById('fito-ov-visitas');
        if (cb) cb.checked = false;
        _fitoMapa.removeLayer(grupo);
    }
}

async function _fitoCargarOrtofotos() {
    if (_fitoCapaCargada.orto) return;
    try {
        const res = await fetch('/api/mapas/tiles');
        const { data } = res.ok ? await res.json() : { data: [] };
        (data || []).forEach((capa) => {
            if (capa.seleccionable && capa.visiblePorDefecto !== true) return;
            L.tileLayer(capa.url, {
                minZoom: capa.minZoom || 10, maxZoom: capa.maxZoom || 21, maxNativeZoom: capa.maxZoom || 21,
                bounds: capa.bounds ? [[capa.bounds.south, capa.bounds.west], [capa.bounds.north, capa.bounds.east]] : undefined,
            }).addTo(_fitoCapas.orto);
        });
        _fitoCapaCargada.orto = true;
        if (!(data || []).length) _fitoAvisar('No hay ortofotos registradas todavía.', 'info');
    } catch (_) { _fitoAvisar('No se pudieron cargar las ortofotos.'); }
}

function _fitoDetenerVivo() {
    if (_fitoVivoTimer) { clearInterval(_fitoVivoTimer); _fitoVivoTimer = null; }
}

async function _fitoCargarVivo() {
    const grupo = _fitoCapas.vivo;
    try {
        const res = await fetch('/api/monitoreo/posiciones');
        if (!res.ok) throw new Error('No se pudo cargar la posición de los técnicos.');
        const { data } = await res.json();
        grupo.clearLayers();
        (data || []).forEach((p) => {
            const partes = String(p.nombre_completo || '?').trim().split(/\s+/);
            const iniciales = (partes[0][0] + (partes[1] ? partes[1][0] : '')).toUpperCase();
            L.marker([p.lat, p.lng], {
                icon: L.divIcon({
                    className: '',
                    html: `<div style="width:34px;height:34px;border-radius:50%;background:#16a34a;border:3px solid #fff;color:#fff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 6px rgba(22,163,74,.25),0 2px 5px rgba(0,0,0,.4);">${escapeHtml(iniciales)}</div>`,
                    iconSize: [34, 34], iconAnchor: [17, 17],
                }),
            }).bindPopup(`<strong>${escapeHtml(p.nombre_completo)}</strong><br>${p.tarea_titulo ? 'Tarea: ' + escapeHtml(p.tarea_titulo) + '<br>' : ''}Últ. señal: ${new Date(p.updated_at).toLocaleTimeString('es-BO')}`)
              .addTo(grupo);
        });
        if (!(data || []).length) _fitoAvisar('No hay técnicos con señal activa en los últimos 10 minutos.', 'info');
    } catch (err) {
        _fitoAvisar(err.message);
    }
    _fitoDetenerVivo();
    _fitoVivoTimer = setInterval(() => {
        if (!document.getElementById('fito-mapa-general') || !_fitoMapa || !_fitoMapa.hasLayer(_fitoCapas.vivo)) { _fitoDetenerVivo(); return; }
        _fitoCargarVivo();
    }, 30000);
}

/** true si seguimos en la vista de Monitoreo — hay varios `await` en esta
 * inicialización (plugin de rotación, lista de lotes) y mientras tanto la
 * persona puede haber navegado a otra pantalla, que reemplaza este HTML por
 * completo. Sin este chequeo después de cada `await`, el código de más abajo
 * seguía escribiendo sobre elementos que ya no existen ("Cannot set
 * properties of null"). */
function _fitoVistaSigueActiva() {
    return !!document.getElementById('fito-mapa-general');
}

async function _fitoInicializarMapa() {
    if (typeof L === 'undefined' || _fitoMapa) return;
    _fitoMapaPuedeGirar = await _fitoCargarRotate();
    if (!_fitoVistaSigueActiva() || _fitoMapa) return;

    const contenedor = document.getElementById('fito-mapa-general');
    if (!contenedor || _fitoMapa) return;

    _fitoMapa = L.map(contenedor, Object.assign(
        { attributionControl: false, zoomSnap: 0.25, zoomControl: false },
        _fitoMapaPuedeGirar ? { rotate: true, touchRotate: true, bearing: 0, rotateControl: false } : {}
    )).setView([-17.7833, -63.1821], 14);

    // Orden vertical: lotes al fondo, rutas en medio, puntos (evaluaciones, visitas, técnicos) arriba.
    _fitoMapa.createPane('fitoLotes').style.zIndex = 410;
    _fitoMapa.createPane('fitoRutas').style.zIndex = 430;
    _fitoMapa.createPane('fitoPuntos').style.zIndex = 450;
    // leaflet-rotate solo gira el satelital (tilePane) y overlayPane: son los
    // únicos que mete dentro de su "rotatePane" al armar el mapa. Los carriles
    // que creamos después (map.createPane) quedan afuera de ese carril y por
    // eso los lotes/evaluaciones/recorridos se quedaban fijos mientras la
    // imagen satelital giraba — se ven "desprendidos" del mapa al rotar. Se
    // mueven manualmente adentro de rotatePane para que giren junto con todo.
    // OJO: los L.marker (iniciales, técnicos en vivo) NO se ponen en un carril propio.
    // leaflet-rotate ya calcula su posición para el markerPane estándar; dentro de
    // rotatePane se rotarían dos veces y quedarían corridos ~100 px al girar el mapa.
    if (_fitoMapaPuedeGirar && _fitoMapa._rotatePane) {
        ['fitoLotes', 'fitoRutas', 'fitoPuntos'].forEach((nombre) => {
            _fitoMapa._rotatePane.appendChild(_fitoMapa.getPane(nombre));
        });
    }

    _fitoCapas = {};
    _fitoCapaCargada = {};
    ['lotes', 'eval', 'recorridos', 'visitas', 'orto', 'vivo'].forEach((n) => { _fitoCapas[n] = L.layerGroup(); });

    document.querySelectorAll('.fito-giro').forEach((b) => { b.style.display = _fitoMapaPuedeGirar ? '' : 'none'; });

    // Fondo y capas: se recuerda lo último que eligió esta persona.
    _fitoBaseId = _fitoPref('base', 'sat');
    if (!['sat', 'blanco'].includes(_fitoBaseId)) _fitoBaseId = 'sat';
    const radio = document.querySelector(`input[name="fito-base"][value="${_fitoBaseId}"]`);
    if (radio) radio.checked = true;
    fitoCambiarBase(_fitoBaseId);

    try {
        const res = await fetch('/api/mapas/lotes/todos');
        if (res.ok) {
            const { data: lotes } = await res.json();
            _fitoLotesCache = lotes || [];
            // Etiqueta solo al pasar el mouse (no permanente): con decenas de lotes,
            // dibujar todas las etiquetas fijas de una vez hacía lenta esta pantalla.
            _fitoLotesCache.forEach((l) => {
                const coords = (l.coordenadas || []).map((p) => [p[1], p[0]]);
                if (!coords.length) return;
                const contorno = L.polygon(coords, Object.assign({ pane: 'fitoLotes', interactive: false }, _fitoEstiloLote(true)));
                contorno._fitoCasing = true;
                contorno.addTo(_fitoCapas.lotes);
                const poligono = L.polygon(coords, Object.assign({ pane: 'fitoLotes' }, _fitoEstiloLote(false)))
                    .bindTooltip(l.nombre, { sticky: true, direction: 'top', offset: [0, -14], className: 'pintado-lote-etiqueta' })
                    .addTo(_fitoCapas.lotes);
                // Al pasar el mouse, el borde del lote se marca en amarillo.
                poligono.on('mouseover', () => poligono.setStyle({ color: '#facc15', weight: 4 }));
                poligono.on('mouseout', () => poligono.setStyle(_fitoEstiloLote(false)));
            });
        }
    } catch (e) { /* sin lotes de fondo, se muestran igual los puntos */ }

    if (!_fitoVistaSigueActiva()) return;

    const leyenda = document.getElementById('fito-mapa-leyenda');
    if (leyenda) {
        leyenda.innerHTML = Object.entries(NIVEL_COLOR).map(([nivel, color]) => `
            <span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${color};margin-right:5px;"></span>${nivel}</span>
        `).join('') + `<span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#64748b;margin-right:5px;"></span>Sin hallazgos</span><span style="color:#475569;"><b>Letras</b> = iniciales del técnico</span>`;
    }

    const prefs = Object.assign({}, FITO_CAPAS_DEFECTO, _fitoPref('capas', {}));
    for (const nombre of Object.keys(_fitoCapas)) {
        if (!_fitoVistaSigueActiva()) return;
        const cb = document.getElementById('fito-ov-' + nombre);
        if (cb) cb.checked = !!prefs[nombre];
        if (prefs[nombre]) await fitoToggleCapa(nombre, true);
    }

    fitoJoystickInit();
    fitoFiltrosInit();
    fitoKpisInit();
    fitoActualizarBadgeFiltros();
    setTimeout(() => _fitoMapa && _fitoMapa.invalidateSize(), 150);
    // Si el contenedor cambia de tamaño (ventana, pantalla completa, fuentes que
    // cargan tarde), Leaflet debe recalcular o queda una franja sin imagen.
    if (typeof ResizeObserver !== 'undefined') {
        const mapaActual = _fitoMapa;
        new ResizeObserver(() => { if (_fitoMapa === mapaActual) mapaActual.invalidateSize(); }).observe(contenedor);
    }
}

/** Iniciales del técnico que hizo el monitoreo, para verlo de un vistazo en el
 * mapa. "EDWIN MEJIA ARNEZ" → "EM", "aux_demo" → "AD", "Franklin" → "FR". */
function _fitoIniciales(nombre) {
    const partes = String(nombre || '').trim().split(/[\s_.\-]+/).filter(Boolean);
    if (!partes.length) return '?';
    const ini = partes.length >= 2 ? partes[0][0] + partes[1][0] : partes[0].slice(0, 2);
    return ini.toUpperCase();
}

function _fitoActualizarMarcadores() {
    if (!_fitoMapa || !_fitoCapas.eval) return;

    _fitoCapas.eval.clearLayers();
    _fitoMarcadores = {};

    const puntos = [];
    let sinUbicacion = 0;

    fitoEvaluacionesFiltradas.forEach((ev) => {
        const ubic = _fitoUbicacionDe(ev);
        if (!ubic) { sinUbicacion++; return; }

        const nivel = nivelMaximoDeEvaluacion(ev);
        const color = NIVEL_COLOR[nivel] || '#64748b';
        const loteNombre = ev.lote_nombre_actual || ev.lote_nombre || (ev.lote_id ? `Lote ${ev.lote_id}` : 'Fuera de lote');

        const iniciales = _fitoIniciales(ev.evaluador);
        const marcador = L.marker([ubic.lat, ubic.lng], {
            icon: L.divIcon({
                className: '',
                html: `<div class="fito-ini" style="background:${color};">${escapeHtml(iniciales)}</div>`,
                iconSize: [30, 30], iconAnchor: [15, 15],
            }),
        }).addTo(_fitoCapas.eval);

        marcador.bindTooltip(`${escapeHtml(loteNombre)} · ${formatFecha(ev.fecha)}<br>${escapeHtml(ev.evaluador || '-')}`, { direction: 'top', offset: [0, -14] });
        marcador.on('click', () => fitoSeleccionarEvaluacion(ev.id, { centrar: false }));

        _fitoMarcadores[ev.id] = marcador;
        puntos.push([ubic.lat, ubic.lng]);
    });

    document.getElementById('fito-mapa-sin-ubicacion').style.display = sinUbicacion > 0 ? 'block' : 'none';
    _fitoAplicarEstiloMarcadores();
    if (puntos.length) _fitoMapa.fitBounds(puntos, { padding: [30, 30], maxZoom: 17 });
}

// ─── Controles del mapa: joystick, zoom, giro, ver todo y pantalla completa ───

/** Joystick circular: al arrastrar la perilla, el mapa se desplaza hacia ese
 * lado mientras se mantiene presionada (más lejos = más rápido). Funciona con
 * mouse y con el dedo, y respeta el giro del mapa. */
function fitoJoystickInit() {
    const base = document.getElementById('fito-joy');
    const perilla = document.getElementById('fito-joy-knob');
    if (!base || !perilla || base._listo) return;
    base._listo = true;

    const RADIO = 30;
    let activo = false, vx = 0, vy = 0, raf = null;

    const mover = (e) => {
        const r = base.getBoundingClientRect();
        let x = e.clientX - (r.left + r.width / 2);
        let y = e.clientY - (r.top + r.height / 2);
        const d = Math.hypot(x, y);
        if (d > RADIO) { x = (x / d) * RADIO; y = (y / d) * RADIO; }
        vx = x / RADIO; vy = y / RADIO;
        perilla.style.transform = `translate(${x}px, ${y}px)`;
    };
    const paso = () => {
        if (!activo) return;
        if (_fitoMapa && (vx || vy)) {
            const velocidad = 16;
            const c = _fitoMapa.getSize().divideBy(2);
            _fitoMapa.setView(_fitoMapa.containerPointToLatLng(c.add([vx * velocidad, vy * velocidad])), _fitoMapa.getZoom(), { animate: false });
        }
        raf = requestAnimationFrame(paso);
    };
    const fin = () => {
        activo = false; vx = vy = 0;
        perilla.style.transform = 'translate(0, 0)';
        cancelAnimationFrame(raf);
    };

    perilla.addEventListener('pointerdown', (e) => {
        activo = true;
        perilla.setPointerCapture(e.pointerId);
        mover(e);
        raf = requestAnimationFrame(paso);
        e.preventDefault();
    });
    perilla.addEventListener('pointermove', (e) => { if (activo) mover(e); });
    perilla.addEventListener('pointerup', fin);
    perilla.addEventListener('pointercancel', fin);
}

// ─── Panel de filtros flotante (movible) ──────────────────────────────────────

function fitoActualizarBadgeFiltros() {
    const badge = document.getElementById('fito-filtros-badge');
    if (!badge) return;
    const activos = ['lote', 'desde', 'hasta', 'tipo', 'nivel']
        .filter((k) => document.getElementById('fito-filter-' + k)?.value).length;
    badge.textContent = activos;
    badge.style.display = activos ? '' : 'none';
}

function fitoFiltrosMinimizar() { _fitoPanelMinimizar('fito-filtros', 'filtros'); }
function fitoKpisMinimizar() { _fitoPanelMinimizar('fito-kpis', 'kpis'); }

function _fitoPanelMinimizar(idPanel, clave) {
    const panel = document.getElementById(idPanel);
    const wrap = document.getElementById('fito-mapa-wrap');
    if (!panel) return;
    const min = panel.classList.toggle('minimizado');
    _fitoGuardarPref(clave + '_min', min);
    if (wrap) _fitoPanelAcotar(panel, wrap);
}

/** Deja el panel dentro de los límites del mapa (por si se achicó la ventana
 * o al expandirlo cerca del borde). */
function _fitoPanelAcotar(panel, wrap) {
    const maxX = Math.max(0, wrap.clientWidth - panel.offsetWidth);
    const maxY = Math.max(0, wrap.clientHeight - panel.offsetHeight);
    panel.style.left = Math.min(Math.max(0, panel.offsetLeft), maxX) + 'px';
    panel.style.top = Math.min(Math.max(0, panel.offsetTop), maxY) + 'px';
}

/** Hace arrastrable un panel flotante desde su cabecera (mouse o dedo). La
 * posición y si está minimizado se recuerdan entre visitas (`clave`_pos y
 * `clave`_min). `posDefecto(panel, wrap)` da la posición inicial si nunca se movió. */
function _fitoPanelMovible(panel, cabecera, wrap, clave, posDefecto) {
    if (!panel || !cabecera || !wrap || panel._listo) return;
    panel._listo = true;

    if (_fitoPref(clave + '_min', false)) panel.classList.add('minimizado');
    const pos = _fitoPref(clave + '_pos', null);
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
        panel.style.left = pos.x + 'px';
        panel.style.top = pos.y + 'px';
    } else if (posDefecto) {
        const d = posDefecto(panel, wrap);
        panel.style.left = d.x + 'px';
        panel.style.top = d.y + 'px';
    }
    _fitoPanelAcotar(panel, wrap);

    let arrastre = null;
    cabecera.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        arrastre = { dx: e.clientX - panel.offsetLeft, dy: e.clientY - panel.offsetTop };
        cabecera.setPointerCapture(e.pointerId);
        panel.classList.add('arrastrando');
        e.preventDefault();
    });
    cabecera.addEventListener('pointermove', (e) => {
        if (!arrastre) return;
        panel.style.left = (e.clientX - arrastre.dx) + 'px';
        panel.style.top = (e.clientY - arrastre.dy) + 'px';
        _fitoPanelAcotar(panel, wrap);
    });
    const soltar = () => {
        if (!arrastre) return;
        arrastre = null;
        panel.classList.remove('arrastrando');
        _fitoGuardarPref(clave + '_pos', { x: panel.offsetLeft, y: panel.offsetTop });
    };
    cabecera.addEventListener('pointerup', soltar);
    cabecera.addEventListener('pointercancel', soltar);
    window.addEventListener('resize', () => { if (document.body.contains(panel)) _fitoPanelAcotar(panel, wrap); });
}

function fitoFiltrosInit() {
    _fitoPanelMovible(document.getElementById('fito-filtros'), document.getElementById('fito-filtros-head'),
        document.getElementById('fito-mapa-wrap'), 'filtros', () => ({ x: 12, y: 12 }));
}

function fitoKpisInit() {
    // Por defecto abajo a la izquierda (arriba a la izquierda están los filtros).
    _fitoPanelMovible(document.getElementById('fito-kpis'), document.getElementById('fito-kpis-head'),
        document.getElementById('fito-mapa-wrap'), 'kpis',
        (panel, wrap) => ({ x: 12, y: Math.max(12, wrap.clientHeight - panel.offsetHeight - 12) }));
}

function fitoMapaZoom(delta) {
    if (_fitoMapa) _fitoMapa.setZoom(_fitoMapa.getZoom() + delta);
}

/** Gira el mapa; positivo = sentido horario. */
function fitoMapaGirar(grados) {
    if (!_fitoMapa || !_fitoMapa.setBearing) return;
    _fitoMapa.setBearing(_fitoMapa.getBearing() + grados);
}

function fitoMapaNorte() {
    if (_fitoMapa && _fitoMapa.setBearing) _fitoMapa.setBearing(0);
}

function fitoMapaVerTodo() {
    if (!_fitoMapa) return;
    const capas = [..._fitoCapas.lotes.getLayers().filter((l) => !l._fitoCasing), ...Object.values(_fitoMarcadores)];
    if (!capas.length) return;
    _fitoMapa.fitBounds(L.featureGroup(capas).getBounds(), { padding: [30, 30] });
}

function fitoMapaPantallaCompleta() {
    const wrap = document.getElementById('fito-mapa-wrap');
    if (!wrap || !_fitoMapa) return;
    const activa = wrap.classList.toggle('fito-mapa-full');
    const icono = document.querySelector('#fito-btn-full i');
    if (icono) icono.className = activa ? 'fas fa-compress' : 'fas fa-expand';
    setTimeout(() => _fitoMapa && _fitoMapa.invalidateSize(), 120);
}

function fitoCapasToggle() {
    document.getElementById('fito-capas-panel')?.classList.toggle('abierto');
}

/** Los indicadores de arriba sirven de atajo de filtro. */
function fitoKpiFiltro(cual) {
    const nivel = document.getElementById('fito-filter-nivel');
    if (!nivel) return;
    if (cual === 'alto') {
        nivel.value = 'Alto';
        applyFitosanitarioFiltros();
    } else {
        resetFitosanitarioFiltros();
    }
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const wrap = document.getElementById('fito-mapa-wrap');
        if (wrap && wrap.classList.contains('fito-mapa-full')) fitoMapaPantallaCompleta();
    }
});

/** Botón "Ver ubicación": lleva al mapa de arriba, centra y abre el globo de esa evaluación. */
function verUbicacionDeEvaluacion(evaluacionId) {
    const marcador = _fitoMarcadores[evaluacionId];
    if (!marcador || !_fitoMapa) {
        if (window.showToast) window.showToast('Esta evaluación no tiene coordenadas GPS', 'warning');
        else alert('Esta evaluación no tiene coordenadas GPS');
        return;
    }
    closeFitosanitarioModal();
    document.getElementById('fito-mapa-general')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    _fitoMapa.setView(marcador.getLatLng(), 17);
}

/**
 * Nivel más alto entre todos los hallazgos de una evaluación
 */
function nivelMaximoDeEvaluacion(evaluacion) {
    let max = null;
    for (const h of evaluacion.hallazgos || []) {
        if (h.nivel && (!max || NIVEL_ORDEN[h.nivel] > NIVEL_ORDEN[max])) {
            max = h.nivel;
        }
    }
    return max;
}

/**
 * Cuenta hallazgos por tipo y el nivel más alto encontrado en cada tipo
 * (independiente del nivel máximo de la evaluación completa).
 */
function contarHallazgosPorTipo(evaluacion) {
    const conteo = {
        lepidoptero: { cantidad: 0, nivelMax: null },
        enfermedad: { cantidad: 0, nivelMax: null },
        otra_plaga: { cantidad: 0, nivelMax: null },
        maleza: { cantidad: 0, nivelMax: null },
        plaga: { cantidad: 0, nivelMax: null },
    };
    for (const h of evaluacion.hallazgos || []) {
        const bucket = conteo[h.tipo];
        if (!bucket) continue;
        bucket.cantidad++;
        if (h.nivel && (!bucket.nivelMax || NIVEL_ORDEN[h.nivel] > NIVEL_ORDEN[bucket.nivelMax])) {
            bucket.nivelMax = h.nivel;
        }
    }
    return conteo;
}

function renderFitosanitarioKPIs() {
    const total = fitoEvaluaciones.length;
    let hallazgosAlto = 0;
    const lotesUnicos = new Set();
    let fechaMasReciente = null;

    for (const ev of fitoEvaluaciones) {
        lotesUnicos.add(ev.lote_id);
        for (const h of ev.hallazgos || []) {
            if (h.nivel === 'Alto') hallazgosAlto++;
        }
        if (ev.created_at && (!fechaMasReciente || new Date(ev.created_at) > new Date(fechaMasReciente))) {
            fechaMasReciente = ev.created_at;
        }
    }

    setText('fito-kpi-total', total);
    setText('fito-kpi-mini', total);
    setText('fito-kpi-alto', hallazgosAlto);
    setText('fito-kpi-lotes', lotesUnicos.size);
    setText('fito-kpi-ultima', fechaMasReciente ? formatFecha(fechaMasReciente) : '-');
}

function renderFitosanitarioFiltroLotes() {
    const select = document.getElementById('fito-filter-lote');
    if (!select) return;

    const valorActual = select.value;
    const lotesUnicos = new Map();
    for (const ev of fitoEvaluaciones) {
        if (ev.lote_id != null) {
            lotesUnicos.set(ev.lote_id, ev.lote_nombre_actual || ev.lote_nombre || `Lote ${ev.lote_id}`);
        }
    }

    select.innerHTML = '<option value="">Todos</option>' +
        Array.from(lotesUnicos.entries())
            .sort((a, b) => a[1].localeCompare(b[1]))
            .map(([id, nombre]) => `<option value="${id}">${escapeHtml(nombre)}</option>`)
            .join('');

    select.value = valorActual;
}

/**
 * Aplica los filtros seleccionados y vuelve a pintar la lista
 */
function applyFitosanitarioFiltros() {
    const lote = document.getElementById('fito-filter-lote')?.value || '';
    const desde = document.getElementById('fito-filter-desde')?.value || '';
    const hasta = document.getElementById('fito-filter-hasta')?.value || '';
    const tipo = document.getElementById('fito-filter-tipo')?.value || '';
    const nivel = document.getElementById('fito-filter-nivel')?.value || '';

    fitoEvaluacionesFiltradas = fitoEvaluaciones.filter((ev) => {
        if (lote && String(ev.lote_id) !== lote) return false;

        if (desde && ev.fecha && ev.fecha.slice(0, 10) < desde) return false;
        if (hasta && ev.fecha && ev.fecha.slice(0, 10) > hasta) return false;

        if (tipo || nivel) {
            const hallazgosCoinciden = (ev.hallazgos || []).some((h) => {
                if (tipo && h.tipo !== tipo) return false;
                if (nivel && h.nivel !== nivel) return false;
                return true;
            });
            if (!hallazgosCoinciden) return false;
        }

        return true;
    });

    renderFitosanitarioLista();
    fitoActualizarBadgeFiltros();
    if (_fitoMapa && _fitoCapas.recorridos && _fitoMapa.hasLayer(_fitoCapas.recorridos)) _fitoCargarRecorridos();
}

function resetFitosanitarioFiltros() {
    ['fito-filter-lote', 'fito-filter-desde', 'fito-filter-hasta', 'fito-filter-tipo', 'fito-filter-nivel'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    fitoEvaluacionesFiltradas = [...fitoEvaluaciones];
    renderFitosanitarioLista();
    fitoActualizarBadgeFiltros();
}

let _fitoSeleccionId = null;

function _fitoMaxPorcentaje(ev) {
    let max = null;
    for (const h of ev.hallazgos || []) {
        if (h.porcentaje != null && (max === null || Number(h.porcentaje) > max)) max = Number(h.porcentaje);
    }
    return max;
}

/** Lista compacta del panel lateral. Pasar el mouse por una fila resalta su
 * punto en el mapa; tocarla abre el detalle en el mismo panel. */
function renderFitosanitarioLista() {
    const container = document.getElementById('fito-lista-container');
    if (!container) return;

    _fitoActualizarMarcadores();

    const contador = document.getElementById('fito-panel-contador');
    if (contador) contador.textContent = fitoEvaluacionesFiltradas.length;

    if (fitoEvaluacionesFiltradas.length === 0) {
        container.innerHTML = `
            <div class="fito-sin-lista">
                <i class="fas fa-clipboard-list fa-2x" style="margin-bottom: 10px; opacity: 0.4;"></i>
                <p>No hay evaluaciones que coincidan con los filtros.</p>
            </div>`;
        return;
    }

    const ordenadas = [...fitoEvaluacionesFiltradas].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    container.innerHTML = ordenadas.map((ev) => {
        const conteo = contarHallazgosPorTipo(ev);
        const nivelMax = nivelMaximoDeEvaluacion(ev);
        const color = NIVEL_COLOR[nivelMax] || '#64748b';
        const pct = _fitoMaxPorcentaje(ev);
        const badges = Object.entries(conteo)
            .filter(([, info]) => info.cantidad > 0)
            .map(([t, info]) => `<span class="fito-badge nivel-${(info.nivelMax || 'ninguno').toLowerCase()}" title="${escapeHtml(TIPO_LABEL[t])}"><i class="fas ${TIPO_ICON[t]}"></i> ${info.cantidad}</span>`)
            .join('') || 'Sin hallazgos';
        const loteNombre = ev.lote_nombre_actual || ev.lote_nombre || (ev.lote_id ? `Lote ${ev.lote_id}` : 'Fuera de lote');
        const punto = ev.punto_indice != null
            ? ` <span style="font-size:.66rem;font-weight:700;color:#1d4ed8;background:#dbeafe;border-radius:99px;padding:1px 7px;">${escapeHtml(ev.punto_etiqueta || ('Punto ' + (ev.punto_indice + 1)))}</span>` : '';
        const aviso = ev.lote_resolucion === 'sin_lote'
            ? ` <i class="fas fa-triangle-exclamation" style="color:#b91c1c;" title="${escapeHtml(ev.lote_conflicto || 'Sin lote asignado')}"></i>` : '';
        const sinGps = _fitoUbicacionDe(ev) ? '' : ' <i class="fas fa-location-crosshairs" style="color:#cbd5e1;" title="Sin coordenadas GPS: no aparece en el mapa"></i>';

        return `
            <div class="fito-fila-eval ${ev.id === _fitoSeleccionId ? 'sel' : ''}" data-id="${ev.id}"
                 onmouseenter="fitoResaltar(${ev.id}, true)" onmouseleave="fitoResaltar(${ev.id}, false)"
                 onclick="fitoSeleccionarEvaluacion(${ev.id})">
                <span class="fito-fila-dot fito-fila-ini" style="background:${color};" title="${escapeHtml(ev.evaluador || '')}">${escapeHtml(_fitoIniciales(ev.evaluador))}</span>
                <div class="fito-fila-info">
                    <div class="fito-fila-lote">${escapeHtml(loteNombre)}${punto}${aviso}${sinGps}</div>
                    <div class="fito-fila-meta">${formatFecha(ev.fecha)} · ${escapeHtml(ev.evaluador || '-')}</div>
                    <div class="fito-fila-badges">${badges}</div>
                </div>
                ${pct != null ? `<span class="fito-fila-pct" style="color:${color};" title="Mayor % de incidencia">${Math.round(pct)}%</span>` : ''}
            </div>`;
    }).join('');
}

/** Estilo de cada punto del mapa: el elegido se agranda y lleva borde oscuro. */
function _fitoAplicarEstiloMarcadores() {
    Object.entries(_fitoMarcadores).forEach(([id, m]) => {
        const sel = Number(id) === _fitoSeleccionId;
        m.getElement()?.firstElementChild?.classList.toggle('sel', sel);
        m.setZIndexOffset(sel ? 1000 : 0);
    });
}

function fitoResaltar(id, encender) {
    const m = _fitoMarcadores[id];
    if (!m || id === _fitoSeleccionId) return;
    m.getElement()?.firstElementChild?.classList.toggle('hover', encender);
    m.setZIndexOffset(encender ? 900 : 0);
}

/** Abre el detalle de una evaluación dentro del panel lateral (sin ventanas
 * emergentes) y, si tiene GPS, centra el mapa en su punto. */
function fitoSeleccionarEvaluacion(id, opciones) {
    const ev = fitoEvaluaciones.find((e) => e.id === id);
    const panel = document.getElementById('fito-panel');
    if (!ev || !panel) return;

    _fitoSeleccionId = id;
    document.getElementById('fito-panel-detalle-body').innerHTML = construirDetalleEvaluacionHtml(ev);
    document.getElementById('fito-panel-lista').style.display = 'none';
    document.getElementById('fito-panel-detalle').style.display = '';
    panel.scrollTop = 0;
    document.querySelectorAll('.fito-fila-eval').forEach((f) => f.classList.toggle('sel', Number(f.dataset.id) === id));
    _fitoAplicarEstiloMarcadores();

    const marcador = _fitoMarcadores[id];
    if (marcador && _fitoMapa && !(opciones && opciones.centrar === false)) {
        _fitoMapa.setView(marcador.getLatLng(), Math.max(_fitoMapa.getZoom(), 16));
    }
}

function fitoVolverALista() {
    _fitoSeleccionId = null;
    document.getElementById('fito-panel-detalle').style.display = 'none';
    document.getElementById('fito-panel-lista').style.display = '';
    document.querySelectorAll('.fito-fila-eval.sel').forEach((f) => f.classList.remove('sel'));
    _fitoAplicarEstiloMarcadores();
}

function showFitosanitarioDetalle(evaluacionId) {
    if (document.getElementById('fito-panel')) { fitoSeleccionarEvaluacion(evaluacionId, { centrar: false }); return; }
    const ev = fitoEvaluaciones.find((e) => e.id === evaluacionId);
    if (!ev) return;

    const loteNombre = ev.lote_nombre_actual || ev.lote_nombre || `Lote ${ev.lote_id}`;
    document.getElementById('fito-detalle-titulo').textContent = `${loteNombre} — ${formatFecha(ev.fecha)}`;
    document.getElementById('fito-detalle-body').innerHTML = construirDetalleEvaluacionHtml(ev);
    openFitosanitarioModal();
}

/**
 * Arma el HTML completo de una evaluación (datos generales, hallazgos con
 * fotos, recomendaciones y audio con transcripción). Se usa tanto en el
 * modal de "Resumen de Análisis" como en el de "Trazabilidad" (ver el
 * análisis desde el recorrido en el mapa).
 */
function construirDetalleEvaluacionHtml(ev, opts) {
    const ocultarBotonRecorrido = !!(opts && opts.ocultarBotonRecorrido);
    const loteNombre = ev.lote_nombre_actual || ev.lote_nombre || (ev.lote_id ? `Lote ${ev.lote_id}` : 'Fuera de lote');
    const generalHtml = `
        <div class="fito-detalle-seccion">
            <h4 style="margin-top:0;">${escapeHtml(loteNombre)} — ${formatFecha(ev.fecha)}</h4>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 0.9rem;">
                <div><strong>Evaluador:</strong> ${escapeHtml(ev.evaluador || '-')}</div>
                <div><strong>Estadio:</strong> ${escapeHtml(ev.estadio || '-')}</div>
                <div><strong>Variedad:</strong> ${escapeHtml(ev.variedad || '-')}</div>
                <div><strong>Estado del cultivo:</strong> ${escapeHtml(ev.estado_cultivo || '-')}</div>
                <div><strong>Hora recepción:</strong> ${escapeHtml(ev.hora_recepcion || '-')}</div>
                <div><strong>Firma:</strong> ${escapeHtml(ev.firma_evaluador || '-')}</div>
                ${ev.dispositivo_nombre ? `<div><strong>Dispositivo:</strong> <i class="fas fa-mobile-screen-button" style="color:#94a3b8;"></i> ${escapeHtml(ev.dispositivo_nombre)}</div>` : ''}
                ${ev.punto_indice != null ? `<div><strong>Punto de visita:</strong> ${escapeHtml(ev.punto_etiqueta || ('Punto ' + (ev.punto_indice + 1)))}${ev.punto_lat && ev.punto_lng ? ` <a href="https://www.google.com/maps?q=${ev.punto_lat},${ev.punto_lng}" target="_blank" style="font-size:.8rem;">${Number(ev.punto_lat).toFixed(5)}, ${Number(ev.punto_lng).toFixed(5)}</a>` : ''}</div>` : ''}
                ${ev.tarea_id ? `<div><strong>Tarea:</strong> #${ev.tarea_id}</div>` : ''}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
                ${_fitoUbicacionDe(ev) ? `
                <button class="btn btn-secondary" style="font-size:.82rem;" onclick="verUbicacionDeEvaluacion(${ev.id})">
                    <i class="fas fa-location-dot"></i> Ver ubicación en el mapa
                </button>` : ''}
                ${ocultarBotonRecorrido ? '' : `
                <button class="btn btn-secondary" style="font-size:.82rem;" onclick="verTrazabilidadDeEvaluacion(${ev.id}, ${ev.tarea_id ?? 'null'})">
                    <i class="fas fa-route"></i> Ver recorrido en el mapa
                </button>`}
            </div>
        </div>
    `;

    const secciones = ['lepidoptero', 'enfermedad', 'otra_plaga', 'maleza', 'plaga'].map((tipo) => {
        const hallazgos = (ev.hallazgos || []).filter((h) => h.tipo === tipo);
        const grupo = (ev.multimedia_grupos || []).find((g) => g.grupo === tipo);
        if (hallazgos.length === 0 && !grupo) return '';

        const itemsHtml = hallazgos.map((h) => `
            <div class="fito-hallazgo-item">
                ${h.foto_url ? `<img class="fito-hallazgo-foto" src="${h.foto_url}" alt="${escapeHtml(h.nombre)}" style="cursor:zoom-in;" onclick="abrirVisorEvidencia('${h.foto_url}', {evaluacionId: ${ev.id}, clave: 'hallazgo-${h.id}', titulo: '${escapeHtml(h.nombre).replace(/'/g, "\\'")}'})">` : ''}
                <div class="fito-hallazgo-info">
                    <div>
                        <strong>${escapeHtml(h.nombre)}</strong>
                        ${h.porcentaje != null ? `<span style="font-weight:700;margin-left:6px;">${Math.round(Number(h.porcentaje))}%</span>` : ''}
                        ${h.nivel ? `<span class="fito-badge nivel-${h.nivel.toLowerCase()}">${escapeHtml(h.nivel)}</span>` : ''}
                    </div>
                    ${h.observaciones ? `<div style="font-size: 0.85rem; margin-top: 4px;">${escapeHtml(h.observaciones)}</div>` : ''}
                    ${h.lat && h.lng ? `<div class="fito-hallazgo-gps"><i class="fas fa-map-marker-alt"></i> <a href="https://www.google.com/maps?q=${h.lat},${h.lng}" target="_blank">${Number(h.lat).toFixed(6)}, ${Number(h.lng).toFixed(6)}</a> (±${h.precision_gps ? Number(h.precision_gps).toFixed(0) : '?'}m)</div>` : ''}
                </div>
            </div>
        `).join('');

        const fotosGrupoHtml = grupo && (grupo.foto1_url || grupo.foto2_url) ? `
            <div style="display:flex;gap:8px;margin:8px 0;">
                ${[grupo.foto1_url, grupo.foto2_url].filter(Boolean).map((url, i) => `
                    <img src="${url}" alt="Evidencia de ${escapeHtml(TIPO_LABEL[tipo])}"
                         onclick="abrirVisorEvidencia('${url}', {evaluacionId: ${ev.id}, clave: 'grupo-${tipo}-${i + 1}', titulo: '${escapeHtml(TIPO_LABEL[tipo]).replace(/'/g, "\\'")}'})"
                         style="width:90px;height:90px;object-fit:cover;border-radius:8px;cursor:zoom-in;">
                `).join('')}
            </div>
        ` : '';

        const audioGrupoHtml = grupo && grupo.audio_url ? `
            <audio controls style="width:100%;margin:6px 0;" src="/erp${escapeHtml(grupo.audio_url)}">
                Tu navegador no soporta reproducción de audio.
            </audio>
        ` : '';

        return `
            <div class="fito-detalle-seccion">
                <h4><i class="fas ${TIPO_ICON[tipo]}"></i> ${TIPO_LABEL[tipo]}</h4>
                ${fotosGrupoHtml}
                ${audioGrupoHtml}
                ${itemsHtml}
            </div>
        `;
    }).join('');

    const recomendacionesHtml = ev.recomendaciones ? `
        <div class="fito-detalle-seccion">
            <h4><i class="fas fa-clipboard-check"></i> Recomendaciones</h4>
            <p style="font-size: 0.9rem;">${escapeHtml(ev.recomendaciones)}</p>
        </div>
    ` : '';

    const audioHtml = ev.audio_recomendaciones_url ? `
        <div class="fito-detalle-seccion">
            <h4><i class="fas fa-microphone"></i> Nota de voz</h4>
            <audio controls style="width:100%; margin-bottom: 10px;"
                   src="/erp${escapeHtml(ev.audio_recomendaciones_url)}">
                Tu navegador no soporta reproducción de audio.
            </audio>
            ${ev.audio_transcripcion ? `
            <div style="background: var(--bg-secondary, #f5f5f5); border-left: 3px solid var(--primary-color, #2e7d32);
                        padding: 10px 14px; border-radius: 4px; font-size: 0.9rem; color: var(--text-primary);">
                <strong style="font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.4px;
                               color: var(--text-secondary); display: block; margin-bottom: 5px;">
                    <i class="fas fa-file-alt"></i> Transcripción automática
                </strong>
                ${escapeHtml(ev.audio_transcripcion)}
            </div>` : `
            <div id="fito-transcripcion-pendiente" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                <p style="font-size: 0.82rem; color: var(--text-secondary); margin: 0;">
                    <i class="fas fa-clock"></i> Transcripción pendiente.
                </p>
                <button class="btn btn-secondary" onclick="transcribirEvaluacionFito(${ev.id})" id="fito-btn-transcribir"
                        style="font-size:.8rem;padding:7px 14px;display:flex;align-items:center;gap:6px;">
                    <i class="fas fa-wand-magic-sparkles"></i> Transcribir ahora
                </button>
            </div>
            <p id="fito-transcripcion-msg" style="font-size:.78rem;margin:8px 0 0;display:none;"></p>`}
        </div>
    ` : '';

    return generalHtml + secciones + recomendacionesHtml + audioHtml;
}

async function transcribirEvaluacionFito(evaluacionId) {
    const btn = document.getElementById('fito-btn-transcribir');
    const msg = document.getElementById('fito-transcripcion-msg');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Transcribiendo… (1–3 min según la duración del audio)'; }
    if (msg) msg.style.display = 'none';
    try {
        const res = await fetch(`/api/monitoreo/evaluaciones/${evaluacionId}/transcribir`, { method: 'POST' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) throw new Error(data.message || `Error ${res.status}`);
        const ev = fitoEvaluaciones.find((e) => e.id === evaluacionId);
        if (ev) ev.audio_transcripcion = data.texto;
        showFitosanitarioDetalle(evaluacionId);
        if (window.showToast) window.showToast('Nota de voz transcrita', 'success');
    } catch (err) {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-wand-magic-sparkles"></i> Reintentar'; }
        if (msg) { msg.style.display = 'block'; msg.style.color = '#b91c1c'; msg.innerHTML = `<i class="fas fa-triangle-exclamation"></i> ${escapeHtml(err.message)}`; }
    }
}

function openFitosanitarioModal() {
    document.getElementById('modal-fito-detalle')?.classList.add('show');
}

function closeFitosanitarioModal() {
    document.getElementById('modal-fito-detalle')?.classList.remove('show');
}

// Abre la vista de Trazabilidad ya filtrada al recorrido de esta evaluación
// (por tarea_id si existe, si no por evaluacion_id — cubre también los análisis
// "libres" que un auxiliar registra por su cuenta, sin tarea asignada).
function verTrazabilidadDeEvaluacion(evaluacionId, tareaId) {
    window._trzAbrirFiltro = tareaId ? { tarea_id: tareaId } : { evaluacion_id: evaluacionId };
    closeFitosanitarioModal();
    if (typeof navigateTo === 'function') navigateTo('trazabilidad-monitoreo');
}

// ─── Visor de evidencia: lupa, dibujo e informe previo ────────────────────────
// El análisis automático por IA todavía no está conectado (ver estudio
// "diagrama actualizado/deteccion_ia.html" y sus 4 decisiones pendientes) —
// este visor deja el botón listo y, mientras tanto, le da a Franklin
// herramientas para revisar la foto a fondo y dejar su propio informe previo
// antes de decidir qué hacer con lo que mandó el auxiliar desde el campo.

let _fitoVisorCtx = null;      // { evaluacionId, clave, titulo }
let _fitoVisorZoomActual = 1;
let _fitoVisorLupaActiva = false;
let _fitoVisorDibujoActivo = false;
let _fitoVisorDibujando = false;
let _fitoVisorTrazos = [];     // [{ color, grosor, puntos: [{x,y}, ...] }, ...]
let _fitoVisorPan = { activo: false, x: 0, y: 0, offsetX: 0, offsetY: 0 };
let _fitoVisorOffset = { x: 0, y: 0 };

function _fitoVisorClaveStorage(ctx) {
    return `fito_informe_previo_${ctx.evaluacionId}_${ctx.clave}`;
}

function abrirVisorEvidencia(url, ctx) {
    _fitoVisorCtx = ctx;
    _fitoVisorZoomActual = 1;
    _fitoVisorOffset = { x: 0, y: 0 };
    _fitoVisorTrazos = [];
    _fitoVisorLupaActiva = false;
    _fitoVisorDibujoActivo = false;

    document.getElementById('fito-visor-btn-lupa')?.classList.remove('activo');
    document.getElementById('fito-visor-btn-lapiz')?.classList.remove('activo');
    document.getElementById('fito-visor-lupa-lente').style.display = 'none';

    const titulo = document.querySelector('#fito-visor-titulo span');
    if (titulo) titulo.textContent = ctx.titulo ? `Visor de evidencia — ${ctx.titulo}` : 'Visor de evidencia';

    const img = document.getElementById('fito-visor-img');
    img.onload = () => {
        _fitoVisorAjustarLienzo();
        _fitoVisorRedibujarTrazos();
    };
    img.src = url;

    const borrador = localStorage.getItem(_fitoVisorClaveStorage(ctx)) || '';
    document.getElementById('fito-visor-informe').value = borrador;
    document.getElementById('fito-visor-informe-estado').textContent = borrador
        ? 'Borrador guardado en este navegador.' : '';

    document.getElementById('modal-fito-visor')?.classList.add('show');
    _fitoVisorInicializarEventos();
}

function cerrarVisorEvidencia() {
    document.getElementById('modal-fito-visor')?.classList.remove('show');
    _fitoVisorCtx = null;
}

function _fitoVisorAjustarLienzo() {
    const img = document.getElementById('fito-visor-img');
    const canvas = document.getElementById('fito-visor-canvas');
    if (!img.naturalWidth) return;
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.style.width = img.naturalWidth + 'px';
    canvas.style.height = img.naturalHeight + 'px';
    _fitoVisorAplicarTransform();
}

function _fitoVisorAplicarTransform() {
    const lienzo = document.getElementById('fito-visor-lienzo');
    lienzo.style.transform = `translate(calc(-50% + ${_fitoVisorOffset.x}px), calc(-50% + ${_fitoVisorOffset.y}px)) scale(${_fitoVisorZoomActual})`;
}

function fitoVisorZoom(factor) {
    _fitoVisorZoomActual = Math.min(6, Math.max(0.3, _fitoVisorZoomActual * factor));
    _fitoVisorAplicarTransform();
}

function fitoVisorResetZoom() {
    _fitoVisorZoomActual = 1;
    _fitoVisorOffset = { x: 0, y: 0 };
    _fitoVisorAplicarTransform();
}

function fitoVisorAlternarLupa() {
    _fitoVisorLupaActiva = !_fitoVisorLupaActiva;
    if (_fitoVisorLupaActiva) _fitoVisorDibujoActivo = false;
    document.getElementById('fito-visor-btn-lupa')?.classList.toggle('activo', _fitoVisorLupaActiva);
    document.getElementById('fito-visor-btn-lapiz')?.classList.remove('activo');
    document.getElementById('fito-visor-lupa-lente').style.display = _fitoVisorLupaActiva ? 'block' : 'none';
}

function fitoVisorAlternarDibujo() {
    _fitoVisorDibujoActivo = !_fitoVisorDibujoActivo;
    if (_fitoVisorDibujoActivo) _fitoVisorLupaActiva = false;
    document.getElementById('fito-visor-btn-lapiz')?.classList.toggle('activo', _fitoVisorDibujoActivo);
    document.getElementById('fito-visor-btn-lupa')?.classList.remove('activo');
    document.getElementById('fito-visor-lupa-lente').style.display = 'none';
}

function fitoVisorDeshacer() {
    _fitoVisorTrazos.pop();
    _fitoVisorRedibujarTrazos();
}

function fitoVisorLimpiarDibujo() {
    _fitoVisorTrazos = [];
    _fitoVisorRedibujarTrazos();
}

function _fitoVisorRedibujarTrazos() {
    const canvas = document.getElementById('fito-visor-canvas');
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const trazo of _fitoVisorTrazos) {
        if (trazo.puntos.length < 2) continue;
        ctx.strokeStyle = trazo.color;
        ctx.lineWidth = trazo.grosor;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(trazo.puntos[0].x, trazo.puntos[0].y);
        for (const p of trazo.puntos.slice(1)) ctx.lineTo(p.x, p.y);
        ctx.stroke();
    }
}

/** Coordenadas del puntero traducidas al espacio original de la imagen
 * (compensa el zoom actual del lienzo). */
function _fitoVisorPuntoEnImagen(evt, elemento) {
    const rect = elemento.getBoundingClientRect();
    return {
        x: (evt.clientX - rect.left) / _fitoVisorZoomActual,
        y: (evt.clientY - rect.top) / _fitoVisorZoomActual,
    };
}

let _fitoVisorEventosListos = false;
function _fitoVisorInicializarEventos() {
    if (_fitoVisorEventosListos) return;
    _fitoVisorEventosListos = true;

    const viewport = document.getElementById('fito-visor-viewport');
    const canvas = document.getElementById('fito-visor-canvas');
    const lente = document.getElementById('fito-visor-lupa-lente');
    const img = document.getElementById('fito-visor-img');

    viewport.addEventListener('wheel', (evt) => {
        evt.preventDefault();
        fitoVisorZoom(evt.deltaY < 0 ? 1.1 : 0.9);
    }, { passive: false });

    viewport.addEventListener('mousemove', (evt) => {
        if (_fitoVisorLupaActiva) {
            const rectV = viewport.getBoundingClientRect();
            const rectImg = img.getBoundingClientRect();
            const factorLupa = 2.5;
            const relX = (evt.clientX - rectImg.left) / rectImg.width;
            const relY = (evt.clientY - rectImg.top) / rectImg.height;
            lente.style.left = (evt.clientX - rectV.left - 80) + 'px';
            lente.style.top = (evt.clientY - rectV.top - 80) + 'px';
            lente.style.backgroundImage = `url(${img.src})`;
            lente.style.backgroundSize = (img.naturalWidth * factorLupa) + 'px ' + (img.naturalHeight * factorLupa) + 'px';
            lente.style.backgroundPosition = `${-(relX * img.naturalWidth * factorLupa - 80)}px ${-(relY * img.naturalHeight * factorLupa - 80)}px`;
        }

        if (_fitoVisorPan.activo) {
            _fitoVisorOffset.x = _fitoVisorPan.offsetX + (evt.clientX - _fitoVisorPan.x);
            _fitoVisorOffset.y = _fitoVisorPan.offsetY + (evt.clientY - _fitoVisorPan.y);
            _fitoVisorAplicarTransform();
        }

        if (_fitoVisorDibujando) {
            const p = _fitoVisorPuntoEnImagen(evt, canvas);
            _fitoVisorTrazos[_fitoVisorTrazos.length - 1].puntos.push(p);
            _fitoVisorRedibujarTrazos();
        }
    });

    viewport.addEventListener('mousedown', (evt) => {
        if (_fitoVisorDibujoActivo) {
            _fitoVisorDibujando = true;
            _fitoVisorTrazos.push({
                color: document.getElementById('fito-visor-color').value,
                grosor: Number(document.getElementById('fito-visor-grosor').value) || 3,
                puntos: [_fitoVisorPuntoEnImagen(evt, canvas)],
            });
        } else if (!_fitoVisorLupaActiva) {
            _fitoVisorPan = { activo: true, x: evt.clientX, y: evt.clientY, offsetX: _fitoVisorOffset.x, offsetY: _fitoVisorOffset.y };
            viewport.style.cursor = 'grabbing';
        }
    });

    window.addEventListener('mouseup', () => {
        _fitoVisorDibujando = false;
        _fitoVisorPan.activo = false;
        viewport.style.cursor = 'grab';
    });

    viewport.addEventListener('mouseleave', () => {
        lente.style.display = _fitoVisorLupaActiva ? lente.style.display : 'none';
    });
}

function fitoVisorGuardarInforme() {
    if (!_fitoVisorCtx) return;
    const texto = document.getElementById('fito-visor-informe').value.trim();
    localStorage.setItem(_fitoVisorClaveStorage(_fitoVisorCtx), texto);
    const estado = document.getElementById('fito-visor-informe-estado');
    estado.textContent = `Borrador guardado en este navegador — ${new Date().toLocaleTimeString('es-BO')}`;
    if (window.showToast) window.showToast('Informe previo guardado', 'success');
}

function fitoVisorAnalizarIA() {
    if (window.showToast) {
        window.showToast('El análisis automático por IA todavía no está activado en este sistema.', 'info');
    } else {
        alert('El análisis automático por IA todavía no está activado en este sistema.');
    }
}

// ─── Utilidades ────────────────────────────────────────────────────────────

function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

/** Las columnas de tipo DATE (fecha de la evaluación) llegan como medianoche UTC
 * ("2026-09-20T00:00:00.000Z"). Interpretadas como instante, en Bolivia (UTC-4)
 * caen en el día anterior a las 20:00 y se mostraba "19 sept". Se leen como
 * fecha de calendario; los timestamps reales (created_at, etc.) siguen
 * convirtiéndose a la hora local. */
function _fechaCalendario(valor) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.0+)?Z?)?$/.exec(String(valor));
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

function formatFecha(fecha) {
    if (!fecha) return '-';
    const d = _fechaCalendario(fecha) || new Date(fecha);
    if (Number.isNaN(d.getTime())) return fecha;
    return d.toLocaleDateString('es-BO', { year: 'numeric', month: 'short', day: 'numeric' });
}

function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

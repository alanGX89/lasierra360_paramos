/**
 * Módulo Global Mapas - LotMapper 
 * Unificación SPA para LaSierra360 ERP
 */

window.MapasModule = (function() {

    // --- VARIABLES CLAVE DEL ECOSISTEMA MAPAS ---
    let mapInstance = null;
    let mainLotesLayer = null;
    let proyectoData = null;
    
    // Variables compartidas con Editor
    let lotesArr = [];
    const lotesLayerById = new Map(); // id -> capa Leaflet, para ocultar/mostrar sin perder la referencia
    let herramientaEditor = 'select';
    let enDibujo = false;
    let arrayPuntos = [];
    let canvasTag = null;
    let ctx2d = null;
    const RADIO_SNAP = 15;
    let closeToStart = false;
    let currentPoligono = null;

    // Variables de Sentinel Hub
    let superCapaAnalisis = null;

    // Capas de Monitoreo sobre "Ver Mapas" — solo visualización, sin abrir
    // el detalle de la evaluación (eso queda exclusivo del módulo Monitoreo).
    let _monCapas = {};       // { evaluaciones, recorridos, visitas, vivo } -> L.layerGroup
    let _monCargadas = {};    // evita volver a pedir al servidor si ya se cargó una vez
    let _monVivoTimer = null;

    // Fondo del visor (Satélite / Blanco) — mismo patrón que Monitoreo.
    let _mapaBaseLayer = null;
    let _mapaFondoId = 'sat';
    let _hidroLayer = null; // capa "Hidrografía / agua" (overlay, no reemplaza el fondo)
    let _hidroJrcLayer = null; // capa "Frecuencia histórica de agua" (imagen JRC recortada a los lotes)

    // Estado del editor
    let areaCalculadaHa = 0;   // área del polígono en curso (hectáreas)
    let capasEnEdicion = {};   // { loteId: layer } — capas con edición activa de vértices

    // Estado de selección de Orden de Aplicación
    let enModoOrden = false;
    let lotesSeleccionadosOA = new Map(); // idLote -> capa leaflet

    // Cache de datos del formulario (cargados desde BD al iniciar)
    let _cacheTecnicos = [];   // [{ id, nombre }]
    let _cacheVariedades = []; // [{ id, nombre, categoria }]


    // ════════════════════════════════════════════════════════════
    // UTILIDADES DE MEDICIÓN GEOESPACIAL
    // ════════════════════════════════════════════════════════════

    /**
     * Calcula el área de un polígono dado un array de L.LatLng
     * Usa la fórmula del exceso esférico (aprox. válida para terrenos ≤ 50 km²)
     * @param {L.LatLng[]} latLngs
     * @returns {number} área en hectáreas
     */
    function calcularAreaHa(latLngs) {
        if (!latLngs || latLngs.length < 3) return 0;
        const R = 6371000; // radio terrestre en metros
        let area = 0;
        const n = latLngs.length;
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            const lat1 = latLngs[i].lat * Math.PI / 180;
            const lat2 = latLngs[j].lat * Math.PI / 180;
            const dLon = (latLngs[j].lng - latLngs[i].lng) * Math.PI / 180;
            area += dLon * (2 + Math.sin(lat1) + Math.sin(lat2));
        }
        return Math.abs(area * R * R / 2 / 10000); // m² → ha
    }

    /**
     * Muestra el badge de área mientras se dibuja sobre el canvas
     * @param {number} ha  hectáreas a mostrar (0 = ocultar)
     */
    function actualizarBadgeArea(ha) {
        let badge = document.getElementById('badge-area-dibujo');
        if (!badge) {
            badge = document.createElement('div');
            badge.id = 'badge-area-dibujo';
            badge.className = 'badge-area-dibujo';
            const contenedor = document.querySelector('.mapas-editor-container') || document.body;
            contenedor.appendChild(badge);
        }
        if (ha < 0.0001) {
            badge.style.display = 'none';
        } else {
            badge.textContent = `📐 ${ha.toFixed(4)} ha`;
            badge.style.display = 'block';
        }
    }

    // ════════════════════════════════════════════════════════════
    // 1. INICIALIZADOR VISOR (Ver Mapas Básicos / NDVI)
    // ════════════════════════════════════════════════════════════
    async function inicializarVisorMapa(proyectoId = 1) { // Por defecto 1 (El proyecto pionero del usuario)
        try {
            document.getElementById('loading').style.display = 'block';
            
            // Reusar token de fetch session
            const resProy = await fetch(`/api/mapas/proyectos/${proyectoId}`);
            if(!resProy.ok) throw new Error('Error al fetchear el Proyecto Cartográfico');
            proyectoData = await resProy.json();
            
            const titulo = document.getElementById('proyecto-nombre');
            if(titulo) titulo.innerHTML = `<i class="fas fa-map-marked-alt" style="color: #2e7d32; margin-right: 10px;"></i> ${proyectoData.nombre}`;

            configurarMapa(window.innerWidth > 1000 ? 14 : 13);
            await descargarYRenderizarLotes(proyectoId);

            // Encuadrar en los lotes ya cargados al abrir el mapa — igual que
            // hace Monitoreo con sus evaluaciones — en vez de quedarse en el
            // centro fijo de Santa Cruz aunque los lotes estén más lejos.
            centrarTodosLotes();

            // Panel "Ubicar Lotes" — inicializar drag/minimize y renderizar lista
            inicializarPanelVisor();
            actualizarHtmlPanelVisor();

            // Joystick + zoom + ver todo + pantalla completa (mismas
            // herramientas que tiene Monitoreo en su mapa).
            _mapasJoystickInit();

            // Panel "Capas" (fondo + capas de Monitoreo) — movible, igual que
            // los paneles de Monitoreo (reutiliza _fitoPanelMovible, cargado
            // en la misma página SPA vía fitosanitario.js).
            if (window._fitoPanelMovible) {
                window._fitoPanelMovible(
                    document.getElementById('mapas-capas'), document.getElementById('mapas-capas-head'),
                    document.getElementById('map').parentElement, 'mapasCapas',
                    () => ({ x: window.innerWidth - 262, y: 16 })
                );
            }
            // Arranca retraído junto con "Ubicar Lotes" — el mapa se ve
            // despejado al entrar y cada herramienta se expande al vuelo.
            const panelCapas = document.getElementById('mapas-capas');
            if (panelCapas && !panelCapas.classList.contains('minimizado')) {
                toggleMinimizarCapas();
            }
            // Las secciones de "Capas" (Fondo/Hidrografía/Riesgos/Monitoreo)
            // son un acordeón — con las 4 abiertas a la vez el panel se vuelve
            // ilegible. Quedan colapsadas por defecto (menos "Fondo", la más
            // usada) salvo que el usuario ya haya guardado otra preferencia.
            // No se usa restaurarSeccionesPanel() a secas porque esa fuerza
            // "abierto" cuando no hay nada guardado — pisaría el colapso por
            // defecto que ya viene marcado en el HTML la primera vez que
            // alguien entra. Reutiliza el mismo mecanismo/clave que el
            // Editor de Lotes (toggleSeccionPanel, localStorage), solo que
            // respeta el estado inicial del HTML si nunca se tocó nada.
            (function restaurarSoloSiHayPreferenciaGuardada() {
                let estado = {};
                try { estado = JSON.parse(localStorage.getItem('mapas.editor.secciones') || '{}'); } catch (_) {}
                document.querySelectorAll('#mapas-capas .panel-section[data-seccion]').forEach((sec) => {
                    if (Object.prototype.hasOwnProperty.call(estado, sec.dataset.seccion)) {
                        sec.classList.toggle('colapsada', !!estado[sec.dataset.seccion]);
                    }
                });
            })();

            // "Nueva Orden" del menú trae al técnico aquí: la OA se arma eligiendo
            // los lotes en el mapa, así que se abre directo el modo selección.
            if (sessionStorage.getItem('oaIniciarEnMapa')) {
                sessionStorage.removeItem('oaIniciarEnMapa');
                activarModoOrden();
            }

            document.getElementById('loading').style.display = 'none';
        } catch(e) {
            console.error('Error visor:', e);
            window.showToast && window.showToast('Falló la carga de Mapas Híbridos: ' + e.message, 'error');
            document.getElementById('loading').style.display = 'none';
        }
    }

    // ════════════════════════════════════════════════════════════
    // 2. INICIALIZADOR EDITOR (Trazado Libre y Configs Geométricas)
    // ════════════════════════════════════════════════════════════
    async function inicializarEditorMapas(proyectoId = 1) {
        try {
            // Inicializamos Base de Leaflet y Capas
            configurarMapa();
            await descargarYRenderizarLotes(proyectoId);
            
            // Configurar Canvas interactivo
            canvasTag = document.getElementById('draw-canvas');
            ctx2d = canvasTag.getContext('2d');
            sincronizarDimensionCanvas();
            
            // Listeners responsivos para sincronizar Canvas-Mapa  
            window.addEventListener('resize', sincronizarDimensionCanvas);
            mapInstance.on('move', resetearModoDibujoXMapMove);
            mapInstance.on('zoom', resetearModoDibujoXMapMove);
            mapInstance.on('moveend', sincronizarDimensionCanvas);
            mapInstance.on('zoomend', sincronizarDimensionCanvas);

            // Binders de Botones Modulares (Geometrias)
            const htBtns = document.querySelectorAll('.herramienta-btn');
            htBtns.forEach(btn => {
                btn.addEventListener('click', function(e) {
                    htBtns.forEach(b => b.classList.remove('active'));
                    this.classList.add('active');
                    herramientaEditor = this.dataset.tool;
                    
                    const textos = {
                        select: 'Selecciona un polígono trazado',
                        freehand: 'Mantén clic sostenido para trazar terreno',
                        polygon: 'Clics consecutivos para esquinas',
                        rectangle: 'Traza y suelta la diagonal rectangular',
                        curve: 'Polígono suavizado vectorialmente',
                        bezier: 'Ajuste cúbico arrastrable'
                    };
                    const inst = document.getElementById('instrucciones');
                    if(inst) inst.textContent = textos[herramientaEditor] || "Dibuja al vuelo";

                    if(herramientaEditor !== 'select') {
                        canvasTag.classList.add('drawing');
                        mapInstance.dragging.disable();
                    } else {
                        canvasTag.classList.remove('drawing');
                        mapInstance.dragging.enable();
                    }
                    purgarLienzo();
                    arrayPuntos = [];
                });
            });

            // Binders Modales de Propiedades Colors
            bindearPropiedadesUI();
            
            // Binders Reales de Canvas Drawing...
            canvasTag.addEventListener('mousedown', arrancarLienzo);
            canvasTag.addEventListener('mousemove', fluidoLienzo);
            canvasTag.addEventListener('mouseup', frenarLienzo);
            canvasTag.addEventListener('dblclick', autoCerrarMagicamente);

            // Panel arrastrable y minimizable
            inicializarPanelArrastrable();
            restaurarSeccionesPanel();

            // Cargar técnicos y variedades desde BD
            cargarDatosFormModal();

        } catch(err) {
            console.error('Editor Incialización Falló:', err);
        }
    }

    // ════════════════════════════════════════════════════════════
    // UTILIDADES COMUNES
    // ════════════════════════════════════════════════════════════
    function configurarMapa(zoomTarget = 14) {
        if(mapInstance) {
            mapInstance.off();
            mapInstance.remove();
        }
        lotesArr = []; // limpiar memoria array local

        mapInstance = L.map('map', {
            center: [-17.7833, -63.1821], // Santa Cruz central
            zoom: zoomTarget,
            minZoom: 3, maxZoom: 21,
            // Se saca el control nativo +/- de Leaflet: con la ruedita del
            // mouse ya se hace zoom, y ahora está el joystick+botones de
            // .mapas-controles (mismas herramientas que tiene Monitoreo).
            zoomControl: false,
            // Oculta el texto "Leaflet | © Mapbox © LaSierra360" de la
            // esquina inferior derecha — igual que en Monitoreo.
            attributionControl: true
        });

        _mapaBaseLayer = null;
        cambiarFondoMapa((window._fitoPref && window._fitoPref('mapas_fondo', 'sat')) || 'sat');

        // "Hidrografía / agua" — el mapa se recrea de cero acá, así que la
        // capa vieja (si estaba prendida) quedaría apuntando al mapa destruido.
        _hidroLayer = null;
        toggleHidrografia((window._fitoPref && window._fitoPref('mapas_hidro', false)) || false);
        _hidroJrcLayer = null;
        toggleHidrografiaJRC((window._fitoPref && window._fitoPref('mapas_hidro_jrc', false)) || false);

        // "Riesgos climáticos (INRA)" — mismo motivo: limpiar referencias al
        // mapa viejo. Estas quedan apagadas al reabrir (no se auto-cargan,
        // pesan varios MB cada una).
        Object.keys(_riesgosLayers).forEach((k) => delete _riesgosLayers[k]);

        mainLotesLayer = L.featureGroup().addTo(mapInstance);

        // Ortofotos en teselas ya generadas — capas permanentes, se cargan
        // solas cada vez que se abre el mapa (no requieren volver a "activarlas").
        _cargarCapasTeselasPermanentes(mapInstance);

        // Capas de Monitoreo (solo visualización — ver _monToggleCapa). Se
        // reinician acá porque configurarMapa() recrea el mapa desde cero
        // cada vez que se entra a "Ver Mapas"; las capas viejas quedarían
        // apuntando a un mapa ya destruido.
        _monDetenerVivo();
        mapInstance.createPane('monRutas').style.zIndex = 430;
        mapInstance.createPane('monPuntos').style.zIndex = 450;
        _monCapas = { evaluaciones: L.layerGroup(), recorridos: L.layerGroup(), visitas: L.layerGroup(), vivo: L.layerGroup() };
        _monCargadas = {};

        // Fix de dimensiones para SPA
        setTimeout(() => {
            if (mapInstance) mapInstance.invalidateSize();
        }, 250);
    }

    // Cada tema tiene su selector independiente dentro del panel flotante.
    async function _cargarCapasTeselasPermanentes(map) {
        try {
            const r = await fetch('/api/mapas/tiles');
            if (!r.ok) throw new Error('No se pudieron consultar las capas');
            const { data } = await r.json();
            if (map !== mapInstance) return;
            const capas = data || [];
            const esAnalisisCultivoRgb = c => c.categoria === 'analisis de cultivo rgb';
            _renderizarCapasTeselas(map, capas.filter(c => c.tema !== 'mapa-de-ambientes' && c.tema !== 'ndvi' && !esAnalisisCultivoRgb(c)).map(c =>
                c.tema === 'ortofoto' || c.nombre === 'tif1'
                    ? { ...c, seleccionable: true, visiblePorDefecto: false,
                        titulo: c.titulo || (c.nombre === 'tif1' ? 'Ortofoto original (tif1)' : c.nombre) }
                    : c), 'mapas-ortofotos', 'ortomosaicos');
            _renderizarCapasTeselas(map, capas.filter(c => c.tema === 'mapa-de-ambientes'), 'mapas-ambientes', 'mapas de ambientes');
            _renderizarCapasTeselas(map, capas.filter(c => c.tema === 'ndvi'), 'mapas-ndvi', 'mapas NDVI');
            _renderizarCapasTeselas(map, capas.filter(esAnalisisCultivoRgb), 'mapas-cultivo-rgb', 'mapas de analisis de cultivo rgb');
        } catch (e) {
            if (map !== mapInstance) return;
            ['mapas-ambientes', 'mapas-ortofotos', 'mapas-ndvi', 'mapas-cultivo-rgb'].forEach(id => {
                const lista = document.getElementById(`${id}-lista`);
                if (lista) lista.textContent = 'No se pudieron cargar las capas. Vuelve a abrir el mapa para reintentar.';
            });
            console.warn('[Mapa] No se pudieron cargar las capas de teselas:', e.message);
        }
    }

    // Implementación compartida con el boceto de Planificación (capas-teselas.js). activo()
    // reemplaza el chequeo map === mapInstance para detectar un mapa ya desmontado.
    function _renderizarCapasTeselas(map, data, id, tema) {
        window.renderizarCapasTeselas(map, data, id, tema, () => map === mapInstance);
    }

    // Satélite con calles (por defecto), Sentinel-2 (resguardo para cuando Esri
    // muestra "Map data not yet available" por falta de cobertura en zonas
    // rurales) o Blanco (sin tiles, solo los lotes con su color propio) —
    // igual que el selector de fondo de Monitoreo.
    function cambiarFondoMapa(id) {
        if (!mapInstance) return;
        _mapaFondoId = (id === 'blanco' || id === 'sentinel') ? id : 'sat';
        if (window._fitoGuardarPref) window._fitoGuardarPref('mapas_fondo', _mapaFondoId);
        if (_mapaBaseLayer) { mapInstance.removeLayer(_mapaBaseLayer); _mapaBaseLayer = null; }
        if (_mapaFondoId === 'sat') {
            _mapaBaseLayer = L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
                attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community', maxNativeZoom: 19, maxZoom: 21,
            }).addTo(mapInstance).bringToBack();
        } else if (_mapaFondoId === 'sentinel') {
            // Mosaico libre de nubes, resolución ~10m (Sentinel-2) — sin huecos
            // de cobertura, uso gratuito no comercial (ver atribución exigida).
            _mapaBaseLayer = L.tileLayer('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg', {
                attribution: 'Sentinel-2 cloudless &mdash; <a href="https://s2maps.eu" target="_blank" rel="noopener">s2maps.eu</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)',
                maxNativeZoom: 14, maxZoom: 21,
            }).addTo(mapInstance).bringToBack();
        }
        const contenedor = document.getElementById('map');
        if (contenedor) contenedor.style.background = _mapaFondoId === 'blanco' ? '#ffffff' : '#e5e7eb';
        const radio = document.querySelector(`input[name="mapas-fondo"][value="${_mapaFondoId}"]`);
        if (radio) radio.checked = true;
    }

    // Capa "Hidrografía / agua" — ríos y lagunas de Natural Earth (escala
    // 1:50M, dominio público). Es la opción del cuadro comparativo de capas
    // satelitales (ver diagrama actualizado/CAPAS_MAPA_AVANZADAS.html) más
    // viable para mostrar acá: se dibuja directo como GeoJSON, sin depender
    // de un servicio de teselas propio ni de procesar imágenes por lote
    // como hace el análisis NDVI. Se pide una sola vez y el navegador cachea
    // el archivo para las próximas veces que se prenda la capa.
    const HIDRO_RIOS_URL = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_rivers_lake_centerlines.geojson';
    const HIDRO_LAGOS_URL = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_lakes.geojson';

    async function toggleHidrografia(activa) {
        if (!mapInstance) return;
        if (window._fitoGuardarPref) window._fitoGuardarPref('mapas_hidro', !!activa);
        const check = document.getElementById('mapas-cap-hidro');
        if (check) check.checked = !!activa;

        if (!activa) {
            if (_hidroLayer) mapInstance.removeLayer(_hidroLayer);
            return;
        }
        if (_hidroLayer) { _hidroLayer.addTo(mapInstance); return; }

        const mapaAlPedir = mapInstance;
        _hidroLayer = L.layerGroup().addTo(mapInstance);
        try {
            const [rios, lagos] = await Promise.all([
                fetch(HIDRO_RIOS_URL).then(r => r.json()),
                fetch(HIDRO_LAGOS_URL).then(r => r.json()),
            ]);
            if (mapInstance !== mapaAlPedir) return; // se cambió de vista mientras cargaba
            L.geoJSON(lagos, { style: { color: '#0369a1', weight: 1, fillColor: '#38bdf8', fillOpacity: 0.55 } }).addTo(_hidroLayer);
            L.geoJSON(rios, { style: { color: '#0369a1', weight: 1.4 } }).addTo(_hidroLayer);
        } catch (e) {
            console.warn('[Mapa] No se pudo cargar la capa de hidrografía:', e.message);
            if (window.showToast) window.showToast('No se pudo cargar la capa de Hidrografía (revisá tu conexión)', 'warning');
        }
    }

    // Capa "Frecuencia histórica de agua" — JRC Global Surface Water
    // (Comisión Europea, dominio público), recortada y procesada de antemano
    // a una imagen PNG con transparencia (ver uploads/hidrografia/README.md).
    // No es una capa dinámica ni de teselas: es una sola imagen georreferenciada
    // que cubre el área de los 176 lotes registrados + margen. Si algún lote
    // nuevo cae fuera de esos bounds, hay que regenerar el PNG (ver README).
    const HIDRO_JRC_URL = '/static/hidrografia/occurrence_lotes.png';
    const HIDRO_JRC_BOUNDS = [[-16.44659818, -63.75760499], [-16.20884818, -63.51485499]];

    function toggleHidrografiaJRC(activa) {
        if (!mapInstance) return;
        if (window._fitoGuardarPref) window._fitoGuardarPref('mapas_hidro_jrc', !!activa);
        const check = document.getElementById('mapas-cap-hidro-jrc');
        if (check) check.checked = !!activa;

        if (!activa) {
            if (_hidroJrcLayer) mapInstance.removeLayer(_hidroJrcLayer);
            return;
        }
        if (!_hidroJrcLayer) {
            _hidroJrcLayer = L.imageOverlay(HIDRO_JRC_URL, HIDRO_JRC_BOUNDS, { opacity: 1 });
        }
        _hidroJrcLayer.addTo(mapInstance);
    }

    // Capas "Riesgos climáticos (INRA)" — inundación, sequía, helada, granizo
    // y CUMAT, para toda Bolivia. Se bajan y se guardan en nuestro propio
    // servidor una vez al mes (ver src/backend/services/RiesgosInraService.js
    // y diagrama actualizado/DIAGNOSTICO_SINACAR.html) — el navegador nunca le
    // pide nada en vivo al servidor del INRA, solo a este mismo backend.
    // Cada capa pesa varios MB: se cachean en _riesgosLayers y solo se piden
    // una vez por sesión, la primera vez que el usuario la prende.
    const RIESGO_COLORES_AMENAZA = { 'Sin amenaza': null, 'Baja': '#facc15', 'Media': '#fb923c', 'Alta': '#dc2626', 'Muy alta': '#7f1d1d' };
    const _riesgosLayers = {};

    function _estiloRiesgoInra(slug, props) {
        if (slug === 'cumat') {
            return { color: '#78350f', weight: 0.6, fillColor: '#a16207', fillOpacity: 0.28 };
        }
        const color = RIESGO_COLORES_AMENAZA[props.grado_ame] || null;
        if (!color) return { fillOpacity: 0, opacity: 0 }; // "Sin amenaza": no pintar nada
        return { color, weight: 0.5, fillColor: color, fillOpacity: 0.45 };
    }

    function _popupRiesgoInra(slug, props) {
        if (slug === 'cumat') {
            return `<strong>${props.descripcio || 'CUMAT'}</strong><br>Clase: ${props.cumat || '—'}<br>Superficie: ${props.has ? Number(props.has).toLocaleString('es-BO', { maximumFractionDigits: 0 }) + ' ha' : '—'}`;
        }
        return `<strong>Grado de amenaza: ${props.grado_ame || '—'}</strong><br>${props.mun ? props.mun + ', ' + (props.prov || '') : ''}<br>${props.sup_ha ? Number(props.sup_ha).toLocaleString('es-BO', { maximumFractionDigits: 0 }) + ' ha' : ''}`;
    }

    async function toggleRiesgoInra(slug, activa) {
        // No se guarda preferencia: cada capa pesa varios MB y no queremos
        // que se auto-cargue sola cada vez que se abre "Ver Mapas" — el
        // usuario la prende cuando la necesita.
        if (!mapInstance) return;
        const check = document.getElementById('mapas-cap-riesgo-' + slug);
        if (check) check.checked = !!activa;

        if (!activa) {
            if (_riesgosLayers[slug]) mapInstance.removeLayer(_riesgosLayers[slug]);
            return;
        }
        if (_riesgosLayers[slug]) { _riesgosLayers[slug].addTo(mapInstance); return; }

        const mapaAlPedir = mapInstance;
        try {
            if (window.showToast) window.showToast('Cargando capa de riesgo (puede tardar unos segundos)…', 'info');
            const geojson = await fetch(`/static/riesgos-inra/${slug}.geojson`).then((r) => r.json());
            if (mapInstance !== mapaAlPedir) return; // se cambió de vista mientras cargaba
            _riesgosLayers[slug] = L.geoJSON(geojson, {
                style: (f) => _estiloRiesgoInra(slug, f.properties || {}),
                onEachFeature: (f, layer) => layer.bindPopup(_popupRiesgoInra(slug, f.properties || {})),
            }).addTo(mapInstance);
        } catch (e) {
            console.warn(`[Mapa] No se pudo cargar la capa de riesgo "${slug}":`, e.message);
            if (window.showToast) window.showToast('No se pudo cargar esa capa de riesgo (revisá tu conexión)', 'warning');
            if (check) check.checked = false;
        }
    }

    // ════════════════════════════════════════════════════════════
    // CONTROLES DEL MAPA — joystick, zoom, pantalla completa. Mismas
    // herramientas que tiene Monitoreo (.fito-mapa-controles en
    // fitosanitario.js), reimplementadas acá porque ese joystick trabaja
    // sobre su propio mapa (_fitoMapa) y no sobre `mapInstance`.
    // ════════════════════════════════════════════════════════════

    function toggleMinimizarCapas() {
        const panel = document.getElementById('mapas-capas');
        if (!panel) return;
        const min = panel.classList.toggle('minimizado');
        ajustarPanelMovil(panel, !min);
        const icono = document.querySelector('#btn-minimizar-capas i');
        if (icono) icono.className = min ? 'fas fa-chevron-down' : 'fas fa-chevron-up';
    }

    function ajustarPanelMovil(panel, abierto) {
        const boton = panel.querySelector('.panel-minimize-btn');
        if (boton) boton.setAttribute('aria-expanded', String(abierto));
        if (!window.matchMedia('(max-width: 768px)').matches) return;
        if (abierto) {
            const otroId = panel.id === 'mapas-capas' ? 'panel-visor' : 'mapas-capas';
            const otro = document.getElementById(otroId);
            if (otro) otro.classList.add('minimizado');
            const otroBoton = document.getElementById(otroId === 'mapas-capas' ? 'btn-minimizar-capas' : 'btn-minimizar-visor');
            if (otroBoton) {
                otroBoton.setAttribute('aria-expanded', 'false');
                const icono = otroBoton.querySelector('i');
                if (icono) icono.className = 'fas fa-chevron-up';
            }
        }
    }

    function zoomMapa(delta) {
        if (mapInstance) mapInstance.setZoom(mapInstance.getZoom() + delta);
    }

    function pantallaCompletaMapa() {
        const wrap = document.getElementById('map')?.parentElement;
        if (!wrap || !mapInstance) return;
        const activa = wrap.classList.toggle('mapas-full');
        const icono = document.querySelector('#mapas-btn-full i');
        if (icono) icono.className = activa ? 'fas fa-compress' : 'fas fa-expand';
        setTimeout(() => mapInstance && mapInstance.invalidateSize(), 120);
    }

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const wrap = document.getElementById('map')?.parentElement;
        if (wrap && wrap.classList.contains('mapas-full')) pantallaCompletaMapa();
    });

    /** Joystick circular: al arrastrar la perilla, el mapa se desplaza hacia
     * ese lado mientras se mantiene presionada (más lejos = más rápido).
     * Funciona con mouse y con el dedo. Igual que fitoJoystickInit() en
     * fitosanitario.js, pero apuntando a `mapInstance` en vez de `_fitoMapa`. */
    function _mapasJoystickInit() {
        const base = document.getElementById('mapas-joy');
        const perilla = document.getElementById('mapas-joy-knob');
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
            if (mapInstance && (vx || vy)) {
                const velocidad = 16;
                const c = mapInstance.getSize().divideBy(2);
                mapInstance.setView(mapInstance.containerPointToLatLng(c.add([vx * velocidad, vy * velocidad])), mapInstance.getZoom(), { animate: false });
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

    // ════════════════════════════════════════════════════════════
    // CAPAS DE MONITOREO (solo lectura) — reutiliza NIVEL_COLOR y
    // _fitoIniciales de fitosanitario.js, cargado en la misma página SPA.
    // A propósito NO abren ningún detalle al tocarlas: acá es solo para
    // ubicar de un vistazo qué se hizo en el campo; el detalle completo
    // (fotos, %, informe previo) vive únicamente en Monitoreo → Mapa de campo.
    // ════════════════════════════════════════════════════════════

    function _monAvisar(msg) {
        if (window.showToast) window.showToast(msg, 'warning');
    }

    async function toggleCapaMonitoreo(nombre, activa) {
        if (!mapInstance || !_monCapas[nombre]) return;
        if (!activa) { mapInstance.removeLayer(_monCapas[nombre]); if (nombre === 'vivo') _monDetenerVivo(); return; }

        _monCapas[nombre].addTo(mapInstance);
        if (_monCargadas[nombre] && nombre !== 'vivo') return; // estático: no se vuelve a pedir
        _monCargadas[nombre] = true;

        if (nombre === 'evaluaciones') return _monCargarEvaluaciones();
        if (nombre === 'recorridos') return _monCargarRecorridos();
        if (nombre === 'visitas') return _monCargarVisitas();
        if (nombre === 'vivo') return _monCargarVivo();
    }

    async function _monCargarEvaluaciones() {
        const grupo = _monCapas.evaluaciones;
        try {
            const res = await fetch('/api/monitoreo/evaluaciones');
            if (!res.ok) throw new Error('No se pudieron cargar los monitoreos.');
            const { data } = await res.json();
            const colorNivel = window.NIVEL_COLOR || { Alto: '#dc2626', Medio: '#d97706', Bajo: '#16a34a' };
            const iniciales = window._fitoIniciales || (n => String(n || '?').slice(0, 2).toUpperCase());
            (data || []).forEach((ev) => {
                let lat = ev.punto_lat, lng = ev.punto_lng;
                if (lat == null || lng == null) {
                    const foto = (ev.hallazgos || []).find((h) => h.lat != null && h.lng != null);
                    if (foto) { lat = foto.lat; lng = foto.lng; }
                }
                if (lat == null || lng == null) return;

                let nivelMax = null;
                (ev.hallazgos || []).forEach((h) => {
                    const orden = { Alto: 3, Medio: 2, Bajo: 1 };
                    let n = h.nivel;
                    if (!n && h.porcentaje != null) n = h.porcentaje >= 66 ? 'Alto' : h.porcentaje >= 33 ? 'Medio' : (h.porcentaje > 0 ? 'Bajo' : null);
                    if (n && (!nivelMax || orden[n] > orden[nivelMax])) nivelMax = n;
                });
                const color = colorNivel[nivelMax] || '#64748b';
                const loteNombre = ev.lote_nombre_actual || ev.lote_nombre || 'Fuera de lote';
                const fecha = ev.fecha ? new Date(ev.fecha).toLocaleDateString('es-BO', { day: '2-digit', month: 'short' }) : '';

                L.marker([lat, lng], {
                    pane: 'monPuntos',
                    icon: L.divIcon({ className: '', html: `<div class="mon-ini" style="background:${color};">${(iniciales(ev.evaluador) || '?').replace(/</g, '')}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] }),
                }).bindTooltip(`${loteNombre} · ${fecha}<br>${ev.evaluador || '-'}`, { direction: 'top', offset: [0, -12] })
                  .addTo(grupo);
            });
            if (!(data || []).length) _monAvisar('No hay monitoreos registrados todavía.');
        } catch (err) { _monAvisar(err.message); }
    }

    async function _monCargarRecorridos() {
        const grupo = _monCapas.recorridos;
        const colores = ['#16a34a', '#2563eb', '#db2777', '#f59e0b', '#7c3aed', '#0891b2', '#ea580c'];
        try {
            const desde = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
            const res = await fetch('/api/monitoreo/recorridos?limit=100&desde=' + desde);
            if (res.status === 403) throw new Error('Tu rol no tiene permiso para ver recorridos.');
            if (!res.ok) throw new Error('No se pudieron cargar los recorridos.');
            const { data } = await res.json();
            (data || []).forEach((r, i) => {
                const pts = (r.puntos || []).map((p) => [p.lat, p.lng]);
                if (pts.length < 2) return;
                L.polyline(pts, { color: colores[i % colores.length], weight: 4, opacity: 0.85, pane: 'monRutas' })
                    .bindTooltip(`${r.usuario_nombre || 'Recorrido'} · ${r.lote_nombre || ''}`, { sticky: true })
                    .addTo(grupo);
            });
            if (!(data || []).length) _monAvisar('No hay recorridos en los últimos 30 días.');
        } catch (err) { _monAvisar(err.message); }
    }

    async function _monCargarVisitas() {
        const grupo = _monCapas.visitas;
        const colorEstado = { pendiente: '#f59e0b', en_proceso: '#2563eb', completado: '#16a34a', cancelado: '#94a3b8', retrasado: '#dc2626' };
        try {
            const res = await fetch('/api/monitoreo/tareas');
            if (res.status === 403) throw new Error('Tu rol no tiene permiso para ver las visitas asignadas.');
            if (!res.ok) throw new Error('No se pudieron cargar las visitas asignadas.');
            const { data } = await res.json();
            (data || []).forEach((t) => {
                const color = colorEstado[t.estado_visual] || colorEstado.pendiente;
                const puntos = Array.isArray(t.puntos_gps) && t.puntos_gps.length ? t.puntos_gps : (t.lat != null && t.lng != null ? [{ lat: t.lat, lng: t.lng }] : []);
                puntos.forEach((p) => {
                    if (p.lat == null || p.lng == null) return;
                    L.circleMarker([Number(p.lat), Number(p.lng)], { radius: 7, color: '#fff', weight: 2, fillColor: color, fillOpacity: 0.9, pane: 'monPuntos' })
                        .bindTooltip(`${t.titulo}<br>${t.asignado_a_nombre || '-'} · ${t.estado_visual || t.estado}`, { direction: 'top' })
                        .addTo(grupo);
                });
            });
        } catch (err) { _monAvisar(err.message); }
    }

    function _monDetenerVivo() {
        if (_monVivoTimer) { clearInterval(_monVivoTimer); _monVivoTimer = null; }
    }

    async function _monCargarVivo() {
        const grupo = _monCapas.vivo;
        try {
            const res = await fetch('/api/monitoreo/posiciones');
            if (!res.ok) throw new Error('No se pudo cargar la posición de los técnicos.');
            const { data } = await res.json();
            grupo.clearLayers();
            const iniciales = window._fitoIniciales || (n => String(n || '?').slice(0, 2).toUpperCase());
            (data || []).forEach((p) => {
                L.marker([p.lat, p.lng], {
                    pane: 'monPuntos',
                    icon: L.divIcon({ className: '', html: `<div class="mon-ini mon-ini-vivo">${(iniciales(p.nombre_completo) || '?').replace(/</g, '')}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] }),
                }).bindTooltip(p.nombre_completo || '-', { direction: 'top' }).addTo(grupo);
            });
        } catch (err) { _monAvisar(err.message); }
        _monDetenerVivo();
        if (mapInstance && mapInstance.hasLayer(grupo)) {
            _monVivoTimer = setInterval(() => { if (mapInstance && mapInstance.hasLayer(grupo)) _monCargarVivo(); }, 30000);
        }
    }

    async function descargarYRenderizarLotes(pid) {
        try {
            proyectoData = { id: pid }; // Simulando el inyector del request
            const res = await fetch(`/api/mapas/proyectos/${pid}/lotes`);
            if(!res.ok) throw new Error("No payload PostGIS");
            const lotesFetch = await res.json();

            // Evitar duplicados si ya había lotes dibujados (p.ej. tras guardar lotes nuevos)
            mainLotesLayer.clearLayers();
            lotesLayerById.clear();
            lotesArr = [];

            let idDOMT = document.getElementById('total');
            if(idDOMT) idDOMT.textContent = lotesFetch.length;

            lotesFetch.forEach(L_Data => {
                try { dibujarPoligonoYVincular(L_Data); }
                catch(err) { console.warn('[Mapa] Error al dibujar lote:', L_Data?.nombre, err.message); }
            });
            actualizarHtmlVistaLotesEditor(); // para el editor
            actualizarHtmlPanelVisor();       // para el visor
            _renderizarGruposLotesPanel();    // checkboxes de Bloques en el panel Capas

            if(lotesFetch.length > 0) {
                mapInstance.fitBounds(mainLotesLayer.getBounds(), { padding: [40, 40] });
            }

        } catch(e) {
            console.warn("Fallo descargar DB Lotes, posiblemente por conectividad o vacio local.", e);
        }
    }

    // ── Visibilidad de lotes (ocultar/mostrar sin borrar) — persistida por proyecto ──
    function _claveLotesOcultos() {
        return 'lotesOcultos_' + (proyectoData?.id || 1);
    }
    function _leerLotesOcultos() {
        try { return new Set(JSON.parse(localStorage.getItem(_claveLotesOcultos())) || []); }
        catch (_) { return new Set(); }
    }
    function _guardarLotesOcultos(set) {
        try { localStorage.setItem(_claveLotesOcultos(), JSON.stringify([...set])); } catch (_) {}
    }
    function loteEstaOculto(loteId) {
        return _leerLotesOcultos().has(loteId);
    }
    function toggleVisibilidadLote(loteId) {
        const capa = lotesLayerById.get(loteId);
        if (!capa) return;
        const ocultos = _leerLotesOcultos();
        if (ocultos.has(loteId)) {
            ocultos.delete(loteId);
            mainLotesLayer.addLayer(capa);
        } else {
            ocultos.add(loteId);
            mainLotesLayer.removeLayer(capa);
        }
        _guardarLotesOcultos(ocultos);
        actualizarHtmlVistaLotesEditor();
        actualizarHtmlPanelVisor();
        _renderizarGruposLotesPanel();
    }
    function toggleVisibilidadGrupo(grupoId, mostrar) {
        const ocultos = _leerLotesOcultos();
        lotesArr.forEach(l => {
            const perteneceAlGrupo = grupoId === null ? !l.grupo_id : l.grupo_id === grupoId;
            if (!perteneceAlGrupo) return;
            const capa = lotesLayerById.get(l.id);
            if (!capa) return;
            if (mostrar) { ocultos.delete(l.id); mainLotesLayer.addLayer(capa); }
            else { ocultos.add(l.id); mainLotesLayer.removeLayer(capa); }
        });
        _guardarLotesOcultos(ocultos);
        actualizarHtmlVistaLotesEditor();
        actualizarHtmlPanelVisor();
        _renderizarGruposLotesPanel();
    }

    /** Oculta o muestra TODOS los polígonos de lotes de una vez (panel Capas del visor) */
    function toggleCapaLotes(visible) {
        if (!mapInstance || !mainLotesLayer) return;
        if (visible) { if (!mapInstance.hasLayer(mainLotesLayer)) mapInstance.addLayer(mainLotesLayer); }
        else { if (mapInstance.hasLayer(mainLotesLayer)) mapInstance.removeLayer(mainLotesLayer); }
    }

    /** Lista de Bloques con su propio checkbox ocultar/mostrar, para el panel Capas del visor */
    function _renderizarGruposLotesPanel() {
        const cont = document.getElementById('mapas-lotes-grupos-lista');
        if (!cont) return;
        const grupos = new Map();
        lotesArr.forEach(l => {
            const key = l.grupo_id || null;
            if (key === null) return; // "Sin bloque" no se lista individualmente aquí
            if (!grupos.has(key)) grupos.set(key, { nombre: l.bloque || ('Bloque ' + key), color: l.grupo_color || '#94a3b8', lotes: [] });
            grupos.get(key).lotes.push(l);
        });
        if (grupos.size === 0) {
            cont.innerHTML = '<p class="mapas-capas-nota">No hay lotes agrupados en Bloques todavía.</p>';
            return;
        }
        cont.innerHTML = '';
        [...grupos.entries()].sort((a, b) => a[1].nombre.localeCompare(b[1].nombre)).forEach(([grupoId, grupo]) => {
            const todosOcultos = grupo.lotes.every(l => loteEstaOculto(l.id));
            const label = document.createElement('label');
            label.style.cssText = 'display:flex;align-items:center;gap:7px;';
            label.innerHTML = `
                <input type="checkbox" ${todosOcultos ? '' : 'checked'}
                       onchange="window.MapasModule.toggleVisibilidadGrupo(${grupoId}, this.checked)">
                <span class="grupo-lotes-swatch" style="background:${grupo.color};display:inline-block;width:10px;height:10px;border-radius:3px;"></span>
                ${grupo.nombre} <span style="color:#94a3b8;font-size:11px;">(${grupo.lotes.length})</span>`;
            cont.appendChild(label);
        });
    }

    function dibujarPoligonoYVincular(lote) {
        let formaOptimizada;

        let localStyles = {
            color: lote.color || '#2e7d32',
            fillColor: lote.color_relleno || lote.colorRelleno || '#0f172a',
            fillOpacity: lote.opacidad !== undefined ? lote.opacidad : 0,
            weight: lote.grosor || 2
        };

        // Siempre dibujar desde coordenadas [lon, lat] → Leaflet [lat, lon]
        // geometria (GeoJSON) se reserva solo para cálculo de bbox en Sentinel
        if (!Array.isArray(lote.coordenadas) || lote.coordenadas.length < 3) {
            console.warn('[Mapa] Lote omitido — coordenadas inválidas:', lote.nombre);
            return;
        }
        const rawLatLng = lote.coordenadas.map(c => [c[1], c[0]]);
        formaOptimizada = L.polygon(rawLatLng, localStyles);

        const loteIdReal = lote.id || Date.now();
        formaOptimizada.loteId = loteIdReal;
        formaOptimizada.loteData = lote; // Memoria viva
        lotesLayerById.set(loteIdReal, formaOptimizada);
        if (!loteEstaOculto(loteIdReal)) formaOptimizada.addTo(mainLotesLayer);
        lotesArr.push(lote);

        // Panel de análisis satelital (NDVI/NDMI/BSI/Real) al hacer click en el lote —
        // no aplica en AgroParamo (perfil "mapas"), solo en LaSierra360.
        if (!window.APP_DEPLOYMENT?.mapsOnly) {
            const safeBotonAnalisis = `
                <div class="popup-container">
                    <div style="font-size:16px; font-weight:700; color:#1e293b; border-bottom: 2px solid #2e7d32; padding-bottom: 6px; margin-bottom: 8px;">${lote.nombre}</div>
                    <div style="font-size:11px; color:#64748b; margin-bottom: 10px; text-transform: uppercase; letter-spacing: 0.5px;">Panel Sentinel Hub</div>
                    <div class="ndvi-grid">
                        <button class="btn-analisis-grid" onclick="window.MapasModule.dispararCentinela(${loteIdReal}, '${lote.nombre}', ${proyectoData.id}, 'NDVI', 'Salud Vegetal')"><i class="fas fa-leaf"></i> NDVI</button>
                        <button class="btn-analisis-grid" onclick="window.MapasModule.dispararCentinela(${loteIdReal}, '${lote.nombre}', ${proyectoData.id}, 'NDMI', 'Humedad')"><i class="fas fa-tint"></i> NDMI</button>
                        <button class="btn-analisis-grid" onclick="window.MapasModule.dispararCentinela(${loteIdReal}, '${lote.nombre}', ${proyectoData.id}, 'BSI', 'Suelo Desnudo')"><i class="fas fa-mountain"></i> BSI</button>
                        <button class="btn-analisis-grid" onclick="window.MapasModule.dispararCentinela(${loteIdReal}, '${lote.nombre}', ${proyectoData.id}, 'TRUE_COLOR', 'RGB')"><i class="fas fa-satellite"></i> Real</button>
                    </div>
                </div>`;
            formaOptimizada.bindPopup(safeBotonAnalisis);
        }
        formaOptimizada.bindTooltip(lote.nombre, { direction: 'top' });

        // Hover Effect — solo resalta el borde (línea divisoria) en verde,
        // sin tocar el relleno (antes subía fillOpacity y se veía como un
        // fondo amarillo en los lotes con ese color de relleno).
        formaOptimizada.on('mouseover', function() {
            if(this.setStyle) this.setStyle({ color: '#16a34a', weight: 4 });
            else if(this.eachLayer) this.eachLayer(l=>l.setStyle({ color: '#16a34a', weight: 4 }));
        });
        formaOptimizada.on('mouseout', function() {
            if(this.setStyle) this.setStyle({ color: localStyles.color, weight: localStyles.weight });
            else if(this.eachLayer) this.eachLayer(l=>l.setStyle({ color: localStyles.color, weight: localStyles.weight }));
        });

        // Click handler para Selección de Orden
        formaOptimizada.on('click', function(e) {
            if (enModoOrden) {
                setTimeout(() => this.closePopup(), 10);
                toggleSeleccionLoteOA(this, loteIdReal);
            }
        });
    }

    // ════════════════════════════════════════════════════════════
    // INTERFAZ MULTI-INDICE (SENTINEL HUB INTEGRADOR)
    // ════════════════════════════════════════════════════════════
    async function dispararCentinela(idLayer, stringName, p_id, paramReq = 'NDVI', labelTx = 'Salud Vegetal') {
        // Deshabilitar todos los botones del popup para evitar doble-click
        const botonesAnalisis = document.querySelectorAll('.btn-analisis-grid');
        botonesAnalisis.forEach(b => { b.disabled = true; b.style.opacity = '0.5'; });

        try {
            let proxyLayer = null;
            mapInstance.eachLayer(lr => {
                if (lr.loteId === idLayer) proxyLayer = lr;
            });
            if (!proxyLayer) throw new Error("Capa gráfica perdida de memoria.");

            // Mostrar UX Visual del ERP global
            if(document.getElementById('loading')) {
                document.getElementById('loading-text').textContent = `Consultando satélite Copernicus (${paramReq})...`;
                document.getElementById('loading').style.display = 'block';
            }

            const rsp = await fetch(`/api/sentinel/analisis/${p_id}/${stringName}?tipo=${paramReq}`);
            const rspData = await rsp.json();
            if(!rsp.ok) throw new Error(rspData.error || "Falla en la API Satelital.");

            // Usar los bounds exactos que usó el backend para pedir la imagen
            // Esto garantiza alineación perfecta independiente de getBounds()
            const { image, bounds } = rspData;
            const leafletBounds = [[bounds.south, bounds.west], [bounds.north, bounds.east]];

            if(superCapaAnalisis) mapInstance.removeLayer(superCapaAnalisis);
            superCapaAnalisis = L.imageOverlay(image, leafletBounds, { opacity: 0.85 }).addTo(mapInstance);

            const p_inf = document.getElementById('panel-ndvi');
            if(p_inf) {
                document.getElementById('panel-nombre-analisis').innerHTML = `<i class="fas fa-layer-group"></i> ${paramReq} - ${labelTx}`;

                const descMap = {
                    'NDVI': '<b>Índice de Vegetación (NDVI)</b><br>Mide el vigor y salud de los cultivos. Valores cercanos a +1 (verde intenso) indican alta densidad foliar sana. Valores bajos (amarillo/rojo) sugieren estrés hídrico, plagas, o ausencia de vegetación.',
                    'NDMI': '<b>Índice de Humedad (NDMI)</b><br>Evalúa la presencia de agua en el interior de la vegetación (estrés hídrico). Útil para planificar riego oportuno en zonas con valores bajos.',
                    'BSI': '<b>Suelo Desnudo (BSI)</b><br>Identifica áreas sin cobertura vegetal. Ideal para analizar la preparación del terreno y uniformidad del suelo expuesto antes de la siembra.',
                    'TRUE_COLOR': '<b>Color Real (Óptico)</b><br>Fotografía satelital estándar en el espectro visible (RGB) del cuadrante para validación visual general del relieve.'
                };

                const descElement = document.getElementById('panel-desc-analisis');
                if(descElement) descElement.innerHTML = descMap[paramReq] || 'Análisis procesado exitosamente.';

                p_inf.style.display = 'block';
            }
            mapInstance.closePopup();

            if(document.getElementById('loading')) document.getElementById('loading').style.display = 'none';
            if(window.showToast) window.showToast(`Análisis ${paramReq} cargado para "${stringName}"`, 'success');

        } catch (fallo) {
            console.error(fallo);
            if(document.getElementById('loading')) document.getElementById('loading').style.display = 'none';
            if(window.showToast) window.showToast(`Error satelital: ${fallo.message}`, 'error');
        } finally {
            // Rehabilitar botones siempre, haya error o éxito
            botonesAnalisis.forEach(b => { b.disabled = false; b.style.opacity = ''; });
        }
    }

    function demolerCentinela() {
        if(superCapaAnalisis) {
            mapInstance.removeLayer(superCapaAnalisis);
            superCapaAnalisis = null;
        }
        const pinf = document.getElementById('panel-ndvi');
        if(pinf) pinf.style.display = 'none';
    }

    // ════════════════════════════════════════════════════════════
    // OPERACIONES DE DIBUJO CANVAS
    // ════════════════════════════════════════════════════════════
    function sincronizarDimensionCanvas() {
        if(!canvasTag) return;
        const domMap = document.getElementById('map');
        if(!domMap) return;
        const mapRect = domMap.getBoundingClientRect();
        const containerRect = canvasTag.parentElement.getBoundingClientRect();
        // Posicionar el canvas relativo al contenedor padre, no al viewport
        const offsetLeft = mapRect.left - containerRect.left;
        const offsetTop  = mapRect.top  - containerRect.top;
        canvasTag.width  = Math.round(mapRect.width);
        canvasTag.height = Math.round(mapRect.height);
        canvasTag.style.left   = offsetLeft + 'px';
        canvasTag.style.top    = offsetTop  + 'px';
        canvasTag.style.width  = mapRect.width  + 'px';
        canvasTag.style.height = mapRect.height + 'px';
    }
    
    function resetearModoDibujoXMapMove() {
        if (arrayPuntos.length > 0 && herramientaEditor !== 'select') {
            purgarLienzo(); arrayPuntos=[]; enDibujo=false; closeToStart=false;
        }
    }

    function purgarLienzo(){ if(ctx2d) ctx2d.clearRect(0,0,canvasTag.width,canvasTag.height); }

    function getMouseC(e) {
        const rc = canvasTag.getBoundingClientRect(); return { x: e.clientX-rc.left, y: e.clientY-rc.top };
    }

    function arrancarLienzo(e) {
        if (herramientaEditor === 'select') return;
        const pt = getMouseC(e);
        if (['polygon','curve','bezier'].includes(herramientaEditor) && arrayPuntos.length >= 3) {
            if(Math.hypot(pt.x - arrayPuntos[0].x, pt.y - arrayPuntos[0].y) <= RADIO_SNAP) {
                autoCerrarMagicamente(); return;
            }
        }
        enDibujo = true;
        
        if (herramientaEditor === 'freehand') {
            arrayPuntos = [pt];
            ctx2d.beginPath(); ctx2d.moveTo(pt.x, pt.y);
            ctx2d.strokeStyle = document.getElementById('color-borde').value;
            ctx2d.lineWidth = document.getElementById('grosor').value;
        } else if (['polygon', 'curve'].includes(herramientaEditor)) {
            arrayPuntos.push(pt); pintadorPoli();
        } else if (herramientaEditor === 'rectangle') {
            arrayPuntos = [pt];
        }
    }

    function fluidoLienzo(e) {
        if(!enDibujo) return;
        const ptx = getMouseC(e);

        if (herramientaEditor === 'freehand') {
            arrayPuntos.push(ptx);
            ctx2d.lineTo(ptx.x, ptx.y); ctx2d.stroke();
        } else if (herramientaEditor === 'rectangle' && arrayPuntos.length===1) {
            purgarLienzo();
            const i = arrayPuntos[0];
            ctx2d.strokeStyle = document.getElementById('color-borde').value;
            ctx2d.lineWidth = document.getElementById('grosor').value;
            ctx2d.strokeRect(i.x, i.y, ptx.x-i.x, ptx.y-i.y);
            ctx2d.fillStyle = document.getElementById('color-relleno').value;
            ctx2d.globalAlpha = parseInt(document.getElementById('opacidad').value)/100;
            ctx2d.fillRect(i.x, i.y, ptx.x-i.x, ptx.y-i.y);
            ctx2d.globalAlpha = 1;
            // Medición en tiempo real para rectángulo
            const tempPts = [i, {x:ptx.x, y:i.y}, ptx, {x:i.x, y:ptx.y}];
            const tempLatLngs = canvasPtsALatLngs(tempPts);
            actualizarBadgeArea(calcularAreaHa(tempLatLngs));
        } else if (['polygon','curve'].includes(herramientaEditor) && arrayPuntos.length > 0) {
            closeToStart = Math.hypot(ptx.x - arrayPuntos[0].x, ptx.y - arrayPuntos[0].y) <= RADIO_SNAP;
            pintadorPoli();
            // Línea guía punteada
            ctx2d.beginPath(); ctx2d.setLineDash([5,5]); ctx2d.strokeStyle='#888';
            ctx2d.moveTo(arrayPuntos[arrayPuntos.length-1].x, arrayPuntos[arrayPuntos.length-1].y);
            ctx2d.lineTo(ptx.x, ptx.y); ctx2d.stroke(); ctx2d.setLineDash([]);
            // Medición en tiempo real para polígono
            if (arrayPuntos.length >= 2) {
                const tempLatLngs = canvasPtsALatLngs([...arrayPuntos, ptx]);
                actualizarBadgeArea(calcularAreaHa(tempLatLngs));
            }
        }
    }

    function frenarLienzo(e) {
        if(!enDibujo) return;
        const ptx = getMouseC(e);
        if(herramientaEditor === 'freehand' && arrayPuntos.length > 5) {
            ctx2d.closePath(); materializarAPostGISCanvas(arrayPuntos);
        } else if (herramientaEditor === 'rectangle') {
            const ix = arrayPuntos[0];
            materializarAPostGISCanvas([ix, {x:ptx.x, y:ix.y}, ptx, {x:ix.x, y:ptx.y}]);
        }
        if(!['polygon','curve'].includes(herramientaEditor)) {
            enDibujo=false; arrayPuntos=[]; purgarLienzo();
        }
    }

    function autoCerrarMagicamente() {
        if(['polygon','curve'].includes(herramientaEditor) && arrayPuntos.length >=3) {
            materializarAPostGISCanvas(arrayPuntos);
            enDibujo=false; arrayPuntos=[]; purgarLienzo(); closeToStart=false;
        }
    }

    function pintadorPoli() {
        purgarLienzo();
        if(arrayPuntos.length === 0) return;
        ctx2d.strokeStyle = document.getElementById('color-borde').value;
        ctx2d.lineWidth = document.getElementById('grosor').value;
        ctx2d.beginPath();
        ctx2d.moveTo(arrayPuntos[0].x, arrayPuntos[0].y);
        for(let j=1; j<arrayPuntos.length; j++) ctx2d.lineTo(arrayPuntos[j].x, arrayPuntos[j].y);
        ctx2d.stroke();

        arrayPuntos.forEach((p,i) => {
            ctx2d.beginPath();
            if(i===0 && arrayPuntos.length>=3) {
                ctx2d.arc(p.x, p.y, closeToStart?12:8, 0, Math.PI*2);
                ctx2d.fillStyle = closeToStart?'#10b981':'#34d399';
                ctx2d.fill(); ctx2d.strokeStyle='white'; ctx2d.stroke();
            } else {
                ctx2d.arc(p.x, p.y, 4, 0, Math.PI*2); ctx2d.fillStyle='#ef4444'; ctx2d.fill();
            }
        });
    }

    /** Convierte array de puntos canvas a array de L.LatLng */
    function canvasPtsALatLngs(pts) {
        const mc = document.getElementById('map').getBoundingClientRect();
        const cc = canvasTag.getBoundingClientRect();
        return pts.map(p => {
            const cP = L.point(p.x + (cc.left - mc.left), p.y + (cc.top - mc.top));
            return mapInstance.containerPointToLatLng(cP);
        });
    }

    function materializarAPostGISCanvas(pts) {
        let geogP = canvasPtsALatLngs(pts);
        areaCalculadaHa = calcularAreaHa(geogP);
        actualizarBadgeArea(0); // ocultar badge al terminar el trazo
        currentPoligono = geogP;

        // Mostrar área en el modal
        const areaEl = document.getElementById('modal-area-valor');
        if (areaEl) areaEl.textContent = areaCalculadaHa.toFixed(4) + ' ha';

        // Pre-rellenar nombre si viene del panel
        const inNombre = document.getElementById('modal-nombre');
        if (inNombre) inNombre.value = document.getElementById('nombre-lote')?.value || '';

        document.getElementById('modal').style.display = 'flex';
        if (inNombre) inNombre.focus();
    }

    function bindearPropiedadesUI() {
        const cb = document.getElementById('color-borde'); const cbt = document.getElementById('color-borde-text');
        const cr = document.getElementById('color-relleno'); const crt = document.getElementById('color-relleno-text');
        const swatch = document.getElementById('lote-preview-swatch');
        function actualizarSwatch() {
            if (!swatch) return;
            const borde = cb?.value || '#c62828';
            const relleno = cr?.value || '#2e7d32';
            const op = parseInt(document.getElementById('opacidad')?.value || 0) / 100;
            swatch.style.borderColor = borde;
            swatch.style.background = relleno;
            swatch.style.opacity = 0.4 + op * 0.6;
        }
        if(cb && cbt) { cb.oninput=()=>{ cbt.value=cb.value; actualizarSwatch(); }; cbt.oninput=()=>{ cb.value=cbt.value; actualizarSwatch(); }; }
        if(cr && crt) { cr.oninput=()=>{ crt.value=cr.value; actualizarSwatch(); }; crt.oninput=()=>{ cr.value=crt.value; actualizarSwatch(); }; }
        const r1 = document.getElementById('grosor'); const r2 = document.getElementById('opacidad');
        if(r1) r1.oninput=()=>document.getElementById('grosor-val').textContent=r1.value;
        if(r2) r2.oninput=()=>{ document.getElementById('opacidad-val').textContent=r2.value+'%'; actualizarSwatch(); };
        actualizarSwatch();
    }

    // Modal Action HTML API
    function cerrarDialogoModal() {
        document.getElementById('modal').style.display='none';
        currentPoligono = null;
    }

    async function grabarDialogoModal() {
        const nr = document.getElementById('modal-nombre')?.value.trim();
        if(!nr) {
            if(window.showToast) window.showToast('El lote necesita un nombre antes de guardarse.', 'error');
            return;
        }

        const coordenadas = currentPoligono.map(lp => [lp.lng, lp.lat]);
        let fc = [...coordenadas];
        if(fc.length > 0 && (fc[0][0] !== fc[fc.length-1][0] || fc[0][1] !== fc[fc.length-1][1])) fc.push(fc[0]);

        // Recoger campos agronómicos
        const grupo_id_str = document.getElementById('modal-grupo')?.value;
        const grupo_id = grupo_id_str ? parseInt(grupo_id_str) : null;
        const metadatos = {
            cultivo:        document.getElementById('modal-cultivo')?.value || '',
            variedad:       document.getElementById('modal-variedad')?.value.trim() || '',
            responsable:    document.getElementById('modal-responsable')?.value.trim() || '',
            fecha_siembra:  document.getElementById('modal-fecha-siembra')?.value || '',
            tipo_suelo:     document.getElementById('modal-tipo-suelo')?.value || '',
            observaciones:  document.getElementById('modal-observaciones')?.value.trim() || '',
            area_ha:        parseFloat(areaCalculadaHa.toFixed(4))
        };

        const objLote = {
            nombre:       nr,
            grupo_id,
            color:        document.getElementById('color-borde')?.value || '#2e7d32',
            color_relleno:document.getElementById('color-relleno')?.value || '#0f172a',
            opacidad:     parseFloat((document.getElementById('opacidad')?.value || 0) / 100),
            grosor:       parseInt(document.getElementById('grosor')?.value || 2),
            coordenadas,
            geometria:    { type: "Polygon", coordinates: [fc] },
            metadatos
        };

        try {
            const pId = proyectoData?.id || 1;
            const res = await fetch(`/api/mapas/proyectos/${pId}/lotes`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(objLote)
            });
            const data = await res.json();
            if(!res.ok) throw new Error(data.error || 'Falla al persistir en PostGIS');

            objLote.id = data.id;
            if (grupo_id) {
                const g = _cacheGrupos.find(g => g.id === grupo_id);
                if (g) { objLote.bloque = g.nombre; objLote.grupo_color = g.color; }
            }
            dibujarPoligonoYVincular(objLote);
            cerrarDialogoModal();
            actualizarHtmlVistaLotesEditor();
            if(window.showToast) window.showToast(`Lote "${nr}" guardado — ${metadatos.area_ha} ha`, 'success');
        } catch(e) {
            console.error(e);
            if(window.showToast) window.showToast('Error al guardar: ' + e.message, 'error');
        }
    }

    function _renderTarjetaLote(l) {
        const meta = l.metadatos || {};
        const color = l.color || '#2e7d32';
        const oculto = loteEstaOculto(l.id);
        const tags = [];
        if (meta.cultivo)    tags.push(`<span class="lote-tag lote-tag-cultivo">${_capitalizar(meta.cultivo)}</span>`);
        if (meta.area_ha)    tags.push(`<span class="lote-tag lote-tag-area">${meta.area_ha} ha</span>`);
        if (meta.responsable) tags.push(`<span class="lote-tag lote-tag-resp"><i class="fas fa-user" style="font-size:9px;"></i> ${meta.responsable.split(' ')[0]}</span>`);

        const card = document.createElement('div');
        card.className = 'lote-card' + (oculto ? ' lote-oculto' : '');
        card.style.borderLeftColor = color;
        card.innerHTML = `
            <div class="lote-card-top">
                <span class="lote-card-nombre" onclick="window.MapasModule.focusLote(${l.id})" title="Centrar en mapa">${l.nombre}</span>
                <div class="lote-card-actions">
                    <button class="btn-mini btn-ver" title="Ver datos del lote" onclick="window.MapasModule.verDetalleLote(${l.id})">
                        <i class="fas fa-eye"></i>
                    </button>
                    <button class="btn-mini btn-color" title="Editar lote (nombre, ha, color)" onclick="window.MapasModule.abrirEditorColorLote(${l.id})">
                        <i class="fas fa-pen"></i>
                    </button>
                    <button class="btn-mini btn-ocultar" title="${oculto ? 'Mostrar en el mapa' : 'Ocultar del mapa'}" onclick="window.MapasModule.toggleVisibilidadLote(${l.id})">
                        <i class="fas ${oculto ? 'fa-eye-slash' : 'fa-eye'}"></i>
                    </button>
                    <button class="btn-mini btn-editar" title="Editar vértices" onclick="window.MapasModule.toggleEdicionVertices(${l.id})">
                        <i class="fas fa-pencil-alt"></i>
                    </button>
                    <button class="btn-mini btn-eliminar" title="Eliminar lote" onclick="window.MapasModule.eliminarBotonera(${l.id})">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
            ${tags.length ? `<div class="lote-card-meta">${tags.join('')}</div>` : ''}
        `;
        return card;
    }

    function actualizarHtmlVistaLotesEditor() {
        const lh = document.getElementById('lista-lotes'); if(!lh) return;
        const zL = document.getElementById('total-lotes'); if(zL) zL.textContent = lotesArr.length;

        if (lotesArr.length === 0) {
            lh.innerHTML = `
                <div class="lotes-empty-state">
                    <i class="fas fa-draw-polygon"></i>
                    <p>Selecciona una herramienta y dibuja el primer lote</p>
                </div>`;
            return;
        }

        // Agrupar por Bloque (grupo_id) — "Sin bloque" al final
        const grupos = new Map(); // grupoId(null permitido) -> { nombre, color, lotes:[] }
        lotesArr.forEach(l => {
            const key = l.grupo_id || null;
            if (!grupos.has(key)) {
                grupos.set(key, { nombre: l.bloque || 'Sin bloque', color: l.grupo_color || '#94a3b8', lotes: [] });
            }
            grupos.get(key).lotes.push(l);
        });
        const entradasOrdenadas = [...grupos.entries()].sort((a, b) => {
            if (a[0] === null) return 1;
            if (b[0] === null) return -1;
            return a[1].nombre.localeCompare(b[1].nombre);
        });

        lh.innerHTML = '';
        entradasOrdenadas.forEach(([grupoId, grupo]) => {
            if (grupos.size > 1 || grupoId !== null) {
                const todosOcultos = grupo.lotes.every(l => loteEstaOculto(l.id));
                const header = document.createElement('div');
                header.className = 'grupo-lotes-header';
                header.innerHTML = `
                    <span class="grupo-lotes-swatch" style="background:${grupo.color};"></span>
                    <span>${grupo.nombre}</span>
                    <span class="grupo-lotes-count">${grupo.lotes.length}</span>
                    <button class="grupo-lotes-toggle" title="${todosOcultos ? 'Mostrar todo el bloque' : 'Ocultar todo el bloque'}"
                            onclick="window.MapasModule.toggleVisibilidadGrupo(${grupoId === null ? 'null' : grupoId}, ${todosOcultos})">
                        <i class="fas ${todosOcultos ? 'fa-eye-slash' : 'fa-eye'}"></i>
                    </button>`;
                lh.appendChild(header);
            }
            const contenedor = document.createElement('div');
            contenedor.className = 'grupo-lotes-cards';
            grupo.lotes.forEach(l => contenedor.appendChild(_renderTarjetaLote(l)));
            lh.appendChild(contenedor);
        });
    }

    /**
     * Activa o desactiva la edición de vértices de un lote con leaflet-geoman
     */
    async function toggleEdicionVertices(loteId) {
        // Encontrar la capa del lote en el mapa
        let targetLayer = null;
        mainLotesLayer.eachLayer(lr => {
            if (lr.loteId === loteId) targetLayer = lr;
        });
        if (!targetLayer) {
            if(window.showToast) window.showToast('No se encontró la capa del lote en el mapa.', 'error');
            return;
        }

        const capas = targetLayer.getLayers ? targetLayer.getLayers() : [targetLayer];
        const capa = capas[0];
        if (!capa || !capa.pm) {
            if(window.showToast) window.showToast('Leaflet-Geoman no disponible. Recarga la página.', 'error');
            return;
        }

        if (capasEnEdicion[loteId]) {
            // Desactivar edición y guardar cambios
            capa.pm.disable();
            delete capasEnEdicion[loteId];

            const latLngs = capa.getLatLngs()[0];
            const coordenadas = latLngs.map(p => [p.lng, p.lat]);
            let fc = [...coordenadas];
            if(fc[0][0] !== fc[fc.length-1][0]) fc.push(fc[0]);
            const geometria = { type: "Polygon", coordinates: [fc] };
            const loteData = lotesArr.find(l => l.id === loteId) || {};
            const metadatosActuales = loteData.metadatos || {};
            const tieneAreaOficial = Boolean(metadatosActuales.area_ha_fuente);
            const area_ha = tieneAreaOficial
                ? Number(metadatosActuales.area_ha)
                : parseFloat(calcularAreaHa(latLngs).toFixed(4));

            // Actualizar lote en BD
            try {
                const metadatos = { ...metadatosActuales, area_ha };
                const res = await fetch(`/api/mapas/lotes/${loteId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ coordenadas, geometria, metadatos, area_ha })
                });
                if(!res.ok) throw new Error('Error al guardar edición');
                // Actualizar el área en memoria
                if (loteData.metadatos) loteData.metadatos.area_ha = area_ha;
                actualizarHtmlVistaLotesEditor();
                if(window.showToast) window.showToast(tieneAreaOficial
                    ? `Geometría actualizada — se conservan las ${area_ha} ha oficiales`
                    : `Lote editado — nueva área: ${area_ha} ha`, 'success');
            } catch(e) {
                if(window.showToast) window.showToast('Error al guardar edición: ' + e.message, 'error');
            }
        } else {
            // Mover vértices cambia forma y hectáreas de forma permanente, y puede
            // afectar mapas de aplicación, siembras y reportes ya registrados.
            const ok = await confirmarModal({
                titulo: 'Editar vértices del lote',
                subtitulo: 'Cambia la geometría de forma permanente',
                icono: 'fa-draw-polygon',
                tono: 'ambar',
                mensaje: 'Al mover los vértices cambian la forma y las hectáreas del lote de forma <strong>permanente</strong>. Esto puede afectar mapas de aplicación, siembras y reportes ya registrados con el polígono actual.',
                textoOk: 'Sí, editar vértices'
            });
            if (!ok) return;

            // false bloqueaba no solo crear un cruce nuevo, sino también ENTRAR en modo
            // edición cuando el polígono ya venía autointersectado — justo el caso que
            // se necesita poder corregir. La restricción al dibujar (aplicacion-mapa.js)
            // no se toca.
            capa.pm.enable({ allowSelfIntersection: true });
            capasEnEdicion[loteId] = capa;
            if(window.showToast) window.showToast('Edición activada — arrastra los vértices. Haz clic en ✏ para guardar.', 'info');
        }
    }

    // ════════════════════════════════════════════════════════════
    // EDITAR COLOR / RELLENO / OPACIDAD DE UN LOTE YA GUARDADO
    // ════════════════════════════════════════════════════════════
    function abrirEditorColorLote(loteId) {
        const lote = lotesArr.find(l => l.id === loteId);
        if (!lote) return;
        document.getElementById('modal-editar-color-lote')?.remove();

        const colorBorde = lote.color || '#2e7d32';
        const colorRelleno = lote.color_relleno || '#0f172a';
        const opacidadPct = Math.round((lote.opacidad !== undefined ? lote.opacidad : 0) * 100);
        const sinRelleno = opacidadPct === 0;
        const haActual = lote.metadatos && lote.metadatos.area_ha != null ? lote.metadatos.area_ha : '';

        const modal = document.createElement('div');
        modal.id = 'modal-editar-color-lote';
        modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:10003;display:flex;align-items:center;justify-content:center;background:rgba(10,16,28,.72);backdrop-filter:blur(6px);';
        modal.innerHTML = `
            <div style="background:#fff;border-radius:16px;width:100%;max-width:340px;box-shadow:0 24px 60px rgba(0,0,0,.35);font-family:Inter,Arial,sans-serif;overflow:hidden;">
                <div style="background:linear-gradient(135deg,#5b21b6,#8b5cf6);padding:16px 20px;display:flex;align-items:center;justify-content:space-between;">
                    <div style="color:#fff;font-weight:700;font-size:.92rem;"><i class="fas fa-pen"></i> Editar lote</div>
                    <button onclick="document.getElementById('modal-editar-color-lote').remove()"
                        style="background:rgba(255,255,255,.15);border:none;color:#fff;width:26px;height:26px;border-radius:50%;cursor:pointer;">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div style="padding:18px 20px;display:flex;flex-direction:column;gap:14px;">
                    <div>
                        <label style="font-size:.76rem;font-weight:600;color:#475569;display:block;margin-bottom:5px;">Nombre del lote</label>
                        <input type="text" id="editlote-nombre" value="${(lote.nombre || '').replace(/"/g, '&quot;')}" maxlength="120"
                               style="width:100%;height:34px;border:1px solid #e2e8f0;border-radius:7px;padding:0 10px;font-size:.85rem;box-sizing:border-box;">
                    </div>
                    <div>
                        <label style="font-size:.76rem;font-weight:600;color:#475569;display:block;margin-bottom:5px;">Hectáreas</label>
                        <input type="number" id="editlote-ha" value="${haActual}" min="0" step="0.0001" placeholder="Sin calcular"
                               style="width:100%;height:34px;border:1px solid #e2e8f0;border-radius:7px;padding:0 10px;font-size:.85rem;box-sizing:border-box;">
                    </div>
                    <div>
                        <label style="font-size:.76rem;font-weight:600;color:#475569;display:block;margin-bottom:5px;">Color de borde</label>
                        <input type="color" id="editcolor-borde" value="${colorBorde}" style="width:100%;height:34px;border:1px solid #e2e8f0;border-radius:7px;cursor:pointer;">
                    </div>
                    <div>
                        <label style="font-size:.76rem;font-weight:600;color:#475569;display:block;margin-bottom:5px;">Color de relleno</label>
                        <input type="color" id="editcolor-relleno" value="${colorRelleno}" ${sinRelleno ? 'disabled' : ''}
                               style="width:100%;height:34px;border:1px solid #e2e8f0;border-radius:7px;cursor:pointer;">
                    </div>
                    <div>
                        <label style="display:flex;justify-content:space-between;font-size:.76rem;font-weight:600;color:#475569;">
                            <span>Opacidad del relleno</span><span id="editcolor-opacidad-val">${opacidadPct}%</span>
                        </label>
                        <input type="range" id="editcolor-opacidad" min="0" max="100" value="${opacidadPct}" ${sinRelleno ? 'disabled' : ''}
                               oninput="document.getElementById('editcolor-opacidad-val').textContent=this.value+'%'"
                               style="width:100%;margin-top:4px;">
                    </div>
                    <label style="display:flex;align-items:center;gap:8px;font-size:.78rem;font-weight:600;color:#475569;cursor:pointer;background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:8px;padding:8px 10px;">
                        <input type="checkbox" id="editcolor-sin-relleno" ${sinRelleno ? 'checked' : ''}
                               onchange="window.MapasModule.toggleSinRellenoColorLote(this.checked)"
                               style="width:15px;height:15px;accent-color:#8b5cf6;cursor:pointer;">
                        Sin relleno (transparente) — solo se ve el borde
                    </label>
                </div>
                <div style="padding:12px 20px 18px;display:flex;gap:10px;justify-content:flex-end;">
                    <button onclick="document.getElementById('modal-editar-color-lote').remove()"
                        style="padding:9px 16px;border-radius:8px;border:1.5px solid #e2e8f0;background:#fff;color:#374151;cursor:pointer;font-size:.82rem;font-weight:600;">Cancelar</button>
                    <button onclick="window.MapasModule.guardarColorLote(${loteId})"
                        style="padding:9px 18px;border-radius:8px;border:none;background:#8b5cf6;color:#fff;cursor:pointer;font-size:.82rem;font-weight:700;">Guardar</button>
                </div>
            </div>`;
        document.body.appendChild(modal);
    }

    function cerrarEditorColorLote() {
        document.getElementById('modal-editar-color-lote')?.remove();
    }

    function toggleSinRellenoColorLote(sinRelleno) {
        const relleno = document.getElementById('editcolor-relleno');
        const opacidad = document.getElementById('editcolor-opacidad');
        const opacidadVal = document.getElementById('editcolor-opacidad-val');
        if (!relleno || !opacidad) return;
        if (sinRelleno) {
            opacidad.dataset.valorPrevio = opacidad.value;
            relleno.disabled = true;
            opacidad.disabled = true;
            opacidad.value = 0;
        } else {
            relleno.disabled = false;
            opacidad.disabled = false;
            opacidad.value = opacidad.dataset.valorPrevio && opacidad.dataset.valorPrevio !== '0' ? opacidad.dataset.valorPrevio : 35;
        }
        if (opacidadVal) opacidadVal.textContent = opacidad.value + '%';
    }

    async function guardarColorLote(loteId) {
        const lote = lotesArr.find(l => l.id === loteId);
        if (!lote) return;
        const nombre = document.getElementById('editlote-nombre')?.value.trim();
        if (!nombre) {
            if (window.showToast) window.showToast('El nombre del lote no puede quedar vacío', 'error');
            return;
        }
        const haTexto = document.getElementById('editlote-ha')?.value;
        const area_ha = haTexto !== '' && Number.isFinite(parseFloat(haTexto)) ? parseFloat(haTexto) : null;
        const sinRelleno = document.getElementById('editcolor-sin-relleno')?.checked;
        const color = document.getElementById('editcolor-borde')?.value;
        const color_relleno = document.getElementById('editcolor-relleno')?.value;
        const opacidad = sinRelleno ? 0 : parseInt(document.getElementById('editcolor-opacidad')?.value ?? 35, 10) / 100;
        // Editar las ha a mano las marca como "oficiales" para que no se
        // recalculen solas la próxima vez que se mueva un vértice (ver
        // toggleEdicionVertices / metadatos.area_ha_fuente).
        const metadatos = { ...(lote.metadatos || {}) };
        if (area_ha !== null) { metadatos.area_ha = area_ha; metadatos.area_ha_fuente = 'manual'; }
        try {
            const res = await fetch(`/api/mapas/lotes/${loteId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nombre, color, color_relleno, opacidad, metadatos, area_ha })
            });
            if (!res.ok) throw new Error('No se pudo guardar el lote');
            lote.nombre = nombre;
            lote.color = color; lote.color_relleno = color_relleno; lote.opacidad = opacidad;
            lote.metadatos = metadatos;
            const capa = lotesLayerById.get(loteId);
            if (capa) capa.setStyle({ color, fillColor: color_relleno, fillOpacity: opacidad });
            cerrarEditorColorLote();
            actualizarHtmlVistaLotesEditor();
            if (window.showToast) window.showToast('Lote actualizado', 'success');
        } catch (e) {
            if (window.showToast) window.showToast('Error al guardar el lote: ' + e.message, 'error');
        }
    }

    // ════════════════════════════════════════════════════════════
    // CARGA DE DATOS DESDE BD (técnicos y variedades/productos)
    // ════════════════════════════════════════════════════════════
    let _cacheGrupos = [];
    async function cargarDatosFormModal() {
        try {
            const resGrupos = await fetch('/api/mapas/grupos');
            if (resGrupos.ok) {
                _cacheGrupos = await resGrupos.json();
            }
        } catch (e) { console.warn('No se pudieron cargar grupos:', e.message); }

        try {
            // Cargar solo usuarios con rol técnico (endpoint público de mapas)
            const resUsuarios = await fetch('/api/mapas/tecnicos');
            if (resUsuarios.ok) {
                const usuarios = await resUsuarios.json();
                _cacheTecnicos = (usuarios.data || usuarios || []).map(u => ({
                    id: u.id,
                    nombre: u.nombre_completo || u.username
                }));
            }
        } catch (e) { console.warn('No se pudieron cargar técnicos:', e.message); }

        if (!window.APP_DEPLOYMENT?.mapsOnly) try {
            // Cargar productos del inventario como variedades
            const resProductos = await fetch('/api/inventario/productos');
            if (resProductos.ok) {
                const productos = await resProductos.json();
                _cacheVariedades = (productos.data || productos || []).map(p => ({
                    id: p.id,
                    nombre: p.nombre_comercial || p.nombre,
                    categoria: p.categoria || ''
                }));
            }
        } catch (e) { console.warn('No se pudieron cargar variedades:', e.message); }

        _poblarSelectsModal();
    }

    function _poblarSelectsModal() {
        const selGrupo = document.getElementById('modal-grupo');
        if (selGrupo) {
            selGrupo.innerHTML = '<option value="">— Seleccionar Bloque —</option>';
            _cacheGrupos.forEach(g => {
                const opt = document.createElement('option');
                opt.value = g.id;
                opt.textContent = g.nombre;
                selGrupo.appendChild(opt);
            });
        }

        const selTec = document.getElementById('modal-responsable');
        if (selTec) {
            selTec.innerHTML = '<option value="">— Sin asignar —</option>';
            _cacheTecnicos.forEach(t => {
                const opt = document.createElement('option');
                opt.value = t.nombre;
                opt.textContent = t.nombre;
                selTec.appendChild(opt);
            });
        }

        const selVar = document.getElementById('modal-variedad');
        if (selVar && window.APP_DEPLOYMENT?.mapsOnly) {
            if (selVar.tagName === 'SELECT') {
                const input = document.createElement('input');
                input.id = selVar.id;
                input.className = selVar.className;
                input.type = 'text';
                input.maxLength = 100;
                input.placeholder = 'Variedad (opcional)';
                input.value = selVar.value;
                selVar.replaceWith(input);
            }
            return;
        }
        if (selVar) {
            selVar.innerHTML = '<option value="">— Sin especificar —</option>';
            if (_cacheVariedades.length === 0) {
                const optVacio = document.createElement('option');
                optVacio.value = '';
                optVacio.textContent = '(Registre variedades en Inventario)';
                optVacio.disabled = true;
                selVar.appendChild(optVacio);
            } else {
                _cacheVariedades.forEach(v => {
                    const opt = document.createElement('option');
                    opt.value = v.nombre;
                    opt.textContent = v.nombre + (v.categoria ? ` · ${v.categoria}` : '');
                    selVar.appendChild(opt);
                });
            }
        }
    }

    async function promptNuevoBloque() {
        const nombre = prompt("Ingresa el nombre del nuevo Bloque:");
        if(!nombre) return;
        try {
            const res = await fetch('/api/mapas/grupos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nombre })
            });
            if(!res.ok) throw new Error('Error al crear bloque');
            await cargarDatosFormModal(); // Recargar opciones
            if(window.showToast) window.showToast('Bloque creado con éxito', 'success');
        } catch(e) {
            if(window.showToast) window.showToast('Error: ' + e.message, 'error');
        }
    }

    // ════════════════════════════════════════════════════════════
    // DETALLE DEL LOTE (drawer lateral)
    // ════════════════════════════════════════════════════════════
    function verDetalleLote(loteId) {
        const lote = lotesArr.find(l => l.id === loteId);
        if (!lote) return;
        const meta = lote.metadatos || {};

        // Actualizar cabecera del drawer
        const elNombre = document.getElementById('detalle-nombre');
        const elSub    = document.getElementById('detalle-area-sub');
        if (elNombre) elNombre.textContent = lote.nombre;
        if (elSub)    elSub.textContent = meta.area_ha ? `${meta.area_ha} ha` : 'Área no calculada';

        // Botón NDVI
        const btnNDVI = document.getElementById('detalle-btn-sentinel');
        if (btnNDVI) btnNDVI.onclick = () => {
            cerrarDetalleLote();
            window.MapasModule.dispararCentinela(lote.id, lote.nombre, proyectoData?.id || 1, 'NDVI', 'Salud Vegetal');
        };

        // Construir el cuerpo
        const body = document.getElementById('detalle-body');
        if (!body) return;
        body.innerHTML = `
            <!-- Sección: Identificación -->
            <div class="detalle-section">
                <div class="detalle-section-title"><i class="fas fa-tag"></i> Identificación</div>
                <div class="detalle-grid">
                    <div class="detalle-field">
                        <div class="detalle-field-label">Área</div>
                        <div class="detalle-field-value highlight">${meta.area_ha ? meta.area_ha + ' ha' : '—'}</div>
                    </div>
                    <div class="detalle-field">
                        <div class="detalle-field-label">Cultivo</div>
                        <div class="detalle-field-value ${meta.cultivo ? '' : 'empty'}">${_capitalizar(meta.cultivo) || 'No especificado'}</div>
                    </div>
                    <div class="detalle-field">
                        <div class="detalle-field-label">Bloque</div>
                        <div class="detalle-field-value ${lote.bloque && lote.bloque !== 'Sin bloque' ? '' : 'empty'}">
                            ${lote.bloque && lote.bloque !== 'Sin bloque' ? `<i class="fas fa-layer-group" style="color:#7c3aed;margin-right:4px;font-size:10px;"></i>${lote.bloque}` : 'Sin bloque asignado'}
                        </div>
                    </div>
                </div>
            </div>

            <!-- Sección: Datos Agronómicos -->
            <div class="detalle-section">
                <div class="detalle-section-title"><i class="fas fa-flask"></i> Datos Agronómicos</div>
                <div class="detalle-grid">
                    <div class="detalle-field">
                        <div class="detalle-field-label">Variedad / Híbrido</div>
                        <div class="detalle-field-value ${meta.variedad ? '' : 'empty'}">${meta.variedad || 'No especificado'}</div>
                    </div>
                    <div class="detalle-field">
                        <div class="detalle-field-label">Técnico</div>
                        <div class="detalle-field-value ${meta.responsable ? '' : 'empty'}">${meta.responsable || 'Sin asignar'}</div>
                    </div>
                    <div class="detalle-field">
                        <div class="detalle-field-label">Fecha de Siembra</div>
                        <div class="detalle-field-value ${meta.fecha_siembra ? '' : 'empty'}">${meta.fecha_siembra ? _formatFecha(meta.fecha_siembra) : 'No registrada'}</div>
                    </div>
                    <div class="detalle-field">
                        <div class="detalle-field-label">Tipo de Suelo</div>
                        <div class="detalle-field-value ${meta.tipo_suelo ? '' : 'empty'}">${_capitalizar(meta.tipo_suelo) || 'No especificado'}</div>
                    </div>
                </div>
            </div>

            ${meta.observaciones ? `
            <!-- Sección: Observaciones -->
            <div class="detalle-section">
                <div class="detalle-section-title"><i class="fas fa-clipboard-list"></i> Observaciones</div>
                <div class="detalle-obs">${meta.observaciones}</div>
            </div>` : ''}

            <!-- Sección: Estilo visual -->
            <div class="detalle-section">
                <div class="detalle-section-title"><i class="fas fa-palette"></i> Estilo Visual</div>
                <div class="detalle-grid">
                    <div class="detalle-field">
                        <div class="detalle-field-label">Color Borde</div>
                        <div style="display:flex;align-items:center;gap:8px;">
                            <div style="width:20px;height:20px;border-radius:4px;background:${lote.color || '#2e7d32'};border:1px solid rgba(255,255,255,0.2);flex-shrink:0;"></div>
                            <span class="detalle-field-value" style="font-size:12px;font-family:monospace;">${lote.color || '—'}</span>
                        </div>
                    </div>
                    <div class="detalle-field">
                        <div class="detalle-field-label">Color Fondo</div>
                        <div style="display:flex;align-items:center;gap:8px;">
                            <div style="width:20px;height:20px;border-radius:4px;background:${lote.color_relleno || '#0f172a'};border:1px solid rgba(255,255,255,0.2);flex-shrink:0;"></div>
                            <span class="detalle-field-value" style="font-size:12px;font-family:monospace;">${lote.color_relleno || '—'}</span>
                        </div>
                    </div>
                </div>
            </div>
        `;

        // Enfocar en el mapa descontando el drawer que se va a abrir a la derecha
        enfoqueGeograficoLocal(loteId, { drawer: true });

        // Mostrar drawer
        document.getElementById('detalle-overlay').classList.add('visible');
        document.getElementById('detalle-drawer').classList.add('visible');
    }

    function cerrarDetalleLote() {
        document.getElementById('detalle-overlay')?.classList.remove('visible');
        document.getElementById('detalle-drawer')?.classList.remove('visible');
    }

    function _capitalizar(str) {
        if (!str) return '';
        return str.charAt(0).toUpperCase() + str.slice(1).replace(/-/g, ' ');
    }
    function _formatFecha(str) {
        if (!str) return '—';
        try {
            const [y, m, d] = str.split('-');
            return `${d}/${m}/${y}`;
        } catch { return str; }
    }

    // ════════════════════════════════════════════════════════════
    // PANEL ARRASTRABLE Y MINIMIZABLE — genérico
    // ════════════════════════════════════════════════════════════

    /**
     * Hace que un panel flotante sea arrastrable y minimizable.
     * @param {HTMLElement} panel   - El elemento raíz del panel
     * @param {HTMLElement} btnMin  - El botón de minimizar (puede ser null)
     */
    // Implementación compartida con el boceto de Planificación (capas-teselas.js).
    function _hacerPanelArrastrable(panel, btnMin) {
        window.hacerPanelArrastrable(panel, btnMin, {
            alMinimizar: (abierto) => { if (panel?.id === 'panel-visor') ajustarPanelMovil(panel, abierto); },
            puedeArrastrar: () => !(panel?.id === 'panel-visor' && window.matchMedia('(max-width: 768px)').matches),
        });
    }

    /** Inicializa el panel del editor de lotes */
    function inicializarPanelArrastrable() {
        _hacerPanelArrastrable(
            document.querySelector('.panel-herramientas'),
            document.getElementById('btn-minimizar-panel')
        );
    }

    // ════════════════════════════════════════════════════════════
    // PANEL VISOR "UBICAR LOTES"
    // ════════════════════════════════════════════════════════════

    let _visorQuery = ''; // texto del buscador

    function inicializarPanelVisor() {
        const panel = document.getElementById('panel-visor');
        const btnMin = document.getElementById('btn-minimizar-visor');
        _hacerPanelArrastrable(panel, btnMin);

        // Arranca retraído: al entrar al mapa, que no tape lotes con las
        // herramientas abiertas — el usuario las expande si las necesita.
        if (panel) panel.classList.add('minimizado');
        const icono = btnMin?.querySelector('i');
        if (icono) icono.className = 'fas fa-chevron-right';
    }

    /** Renderiza tarjetas de lotes en el panel del visor */
    function actualizarHtmlPanelVisor() {
        const container = document.getElementById('lista-visor');
        const countEl   = document.getElementById('visor-count');
        if (!container) return;

        // Filtrar
        const q = (_visorQuery || '').toLowerCase().trim();
        const filtrados = q
            ? lotesArr.filter(l => {
                const meta = l.metadatos || {};
                return l.nombre.toLowerCase().includes(q)
                    || (meta.cultivo || '').toLowerCase().includes(q)
                    || (meta.responsable || '').toLowerCase().includes(q);
              })
            : [...lotesArr];

        if (countEl) countEl.textContent = filtrados.length;

        if (filtrados.length === 0) {
            container.innerHTML = `
                <div class="lotes-empty-state">
                    <i class="fas fa-map-marked-alt"></i>
                    <p>${q ? 'Sin resultados para "' + q + '"' : 'No hay lotes registrados'}</p>
                </div>`;
            return;
        }

        container.innerHTML = '';
        filtrados.forEach(l => {
            const meta  = l.metadatos || {};
            const color = l.color || '#2e7d32';
            const tags  = [];
            if (meta.cultivo)     tags.push(`<span class="lote-tag lote-tag-cultivo">${_capitalizar(meta.cultivo)}</span>`);
            if (meta.area_ha)     tags.push(`<span class="lote-tag lote-tag-area">${meta.area_ha} ha</span>`);
            if (meta.responsable) tags.push(`<span class="lote-tag lote-tag-resp"><i class="fas fa-user" style="font-size:9px;"></i> ${meta.responsable.split(' ')[0]}</span>`);

            const oculto = loteEstaOculto(l.id);
            const card = document.createElement('div');
            card.className = 'lote-card lote-card-visor' + (oculto ? ' lote-oculto' : '');
            card.style.borderLeftColor = color;
            card.innerHTML = `
                <div class="lote-card-top">
                    <span class="lote-card-nombre" title="Centrar en mapa"
                          onclick="window.MapasModule.ubicarLote(${l.id})">${l.nombre}</span>
                    <div class="lote-card-actions">
                        <button class="btn-mini btn-ubicar" title="Ubicar en el mapa"
                                onclick="window.MapasModule.ubicarLote(${l.id})">
                            <i class="fas fa-map-marker-alt"></i>
                        </button>
                        <button class="btn-mini btn-ver" title="Ver datos del lote"
                                onclick="window.MapasModule.verDetalleLote(${l.id})">
                            <i class="fas fa-eye"></i>
                        </button>
                        <button class="btn-mini btn-ocultar" title="${oculto ? 'Mostrar en el mapa' : 'Ocultar del mapa'}"
                                onclick="window.MapasModule.toggleVisibilidadLote(${l.id})">
                            <i class="fas ${oculto ? 'fa-eye-slash' : 'fa-eye'}"></i>
                        </button>
                    </div>
                </div>
                ${tags.length ? `<div class="lote-card-meta">${tags.join('')}</div>` : ''}
            `;
            container.appendChild(card);
        });
    }

    /** Filtra la lista del visor según texto */
    function filtrarLotesVisor(query) {
        _visorQuery = query || '';
        actualizarHtmlPanelVisor();
    }

    /**
     * Centra el mapa en un lote y aplica un efecto de destello para indicarlo.
     */
    function ubicarLote(loteId) {
        enfoqueGeograficoLocal(loteId);
    }

    /** Centra el mapa para ver todos los lotes */
    function centrarTodosLotes() {
        if (!mainLotesLayer || !lotesArr.length) return;
        mapInstance.fitBounds(mainLotesLayer.getBounds(), { padding: [40, 40] });
    }

    async function subirCambiosTotalesBD() {
        const id_p = proyectoData?.id || 1;
        if(window.showToast) window.showToast('Sincronización completa con el Proyecto PostGIS (ID: ' + id_p + ')', 'info');
    }

    // Modal de confirmación con el estilo de la app (reemplaza window.confirm)
    function confirmarModal({ titulo, subtitulo = '', mensaje, icono = 'fa-question-circle',
                              tono = 'verde', textoOk = 'Confirmar', textoCancelar = 'Cancelar' }) {
        const tonos = {
            verde: { grad: 'linear-gradient(135deg,#14532d,#15803d)', btn: '#15803d', sombra: 'rgba(21,128,61,.35)' },
            ambar: { grad: 'linear-gradient(135deg,#92400e,#d97706)', btn: '#d97706', sombra: 'rgba(217,119,6,.35)' },
            rojo:  { grad: 'linear-gradient(135deg,#7f1d1d,#dc2626)', btn: '#dc2626', sombra: 'rgba(220,38,38,.35)' },
        };
        const t = tonos[tono] || tonos.verde;
        return new Promise(resolve => {
            const overlay = document.createElement('div');
            overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:20000;display:flex;align-items:center;justify-content:center;background:rgba(10,16,28,.72);opacity:1;visibility:visible;backdrop-filter:blur(6px);';
            overlay.innerHTML = `
                <div style="background:#fff;border-radius:16px;width:100%;max-width:420px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.4);font-family:Inter,Arial,sans-serif;">
                    <div style="background:${t.grad};padding:18px 20px;display:flex;align-items:center;gap:10px;">
                        <div style="width:38px;height:38px;background:rgba(255,255,255,.18);border-radius:10px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                            <i class="fas ${icono}" style="color:#fff;font-size:1rem;"></i>
                        </div>
                        <div>
                            <div style="color:#fff;font-weight:700;font-size:.92rem;">${titulo}</div>
                            ${subtitulo ? `<div style="color:rgba(255,255,255,.7);font-size:.72rem;">${subtitulo}</div>` : ''}
                        </div>
                    </div>
                    <div style="padding:20px 22px 8px;">
                        <p style="font-size:.85rem;color:#374151;margin:0;line-height:1.55;">${mensaje}</p>
                    </div>
                    <div style="padding:14px 22px 20px;display:flex;gap:10px;justify-content:flex-end;">
                        <button data-accion="cancelar"
                            style="padding:9px 18px;border-radius:8px;border:1.5px solid #e2e8f0;background:#fff;color:#374151;cursor:pointer;font-size:.82rem;font-weight:600;">
                            ${textoCancelar}
                        </button>
                        <button data-accion="ok"
                            style="padding:9px 20px;border-radius:8px;border:none;background:${t.btn};color:#fff;cursor:pointer;font-size:.82rem;font-weight:700;box-shadow:0 2px 8px ${t.sombra};">
                            ${textoOk}
                        </button>
                    </div>
                </div>`;
            const cerrar = ok => { overlay.remove(); document.removeEventListener('keydown', onKey); resolve(ok); };
            const onKey = e => { if (e.key === 'Escape') cerrar(false); };
            overlay.querySelector('[data-accion="cancelar"]').onclick = () => cerrar(false);
            overlay.querySelector('[data-accion="ok"]').onclick = () => cerrar(true);
            overlay.addEventListener('click', e => { if (e.target === overlay) cerrar(false); });
            document.addEventListener('keydown', onKey);
            document.body.appendChild(overlay);
            overlay.querySelector('[data-accion="ok"]').focus();
        });
    }

    async function pulverizarLotesBD() {
        const ok = await confirmarModal({
            titulo: 'Limpiar el canvas',
            subtitulo: 'Solo afecta lo que ves en pantalla',
            icono: 'fa-eraser',
            tono: 'ambar',
            mensaje: 'Se quitan los lotes del mapa <strong>localmente</strong>. Los guardados en el servidor no se tocan y vuelven a aparecer al recargar.',
            textoOk: 'Sí, limpiar'
        });
        if (!ok) return;
        mainLotesLayer.clearLayers(); lotesArr=[]; actualizarHtmlVistaLotesEditor();
        if(window.showToast) window.showToast('Canvas limpiado.', 'info');
    }

    // Centra el lote en la parte VISIBLE del mapa (descuenta panel flotante y drawer)
    // y lo resalta con un pulso ámbar. Usado por el nombre, el marcador y el ojo.
    function enfoqueGeograficoLocal(loteId, { drawer = false } = {}) {
        if (!mapInstance || !mainLotesLayer) return;
        let target = null;
        mainLotesLayer.eachLayer(lr => { if (lr.loteId === loteId) target = lr; });
        if (!target) return;
        const bounds = target.getBounds ? target.getBounds() : target.getLayers()[0].getBounds();

        const mapRect = mapInstance.getContainer().getBoundingClientRect();
        let izq = 0, der = 0;
        const panel = document.querySelector('.panel-herramientas');
        if (panel && !panel.classList.contains('minimizado')) {
            const r = panel.getBoundingClientRect();
            const centroPanel = (r.left + r.right) / 2;
            if (centroPanel < mapRect.left + mapRect.width / 2) izq = Math.max(izq, r.right - mapRect.left);
            else der = Math.max(der, mapRect.right - r.left);
        }
        const drawerEl = document.getElementById('detalle-drawer');
        if (drawer || drawerEl?.classList.contains('visible')) {
            der = Math.max(der, drawerEl?.getBoundingClientRect().width || 340);
        }
        mapInstance.flyToBounds(bounds, {
            paddingTopLeft:     [izq + 32, 48],
            paddingBottomRight: [der + 32, 48],
            maxZoom: 17,
            duration: 0.7
        });

        // Resaltado: 3 pulsos ámbar y vuelve al estilo del lote
        const d = target.loteData || {};
        const original = {
            color: d.color || '#2e7d32', weight: d.grosor || 2,
            fillOpacity: d.opacidad !== undefined ? d.opacidad : 0.35, dashArray: null
        };
        const aplicar = s => target.setStyle ? target.setStyle(s) : target.eachLayer?.(l => l.setStyle(s));
        if (target.bringToFront) target.bringToFront();
        if (target._pulsoTimer) clearTimeout(target._pulsoTimer);
        let n = 0;
        const pulso = () => {
            aplicar(n % 2 === 0
                ? { color: '#f59e0b', weight: 6, fillOpacity: 0.55, dashArray: null }
                : { color: '#f59e0b', weight: 3, fillOpacity: 0.25, dashArray: '6 4' });
            n++;
            target._pulsoTimer = n < 6 ? setTimeout(pulso, 350) : setTimeout(() => aplicar(original), 400);
        };
        pulso();
        if (target.openTooltip) target.openTooltip();
    }

    async function erradicarCromaticaBD(q_id) {
        const lote = lotesArr.find(l => l.id === q_id);
        const nombreLote = lote?.nombre || 'este lote';

        let confirmado = false;
        await new Promise((resolve, reject) => {
            const overlay = document.createElement('div');
            overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:20000;display:flex;align-items:center;justify-content:center;background:rgba(10,16,28,.75);opacity:1;visibility:visible;backdrop-filter:blur(6px);';
            overlay.innerHTML = `
                <div style="background:#fff;border-radius:16px;width:100%;max-width:400px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.4);font-family:Inter,Arial,sans-serif;">
                    <div style="background:linear-gradient(135deg,#7f1d1d,#dc2626);padding:18px 20px;position:relative;">
                        <div style="display:flex;align-items:center;gap:10px;">
                            <div style="width:38px;height:38px;background:rgba(255,255,255,.18);border-radius:10px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                                <i class="fas fa-exclamation-triangle" style="color:#fff;font-size:1rem;"></i>
                            </div>
                            <div>
                                <div style="color:#fff;font-weight:700;font-size:.92rem;">Eliminar lote permanentemente</div>
                                <div style="color:rgba(255,255,255,.65);font-size:.72rem;">Esta acción no se puede deshacer</div>
                            </div>
                        </div>
                    </div>
                    <div style="padding:20px 22px 8px;">
                        <p style="font-size:.83rem;color:#374151;margin:0 0 14px;line-height:1.55;">
                            Estás por eliminar el lote <strong style="color:#dc2626;">"${nombreLote}"</strong> y todos sus datos asociados de forma permanente.
                        </p>
                        <label style="font-size:.78rem;font-weight:600;color:#475569;display:block;margin-bottom:5px;">
                            Para confirmar, escribe el nombre del lote:
                        </label>
                        <input type="text" id="confirm-delete-input" placeholder="${nombreLote}"
                               style="width:100%;padding:9px 12px;border:1.5px solid #e2e8f0;border-radius:8px;font-size:.85rem;box-sizing:border-box;font-family:inherit;outline:none;transition:border .2s;"
                               oninput="
                                   const ok=this.value.trim()===document.getElementById('confirm-delete-input').dataset.nombre;
                                   document.getElementById('btn-confirmar-delete').disabled=!ok;
                                   document.getElementById('btn-confirmar-delete').style.opacity=ok?'1':'.45';
                               "
                               data-nombre="${nombreLote}">
                        <p style="font-size:.71rem;color:#94a3b8;margin:6px 0 0;">El nombre debe coincidir exactamente (mayúsculas y minúsculas).</p>
                    </div>
                    <div style="padding:14px 22px 20px;display:flex;gap:10px;justify-content:flex-end;">
                        <button id="btn-cancelar-delete"
                            style="padding:9px 18px;border-radius:8px;border:1.5px solid #e2e8f0;background:#fff;color:#374151;cursor:pointer;font-size:.82rem;font-weight:600;">
                            Cancelar
                        </button>
                        <button id="btn-confirmar-delete" disabled
                            style="padding:9px 20px;border-radius:8px;border:none;background:#dc2626;color:#fff;cursor:pointer;font-size:.82rem;font-weight:700;opacity:.45;display:flex;align-items:center;gap:7px;">
                            <i class="fas fa-trash"></i> Eliminar lote
                        </button>
                    </div>
                </div>`;
            document.body.appendChild(overlay);
            document.getElementById('confirm-delete-input').focus();
            document.getElementById('btn-cancelar-delete').onclick = () => { overlay.remove(); resolve(false); };
            document.getElementById('btn-confirmar-delete').onclick = () => { overlay.remove(); resolve(true); };
        }).then(r => { confirmado = !!r; });

        if (!confirmado) return;

        try {
            const res = await fetch(`/api/mapas/lotes/${q_id}`, { method: 'DELETE' });
            if(!res.ok) throw new Error('No se pudo borrar del servidor');
            lotesArr = lotesArr.filter(lt => lt.id !== q_id);
            mainLotesLayer.eachLayer(lr => {
                if(lr.loteId===q_id) mainLotesLayer.removeLayer(lr);
            });
            lotesLayerById.delete(q_id);
            const ocultos = _leerLotesOcultos();
            if (ocultos.delete(q_id)) _guardarLotesOcultos(ocultos);
            actualizarHtmlVistaLotesEditor();
            if(window.showToast) window.showToast('Lote "' + nombreLote + '" eliminado', 'warning');
        } catch(e) {
            if(window.showToast) window.showToast(e.message, 'error');
        }
    }

    // ════════════════════════════════════════════════════════════
    // IMPRESIÓN DEL MAPA CON NOMBRES DE LOTES
    // ════════════════════════════════════════════════════════════
    function imprimirMapa() {
        if (!mapInstance) return;

        // Actualizar fecha en la cabecera de impresión
        const el = document.getElementById('print-header-fecha');
        if (el) {
            const hoy = new Date().toLocaleDateString('es-PE', {
                weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
            });
            el.textContent = hoy;
        }

        // Abrir todos los tooltips de lotes permanentemente
        mainLotesLayer.eachLayer(layer => {
            if (layer.getTooltip) layer.openTooltip();
        });

        // Dar tiempo al DOM para renderizar los tooltips antes de imprimir
        setTimeout(() => {
            window.print();
            // Cerrar los tooltips después de que el diálogo de impresión cierre
            // Cerrar los tooltips después de que el diálogo de impresión cierre
            mainLotesLayer.eachLayer(layer => {
                if (layer.getTooltip) layer.closeTooltip();
            });
        }, 200);
    }

    // ════════════════════════════════════════════════════════════
    // SELECCIÓN DE LOTES PARA ORDEN DE APLICACIÓN
    // ════════════════════════════════════════════════════════════
    function activarModoOrden() {
        enModoOrden = true;
        lotesSeleccionadosOA.clear();
        
        const panel = document.getElementById('panel-seleccion-oa');
        if (panel) panel.style.display = 'flex';
        
        if (window.showToast) window.showToast('Modo de selección activo. Haz clic en los lotes.', 'info');
        actualizarPanelSeleccionOA();
    }

    function cancelarModoOrden() {
        enModoOrden = false;
        
        lotesSeleccionadosOA.forEach((layer) => {
            const path = layer.getElement();
            if (path) path.classList.remove('lote-seleccionado-oa');
        });
        lotesSeleccionadosOA.clear();
        
        const panel = document.getElementById('panel-seleccion-oa');
        if (panel) panel.style.display = 'none';
    }

    function toggleSeleccionLoteOA(layer, loteId) {
        if (!enModoOrden) return false;

        const path = layer.getElement();
        
        if (lotesSeleccionadosOA.has(loteId)) {
            lotesSeleccionadosOA.delete(loteId);
            if (path) path.classList.remove('lote-seleccionado-oa');
        } else {
            lotesSeleccionadosOA.set(loteId, layer);
            if (path) path.classList.add('lote-seleccionado-oa');
        }
        
        actualizarPanelSeleccionOA();
        return true;
    }

    function actualizarPanelSeleccionOA() {
        let totalHa = 0;
        lotesSeleccionadosOA.forEach((layer, id) => {
            const l = lotesArr.find(x => x.id == id);
            if (l && l.metadatos && l.metadatos.area_ha) {
                totalHa += parseFloat(l.metadatos.area_ha);
            }
        });
        
        document.getElementById('lotes-seleccionados-count').textContent = lotesSeleccionadosOA.size;
        document.getElementById('lotes-seleccionados-area').textContent = totalHa.toFixed(2);
        
        const btnContinuar = document.getElementById('btn-continuar-oa');
        if (btnContinuar) {
            btnContinuar.disabled = lotesSeleccionadosOA.size === 0;
        }
    }

    function continuarOrdenMapa() {
        if (lotesSeleccionadosOA.size === 0) return;
        
        const lotesParaOrden = [];
        let totalHa = 0;
        
        lotesSeleccionadosOA.forEach((layer, id) => {
            const l = lotesArr.find(x => x.id == id);
            if (l) {
                const ha = parseFloat(l.metadatos ? l.metadatos.area_ha || 0 : 0);
                totalHa += ha;
                lotesParaOrden.push({
                    id: l.id,
                    nombre: l.nombre,
                    bloque: l.bloque || 'Sin bloque',
                    area_ha: ha,
                    cultivo: l.metadatos ? l.metadatos.cultivo : ''
                });
            }
        });

        sessionStorage.setItem('lotesOAPreSeleccionados', JSON.stringify({
            lotes: lotesParaOrden,
            area_total: totalHa
        }));

        // 'orden-nueva' es la vista registrada en navigation.js (antes se usaba
        // '#erp/ordenes/nueva', que no existe y dejaba al usuario en el mapa)
        enModoOrden = false;
        if (typeof window.navigateTo === 'function') {
            window.navigateTo('orden-nueva');
        } else {
            window.location.hash = 'orden-nueva';
        }
    }

    // Expose Public API to Window for global onclick listeners in navigation HTML injections
    return {
        inicializarVisorMapa,
        inicializarEditorMapas,
        dispararCentinela,
        demolerCentinela,
        cerrarModal: cerrarDialogoModal,
        confirmarLote: grabarDialogoModal,
        guardarTodo: subirCambiosTotalesBD,
        limpiarTodo: pulverizarLotesBD,
        descargarYRenderizarLotes,
        focusLote: enfoqueGeograficoLocal,
        eliminarBotonera: erradicarCromaticaBD,
        toggleEdicionVertices,
        toggleVisibilidadLote,
        toggleVisibilidadGrupo,
        toggleCapaLotes,
        loteEstaOculto,
        abrirEditorColorLote,
        cerrarEditorColorLote,
        toggleSinRellenoColorLote,
        guardarColorLote,
        verDetalleLote,
        cerrarDetalleLote,
        ubicarLote,
        centrarTodosLotes,
        filtrarLotesVisor,
        imprimirMapa,
        activarModoOrden,
        cancelarModoOrden,
        continuarOrdenMapa,
        promptNuevoBloque,
        getMap: () => mapInstance,
        getProyectoId: () => proyectoData?.id || 1,
        toggleCapaMonitoreo,
        cambiarFondoMapa,
        toggleHidrografia,
        toggleHidrografiaJRC,
        toggleRiesgoInra,
        toggleMinimizarCapas,
        zoomMapa,
        pantallaCompletaMapa
    };

})();

// Shorthand Global bridges format HTML string event `cerrarNDVI()` and others inside innerHTML
window.cerrarNDVI         = () => window.MapasModule.demolerCentinela();
window.cerrarModal        = () => window.MapasModule.cerrarModal();
window.confirmarLote      = () => window.MapasModule.confirmarLote();
window.guardarTodo        = () => window.MapasModule.guardarTodo();
window.limpiarTodo        = () => window.MapasModule.limpiarTodo();
window.cerrarDetalleLote  = () => window.MapasModule.cerrarDetalleLote();

// ═══════════════════════════════════════════════════════════════════════════
// IMPORTAR PDF GEOREFERENCIADO → dibujar lotes automáticamente
// ═══════════════════════════════════════════════════════════════════════════

let _pdfPreviewMap     = null;   // Leaflet map dentro del modal de preview
let _pdfPreviewLayers  = [];     // Capas dibujadas en el preview
let _pdfGeojsonActual  = null;   // GeoJSON extraído (para guardar si el usuario confirma)
let _pdfPoligonoSel    = null;   // Índice del polígono seleccionado (o null = todos)
let _pdfOverlayMain    = null;   // L.imageOverlay activo en el mapa principal
let _pdfOverlayPreview = null;   // L.imageOverlay en el mapa de preview

async function importarPdfLote(input) {
    const file = input.files[0];
    if (!file) return;
    input.value = '';  // reset para poder reimportar el mismo archivo

    // Mostrar estado de carga
    const modal = document.getElementById('modal-pdf-preview');
    const info  = document.getElementById('pdf-preview-info');
    const lista = document.getElementById('pdf-poligonos-lista');
    const btnGuardar = document.getElementById('btn-pdf-guardar-lote');

    document.getElementById('pdf-preview-nombre').textContent = file.name;
    info.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Extrayendo polígonos del PDF…';
    lista.innerHTML = '';
    btnGuardar.disabled = true;
    _pdfGeojsonActual = null;
    _pdfPoligonoSel   = null;
    modal.classList.add('show');

    // Inicializar mapa de preview si no existe
    if (!_pdfPreviewMap) {
        _pdfPreviewMap = L.map('pdf-preview-mapa', { attributionControl: false })
            .setView([-16.3, -63.6], 13);
        L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 20,
        }).addTo(_pdfPreviewMap);
    }
    // Limpiar capas previas
    _pdfPreviewLayers.forEach(l => _pdfPreviewMap.removeLayer(l));
    _pdfPreviewLayers = [];
    setTimeout(() => _pdfPreviewMap.invalidateSize(), 100);

    // Enviar PDF al backend (respuesta inmediata con jobId)
    const formData = new FormData();
    formData.append('pdf', file);

    let jobId;
    try {
        const res = await fetch('/api/mapas/importar-pdf', { method: 'POST', body: formData });
        const json = await res.json();
        if (!json.success) throw new Error(json.message || 'Error desconocido');
        jobId = json.jobId;
    } catch (e) {
        info.innerHTML = `<i class="fas fa-triangle-exclamation" style="color:#ef4444;"></i> <strong>Error:</strong> ${e.message}`;
        return;
    }

    // Polling hasta que el job termine
    const t0 = Date.now();

    // Barra de progreso estimada
    info.innerHTML = `
        <div style="font-family:Arial,sans-serif;font-size:.82rem;color:#374151;margin-bottom:6px;">
            <i class="fas fa-cog fa-spin" style="color:#2e7d32;margin-right:6px;"></i>
            <span id="pdf-prog-label">Subiendo archivo…</span>
        </div>
        <div style="background:#e2e8f0;border-radius:99px;height:10px;overflow:hidden;">
            <div id="pdf-prog-bar" style="height:100%;width:0%;border-radius:99px;
                 background:linear-gradient(90deg,#16a34a,#4ade80);
                 transition:width .4s ease;"></div>
        </div>
        <div style="display:flex;justify-content:space-between;margin-top:3px;font-size:.72rem;color:#94a3b8;">
            <span id="pdf-prog-paso">Extrayendo coordenadas…</span>
            <span id="pdf-prog-pct">0%</span>
        </div>`;

    const progBar   = document.getElementById('pdf-prog-bar');
    const progLabel = document.getElementById('pdf-prog-label');
    const progPaso  = document.getElementById('pdf-prog-paso');
    const progPct   = document.getElementById('pdf-prog-pct');

    // Etapas estimadas (porcentaje → label)
    const ETAPAS = [
        { pct:  5, paso: 'Leyendo metadata…' },
        { pct: 25, paso: 'Extrayendo coordenadas GPTS…' },
        { pct: 45, paso: 'Renderizando imagen del mapa…' },
        { pct: 75, paso: 'Comprimiendo imagen JPEG…' },
        { pct: 88, paso: 'Preparando respuesta…' },
    ];

    // Progreso simulado: crece rápido al inicio, se frena antes del 90%
    // para no llegar a 100% antes de que el job termine.
    const DURACION_EST = 4000; // ms estimados en servidor
    let pctActual = 0;
    let etapaIdx  = 0;

    const intervalo = setInterval(() => {
        const elapsed = Date.now() - t0;
        // Curva: rápido hasta 85%, luego muy lento
        const raw = (elapsed / DURACION_EST) * 100;
        pctActual = Math.min(88, raw < 70 ? raw : 70 + (raw - 70) * 0.3);

        progBar.style.width = pctActual.toFixed(1) + '%';
        progPct.textContent = Math.round(pctActual) + '%';

        // Avanzar etapa si corresponde
        while (etapaIdx < ETAPAS.length && pctActual >= ETAPAS[etapaIdx].pct) {
            progPaso.textContent = ETAPAS[etapaIdx].paso;
            etapaIdx++;
        }
    }, 200);

    // Polling hasta que el job termine
    let geojson;
    while (true) {
        await new Promise(r => setTimeout(r, 800));

        let poll;
        try {
            const r = await fetch(`/api/mapas/importar-pdf/${jobId}`);
            poll = await r.json();
        } catch (e) {
            clearInterval(intervalo);
            info.innerHTML = `<i class="fas fa-triangle-exclamation" style="color:#ef4444;"></i> <strong>Error de red:</strong> ${e.message}`;
            return;
        }

        if (!poll.success && poll.status === 'error') {
            clearInterval(intervalo);
            info.innerHTML = `<i class="fas fa-triangle-exclamation" style="color:#ef4444;"></i> <strong>Error:</strong> ${poll.message}`;
            return;
        }
        if (poll.status === 'done') {
            clearInterval(intervalo);
            progBar.style.width = '100%';
            progBar.style.background = 'linear-gradient(90deg,#15803d,#22c55e)';
            progPct.textContent = '100%';
            progPaso.textContent = '¡Polígono listo!';
            progLabel.innerHTML = '<i class="fas fa-circle-check" style="color:#16a34a;margin-right:6px;"></i>Lote encontrado';
            geojson = poll.data;
            // Guardar jobId e imgStatus para continuar descargando la imagen
            geojson._jobId    = jobId;
            geojson._imgStatus = poll.imgStatus;
            if (poll.imgStatus === 'done' && poll.imgData) {
                geojson._imgData = poll.imgData;
            }
            break;
        }
        if (Date.now() - t0 > 55000) {
            clearInterval(intervalo);
            info.innerHTML = `<i class="fas fa-triangle-exclamation" style="color:#ef4444;"></i> Tiempo de espera agotado.`;
            return;
        }
    }

    _pdfGeojsonActual = geojson;
    const total = geojson.features.length;
    const origen = geojson.meta?.origen === 'vectorial' ? 'polígonos vectoriales' : 'encuadre del mapa (sin vectores detectados)';

    // Función auxiliar: aplica overlay de imagen en el preview
    function _aplicarOverlayPreview(imgData) {
        const b = imgData.bounds || geojson.meta?.bounds;
        if (!b || !imgData.imagen?.base64) return;
        const bounds = [[b.lat_min, b.lon_min], [b.lat_max, b.lon_max]];
        const url = `data:${imgData.imagen.tipo};base64,${imgData.imagen.base64}`;
        if (_pdfOverlayPreview) _pdfPreviewMap.removeLayer(_pdfOverlayPreview);
        _pdfOverlayPreview = L.imageOverlay(url, bounds, { opacity: 0.85, zIndex: 1 }).addTo(_pdfPreviewMap);
        _pdfPreviewLayers.push(_pdfOverlayPreview);
        _pdfGeojsonActual._imgUrl    = url;
        _pdfGeojsonActual._imgBounds = bounds;
        // Actualizar chip de imagen en el info
        const chip = document.getElementById('pdf-img-chip');
        if (chip) { chip.style.opacity = '1'; chip.innerHTML = '<i class="fas fa-image"></i> Imagen cargada'; }
    }

    info.innerHTML = `
        <i class="fas fa-circle-check" style="color:#2e7d32;"></i>
        <strong>${total} polígono${total !== 1 ? 's' : ''}</strong> encontrado${total !== 1 ? 's' : ''}
        — Origen: <em>${origen}</em>.
        <span id="pdf-img-chip" style="background:#f1f5f9;color:#94a3b8;border-radius:4px;padding:1px 6px;font-size:.75rem;transition:all .3s;">
            <i class="fas fa-image"></i> Cargando imagen…
        </span>
        ${total > 1 ? '<br>Seleccioná uno para guardar solo ese, o guardá todos.' : ''}`;

    // Si la imagen ya llegó junto con el polígono (raro, pero posible)
    if (geojson._imgStatus === 'done' && geojson._imgData) {
        _aplicarOverlayPreview(geojson._imgData);
    } else if (geojson._imgStatus === 'pending') {
        // Seguir polling solo para la imagen
        (async () => {
            const tImg = Date.now();
            while (Date.now() - tImg < 30000) {
                await new Promise(r => setTimeout(r, 900));
                try {
                    const r = await fetch(`/api/mapas/importar-pdf/${jobId}`);
                    const p = await r.json();
                    if (p.imgStatus === 'done' && p.imgData) {
                        _aplicarOverlayPreview(p.imgData);
                        break;
                    }
                    if (p.imgStatus === 'error' || !p.success) break;
                } catch (_) { break; }
            }
        })();
    }

    // Dibujar todos los polígonos encima del overlay
    geojson.features.forEach((feat, i) => {
        const color = total === 1 ? '#16a34a' : `hsl(${(i * 137) % 360},65%,40%)`;
        const layer = L.geoJSON(feat, {
            style: { color, weight: 2.5, fillOpacity: 0.08, fillColor: color },
        }).addTo(_pdfPreviewMap);
        _pdfPreviewLayers.push(layer);

        const pts = feat.properties.puntos;
        layer.bindTooltip(`Polígono ${i + 1} · ${pts} puntos`, { sticky: true });
        layer.on('click', () => seleccionarPoligonoPdf(i));
    });

    // Centrar el mapa en la imagen/polígonos
    try {
        if (_pdfGeojsonActual._imgBounds) {
            _pdfPreviewMap.fitBounds(_pdfGeojsonActual._imgBounds, { padding: [10, 10] });
        } else {
            const vectorLayers = _pdfPreviewLayers.filter(l => l.getBounds);
            if (vectorLayers.length) {
                _pdfPreviewMap.fitBounds(L.featureGroup(vectorLayers).getBounds(), { padding: [20, 20] });
            }
        }
    } catch (_) {}

    // Chips de selección
    if (total > 1) {
        lista.innerHTML = `
            <span style="font-family:Arial;font-size:.75rem;color:#64748b;align-self:center;">Seleccionar:</span>
            <button onclick="seleccionarPoligonoPdf(null)"
                    style="font-size:.72rem;padding:4px 10px;border-radius:5px;border:1.5px solid #2e7d32;background:#e8f5e9;color:#2e7d32;cursor:pointer;font-weight:700;">
                Todos (${total})
            </button>` +
            geojson.features.map((_, i) => `
            <button onclick="seleccionarPoligonoPdf(${i})"
                    style="font-size:.72rem;padding:4px 10px;border-radius:5px;border:1.5px solid #94a3b8;background:#f8fafc;color:#475569;cursor:pointer;">
                Polígono ${i + 1}
            </button>`).join('');
    }

    btnGuardar.disabled = false;
    seleccionarPoligonoPdf(total === 1 ? 0 : null);
}

function seleccionarPoligonoPdf(idx) {
    _pdfPoligonoSel = idx;
    if (!_pdfGeojsonActual) return;

    // Resaltar selección en el mapa
    _pdfPreviewLayers.forEach((layer, i) => {
        const seleccionado = idx === null || i === idx;
        layer.setStyle({ opacity: seleccionado ? 1 : 0.25, fillOpacity: seleccionado ? 0.25 : 0.05 });
    });

    // Actualizar chips
    document.querySelectorAll('#pdf-poligonos-lista button').forEach((btn, bi) => {
        const esEste = bi === 0 ? idx === null : bi - 1 === idx;
        btn.style.borderColor = esEste ? '#2e7d32' : '#94a3b8';
        btn.style.background  = esEste ? '#e8f5e9' : '#f8fafc';
        btn.style.color       = esEste ? '#2e7d32' : '#475569';
    });

    const btnGuardar = document.getElementById('btn-pdf-guardar-lote');
    const n = idx === null ? _pdfGeojsonActual.features.length : 1;
    btnGuardar.innerHTML = `<i class="fas fa-save"></i> Guardar ${n > 1 ? n + ' lotes' : 'lote'} en el mapa`;
}

async function guardarLotesDesdePdf() {
    if (!_pdfGeojsonActual) return;

    const features = _pdfPoligonoSel === null
        ? _pdfGeojsonActual.features
        : [_pdfGeojsonActual.features[_pdfPoligonoSel]];

    // Dibujar en el mapa principal usando el mismo sistema que el editor
    const mainMap = window.MapasModule.getMap();
    if (!mainMap) { alert('El mapa principal no está listo.'); return; }

    // Poner imagen georeferenciada como overlay (si existe)
    if (_pdfGeojsonActual._imgUrl && _pdfGeojsonActual._imgBounds) {
        if (_pdfOverlayMain) { mainMap.removeLayer(_pdfOverlayMain); }
        _pdfOverlayMain = L.imageOverlay(
            _pdfGeojsonActual._imgUrl,
            _pdfGeojsonActual._imgBounds,
            { opacity: 0.75, zIndex: 1, interactive: false }
        ).addTo(mainMap);

        // Control de opacidad flotante sobre el mapa
        _mostrarControlOverlay(mainMap);
    }

    features.forEach((feat, i) => {
        const layer = L.geoJSON(feat, {
            style: { color: '#16a34a', weight: 2.5, fillOpacity: 0.08, fillColor: '#16a34a' },
        }).addTo(mainMap);

        layer.bindTooltip(`Lote importado ${i + 1}`, { permanent: false });
    });

    // Centrar el mapa principal en los datos
    try {
        const fitBounds = _pdfGeojsonActual._imgBounds ||
            L.featureGroup(features.map(f => L.geoJSON(f))).getBounds();
        mainMap.fitBounds(fitBounds, { padding: [40, 40] });
    } catch (_) {}

    cerrarModalPdfPreview();

    // Toast de éxito
    if (window.showToast) {
        window.showToast(`${features.length} lote${features.length > 1 ? 's' : ''} importado${features.length > 1 ? 's' : ''} — usá el editor para ajustar y guardar`, 'success');
    }
}

function cerrarModalPdfPreview() {
    document.getElementById('modal-pdf-preview')?.classList.remove('show');
    _pdfGeojsonActual  = null;
    _pdfPoligonoSel    = null;
    _pdfOverlayPreview = null;
}

// Control flotante de opacidad del overlay PDF en el mapa principal
function _mostrarControlOverlay(map) {
    let ctrl = document.getElementById('pdf-overlay-ctrl');
    if (ctrl) ctrl.remove();

    ctrl = document.createElement('div');
    ctrl.id = 'pdf-overlay-ctrl';
    ctrl.style.cssText = `
        position:absolute; bottom:80px; right:14px; z-index:900;
        background:rgba(255,255,255,.95); border-radius:10px;
        padding:10px 14px; box-shadow:0 2px 10px rgba(0,0,0,.18);
        font-family:Arial,sans-serif; font-size:12px; color:#1a472a;
        display:flex; flex-direction:column; gap:6px; min-width:160px;
    `;
    ctrl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;">
            <span><i class="fas fa-image" style="margin-right:5px;"></i>Mapa PDF</span>
            <button onclick="document.getElementById('pdf-overlay-ctrl').remove(); if(window._pdfOverlayMain && window.MapasModule.getMap()){window.MapasModule.getMap().removeLayer(window._pdfOverlayMain); window._pdfOverlayMain=null;}"
                    style="border:none;background:none;cursor:pointer;color:#94a3b8;font-size:13px;padding:0 2px;">
                <i class="fas fa-times"></i>
            </button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
            <i class="fas fa-sun" style="font-size:10px;color:#94a3b8;"></i>
            <input type="range" min="0" max="100" value="75" style="flex:1;cursor:pointer;"
                   oninput="if(window._pdfOverlayMain) window._pdfOverlayMain.setOpacity(this.value/100)">
            <i class="fas fa-sun" style="font-size:13px;color:#374151;"></i>
        </div>
    `;

    // Insertar dentro del contenedor del mapa
    const mapEl = map.getContainer();
    mapEl.style.position = 'relative';
    mapEl.appendChild(ctrl);

    // Exponer referencia global para el botón de cierre
    window._pdfOverlayMain = _pdfOverlayMain;
}


// ════════════════════════════════════════════════════════════════
// MÓDULO ORTOFOTOS / COG (GeoTIFF Cloud Optimized)
// EPSG:32720 — WGS84 / UTM zone 20S (Bolivia)
// ════════════════════════════════════════════════════════════════

let _cogCapasActivas = new Map();

function _cargarLibsCOG() {
    return new Promise((resolve, reject) => {
        if (window.GeoRasterLayer && window.parseGeoraster) { resolve(); return; }
        let loaded = 0;
        const libs = [
            'https://cdnjs.cloudflare.com/ajax/libs/proj4js/2.11.0/proj4.js',
            'https://cdn.jsdelivr.net/npm/georaster@1.6.0/dist/georaster.browser.bundle.min.js',
            'https://cdn.jsdelivr.net/npm/georaster-layer-for-leaflet@3.10.0/dist/georaster-layer-for-leaflet.min.js',
        ];
        const onLoad = () => { if (++loaded === libs.length) resolve(); };
        libs.forEach(src => {
            const s = document.createElement('script');
            s.src = src;
            s.onload = onLoad;
            s.onerror = () => reject(new Error('Error cargando: ' + src));
            document.head.appendChild(s);
        });
    });
}

function _configurarProj4() {
    if (window.proj4 && !proj4.defs('EPSG:32720')) {
        proj4.defs('EPSG:32720', '+proj=utm +zone=20 +south +datum=WGS84 +units=m +no_defs');
    }
}

async function abrirPanelOrtofotos() {
    const modal = document.getElementById('modal-ortofotos');
    const lista = document.getElementById('ortofotos-lista');
    modal.classList.add('show');
    lista.innerHTML = '<div style="color:#94a3b8;font-size:.82rem;"><i class="fas fa-spinner fa-spin"></i> Cargando lista…</div>';
    try {
        const r = await fetch('/api/mapas/rasters');
        const { data } = await r.json();
        _renderListaOrtofotos(data || []);
    } catch (e) {
        lista.innerHTML = '<div style="color:#ef4444;font-size:.82rem;">Error al cargar lista</div>';
    }
}

function _renderListaOrtofotos(data) {
    const lista = document.getElementById('ortofotos-lista');

    const uploadHtml = `
        <label id="ortofoto-upload-label" style="width:100%;cursor:pointer;display:block;">
            <input type="file" id="input-ortofoto" accept=".tif,.tiff" style="display:none;"
                   onchange="subirOrtofoto(this)">
            <div style="border:2px dashed #93c5fd;border-radius:8px;padding:14px;text-align:center;
                        background:#eff6ff;color:#1e5799;font-size:.82rem;margin-bottom:10px;">
                <i class="fas fa-cloud-upload-alt" style="font-size:1.4rem;margin-bottom:6px;display:block;"></i>
                <strong>Subir GeoTIFF (.tif)</strong><br>
                <span style="font-size:.72rem;color:#64748b;">Archivos grandes admitidos — COG recomendado</span>
            </div>
        </label>
        <div id="ortofoto-upload-progreso" style="display:none;margin-bottom:10px;">
            <div style="font-size:.78rem;color:#374151;margin-bottom:4px;">
                <i class="fas fa-cog fa-spin" style="color:#1e5799;"></i>
                <span id="ortofoto-up-label">Subiendo…</span>
            </div>
            <div style="background:#e2e8f0;border-radius:99px;height:8px;overflow:hidden;">
                <div id="ortofoto-up-bar" style="height:100%;width:0%;background:linear-gradient(90deg,#1e5799,#60a5fa);border-radius:99px;transition:width .2s;"></div>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:.72rem;color:#94a3b8;margin-top:3px;">
                <span id="ortofoto-up-mb">0 MB de ? MB</span>
                <span id="ortofoto-up-pct">0%</span>
            </div>
        </div>`;

    const archivosHtml = data.length ? data.map(f => `
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px 14px;
                    display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
            <div style="min-width:0;">
                <div style="font-weight:600;font-size:.83rem;color:#1e293b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${f.nombre}">${f.nombre}</div>
                <div style="font-size:.72rem;color:#94a3b8;">${f.tamano_mb} MB · GeoTIFF COG</div>
            </div>
            <div style="display:flex;gap:5px;flex-shrink:0;">
                <button onclick="cargarOrtofoto('${f.nombre}','${f.url}')"
                        style="font-size:.73rem;padding:4px 10px;border-radius:6px;border:1.5px solid #1e5799;background:#eff6ff;color:#1e5799;cursor:pointer;font-weight:600;">
                    <i class="fas fa-layer-group"></i> Ver
                </button>
                <button onclick="eliminarOrtofoto('${f.nombre}')"
                        style="font-size:.73rem;padding:4px 8px;border-radius:6px;border:1.5px solid #fca5a5;background:#fff;color:#ef4444;cursor:pointer;">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        </div>`).join('') : '<div style="color:#94a3b8;font-size:.78rem;">No hay ortofotos aún.</div>';

    lista.innerHTML = uploadHtml + archivosHtml;
}

function cerrarPanelOrtofotos() {
    document.getElementById('modal-ortofotos')?.classList.remove('show');
}

function subirOrtofoto(input) {
    const file = input.files[0];
    if (!file) return;
    input.value = '';

    const label   = document.getElementById('ortofoto-upload-label');
    const progDiv = document.getElementById('ortofoto-upload-progreso');
    const bar     = document.getElementById('ortofoto-up-bar');
    const pct     = document.getElementById('ortofoto-up-pct');
    const mb      = document.getElementById('ortofoto-up-mb');
    const lbl     = document.getElementById('ortofoto-up-label');

    label.style.display   = 'none';
    progDiv.style.display = 'block';
    lbl.textContent = 'Subiendo ' + file.name + '…';

    const fd = new FormData();
    fd.append('raster', file);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/mapas/rasters');

    xhr.upload.addEventListener('progress', e => {
        if (!e.lengthComputable) return;
        const p = Math.round(e.loaded / e.total * 100);
        bar.style.width = p + '%';
        pct.textContent = p + '%';
        mb.textContent = (e.loaded / 1048576).toFixed(1) + ' MB de ' + (e.total / 1048576).toFixed(1) + ' MB';
    });

    xhr.addEventListener('load', async () => {
        try {
            const resp = JSON.parse(xhr.responseText);
            if (!resp.success) throw new Error(resp.message);
            lbl.innerHTML = '<i class="fas fa-circle-check" style="color:#16a34a;"></i> ¡Subido correctamente!';
            bar.style.background = 'linear-gradient(90deg,#15803d,#22c55e)';
            bar.style.width = '100%';
            pct.textContent = '100%';
            await new Promise(r => setTimeout(r, 1000));
            await abrirPanelOrtofotos();
        } catch (e) {
            lbl.innerHTML = '<i class="fas fa-triangle-exclamation" style="color:#ef4444;"></i> Error: ' + e.message;
            label.style.display = 'block';
            progDiv.style.display = 'none';
        }
    });

    xhr.addEventListener('error', () => {
        lbl.innerHTML = '<i class="fas fa-triangle-exclamation" style="color:#ef4444;"></i> Error de red';
        label.style.display = 'block';
        progDiv.style.display = 'none';
    });

    xhr.send(fd);
}

async function cargarOrtofoto(nombre, url) {
    const mainMap = window.MapasModule?.getMap();
    if (!mainMap) { alert('El mapa no está listo.'); return; }

    if (_cogCapasActivas.has(nombre)) {
        mainMap.fitBounds(_cogCapasActivas.get(nombre).layer.getBounds());
        cerrarPanelOrtofotos();
        return;
    }

    try {
        await _cargarLibsCOG();
        _configurarProj4();

        const georaster = await window.parseGeoraster(url);
        const layer = new window.GeoRasterLayer({ georaster, resolution: 256, opacity: 0.85 });
        layer.addTo(mainMap);
        mainMap.fitBounds(layer.getBounds());
        _cogCapasActivas.set(nombre, { layer });
        _mostrarControlCOG(mainMap, nombre);
        cerrarPanelOrtofotos();
        if (window.showToast) window.showToast('Ortofoto "' + nombre + '" cargada', 'success');
    } catch (e) {
        console.error('[COG]', e);
        alert('Error al cargar la ortofoto: ' + e.message);
    }
}

async function eliminarOrtofoto(nombre) {
    if (!confirm('¿Eliminar "' + nombre + '" del servidor? Esta acción no se puede deshacer.')) return;
    quitarOrtofoto(nombre);
    try {
        await fetch('/api/mapas/rasters/' + encodeURIComponent(nombre), { method: 'DELETE' });
        await abrirPanelOrtofotos();
        if (window.showToast) window.showToast('Ortofoto eliminada', 'info');
    } catch (e) { alert('Error al eliminar: ' + e.message); }
}

function quitarOrtofoto(nombre) {
    const mainMap = window.MapasModule?.getMap();
    const capa = _cogCapasActivas.get(nombre);
    if (capa && mainMap) mainMap.removeLayer(capa.layer);
    _cogCapasActivas.delete(nombre);
    document.getElementById('cog-ctrl-' + nombre.replace(/[^a-z0-9]/gi, '_'))?.remove();
}

function _mostrarControlCOG(map, nombre) {
    const safeId = 'cog-ctrl-' + nombre.replace(/[^a-z0-9]/gi, '_');
    document.getElementById(safeId)?.remove();
    const bottom = 80 + (_cogCapasActivas.size - 1) * 90;
    const ctrl = document.createElement('div');
    ctrl.id = safeId;
    ctrl.style.cssText = [
        'position:absolute', 'bottom:' + bottom + 'px', 'right:14px', 'z-index:900',
        'background:rgba(255,255,255,.95)', 'border-radius:10px',
        'padding:10px 14px', 'box-shadow:0 2px 10px rgba(0,0,0,.18)',
        'font-family:Arial,sans-serif', 'font-size:12px', 'color:#1a3a5c',
        'display:flex', 'flex-direction:column', 'gap:6px', 'min-width:190px',
    ].join(';');
    ctrl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;">
            <span style="max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${nombre}">
                <i class="fas fa-satellite" style="margin-right:5px;color:#1e5799;"></i>${nombre}
            </span>
            <button onclick="quitarOrtofoto('${nombre}')"
                    style="border:none;background:none;cursor:pointer;color:#94a3b8;font-size:13px;padding:0 2px;">
                <i class="fas fa-times"></i>
            </button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
            <i class="fas fa-sun" style="font-size:10px;color:#94a3b8;"></i>
            <input type="range" min="0" max="100" value="85" style="flex:1;cursor:pointer;"
                   oninput="const c=_cogCapasActivas.get('${nombre}');if(c)c.layer.setOpacity(this.value/100);">
            <i class="fas fa-sun" style="font-size:13px;color:#374151;"></i>
        </div>`;
    map.getContainer().appendChild(ctrl);
}


// ════════════════════════════════════════════════════════════════
// MÓDULO PNG GEORREFERENCIADO (world file .pgw/.wld)
// Alternativa liviana a GeoTIFF: la georreferencia se calcula en el
// navegador a partir del world file y se dibuja con L.imageOverlay —
// no requiere georaster ni ninguna librería externa, mucho más rápido
// de cargar que un GeoTIFF grande.
// ════════════════════════════════════════════════════════════════

let _pngCapasActivas = new Map();
let _pngArchivoActual = null; // File del PNG ya seleccionado, esperando su world file

async function abrirPanelPngGeoref() {
    const modal = document.getElementById('modal-png-georef');
    modal.classList.add('show');
    _pngArchivoActual = null;
    document.getElementById('png-georef-estado').innerHTML = '';
    await _refrescarListaPngGeoref();
}

function cerrarPanelPngGeoref() {
    document.getElementById('modal-png-georef')?.classList.remove('show');
}

async function _refrescarListaPngGeoref() {
    const lista = document.getElementById('png-georef-lista');
    lista.innerHTML = '<div style="color:#94a3b8;font-size:.82rem;"><i class="fas fa-spinner fa-spin"></i> Cargando lista…</div>';
    try {
        const r = await fetch('/api/mapas/png-georef');
        const { data } = await r.json();
        lista.innerHTML = (data && data.length) ? data.map(f => `
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px 14px;
                        display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
                <div style="min-width:0;">
                    <div style="font-weight:600;font-size:.83rem;color:#1e293b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${f.nombre}">${f.nombre}</div>
                    <div style="font-size:.72rem;color:#94a3b8;">${f.tamano_mb} MB · PNG georreferenciado</div>
                </div>
                <div style="display:flex;gap:5px;flex-shrink:0;">
                    <button onclick='cargarPngGeoref(${JSON.stringify(f.nombre)}, ${JSON.stringify(f.url)}, ${JSON.stringify(f.bounds)})'
                            style="font-size:.73rem;padding:4px 10px;border-radius:6px;border:1.5px solid #1e5799;background:#eff6ff;color:#1e5799;cursor:pointer;font-weight:600;">
                        <i class="fas fa-layer-group"></i> Ver
                    </button>
                    <button onclick="eliminarPngGeoref('${f.nombre}')"
                            style="font-size:.73rem;padding:4px 8px;border-radius:6px;border:1.5px solid #fca5a5;background:#fff;color:#ef4444;cursor:pointer;">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>`).join('') : '<div style="color:#94a3b8;font-size:.78rem;">No hay PNG georreferenciados aún.</div>';
    } catch (e) {
        lista.innerHTML = '<div style="color:#ef4444;font-size:.82rem;">Error al cargar lista</div>';
    }
}

// Guarda el PNG elegido y espera a que se elija también el world file
function seleccionarPngGeoref(input) {
    _pngArchivoActual = input.files[0] || null;
    const estado = document.getElementById('png-georef-estado');
    if (_pngArchivoActual) {
        estado.innerHTML = `<i class="fas fa-check-circle" style="color:#16a34a;"></i> PNG listo: <strong>${_pngArchivoActual.name}</strong> — ahora selecciona su world file (.pgw/.wld)`;
    }
}

// Lee el world file, calcula los bounds geográficos y sube todo junto
async function seleccionarWorldFile(input) {
    const estado = document.getElementById('png-georef-estado');
    const worldFile = input.files[0];
    input.value = '';
    if (!worldFile) return;
    if (!_pngArchivoActual) {
        estado.innerHTML = '<i class="fas fa-triangle-exclamation" style="color:#f59e0b;"></i> Primero selecciona el archivo PNG.';
        return;
    }

    estado.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Leyendo world file…';

    let pgw;
    try {
        const texto = await worldFile.text();
        const nums = texto.trim().split(/\s+/).map(Number);
        if (nums.length < 6 || nums.some(Number.isNaN)) throw new Error('Formato inválido');
        pgw = { A: nums[0], D: nums[1], B: nums[2], E: nums[3], C: nums[4], F: nums[5] };
    } catch (e) {
        estado.innerHTML = '<i class="fas fa-triangle-exclamation" style="color:#ef4444;"></i> El world file no tiene el formato esperado (6 números, uno por línea).';
        return;
    }

    if (pgw.D !== 0 || pgw.B !== 0) {
        estado.innerHTML += '<br><i class="fas fa-triangle-exclamation" style="color:#f59e0b;"></i> El world file tiene rotación — se ignorará (solo se soportan imágenes north-up).';
    }

    // Dimensiones del PNG: se leen en el navegador, no hace falta parsear el binario
    const dims = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => reject(new Error('No se pudo leer el PNG'));
        img.src = URL.createObjectURL(_pngArchivoActual);
    }).catch(e => { estado.innerHTML = `<i class="fas fa-triangle-exclamation" style="color:#ef4444;"></i> ${e.message}`; return null; });
    if (!dims) return;

    // Esquinas en el sistema de coordenadas del world file (norte arriba)
    let west  = pgw.C;
    let north = pgw.F;
    let east  = pgw.C + pgw.A * dims.w;
    let south = pgw.F + pgw.E * dims.h; // E es negativo

    const esUtm = document.getElementById('png-georef-utm').checked;
    if (esUtm) {
        const [lngO, latS] = _utm32720ToWgs84(west, south);
        const [lngE, latN] = _utm32720ToWgs84(east, north);
        west = lngO; south = latS; east = lngE; north = latN;
    }

    const bounds = { south, west, north, east };
    await _subirPngGeoref(_pngArchivoActual, bounds);
}

function _subirPngGeoref(file, bounds) {
    return new Promise((resolve) => {
        const estado = document.getElementById('png-georef-estado');
        estado.innerHTML = `
            <div style="font-size:.78rem;color:#374151;margin-bottom:4px;">
                <i class="fas fa-cog fa-spin" style="color:#1e5799;"></i> Subiendo ${file.name}…
            </div>
            <div style="background:#e2e8f0;border-radius:99px;height:8px;overflow:hidden;">
                <div id="png-georef-bar" style="height:100%;width:0%;background:linear-gradient(90deg,#1e5799,#60a5fa);border-radius:99px;transition:width .2s;"></div>
            </div>`;

        const fd = new FormData();
        fd.append('png', file);
        fd.append('bounds', JSON.stringify(bounds));

        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/mapas/png-georef');
        xhr.upload.addEventListener('progress', e => {
            if (!e.lengthComputable) return;
            const bar = document.getElementById('png-georef-bar');
            if (bar) bar.style.width = Math.round(e.loaded / e.total * 100) + '%';
        });
        xhr.addEventListener('load', async () => {
            try {
                const resp = JSON.parse(xhr.responseText);
                if (!resp.success) throw new Error(resp.message);
                estado.innerHTML = '<i class="fas fa-circle-check" style="color:#16a34a;"></i> ¡Subido correctamente!';
                _pngArchivoActual = null;
                await _refrescarListaPngGeoref();
            } catch (e) {
                estado.innerHTML = `<i class="fas fa-triangle-exclamation" style="color:#ef4444;"></i> Error: ${e.message}`;
            }
            resolve();
        });
        xhr.addEventListener('error', () => {
            estado.innerHTML = '<i class="fas fa-triangle-exclamation" style="color:#ef4444;"></i> Error de red';
            resolve();
        });
        xhr.send(fd);
    });
}

function cargarPngGeoref(nombre, url, bounds) {
    const mainMap = window.MapasModule?.getMap();
    if (!mainMap) { alert('El mapa no está listo.'); return; }

    if (_pngCapasActivas.has(nombre)) {
        mainMap.fitBounds(_pngCapasActivas.get(nombre).layer.getBounds());
        cerrarPanelPngGeoref();
        return;
    }

    const leafletBounds = [[bounds.south, bounds.west], [bounds.north, bounds.east]];
    const layer = L.imageOverlay(url, leafletBounds, { opacity: 0.85 }).addTo(mainMap);
    mainMap.fitBounds(leafletBounds);
    _pngCapasActivas.set(nombre, { layer });
    _mostrarControlPng(mainMap, nombre);
    cerrarPanelPngGeoref();
    if (window.showToast) window.showToast('PNG "' + nombre + '" cargado', 'success');
}

async function eliminarPngGeoref(nombre) {
    if (!confirm('¿Eliminar "' + nombre + '" del servidor? Esta acción no se puede deshacer.')) return;
    quitarPngGeoref(nombre);
    try {
        await fetch('/api/mapas/png-georef/' + encodeURIComponent(nombre), { method: 'DELETE' });
        await _refrescarListaPngGeoref();
        if (window.showToast) window.showToast('PNG eliminado', 'info');
    } catch (e) { alert('Error al eliminar: ' + e.message); }
}

function quitarPngGeoref(nombre) {
    const mainMap = window.MapasModule?.getMap();
    const capa = _pngCapasActivas.get(nombre);
    if (capa && mainMap) mainMap.removeLayer(capa.layer);
    _pngCapasActivas.delete(nombre);
    document.getElementById('png-ctrl-' + nombre.replace(/[^a-z0-9]/gi, '_'))?.remove();
}

function _mostrarControlPng(map, nombre) {
    const safeId = 'png-ctrl-' + nombre.replace(/[^a-z0-9]/gi, '_');
    document.getElementById(safeId)?.remove();
    const bottom = 80 + (_pngCapasActivas.size - 1) * 90 + _cogCapasActivas.size * 90;
    const ctrl = document.createElement('div');
    ctrl.id = safeId;
    ctrl.style.cssText = [
        'position:absolute', 'bottom:' + bottom + 'px', 'right:14px', 'z-index:900',
        'background:rgba(255,255,255,.95)', 'border-radius:10px',
        'padding:10px 14px', 'box-shadow:0 2px 10px rgba(0,0,0,.18)',
        'font-family:Arial,sans-serif', 'font-size:12px', 'color:#1a3a5c',
        'display:flex', 'flex-direction:column', 'gap:6px', 'min-width:190px',
    ].join(';');
    ctrl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;">
            <span style="max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${nombre}">
                <i class="fas fa-image" style="margin-right:5px;color:#1e5799;"></i>${nombre}
            </span>
            <button onclick="quitarPngGeoref('${nombre}')"
                    style="border:none;background:none;cursor:pointer;color:#94a3b8;font-size:13px;padding:0 2px;">
                <i class="fas fa-times"></i>
            </button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
            <i class="fas fa-sun" style="font-size:10px;color:#94a3b8;"></i>
            <input type="range" min="0" max="100" value="85" style="flex:1;cursor:pointer;"
                   oninput="const c=_pngCapasActivas.get('${nombre}');if(c)c.layer.setOpacity(this.value/100);">
            <i class="fas fa-sun" style="font-size:13px;color:#374151;"></i>
        </div>`;
    map.getContainer().appendChild(ctrl);
}


// ════════════════════════════════════════════════════════════════
// MÓDULO IMPORTAR DXF + CARGAR GEOJSON
// EPSG:32720 — WGS84 / UTM zona 20S (Bolivia)
// ════════════════════════════════════════════════════════════════

let _dxfCapaActual = null;
let _dxfLayer = null;
let _dxfGruposCache = [];
let _geojsonCapas = new Map();

// Conversión UTM 32720 a WGS84 sin librería externa
function _utm32720ToWgs84(easting, northing) {
    const a = 6378137.0, f = 1 / 298.257223563;
    const e2 = 2 * f - f * f, k0 = 0.9996, zone = 20;
    const x = easting - 500000;
    const n = northing - 10000000;
    const M = n / k0;
    const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
    const mu = M / (a * (1 - e2/4 - 3*e2*e2/64 - 5*e2*e2*e2/256));
    const phi1 = mu
        + (3*e1/2 - 27*e1**3/32) * Math.sin(2*mu)
        + (21*e1**2/16 - 55*e1**4/32) * Math.sin(4*mu)
        + (151*e1**3/96) * Math.sin(6*mu)
        + (1097*e1**4/512) * Math.sin(8*mu);
    const sin1 = Math.sin(phi1), cos1 = Math.cos(phi1), tan1 = Math.tan(phi1);
    const N1 = a / Math.sqrt(1 - e2*sin1*sin1);
    const T1 = tan1*tan1, C1 = e2/(1-e2)*cos1*cos1;
    const R1 = a*(1-e2) / Math.pow(1 - e2*sin1*sin1, 1.5);
    const D = x / (N1*k0);
    const lat = phi1 - (N1*tan1/R1) * (
        D*D/2
        - (5 + 3*T1 + 10*C1 - 4*C1*C1 - 9*e2/(1-e2)) * D**4/24
        + (61 + 90*T1 + 298*C1 + 45*T1*T1 - 252*e2/(1-e2) - 3*C1*C1) * D**6/720
    );
    const lon = (D - (1+2*T1+C1)*D**3/6 + (5-2*C1+28*T1-3*C1*C1+8*e2/(1-e2)+24*T1*T1)*D**5/120) / cos1;
    return [
        parseFloat((lon * 180/Math.PI + (zone*6 - 183)).toFixed(8)),
        parseFloat((lat * 180/Math.PI).toFixed(8))
    ];
}

// Parser DXF: extrae LWPOLYLINE y TEXT agrupados por capa
function _parseDXF(text) {
    const lines = text.split(/\r?\n/).map(l => l.trim());
    const capas = {};   // { nombreCapa: { poligonos: [], textos: [{x,y,texto}] } }
    let i = 0;
    while (i < lines.length - 1) {
        const tipo = lines[i] === '0' ? lines[i+1] : null;

        if (tipo === 'LWPOLYLINE') {
            i += 2;
            let capa = '0', xBuf = null;
            const coords = [];
            while (i < lines.length - 1 && lines[i] !== '0') {
                const code = parseInt(lines[i]), val = lines[i+1];
                if (code === 8)  capa = val;
                if (code === 10) xBuf = parseFloat(val);
                if (code === 20 && xBuf !== null) { coords.push([xBuf, parseFloat(val)]); xBuf = null; }
                i += 2;
            }
            if (coords.length >= 3) {
                if (!capas[capa]) capas[capa] = { poligonos: [], textos: [] };
                const wgs = coords.map(([e, n]) => _utm32720ToWgs84(e, n));
                if (wgs[0][0] !== wgs[wgs.length-1][0]) wgs.push(wgs[0]);
                capas[capa].poligonos.push({ coords: wgs, nombre: null });
            }

        } else if (tipo === 'TEXT' || tipo === 'MTEXT') {
            i += 2;
            let capa = '0', tx = null, ty = null, contenido = '';
            while (i < lines.length - 1 && lines[i] !== '0') {
                const code = parseInt(lines[i]), val = lines[i+1];
                if (code === 8)  capa     = val;
                if (code === 10) tx       = parseFloat(val);
                if (code === 20) ty       = parseFloat(val);
                if (code === 1)  contenido = val.trim();
                i += 2;
            }
            if (tx !== null && ty !== null && contenido) {
                if (!capas[capa]) capas[capa] = { poligonos: [], textos: [] };
                capas[capa].textos.push({ x: tx, y: ty, texto: contenido });
            }
        } else { i += 2; }
    }

    // Point-in-polygon (ray casting) en coordenadas UTM originales
    // Asociar cada texto al polígono que lo contiene
    Object.values(capas).forEach(({ poligonos, textos }) => {
        textos.forEach(({ x, y, texto }) => {
            for (const pol of poligonos) {
                if (_puntoEnPoligono(x, y, pol._coordsUTM || [])) {
                    if (!pol.nombre) pol.nombre = texto;
                    break;
                }
            }
        });
    });

    return capas;
}

// Guardar coords UTM en el polígono para point-in-polygon
// (se llena en el parser antes de reproyectar)
function _parseDXFConUTM(text) {
    const lines = text.split(/\r?\n/).map(l => l.trim());
    const capas = {};
    let i = 0;
    while (i < lines.length - 1) {
        const tipo = lines[i] === '0' ? lines[i+1] : null;

        if (tipo === 'LWPOLYLINE') {
            i += 2;
            let capa = '0', xBuf = null;
            const utmCoords = [];
            while (i < lines.length - 1 && lines[i] !== '0') {
                const code = parseInt(lines[i]), val = lines[i+1];
                if (code === 8)  capa = val;
                if (code === 10) xBuf = parseFloat(val);
                if (code === 20 && xBuf !== null) { utmCoords.push([xBuf, parseFloat(val)]); xBuf = null; }
                i += 2;
            }
            // Ignorar capas auxiliares de PDF importado y capas de referencia
            const esCapaAux = /^(PDF_|Defpoints|CARIMBO|IMAGEN)/i.test(capa);
            if (utmCoords.length >= 3 && !esCapaAux) {
                if (!capas[capa]) capas[capa] = { poligonos: [], textos: [] };
                const wgs = utmCoords.map(([e, n]) => _utm32720ToWgs84(e, n));
                if (wgs[0][0] !== wgs[wgs.length-1][0]) wgs.push(wgs[0]);
                capas[capa].poligonos.push({ coords: wgs, utmCoords, nombre: null });
            }

        } else if (tipo === 'POLYLINE') {
            // POLYLINE clásica (3D): los vértices vienen como entidades VERTEX separadas
            i += 2;
            let capa = '0';
            while (i < lines.length - 1 && lines[i] !== '0') {
                const code = parseInt(lines[i]);
                if (code === 8) capa = lines[i+1];
                i += 2;
            }
            // Recoger VERTEX que siguen
            const utmCoords = [];
            while (i < lines.length - 1) {
                if (lines[i] === '0' && lines[i+1] === 'VERTEX') {
                    i += 2;
                    let vx = null, vy = null;
                    while (i < lines.length - 1 && lines[i] !== '0') {
                        const code = parseInt(lines[i]);
                        if (code === 10) vx = parseFloat(lines[i+1]);
                        if (code === 20) vy = parseFloat(lines[i+1]);
                        i += 2;
                    }
                    if (vx !== null && vy !== null) utmCoords.push([vx, vy]);
                } else if (lines[i] === '0' && lines[i+1] === 'SEQEND') {
                    i += 2; break;
                } else { i += 2; }
            }
            const esCapaAuxPol = /^(PDF_|Defpoints|CARIMBO|IMAGEN)/i.test(capa);
            if (utmCoords.length >= 3 && !esCapaAuxPol) {
                if (!capas[capa]) capas[capa] = { poligonos: [], textos: [] };
                const wgs = utmCoords.map(([e, n]) => _utm32720ToWgs84(e, n));
                if (wgs[0][0] !== wgs[wgs.length-1][0]) wgs.push(wgs[0]);
                capas[capa].poligonos.push({ coords: wgs, utmCoords, nombre: null });
            }

        } else if (tipo === 'TEXT' || tipo === 'MTEXT') {
            i += 2;
            let capa = '0', tx = null, ty = null, contenido = '';
            while (i < lines.length - 1 && lines[i] !== '0') {
                const code = parseInt(lines[i]), val = lines[i+1];
                if (code === 8)  capa     = val;
                if (code === 10) tx       = parseFloat(val);
                if (code === 20) ty       = parseFloat(val);
                if (code === 1)  contenido = val.replace(/\\P/g, ' ').trim();
                i += 2;
            }
            const esCapaAuxTxt = /^(PDF_|Defpoints|CARIMBO|IMAGEN)/i.test(capa);
            if (tx !== null && ty !== null && contenido && !esCapaAuxTxt) {
                if (!capas[capa]) capas[capa] = { poligonos: [], textos: [] };
                capas[capa].textos.push({ x: tx, y: ty, texto: contenido });
            }
        } else { i += 2; }
    }

    // Asociar textos a polígonos por point-in-polygon (en UTM)
    // Solo en capas que tienen tanto polígonos como textos
    Object.values(capas).forEach(({ poligonos, textos }) => {
        if (!textos.length || !poligonos.length) return;
        // Pre-calcular centroides para el fallback (una sola vez)
        const centroides = poligonos.map(pol => ({
            pol,
            cx: pol.utmCoords.reduce((s, c) => s + c[0], 0) / pol.utmCoords.length,
            cy: pol.utmCoords.reduce((s, c) => s + c[1], 0) / pol.utmCoords.length
        }));
        textos.forEach(({ x, y, texto }) => {
            // Fase 1: punto dentro del polígono (exacto)
            for (const pol of poligonos) {
                if (!pol.nombre && _puntoEnPoligono(x, y, pol.utmCoords)) {
                    pol.nombre = texto;
                    return;
                }
            }
            // Fase 2: fallback — polígono sin nombre más cercano dentro de 500m
            let minDist = 500, closest = null;
            for (const { pol, cx, cy } of centroides) {
                if (pol.nombre) continue;
                const d = Math.hypot(x - cx, y - cy);
                if (d < minDist) { minDist = d; closest = pol; }
            }
            if (closest) closest.nombre = texto;
        });
    });

    return capas;
}

// Ray casting point-in-polygon
function _puntoEnPoligono(px, py, coords) {
    let inside = false;
    for (let i = 0, j = coords.length - 1; i < coords.length; j = i++) {
        const xi = coords[i][0], yi = coords[i][1];
        const xj = coords[j][0], yj = coords[j][1];
        if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) {
            inside = !inside;
        }
    }
    return inside;
}

// ── Importar DXF desde archivo local ───────────────────────────
async function importarDxfLote(input) {
    const file = input.files[0];
    if (!file) return;
    input.value = '';
    // Reset mini-mapa para evitar estado roto entre cargas
    if (_dxfPreviewMap) { _dxfPreviewMap.remove(); _dxfPreviewMap = null; _dxfPreviewLayer = null; }
    document.getElementById('dxf-preview-nombre').textContent = file.name;
    document.getElementById('modal-dxf-preview').classList.add('show');
    const _infoTxt = document.getElementById('dxf-info-texto');
    const _infoSpin = document.getElementById('dxf-info-spinner');
    if (_infoTxt) _infoTxt.textContent = 'Procesando archivo…';
    if (_infoSpin) _infoSpin.style.display = '';
    document.getElementById('btn-dxf-cargar').disabled = true;

    try {
        const text = await file.text();

        // Parseo síncrono pesado: ceder el hilo al navegador antes para que
        // el modal y el spinner se rendericen, evitando freeze visible
        const capas = await new Promise((resolve, reject) => {
            setTimeout(() => {
                try { resolve(_parseDXFConUTM(text)); }
                catch (e) { reject(e); }
            }, 30);
        });

        const nombres = Object.keys(capas).filter(c => capas[c].poligonos.length > 0);

        console.log('[DXF] Capas encontradas:', Object.keys(capas));
        console.log('[DXF] Capas con polígonos:', nombres);

        if (!nombres.length) {
            const todasCapas = Object.keys(capas);
            const msg = todasCapas.length
                ? 'No se encontraron polilíneas. Capas detectadas (sin polígonos): ' + todasCapas.join(', ')
                : 'No se encontraron polilíneas ni capas en este DXF. Verifica que el archivo use LWPOLYLINE o POLYLINE.';
            const _t = document.getElementById('dxf-info-texto'); if (_t) _t.textContent = msg;
            console.warn('[DXF]', msg);
            return;
        }

        _dxfCapaActual = capas;

        // ── Poblar lista de checkboxes por capa
        const listaEl = document.getElementById('dxf-capa-lista');
        const sel     = document.getElementById('dxf-capa-select'); // oculto, compatibilidad
        sel.innerHTML = nombres.map(c => `<option value="${c}">${c}</option>`).join('');

        const pref = nombres.find(c => /LOT|BLQ|PROP/i.test(c)) || nombres[0];
        sel.value = pref;

        listaEl.innerHTML = nombres.map((c) => {
            const nPol = capas[c].poligonos.length;
            const activa = c === pref;
            return `<label class="dxf-capa-row" style="display:flex;align-items:center;gap:8px;padding:8px 12px;
                        border-bottom:1px solid #f0f0f0;cursor:pointer;font-size:.8rem;color:#374151;
                        transition:background .12s;${activa ? 'background:#f0fdf4;' : ''}"
                    onmouseenter="this.style.background='#f0fdf4'" onmouseleave="this.style.background='${activa ? '#f0fdf4' : ''}'">
                <input type="checkbox" class="dxf-chk-capa" data-capa="${c}" ${activa ? 'checked' : ''}
                    onchange="dxfCapaActualizarContador(); dxfCapaPreviewActivo()" style="width:14px;height:14px;accent-color:#15803d;">
                <span style="flex:1;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${c}">${c}</span>
                <span style="color:#fff;background:${nPol > 0 ? '#15803d' : '#94a3b8'};font-size:.68rem;border-radius:99px;padding:1px 7px;flex-shrink:0;font-weight:700;">${nPol}</span>
            </label>`;
        }).join('');

        dxfCapaActualizarContador();

        // Preview de la capa preferida
        _mostrarPreviewDxf(capas[pref].poligonos, pref);
        document.getElementById('btn-dxf-cargar').disabled = false;
    } catch (err) {
        console.error('[DXF] Error al procesar:', err);
        const _tErr = document.getElementById('dxf-info-texto');
        if (_tErr) _tErr.textContent = 'Error al procesar el archivo: ' + err.message;
        const _sErr = document.getElementById('dxf-info-spinner'); if (_sErr) _sErr.style.display = 'none';
    }
}

let _dxfPreviewMap = null, _dxfPreviewLayer = null;

function _mostrarPreviewDxf(poligonos, capa) {
    const total = poligonos.length;
    const muestra = total > 300 ? poligonos.slice(0, 300) : poligonos;
    const infoTexto = document.getElementById('dxf-info-texto');
    const infoSpinner = document.getElementById('dxf-info-spinner');
    if (infoTexto) infoTexto.textContent = total + ' polígono(s) en la capa "' + capa + '"' + (total > 300 ? ' (preview: primeros 300)' : '');
    if (infoSpinner) infoSpinner.style.display = 'none';
    const pieInfo = document.getElementById('dxf-poligonos-info');
    if (pieInfo) pieInfo.innerHTML = `<i class="fas fa-draw-polygon" style="color:#15803d;margin-right:4px;"></i><strong>${total}</strong> polígono(s) detectados en <strong>"${capa}"</strong>`;


    const features = muestra.map((pol, i) => ({
        type: 'Feature',
        properties: { id: i+1, nombre: pol.nombre || (capa + ' ' + (i+1)), capa },
        geometry: { type: 'Polygon', coordinates: [pol.coords] }
    }));
    if (!_dxfPreviewMap) {
        _dxfPreviewMap = L.map('dxf-preview-mapa', { attributionControl: false, preferCanvas: true });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(_dxfPreviewMap);
    }
    if (_dxfPreviewLayer) _dxfPreviewMap.removeLayer(_dxfPreviewLayer);
    _dxfPreviewLayer = L.geoJSON({ type: 'FeatureCollection', features }, {
        style: { color: '#fbbf24', weight: 2, fillOpacity: 0.05, fillColor: '#fbbf24' },
        renderer: L.canvas()
    }).addTo(_dxfPreviewMap);
    _dxfPreviewMap.fitBounds(_dxfPreviewLayer.getBounds(), { padding: [20, 20] });
}

function cargarCapaDxf() {
    const mainMap = window.MapasModule?.getMap();
    if (!mainMap || !_dxfCapaActual) return;

    // Obtener capas marcadas
    const capasSeleccionadas = [...document.querySelectorAll('.dxf-chk-capa:checked')]
        .map(c => c.dataset.capa);
    if (!capasSeleccionadas.length) return;

    // Cada polígono conserva su propia capa: en los DXF de la finca la capa ES el lote
    // ("A1N", "B17"). Si una capa tiene un solo polígono, el lote se llama como la capa;
    // si tiene varios, se numeran ("A1N 1", "A1N 2").
    const capa = capasSeleccionadas.length === 1 ? capasSeleccionadas[0] : 'DXF';
    const poligonos = capasSeleccionadas.flatMap(c => {
        const pols = _dxfCapaActual[c]?.poligonos || [];
        return pols.map((p, i) => ({
            ...p,
            capa: c,
            nombre: p.nombre || (pols.length === 1 ? c : `${c} ${i + 1}`)
        }));
    });
    if (!poligonos.length) return;

    if (_geojsonCapas.has(capa)) mainMap.removeLayer(_geojsonCapas.get(capa));

    const layer = L.geoJSON({
        type: 'FeatureCollection',
        features: poligonos.map((pol, i) => ({
            type: 'Feature',
            properties: { id: i+1, nombre: pol.nombre, capa: pol.capa },
            geometry: { type: 'Polygon', coordinates: [pol.coords] }
        }))
    }, {
        style: { color: '#fbbf24', weight: 2, fillOpacity: 0.05, fillColor: '#fbbf24' },
        onEachFeature: (f, l) => l.bindTooltip(f.properties.nombre, { sticky: true })
    }).addTo(mainMap);

    _geojsonCapas.set(capa, layer);
    mainMap.fitBounds(layer.getBounds(), { padding: [30, 30] });
    _actualizarBtnLimpiar();
    cerrarModalDxf();

    // Mostrar botón guardar en el panel
    _mostrarBtnGuardarLotes(capa, poligonos);
    if (window.showToast) window.showToast(poligonos.length + ' polígonos cargados desde DXF', 'success');
}

function _mostrarBtnGuardarLotes(capa, poligonos) {
    // Referencia oculta para que abrirGuardarLotesDxf acceda a los datos
    let ref = document.getElementById('btn-guardar-lotes-dxf');
    if (!ref) {
        ref = document.createElement('span');
        ref.id = 'btn-guardar-lotes-dxf';
        ref.style.display = 'none';
        document.body.appendChild(ref);
    }
    ref._capa = capa;
    ref._poligonos = poligonos;

    // Mostrar banner flotante sobre el mapa
    const banner = document.getElementById('dxf-guardar-banner');
    if (banner) {
        const titulo = document.getElementById('dxf-banner-titulo');
        const sub    = document.getElementById('dxf-banner-subtitulo');
        if (titulo) titulo.textContent = poligonos.length + ' polígono(s) cargados desde DXF';
        if (sub)    sub.textContent    = 'Capa: "' + capa + '" — listos para guardar como lotes permanentes';
        banner.style.display = 'block';
    }
}

function dxfDescartarCarga() {
    const banner = document.getElementById('dxf-guardar-banner');
    if (banner) banner.style.display = 'none';
    const ref = document.getElementById('btn-guardar-lotes-dxf');
    if (ref) { ref._capa = null; ref._poligonos = null; }
    window._dxfPoligonosPendientes = null;
    const mainMap = window.MapasModule?.getMap();
    if (mainMap && typeof _geojsonCapas !== 'undefined') {
        _geojsonCapas.forEach(layer => mainMap.removeLayer(layer));
        _geojsonCapas.clear();
    }
    if (typeof _actualizarBtnLimpiar === 'function') _actualizarBtnLimpiar();
}

function abrirGuardarLotesDxf() {
    const btn = document.getElementById('btn-guardar-lotes-dxf');
    const capa = btn?._capa || document.getElementById('dxf-capa-select')?.value || '';
    // Usar los polígonos ya combinados que guardó _mostrarBtnGuardarLotes
    const poligonos = btn?._poligonos
        || (_dxfCapaActual && capa ? _dxfCapaActual[capa]?.poligonos : null);
    if (!poligonos?.length) {
        console.warn('[DXF] abrirGuardarLotesDxf: sin polígonos. capa=', capa, 'btn._poligonos=', btn?._poligonos);
        return;
    }

    // Guardar referencia global para que el botón del modal pueda accederla
    window._dxfPoligonosPendientes = poligonos;

    // ── Modal de confirmación previo
    const existing = document.getElementById('modal-confirmar-guardar-lotes');
    if (existing) existing.remove();

    const conNombreConf = poligonos.filter(p => p.nombre).length;
    const sinNombreConf = poligonos.length - conNombreConf;

    const conf = document.createElement('div');
    conf.id = 'modal-confirmar-guardar-lotes';
    conf.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:10002;display:flex;align-items:center;justify-content:center;background:rgba(10,16,28,.72);opacity:1;visibility:visible;backdrop-filter:blur(6px);';
    conf.innerHTML = `
        <div style="background:#fff;border-radius:16px;width:100%;max-width:420px;box-shadow:0 24px 60px rgba(0,0,0,.35);font-family:Inter,Arial,sans-serif;overflow:hidden;">
            <div style="background:linear-gradient(135deg,#14532d,#15803d);padding:20px 22px 16px;position:relative;">
                <button onclick="document.getElementById('modal-confirmar-guardar-lotes').remove()"
                    style="position:absolute;top:12px;right:12px;background:rgba(255,255,255,.15);border:none;color:#fff;width:28px;height:28px;border-radius:50%;cursor:pointer;font-size:.85rem;display:flex;align-items:center;justify-content:center;">
                    <i class="fas fa-times"></i>
                </button>
                <div style="display:flex;align-items:center;gap:10px;">
                    <div style="width:40px;height:40px;background:rgba(255,255,255,.18);border-radius:10px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                        <i class="fas fa-map-marked-alt" style="color:#fff;font-size:1.1rem;"></i>
                    </div>
                    <div>
                        <div style="color:#fff;font-weight:700;font-size:.95rem;">Guardar lotes del DXF</div>
                        <div style="color:rgba(255,255,255,.65);font-size:.72rem;">Capa: <strong style="color:#bbf7d0;">${capa}</strong></div>
                    </div>
                </div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:1px;background:#e5e7eb;">
                <div style="background:#f0fdf4;padding:16px 10px;text-align:center;">
                    <div style="font-size:1.8rem;font-weight:800;color:#15803d;line-height:1;">${poligonos.length}</div>
                    <div style="font-size:.65rem;color:#64748b;text-transform:uppercase;letter-spacing:.7px;margin-top:4px;">Polígonos</div>
                </div>
                <div style="background:#fffbeb;padding:16px 10px;text-align:center;">
                    <div style="font-size:1.8rem;font-weight:800;color:#d97706;line-height:1;">${sinNombreConf}</div>
                    <div style="font-size:.65rem;color:#64748b;text-transform:uppercase;letter-spacing:.7px;margin-top:4px;">Sin nombre</div>
                </div>
                <div style="background:#eff6ff;padding:16px 10px;text-align:center;">
                    <div style="font-size:1.8rem;font-weight:800;color:#0369a1;line-height:1;">${conNombreConf}</div>
                    <div style="font-size:.65rem;color:#64748b;text-transform:uppercase;letter-spacing:.7px;margin-top:4px;">Con nombre</div>
                </div>
            </div>
            <div style="padding:18px 22px 8px;">
                <p style="font-size:.82rem;color:#374151;margin:0;line-height:1.55;">
                    Cada polígono se guardará como un <strong>lote independiente</strong>.
                    En el siguiente paso podrás revisar y editar los nombres antes de confirmar.
                </p>
            </div>
            <div style="padding:12px 22px 20px;display:flex;gap:10px;justify-content:flex-end;">
                <button onclick="document.getElementById('modal-confirmar-guardar-lotes').remove()"
                    style="padding:9px 18px;border-radius:8px;border:1.5px solid #e2e8f0;background:#fff;color:#374151;cursor:pointer;font-size:.82rem;font-weight:600;">
                    Cancelar
                </button>
                <button onclick="document.getElementById('modal-confirmar-guardar-lotes').remove(); _abrirModalGuardarLotes('${capa}', window._dxfPoligonosPendientes)"
                    style="padding:9px 20px;border-radius:8px;border:none;background:#15803d;color:#fff;cursor:pointer;font-size:.82rem;font-weight:700;display:flex;align-items:center;gap:7px;box-shadow:0 2px 8px rgba(21,128,61,.35);">
                    <i class="fas fa-arrow-right"></i> Revisar y guardar
                </button>
            </div>
        </div>`;
    document.body.appendChild(conf);
    return;
}

async function _abrirModalGuardarLotes(capa, poligonos) {
    if (!poligonos?.length) poligonos = _dxfCapaActual?.[capa]?.poligonos;
    if (!poligonos?.length) return;

    const existing2 = document.getElementById('modal-guardar-lotes');
    if (existing2) existing2.remove();

    try {
        const resGrupos = await fetch('/api/mapas/grupos');
        if (resGrupos.ok) _dxfGruposCache = await resGrupos.json();
    } catch (_) { _dxfGruposCache = []; }
    const opcionesBloque = _dxfGruposCache.map(g =>
        `<option value="${g.id}">${g.nombre}</option>`).join('');

    const conNombre = poligonos.filter(p => p.nombre).length;
    const sinNombre = poligonos.length - conNombre;

    const rows = poligonos.map((pol, i) => {
        const tieneNombre = !!pol.nombre;
        const nombreMostrar = (pol.nombre || (capa + ' ' + (i + 1))).replace(/'/g, '&#39;').replace(/"/g, '&quot;');
        const bgCard  = tieneNombre ? '#fff'    : '#fffbeb';
        const border  = tieneNombre ? '#e2e8f0' : '#fde68a';
        const bgInput = tieneNombre ? '#fff'    : '#fffef5';
        const bdInput = tieneNombre ? '#e2e8f0' : '#fcd34d';
        return `<div style="display:flex;align-items:center;gap:10px;background:${bgCard};border:1.5px solid ${border};border-radius:10px;padding:10px 12px;transition:box-shadow .15s;"
                     onmouseenter="this.style.boxShadow='0 2px 10px rgba(0,0,0,.08)'"
                     onmouseleave="this.style.boxShadow='none'">
            <div style="width:26px;height:26px;border-radius:7px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;font-size:.65rem;font-weight:800;color:#64748b;flex-shrink:0;">${i + 1}</div>
            <input type="checkbox" class="chk-lote" data-idx="${i}" checked
                   onchange="_dxfActualizarContador()"
                   style="width:16px;height:16px;accent-color:#15803d;cursor:pointer;flex-shrink:0;">
            <input type="text" value="${nombreMostrar}" data-nombre="${i}"
                   style="flex:1;border:1.5px solid ${bdInput};border-radius:7px;padding:6px 10px;font-size:.82rem;color:#111827;background:${bgInput};outline:none;font-family:inherit;min-width:0;"
                   onfocus="this.style.borderColor='#15803d';this.style.boxShadow='0 0 0 3px rgba(21,128,61,.12)'"
                   onblur="this.style.borderColor='${bdInput}';this.style.boxShadow='none'">
            <span style="font-size:.67rem;color:#94a3b8;background:#f1f5f9;border-radius:6px;padding:3px 8px;flex-shrink:0;white-space:nowrap;">${pol.coords.length} pts</span>
        </div>`;
    }).join('');

    const modal = document.createElement('div');
    modal.id = 'modal-guardar-lotes';
    modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:10001;display:flex;align-items:center;justify-content:center;background:rgba(10,16,28,.72);opacity:1;visibility:visible;backdrop-filter:blur(6px);';
    modal.innerHTML = `
        <div style="background:#fff;border-radius:16px;width:100%;max-width:600px;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(0,0,0,.35);font-family:Inter,Arial,sans-serif;overflow:hidden;">
            <div style="background:linear-gradient(135deg,#14532d,#15803d);padding:16px 20px;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
                <div style="display:flex;align-items:center;gap:10px;">
                    <div style="width:36px;height:36px;background:rgba(255,255,255,.18);border-radius:9px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                        <i class="fas fa-layer-group" style="color:#fff;"></i>
                    </div>
                    <div>
                        <div style="color:#fff;font-weight:700;font-size:.92rem;">Revisar lotes a guardar</div>
                        <div style="color:rgba(255,255,255,.6);font-size:.7rem;">Edita los nombres · desmarca los que no quieras guardar</div>
                    </div>
                </div>
                <button onclick="document.getElementById('modal-guardar-lotes').remove()"
                    style="background:rgba(255,255,255,.15);border:none;color:#fff;width:30px;height:30px;border-radius:50%;cursor:pointer;font-size:.85rem;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                    <i class="fas fa-times"></i>
                </button>
            </div>
            <div style="background:#f8fafc;border-bottom:1px solid #e2e8f0;padding:10px 20px;display:flex;align-items:center;gap:12px;flex-shrink:0;flex-wrap:wrap;">
                <label style="cursor:pointer;display:flex;align-items:center;gap:6px;font-size:.78rem;font-weight:600;color:#374151;">
                    <input type="checkbox" id="chk-todos-lotes" checked
                           onchange="document.querySelectorAll('.chk-lote').forEach(c=>c.checked=this.checked); _dxfActualizarContador()"
                           style="width:15px;height:15px;accent-color:#15803d;cursor:pointer;">
                    Todos
                </label>
                <div style="width:1px;height:18px;background:#e2e8f0;"></div>
                <span id="dxf-sel-contador" style="font-size:.75rem;font-weight:700;color:#15803d;background:#dcfce7;border-radius:99px;padding:2px 10px;"></span>
                <span style="margin-left:auto;font-size:.7rem;color:#94a3b8;display:flex;align-items:center;gap:10px;">
                    <span><i class="fas fa-square" style="color:#fde68a;margin-right:3px;"></i>${sinNombre} sin nombre</span>
                    <span><i class="fas fa-square" style="color:#bbf7d0;margin-right:3px;"></i>${conNombre} con nombre</span>
                </span>
            </div>
            <div style="background:#fff;border-bottom:1px solid #e2e8f0;padding:10px 20px;display:flex;align-items:center;gap:8px;flex-shrink:0;">
                <label style="font-size:.78rem;font-weight:600;color:#374151;white-space:nowrap;"><i class="fas fa-layer-group" style="color:#7c3aed;margin-right:3px;"></i> Bloque para todos:</label>
                <select id="dxf-select-bloque" style="flex:1;border:1.5px solid #e2e8f0;border-radius:7px;padding:6px 10px;font-size:.8rem;color:#111827;outline:none;">
                    <option value="">— Sin bloque —</option>
                    ${opcionesBloque}
                </select>
                <button type="button" onclick="_dxfCrearBloqueNuevo()" title="Nuevo bloque"
                    style="padding:6px 10px;border-radius:7px;border:1.5px dashed #cbd5e1;background:#f8fafc;color:#475569;cursor:pointer;font-size:.76rem;font-weight:600;white-space:nowrap;">
                    <i class="fas fa-plus"></i> Nuevo
                </button>
            </div>
            <div style="overflow-y:auto;flex:1;padding:12px 16px;display:flex;flex-direction:column;gap:7px;">
                ${rows}
            </div>
            <div style="padding:14px 20px;display:flex;align-items:center;justify-content:space-between;border-top:1px solid #e2e8f0;background:#f8fafc;flex-shrink:0;">
                <span style="font-size:.72rem;color:#94a3b8;">
                    <i class="fas fa-lightbulb" style="color:#f59e0b;margin-right:4px;"></i>
                    Fondo amarillo = nombre generado automáticamente
                </span>
                <div style="display:flex;gap:10px;">
                    <button onclick="document.getElementById('modal-guardar-lotes').remove()"
                        style="padding:9px 16px;border-radius:8px;border:1.5px solid #e2e8f0;background:#fff;color:#374151;cursor:pointer;font-size:.82rem;font-weight:600;">
                        Cancelar
                    </button>
                    <button id="btn-confirmar-guardar-lotes" onclick="confirmarGuardarLotesDxf('${capa}')"
                        style="padding:9px 20px;border-radius:8px;border:none;background:#15803d;color:#fff;cursor:pointer;font-size:.82rem;font-weight:700;display:flex;align-items:center;gap:7px;box-shadow:0 2px 8px rgba(21,128,61,.35);">
                        <i class="fas fa-cloud-upload-alt"></i> Guardar lotes
                    </button>
                </div>
            </div>
        </div>`;
    document.body.appendChild(modal);
    _dxfActualizarContador();
}

async function _dxfCrearBloqueNuevo() {
    const nombre = prompt('Nombre del nuevo bloque:');
    if (!nombre?.trim()) return;
    try {
        const res = await fetch('/api/mapas/grupos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nombre: nombre.trim() })
        });
        if (!res.ok) throw new Error('No se pudo crear el bloque');
        const nuevo = await res.json();
        _dxfGruposCache.push(nuevo);
        const sel = document.getElementById('dxf-select-bloque');
        if (sel) {
            const opt = document.createElement('option');
            opt.value = nuevo.id;
            opt.textContent = nuevo.nombre;
            sel.appendChild(opt);
            sel.value = nuevo.id;
        }
        if (window.showToast) window.showToast(`Bloque "${nuevo.nombre}" creado`, 'success');
    } catch (e) {
        if (window.showToast) window.showToast('Error al crear bloque: ' + e.message, 'error');
    }
}

// ── Helpers de selección de CAPAS en el modal preview
function dxfCapaSelTodos(checked) {
    document.querySelectorAll('.dxf-chk-capa').forEach(c => c.checked = checked);
    dxfCapaActualizarContador();
    dxfCapaPreviewActivo();
}

function dxfCapaActualizarContador() {
    const total = document.querySelectorAll('.dxf-chk-capa').length;
    const sel   = document.querySelectorAll('.dxf-chk-capa:checked').length;
    const el    = document.getElementById('dxf-capa-count');
    if (el) el.textContent = sel + ' / ' + total;
    const btn = document.getElementById('btn-dxf-cargar');
    if (btn) btn.disabled = sel === 0;
}

function dxfCapaPreviewActivo() {
    // Actualiza el preview con la primera capa seleccionada
    const primera = document.querySelector('.dxf-chk-capa:checked');
    if (primera && _dxfCapaActual) {
        const c = primera.dataset.capa;
        _mostrarPreviewDxf(_dxfCapaActual[c].poligonos, c);
    }
}

// ── Helpers de selección en el preview modal
function dxfSelTodos(checked) {
    document.querySelectorAll('.dxf-chk-pol').forEach(c => c.checked = checked);
    dxfActualizarContadorPrev();
}

function dxfActualizarContadorPrev() {
    const total = document.querySelectorAll('.dxf-chk-pol').length;
    const sel   = document.querySelectorAll('.dxf-chk-pol:checked').length;
    const el    = document.getElementById('dxf-sel-count');
    if (el) el.textContent = sel + ' / ' + total + ' seleccionados';
    const btn = document.getElementById('btn-dxf-cargar');
    if (btn) btn.disabled = sel === 0;
}

function _dxfActualizarContador() {
    const total = document.querySelectorAll('.chk-lote').length;
    const sel   = document.querySelectorAll('.chk-lote:checked').length;
    const el    = document.getElementById('dxf-sel-contador');
    if (el) el.textContent = sel + ' / ' + total + ' seleccionados';
    // Sincronizar checkbox maestro
    const master = document.getElementById('chk-todos-lotes');
    if (master) master.indeterminate = sel > 0 && sel < total;
}

async function confirmarGuardarLotesDxf(capa) {
    // Usar los polígonos combinados (pueden ser de múltiples capas)
    const poligonos = window._dxfPoligonosPendientes
        || _dxfCapaActual?.[capa]?.poligonos;
    if (!poligonos?.length) return;

    const proyectoId = window.MapasModule?.getProyectoId?.() || 1;
    const btn = document.getElementById('btn-confirmar-guardar-lotes');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando…'; }

    const grupoIdSel = document.getElementById('dxf-select-bloque')?.value || '';
    const grupoId = grupoIdSel ? parseInt(grupoIdSel) : null;
    const grupoElegido = grupoId ? _dxfGruposCache.find(g => g.id === grupoId) : null;
    // Si se eligió un bloque, cada bloque queda con su propio color — así los
    // lotes importados no se confunden entre sí al quedar todos del mismo amarillo.
    const colorLotes = grupoElegido?.color || '#fbbf24';

    const checks = document.querySelectorAll('.chk-lote');
    let ok = 0, err = 0, errMsg = '';

    for (const chk of checks) {
        if (!chk.checked) continue;
        const idx  = parseInt(chk.dataset.idx);
        const pol  = poligonos[idx];
        if (!pol?.coords?.length) continue;

        const inputNombre = document.querySelector(`input[data-nombre="${idx}"]`);
        const capaPol = pol.capa || capa;
        const nombre = inputNombre?.value.trim() || pol.nombre || (capaPol + ' ' + (idx + 1));

        // Cerrar el anillo si no está cerrado (igual que el editor manual)
        let fc = [...pol.coords];
        if (fc.length > 0) {
            const first = fc[0], last = fc[fc.length - 1];
            if (first[0] !== last[0] || first[1] !== last[1]) fc.push(fc[0]);
        }

        // Calcular área aproximada (fórmula de Shoelace en grados → hectáreas)
        let areaHa = 0;
        try {
            let sum = 0;
            for (let i = 0; i < fc.length - 1; i++) {
                sum += fc[i][0] * fc[i+1][1] - fc[i+1][0] * fc[i][1];
            }
            const areaDeg2 = Math.abs(sum) / 2;
            // ~111320 m/grado latitud, usar latitud media
            const latMedia = fc.reduce((a, c) => a + c[1], 0) / fc.length;
            const cosLat = Math.cos(latMedia * Math.PI / 180);
            const areaM2 = areaDeg2 * 111320 * 111320 * cosLat;
            areaHa = parseFloat((areaM2 / 10000).toFixed(4));
        } catch (_) {}

        const payload = {
            nombre,
            coordenadas: pol.coords,
            geometria: { type: 'Polygon', coordinates: [fc] },
            grupo_id:      grupoId,
            // Solo borde: el relleno tapaba la imagen satelital del lote.
            // El color varía por bloque para poder distinguir lotes adyacentes.
            color:         colorLotes,
            color_relleno: colorLotes,
            opacidad:      0,
            grosor:        2,
            metadatos: {
                origen:    'DXF',
                capa:      capaPol,
                area_ha:   areaHa
            }
        };

        try {
            const res  = await fetch(`/api/mapas/proyectos/${proyectoId}/lotes`, {
                method:  'POST',
                headers: { 'Content-Type': 'application/json' },
                body:    JSON.stringify(payload)
            });
            const data = await res.json();
            if (res.ok && (data.success || data.id)) ok++;
            else { err++; errMsg = data.error || JSON.stringify(data); }
        } catch (e) { err++; errMsg = e.message; }
    }

    document.getElementById('modal-guardar-lotes')?.remove();
    // Ocultar banner DXF
    const bannerDxf = document.getElementById('dxf-guardar-banner');
    if (bannerDxf) bannerDxf.style.display = 'none';
    const refDxf = document.getElementById('btn-guardar-lotes-dxf');
    if (refDxf) { refDxf._capa = null; refDxf._poligonos = null; }
    window._dxfPoligonosPendientes = null;

    const msg = ok + ' lote(s) guardados como objetos independientes' + (err ? ` — ${err} error(s): ${errMsg}` : '');
    if (window.showToast) window.showToast(msg, ok > 0 ? 'success' : 'error');
    console.log('[DXF] Guardado:', { ok, err, errMsg });

    if (ok > 0 && window.MapasModule?.descargarYRenderizarLotes) {
        await window.MapasModule.descargarYRenderizarLotes(proyectoId);
    }
}

function cerrarModalDxf() {
    document.getElementById('modal-dxf-preview')?.classList.remove('show');
}

// ── Panel GeoJSON (archivos del servidor + subida custom) ───────
const _GEOJSON_SERVIDOR = [
    { nombre: 'Bloque A — Lotes', archivo: '/static/geojson/bloque_a_lotes.geojson', color: '#15803d' },
];

function abrirPanelGeoJSON() {
    document.getElementById('modal-geojson').classList.add('show');
    _renderListaGeoJSON();
}

function cerrarPanelGeoJSON() {
    document.getElementById('modal-geojson')?.classList.remove('show');
}

function _renderListaGeoJSON() {
    const lista = document.getElementById('geojson-lista-servidor');
    if (!_GEOJSON_SERVIDOR.length) {
        lista.innerHTML = '<div style="color:#94a3b8;font-size:.8rem;">No hay archivos disponibles.</div>';
        return;
    }
    lista.innerHTML = _GEOJSON_SERVIDOR.map(item => {
        const activo = _geojsonCapas.has(item.nombre);
        const btnHtml = activo
            ? '<button onclick="quitarGeoJSON(\''+item.nombre+'\')" style="font-size:.73rem;padding:4px 10px;border-radius:6px;border:1.5px solid #fca5a5;background:#fff;color:#ef4444;cursor:pointer;"><i class="fas fa-eye-slash"></i> Quitar</button>'
            : '<button onclick="cargarGeoJSONServidor(\''+item.nombre+'\',\''+item.archivo+'\',\''+item.color+'\')" style="font-size:.73rem;padding:4px 10px;border-radius:6px;border:1.5px solid #15803d;background:#f0fdf4;color:#15803d;cursor:pointer;font-weight:600;"><i class="fas fa-layer-group"></i> Cargar</button>';
        return '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px 14px;display:flex;align-items:center;justify-content:space-between;gap:8px;">'
            + '<div><div style="font-weight:600;font-size:.83rem;color:#1e293b;">'+item.nombre+'</div>'
            + '<div style="font-size:.72rem;color:#94a3b8;">GeoJSON &middot; '+item.archivo.split('/').pop()+'</div></div>'
            + '<div style="display:flex;gap:5px;flex-shrink:0;">'+btnHtml+'</div></div>';
    }).join('');
}

async function cargarGeoJSONServidor(nombre, url, color) {
    const mainMap = window.MapasModule?.getMap();
    if (!mainMap) return;
    try {
        const r = await fetch(url);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        _agregarGeoJSONAlMapa(mainMap, nombre, await r.json(), color || '#15803d');
        cerrarPanelGeoJSON();
    } catch (e) { alert('Error al cargar: ' + e.message); }
}

async function cargarGeoJSONPersonalizado(input) {
    const file = input.files[0];
    if (!file) return;
    input.value = '';
    const mainMap = window.MapasModule?.getMap();
    if (!mainMap) return;
    try {
        const nombre = file.name.replace(/\.geojson?$/i, '');
        _agregarGeoJSONAlMapa(mainMap, nombre, JSON.parse(await file.text()), '#1e5799');
        cerrarPanelGeoJSON();
    } catch (e) { alert('GeoJSON inválido: ' + e.message); }
}

function _agregarGeoJSONAlMapa(map, nombre, geojson, color) {
    if (_geojsonCapas.has(nombre)) map.removeLayer(_geojsonCapas.get(nombre));
    const layer = L.geoJSON(geojson, {
        style: { color, weight: 2, fillOpacity: 0.12, fillColor: color },
        onEachFeature: (f, l) => l.bindPopup('<b>' + (f.properties?.nombre || f.properties?.name || nombre) + '</b>')
    }).addTo(map);
    _geojsonCapas.set(nombre, layer);
    map.fitBounds(layer.getBounds(), { padding: [30, 30] });
    _actualizarBtnLimpiar();
    if (window.showToast) window.showToast('Polígonos "' + nombre + '" cargados', 'success');
}

function quitarGeoJSON(nombre) {
    const mainMap = window.MapasModule?.getMap();
    if (mainMap && _geojsonCapas.has(nombre)) {
        mainMap.removeLayer(_geojsonCapas.get(nombre));
        _geojsonCapas.delete(nombre);
    }
    _actualizarBtnLimpiar();
    _renderListaGeoJSON();
}

function limpiarCapasImportadas() {
    const mainMap = window.MapasModule?.getMap();
    _geojsonCapas.forEach(layer => { if (mainMap) mainMap.removeLayer(layer); });
    _geojsonCapas.clear();
    _dxfCapaActual = null;
    _actualizarBtnLimpiar();
    if (window.showToast) window.showToast('Capas importadas eliminadas', 'info');
}

// ── Secciones plegables del panel del editor (estado recordado por navegador) ──
const _SECCIONES_KEY = 'mapas.editor.secciones';
function _leerSecciones() {
    try { return JSON.parse(localStorage.getItem(_SECCIONES_KEY) || '{}'); } catch (_) { return {}; }
}
function toggleSeccionPanel(header) {
    const sec = header.closest('.panel-section');
    if (!sec) return;
    sec.classList.toggle('colapsada');
    const estado = _leerSecciones();
    estado[sec.dataset.seccion] = sec.classList.contains('colapsada');
    try { localStorage.setItem(_SECCIONES_KEY, JSON.stringify(estado)); } catch (_) {}
}
function restaurarSeccionesPanel() {
    const estado = _leerSecciones();
    document.querySelectorAll('.panel-section[data-seccion]').forEach(sec => {
        sec.classList.toggle('colapsada', !!estado[sec.dataset.seccion]);
    });
}

function _actualizarBtnLimpiar() {
    let btn = document.getElementById('btn-limpiar-capas');
    const hayCapas = _geojsonCapas.size > 0;
    if (!btn && hayCapas) {
        btn = document.createElement('button');
        btn.id = 'btn-limpiar-capas';
        btn.className = 'panel-btn-secondary';
        btn.style.cssText = 'width:100%;color:#ef4444;border-color:#fca5a5;';
        btn.innerHTML = '<i class="fas fa-trash-alt"></i> Quitar capas importadas';
        btn.onclick = limpiarCapasImportadas;
        const footer = document.querySelector('.panel-footer');
        if (footer) footer.appendChild(btn);
    } else if (btn && !hayCapas) {
        btn.remove();
    }
}

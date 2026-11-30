/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CALENDARIO AGRÍCOLA — LaSierra360 ERP
 * FullCalendar v6 + Open-Meteo (pronóstico gratuito)
 * ═══════════════════════════════════════════════════════════════════════════════
 */

window.CalendarioModule = (function () {

    let _calendar = null;

    // Coordenadas del campo principal (Santa Cruz, Bolivia)
    // Se actualizan al primer lote que tenga centroide
    const COORDS = { lat: -17.7833, lon: -63.1821 };

    const TIPOS_LABEL = {
        siembra:     { label: 'Siembra',          color: '#2e7d32' },
        vegetativo:  { label: 'Fase Vegetativa',   color: '#22c55e' },
        floracion:   { label: 'Floración',         color: '#f59e0b' },
        maduracion:  { label: 'Maduración',        color: '#f97316' },
        cosecha:     { label: 'Cosecha Estimada',  color: '#dc2626' },
    };

    const WMO_ICONOS = {
        0: { label: 'Despejado',        icon: '☀️' },
        1: { label: 'Mayormente despejado', icon: '🌤️' },
        2: { label: 'Parcialmente nublado', icon: '⛅' },
        3: { label: 'Nublado',          icon: '☁️' },
        45: { label: 'Neblina',         icon: '🌫️' },
        51: { label: 'Llovizna',        icon: '🌦️' },
        61: { label: 'Lluvia leve',     icon: '🌧️' },
        63: { label: 'Lluvia moderada', icon: '🌧️' },
        65: { label: 'Lluvia intensa',  icon: '⛈️' },
        80: { label: 'Aguacero',        icon: '🌩️' },
        95: { label: 'Tormenta',        icon: '⛈️' },
    };

    // ════════════════════════════════════════════════════════════
    // INICIALIZACIÓN
    // ════════════════════════════════════════════════════════════
    async function inicializar() {
        if (!window.FullCalendar) {
            console.error('[Calendario] FullCalendar no cargado.');
            return;
        }

        // Cargar eventos desde la API
        const [eventosData, resumenData] = await Promise.all([
            _fetchEventos(),
            _fetchResumen(),
        ]);

        // Actualizar coordenadas si hay lotes con centroide
        const primerConCoords = (eventosData?.eventos || []).find(e => e.extendedProps?.coords);
        if (primerConCoords) {
            COORDS.lat = primerConCoords.extendedProps.coords[1];
            COORDS.lon = primerConCoords.extendedProps.coords[0];
        }

        // Montar FullCalendar
        const elCalendar = document.getElementById('calendario-fc');
        if (!elCalendar) return;

        _calendar = new FullCalendar.Calendar(elCalendar, {
            locale:           'es',
            initialView:      'dayGridMonth',
            headerToolbar:    {
                left:   'prev,next',
                center: 'title',
                right:  ''
            },
            buttonText: { today: 'Hoy' },
            height:      'auto',
            events:      eventosData?.eventos || [],
            eventClick:  (info) => _mostrarDetalleEvento(info.event),
            eventDidMount: (info) => {
                // Tooltip nativo al hover
                info.el.title = info.event.title;
            },
            dayCellDidMount: (info) => {
                // Marcar hoy visualmente
                if (_esHoy(info.date)) {
                    info.el.style.backgroundColor = '#f0fdf4';
                }
            }
        });

        _calendar.render();

        // Sidebar: próximas cosechas
        _renderProximas(resumenData?.proximas || []);

        // Sidebar: clima
        _cargarClima();
    }

    // ════════════════════════════════════════════════════════════
    // CONTROLES DEL CALENDARIO
    // ════════════════════════════════════════════════════════════
    function irHoy() {
        _calendar?.today();
    }

    function cambiarVista(vista, btnEl) {
        _calendar?.changeView(vista);
        document.querySelectorAll('.cal-btn-toggle').forEach(b => b.classList.remove('active'));
        if (btnEl) btnEl.classList.add('active');
    }

    // ════════════════════════════════════════════════════════════
    // DETALLE DEL EVENTO (modal)
    // ════════════════════════════════════════════════════════════
    function _mostrarDetalleEvento(event) {
        const p     = event.extendedProps || {};
        const tipo  = TIPOS_LABEL[p.tipo] || { label: p.tipo, color: '#475569' };
        const fecha = _formatFecha(event.startStr);

        document.getElementById('cal-modal-tipo').textContent = tipo.label;
        document.getElementById('cal-modal-titulo').textContent = p.loteNombre || event.title;
        document.getElementById('cal-modal-header').style.borderLeftColor = tipo.color;

        const body = document.getElementById('cal-modal-body');
        body.innerHTML = `
            <div class="cal-modal-grid">
                <div class="cal-modal-field">
                    <div class="cal-modal-field-label">Fecha</div>
                    <div class="cal-modal-field-value">${fecha}</div>
                </div>
                <div class="cal-modal-field">
                    <div class="cal-modal-field-label">Cultivo</div>
                    <div class="cal-modal-field-value">${_cap(p.cultivo) || '—'}</div>
                </div>
                ${p.variedad ? `
                <div class="cal-modal-field">
                    <div class="cal-modal-field-label">Variedad</div>
                    <div class="cal-modal-field-value">${p.variedad}</div>
                </div>` : ''}
                ${p.responsable ? `
                <div class="cal-modal-field">
                    <div class="cal-modal-field-label">Técnico</div>
                    <div class="cal-modal-field-value"><i class="fas fa-user" style="color:#2e7d32;margin-right:5px;"></i>${p.responsable}</div>
                </div>` : ''}
                ${p.area_ha ? `
                <div class="cal-modal-field">
                    <div class="cal-modal-field-label">Área</div>
                    <div class="cal-modal-field-value" style="color:#15803d;font-weight:800;">${p.area_ha} ha</div>
                </div>` : ''}
                ${p.diasDesiembra ? `
                <div class="cal-modal-field">
                    <div class="cal-modal-field-label">Días desde siembra</div>
                    <div class="cal-modal-field-value">${p.diasDesiembra} días</div>
                </div>` : ''}
            </div>
            ${p.tipo === 'cosecha' ? `
            <div class="cal-modal-alerta">
                <i class="fas fa-bell"></i>
                Recibirás una notificación push el día anterior a esta cosecha.
            </div>` : ''}
            ${p.tipo === 'floracion' ? `
            <div class="cal-modal-info">
                <i class="fas fa-info-circle"></i>
                Período crítico de polinización. Evitar aplicación de agroquímicos.
            </div>` : ''}
        `;

        document.getElementById('cal-modal-overlay').classList.add('visible');
    }

    function cerrarModal() {
        document.getElementById('cal-modal-overlay')?.classList.remove('visible');
    }

    // ════════════════════════════════════════════════════════════
    // SIDEBAR: PRÓXIMAS COSECHAS
    // ════════════════════════════════════════════════════════════
    function _renderProximas(proximas) {
        const el = document.getElementById('cal-proximas-lista');
        if (!el) return;

        if (!proximas.length) {
            el.innerHTML = '<div class="cal-empty">Sin cosechas en los próximos 30 días</div>';
            return;
        }

        el.innerHTML = proximas.map(c => `
            <div class="cal-proxima-item ${c.urgente ? 'urgente' : ''}">
                <div class="cal-proxima-nombre">${c.nombre}</div>
                <div class="cal-proxima-meta">
                    <span>${_cap(c.cultivo)}</span>
                    ${c.area_ha ? `<span>${c.area_ha} ha</span>` : ''}
                </div>
                <div class="cal-proxima-fecha">
                    <i class="fas fa-calendar-day"></i>
                    ${_formatFecha(c.fechaCosecha)}
                    <span class="cal-dias-badge ${c.urgente ? 'urgente' : ''}">
                        ${c.diasRestantes === 0 ? '¡Hoy!' : c.diasRestantes === 1 ? '¡Mañana!' : `en ${c.diasRestantes} días`}
                    </span>
                </div>
            </div>
        `).join('');
    }

    // ════════════════════════════════════════════════════════════
    // SIDEBAR: CLIMA (Open-Meteo — gratuito, sin API key)
    // ════════════════════════════════════════════════════════════
    async function _cargarClima() {
        const el = document.getElementById('cal-clima-lista');
        if (!el) return;

        try {
            const url = `https://api.open-meteo.com/v1/forecast?` +
                `latitude=${COORDS.lat}&longitude=${COORDS.lon}` +
                `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode` +
                `&forecast_days=7&timezone=America%2FLa_Paz`;

            const res  = await fetch(url);
            const data = await res.json();
            const { time, temperature_2m_max, temperature_2m_min, precipitation_sum, weathercode } = data.daily;

            el.innerHTML = time.map((fecha, i) => {
                const wmo   = WMO_ICONOS[weathercode[i]] || { icon: '🌡️', label: 'Variable' };
                const lluviaStr = precipitation_sum[i] > 0
                    ? `<span class="cal-lluvia"><i class="fas fa-tint"></i> ${precipitation_sum[i].toFixed(1)} mm</span>`
                    : '';
                return `
                    <div class="cal-clima-dia">
                        <div class="cal-clima-fecha">${_formatFechaCorta(fecha)}</div>
                        <div class="cal-clima-icono">${wmo.icon}</div>
                        <div class="cal-clima-temp">
                            <span class="max">${Math.round(temperature_2m_max[i])}°</span>
                            <span class="min">${Math.round(temperature_2m_min[i])}°</span>
                        </div>
                        ${lluviaStr}
                    </div>`;
            }).join('');

        } catch (e) {
            el.innerHTML = '<div class="cal-empty">No se pudo cargar el pronóstico</div>';
            console.warn('[Calendario] Error clima:', e.message);
        }
    }

    // ════════════════════════════════════════════════════════════
    // HELPERS
    // ════════════════════════════════════════════════════════════
    async function _fetchEventos() {
        try {
            const res = await fetch('/api/calendario/eventos');
            return res.ok ? res.json() : null;
        } catch { return null; }
    }

    async function _fetchResumen() {
        try {
            const res = await fetch('/api/calendario/resumen');
            return res.ok ? res.json() : null;
        } catch { return null; }
    }

    function _esHoy(date) {
        const hoy = new Date();
        return date.getFullYear() === hoy.getFullYear()
            && date.getMonth()    === hoy.getMonth()
            && date.getDate()     === hoy.getDate();
    }

    function _formatFecha(isoStr) {
        if (!isoStr) return '—';
        const [y, m, d] = isoStr.split('-');
        const meses = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
        return `${parseInt(d)} ${meses[parseInt(m)-1]} ${y}`;
    }

    function _formatFechaCorta(isoStr) {
        const [, m, d] = isoStr.split('-');
        const dias = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
        const fecha = new Date(isoStr + 'T12:00:00');
        return `<b>${dias[fecha.getDay()]}</b> ${parseInt(d)}/${parseInt(m)}`;
    }

    function _cap(str) {
        if (!str) return '';
        return str.charAt(0).toUpperCase() + str.slice(1);
    }

    return { inicializar, irHoy, cambiarVista, cerrarModal };

})();

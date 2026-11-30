/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * PRODUCCIÓN — ERP LaSierra360 (comunes + Avance de Siembra y DDS)
 * ═══════════════════════════════════════════════════════════════════════════════
 * Comunes a Planificación, Preparación del Área y Siembra: campaña elegida,
 * llamadas a /api/produccion, ventanas, firma y estilos.
 *
 * Avance de Siembra y DDS (RV.FPRO.03.1 · RV.PPRO.04)
 *   · resumen por variedad contra lo planificado, avisos del día
 *   · una fila por lote y variedad: DDS, fecha estimada de cosecha, estado del cultivo
 *   · registrar siembra, cargar el avance del día, imprimir la Orden de Trabajo
 * Las otras pantallas: produccion-preparacion.js y produccion-plan.js
 */

const _pdEsc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _pdHoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
const _pdF = (f) => (f ? String(f).slice(0, 10).split('-').reverse().join('/') : '—');
const _pdN = (v, d = 2) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? '—' : Number(v).toLocaleString('es-BO', { maximumFractionDigits: d }));
const _pdBs = (v) => (v === null || v === undefined ? '—' : 'Bs ' + Number(v).toLocaleString('es-BO', { maximumFractionDigits: 0 }));
const _pdSumarDias = (f, n) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const _pdDias = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);
const PD_CICLO = { soya: 120, maiz: 105, 'maíz': 105, girasol: 115, sorgo: 100, trigo: 140, arroz: 150, chia: 110, 'chía': 110, frejol: 90 };

const _pd = { ctx: null, campania: null, productos: null };

/** Llamada a la API: devuelve data o lanza Error con el mensaje del servidor */
async function _pdApi(metodo, url, cuerpo) {
    const op = { method: metodo, headers: {}, credentials: 'include' };
    if (cuerpo !== undefined) { op.headers['Content-Type'] = 'application/json'; op.body = JSON.stringify(cuerpo); }
    const r = await fetch('/api/produccion' + url, op);
    let j = null;
    try { j = await r.json(); } catch (_) { /* sin cuerpo */ }
    if (!r.ok || !j || j.success === false) throw new Error((j && (j.error || j.message)) || 'No se pudo completar la operación');
    return j.data;
}
function _pdAviso(msg, tipo) { if (window.showToast) window.showToast(msg, tipo || 'info'); else alert(msg); }

async function _pdContexto(forzar) {
    if (!_pd.ctx || forzar) _pd.ctx = await _pdApi('GET', '/contexto');
    if (!_pd.campania || !_pd.ctx.campanias.some(c => c.id === _pd.campania)) {
        const hoy = _pdHoy();
        const vigente = _pd.ctx.campanias.find(c => c.activa && c.fecha_inicio && c.fecha_fin && c.fecha_inicio <= hoy && hoy <= c.fecha_fin)
            || _pd.ctx.campanias.find(c => c.activa) || _pd.ctx.campanias[0];
        _pd.campania = vigente ? vigente.id : null;
    }
    return _pd.ctx;
}
async function _pdProductos() {
    if (!_pd.productos) _pd.productos = await _pdApi('GET', '/productos').catch(() => []);
    return _pd.productos;
}
const _pdCampania = () => (_pd.ctx && _pd.ctx.campanias.find(c => c.id === _pd.campania)) || null;
const _pdPuede = (k) => !!(_pd.ctx && _pd.ctx.puede && _pd.ctx.puede[k]);

function _pdSelectorCampania(alCambiar) {
    return `<label class="pd-campania"><span>Campaña</span>
        <select onchange="_pd.campania = parseInt(this.value, 10); ${alCambiar}()">
            ${_pd.ctx.campanias.map(c => `<option value="${c.id}" ${c.id === _pd.campania ? 'selected' : ''}>${_pdEsc(c.codigo)} · ${_pdEsc(c.nombre)}${c.activa ? '' : ' (inactiva)'}</option>`).join('')}
        </select></label>`;
}

function _pdCabecera(icono, titulo, sub, acciones) {
    return `<div class="app-header">
        <div class="header-title">
            <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
            <div><h2 style="margin:0"><i class="fas ${icono}"></i> ${titulo}</h2><small style="color:#64748b">${sub}</small></div>
        </div>
        <div class="header-actions pd-acciones">${acciones || ''}</div>
    </div>`;
}

/** Ventana propia. Devuelve { el, cerrar }. botones: [{ texto, clase, accion(el) → false para no cerrar }] */
function _pdVentana(titulo, html, botones = [], ancho = 760) {
    const fondo = document.createElement('div');
    fondo.className = 'pd-fondo';
    fondo.innerHTML = `<div class="pd-ventana" role="dialog" aria-modal="true" style="width:min(${ancho}px,100%)">
        <div class="pd-v-cab"><h3>${titulo}</h3><button type="button" class="pd-x" aria-label="Cerrar">&times;</button></div>
        <div class="pd-v-cuerpo">${html}</div>
        ${botones.length ? `<div class="pd-v-pie">${botones.map((b, i) => `<button type="button" class="pd-btn ${b.clase || ''}" data-i="${i}">${b.texto}</button>`).join('')}</div>` : ''}
    </div>`;
    const anterior = document.activeElement;
    const cerrar = () => { fondo.remove(); document.removeEventListener('keydown', tecla); if (anterior && anterior.focus) anterior.focus(); };
    const tecla = (e) => { if (e.key === 'Escape') cerrar(); };
    document.addEventListener('keydown', tecla);
    fondo.addEventListener('mousedown', (e) => { if (e.target === fondo) cerrar(); });
    fondo.querySelector('.pd-x').onclick = cerrar;
    fondo.querySelectorAll('.pd-v-pie button').forEach(b => {
        b.onclick = async () => {
            const bt = botones[parseInt(b.dataset.i, 10)];
            if (!bt.accion) return cerrar();
            b.disabled = true;
            try { if ((await bt.accion(fondo)) !== false) cerrar(); } catch (e) { _pdAviso(e.message, 'error'); } finally { b.disabled = false; }
        };
    });
    document.body.appendChild(fondo);
    setTimeout(() => {
        if (fondo.contains(document.activeElement)) return;
        const f = fondo.querySelector('[autofocus], input:not([type=hidden]):not([readonly]), select, textarea');
        if (f) f.focus();
    }, 60);
    return { el: fondo, cerrar };
}

/** Lee los campos con name="" de un contenedor (checkbox → booleano, vacíos → '') */
function _pdLeer(el) {
    const d = {};
    el.querySelectorAll('[name]').forEach(i => {
        if (i.type === 'checkbox') d[i.name] = i.checked;
        else if (i.type === 'radio') { if (i.checked) d[i.name] = i.value; }
        else d[i.name] = i.value.trim();
    });
    return d;
}

/** Recuadro para firmar con el dedo o el mouse; devuelve { el, valor() → dataURL | null } */
function _pdFirma(contenedor) {
    contenedor.innerHTML = `<div class="pd-firma"><canvas width="520" height="150"></canvas>
        <div class="pd-firma-pie"><span>Firme dentro del recuadro</span><button type="button" class="pd-btn chico">Borrar</button></div></div>`;
    const cv = contenedor.querySelector('canvas'), cx = cv.getContext('2d');
    let dibujando = false, trazos = 0;
    cx.lineWidth = 2.2; cx.lineCap = 'round'; cx.strokeStyle = '#0f172a';
    const pos = (e) => { const r = cv.getBoundingClientRect(); const p = e.touches ? e.touches[0] : e; return [(p.clientX - r.left) * cv.width / r.width, (p.clientY - r.top) * cv.height / r.height]; };
    const ini = (e) => { e.preventDefault(); dibujando = true; const [x, y] = pos(e); cx.beginPath(); cx.moveTo(x, y); };
    const mov = (e) => { if (!dibujando) return; e.preventDefault(); const [x, y] = pos(e); cx.lineTo(x, y); cx.stroke(); trazos++; };
    const fin = () => { dibujando = false; };
    cv.addEventListener('mousedown', ini); cv.addEventListener('mousemove', mov); window.addEventListener('mouseup', fin);
    cv.addEventListener('touchstart', ini, { passive: false }); cv.addEventListener('touchmove', mov, { passive: false }); cv.addEventListener('touchend', fin);
    contenedor.querySelector('button').onclick = () => { cx.clearRect(0, 0, cv.width, cv.height); trazos = 0; };
    return { valor: () => (trazos > 5 ? cv.toDataURL('image/png') : null) };
}

const _PD_CSS = `<style>
    .pd-acciones { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
    .pd-campania { display:flex; align-items:center; gap:6px; font-size:.85rem; color:#475569; }
    .pd-campania select { min-height:38px; border:1px solid #cbd5e1; border-radius:8px; padding:0 8px; font:inherit; font-weight:600; max-width:260px; }
    .pd-btn { min-height:38px; padding:0 12px; border:1px solid #cbd5e1; border-radius:8px; background:#fff; color:#334155; font:inherit; font-size:.85rem; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:6px; white-space:nowrap; }
    .pd-btn:hover { border-color:#1b5e20; color:#1b5e20; }
    .pd-btn.primario { background:#1b5e20; border-color:#1b5e20; color:#fff; }
    .pd-btn.peligro { border-color:#fecaca; color:#b91c1c; }
    .pd-btn.chico { min-height:30px; padding:0 9px; font-size:.78rem; }
    .pd-btn:disabled { opacity:.5; cursor:default; }
    .pd-kpis { display:grid; grid-template-columns:repeat(auto-fit, minmax(140px, 1fr)); gap:8px; margin-bottom:12px; }
    .pd-kpi { background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:10px 12px; }
    .pd-kpi span { display:block; font-size:.74rem; color:#64748b; text-transform:uppercase; letter-spacing:.03em; }
    .pd-kpi b { display:block; font-size:1.35rem; color:#0f172a; margin-top:2px; }
    .pd-kpi.verde { background:#1b5e20; border-color:#1b5e20; } .pd-kpi.verde span, .pd-kpi.verde b { color:#fff; }
    .pd-kpi small { color:#64748b; font-size:.75rem; }
    .pd-caja { background:#fff; border:1px solid #e2e8f0; border-radius:14px; padding:12px 14px; margin-bottom:12px; }
    .pd-caja h3 { margin:0 0 10px; font-size:1rem; color:#0f172a; display:flex; align-items:center; gap:8px; }
    .pd-tabla-envuelta { overflow-x:auto; -webkit-overflow-scrolling:touch; }
    .pd-tabla { width:100%; border-collapse:collapse; font-size:.86rem; }
    .pd-tabla th { background:#f1f5f9; color:#475569; font-size:.72rem; text-transform:uppercase; letter-spacing:.03em; text-align:left; padding:8px; white-space:nowrap; }
    .pd-tabla td { padding:8px; border-top:1px solid #f1f5f9; vertical-align:middle; }
    .pd-tabla td.num, .pd-tabla th.num { text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums; }
    .pd-tabla tr.pd-total td { background:#f0fdf4; font-weight:700; border-top:2px solid #bbf7d0; }
    .pd-tabla tr.apagada td { color:#94a3b8; text-decoration:line-through; }
    .pd-barra { height:8px; background:#e2e8f0; border-radius:99px; overflow:hidden; min-width:70px; }
    .pd-barra i { display:block; height:100%; background:#16a34a; border-radius:99px; }
    .pd-et { display:inline-flex; align-items:center; gap:4px; padding:2px 8px; border-radius:99px; font-size:.74rem; font-weight:700; white-space:nowrap; }
    .pd-et.verde { background:#dcfce7; color:#166534; } .pd-et.ambar { background:#fef3c7; color:#92400e; } .pd-et.rojo { background:#fee2e2; color:#991b1b; }
    .pd-et.gris { background:#f1f5f9; color:#475569; } .pd-et.azul { background:#dbeafe; color:#1e40af; }
    .pd-avisos { display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:8px; margin-bottom:12px; }
    .pd-aviso { border-radius:12px; padding:10px 12px; font-size:.85rem; border:1px solid; }
    .pd-aviso b { display:block; margin-bottom:4px; }
    .pd-aviso.ambar { background:#fffbeb; border-color:#fde68a; color:#92400e; } .pd-aviso.rojo { background:#fef2f2; border-color:#fecaca; color:#991b1b; }
    .pd-aviso.azul { background:#eff6ff; border-color:#bfdbfe; color:#1e40af; }
    .pd-barra-filtros { display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:10px; }
    .pd-barra-filtros input[type=search] { flex:1 1 200px; min-height:38px; padding:0 10px; border:1px solid #cbd5e1; border-radius:8px; font:inherit; }
    .pd-chip { min-height:32px; padding:0 12px; border:1px solid #cbd5e1; border-radius:99px; background:#fff; color:#334155; font:inherit; font-size:.8rem; cursor:pointer; }
    .pd-chip.activo { background:#0f172a; border-color:#0f172a; color:#fff; }
    .pd-vacio { text-align:center; padding:28px 16px; color:#64748b; background:#fff; border:1px dashed #cbd5e1; border-radius:12px; }
    .pd-tabs { display:flex; gap:6px; flex-wrap:wrap; margin-bottom:12px; }
    .pd-tab { min-height:40px; padding:0 14px; border:1px solid #cbd5e1; border-radius:10px; background:#fff; color:#334155; font:inherit; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:7px; }
    .pd-tab.activo { background:#1b5e20; border-color:#1b5e20; color:#fff; }
    .pd-fondo { position:fixed; inset:0; z-index:15000; background:rgba(15,23,42,.55); display:flex; align-items:flex-start; justify-content:center; padding:24px 12px; overflow:auto; }
    .pd-ventana { background:#fff; border-radius:14px; box-shadow:0 24px 60px rgba(15,23,42,.35); display:flex; flex-direction:column; max-height:calc(100vh - 48px); }
    .pd-v-cab { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:14px 18px; border-bottom:1px solid #e2e8f0; }
    .pd-v-cab h3 { margin:0; font-size:1.05rem; color:#0f172a; }
    .pd-x { border:none; background:none; font-size:1.6rem; line-height:1; color:#64748b; cursor:pointer; padding:0 4px; }
    .pd-v-cuerpo { padding:14px 18px; overflow:auto; }
    .pd-v-pie { display:flex; justify-content:flex-end; gap:8px; padding:12px 18px; border-top:1px solid #e2e8f0; flex-wrap:wrap; }
    .pd-form { display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:10px 12px; }
    .pd-form label, .pd-campo { display:flex; flex-direction:column; gap:4px; font-size:.8rem; font-weight:600; color:#475569; }
    .pd-form input, .pd-form select, .pd-form textarea, .pd-campo input, .pd-campo select, .pd-campo textarea { min-height:40px; padding:0 10px; border:1px solid #cbd5e1; border-radius:8px; font:inherit; font-weight:400; color:#0f172a; background:#fff; }
    .pd-form textarea, .pd-campo textarea { min-height:70px; padding:8px 10px; resize:vertical; }
    .pd-form .ancho { grid-column:1 / -1; }
    .pd-form small { font-weight:400; color:#64748b; }
    .pd-seccion { border:1px solid #e2e8f0; border-radius:12px; margin-bottom:10px; }
    .pd-seccion > summary { cursor:pointer; padding:10px 12px; font-weight:700; color:#0f172a; list-style:none; display:flex; align-items:center; gap:8px; }
    .pd-seccion > summary::-webkit-details-marker { display:none; }
    .pd-seccion > summary::after { content:'\\f078'; font-family:'Font Awesome 6 Free','Font Awesome 5 Free'; font-weight:900; margin-left:auto; font-size:.75rem; color:#94a3b8; }
    .pd-seccion[open] > summary::after { content:'\\f077'; }
    .pd-seccion > div { padding:0 12px 12px; }
    .pd-calculo { display:flex; gap:14px; flex-wrap:wrap; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:10px; padding:9px 12px; font-size:.86rem; color:#166534; margin-top:10px; }
    .pd-calculo b { color:#14532d; }
    .pd-alerta { background:#fffbeb; border:1px solid #fde68a; color:#92400e; border-radius:10px; padding:10px 12px; font-size:.86rem; margin:10px 0; }
    .pd-alerta.roja { background:#fef2f2; border-color:#fecaca; color:#991b1b; }
    .pd-alerta.verde { background:#f0fdf4; border-color:#bbf7d0; color:#166534; }
    .pd-opciones { display:flex; gap:6px; flex-wrap:wrap; }
    .pd-opciones label { flex-direction:row; align-items:center; }
    .pd-opciones input { display:none; }
    .pd-opciones span { min-height:36px; padding:0 12px; border:2px solid #e2e8f0; border-radius:8px; display:inline-flex; align-items:center; gap:6px; cursor:pointer; font-weight:600; color:#475569; background:#fff; }
    .pd-opciones input:checked + span { border-color:#16a34a; background:#f0fdf4; color:#166534; }
    .pd-opciones input:checked + span.atencion { border-color:#d97706; background:#fffbeb; color:#92400e; }
    .pd-opciones input:checked + span.mal { border-color:#dc2626; background:#fef2f2; color:#991b1b; }
    .pd-lotes { display:grid; grid-template-columns:repeat(auto-fill, minmax(92px, 1fr)); gap:6px; max-height:320px; overflow:auto; padding:2px; }
    .pd-lotes label { display:flex; flex-direction:column; align-items:flex-start; gap:1px; border:2px solid #e2e8f0; border-radius:8px; padding:6px 8px; cursor:pointer; font-size:.82rem; background:#fff; }
    .pd-lotes label small { color:#64748b; font-weight:400; font-size:.72rem; }
    .pd-lotes label.marcado { border-color:#16a34a; background:#f0fdf4; }
    .pd-lotes label.ocupado { opacity:.45; cursor:not-allowed; }
    .pd-lotes input { display:none; }
    .pd-firma canvas { width:100%; max-width:520px; height:150px; border:2px dashed #cbd5e1; border-radius:10px; touch-action:none; background:#fff; }
    .pd-firma-pie { display:flex; justify-content:space-between; align-items:center; max-width:520px; font-size:.78rem; color:#64748b; margin-top:4px; }
    .pd-lista-mini { margin:0; padding:0; list-style:none; font-size:.85rem; }
    .pd-lista-mini li { padding:6px 0; border-top:1px solid #f1f5f9; display:flex; gap:8px; align-items:flex-start; justify-content:space-between; }
    .pd-lista-mini li:first-child { border-top:none; }
    .pd-dos { display:grid; grid-template-columns:2fr 1fr; gap:12px; }
    @media (max-width: 900px) { .pd-dos { grid-template-columns:1fr; } }
    @media (max-width: 640px) {
        .pd-kpi b { font-size:1.1rem; }
        .pd-fondo { padding:0; }
        .pd-ventana { border-radius:0; max-height:100vh; min-height:100vh; }
        .pd-campania select { max-width:180px; }
    }
</style>`;

// ═══════════════════════════════════════════════════════════════════════════════
// AVANCE DE SIEMBRA Y DDS
// ═══════════════════════════════════════════════════════════════════════════════
const _sb = { lista: [], resumen: null, preps: [], q: '', filtro: 'todas', cont: null };

async function loadSiembraAvance(container) {
    _sb.cont = container;
    container.innerHTML = _PD_CSS + '<div class="app-content"><div class="pd-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</div></div>';
    try { await _pdContexto(); } catch (e) { container.innerHTML = _PD_CSS + `<div class="app-content"><div class="pd-vacio">${_pdEsc(e.message)}</div></div>`; return; }
    await _sbCargar();
}

async function _sbCargar() {
    const c = _sb.cont;
    const camp = _pd.campania;
    const acciones = `${_pdSelectorCampania('_sbCargar')}
        ${_pdPuede('siembra_crear') ? `<button class="pd-btn primario" onclick="_sbFormulario()"><i class="fas fa-seedling"></i> Registrar siembra</button>` : ''}
        ${_pdPuede('siembra_crear') || _pdPuede('plan_editar') ? `<button class="pd-btn" onclick="_pdVariedades()" title="Variedades y su ciclo"><i class="fas fa-dna"></i> Variedades</button>` : ''}
        <button class="pd-btn" onclick="window.open('/api/produccion/siembras/reporte.pdf?campania_id=${camp}', '_blank')"><i class="fas fa-file-pdf"></i> PDF</button>
        <button class="pd-btn" onclick="location.href='/api/produccion/siembras/reporte.xlsx?campania_id=${camp}'"><i class="fas fa-file-excel"></i> Excel</button>`;
    c.innerHTML = _PD_CSS + _pdCabecera('fa-hourglass-half', 'Avance de Siembra y DDS', 'Control de Siembra RV.FPRO.03.1 · días después de la siembra y fecha estimada de cosecha', acciones)
        + '<div class="app-content" id="sb-cuerpo"><div class="pd-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</div></div>';
    try {
        const [lista, resumen, preps] = await Promise.all([
            _pdApi('GET', `/siembras?campania_id=${camp}`), _pdApi('GET', `/siembras/resumen?campania_id=${camp}`),
            _pdPuede('prep_ver') ? _pdApi('GET', `/preparaciones?campania_id=${camp}`).then(d => d.ordenes).catch(() => []) : Promise.resolve([])
        ]);
        Object.assign(_sb, { lista, resumen, preps });
        _sbPintar();
    } catch (e) {
        document.getElementById('sb-cuerpo').innerHTML = `<div class="pd-vacio">${_pdEsc(e.message)}</div>`;
    }
}

function _sbPintar() {
    const r = _sb.resumen, t = r.totales, a = r.alertas;
    const kpi = (et, v, extra, cls) => `<div class="pd-kpi ${cls || ''}"><span>${et}</span><b>${v}</b>${extra ? `<small>${extra}</small>` : ''}</div>`;
    const avisos = [];
    if (a.cosecha_cercana.length) avisos.push(`<div class="pd-aviso ambar"><b><i class="fas fa-tractor"></i> Cosecha en los próximos 15 días</b>${a.cosecha_cercana.slice(0, 8).map(x =>
        `${_pdEsc(x.lote)} ${_pdEsc(x.variedad || '')}: ${x.dias < 0 ? `pasada hace ${-x.dias} días` : (x.dias === 0 ? 'hoy' : `en ${x.dias} días`)} (${_pdF(x.fecha)})`).join('<br>')}</div>`);
    if (a.sin_liberar.length) {
        // Agrupadas por motivo: una carga inicial no repite el mismo texto 80 veces
        const porMotivo = new Map();
        for (const x of a.sin_liberar) { const k = x.motivo || 'Sin motivo registrado'; if (!porMotivo.has(k)) porMotivo.set(k, []); porMotivo.get(k).push(x.lote); }
        avisos.push(`<div class="pd-aviso rojo"><b><i class="fas fa-flag"></i> ${a.sin_liberar.length} siembra(s) sin lote liberado</b>${[...porMotivo].map(([m, lotes]) =>
            `${_pdEsc(m)} <small>(${lotes.length}: ${_pdEsc([...new Set(lotes)].slice(0, 10).join(', '))}${lotes.length > 10 ? '…' : ''})</small>`).join('<br>')}</div>`);
    }
    if (a.liberados_sin_sembrar.length) avisos.push(`<div class="pd-aviso azul"><b><i class="fas fa-flag-checkered"></i> Liberados y listos para sembrar</b>${a.liberados_sin_sembrar.map(x =>
        `${_pdEsc(x.lote)} (${_pdN(x.ha)} ha)`).join(' · ')}</div>`);
    if (a.sin_hectareas.length) avisos.push(`<div class="pd-aviso ambar"><b><i class="fas fa-ruler-combined"></i> Falta indicar las ha sembradas</b>${a.sin_hectareas.map(x => _pdEsc(x.lote + ' ' + (x.variedad || ''))).join(' · ')}</div>`);
    if (a.plan_sin_sembrar.length) avisos.push(`<div class="pd-aviso azul"><b><i class="fas fa-clipboard-list"></i> Planificados sin sembrar todavía (${a.plan_sin_sembrar.length})</b>${a.plan_sin_sembrar.slice(0, 12).map(x => _pdEsc(x.lote)).join(' · ')}${a.plan_sin_sembrar.length > 12 ? '…' : ''}</div>`);

    const barra = (p) => `<div class="pd-barra" title="${p === null ? '' : _pdN(p, 1) + ' %'}"><i style="width:${Math.min(100, p || 0)}%"></i></div>`;
    const variedades = r.por_variedad.length ? `<div class="pd-caja"><h3><i class="fas fa-dna"></i> Por variedad</h3><div class="pd-tabla-envuelta"><table class="pd-tabla">
        <thead><tr><th>Variedad</th><th>Cultivo</th><th class="num">Lotes</th><th class="num">Ha plan</th><th class="num">Ha habilitadas</th><th class="num">Ha sembradas</th><th>Avance</th><th class="num">Ha perdidas</th><th class="num">Ha cosechadas</th></tr></thead>
        <tbody>${r.por_variedad.map(g => `<tr><td><b>${_pdEsc(g.variedad)}</b></td><td>${_pdEsc(g.cultivo)}</td><td class="num">${g.lotes}</td><td class="num">${_pdN(g.ha_plan)}</td>
            <td class="num">${_pdN(g.ha_habilitada)}</td><td class="num"><b>${_pdN(g.ha_sembrada)}</b></td><td>${g.avance_pct === null ? '—' : `${barra(g.avance_pct)}<small>${_pdN(g.avance_pct, 1)} %</small>`}</td>
            <td class="num">${_pdN(g.ha_perdida)}</td><td class="num">${_pdN(g.ha_cosechada)}</td></tr>`).join('')}
        <tr class="pd-total"><td>TOTAL</td><td></td><td class="num">${t.lotes}</td><td class="num">${_pdN(t.ha_plan)}</td><td class="num">${_pdN(t.ha_habilitada)}</td><td class="num">${_pdN(t.ha_sembrada)}</td>
            <td>${t.avance_pct === null ? '—' : _pdN(t.avance_pct, 1) + ' %'}</td><td class="num">${_pdN(t.ha_perdida)}</td><td class="num">${_pdN(t.ha_cosechada)}</td></tr></tbody></table></div></div>` : '';

    document.getElementById('sb-cuerpo').innerHTML = `
        <div class="pd-kpis">
            ${kpi('Ha planificadas', _pdN(t.ha_plan), r.hay_plan ? 'del Programa Maestro' : 'sin Programa Maestro')}
            ${kpi('Ha habilitadas', _pdN(t.ha_habilitada), 'liberadas en preparación')}
            ${kpi('Ha sembradas', _pdN(t.ha_sembrada), `${t.lotes} siembra(s)`, 'verde')}
            ${kpi('Avance', t.avance_pct === null ? '—' : _pdN(t.avance_pct, 1) + ' %', r.hay_plan ? 'contra lo planificado' : 'contra lo habilitado')}
            ${kpi('Ha perdidas', _pdN(t.ha_perdida))}
            ${kpi('Ha cosechadas', _pdN(t.ha_cosechada), t.cosecha_pct === null ? '' : _pdN(t.cosecha_pct, 1) + ' % de lo sembrado')}
        </div>
        ${avisos.length ? `<div class="pd-avisos">${avisos.join('')}</div>` : ''}
        ${variedades}
        <div class="pd-caja"><h3><i class="fas fa-seedling"></i> Siembra por lote</h3>
            <div class="pd-barra-filtros">
                <input type="search" placeholder="Buscar lote o variedad…" value="${_pdEsc(_sb.q)}" oninput="_sb.q = this.value; _sbTabla()">
                ${[['todas', 'Todas'], ['crecimiento', 'En crecimiento'], ['cosecha', 'Cosecha ≤ 15 días'], ['sin_liberar', 'Sin liberar'], ['terminadas', 'Cosechadas / perdidas']]
                    .map(([k, n]) => `<button class="pd-chip ${_sb.filtro === k ? 'activo' : ''}" onclick="_sb.filtro='${k}'; _sbPintar()">${n}</button>`).join('')}
            </div>
            <div id="sb-tabla"></div>
        </div>`;
    _sbTabla();
}

function _sbTabla() {
    const q = _sb.q.trim().toUpperCase();
    const filas = _sb.lista.filter(s => {
        if (q && !`${s.lote} ${s.variedad || ''} ${s.cultivo}`.toUpperCase().includes(q)) return false;
        const terminada = ['cosechado', 'perdido'].includes(s.estado);
        if (_sb.filtro === 'crecimiento') return !terminada && s.fecha_siembra;
        if (_sb.filtro === 'cosecha') return !terminada && s.dias_para_cosecha !== null && s.dias_para_cosecha <= 15;
        if (_sb.filtro === 'sin_liberar') return s.sin_liberar;
        if (_sb.filtro === 'terminadas') return terminada;
        return true;
    });
    const el = document.getElementById('sb-tabla');
    if (!el) return;
    if (!_sb.lista.length) {
        el.innerHTML = `<div class="pd-vacio"><i class="fas fa-seedling" style="font-size:1.6rem;color:#94a3b8"></i><p>Todavía no hay siembras en esta campaña.</p>
            ${_pdPuede('siembra_crear') ? '<button class="pd-btn primario" onclick="_sbFormulario()"><i class="fas fa-plus"></i> Registrar la primera</button>' : ''}</div>`;
        return;
    }
    if (!filas.length) { el.innerHTML = '<div class="pd-vacio">Nada coincide con el filtro.</div>'; return; }
    const cosecha = (s) => {
        if (!s.fecha_estimada_cosecha) return '—';
        if (s.dias_para_cosecha === null) return _pdF(s.fecha_estimada_cosecha);
        const cls = s.dias_para_cosecha < 0 ? 'rojo' : (s.dias_para_cosecha <= 15 ? 'ambar' : 'gris');
        return `${_pdF(s.fecha_estimada_cosecha)}<br><span class="pd-et ${cls}">${s.dias_para_cosecha < 0 ? `hace ${-s.dias_para_cosecha} d` : (s.dias_para_cosecha === 0 ? 'hoy' : `en ${s.dias_para_cosecha} d`)}</span>`;
    };
    const avance = (s) => {
        const base = Number(s.area_habilitada || 0);
        if (!base || s.area_ha === null) return '';
        return `<div class="pd-barra" style="margin-top:3px"><i style="width:${Math.min(100, Number(s.area_ha) / base * 100)}%"></i></div>`;
    };
    el.innerHTML = `<div class="pd-tabla-envuelta"><table class="pd-tabla"><thead><tr>
        <th>Lote</th><th>Cultivo · variedad</th><th class="num">Habilitada</th><th class="num">Sembrada</th><th>Siembra</th><th class="num">Ciclo</th><th class="num">DDS</th>
        <th>Cosecha estimada</th><th>Estado del cultivo</th><th>Lote liberado</th><th></th></tr></thead><tbody>
        ${filas.map(s => `<tr>
            <td><b>${_pdEsc(s.lote)}</b>${s.bloque ? `<br><small style="color:#64748b">${_pdEsc(s.bloque)}</small>` : ''}</td>
            <td>${_pdEsc(s.cultivo)}${s.uso ? ` <span class="pd-et gris">${_pdEsc(s.uso)}</span>` : ''}<br><b>${_pdEsc(s.variedad || 'Sin variedad')}</b></td>
            <td class="num">${_pdN(s.area_habilitada)}</td>
            <td class="num"><b>${_pdN(s.area_ha)}</b>${s.ha_perdidas ? `<br><small style="color:#b91c1c">−${_pdN(s.ha_perdidas)} perdidas</small>` : ''}${avance(s)}</td>
            <td>${s.fecha_siembra ? _pdF(s.fecha_siembra) + (s.fecha_siembra_final && s.fecha_siembra_final !== s.fecha_siembra ? '<br>al ' + _pdF(s.fecha_siembra_final) : '') : '<span class="pd-et gris">sin fecha</span>'}</td>
            <td class="num" title="Ciclo tomado de: ${s.ciclo_origen}">${s.ciclo}</td>
            <td class="num"><b>${s.dds === null ? '—' : s.dds}</b></td>
            <td>${cosecha(s)}</td>
            <td>${s.estado === 'cosechado' ? '<span class="pd-et verde">Cosechado</span>' : (s.estado === 'perdido' ? '<span class="pd-et rojo">Perdido</span>'
                : _pdEsc(s.estado_cultivo_mostrado || '—') + (s.estado_cultivo_auto && s.estado_cultivo_mostrado ? ' <small title="Sugerido por los DDS" style="color:#94a3b8">(auto)</small>' : ''))}</td>
            <td>${s.sin_liberar ? `<span class="pd-et rojo" title="${_pdEsc(s.sin_liberacion_motivo || '')}">No</span>` : '<span class="pd-et verde">Sí</span>'}</td>
            <td style="white-space:nowrap">
                ${_pdPuede('siembra_editar') && !['cosechado', 'perdido'].includes(s.estado) ? `<button class="pd-btn chico" onclick="_sbAvance(${s.id})" title="Cargar las ha sembradas hoy"><i class="fas fa-plus"></i> Día</button>` : ''}
                ${_pdPuede('siembra_editar') ? `<button class="pd-btn chico" onclick="_sbFormulario(${s.id})" title="Editar"><i class="fas fa-pen"></i></button>` : ''}
                <button class="pd-btn chico" onclick="_sbOrdenTrabajo(${s.id})" title="Imprimir la Orden de Trabajo (orden de siembra)"><i class="fas fa-print"></i></button>
            </td></tr>`).join('')}
        </tbody></table></div>`;
}

/** Formulario de siembra (nueva o edición), en secciones */
async function _sbFormulario(id) {
    let s = null;
    try { if (id) s = await _pdApi('GET', `/siembras/${id}`); } catch (e) { return _pdAviso(e.message, 'error'); }
    const ctx = _pd.ctx, v = (k) => (s && s[k] !== null && s[k] !== undefined ? _pdEsc(s[k]) : '');
    const cultivos = [...new Set(['Soya', 'Arroz', 'Maíz', 'Chía', 'Sorgo', 'Trigo', 'Girasol', ...ctx.variedades.map(x => x.cultivo)])];
    const estados = ctx.catalogos.estados_cultivo;
    const html = `
        ${s ? `<div class="pd-alerta verde" style="margin-top:0"><b>${_pdEsc(s.lote)}</b> · ${_pdEsc(s.campania)}</div>` : `
        <div class="pd-form">
            <label class="ancho">Lote
                <input name="lote" list="sb-lotes" placeholder="Escriba el lote (ej. A13)" autocomplete="off" autofocus oninput="_sbRevisarLote(this.closest('.pd-ventana'))">
                <datalist id="sb-lotes">${ctx.lotes.map(l => `<option value="${_pdEsc(l.nombre)}">${l.area_ha ? _pdN(l.area_ha) + ' ha' : ''}</option>`).join('')}</datalist>
            </label>
        </div><div id="sb-estado-lote"></div>`}
        <div class="pd-form" style="margin-top:6px">
            <label>Cultivo<input name="cultivo" list="sb-cultivos" value="${v('cultivo') || 'Soya'}" oninput="_sbCalcular(this.closest('.pd-ventana'))">
                <datalist id="sb-cultivos">${cultivos.map(c => `<option value="${_pdEsc(c)}">`).join('')}</datalist></label>
            <label>Variedad<input name="variedad" list="sb-variedades" value="${v('variedad')}" placeholder="SW4864, SYNGENTA…" oninput="_sbCalcular(this.closest('.pd-ventana'))">
                <datalist id="sb-variedades">${ctx.variedades.map(x => `<option value="${_pdEsc(x.nombre)}">${_pdEsc(x.cultivo)} · ${x.ciclo_dias} días</option>`).join('')}</datalist></label>
            <div class="pd-campo">Uso<div class="pd-opciones">
                ${['grano', 'semilla'].map(u => `<label><input type="radio" name="uso" value="${u}" ${(s ? s.uso : 'grano') === u ? 'checked' : ''}><span>${u === 'grano' ? 'Grano' : 'Semilla'}</span></label>`).join('')}
            </div></div>
        </div>
        <details class="pd-seccion" open style="margin-top:12px"><summary><i class="fas fa-ruler-combined"></i> Área y fechas</summary><div><div class="pd-form">
            <label>Área habilitada (ha)<input name="area_habilitada" type="number" step="0.01" min="0" value="${v('area_habilitada')}" oninput="_sbCalcular(this.closest('.pd-ventana'))"></label>
            <label>Ha sembradas<input name="area_ha" type="number" step="0.01" min="0" value="${v('area_ha')}" oninput="_sbCalcular(this.closest('.pd-ventana'))">
                <small>${s && s.dias_avance ? 'Se suma solo con el avance diario' : 'O cárguelas día a día con "+ Día"'}</small></label>
            <label>Siembra inicial<input name="fecha_siembra" type="date" max="${_pdHoy()}" value="${v('fecha_siembra')}" oninput="_sbCalcular(this.closest('.pd-ventana'))"></label>
            <label>Siembra final<input name="fecha_siembra_final" type="date" max="${_pdHoy()}" value="${v('fecha_siembra_final')}" oninput="_sbCalcular(this.closest('.pd-ventana'))"></label>
            <label>Ciclo (días)<input name="ciclo_dias" type="number" min="30" max="400" value="${s && s.ciclo_origen === 'siembra' ? s.ciclo_dias : ''}" placeholder="de la variedad" oninput="_sbCalcular(this.closest('.pd-ventana'))"></label>
            <label>Ha perdidas<input name="ha_perdidas" type="number" step="0.01" min="0" value="${v('ha_perdidas')}" oninput="_sbCalcular(this.closest('.pd-ventana'))"></label>
        </div><div class="pd-calculo" id="sb-calculo"></div></div></details>
        <details class="pd-seccion"><summary><i class="fas fa-clipboard-list"></i> Orden de siembra y semilla (RV.PPRO.04)</summary><div><div class="pd-form">
            <label>Densidad (sem/m)<input name="densidad_sem_m" type="number" step="0.1" min="0" value="${v('densidad_sem_m')}"></label>
            <label>Distancia entre surcos (cm)<input name="distancia_surcos_cm" type="number" step="0.5" min="0" value="${v('distancia_surcos_cm')}"></label>
            <label>Profundidad (cm)<input name="profundidad_cm" type="number" step="0.5" min="0" value="${v('profundidad_cm')}"></label>
            <label>Dosis (kg/ha)<input name="dosis_kg_ha" type="number" step="0.1" min="0" value="${v('dosis_kg_ha')}" oninput="_sbCalcular(this.closest('.pd-ventana'))"></label>
            <label>Semilla usada (kg)<input name="semilla_kg" type="number" step="0.1" min="0" value="${v('semilla_kg')}"><small id="sb-semilla-sug"></small></label>
            <label>Categoría de semilla<input name="semilla_categoria" value="${v('semilla_categoria')}" placeholder="Certificada, fiscalizada…"></label>
            <label>Lote / N° de semilla<input name="semilla_lote" value="${v('semilla_lote')}"></label>
            <label>Sembradora / servicio<input name="sembradora" value="${v('sembradora')}" placeholder="T-02 + Jumil, servicio de…"></label>
            <label>Responsable<input name="responsable" value="${v('responsable')}"></label>
            <label>Condiciones del clima<input name="clima" value="${v('clima')}" placeholder="Húmedo, seco, lluvia…"></label>
            <label class="ancho">Otra densidad o nota<input name="densidad" value="${v('densidad')}" placeholder="Ej. 70 kg/ha · 14 sem/m"></label>
        </div></div></details>
        <details class="pd-seccion" ${s ? 'open' : ''}><summary><i class="fas fa-leaf"></i> Seguimiento y cosecha</summary><div><div class="pd-form">
            <label>Estado del cultivo<select name="estado_cultivo"><option value="">Automático por los DDS</option>
                ${estados.map(e => `<option ${s && s.estado_cultivo === e ? 'selected' : ''}>${e}</option>`).join('')}</select></label>
            <label>Situación<select name="estado">${[['sembrado', 'Sembrado / en campo'], ['planificado', 'Planificado (sin sembrar)'], ['cosechado', 'Cosechado'], ['perdido', 'Perdido']]
                .map(([k, n]) => `<option value="${k}" ${(s ? s.estado : 'sembrado') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
            <label>Ha cosechadas<input name="ha_cosechadas" type="number" step="0.01" min="0" value="${v('ha_cosechadas')}"></label>
            <label>Fecha real de cosecha<input name="fecha_cosecha" type="date" value="${v('fecha_cosecha')}"></label>
            <label class="ancho">Incidentes<textarea name="incidentes" placeholder="Fallas, resiembra, lluvia…">${v('incidentes')}</textarea></label>
            <label class="ancho">Observaciones<textarea name="observaciones">${v('observaciones')}</textarea></label>
        </div></div></details>
        <div id="sb-motivo" style="${s && s.sin_liberar ? '' : 'display:none'}"><div class="pd-alerta roja"><b><i class="fas fa-flag"></i> El lote no está liberado en Preparación del Área.</b>
            El procedimiento pide el área preparada y aprobada antes de sembrar. Se puede registrar igual, indicando por qué:
            <textarea name="sin_liberacion_motivo" style="width:100%;margin-top:6px;min-height:60px;border:1px solid #fecaca;border-radius:8px;padding:8px;font:inherit">${v('sin_liberacion_motivo')}</textarea></div></div>`;
    const w = _pdVentana(s ? `Editar siembra · ${_pdEsc(s.lote)} ${_pdEsc(s.variedad || '')}` : 'Registrar siembra', html, [
        { texto: 'Cancelar' },
        { texto: '<i class="fas fa-check"></i> Guardar', clase: 'primario', accion: async (el) => {
            const d = _pdLeer(el);
            if (!s) {
                const lote = ctx.lotes.find(l => l.nombre.toUpperCase() === (d.lote || '').toUpperCase());
                if (!lote) throw new Error('Elija un lote de la lista');
                d.lote_id = lote.id; d.campania_id = _pd.campania;
                const sum = (k) => d[k] === '' ? undefined : d[k];
                const r = await _pdApi('POST', '/siembras', Object.fromEntries(Object.entries(d).map(([k, x]) => [k, sum(k)])));
                _pdAviso(`Siembra de ${r.lote} registrada`, 'success');
            } else {
                await _pdApi('PUT', `/siembras/${s.id}`, d);
                _pdAviso('Siembra actualizada', 'success');
            }
            _sbCargar();
        } }
    ], 820);
    _sbCalcular(w.el.querySelector('.pd-ventana'));
}

/** Al escribir el lote: área, estado de su preparación y si pide el motivo */
function _sbRevisarLote(v) {
    const d = _pdLeer(v);
    const lote = _pd.ctx.lotes.find(l => l.nombre.toUpperCase() === (d.lote || '').toUpperCase());
    const caja = v.querySelector('#sb-estado-lote'), motivo = v.querySelector('#sb-motivo');
    if (!lote) { caja.innerHTML = ''; motivo.style.display = 'none'; return; }
    const prep = _sb.preps.find(p => p.lote_id === lote.id && p.estado !== 'anulada');
    const ya = _sb.lista.filter(x => x.lote_id === lote.id);
    const hab = v.querySelector('[name=area_habilitada]');
    if (prep && prep.estado === 'liberada') {
        caja.innerHTML = `<div class="pd-alerta verde"><i class="fas fa-flag-checkered"></i> Lote liberado: <b>${_pdN(prep.lib_area_habilitada || prep.area_ha)} ha habilitadas</b> (orden N° ${prep.numero}).</div>`;
        if (!hab.value) hab.value = prep.lib_area_habilitada || prep.area_ha || '';
        motivo.style.display = 'none';
    } else {
        caja.innerHTML = `<div class="pd-alerta">${prep ? `Preparación N° ${prep.numero}: <b>${prep.estado === 'en_labores' ? 'en labores' : 'programada'}</b>, todavía sin liberar.` : 'Este lote no tiene orden de preparación en la campaña.'} Área del lote: ${_pdN(lote.area_ha)} ha.</div>`;
        if (!hab.value && lote.area_ha) hab.value = lote.area_ha;
        motivo.style.display = '';
    }
    if (ya.length) caja.innerHTML += `<div class="pd-alerta">Ya tiene: ${ya.map(x => _pdEsc(`${x.cultivo} ${x.variedad || ''} (${_pdN(x.area_ha)} ha)`)).join(', ')}. Si es otra variedad, siga; si es la misma, edítela desde la lista.</div>`;
    _sbCalcular(v);
}

/** Cálculo en vivo: ciclo, DDS, fecha estimada de cosecha, ha a cosechar, semilla sugerida */
function _sbCalcular(v) {
    if (!v) return;
    const d = _pdLeer(v);
    const varie = _pd.ctx.variedades.find(x => x.nombre.toUpperCase() === (d.variedad || '').toUpperCase() && x.cultivo.toUpperCase() === (d.cultivo || '').toUpperCase())
        || _pd.ctx.variedades.find(x => x.nombre.toUpperCase() === (d.variedad || '').toUpperCase());
    const ciclo = parseInt(d.ciclo_dias, 10) || (varie && varie.ciclo_dias) || PD_CICLO[(d.cultivo || '').toLowerCase()] || 120;
    const origen = parseInt(d.ciclo_dias, 10) ? 'indicado' : (varie ? 'de la variedad' : 'del cultivo');
    const final = d.fecha_siembra_final || d.fecha_siembra;
    const est = final ? _pdSumarDias(final, ciclo + 5) : null;
    const dds = d.fecha_siembra ? Math.max(0, _pdDias(d.fecha_siembra, _pdHoy())) : null;
    const aCosechar = d.area_ha ? Number(d.area_ha) - Number(d.ha_perdidas || 0) : null;
    const caja = v.querySelector('#sb-calculo');
    if (caja) caja.innerHTML = `<span>Ciclo: <b>${ciclo} días</b> (${origen})</span><span>DDS hoy: <b>${dds === null ? '—' : dds}</b></span>
        <span>Cosecha estimada: <b>${est ? _pdF(est) : '—'}</b> <small>(final + ciclo + 5)</small></span><span>Ha a cosechar: <b>${aCosechar === null ? '—' : _pdN(aCosechar)}</b></span>`;
    const sug = v.querySelector('#sb-semilla-sug');
    if (sug) sug.textContent = d.dosis_kg_ha && d.area_ha ? `Según dosis × ha: ${_pdN(Number(d.dosis_kg_ha) * Number(d.area_ha), 1)} kg` : '';
}

/** Avance del día: ha sembradas en una fecha */
async function _sbAvance(id) {
    let s;
    try { s = await _pdApi('GET', `/siembras/${id}`); } catch (e) { return _pdAviso(e.message, 'error'); }
    const falta = s.area_habilitada === null ? null : Number(s.area_habilitada) - Number(s.area_ha || 0);
    const html = `<div class="pd-alerta verde" style="margin-top:0"><b>${_pdEsc(s.lote)} · ${_pdEsc(s.variedad || s.cultivo)}</b><br>
            Sembrado: <b>${_pdN(s.area_ha || 0)} ha</b>${s.area_habilitada !== null ? ` de ${_pdN(s.area_habilitada)} habilitadas · faltan <b>${_pdN(Math.max(0, falta))} ha</b>` : ''}</div>
        <div class="pd-form">
            <label>Fecha<input name="fecha" type="date" value="${_pdHoy()}" max="${_pdHoy()}"></label>
            <label>Ha sembradas ese día<input name="ha" type="number" step="0.01" min="0.01" autofocus ${falta > 0 ? `placeholder="hasta ${_pdN(falta)}"` : ''}></label>
            <label class="ancho">Observación<input name="observacion" placeholder="Opcional"></label>
        </div>
        ${s.avance.length ? `<h4 style="margin:14px 0 6px">Días cargados</h4><ul class="pd-lista-mini">${s.avance.map(a => `<li><span>${_pdF(a.fecha)} · <b>${_pdN(a.ha)} ha</b>
            ${a.observacion ? ' · ' + _pdEsc(a.observacion) : ''} <small style="color:#94a3b8">${_pdEsc(a.registrado_por || '')}</small></span>
            <button class="pd-btn chico peligro" onclick="_sbBorrarAvance(${a.id}, this)" title="Quitar este día"><i class="fas fa-trash"></i></button></li>`).join('')}</ul>` : ''}`;
    _pdVentana('Avance de siembra del día', html, [
        { texto: 'Cerrar' },
        { texto: '<i class="fas fa-plus"></i> Sumar', clase: 'primario', accion: async (el) => {
            const d = _pdLeer(el);
            await _pdApi('POST', `/siembras/${id}/avance`, d);
            _pdAviso(`${d.ha} ha sumadas a ${s.lote}`, 'success');
            _sbCargar();
        } }
    ], 560);
}

async function _sbBorrarAvance(avanceId, boton) {
    if (!confirm('¿Quitar este día del avance? Las ha se restan de lo sembrado.')) return;
    try {
        await _pdApi('DELETE', `/siembras/avance/${avanceId}`);
        boton.closest('li').remove();
        _pdAviso('Día quitado', 'success');
        _sbCargar();
    } catch (e) { _pdAviso(e.message, 'error'); }
}

/** Variedades y su ciclo (se usa para los DDS y la fecha de cosecha) */
async function _pdVariedades() {
    const lista = await _pdApi('GET', '/variedades');
    const html = `<p style="margin-top:0;color:#475569;font-size:.88rem">El ciclo de cada variedad da la fecha estimada de cosecha (siembra final + ciclo + 5 días).</p>
        <div class="pd-tabla-envuelta"><table class="pd-tabla"><thead><tr><th>Cultivo</th><th>Variedad</th><th class="num">Ciclo (días)</th><th></th></tr></thead><tbody>
        ${lista.map(x => `<tr><td>${_pdEsc(x.cultivo)}</td><td><b>${_pdEsc(x.nombre)}</b>${x.activo ? '' : ' <span class="pd-et gris">inactiva</span>'}</td>
            <td class="num"><input type="number" min="30" max="400" value="${x.ciclo_dias}" style="width:80px;min-height:32px;border:1px solid #cbd5e1;border-radius:6px;text-align:right"
                onchange="_pdApi('PUT', '/variedades/${x.id}', { cultivo: ${_pdEsc(JSON.stringify(x.cultivo))}, nombre: ${_pdEsc(JSON.stringify(x.nombre))}, ciclo_dias: this.value, activo: ${x.activo} }).then(() => { _pdAviso('Ciclo guardado', 'success'); _pdContexto(true); }).catch(e => _pdAviso(e.message, 'error'))"></td>
            <td></td></tr>`).join('') || '<tr><td colspan="4" style="color:#64748b">Todavía no hay variedades cargadas.</td></tr>'}
        </tbody></table></div>
        <h4 style="margin:14px 0 6px">Agregar variedad</h4>
        <div class="pd-form"><label>Cultivo<input name="cultivo" value="Soya"></label><label>Variedad<input name="nombre" placeholder="SW4864"></label>
            <label>Ciclo (días)<input name="ciclo_dias" type="number" min="30" max="400" value="120"></label></div>`;
    _pdVentana('Variedades y ciclos', html, [
        { texto: 'Cerrar' },
        { texto: '<i class="fas fa-plus"></i> Agregar', clase: 'primario', accion: async (el) => {
            const d = _pdLeer(el);
            await _pdApi('POST', '/variedades', d);
            _pdAviso(`Variedad ${d.nombre} agregada`, 'success');
            await _pdContexto(true);
            _pdVariedades();
        } }
    ], 620);
}

/** Orden de Trabajo (orden de siembra) para el operador, como el formulario en papel */
async function _sbOrdenTrabajo(id) {
    let s;
    try { s = await _pdApi('GET', `/siembras/${id}`); } catch (e) { return _pdAviso(e.message, 'error'); }
    if (typeof cargarFormatosDocumentos === 'function') await cargarFormatosDocumentos();
    const c = (t, v, u) => `<td class="et">${t}</td><td class="va">${v === null || v === undefined || v === '' ? '&nbsp;' : _pdEsc(v)}${u && v ? ' ' + u : ''}</td>`;
    const w = window.open('', '_blank');
    if (!w) return _pdAviso('Permita las ventanas emergentes para imprimir', 'warning');
    w.document.write(`<html><head><title>Orden de Trabajo · ${_pdEsc(s.lote)}</title>
        ${typeof estilosMarcaDocumento === 'function' ? estilosMarcaDocumento() : ''}
        <style>body{font-family:Arial,Helvetica,sans-serif;padding:24px;color:#111827}table.ot{width:100%;border-collapse:collapse;margin-bottom:12px}
        .ot td{border:1px solid #9ca3af;padding:7px 8px;font-size:12px}.ot .et{background:#f3f4f6;font-weight:700;width:22%}.ot .va{width:28%}
        h4{margin:14px 0 6px;font-size:13px;color:#0f3a12;text-transform:uppercase;letter-spacing:.3px}.firmas{display:flex;gap:40px;margin-top:60px}
        .firmas div{flex:1;border-top:1px solid #111;padding-top:5px;font-size:12px;font-weight:700;text-align:center}.dist{font-size:10px;color:#6b7280;margin-top:18px}
        @media print{body{padding:0}}</style></head><body>
        ${typeof cabeceraDocumentoHtml === 'function' ? cabeceraDocumentoHtml('ORDEN_TRABAJO', 'Orden de Trabajo', `Orden de siembra · Lote ${s.lote} · ${s.campania}`) : '<h2>Orden de Trabajo</h2>'}
        <table class="ot"><tr>${c('Propiedad', 'Río Verde')}${c('Fecha', _pdF(s.fecha_siembra || _pdHoy()))}</tr>
            <tr>${c('Máquina', s.sembradora)}${c('Implemento', '')}</tr>
            <tr>${c('Lote', `${s.lote}${s.bloque ? ' (' + s.bloque + ')' : ''}`)}${c('Especialista en maquinaria', s.responsable)}</tr>
            <tr>${c('Trabajo', 'Siembra')}${c('Área habilitada', s.area_habilitada === null ? '' : _pdN(s.area_habilitada) + ' ha')}</tr></table>
        <h4>Orden de siembra</h4>
        <table class="ot"><tr>${c('Cultivo', s.cultivo)}${c('Variedad', s.variedad)}</tr>
            <tr>${c('Semilla (categoría · lote)', [s.semilla_categoria, s.semilla_lote].filter(Boolean).join(' · '))}${c('Uso', s.uso)}</tr>
            <tr>${c('Densidad', s.densidad_sem_m, 'sem / m')}${c('Distancia entre surcos', s.distancia_surcos_cm, 'cm')}</tr>
            <tr>${c('Profundidad de siembra', s.profundidad_cm, 'cm')}${c('Dosis', s.dosis_kg_ha, 'kg / ha')}</tr>
            <tr>${c('Ajuste', '', '')}${c('Semilla a usar', s.semilla_kg, 'kg')}</tr></table>
        <h4>Instrucciones especiales</h4>
        <table class="ot"><tr><td style="height:60px">${_pdEsc([s.densidad, s.observaciones].filter(Boolean).join(' · '))}</td></tr></table>
        <div class="firmas"><div>Técnico de Campo</div><div>Gerente de Producción</div></div>
        <div class="dist">Original: Contabilidad · Copia verde: Especialista en Maquinaria · Copia azul: Archivo de Río Verde</div>
        <div style="margin-top:14px">${typeof pieDocumentoHtml === 'function' ? pieDocumentoHtml('Hacienda Río Verde · ' + _pdF(_pdHoy())) : ''}</div>
        <script>window.onload = () => setTimeout(() => window.print(), 400);<\/script></body></html>`);
    w.document.close();
}

window.loadSiembraAvance = loadSiembraAvance;

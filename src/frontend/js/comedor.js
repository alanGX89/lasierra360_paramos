/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * PERSONAL Y COMEDOR — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Planilla del día · se toca quién comió (cada toque se guarda solo); los grupos
 *                    con − / + (el primer toque marca el grupo completo);
 *                    "Copiar de ayer" y "Todos" por sección para ir rápido
 * Víveres          · stock de cada producto; compras y salidas a la cocina con
 *                    varias líneas, como una boleta
 * Comensales       · personal interno, externo (de una empresa), grupos y visitas
 * API: /api/comedor (comedorRoutes.js)
 */

const _cmEsc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _cmHoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
const _cmFecha = (f) => (f ? String(f).slice(0, 10).split('-').reverse().join('/') : '—');
const _cmNum = (v, d = 2) => Number(v || 0).toLocaleString('es-BO', { maximumFractionDigits: d });
const _cmPuedeEditar = () => ['sysadmin', 'gerente', 'administrador'].includes(window.currentUser && window.currentUser.rol);
const _cmEsAdmin = () => (window.currentUser && window.currentUser.rol) === 'administrador';
const _cmFechaHora = (f) => (f ? new Date(f).toLocaleString('es-BO', { timeZone: 'America/La_Paz', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const _cmMover = (iso, dias) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + dias); return d.toISOString().slice(0, 10); };
const CM_COMIDAS = [['desayuno', 'Desayuno', 'fa-mug-hot'], ['almuerzo', 'Almuerzo', 'fa-utensils'], ['cena', 'Cena', 'fa-moon']];
const CM_TIPOS = { interno: { nombre: 'Personal interno', corto: 'Interno', color: '#15803d', fondo: '#f0fdf4', icono: 'fa-user' },
    externo: { nombre: 'Personal externo', corto: 'Externo', color: '#b45309', fondo: '#fffbeb', icono: 'fa-helmet-safety' },
    visita: { nombre: 'Visitas', corto: 'Visita', color: '#2563eb', fondo: '#eff6ff', icono: 'fa-user-tie' } };

const _cm = { pestana: 'planilla', fecha: _cmHoy(), dia: null, filtro: 'todos', q: '', viv: null, vq: '', vcat: '' };

const _CM_CSS = `<style>
    .cm-tabs { display:flex; gap:6px; flex-wrap:wrap; margin-bottom:12px; }
    .cm-tab { min-height:42px; padding:0 16px; border:1px solid #cbd5e1; border-radius:10px; background:#fff; color:#334155; font:inherit; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:8px; }
    .cm-tab.activo { background:#1b5e20; border-color:#1b5e20; color:#fff; }
    .cm-btn { min-height:38px; padding:0 12px; border:1px solid #cbd5e1; border-radius:8px; background:#fff; color:#334155; font:inherit; font-size:.85rem; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:6px; }
    .cm-btn:hover { border-color:#1b5e20; color:#1b5e20; }
    .cm-btn.primario { background:#1b5e20; border-color:#1b5e20; color:#fff; }
    .cm-btn.chico { min-height:30px; padding:0 9px; font-size:.78rem; }
    .cm-btn:disabled { opacity:.5; cursor:default; }
    .cm-chip { min-height:34px; padding:0 12px; border:1px solid #cbd5e1; border-radius:99px; background:#fff; color:#334155; font:inherit; font-size:.82rem; cursor:pointer; }
    .cm-chip.activo { background:#0f172a; border-color:#0f172a; color:#fff; }
    .cm-vacio { text-align:center; padding:32px 16px; color:#64748b; background:#fff; border:1px dashed #cbd5e1; border-radius:12px; }
    /* Planilla */
    .cm-dia { display:flex; align-items:center; gap:8px; flex-wrap:wrap; background:#fff; border:1px solid #e2e8f0; border-radius:14px; padding:10px 12px; margin-bottom:10px; }
    .cm-dia input[type=date] { min-height:42px; padding:0 10px; border:1px solid #cbd5e1; border-radius:10px; font:inherit; font-weight:700; }
    .cm-dia-nombre { font-weight:700; color:#0f172a; margin-right:auto; }
    .cm-totales { display:grid; grid-template-columns:repeat(4, 1fr); gap:8px; margin-bottom:10px; }
    .cm-total { background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:10px 12px; }
    .cm-total b { display:block; font-size:1.6rem; color:#0f172a; line-height:1.1; } .cm-total span { font-size:.8rem; color:#64748b; }
    .cm-total.suma { background:#1b5e20; border-color:#1b5e20; } .cm-total.suma b, .cm-total.suma span { color:#fff; }
    .cm-aviso { display:flex; gap:10px; align-items:center; flex-wrap:wrap; background:#fffbeb; border:1px solid #fde68a; color:#92400e; border-radius:12px; padding:10px 12px; margin-bottom:10px; font-size:.9rem; }
    .cm-barra { display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:10px; }
    .cm-barra input[type=search] { flex:1 1 220px; min-height:40px; padding:0 12px; border:1px solid #cbd5e1; border-radius:10px; font:inherit; }
    .cm-seccion { background:#fff; border:1px solid #e2e8f0; border-radius:14px; margin-bottom:12px; overflow:hidden; }
    .cm-sec-cab { display:grid; grid-template-columns:1fr repeat(3, 108px); gap:8px; align-items:center; padding:10px 12px; border-bottom:1px solid #e2e8f0; }
    .cm-sec-cab h3 { margin:0; font-size:1rem; display:flex; align-items:center; gap:8px; }
    .cm-sec-cab .cm-btn { justify-content:center; width:100%; }
    .cm-empresa { padding:6px 12px; background:#f8fafc; border-bottom:1px solid #f1f5f9; font-size:.8rem; font-weight:700; color:#475569; }
    .cm-fila { display:grid; grid-template-columns:1fr repeat(3, 108px); gap:8px; align-items:center; padding:8px 12px; border-bottom:1px solid #f1f5f9; }
    .cm-fila:last-child { border-bottom:none; }
    .cm-quien { min-width:0; display:flex; align-items:center; gap:8px; }
    .cm-quien b { display:block; color:#0f172a; font-size:.92rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .cm-quien small { display:block; color:#64748b; font-size:.74rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .cm-mas { border:none; background:none; color:#94a3b8; cursor:pointer; padding:6px; border-radius:6px; flex:none; }
    .cm-mas:hover { background:#f1f5f9; color:#334155; }
    .cm-toggle { min-height:44px; width:100%; border:2px solid #e2e8f0; border-radius:10px; background:#fff; color:#94a3b8; font:inherit; font-size:.82rem; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:6px; transition:all .12s; }
    .cm-toggle:hover { border-color:#86efac; }
    .cm-toggle.on { background:#16a34a; border-color:#16a34a; color:#fff; }
    .cm-toggle.raro { border-style:dashed; }
    .cm-toggle .cm-lbl { display:none; }
    .cm-paso { display:flex; align-items:center; height:44px; border:2px solid #e2e8f0; border-radius:10px; overflow:hidden; background:#fff; }
    .cm-paso.on { border-color:#16a34a; background:#f0fdf4; }
    .cm-paso button { width:32px; height:100%; border:none; background:transparent; font-size:1rem; cursor:pointer; color:#334155; }
    .cm-paso button:hover { background:#e2e8f0; }
    .cm-paso input { width:100%; min-width:0; border:none; text-align:center; font:inherit; font-weight:800; font-size:1rem; background:transparent; -moz-appearance:textfield; }
    .cm-paso input::-webkit-inner-spin-button { -webkit-appearance:none; }
    .cm-sec-pie { display:grid; grid-template-columns:1fr repeat(3, 108px); gap:8px; padding:8px 12px; background:#f8fafc; font-size:.82rem; color:#475569; }
    .cm-sec-pie span { text-align:center; font-weight:700; }
    .cm-nueva-visita { display:flex; gap:6px; flex-wrap:wrap; padding:10px 12px; background:#f8fafc; border-top:1px solid #e2e8f0; }
    .cm-nueva-visita input { flex:1 1 150px; min-height:40px; padding:0 10px; border:1px solid #cbd5e1; border-radius:8px; font:inherit; }
    .cm-guardado { position:fixed; right:16px; bottom:16px; z-index:900; background:#0f172a; color:#fff; border-radius:99px; padding:8px 14px; font-size:.82rem; opacity:0; transition:opacity .2s; pointer-events:none; }
    .cm-guardado.ver { opacity:.9; }
    @media (max-width: 720px) {
        .cm-totales { grid-template-columns:repeat(2, 1fr); }
        .cm-sec-cab, .cm-fila, .cm-sec-pie { grid-template-columns:repeat(3, 1fr); }
        .cm-sec-cab h3, .cm-quien, .cm-sec-pie > :first-child { grid-column:1 / -1; }
        .cm-toggle .cm-lbl { display:inline; }
    }
    /* Víveres */
    .cm-kpis { display:grid; grid-template-columns:repeat(auto-fit, minmax(160px, 1fr)); gap:8px; margin-bottom:10px; }
    .cm-prods { display:grid; grid-template-columns:repeat(auto-fill, minmax(210px, 1fr)); gap:8px; margin-bottom:14px; }
    .cm-prod { background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:10px 12px; display:flex; flex-direction:column; gap:4px; }
    .cm-prod.bajo { border-color:#fecaca; background:#fef2f2; }
    .cm-prod b { color:#0f172a; } .cm-prod small { color:#64748b; font-size:.74rem; }
    .cm-prod .cm-saldo { font-size:1.35rem; font-weight:800; color:#0f172a; }
    .cm-prod .cm-acc { display:flex; gap:6px; margin-top:auto; padding-top:4px; }
    .cm-registro { background:#fff; border:1px solid #e2e8f0; border-radius:12px; margin-bottom:8px; overflow:hidden; }
    .cm-registro-cab { display:flex; gap:8px; align-items:center; flex-wrap:wrap; padding:8px 12px; background:#f8fafc; font-size:.84rem; }
    .cm-registro-cab .t { font-weight:700; }
    .cm-registro-historial { padding:2px 12px 6px; font-size:.74rem; color:#0369a1; background:#f0f9ff; border-top:1px dashed #e0f2fe; }
    .cm-linea { display:grid; grid-template-columns:1fr 120px 110px 76px; gap:8px; align-items:center; padding:6px 12px; border-top:1px solid #f1f5f9; font-size:.86rem; }
    .cm-linea.anulado { color:#94a3b8; text-decoration:line-through; }
    .cm-linea .num { text-align:right; }
    .cm-linea > span:last-child { display:flex; gap:4px; justify-content:flex-end; }
    /* Modales */
    .cm-fondo { position:fixed; inset:0; z-index:15000; background:rgba(15,23,42,.55); display:flex; align-items:center; justify-content:center; padding:16px; }
    .cm-modal { background:#fff; border-radius:14px; width:min(680px, 100%); max-height:92vh; display:flex; flex-direction:column; box-shadow:0 24px 60px rgba(15,23,42,.35); }
    .cm-modal.ancho { width:min(860px, 100%); }
    .cm-modal-cab { padding:14px 18px; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; gap:8px; }
    .cm-modal-cab h3 { margin:0; font-size:1.05rem; }
    .cm-modal-cuerpo { padding:14px 18px; overflow:auto; display:grid; grid-template-columns:1fr 1fr; gap:10px 12px; }
    .cm-modal-cuerpo label { display:flex; flex-direction:column; gap:4px; font-size:.82rem; font-weight:600; color:#334155; }
    .cm-modal-cuerpo .ancho { grid-column:1 / -1; }
    .cm-modal-cuerpo input, .cm-modal-cuerpo select, .cm-modal-cuerpo textarea { min-height:42px; padding:6px 10px; border:1px solid #cbd5e1; border-radius:8px; font:inherit; font-size:.92rem; font-weight:400; }
    .cm-modal-cuerpo small { font-weight:400; color:#64748b; }
    .cm-modal-pie { padding:12px 18px; border-top:1px solid #e2e8f0; display:flex; justify-content:flex-end; align-items:center; gap:8px; flex-wrap:wrap; }
    .cm-error { grid-column:1 / -1; background:#fef2f2; color:#991b1b; border-radius:8px; padding:9px 12px; font-size:.86rem; display:none; }
    .cm-elegir { display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:8px; }
    .cm-elegir label { flex-direction:row !important; align-items:center; justify-content:center; gap:6px; min-height:46px; border:2px solid #e2e8f0; border-radius:10px; cursor:pointer; }
    .cm-elegir input { min-height:auto !important; }
    .cm-elegir label:has(input:checked) { border-color:#1b5e20; background:#f0fdf4; color:#14532d; }
    .cm-lineas { grid-column:1 / -1; border:1px solid #e2e8f0; border-radius:10px; overflow:hidden; }
    .cm-lineas-cab, .cm-lin { display:grid; gap:6px; align-items:center; padding:6px 8px; }
    .cm-lineas.compra .cm-lineas-cab, .cm-lineas.compra .cm-lin { grid-template-columns:2fr 1fr 1fr 1fr 34px; }
    .cm-lineas.salida .cm-lineas-cab, .cm-lineas.salida .cm-lin { grid-template-columns:2fr 1fr 1.2fr 34px; }
    .cm-lineas-cab { background:#f1f5f9; font-size:.72rem; font-weight:700; color:#475569; text-transform:uppercase; }
    .cm-lin { border-top:1px solid #f1f5f9; }
    .cm-lin input, .cm-lin select { min-height:38px !important; width:100%; }
    .cm-lin .cm-nuevo { grid-column:1 / -1; display:flex; gap:6px; align-items:center; font-size:.78rem; color:#92400e; background:#fffbeb; border-radius:8px; padding:4px 8px; }
    .cm-lin .cm-nuevo select { min-height:32px !important; width:auto; }
    .cm-lin .info { font-size:.78rem; color:#64748b; }
    .cm-lin .info.mal { color:#b91c1c; font-weight:700; }
    .cm-total-compra { grid-column:1 / -1; text-align:right; font-size:1.05rem; }
    @media (max-width: 560px) {
        .cm-modal-cuerpo { grid-template-columns:1fr; }
        .cm-lineas.compra .cm-lineas-cab, .cm-lineas.salida .cm-lineas-cab { display:none; }
        .cm-lineas.compra .cm-lin { grid-template-columns:1fr 1fr 34px; } .cm-lineas.compra .cm-lin > :first-child { grid-column:1 / -1; }
        .cm-lineas.salida .cm-lin { grid-template-columns:1fr 1fr 34px; } .cm-lineas.salida .cm-lin > :first-child { grid-column:1 / -1; }
    }
</style>`;

async function _cmApi(url, metodo = 'GET', datos) {
    const r = await fetch(url, {
        method: metodo, credentials: 'include',
        headers: datos ? { 'Content-Type': 'application/json' } : undefined,
        body: datos ? JSON.stringify(datos) : undefined
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.success === false) throw new Error(j.error || 'Error ' + r.status);
    return j.data;
}

function _cmAvisoGuardado(texto = 'Guardado') {
    let el = document.getElementById('cm-guardado');
    if (!el) { el = document.createElement('div'); el.id = 'cm-guardado'; el.className = 'cm-guardado'; document.body.appendChild(el); }
    el.innerHTML = `<i class="fas fa-check"></i> ${_cmEsc(texto)}`;
    el.classList.add('ver');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('ver'), 1200);
}

async function loadComedor(container, pestana) {
    if (pestana) _cm.pestana = pestana;
    container.innerHTML = _CM_CSS + `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <div><h2 style="margin:0"><i class="fas fa-utensils"></i> Comedor</h2>
                <small style="color:#64748b">Raciones del personal interno, externo y visitas; víveres de la cocina</small></div>
            </div>
            <div class="header-actions">
                <button type="button" class="btn-secondary" onclick="cmReporte()" title="Reporte en PDF o Excel para contabilidad"><i class="fas fa-file-pdf"></i> Reportes</button>
            </div>
        </div>
        <div class="app-content">
            <div class="cm-tabs" role="tablist">
                ${[['planilla', 'Planilla del día', 'fa-calendar-day'], ['viveres', 'Víveres', 'fa-basket-shopping'], ['comensales', 'Comensales', 'fa-users']]
                    .map(([k, t, i]) => `<button type="button" class="cm-tab" data-pestana="${k}" onclick="cmPestana('${k}')"><i class="fas ${i}"></i> ${t}</button>`).join('')}
            </div>
            <div id="cm-cuerpo"><div class="cm-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</div></div>
        </div>`;
    await cmPestana(_cm.pestana);
}

async function cmPestana(p) {
    _cm.pestana = p;
    document.querySelectorAll('.cm-tab').forEach(b => b.classList.toggle('activo', b.dataset.pestana === p));
    const el = document.getElementById('cm-cuerpo');
    if (!el) return;
    try {
        if (p === 'planilla') { _cm.dia = await _cmApi('/api/comedor/dia?fecha=' + _cm.fecha); _cmPintarPlanilla(); }
        else if (p === 'viveres') { _cm.viv = await _cmApi('/api/comedor/viveres'); _cmPintarViveres(); }
        else { _cm.comensales = await _cmApi('/api/comedor/comensales?todos=1'); _cmPintarComensales(); }
    } catch (e) {
        el.innerHTML = `<div class="cm-vacio">No se pudo cargar: ${_cmEsc(e.message)}</div>`;
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PLANILLA DEL DÍA
// ═══════════════════════════════════════════════════════════════════════════════
const _cmRacion = (id, comida) => { const r = _cm.dia.raciones.find(x => x.comensal_id === id && x.comida === comida); return r ? r.cantidad : 0; };
const _cmComeNormalmente = (c, comida) => String(c.comidas || '').split(',').includes(comida);

function _cmPintarPlanilla() {
    const el = document.getElementById('cm-cuerpo');
    if (!el || !_cm.dia) return;
    const d = _cm.dia;
    const editar = _cmPuedeEditar();
    const largo = new Date(d.fecha + 'T12:00:00Z').toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
    const nombreDia = largo.charAt(0).toUpperCase() + largo.slice(1);   // "Sábado, 24 de octubre"
    const vacio = d.totales.total === 0;
    el.innerHTML = `
        <div class="cm-dia">
            <button type="button" class="cm-btn" onclick="cmCambiarDia(-1)" aria-label="Día anterior"><i class="fas fa-chevron-left"></i></button>
            <input type="date" value="${d.fecha}" max="${_cmHoy()}" onchange="cmIrADia(this.value)" aria-label="Fecha">
            <button type="button" class="cm-btn" onclick="cmCambiarDia(1)" ${d.fecha >= _cmHoy() ? 'disabled' : ''} aria-label="Día siguiente"><i class="fas fa-chevron-right"></i></button>
            ${d.fecha !== _cmHoy() ? '<button type="button" class="cm-btn" onclick="cmIrADia(\'' + _cmHoy() + '\')">Hoy</button>' : ''}
            <span class="cm-dia-nombre">${nombreDia}${d.fecha === _cmHoy() ? ' · hoy' : ''}</span>
            ${editar && d.raciones_ayer ? `<button type="button" class="cm-btn" onclick="cmCopiarAyer()" title="Marca lo mismo que el día anterior, sin tocar lo ya marcado"><i class="fas fa-copy"></i> Copiar del día anterior</button>` : ''}
        </div>
        <div class="cm-totales" id="cm-totales"></div>
        ${editar && vacio && d.raciones_ayer ? `<div class="cm-aviso"><i class="fas fa-lightbulb"></i>
            <span>Este día está vacío. El día anterior se sirvieron <b>${d.raciones_ayer}</b> raciones: cópielas y corrija solo lo que cambió.</span>
            <button type="button" class="cm-btn primario" onclick="cmCopiarAyer()"><i class="fas fa-copy"></i> Copiar del día anterior</button></div>` : ''}
        ${!d.comensales.length ? `<div class="cm-vacio"><i class="fas fa-users" style="font-size:2rem;color:#cbd5e1"></i>
            <p>Todavía no hay comensales. Cargue primero al personal interno, externo y los grupos.</p>
            ${editar ? '<button type="button" class="cm-btn primario" onclick="cmComensal()"><i class="fas fa-plus"></i> Agregar comensal</button>' : ''}</div>` : `
        <div class="cm-barra">
            <input type="search" placeholder="Buscar persona, grupo o empresa…" value="${_cmEsc(_cm.q)}" oninput="cmBuscar(this.value)">
            ${[['todos', 'Todos'], ['interno', 'Internos'], ['externo', 'Externos'], ['visita', 'Visitas']].map(([k, t]) =>
                `<button type="button" class="cm-chip ${_cm.filtro === k ? 'activo' : ''}" onclick="cmFiltro('${k}')">${t}</button>`).join('')}
            ${editar ? '<button type="button" class="cm-btn" onclick="cmComensal()"><i class="fas fa-user-plus"></i> Agregar</button>' : ''}
        </div>
        <div id="cm-secciones"></div>`}`;
    _cmPintarTotales();
    _cmPintarSecciones();
}

function _cmPintarTotales() {
    const el = document.getElementById('cm-totales');
    if (!el) return;
    const t = _cm.dia.totales;
    el.innerHTML = CM_COMIDAS.map(([k, n, i]) => `<div class="cm-total"><b>${t.por_comida[k]}</b><span><i class="fas ${i}"></i> ${n}</span></div>`).join('') +
        `<div class="cm-total suma"><b>${t.total}</b><span>raciones · ${t.por_tipo.interno} int. · ${t.por_tipo.externo} ext. · ${t.por_tipo.visita} visitas</span></div>`;
}

function _cmPintarSecciones() {
    const el = document.getElementById('cm-secciones');
    if (!el) return;
    const q = _cm.q.trim().toLowerCase();
    const editar = _cmPuedeEditar();
    const lista = _cm.dia.comensales.filter(c => (_cm.filtro === 'todos' || c.tipo === _cm.filtro) &&
        (!q || [c.nombre, c.empresa, c.cargo].some(v => String(v || '').toLowerCase().includes(q))));
    el.innerHTML = ['interno', 'externo', 'visita'].filter(t => _cm.filtro === 'todos' || _cm.filtro === t).map(tipo => {
        const T = CM_TIPOS[tipo];
        const del = lista.filter(c => c.tipo === tipo);
        if (!del.length && tipo !== 'visita') return '';
        let filas = '', empresaAnterior = null;
        del.forEach(c => {
            if (tipo === 'externo' && (c.empresa || '') !== empresaAnterior) {
                empresaAnterior = c.empresa || '';
                filas += `<div class="cm-empresa"><i class="fas fa-building"></i> ${_cmEsc(c.empresa || 'Sin empresa')}</div>`;
            }
            filas += _cmFilaHtml(c, editar);
        });
        const sub = (comida) => del.reduce((s, c) => s + _cmRacion(c.id, comida), 0);
        return `<div class="cm-seccion" data-tipo="${tipo}">
            <div class="cm-sec-cab" style="background:${T.fondo}">
                <h3 style="color:${T.color}"><i class="fas ${T.icono}"></i> ${T.nombre} <small style="color:#64748b;font-weight:400">(${del.length})</small></h3>
                ${CM_COMIDAS.map(([k, n]) => editar && del.length
                    ? `<button type="button" class="cm-btn chico" onclick="cmTodos('${tipo}','${k}')" title="Marcar (o quitar) a todos los de esta sección">${del.every(c => _cmRacion(c.id, k) > 0) ? 'Quitar' : 'Todos'} · ${n.slice(0, 3)}.</button>`
                    : `<span style="text-align:center;font-size:.78rem;color:#64748b;font-weight:700">${n}</span>`).join('')}
            </div>
            ${filas || '<div class="cm-vacio" style="border:none;border-radius:0;padding:16px">No hay visitas en estos días.</div>'}
            ${del.length ? `<div class="cm-sec-pie"><span style="text-align:left">Subtotal</span>${CM_COMIDAS.map(([k]) => `<span>${sub(k)}</span>`).join('')}</div>` : ''}
            ${tipo === 'visita' && editar ? `<div class="cm-nueva-visita">
                <input type="text" id="cm-v-nombre" placeholder="Nombre de la visita" maxlength="150" onkeydown="if(event.key==='Enter')cmAgregarVisita()">
                <input type="text" id="cm-v-empresa" placeholder="De dónde viene (empresa, institución)" maxlength="150" onkeydown="if(event.key==='Enter')cmAgregarVisita()">
                <input type="text" id="cm-v-motivo" placeholder="Motivo (opcional)" maxlength="120" onkeydown="if(event.key==='Enter')cmAgregarVisita()">
                <button type="button" class="cm-btn primario" onclick="cmAgregarVisita()"><i class="fas fa-plus"></i> Agregar visita</button>
            </div>` : ''}
        </div>`;
    }).join('') || `<div class="cm-vacio">Nadie coincide con la búsqueda.</div>`;
}

function _cmFilaHtml(c, editar) {
    const meta = [c.es_grupo ? `Grupo de ${c.personas}` : null, c.cargo, c.tipo === 'visita' ? c.empresa : null].filter(Boolean).map(_cmEsc).join(' · ');
    const celdas = CM_COMIDAS.map(([k, n, i]) => {
        const v = _cmRacion(c.id, k);
        const raro = !_cmComeNormalmente(c, k);
        if (c.es_grupo) {
            return `<div class="cm-paso ${v ? 'on' : ''}" title="${n}: cuántos comieron">
                <button type="button" ${editar ? `onclick="cmPaso(${c.id},'${k}',-1)"` : 'disabled'} aria-label="Uno menos">−</button>
                <input type="number" min="0" max="1000" value="${v || ''}" placeholder="—" ${editar ? `onchange="cmPonerCantidad(${c.id},'${k}',this.value)"` : 'readonly'} aria-label="${n}">
                <button type="button" ${editar ? `onclick="cmPaso(${c.id},'${k}',1)"` : 'disabled'} aria-label="Uno más (el primero marca el grupo completo)">+</button>
            </div>`;
        }
        return `<button type="button" class="cm-toggle ${v ? 'on' : ''} ${raro && !v ? 'raro' : ''}" ${editar ? `onclick="cmToggle(${c.id},'${k}')"` : 'disabled'}
            aria-pressed="${!!v}" title="${n}${raro ? ' (normalmente no la come)' : ''}"><i class="fas ${v ? 'fa-check' : i}"></i><span class="cm-lbl">${n}</span></button>`;
    }).join('');
    return `<div class="cm-fila" data-id="${c.id}" style="${c.activo ? '' : 'opacity:.6'}">
        <div class="cm-quien">${editar ? `<button type="button" class="cm-mas" onclick="cmComensal(${c.id})" title="Editar"><i class="fas fa-pen"></i></button>` : ''}
            <span style="min-width:0"><b>${_cmEsc(c.nombre)}</b>${meta ? `<small>${meta}</small>` : ''}</span></div>
        ${celdas}
    </div>`;
}

/** Cambia una ración en pantalla al instante y la guarda; si falla, vuelve atrás */
async function _cmGuardarRacion(id, comida, cantidad) {
    const d = _cm.dia;
    const antes = _cmRacion(id, comida);
    const i = d.raciones.findIndex(x => x.comensal_id === id && x.comida === comida);
    if (cantidad > 0) { if (i >= 0) d.raciones[i].cantidad = cantidad; else d.raciones.push({ comensal_id: id, comida, cantidad }); }
    else if (i >= 0) d.raciones.splice(i, 1);
    _cmPintarSecciones();
    try {
        const r = await _cmApi('/api/comedor/racion', 'PUT', { fecha: d.fecha, comida, comensal_id: id, cantidad });
        if (_cm.dia === d) { d.totales = r.totales; _cmPintarTotales(); }
        _cmAvisoGuardado();
    } catch (e) {
        const j = d.raciones.findIndex(x => x.comensal_id === id && x.comida === comida);
        if (antes > 0) { if (j >= 0) d.raciones[j].cantidad = antes; else d.raciones.push({ comensal_id: id, comida, cantidad: antes }); }
        else if (j >= 0) d.raciones.splice(j, 1);
        _cmPintarSecciones();
        if (window.showToast) window.showToast('No se guardó: ' + e.message, 'error'); else alert(e.message);
    }
}

function cmToggle(id, comida) { _cmGuardarRacion(id, comida, _cmRacion(id, comida) ? 0 : 1); }

/** − / + de un grupo: desde vacío, el + marca el grupo completo */
function cmPaso(id, comida, delta) {
    const c = _cm.dia.comensales.find(x => x.id === id);
    const v = _cmRacion(id, comida);
    const nuevo = delta > 0 && !v ? c.personas : Math.max(0, v + delta);
    if (nuevo !== v) _cmGuardarRacion(id, comida, nuevo);
}

function cmPonerCantidad(id, comida, valor) {
    const n = Math.max(0, Math.min(1000, parseInt(valor, 10) || 0));
    if (n !== _cmRacion(id, comida)) _cmGuardarRacion(id, comida, n);
}

/** "Todos" de una sección: marca a los que comen esa comida normalmente; si ya están todos, los quita */
async function cmTodos(tipo, comida) {
    const del = _cm.dia.comensales.filter(c => c.tipo === tipo && c.activo);
    const todosMarcados = del.every(c => _cmRacion(c.id, comida) > 0);
    const marcas = del.filter(c => todosMarcados || (!_cmRacion(c.id, comida) && _cmComeNormalmente(c, comida)))
        .map(c => ({ comensal_id: c.id, comida, cantidad: todosMarcados ? 0 : (c.es_grupo ? c.personas : 1) }));
    if (!marcas.length) { if (window.showToast) window.showToast('Nadie más de esta sección come normalmente esa comida', 'info'); return; }
    try {
        await _cmApi('/api/comedor/raciones', 'POST', { fecha: _cm.dia.fecha, marcas });
        _cm.dia = await _cmApi('/api/comedor/dia?fecha=' + _cm.dia.fecha);
        _cmPintarPlanilla();
        _cmAvisoGuardado(todosMarcados ? 'Quitados' : `${marcas.length} marcados`);
    } catch (e) { if (window.showToast) window.showToast(e.message, 'error'); }
}

async function cmCopiarAyer() {
    try {
        const r = await _cmApi('/api/comedor/dia/copiar', 'POST', { fecha: _cm.dia.fecha });
        _cm.dia = await _cmApi('/api/comedor/dia?fecha=' + _cm.dia.fecha);
        _cmPintarPlanilla();
        if (window.showToast) window.showToast(r.hechas ? `Copiado: ${r.hechas} marca(s) del día anterior. Corrija lo que cambió.` : 'Ya estaba todo marcado como el día anterior', 'success');
    } catch (e) { if (window.showToast) window.showToast(e.message, 'error'); }
}

async function cmIrADia(f) {
    if (!f) return;
    _cm.fecha = f > _cmHoy() ? _cmHoy() : f;
    _cm.dia = await _cmApi('/api/comedor/dia?fecha=' + _cm.fecha);
    _cmPintarPlanilla();
}
function cmCambiarDia(n) { cmIrADia(_cmMover(_cm.fecha, n)); }
let _cmTimer = null;
function cmBuscar(v) { _cm.q = v || ''; clearTimeout(_cmTimer); _cmTimer = setTimeout(_cmPintarSecciones, 150); }
function cmFiltro(f) { _cm.filtro = f; _cmPintarPlanilla(); }

/** Visita en una línea: nombre y de dónde; queda en la planilla para marcar lo que comió */
async function cmAgregarVisita() {
    const nombre = (document.getElementById('cm-v-nombre') || {}).value || '';
    if (!nombre.trim()) { document.getElementById('cm-v-nombre').focus(); return; }
    try {
        await _cmApi('/api/comedor/comensales', 'POST', {
            nombre: nombre.trim(), tipo: 'visita', empresa: document.getElementById('cm-v-empresa').value.trim(),
            cargo: document.getElementById('cm-v-motivo').value.trim(), comidas: 'almuerzo'
        });
        _cm.dia = await _cmApi('/api/comedor/dia?fecha=' + _cm.dia.fecha);
        _cmPintarPlanilla();
        if (window.showToast) window.showToast(`Visita agregada: ${nombre.trim()}. Marque lo que comió.`, 'success');
    } catch (e) { if (window.showToast) window.showToast(e.message, 'error'); }
}

// ═══════════════════════════════════════════════════════════════════════════════
// COMENSALES
// ═══════════════════════════════════════════════════════════════════════════════
function _cmPintarComensales() {
    const el = document.getElementById('cm-cuerpo');
    if (!el) return;
    const editar = _cmPuedeEditar();
    const lista = _cm.comensales || [];
    el.innerHTML = `${editar ? `<p style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="cm-btn primario" onclick="cmComensal(null,'interno')"><i class="fas fa-user"></i> Personal interno</button>
            <button type="button" class="cm-btn primario" onclick="cmComensal(null,'externo')"><i class="fas fa-helmet-safety"></i> Personal externo</button>
            <button type="button" class="cm-btn primario" onclick="cmComensal(null,'interno',true)"><i class="fas fa-people-group"></i> Grupo</button>
            <button type="button" class="cm-btn primario" onclick="cmComensal(null,'visita')"><i class="fas fa-user-tie"></i> Visita</button></p>` : ''}
        ${!lista.length ? '<div class="cm-vacio">Todavía no hay comensales cargados.</div>' : ['interno', 'externo', 'visita'].map(tipo => {
            const del = lista.filter(c => c.tipo === tipo);
            if (!del.length) return '';
            const T = CM_TIPOS[tipo];
            return `<div class="cm-seccion"><div class="cm-sec-cab" style="background:${T.fondo};grid-template-columns:1fr"><h3 style="color:${T.color}"><i class="fas ${T.icono}"></i> ${T.nombre} (${del.length})</h3></div>
                ${del.map(c => `<div class="cm-fila" style="grid-template-columns:1fr auto;${c.activo ? '' : 'opacity:.55'}">
                    <div class="cm-quien"><span style="min-width:0"><b>${_cmEsc(c.nombre)}${c.activo ? '' : ' (inactivo)'}</b>
                        <small>${[c.es_grupo ? `Grupo de ${c.personas}` : null, c.empresa, c.cargo, 'Come: ' + String(c.comidas || '').split(',').join(', ')].filter(Boolean).map(_cmEsc).join(' · ')}</small></span></div>
                    ${editar ? `<button type="button" class="cm-btn chico" onclick="cmComensal(${c.id})"><i class="fas fa-pen"></i> Editar</button>` : ''}
                </div>`).join('')}</div>`;
        }).join('')}`;
}

/** Alta o edición de un comensal */
async function cmComensal(id, tipoInicial = 'interno', grupoInicial = false) {
    let c = null;
    if (id) {
        const lista = (_cm.dia && _cm.dia.comensales) || _cm.comensales || [];
        c = lista.find(x => x.id === id) || (await _cmApi('/api/comedor/comensales?todos=1')).find(x => x.id === id);
    }
    const v = (k, def = '') => _cmEsc(c && c[k] != null ? c[k] : def);
    const tipo = c ? c.tipo : tipoInicial;
    const grupo = c ? c.es_grupo : grupoInicial;
    const comidas = String(c ? c.comidas : 'desayuno,almuerzo,cena').split(',');
    const fondo = _cmModal(c ? `Editar ${_cmEsc(c.nombre)}` : 'Agregar comensal', `
        <div class="ancho"><span style="font-size:.82rem;font-weight:600;color:#334155">¿Quién es?</span>
            <div class="cm-elegir" style="margin-top:4px">${Object.entries(CM_TIPOS).map(([k, T]) =>
                `<label><input type="radio" name="tipo" value="${k}" ${tipo === k ? 'checked' : ''}> <i class="fas ${T.icono}" style="color:${T.color}"></i> ${T.corto}</label>`).join('')}</div></div>
        <label class="ancho" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="es_grupo" ${grupo ? 'checked' : ''} style="min-height:auto"> Es un grupo (cuadrilla, equipo de cosecha…): se marca cuántos comieron</label>
        <label class="ancho"><span data-etq="nombre">${grupo ? 'Nombre del grupo' : 'Nombre completo'}</span><input type="text" name="nombre" value="${v('nombre')}" maxlength="150" required></label>
        <label data-solo="grupo" ${grupo ? '' : 'hidden'}>¿Cuántos son?<input type="number" name="personas" min="1" max="500" value="${v('personas', 1)}"></label>
        <label data-solo="empresa"><span data-etq="empresa">${tipo === 'visita' ? 'De dónde viene' : 'Empresa'} ${tipo === 'interno' ? '<small>opcional</small>' : ''}</span>
            <input type="text" name="empresa" value="${v('empresa')}" maxlength="150" placeholder="${tipo === 'externo' ? 'A quién se le cobra' : ''}"></label>
        <label><span data-etq="cargo">${tipo === 'visita' ? 'Motivo de la visita' : 'Cargo o trabajo'}</span> <input type="text" name="cargo" value="${v('cargo')}" maxlength="120"></label>
        <label>C.I. <small>opcional</small><input type="text" name="ci" value="${v('ci')}" maxlength="30"></label>
        <div class="ancho"><span style="font-size:.82rem;font-weight:600;color:#334155">Comidas que hace normalmente <small style="font-weight:400;color:#64748b">(las que marca el botón "Todos")</small></span>
            <div class="cm-elegir" style="margin-top:4px">${CM_COMIDAS.map(([k, n, i]) =>
                `<label><input type="checkbox" name="comidas" value="${k}" ${comidas.includes(k) ? 'checked' : ''}> <i class="fas ${i}"></i> ${n}</label>`).join('')}</div></div>
        ${c ? `<label class="ancho" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="activo" ${c.activo ? 'checked' : ''} style="min-height:auto">
            ${c.tipo === 'visita' ? 'Sigue de visita (destildar cuando se vaya)' : 'Sigue comiendo aquí (destildar si ya no trabaja)'}</label>` : ''}`,
        async (f) => {
            const datos = {
                nombre: f.nombre.value, tipo: f.querySelector('[name=tipo]:checked').value, es_grupo: f.es_grupo.checked,
                personas: f.personas.value, empresa: f.empresa.value, cargo: f.cargo.value, ci: f.ci.value,
                comidas: [...f.querySelectorAll('[name=comidas]:checked')].map(x => x.value),
                activo: c ? f.activo.checked : true
            };
            await _cmApi(c ? `/api/comedor/comensales/${c.id}` : '/api/comedor/comensales', c ? 'PUT' : 'POST', datos);
            await cmPestana(_cm.pestana);
            return c ? 'Cambios guardados' : `${datos.nombre} agregado`;
        });
    // Las etiquetas cambian con el tipo y si es grupo
    const f = fondo.querySelector('form');
    const ajustar = () => {
        const t = f.querySelector('[name=tipo]:checked').value;
        const g = f.es_grupo.checked;
        fondo.querySelector('[data-etq=nombre]').textContent = g ? 'Nombre del grupo' : 'Nombre completo';
        fondo.querySelector('[data-solo=grupo]').hidden = !g;
        fondo.querySelector('[data-etq=empresa]').innerHTML = t === 'visita' ? 'De dónde viene' : (t === 'externo' ? 'Empresa <small>a quién se le cobra</small>' : 'Empresa <small>opcional</small>');
        fondo.querySelector('[data-etq=cargo]').textContent = t === 'visita' ? 'Motivo de la visita' : 'Cargo o trabajo';
    };
    f.addEventListener('change', ajustar);
}

// ═══════════════════════════════════════════════════════════════════════════════
// VÍVERES
// ═══════════════════════════════════════════════════════════════════════════════
function _cmPintarViveres() {
    const el = document.getElementById('cm-cuerpo');
    if (!el || !_cm.viv) return;
    const v = _cm.viv;
    const editar = _cmPuedeEditar();
    const mes = _cmHoy().slice(0, 7);
    const delMes = v.movimientos.filter(m => !m.anulado && m.fecha.startsWith(mes));
    const comprasMes = delMes.filter(m => m.tipo === 'ingreso').reduce((s, m) => s + (m.precio_unitario || 0) * m.cantidad, 0);
    const bajos = v.productos.filter(p => p.activo && p.minimo != null && p.saldo < p.minimo);
    const q = _cm.vq.trim().toLowerCase();
    const prods = v.productos.filter(p => p.activo && (!_cm.vcat || p.categoria === _cm.vcat) && (!q || p.nombre.toLowerCase().includes(q)));
    const categorias = [...new Set(v.productos.filter(p => p.activo).map(p => p.categoria))];
    el.innerHTML = `
        ${editar ? `<p style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="cm-btn primario" onclick="cmCompra()"><i class="fas fa-cart-shopping"></i> Registrar compra</button>
            <button type="button" class="cm-btn primario" onclick="cmSalida()" ${v.productos.some(p => p.saldo > 0) ? '' : 'disabled title="Primero registre una compra"'}><i class="fas fa-kitchen-set"></i> Salida a la cocina</button>
            <button type="button" class="cm-btn" onclick="cmProducto()"><i class="fas fa-plus"></i> Nuevo producto</button></p>` : ''}
        <div class="cm-kpis">
            <div class="cm-total"><b>${v.productos.filter(p => p.activo && p.saldo > 0).length}</b><span>productos con stock</span></div>
            <div class="cm-total" style="${bajos.length ? 'border-color:#fecaca;background:#fef2f2' : ''}"><b style="${bajos.length ? 'color:#b91c1c' : ''}">${bajos.length}</b><span>por debajo del mínimo</span></div>
            <div class="cm-total"><b>Bs ${_cmNum(comprasMes)}</b><span>compras de este mes</span></div>
        </div>
        ${v.productos.length ? `<div class="cm-barra">
            <input type="search" placeholder="Buscar producto…" value="${_cmEsc(_cm.vq)}" oninput="_cm.vq=this.value;clearTimeout(_cmTimer);_cmTimer=setTimeout(_cmPintarViveres,150)">
            <button type="button" class="cm-chip ${!_cm.vcat ? 'activo' : ''}" onclick="_cm.vcat='';_cmPintarViveres()">Todos</button>
            ${categorias.map(cat => `<button type="button" class="cm-chip ${_cm.vcat === cat ? 'activo' : ''}" onclick="_cm.vcat='${_cmEsc(cat)}';_cmPintarViveres()">${_cmEsc(cat)}</button>`).join('')}
        </div>
        <div class="cm-prods">${prods.map(p => {
            const bajo = p.minimo != null && p.saldo < p.minimo;
            return `<div class="cm-prod ${bajo ? 'bajo' : ''}">
                <b>${_cmEsc(p.nombre)}</b><small>${_cmEsc(p.categoria)}${p.costo_promedio != null ? ` · Bs ${_cmNum(p.costo_promedio)}/${_cmEsc(p.unidad)}` : ''}</small>
                <span class="cm-saldo" style="${bajo ? 'color:#b91c1c' : ''}">${_cmNum(p.saldo, 3)} <small>${_cmEsc(p.unidad)}</small></span>
                ${bajo ? `<small style="color:#b91c1c;font-weight:700">Por debajo del mínimo (${_cmNum(p.minimo, 3)})</small>` : p.ultima_compra ? `<small>Última compra: ${_cmFecha(p.ultima_compra)}</small>` : ''}
                ${editar ? `<div class="cm-acc"><button type="button" class="cm-btn chico" onclick="cmAjuste(${p.id})" title="Contar lo que hay y corregir"><i class="fas fa-scale-balanced"></i> Contar</button>
                    <button type="button" class="cm-btn chico" onclick="cmProducto(${p.id})"><i class="fas fa-pen"></i></button></div>` : ''}
            </div>`;
        }).join('') || '<div class="cm-vacio" style="grid-column:1/-1">Nada coincide.</div>'}</div>` : `<div class="cm-vacio"><i class="fas fa-basket-shopping" style="font-size:2rem;color:#cbd5e1"></i>
            <p>Todavía no hay víveres. Empiece registrando una compra: los productos se crean solos.</p></div>`}
        <h3 style="margin:8px 0 8px;font-size:1rem">Movimientos de los últimos 60 días</h3>
        ${_cmRegistrosHtml(v.movimientos, editar)}`;
}

function _cmRegistrosHtml(movs, editar) {
    if (!movs.length) return '<div class="cm-vacio">Sin movimientos.</div>';
    const admin = _cmEsAdmin();
    const grupos = [];
    movs.forEach(m => { let g = grupos.find(x => x.registro === m.registro); if (!g) grupos.push(g = { registro: m.registro, m: [] }); g.m.push(m); });
    return grupos.map(g => {
        const p = g.m[0];
        const total = g.m.filter(x => !x.anulado).reduce((s, x) => s + (x.precio_unitario || 0) * x.cantidad, 0);
        const etq = { ingreso: ['Compra', '#166534', 'fa-cart-shopping'], salida: ['Salida a la cocina', '#b45309', 'fa-kitchen-set'], ajuste: ['Ajuste por conteo', '#3730a3', 'fa-scale-balanced'] }[p.tipo];
        return `<div class="cm-registro">
            <div class="cm-registro-cab"><span class="t" style="color:${etq[1]}"><i class="fas ${etq[2]}"></i> ${etq[0]}</span>
                <span>${_cmFecha(p.fecha)}</span>${p.proveedor ? `<span>· ${_cmEsc(p.proveedor)}</span>` : ''}${p.factura ? `<span>· Factura ${_cmEsc(p.factura)}</span>` : ''}
                ${p.tipo === 'ingreso' && total ? `<span style="margin-left:auto;font-weight:700">Bs ${_cmNum(total)}</span>` : ''}
                <small style="color:#64748b;${p.tipo === 'ingreso' && total ? '' : 'margin-left:auto'}">${_cmEsc(g.registro)} · ${_cmEsc(p.creado_por || '')}</small></div>
            ${admin ? `<div class="cm-registro-historial"><i class="fas fa-user-shield"></i> Cargado por ${_cmEsc(p.creado_por || '—')} el ${_cmFechaHora(p.created_at)}
                ${p.editado_por ? ` · Editado por ${_cmEsc(p.editado_por)} el ${_cmFechaHora(p.editado_en)}` : ''}</div>` : ''}
            ${g.m.map(m => `<div class="cm-linea ${m.anulado ? 'anulado' : ''}" title="${m.anulado ? 'Anulado: ' + _cmEsc(m.motivo_anulacion || '') : _cmEsc(m.observaciones || '')}">
                <span>${_cmEsc(m.producto)}</span>
                <span class="num">${m.tipo === 'salida' || m.cantidad < 0 ? '−' : '+'}${_cmNum(Math.abs(m.cantidad), 3)} ${_cmEsc(m.unidad)}</span>
                <span class="num">${m.precio_unitario != null ? 'Bs ' + _cmNum(m.precio_unitario * m.cantidad) : ''}</span>
                <span>${admin && m.tipo === 'ingreso' && !m.anulado ? `<button type="button" class="cm-btn chico" onclick="cmEditarCompra(${m.id})" title="Editar"><i class="fas fa-pen"></i></button>` : ''}
                    ${editar && !m.anulado ? `<button type="button" class="cm-btn chico" onclick="cmAnular(${m.id})" title="Anular"><i class="fas fa-ban"></i></button>` : ''}</span>
            </div>`).join('')}
        </div>`;
    }).join('');
}

/**
 * Una línea a medio llenar (producto sin cantidad, o cantidad sin producto) no se
 * descarta en silencio: se avisa cuál es, para que no falte nada en la compra o salida.
 */
function _cmRevisarLineas(f, campos) {
    [...f.querySelectorAll('.cm-lin')].forEach((l, i) => {
        const [prod, cant] = campos.map(s => String((l.querySelector(s) || {}).value || '').trim());
        const precio = String((l.querySelector('[data-pr]') || {}).value || '').trim();
        if ((prod || cant || precio) && !(prod && cant)) {
            l.querySelector(prod ? campos[1] : campos[0]).focus();
            throw new Error(`Línea ${i + 1}: ${prod ? 'falta la cantidad' : 'falta el producto'} (o borre la línea con la ×)`);
        }
    });
}

/** Compra: como una boleta, varias líneas; un producto nuevo se crea al escribirlo */
function cmCompra() {
    const v = _cm.viv;
    const nombres = v.productos.map(p => p.nombre);
    const modal = _cmModal('<i class="fas fa-cart-shopping"></i> Registrar compra de víveres', `
        <label>Fecha<input type="date" name="fecha" value="${_cmHoy()}" max="${_cmHoy()}" required></label>
        <label>Dónde se compró<input type="text" name="proveedor" list="cm-dl-prov" maxlength="150" required placeholder="Ej.: Mercado Abasto, Hipermaxi"></label>
        <label>N° de factura o recibo <small>opcional</small><input type="text" name="factura" maxlength="60"></label>
        <label>Observaciones <small>opcional</small><input type="text" name="observaciones" maxlength="300"></label>
        <div class="cm-lineas compra"><div class="cm-lineas-cab"><span>Producto</span><span>Cantidad</span><span>Precio unitario (Bs)</span><span>Subtotal</span><span></span></div>
            <div data-lineas></div></div>
        <div class="ancho" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <button type="button" class="cm-btn" data-agregar><i class="fas fa-plus"></i> Otro producto</button>
            <span class="cm-total-compra">Total: <b data-total>Bs 0</b></span></div>
        <datalist id="cm-dl-prov">${v.proveedores.map(x => `<option value="${_cmEsc(x)}">`).join('')}</datalist>
        <datalist id="cm-dl-prod">${nombres.map(x => `<option value="${_cmEsc(x)}">`).join('')}</datalist>`,
        async (f) => {
            _cmRevisarLineas(f, ['[data-p]', '[data-q]']);
            const lineas = [...f.querySelectorAll('.cm-lin')].map(l => {
                const nombre = l.querySelector('[data-p]').value.trim();
                const p = v.productos.find(x => x.nombre.toLowerCase() === nombre.toLowerCase());
                return { producto_id: p ? p.id : null, producto_nombre: p ? null : nombre, unidad: (l.querySelector('[data-u]') || {}).value,
                    categoria: (l.querySelector('[data-c]') || {}).value, cantidad: l.querySelector('[data-q]').value, precio_unitario: l.querySelector('[data-pr]').value };
            }).filter(l => (l.producto_id || l.producto_nombre) && l.cantidad);
            const r = await _cmApi('/api/comedor/viveres/compra', 'POST', { fecha: f.fecha.value, proveedor: f.proveedor.value, factura: f.factura.value, observaciones: f.observaciones.value, lineas });
            await cmPestana('viveres');
            return `Compra registrada (${r.lineas} producto(s))`;
        }, { ancho: true, boton: 'Guardar compra' });
    const cont = modal.querySelector('[data-lineas]');
    const total = () => {
        const t = [...cont.querySelectorAll('.cm-lin')].reduce((s, l) => s + (parseFloat(l.querySelector('[data-q]').value) || 0) * (parseFloat(l.querySelector('[data-pr]').value) || 0), 0);
        modal.querySelector('[data-total]').textContent = 'Bs ' + _cmNum(t);
    };
    const linea = () => {
        const l = document.createElement('div');
        l.className = 'cm-lin';
        l.innerHTML = `<input type="text" data-p list="cm-dl-prod" placeholder="Producto (escriba para buscar o crear)" maxlength="120">
            <input type="number" data-q min="0" step="0.001" inputmode="decimal" placeholder="0">
            <input type="number" data-pr min="0" step="0.01" inputmode="decimal" placeholder="0,00">
            <span data-st class="info">—</span>
            <button type="button" class="cm-btn chico" data-quitar aria-label="Quitar"><i class="fas fa-times"></i></button>`;
        cont.appendChild(l);
        const nuevo = () => {
            const nombre = l.querySelector('[data-p]').value.trim();
            const existe = v.productos.find(x => x.nombre.toLowerCase() === nombre.toLowerCase());
            let caja = l.querySelector('.cm-nuevo');
            if (nombre && !existe) {
                if (!caja) {
                    caja = document.createElement('div'); caja.className = 'cm-nuevo';
                    caja.innerHTML = `<i class="fas fa-star"></i> Producto nuevo · unidad
                        <select data-u>${v.unidades.map(u => `<option ${u === 'kg' ? 'selected' : ''}>${u}</option>`).join('')}</select> · categoría
                        <select data-c>${v.categorias.map(c => `<option ${c === 'abarrotes' ? 'selected' : ''}>${c}</option>`).join('')}</select>`;
                    l.appendChild(caja);
                }
            } else if (caja) caja.remove();
            const unidad = existe ? existe.unidad : null;
            l.querySelector('[data-q]').placeholder = unidad ? `0 ${unidad}` : '0';
        };
        l.querySelector('[data-p]').addEventListener('change', nuevo);
        l.addEventListener('input', () => {
            const st = (parseFloat(l.querySelector('[data-q]').value) || 0) * (parseFloat(l.querySelector('[data-pr]').value) || 0);
            l.querySelector('[data-st]').textContent = st ? 'Bs ' + _cmNum(st) : '—';
            total();
        });
        // Enter en el precio agrega otra línea
        l.querySelector('[data-pr]').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); linea().querySelector('[data-p]').focus(); } });
        l.querySelector('[data-quitar]').onclick = () => { if (cont.children.length > 1) { l.remove(); total(); } };
        return l;
    };
    modal.querySelector('[data-agregar]').onclick = () => linea().querySelector('[data-p]').focus();
    linea(); linea(); linea();
}

/** Salida a la cocina: varias líneas; los productos más usados en botones */
function cmSalida() {
    const v = _cm.viv;
    const conStock = v.productos.filter(p => p.activo && p.saldo > 0);
    const frecuentes = [...conStock].sort((a, b) => b.salidas_30d - a.salidas_30d).slice(0, 10);
    const modal = _cmModal('<i class="fas fa-kitchen-set"></i> Salida de víveres a la cocina', `
        <label>Fecha<input type="date" name="fecha" value="${_cmHoy()}" max="${_cmHoy()}" required></label>
        <label>Para qué <small>opcional</small><input type="text" name="observaciones" maxlength="300" placeholder="Ej.: almuerzo y cena del día"></label>
        ${frecuentes.length ? `<div class="ancho"><span style="font-size:.82rem;font-weight:600;color:#334155">Toque para agregar</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">${frecuentes.map(p => `<button type="button" class="cm-chip" data-rapido="${p.id}">${_cmEsc(p.nombre)}</button>`).join('')}</div></div>` : ''}
        <div class="cm-lineas salida"><div class="cm-lineas-cab"><span>Producto</span><span>Cantidad</span><span>En bodega</span><span></span></div><div data-lineas></div></div>
        <div class="ancho"><button type="button" class="cm-btn" data-agregar><i class="fas fa-plus"></i> Otro producto</button></div>`,
        async (f) => {
            _cmRevisarLineas(f, ['[data-p]', '[data-q]']);
            const lineas = [...f.querySelectorAll('.cm-lin')].map(l => ({ producto_id: l.querySelector('[data-p]').value, cantidad: l.querySelector('[data-q]').value }))
                .filter(l => l.producto_id && l.cantidad);
            const r = await _cmApi('/api/comedor/viveres/salida', 'POST', { fecha: f.fecha.value, observaciones: f.observaciones.value, lineas });
            await cmPestana('viveres');
            return `Salida registrada (${r.lineas} producto(s))`;
        }, { ancho: true, boton: 'Guardar salida' });
    const cont = modal.querySelector('[data-lineas]');
    const revisar = (l) => {
        const p = conStock.find(x => String(x.id) === l.querySelector('[data-p]').value);
        const q = parseFloat(l.querySelector('[data-q]').value) || 0;
        const info = l.querySelector('[data-info]');
        if (!p) { info.textContent = '—'; info.classList.remove('mal'); return; }
        const mal = q > p.saldo + 0.0005;
        info.textContent = mal ? `Solo hay ${_cmNum(p.saldo, 3)} ${p.unidad}` : `Hay ${_cmNum(p.saldo, 3)} ${p.unidad}${q ? ` · quedan ${_cmNum(p.saldo - q, 3)}` : ''}`;
        info.classList.toggle('mal', mal);
    };
    const linea = (productoId) => {
        const l = document.createElement('div');
        l.className = 'cm-lin';
        l.innerHTML = `<select data-p><option value="">— Producto —</option>${conStock.map(p => `<option value="${p.id}">${_cmEsc(p.nombre)} (${_cmEsc(p.unidad)})</option>`).join('')}</select>
            <input type="number" data-q min="0" step="0.001" inputmode="decimal" placeholder="0">
            <span class="info" data-info>—</span>
            <button type="button" class="cm-btn chico" data-quitar aria-label="Quitar"><i class="fas fa-times"></i></button>`;
        cont.appendChild(l);
        if (productoId) l.querySelector('[data-p]').value = productoId;
        l.addEventListener('input', () => revisar(l));
        l.addEventListener('change', () => revisar(l));
        l.querySelector('[data-q]').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); linea().querySelector('[data-p]').focus(); } });
        l.querySelector('[data-quitar]').onclick = () => { if (cont.children.length > 1) l.remove(); };
        revisar(l);
        return l;
    };
    modal.querySelectorAll('[data-rapido]').forEach(b => b.onclick = () => {
        const vacia = [...cont.querySelectorAll('.cm-lin')].find(l => !l.querySelector('[data-p]').value);
        const l = vacia || linea();
        l.querySelector('[data-p]').value = b.dataset.rapido; revisar(l);
        l.querySelector('[data-q]').focus();
    });
    modal.querySelector('[data-agregar]').onclick = () => linea().querySelector('[data-p]').focus();
    linea(); linea();
}

function cmProducto(id) {
    const v = _cm.viv;
    const p = id ? v.productos.find(x => x.id === id) : null;
    const e = (k, def = '') => _cmEsc(p && p[k] != null ? p[k] : def);
    _cmModal(p ? `Editar ${_cmEsc(p.nombre)}` : 'Nuevo producto', `
        <label class="ancho">Nombre<input type="text" name="nombre" value="${e('nombre')}" maxlength="120" required placeholder="Ej.: Arroz, Aceite, Carne de res"></label>
        <label>Unidad<select name="unidad">${v.unidades.map(u => `<option ${(p ? p.unidad : 'kg') === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label>
        <label>Categoría<select name="categoria">${v.categorias.map(c => `<option ${(p ? p.categoria : 'abarrotes') === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <label class="ancho">Mínimo en bodega <small>avisa cuando hay menos (opcional)</small><input type="number" name="minimo" min="0" step="0.001" value="${e('minimo')}"></label>
        ${p ? `<label class="ancho" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="activo" ${p.activo ? 'checked' : ''} style="min-height:auto"> Activo</label>` : ''}`,
        async (f) => {
            const datos = { nombre: f.nombre.value, unidad: f.unidad.value, categoria: f.categoria.value, minimo: f.minimo.value, activo: p ? f.activo.checked : true };
            await _cmApi(p ? `/api/comedor/viveres/productos/${p.id}` : '/api/comedor/viveres/productos', p ? 'PUT' : 'POST', datos);
            await cmPestana('viveres');
            return p ? 'Cambios guardados' : 'Producto agregado';
        });
}

function cmAjuste(id) {
    const p = _cm.viv.productos.find(x => x.id === id);
    if (!p) return;
    _cmModal(`Contar ${_cmEsc(p.nombre)}`, `
        <div class="ancho" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:9px 12px;font-size:.88rem">Según el sistema hay <b>${_cmNum(p.saldo, 3)} ${_cmEsc(p.unidad)}</b>. Escriba lo que hay de verdad: se registra la diferencia.</div>
        <label>Fecha<input type="date" name="fecha" value="${_cmHoy()}" max="${_cmHoy()}"></label>
        <label>Lo que hay (${_cmEsc(p.unidad)})<input type="number" name="contado" min="0" step="0.001" required autofocus></label>
        <label class="ancho">Por qué hay diferencia<input type="text" name="observaciones" maxlength="300" required placeholder="Ej.: se venció, se rompió, conteo de fin de mes"></label>`,
        async (f) => {
            await _cmApi('/api/comedor/viveres/ajuste', 'POST', { producto_id: p.id, fecha: f.fecha.value, contado: f.contado.value, observaciones: f.observaciones.value });
            await cmPestana('viveres');
            return 'Conteo registrado';
        }, { boton: 'Registrar conteo' });
}

function cmAnular(id) {
    const m = _cm.viv.movimientos.find(x => x.id === id);
    if (!m) return;
    _cmModal('Anular movimiento', `
        <div class="ancho" style="font-size:.88rem">${_cmFecha(m.fecha)} · ${_cmEsc(m.producto)} · ${_cmNum(Math.abs(m.cantidad), 3)} ${_cmEsc(m.unidad)}. No se borra: queda tachado y deja de contar en el saldo.</div>
        <label class="ancho">Motivo<input type="text" name="motivo" maxlength="300" required autofocus placeholder="Ej.: se registró dos veces"></label>`,
        async (f) => {
            await _cmApi(`/api/comedor/viveres/movimientos/${id}/anular`, 'POST', { motivo: f.motivo.value });
            await cmPestana('viveres');
            return 'Anulado';
        }, { boton: 'Anular' });
}

/** Editar una línea de compra ya registrada. Solo ve/usa esto el rol Administrador. */
function cmEditarCompra(id) {
    const m = _cm.viv.movimientos.find(x => x.id === id);
    if (!m) return;
    _cmModal(`Editar compra · ${_cmEsc(m.producto)}`, `
        <div class="ancho" style="font-size:.88rem;color:#64748b">Cargado por ${_cmEsc(m.creado_por || '—')} el ${_cmFechaHora(m.created_at)}${m.editado_por ? ` · Editado por ${_cmEsc(m.editado_por)} el ${_cmFechaHora(m.editado_en)}` : ''}</div>
        <label>Fecha<input type="date" name="fecha" value="${_cmEsc(m.fecha)}" max="${_cmHoy()}" required></label>
        <label>Cantidad (${_cmEsc(m.unidad)})<input type="number" name="cantidad" min="0" step="0.001" value="${m.cantidad}" required autofocus></label>
        <label>Precio unitario (Bs)<input type="number" name="precio_unitario" min="0" step="0.01" value="${m.precio_unitario != null ? m.precio_unitario : ''}"></label>
        <label>Dónde se compró<input type="text" name="proveedor" maxlength="150" value="${_cmEsc(m.proveedor || '')}" required></label>
        <label>N° de factura o recibo <small>opcional</small><input type="text" name="factura" maxlength="60" value="${_cmEsc(m.factura || '')}"></label>
        <label class="ancho">Observaciones <small>opcional</small><input type="text" name="observaciones" maxlength="300" value="${_cmEsc(m.observaciones || '')}"></label>`,
        async (f) => {
            await _cmApi(`/api/comedor/viveres/movimientos/${id}`, 'PUT', {
                fecha: f.fecha.value, cantidad: f.cantidad.value, precio_unitario: f.precio_unitario.value,
                proveedor: f.proveedor.value, factura: f.factura.value, observaciones: f.observaciones.value
            });
            await cmPestana('viveres');
            return 'Compra editada';
        }, { boton: 'Guardar cambios' });
}

// ═══════════════════════════════════════════════════════════════════════════════
// MODAL Y REPORTES
// ═══════════════════════════════════════════════════════════════════════════════
function _cmModal(titulo, cuerpo, onGuardar, opciones = {}) {
    const fondo = document.createElement('div');
    fondo.className = 'cm-fondo';
    fondo.innerHTML = `<div class="cm-modal ${opciones.ancho ? 'ancho' : ''}" role="dialog" aria-modal="true" aria-labelledby="cm-modal-titulo">
        <div class="cm-modal-cab"><h3 id="cm-modal-titulo">${titulo}</h3><button type="button" class="cm-btn chico" data-cerrar aria-label="Cerrar"><i class="fas fa-times"></i></button></div>
        <form class="cm-modal-cuerpo" novalidate>${cuerpo}<div class="cm-error" role="alert"></div></form>
        <div class="cm-modal-pie"><button type="button" class="cm-btn" data-cerrar>Cancelar</button>
            <button type="button" class="cm-btn primario" data-guardar><i class="fas fa-check"></i> ${opciones.boton || 'Guardar'}</button></div>
    </div>`;
    document.body.appendChild(fondo);
    const f = fondo.querySelector('form');
    const cerrar = () => { document.removeEventListener('keydown', teclado, true); fondo.remove(); };
    const teclado = (e) => { if (e.key === 'Escape') { e.preventDefault(); cerrar(); } };
    document.addEventListener('keydown', teclado, true);
    fondo.querySelectorAll('[data-cerrar]').forEach(b => b.onclick = cerrar);
    const btn = fondo.querySelector('[data-guardar]');
    const error = fondo.querySelector('.cm-error');
    const html = btn.innerHTML;
    btn.onclick = async () => {
        btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando…';
        error.style.display = 'none';
        try {
            const mensaje = await onGuardar(f);
            cerrar();
            if (mensaje && window.showToast) window.showToast(mensaje, 'success');
        } catch (e) {
            error.textContent = e.message; error.style.display = 'block';
            btn.disabled = false; btn.innerHTML = html;
        }
    };
    f.addEventListener('submit', (e) => { e.preventDefault(); });
    // Cursor en el primer campo, salvo que el usuario ya esté escribiendo en otro (no robarle el foco)
    setTimeout(() => {
        if (fondo.contains(document.activeElement)) return;
        const p = f.querySelector('[autofocus]') || f.querySelector('input[type=text]:not([readonly]), input[type=number]');
        if (p) p.focus();
    }, 30);
    return fondo;
}

function _cmPeriodo(clave) {
    const hoy = _cmHoy();
    const d = new Date(hoy + 'T12:00:00Z');
    const iso = (x) => x.toISOString().slice(0, 10);
    const inicioMes = (x) => new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1));
    if (clave === 'semana') return [_cmMover(hoy, -6), hoy];
    if (clave === 'mes') return [iso(inicioMes(d)), hoy];
    if (clave === 'anterior') { const fin = inicioMes(d); fin.setUTCDate(0); return [iso(inicioMes(fin)), iso(fin)]; }
    if (clave === 'quincena') { const dia = Number(hoy.slice(8, 10)); return dia <= 15 ? [hoy.slice(0, 8) + '01', hoy] : [hoy.slice(0, 8) + '16', hoy]; }
    return null;
}

async function cmReporte() {
    let empresas = [];
    try { empresas = [...new Set((await _cmApi('/api/comedor/comensales?todos=1')).filter(c => c.tipo === 'externo' && c.empresa).map(c => c.empresa))].sort(); } catch (_) { /* sin sugerencias */ }
    const SECS = [['dias', 'Raciones por día'], ['comensales', 'Por comensal'], ['externos', 'Externos: a cobrar'], ['visitas', 'Visitas'], ['viveres', 'Víveres y compras'], ['firmas', 'Firmas']];
    const [d1, d2] = _cmPeriodo('mes');
    const modal = _cmModal('<i class="fas fa-file-pdf"></i> Reporte de comedor', `
        <div class="ancho"><span style="font-size:.82rem;font-weight:600;color:#334155">Periodo</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">${[['semana', 'Últimos 7 días'], ['quincena', 'Esta quincena'], ['mes', 'Este mes'], ['anterior', 'Mes anterior']]
                .map(([k, t]) => `<button type="button" class="cm-chip" data-periodo="${k}">${t}</button>`).join('')}</div></div>
        <label>Desde<input type="date" name="desde" value="${d1}" max="${_cmHoy()}"></label>
        <label>Hasta<input type="date" name="hasta" value="${d2}" max="${_cmHoy()}"></label>
        <label>Comensales<select name="tipo"><option value="">Internos, externos y visitas</option><option value="interno">Solo internos</option><option value="externo">Solo externos</option><option value="visita">Solo visitas</option></select></label>
        <label>Empresa <small>opcional</small><input type="text" name="empresa" list="cm-dl-emp" placeholder="Todas" maxlength="150"></label>
        <div class="ancho"><span style="font-size:.82rem;font-weight:600;color:#334155">Qué incluir <small style="font-weight:400;color:#64748b">(el resumen con el costo por ración va siempre)</small></span>
            <div class="cm-elegir" style="margin-top:4px">${SECS.map(([k, t]) => `<label><input type="checkbox" name="sec" value="${k}" checked> ${t}</label>`).join('')}</div></div>
        <datalist id="cm-dl-emp">${empresas.map(x => `<option value="${_cmEsc(x)}">`).join('')}</datalist>`,
        async (f) => {
            await _cmDescargarReporte(f, 'pdf');
            return null;
        }, { boton: 'Descargar PDF' });
    const f = modal.querySelector('form');
    modal.querySelectorAll('[data-periodo]').forEach(b => b.onclick = () => {
        const [a, z] = _cmPeriodo(b.dataset.periodo);
        f.desde.value = a; f.hasta.value = z;
        modal.querySelectorAll('[data-periodo]').forEach(x => x.classList.toggle('activo', x === b));
    });
    const excel = document.createElement('button');
    excel.type = 'button'; excel.className = 'cm-btn';
    excel.innerHTML = '<i class="fas fa-file-excel" style="color:#15803d"></i> Excel';
    excel.onclick = async () => {
        const err = modal.querySelector('.cm-error');
        err.style.display = 'none';
        excel.disabled = true;
        try { await _cmDescargarReporte(f, 'xlsx'); } catch (e) { err.textContent = e.message; err.style.display = 'block'; }
        excel.disabled = false;
    };
    modal.querySelector('[data-guardar]').before(excel);
}

async function _cmDescargarReporte(f, formato) {
    if (!f.desde.value || !f.hasta.value) throw new Error('Indique el periodo');
    if (f.hasta.value < f.desde.value) throw new Error('La fecha "hasta" es anterior a "desde"');
    const qs = new URLSearchParams(Object.entries({
        desde: f.desde.value, hasta: f.hasta.value, tipo: f.tipo.value, empresa: f.empresa.value.trim(),
        secciones: [...f.querySelectorAll('[name=sec]:checked')].map(x => x.value).join(',') || 'resumen'
    }).filter(([, x]) => x)).toString();
    const r = await fetch(`/api/comedor/reporte.${formato}?${qs}`, { credentials: 'include' });
    if (!r.ok) throw new Error(((await r.json().catch(() => ({}))).error) || 'No se pudo generar el reporte');
    const blob = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `reporte_comedor_${f.desde.value}_al_${f.hasta.value}.${formato}`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    if (window.showToast) window.showToast('Reporte descargado', 'success');
}

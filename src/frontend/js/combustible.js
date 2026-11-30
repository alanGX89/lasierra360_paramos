/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * COMBUSTIBLE (DIÉSEL Y GASOLINA) — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Saldo de cada tanque, ingresos, salidas con vale numerado, ajustes por
 * medición y consumo por máquina. Reemplaza el Excel del balance (RV.FADM.01.2).
 * API: /api/combustible (combustibleRoutes.js)
 */

const _cbEsc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _cbFecha = (f) => (f ? String(f).slice(0, 10).split('-').reverse().join('/') : '—');
const _cbHoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
const _cbLitros = (v) => Number(v || 0).toLocaleString('es-BO', { maximumFractionDigits: 2 });
const _cbPuedeEditar = () => ['sysadmin', 'gerente', 'administrador'].includes(window.currentUser && window.currentUser.rol);
const CB_NOMBRE = { diesel: 'Diésel', gasolina: 'Gasolina' };
const CB_COLOR = { diesel: '#b45309', gasolina: '#2563eb' };
const CB_TIPO_EQUIPO = { tractor: 'Tractor', fumigadora: 'Fumigadora', cosechadora: 'Cosechadora', skidder: 'Skidder', camioneta: 'Camioneta', camion: 'Camión', moto: 'Moto', motobomba: 'Motobomba', generador: 'Generador', otro: 'Otro' };

const _cb = { datos: null, mes: _cbHoy().slice(0, 7), pestana: 'movimientos', filtro: 'todos', q: '' };

const _CB_CSS = `<style>
    .cb-tanques { display:grid; grid-template-columns:repeat(auto-fit, minmax(290px, 1fr)); gap:12px; margin-bottom:14px; }
    .cb-tanque { background:#fff; border:1px solid #e2e8f0; border-radius:14px; padding:14px 16px; display:flex; flex-direction:column; gap:10px; }
    .cb-tanque-cab { display:flex; justify-content:space-between; align-items:flex-start; gap:8px; }
    .cb-tanque h3 { margin:0; font-size:1rem; display:flex; align-items:center; gap:8px; }
    .cb-saldo { font-size:2rem; font-weight:800; color:#0f172a; line-height:1.1; }
    .cb-saldo small { font-size:.95rem; font-weight:600; color:#64748b; }
    .cb-barra { height:10px; border-radius:99px; background:#f1f5f9; overflow:hidden; }
    .cb-barra span { display:block; height:100%; border-radius:99px; }
    .cb-mes { display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; font-size:.78rem; color:#64748b; }
    .cb-mes b { display:block; font-size:.98rem; color:#0f172a; }
    .cb-aviso { font-size:.8rem; border-radius:8px; padding:7px 10px; background:#fffbeb; color:#92400e; }
    .cb-aviso.mal { background:#fef2f2; color:#991b1b; }
    .cb-vales-falta { display:flex; flex-wrap:wrap; gap:6px; margin-top:6px; }
    .cb-vales-anul { margin-top:2px; }
    .cb-vale-anul { display:inline-flex; align-items:center; gap:2px; border:1px solid #cbd5e1; border-radius:99px; padding:0 8px; margin:2px 2px 0 0; background:#f8fafc; color:#475569; text-decoration:line-through; }
    .cb-vale-anul button { border:0; background:none; color:#991b1b; font-size:1rem; line-height:1; cursor:pointer; padding:0 2px; min-width:24px; min-height:24px; }
    .cb-tipo.anulado { background:#e2e8f0; color:#475569; }
    .cb-tabs { display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-bottom:12px; }
    .cb-tab { min-height:40px; padding:0 14px; border:1px solid #cbd5e1; border-radius:10px; background:#fff; color:#334155; font:inherit; font-weight:600; cursor:pointer; }
    .cb-tab.activo { background:#1b5e20; border-color:#1b5e20; color:#fff; }
    .cb-tabs input[type=search] { flex:1 1 200px; min-height:40px; padding:0 12px; border:1px solid #cbd5e1; border-radius:10px; font:inherit; }
    .cb-chip { min-height:34px; padding:0 12px; border:1px solid #cbd5e1; border-radius:99px; background:#fff; color:#334155; font:inherit; font-size:.82rem; cursor:pointer; }
    .cb-chip.activo { background:#0f172a; border-color:#0f172a; color:#fff; }
    .cb-tabla-cont { overflow-x:auto; background:#fff; border:1px solid #e2e8f0; border-radius:12px; }
    .cb-tabla { width:100%; border-collapse:collapse; font-size:.86rem; }
    .cb-tabla th { text-align:left; padding:8px 10px; background:#f1f5f9; color:#475569; font-size:.72rem; text-transform:uppercase; white-space:nowrap; }
    .cb-tabla td { padding:8px 10px; border-top:1px solid #f1f5f9; vertical-align:top; }
    .cb-tabla td.num, .cb-tabla th.num { text-align:right; white-space:nowrap; }
    .cb-tabla tr.anulado td { color:#94a3b8; text-decoration:line-through; }
    .cb-tabla tr.anulado td.motivo { text-decoration:none; }
    .cb-tipo { display:inline-block; border-radius:99px; padding:2px 9px; font-size:.72rem; font-weight:700; white-space:nowrap; }
    .cb-tipo.ingreso { background:#dcfce7; color:#166534; } .cb-tipo.egreso { background:#fee2e2; color:#991b1b; } .cb-tipo.ajuste { background:#e0e7ff; color:#3730a3; }
    .cb-comb { font-weight:700; font-size:.78rem; }
    .cb-sub { font-size:.76rem; color:#64748b; }
    .cb-btn { min-height:38px; padding:0 12px; border:1px solid #cbd5e1; border-radius:8px; background:#fff; color:#334155; font:inherit; font-size:.84rem; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:6px; }
    .cb-btn:hover { border-color:#1b5e20; color:#1b5e20; }
    .cb-btn.primario { background:#1b5e20; border-color:#1b5e20; color:#fff; }
    .cb-btn.salida { background:#b91c1c; border-color:#b91c1c; color:#fff; }
    .cb-btn.chico { min-height:32px; padding:0 9px; font-size:.78rem; }
    .cb-vacio { text-align:center; padding:36px 16px; color:#64748b; background:#fff; border:1px dashed #cbd5e1; border-radius:12px; }
    .cb-modal-fondo { position:fixed; inset:0; z-index:15000; background:rgba(15,23,42,.55); display:flex; align-items:center; justify-content:center; padding:16px; }
    .cb-modal { background:#fff; border-radius:14px; width:min(620px, 100%); max-height:92vh; display:flex; flex-direction:column; box-shadow:0 24px 60px rgba(15,23,42,.35); }
    .cb-modal-cab { padding:14px 18px; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; gap:8px; }
    .cb-modal-cab h3 { margin:0; font-size:1.05rem; }
    .cb-modal-cuerpo { padding:14px 18px; overflow:auto; display:grid; grid-template-columns:1fr 1fr; gap:10px 12px; }
    .cb-modal-cuerpo label { display:flex; flex-direction:column; gap:4px; font-size:.82rem; font-weight:600; color:#334155; }
    .cb-modal-cuerpo .ancho { grid-column:1 / -1; }
    .cb-modal-cuerpo input, .cb-modal-cuerpo select, .cb-modal-cuerpo textarea { min-height:42px; padding:6px 10px; border:1px solid #cbd5e1; border-radius:8px; font:inherit; font-size:.92rem; font-weight:400; }
    .cb-modal-cuerpo small { font-weight:400; color:#64748b; }
    .cb-modal-pie { padding:12px 18px; border-top:1px solid #e2e8f0; display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap; }
    .cb-error { grid-column:1 / -1; background:#fef2f2; color:#991b1b; border-radius:8px; padding:9px 12px; font-size:.86rem; display:none; }
    .cb-info { grid-column:1 / -1; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:9px 12px; font-size:.86rem; color:#334155; }
    .cb-elegir { display:flex; gap:8px; }
    .cb-elegir label { flex:1; flex-direction:row; align-items:center; justify-content:center; gap:6px; min-height:44px; border:2px solid #cbd5e1; border-radius:10px; cursor:pointer; font-size:.92rem; }
    .cb-elegir input { min-height:auto; }
    .cb-elegir label:has(input:checked) { border-color:#1b5e20; background:#f0fdf4; color:#14532d; }
    @media (max-width: 560px) { .cb-modal-cuerpo { grid-template-columns:1fr; } .cb-mes { grid-template-columns:1fr 1fr 1fr; } }
    /* Formulario guiado de salida (vale) */
    .cb-modal.sv { width:min(900px, 100%); }
    .sv-cuerpo { padding:14px 18px; overflow:auto; display:flex; flex-direction:column; gap:10px; }
    .sv-paso { display:flex; align-items:center; gap:8px; font-weight:700; color:#0f172a; font-size:.95rem; margin-top:4px; flex-wrap:wrap; }
    .sv-n { width:24px; height:24px; border-radius:50%; background:#1b5e20; color:#fff; font-size:.8rem; display:inline-flex; align-items:center; justify-content:center; flex:none; }
    .sv-elegida { margin-left:auto; font-weight:600; font-size:.85rem; color:#14532d; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:99px; padding:3px 10px; }
    .sv-tanques { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
    .sv-tanque { text-align:left; display:flex; flex-direction:column; gap:5px; padding:10px 12px; border:2px solid #e2e8f0; border-radius:12px; background:#fff; font:inherit; cursor:pointer; }
    .sv-tanque.activo { border-color:#1b5e20; background:#f0fdf4; box-shadow:0 0 0 3px rgba(27,94,32,.12); }
    .sv-tq-nombre { font-weight:700; color:#0f172a; } .sv-tq-saldo { font-size:1.35rem; font-weight:800; color:#0f172a; }
    .sv-tq-vale { font-size:.76rem; color:#64748b; }
    .sv-buscar { display:flex; align-items:center; gap:8px; border:1px solid #cbd5e1; border-radius:10px; padding:0 6px 0 12px; background:#fff; }
    .sv-buscar i { color:#94a3b8; }
    .sv-buscar input { flex:1; min-height:42px; border:none; outline:none; font:inherit; background:transparent; }
    .sv-buscar:focus-within { border-color:#1b5e20; box-shadow:0 0 0 3px rgba(27,94,32,.12); }
    .sv-maquinas { display:grid; grid-template-columns:repeat(auto-fill, minmax(200px, 1fr)); gap:8px; max-height:260px; overflow:auto; padding:2px; }
    .sv-maq { display:flex; gap:10px; align-items:flex-start; text-align:left; padding:10px; border:2px solid #e2e8f0; border-radius:12px; background:#fff; font:inherit; cursor:pointer; min-height:64px; }
    .sv-maq:hover { border-color:#86efac; }
    .sv-maq.activo { border-color:#1b5e20; background:#f0fdf4; box-shadow:0 0 0 3px rgba(27,94,32,.12); }
    .sv-maq.otro { border-style:dashed; }
    .sv-maq-ico { font-size:1.25rem; color:#1b5e20; width:26px; text-align:center; margin-top:2px; flex:none; }
    .sv-maq-txt { display:flex; flex-direction:column; gap:1px; min-width:0; }
    .sv-maq-txt b { font-size:.88rem; color:#0f172a; } .sv-maq-txt small { font-size:.72rem; color:#64748b; }
    .sv-maq-ult { color:#0f766e !important; }
    .sv-sin { grid-column:1 / -1; font-size:.85rem; color:#64748b; padding:6px 2px; }
    #sv-datos { border-top:1px dashed #cbd5e1; padding-top:8px; }
    .sv-grid { display:grid; grid-template-columns:1fr 1fr; gap:10px 12px; margin-top:8px; }
    .sv-grid label { display:flex; flex-direction:column; gap:4px; font-size:.82rem; font-weight:600; color:#334155; }
    .sv-grid .ancho { grid-column:1 / -1; }
    .sv-grid input, .sv-grid textarea { min-height:42px; padding:6px 10px; border:1px solid #cbd5e1; border-radius:8px; font:inherit; font-size:.92rem; font-weight:400; }
    .sv-grid small { font-weight:400; color:#64748b; }
    .sv-chips { display:flex; gap:6px; flex-wrap:wrap; }
    .sv-litros-fila { display:flex; align-items:center; gap:8px; }
    .sv-litros-fila input { font-size:1.6rem !important; font-weight:800; width:180px; min-height:52px !important; }
    .sv-litros-l { font-size:1.2rem; font-weight:700; color:#64748b; }
    .sv-quedan, .sv-nota { font-size:.84rem; font-weight:400; color:#334155; }
    .sv-hechos { background:#f0fdf4; border:1px solid #bbf7d0; color:#14532d; border-radius:10px; padding:8px 12px; font-size:.82rem; display:flex; flex-wrap:wrap; gap:6px 10px; align-items:center; }
    .sv-hechos span { background:#fff; border:1px solid #bbf7d0; border-radius:99px; padding:2px 9px; }
    .sv-hechos[hidden], .sv-buscar[hidden] { display:none; }
    .sv-cuerpo > * { flex-shrink:0; }
    .sv-maquinas.elegida { display:block; max-height:none; }
    .sv-maquinas.elegida .sv-maq { width:100%; align-items:center; cursor:default; }
    .sv-cambiar { margin-left:auto; flex:none; }
    .sv-pie { align-items:center; }
    .sv-resumen { flex:1 1 260px; font-size:.86rem; color:#334155; }
    @media (max-width: 560px) {
        .sv-grid { grid-template-columns:1fr; } .sv-tanques { grid-template-columns:1fr 1fr; } .sv-maquinas { max-height:240px; } .sv-litros-fila input { width:100%; }
        .sv-cuerpo { padding:12px; } .sv-tq-saldo { font-size:1.15rem; }
        #sv-nueva-maq .sv-txt { display:none; }
    }
    /* En el celular cada movimiento es una tarjeta (sin desplazar la tabla de lado) */
    @media (max-width: 640px) {
        .cb-movs thead { display:none; }
        .cb-movs, .cb-movs tbody { display:block; }
        .cb-movs tr { display:grid; grid-template-columns:1fr auto; gap:2px 10px; padding:10px 12px; border-top:1px solid #f1f5f9; }
        .cb-movs td { display:block; padding:0; border:none; }
        .cb-movs td.c-fecha { grid-column:1; font-size:.78rem; color:#64748b; }
        .cb-movs td.c-mov { grid-column:1; }
        .cb-movs td.c-comb { grid-column:2; grid-row:1; text-align:right; }
        .cb-movs td.c-litros { grid-column:2; grid-row:2; font-size:1.05rem; }
        .cb-movs td.c-maq, .cb-movs td.c-quien, .cb-movs td.c-det { grid-column:1 / -1; }
        .cb-movs td.c-quien::before { content:'Entregado a: '; color:#64748b; }
        .cb-movs td.c-quien:empty, .cb-movs td.c-quien.vacio { display:none; }
        .cb-movs td.c-acc { grid-column:2; grid-row:3 / span 2; align-self:end; }
    }
</style>`;

async function loadCombustible(container) {
    const editar = _cbPuedeEditar();
    container.innerHTML = _CB_CSS + `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <div><h2 style="margin:0"><i class="fas fa-gas-pump"></i> Combustible</h2>
                <small style="color:#64748b">Saldo de diésel y gasolina, vales de salida y consumo por máquina</small></div>
            </div>
            <div class="header-actions" style="flex-wrap:wrap">
                <input type="month" id="cb-mes" value="${_cb.mes}" max="${_cbHoy().slice(0, 7)}" onchange="cbCambiarMes(this.value)" aria-label="Mes"
                    style="min-height:40px;padding:0 10px;border:1px solid #cbd5e1;border-radius:10px;font:inherit">
                <button type="button" class="btn-secondary" onclick="cbReporte()" title="Reporte en PDF o Excel con filtros: periodo, combustible, máquina, persona, proveedor"><i class="fas fa-file-pdf"></i> Reportes</button>
                <button type="button" class="btn-secondary" onclick="cbExcel(this)" title="Balance del mes en Excel, con el formato de siempre"><i class="fas fa-file-excel"></i> Excel del mes</button>
                ${editar ? `<button type="button" class="btn-secondary" onclick="cbIngreso()"><i class="fas fa-arrow-down"></i> Registrar ingreso</button>
                <button type="button" class="btn-secondary" onclick="cbValeAnulado()" title="Un vale del talonario que se anuló y no entregó combustible"><i class="fas fa-ban"></i> Vale anulado</button>
                <button type="button" class="btn-primary" onclick="cbSalida()"><i class="fas fa-gas-pump"></i> Nueva salida (vale)</button>` : ''}
            </div>
        </div>
        <div class="app-content">
            <div id="cb-tanques" class="cb-tanques"></div>
            <div class="cb-tabs" role="tablist">
                ${[['movimientos', 'Movimientos del mes'], ['equipo', 'Consumo por máquina'], ['equipos', 'Máquinas y vehículos']].map(([k, t]) =>
                    `<button type="button" class="cb-tab" data-pestana="${k}" onclick="cbPestana('${k}')">${t}</button>`).join('')}
                <input type="search" id="cb-q" placeholder="Buscar vale, máquina, persona…" value="${_cbEsc(_cb.q)}" oninput="cbBuscar(this.value)">
            </div>
            <div id="cb-lista"><div class="cb-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</div></div>
        </div>`;
    await cbCargar();
}

async function cbCargar() {
    try {
        const r = await fetch('/api/combustible/resumen?mes=' + encodeURIComponent(_cb.mes), { credentials: 'include' });
        const j = await r.json();
        if (!r.ok || !j.success) throw new Error(j.error || 'Error ' + r.status);
        _cb.datos = j.data;
        cbRender();
    } catch (e) {
        const el = document.getElementById('cb-lista');
        if (el) el.innerHTML = `<div class="cb-vacio">No se pudo cargar: ${_cbEsc(e.message)}</div>`;
    }
}

function cbCambiarMes(m) { if (m) { _cb.mes = m; cbCargar(); } }
function cbPestana(p) { _cb.pestana = p; cbRender(); }
function cbFiltro(f) { _cb.filtro = f; cbRender(); }
let _cbTimer = null;
function cbBuscar(v) { _cb.q = v || ''; clearTimeout(_cbTimer); _cbTimer = setTimeout(cbRender, 200); }
const _cbCoincide = (...c) => { const q = _cb.q.trim().toLowerCase(); return !q || c.some(x => String(x ?? '').toLowerCase().includes(q)); };

function cbRender() {
    const d = _cb.datos;
    const tanquesEl = document.getElementById('cb-tanques');
    if (!d || !tanquesEl) return;   // ya se salió del módulo
    const editar = _cbPuedeEditar();
    const nombreMes = new Date(d.desde + 'T12:00:00').toLocaleDateString('es-BO', { month: 'long', year: 'numeric' });
    tanquesEl.innerHTML = Object.entries(d.tanques).map(([c, t]) => {
        const bajo = t.saldo < t.minimo;
        const tope = Math.max(t.saldo, t.minimo * 4, 1);
        return `<div class="cb-tanque">
            <div class="cb-tanque-cab">
                <div><h3><i class="fas fa-gas-pump" style="color:${CB_COLOR[c]}"></i> ${t.nombre}</h3>
                    <div class="cb-saldo">${_cbLitros(t.saldo)} <small>L en el tanque</small></div></div>
                ${editar ? `<button type="button" class="cb-btn chico" onclick="cbAjuste('${c}')" title="Si al medir el tanque hay otra cantidad, se registra la diferencia"><i class="fas fa-ruler-vertical"></i> Ajustar</button>` : ''}
            </div>
            <div class="cb-barra" title="Mínimo para comprar: ${_cbLitros(t.minimo)} L"><span style="width:${Math.max(2, Math.min(100, t.saldo / tope * 100))}%;background:${bajo ? '#dc2626' : CB_COLOR[c]}"></span></div>
            ${t.saldo < 0 ? `<div class="cb-aviso mal"><i class="fas fa-triangle-exclamation"></i> El saldo es negativo: falta registrar un ingreso o hay un vale de más.</div>`
                : bajo ? `<div class="cb-aviso mal"><i class="fas fa-triangle-exclamation"></i> Queda poco: menos de ${_cbLitros(t.minimo)} L. Hay que comprar.</div>` : ''}
            <div class="cb-mes">
                <div>Entró en ${nombreMes.split(' ')[0]}<b style="color:#166534">+${_cbLitros(t.ingresos_mes)} L</b></div>
                <div>Salió<b style="color:#991b1b">−${_cbLitros(t.egresos_mes)} L</b></div>
                <div>Próximo vale<b>N° ${t.siguiente_vale}</b></div>
            </div>
            ${t.ajustes_mes ? `<div class="cb-sub">Ajustes por medición este mes: ${t.ajustes_mes > 0 ? '+' : ''}${_cbLitros(t.ajustes_mes)} L</div>` : ''}
            ${t.vales_faltantes.length ? `<div class="cb-aviso"><i class="fas fa-receipt"></i> Faltan vales en la numeración del mes: <b>${t.vales_faltantes.join(', ')}</b>. ¿Se anularon o no se registraron?
                ${editar ? `<div class="cb-vales-falta">${t.vales_faltantes.map(v => `<button type="button" class="cb-btn chico" onclick="cbValeAnulado('${c}', ${v})" title="El vale ${v} se anuló en el talonario y no entregó combustible"><i class="fas fa-ban"></i> ${v} anulado</button>`).join('')}</div>` : ''}</div>` : ''}
            ${t.vales_anulados.length ? `<div class="cb-sub cb-vales-anul"><i class="fas fa-ban"></i> Vales anulados en el talonario: ${t.vales_anulados.map(a =>
                `<span class="cb-vale-anul" title="${_cbEsc(_cbFecha(a.fecha) + ' · ' + a.motivo + ' · ' + (a.registrado_por || ''))}">N° ${a.numero_vale}${editar ? ` <button type="button" onclick="cbQuitarValeAnulado(${a.id}, ${a.numero_vale})" aria-label="Quitar la anulación del vale ${a.numero_vale}" title="Quitar (se registró por error)">×</button>` : ''}</span>`).join(' ')}</div>` : ''}
        </div>`;
    }).join('');

    document.querySelectorAll('.cb-tab').forEach(b => b.classList.toggle('activo', b.dataset.pestana === _cb.pestana));
    const el = document.getElementById('cb-lista');
    el.innerHTML = { movimientos: _cbHtmlMovimientos, equipo: _cbHtmlPorEquipo, equipos: _cbHtmlEquipos }[_cb.pestana]();
}

function _cbHtmlMovimientos() {
    const d = _cb.datos;
    const editar = _cbPuedeEditar();
    const filtros = [['todos', 'Todos'], ['diesel', 'Diésel'], ['gasolina', 'Gasolina'], ['ingreso', 'Ingresos'], ['egreso', 'Salidas']];
    // Los vales anulados en el talonario van entre las salidas, en su fecha
    const anulados = Object.values(d.tanques).flatMap(t => t.vales_anulados)
        .map(a => ({ ...a, tipo: 'egreso', talonario: true, observaciones: a.motivo, creado_por: a.registrado_por }));
    const lista = [...d.movimientos, ...anulados].filter(m =>
        (_cb.filtro === 'todos' || m.combustible === _cb.filtro || m.tipo === _cb.filtro) &&
        _cbCoincide(m.numero_vale, m.equipo_nombre, m.entregado_a, m.proveedor, m.documento, m.labor, m.observaciones))
        .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.numero_vale ?? -1) - (b.numero_vale ?? -1));
    const chips = `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${filtros.map(([k, t]) =>
        `<button type="button" class="cb-chip ${_cb.filtro === k ? 'activo' : ''}" onclick="cbFiltro('${k}')">${t}</button>`).join('')}</div>`;
    if (!lista.length) {
        return chips + `<div class="cb-vacio"><i class="fas fa-gas-pump" style="font-size:2rem;color:#cbd5e1"></i>
            <p>${d.movimientos.length ? 'Nada coincide con el filtro.' : 'No hay movimientos en este mes.'}</p>
            ${editar && !d.movimientos.length ? '<p style="font-size:.9rem">Registre el <b>ingreso</b> de combustible y luego cada <b>salida con su vale</b>.</p>' : ''}</div>`;
    }
    return chips + `<div class="cb-tabla-cont"><table class="cb-tabla cb-movs">
        <thead><tr><th>Fecha</th><th>Movimiento</th><th>Combustible</th><th class="num">Litros</th><th>Máquina / proveedor</th><th>Entregado a</th><th>Detalle</th><th></th></tr></thead>
        <tbody>${lista.map(m => {
            if (m.talonario) {
                return `<tr>
                    <td class="c-fecha" style="white-space:nowrap">${_cbFecha(m.fecha)}</td>
                    <td class="c-mov"><span class="cb-tipo anulado">Vale N° ${m.numero_vale} · anulado</span></td>
                    <td class="c-comb"><span class="cb-comb" style="color:${CB_COLOR[m.combustible]}">${CB_NOMBRE[m.combustible]}</span></td>
                    <td class="num c-litros"><span class="cb-sub">0 L</span></td>
                    <td class="c-maq">Anulado en el talonario</td>
                    <td class="c-quien vacio">—</td>
                    <td class="c-det">${_cbEsc(m.motivo)}<div class="cb-sub">Registró ${_cbEsc(m.registrado_por || '—')}</div></td>
                    <td class="c-acc">${editar ? `<button type="button" class="cb-btn chico" onclick="cbQuitarValeAnulado(${m.id}, ${m.numero_vale})" title="Quitar la anulación (se registró por error)"><i class="fas fa-rotate-left"></i></button>` : ''}</td>
                </tr>`;
            }
            const tipo = { ingreso: 'Ingreso', egreso: 'Vale N° ' + m.numero_vale, ajuste: 'Ajuste' }[m.tipo];
            const signo = m.tipo === 'egreso' ? '−' : m.litros > 0 ? '+' : '';
            const detalle = [m.labor, m.lectura != null ? `${m.equipo_medidor === 'odometro' ? 'km' : 'horómetro'} ${_cbLitros(m.lectura)}` : null,
                m.documento ? 'Doc. ' + m.documento : null, m.precio_litro ? `Bs ${m.precio_litro}/L` : null, m.observaciones].filter(Boolean).join(' · ');
            return `<tr class="${m.anulado ? 'anulado' : ''}">
                <td class="c-fecha" style="white-space:nowrap">${_cbFecha(m.fecha)}</td>
                <td class="c-mov"><span class="cb-tipo ${m.tipo}">${_cbEsc(tipo)}</span></td>
                <td class="c-comb"><span class="cb-comb" style="color:${CB_COLOR[m.combustible]}">${CB_NOMBRE[m.combustible]}</span></td>
                <td class="num c-litros"><b>${signo}${_cbLitros(Math.abs(m.litros))} <span class="cb-sub">L</span></b></td>
                <td class="c-maq">${_cbEsc(m.tipo === 'egreso' ? (m.equipo_nombre || 'Sin máquina') : m.tipo === 'ingreso' ? m.proveedor : '—')}${m.equipo_placa ? `<div class="cb-sub">${_cbEsc(m.equipo_placa)}</div>` : ''}</td>
                <td class="c-quien ${m.entregado_a ? '' : 'vacio'}">${_cbEsc(m.entregado_a || '—')}</td>
                <td class="c-det">${_cbEsc(detalle || '—')}<div class="cb-sub">Registró ${_cbEsc(m.creado_por || '—')}</div>
                    ${m.anulado ? `<div class="cb-sub motivo" style="color:#991b1b;text-decoration:none">Anulado: ${_cbEsc(m.motivo_anulacion || '')} (${_cbEsc(m.anulado_por || '')})</div>` : ''}</td>
                <td class="c-acc">${editar && !m.anulado ? `<button type="button" class="cb-btn chico" onclick="cbAnular(${m.id})" title="Anular (queda en el historial)"><i class="fas fa-ban"></i></button>` : ''}</td>
            </tr>`;
        }).join('')}</tbody></table></div>`;
}

function _cbHtmlPorEquipo() {
    const lista = _cb.datos.por_equipo.filter(e => _cbCoincide(e.nombre, e.operadores.join(' ')));
    if (!lista.length) return '<div class="cb-vacio">No hubo salidas de combustible en este mes.</div>';
    return `<p class="cb-sub" style="margin:0 0 8px">El rendimiento sale cuando en los vales se anota el horómetro (tractores) o el kilometraje (vehículos).</p>
        <div class="cb-tabla-cont"><table class="cb-tabla">
        <thead><tr><th>Máquina / vehículo</th><th>Combustible</th><th class="num">Cargas</th><th class="num">Litros</th><th class="num">Promedio por carga</th><th>Rendimiento</th><th>Operadores</th></tr></thead>
        <tbody>${lista.map(e => `<tr>
            <td><b>${_cbEsc(e.nombre)}</b>${e.tipo ? `<div class="cb-sub">${CB_TIPO_EQUIPO[e.tipo] || ''}</div>` : ''}</td>
            <td><span class="cb-comb" style="color:${CB_COLOR[e.combustible]}">${CB_NOMBRE[e.combustible]}</span></td>
            <td class="num">${e.cargas}</td><td class="num"><b>${_cbLitros(e.litros)}</b></td><td class="num">${_cbLitros(e.promedio)}</td>
            <td>${e.rendimiento ? `<b>${_cbLitros(e.rendimiento.valor)} ${e.rendimiento.unidad}</b><div class="cb-sub">en ${_cbEsc(e.rendimiento.tramo)}</div>` : '<span class="cb-sub">—</span>'}</td>
            <td>${_cbEsc(e.operadores.join(', ') || '—')}</td>
        </tr>`).join('')}</tbody></table></div>`;
}

function _cbHtmlEquipos() {
    const editar = _cbPuedeEditar();
    const lista = _cb.datos.equipos.filter(e => _cbCoincide(e.nombre, e.placa, e.propietario, CB_TIPO_EQUIPO[e.tipo]));
    return `${editar ? '<p><button type="button" class="cb-btn primario" onclick="cbEquipo()"><i class="fas fa-plus"></i> Nueva máquina o vehículo</button></p>' : ''}
        ${!lista.length ? '<div class="cb-vacio">No hay máquinas cargadas.</div>' : `<div class="cb-tabla-cont"><table class="cb-tabla">
        <thead><tr><th>Nombre</th><th>Tipo</th><th>Combustible</th><th>Placa</th><th>Medidor</th><th>Dueño</th><th></th></tr></thead>
        <tbody>${lista.map(e => `<tr style="${e.activo ? '' : 'opacity:.5'}">
            <td><b>${_cbEsc(e.nombre)}</b>${e.activo ? '' : ' <span class="cb-sub">(inactivo)</span>'}</td>
            <td>${CB_TIPO_EQUIPO[e.tipo] || '—'}</td>
            <td><span class="cb-comb" style="color:${CB_COLOR[e.combustible]}">${CB_NOMBRE[e.combustible]}</span></td>
            <td>${_cbEsc(e.placa || '—')}</td>
            <td>${{ horometro: 'Horómetro (h)', odometro: 'Kilometraje (km)' }[e.medidor] || '—'}</td>
            <td>${_cbEsc(e.propietario || 'Hacienda')}</td>
            <td>${editar ? `<button type="button" class="cb-btn chico" onclick="cbEquipo(${e.id})"><i class="fas fa-pen"></i></button>` : ''}</td>
        </tr>`).join('')}</tbody></table></div>`}`;
}

// ── Formularios ──────────────────────────────────────────────────────────────
function _cbModal(titulo, cuerpo, onGuardar, opciones = {}) {
    const fondo = document.createElement('div');
    fondo.className = 'cb-modal-fondo';
    fondo.innerHTML = `<div class="cb-modal" role="dialog" aria-modal="true" aria-labelledby="cb-modal-titulo">
        <div class="cb-modal-cab"><h3 id="cb-modal-titulo">${titulo}</h3><button type="button" class="cb-btn chico" data-cerrar aria-label="Cerrar"><i class="fas fa-times"></i></button></div>
        <form class="cb-modal-cuerpo" novalidate>${cuerpo}<div class="cb-error" role="alert"></div></form>
        <div class="cb-modal-pie"><button type="button" class="cb-btn" data-cerrar>Cancelar</button>
            <button type="button" class="cb-btn ${opciones.clase || 'primario'}" data-guardar><i class="fas fa-check"></i> ${opciones.boton || 'Guardar'}</button></div>
    </div>`;
    document.body.appendChild(fondo);
    const cerrar = () => { document.removeEventListener('keydown', teclado, true); fondo.remove(); };
    const teclado = (e) => { if (e.key === 'Escape') { e.preventDefault(); cerrar(); } };
    document.addEventListener('keydown', teclado, true);
    fondo.querySelectorAll('[data-cerrar]').forEach(b => b.onclick = cerrar);
    const btn = fondo.querySelector('[data-guardar]');
    const error = fondo.querySelector('.cb-error');
    const htmlBtn = btn.innerHTML;
    btn.onclick = async () => {
        btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando…';
        error.style.display = 'none';
        try {
            const datos = Object.fromEntries(new FormData(fondo.querySelector('form')).entries());
            const mensaje = await onGuardar(datos, fondo);
            cerrar();
            await cbCargar();
            if (mensaje && window.showToast) window.showToast(mensaje, 'success');
            if (opciones.despues) opciones.despues();
        } catch (e) {
            error.textContent = e.message;
            error.style.display = 'block';
            btn.disabled = false; btn.innerHTML = htmlBtn;
        }
    };
    fondo.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); btn.click(); });
    // Cursor en el primer campo, salvo que el usuario ya esté escribiendo en otro (no robarle el foco)
    setTimeout(() => {
        if (fondo.contains(document.activeElement)) return;
        const p = fondo.querySelector('[autofocus]') || fondo.querySelector('input:not([type=radio]), select');
        if (p) p.focus();
    }, 30);
    return fondo;
}

async function _cbEnviar(url, metodo, datos) {
    const r = await fetch(url, { method: metodo, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.success === false) throw new Error(j.error || 'No se pudo guardar');
    return j.data;
}

const _cbElegirCombustible = (sel) => `<div class="ancho"><span style="font-size:.82rem;font-weight:600;color:#334155">Combustible</span>
    <div class="cb-elegir" style="margin-top:4px">${Object.entries(CB_NOMBRE).map(([k, t]) =>
        `<label><input type="radio" name="combustible" value="${k}" ${k === sel ? 'checked' : ''}> <i class="fas fa-gas-pump" style="color:${CB_COLOR[k]}"></i> ${t}</label>`).join('')}</div></div>`;

const _cbDatalist = (id, valores) => `<datalist id="${id}">${(valores || []).map(v => `<option value="${_cbEsc(v)}">`).join('')}</datalist>`;

// ── Salida de combustible (vale): formulario guiado ──────────────────────────
const CB_ICONO_EQUIPO = { tractor: 'fa-tractor', fumigadora: 'fa-spray-can-sparkles', cosechadora: 'fa-wheat-awn', skidder: 'fa-tree', camioneta: 'fa-truck-pickup', camion: 'fa-truck', moto: 'fa-motorcycle', motobomba: 'fa-faucet-drip', generador: 'fa-bolt', otro: 'fa-gears' };
const CB_LITROS_RAPIDOS = { diesel: [20, 50, 100, 150, 200], gasolina: [5, 10, 15, 20, 50] };

/**
 * 1) se toca el tanque (diésel o gasolina); 2) se toca la máquina (las más usadas
 * primero, con su última carga); 3) el resto viene sugerido: el operador de
 * siempre, el vale que sigue, litros rápidos, el horómetro anterior y la labor.
 * "Guardar y otro vale" deja listo el siguiente, para pasar un talonario seguido.
 */
function cbSalida() {
    if (!_cb.datos) return;
    const d0 = _cb.datos;
    const st = {
        c: d0.tanques.diesel.saldo > 0 || d0.tanques.gasolina.saldo <= 0 ? 'diesel' : 'gasolina',
        equipo: null,          // id de la máquina, 'otro' (sin máquina) o null
        q: '',
        fecha: _cbHoy(),
        vale: null,            // si se cambió a mano, el siguiente parte de ahí
        hechos: []             // vales guardados en esta ventana
    };
    const fondo = document.createElement('div');
    fondo.className = 'cb-modal-fondo';
    fondo.innerHTML = `<div class="cb-modal sv" role="dialog" aria-modal="true" aria-labelledby="sv-titulo">
        <div class="cb-modal-cab"><h3 id="sv-titulo"><i class="fas fa-gas-pump"></i> Nueva salida de combustible</h3>
            <button type="button" class="cb-btn chico" data-cerrar aria-label="Cerrar"><i class="fas fa-times"></i></button></div>
        <div class="sv-cuerpo">
            <div id="sv-hechos" class="sv-hechos" hidden></div>
            <div class="sv-paso"><span class="sv-n">1</span> ¿De qué tanque sale?</div>
            <div id="sv-tanques" class="sv-tanques"></div>
            <div class="sv-paso"><span class="sv-n">2</span> ¿Para qué máquina o vehículo?</div>
            <div class="sv-buscar">
                <i class="fas fa-magnifying-glass"></i>
                <input type="search" id="sv-q" placeholder="Buscar máquina, placa o tipo… (Enter elige la primera)" autocomplete="off">
                ${_cbPuedeEditar() ? '<button type="button" class="cb-btn chico" id="sv-nueva-maq" title="Agregar una máquina o vehículo"><i class="fas fa-plus"></i><span class="sv-txt"> Nueva máquina</span></button>' : ''}
            </div>
            <div id="sv-maquinas" class="sv-maquinas"></div>
            <form id="sv-datos" novalidate hidden></form>
        </div>
        <div class="cb-modal-pie sv-pie">
            <div id="sv-resumen" class="sv-resumen">Elija el tanque y la máquina</div>
            <div class="cb-error" role="alert" style="flex-basis:100%"></div>
            <button type="button" class="cb-btn" data-cerrar>Cerrar</button>
            <button type="button" class="cb-btn" data-guardar="1" disabled title="Guardar este vale y cerrar"><i class="fas fa-check"></i> Guardar</button>
            <button type="button" class="cb-btn salida" data-guardar="otro" disabled title="Ctrl + Enter"><i class="fas fa-forward"></i> Guardar y otro vale</button>
        </div>
    </div>`;
    document.body.appendChild(fondo);
    const $ = (s) => fondo.querySelector(s);
    const datos = () => _cb.datos;
    const hist = (id) => (datos().historial_equipos || {})[id] || { ultima: null, cargas_90d: 0, operadores: [], labores: [] };
    const equipoSel = () => (st.equipo && st.equipo !== 'otro' ? datos().equipos.find(e => e.id === st.equipo) : null);
    const error = $('.cb-error');
    const mostrarError = (m) => { error.textContent = m || ''; error.style.display = m ? 'block' : 'none'; };

    // 1 · Tanques
    const pintarTanques = () => {
        $('#sv-tanques').innerHTML = Object.entries(datos().tanques).map(([c, t]) => {
            const tope = Math.max(t.saldo, t.minimo * 4, 1);
            return `<button type="button" class="sv-tanque ${st.c === c ? 'activo' : ''}" data-c="${c}" aria-pressed="${st.c === c}">
                <span class="sv-tq-nombre"><i class="fas fa-gas-pump" style="color:${CB_COLOR[c]}"></i> ${t.nombre}</span>
                <span class="sv-tq-saldo">${_cbLitros(t.saldo)} L</span>
                <span class="cb-barra"><span style="width:${Math.max(2, Math.min(100, t.saldo / tope * 100))}%;background:${t.saldo < t.minimo ? '#dc2626' : CB_COLOR[c]}"></span></span>
                <span class="sv-tq-vale">Vale que sigue: N° ${t.siguiente_vale}</span>
            </button>`;
        }).join('');
    };

    // 2 · Máquinas (las más usadas primero). Elegida una, queda solo ella con "Cambiar"
    const pintarMaquinas = () => {
        const cont = $('#sv-maquinas');
        $('.sv-buscar').hidden = !!st.equipo;
        cont.classList.toggle('elegida', !!st.equipo);
        if (st.equipo) {
            const e = equipoSel();
            const u = e ? hist(e.id).ultima : null;
            cont.innerHTML = `<div class="sv-maq activo">
                <i class="fas ${e ? CB_ICONO_EQUIPO[e.tipo] || 'fa-gears' : 'fa-ellipsis'} sv-maq-ico"></i>
                <span class="sv-maq-txt"><b>${e ? _cbEsc(e.nombre) : 'Otro uso'}</b>
                    <small>${e ? [e.placa, e.propietario ? 'de ' + e.propietario : null, CB_TIPO_EQUIPO[e.tipo]].filter(Boolean).map(_cbEsc).join(' · ') : 'Sin máquina de la lista'}</small>
                    ${u ? `<small class="sv-maq-ult">Última: ${_cbFecha(u.fecha)} · ${_cbLitros(u.litros)} L · ${_cbEsc(u.entregado_a || '')}</small>` : ''}</span>
                <button type="button" class="cb-btn chico sv-cambiar" data-cambiar><i class="fas fa-arrow-rotate-left"></i> Cambiar</button>
            </div>`;
            return;
        }
        const q = st.q.trim().toLowerCase();
        const lista = datos().equipos
            .filter(e => e.activo && e.combustible === st.c)
            .filter(e => !q || [e.nombre, e.placa, CB_TIPO_EQUIPO[e.tipo], e.propietario].some(v => String(v || '').toLowerCase().includes(q)))
            .sort((a, b) => hist(b.id).cargas_90d - hist(a.id).cargas_90d || a.nombre.localeCompare(b.nombre));
        const tarjeta = (e) => {
            const u = hist(e.id).ultima;
            return `<button type="button" class="sv-maq ${st.equipo === e.id ? 'activo' : ''}" data-equipo="${e.id}">
                <i class="fas ${CB_ICONO_EQUIPO[e.tipo] || 'fa-gears'} sv-maq-ico"></i>
                <span class="sv-maq-txt"><b>${_cbEsc(e.nombre)}</b>
                    <small>${[e.placa, e.propietario ? 'de ' + e.propietario : null].filter(Boolean).map(_cbEsc).join(' · ') || CB_TIPO_EQUIPO[e.tipo] || ''}</small>
                    <small class="sv-maq-ult">${u ? `Última: ${_cbFecha(u.fecha).slice(0, 5)} · ${_cbLitros(u.litros)} L · ${_cbEsc(u.entregado_a || '')}` : 'Todavía sin cargas'}</small></span>
            </button>`;
        };
        cont.innerHTML = lista.map(tarjeta).join('') +
            `<button type="button" class="sv-maq otro ${st.equipo === 'otro' ? 'activo' : ''}" data-equipo="otro">
                <i class="fas fa-ellipsis sv-maq-ico"></i>
                <span class="sv-maq-txt"><b>Otro uso</b><small>Sin máquina de la lista (se escribe en qué se usó)</small></span>
            </button>` +
            (q && !lista.length ? `<div class="sv-sin">Ninguna máquina de ${CB_NOMBRE[st.c].toLowerCase()} coincide con "${_cbEsc(st.q)}".</div>` : '');
    };

    // 3 · Datos del vale (sugeridos según la máquina)
    const pintarDatos = () => {
        const form = $('#sv-datos');
        if (!st.equipo) { form.hidden = true; form.innerHTML = ''; actualizarPie(); return; }
        const e = equipoSel();
        const h = e ? hist(e.id) : { ultima: null, operadores: [], labores: [] };
        const u = h.ultima;
        const t = datos().tanques[st.c];
        const medidor = e && e.medidor ? (e.medidor === 'odometro' ? { nombre: 'Kilometraje', unidad: 'km' } : { nombre: 'Horómetro', unidad: 'h' }) : null;
        const chips = (nombre, valores) => valores.length
            ? `<div class="sv-chips">${valores.map(v => `<button type="button" class="cb-chip" data-poner="${nombre}" data-valor="${_cbEsc(v)}">${_cbEsc(v)}</button>`).join('')}</div>` : '';
        form.hidden = false;
        form.innerHTML = `
            <div class="sv-paso"><span class="sv-n">3</span> Datos del vale
                <span class="sv-elegida"><i class="fas ${e ? CB_ICONO_EQUIPO[e.tipo] || 'fa-gears' : 'fa-ellipsis'}"></i> ${e ? _cbEsc(e.nombre) : 'Otro uso'}</span></div>
            <div class="sv-grid">
                <label>Fecha<input type="date" name="fecha" value="${st.fecha}" max="${_cbHoy()}" required>
                    <div class="sv-chips"><button type="button" class="cb-chip" data-dia="0">Hoy</button><button type="button" class="cb-chip" data-dia="1">Ayer</button></div></label>
                <label>N° de vale<input type="number" name="numero_vale" value="${st.vale || t.siguiente_vale}" min="1" step="1" inputmode="numeric" required>
                    <small>El número impreso en el talonario</small></label>
                <label class="ancho">Entregado a
                    <input type="text" name="entregado_a" list="sv-dl-personas" maxlength="120" placeholder="Operador o chofer" value="${_cbEsc(h.operadores[0] || '')}" required>
                    ${chips('entregado_a', h.operadores)}</label>
                <label class="ancho sv-litros">Litros
                    <div class="sv-litros-fila"><input type="number" name="litros" min="0.1" step="0.01" inputmode="decimal" required placeholder="0">
                        <span class="sv-litros-l">L</span></div>
                    <div class="sv-chips">${CB_LITROS_RAPIDOS[st.c].map(v => `<button type="button" class="cb-chip" data-litros="${v}">${v} L</button>`).join('')}
                        ${u ? `<button type="button" class="cb-chip" data-litros="${u.litros}">Como la última: ${_cbLitros(u.litros)} L</button>` : ''}</div>
                    <div id="sv-quedan" class="sv-quedan"></div></label>
                ${medidor ? `<label class="ancho">${medidor.nombre} (${medidor.unidad}) <small>lo que marca al cargar</small>
                    <input type="number" name="lectura" min="0" step="0.1" inputmode="decimal" placeholder="${u && u.lectura != null ? 'Última: ' + _cbLitros(u.lectura) : ''}">
                    <div id="sv-lectura-info" class="sv-nota">${u && u.lectura != null ? `Última lectura: <b>${_cbLitros(u.lectura)} ${medidor.unidad}</b> el ${_cbFecha(u.fecha)}` : 'Primera vez que se anota: desde la próxima carga se calcula el consumo.'}</div></label>` : ''}
                ${e ? `<label class="ancho">Labor o implemento <small>opcional</small>
                    <input type="text" name="labor" maxlength="160" placeholder="Ej.: con rastra, lote A13">
                    ${chips('labor', h.labores)}</label>` : ''}
                <label class="ancho">Observaciones ${e ? '<small>opcional</small>' : '<small>escriba en qué se usó</small>'}
                    <textarea name="observaciones" rows="2" maxlength="1000" placeholder="${e ? '' : 'Ej.: lavar piezas de las motobombas'}"></textarea></label>
            </div>
            ${_cbDatalist('sv-dl-personas', datos().sugerencias.entregado_a)}`;
        actualizarPie();
        const primero = form.querySelector('[name=litros]');
        setTimeout(() => { if (primero && !form.contains(document.activeElement)) primero.focus(); }, 30);
    };

    // Lo que queda en el tanque, el consumo por hora y el resumen del pie
    const actualizarPie = () => {
        const form = $('#sv-datos');
        const t = datos().tanques[st.c];
        const val = (n) => (form.elements[n] ? form.elements[n].value : '');
        const litros = parseFloat(val('litros'));
        const quedan = form.querySelector('#sv-quedan');
        if (quedan) {
            if (!(litros > 0)) quedan.innerHTML = `En el tanque hay <b>${_cbLitros(t.saldo)} L</b>`;
            else if (litros > t.saldo) quedan.innerHTML = `<span style="color:#b91c1c"><i class="fas fa-triangle-exclamation"></i> No alcanza: en el tanque hay ${_cbLitros(t.saldo)} L. Si entró combustible, registre primero el ingreso.</span>`;
            else {
                const resto = Math.round((t.saldo - litros) * 100) / 100;
                quedan.innerHTML = `Quedarán <b style="color:${resto < t.minimo ? '#b91c1c' : '#166534'}">${_cbLitros(resto)} L</b> en el tanque${resto < t.minimo ? ' · <b style="color:#b91c1c">hay que comprar</b>' : ''}`;
            }
        }
        const info = form.querySelector('#sv-lectura-info');
        const e = equipoSel();
        const u = e ? hist(e.id).ultima : null;
        if (info && u && u.lectura != null) {
            const lec = parseFloat(val('lectura'));
            const unidad = e.medidor === 'odometro' ? 'km' : 'h';
            const base = `Última lectura: <b>${_cbLitros(u.lectura)} ${unidad}</b> el ${_cbFecha(u.fecha)}`;
            if (isNaN(lec)) info.innerHTML = base;
            else if (lec < u.lectura) info.innerHTML = `${base} · <span style="color:#b45309"><i class="fas fa-triangle-exclamation"></i> Es menor que la anterior: ¿se cambió o se reinició el ${unidad === 'h' ? 'horómetro' : 'odómetro'}?</span>`;
            else {
                const avance = Math.round((lec - u.lectura) * 10) / 10;
                // Con tanque lleno, lo que se carga ahora es lo que gastó desde la carga anterior
                const consumo = litros > 0 && avance > 0 ? (unidad === 'h' ? `${_cbLitros(litros / avance)} L/h` : `${_cbLitros(avance / litros)} km/L`) : null;
                info.innerHTML = `${base} · <b>+${_cbLitros(avance)} ${unidad}</b> desde la última carga${consumo ? ` · consumo aprox. <b>${consumo}</b>` : ''}`;
            }
        }
        const listo = !!st.equipo && litros > 0 && litros <= t.saldo && val('entregado_a').trim() && val('numero_vale');
        fondo.querySelectorAll('[data-guardar]').forEach(b => { b.disabled = !listo; });
        const nombre = e ? e.nombre : st.equipo === 'otro' ? 'Otro uso' : null;
        $('#sv-resumen').innerHTML = !st.equipo ? 'Elija el tanque y la máquina'
            : `<b>Vale N° ${_cbEsc(val('numero_vale') || '—')}</b> · ${CB_NOMBRE[st.c]} · ${_cbEsc(nombre)} · <b>${litros > 0 ? _cbLitros(litros) + ' L' : '— L'}</b>${val('entregado_a').trim() ? ' · ' + _cbEsc(val('entregado_a').trim()) : ''}`;
    };

    const pintarHechos = () => {
        const el = $('#sv-hechos');
        el.hidden = !st.hechos.length;
        el.innerHTML = `<i class="fas fa-circle-check"></i> Registrados ahora (${st.hechos.length}): ` +
            st.hechos.map(x => `<span>Vale ${x.vale} · ${_cbEsc(x.maquina)} · ${_cbLitros(x.litros)} L</span>`).join('');
    };

    const elegirEquipo = (valor) => {
        st.equipo = valor === 'otro' ? 'otro' : Number(valor);
        mostrarError('');
        pintarMaquinas();
        pintarDatos();
    };

    const hayAlgoEscrito = () => !!st.equipo && !!($('#sv-datos').elements.litros || {}).value;
    const cerrar = () => {
        if (hayAlgoEscrito() && !confirm('¿Cerrar sin guardar este vale?')) return;
        document.removeEventListener('keydown', teclado, true);
        fondo.remove();
    };
    const teclado = (ev) => {
        if (ev.key === 'Escape') { ev.preventDefault(); cerrar(); }
        else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); $('[data-guardar="otro"]').click(); }
    };
    document.addEventListener('keydown', teclado, true);

    const guardar = async (boton) => {
        const form = $('#sv-datos');
        const v = Object.fromEntries(new FormData(form).entries());
        if (st.equipo === 'otro' && !String(v.observaciones || '').trim()) { mostrarError('Escriba en qué se usó el combustible'); form.elements.observaciones.focus(); return; }
        mostrarError('');
        const botones = fondo.querySelectorAll('[data-guardar]');
        const html = boton.innerHTML;
        botones.forEach(b => { b.disabled = true; });
        boton.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando…';
        try {
            const r = await _cbEnviar('/api/combustible/movimientos', 'POST', {
                ...v, tipo: 'egreso', combustible: st.c, equipo_id: st.equipo === 'otro' ? null : st.equipo
            });
            const e = equipoSel();
            st.hechos.push({ vale: v.numero_vale, maquina: e ? e.nombre : 'Otro uso', litros: parseFloat(v.litros) });
            if (window.showToast) window.showToast(`Vale N° ${v.numero_vale} guardado. Quedan ${_cbLitros(r.saldo)} L de ${CB_NOMBRE[st.c].toLowerCase()}`, 'success');
            await cbCargar();   // saldo, vale que sigue y última carga de cada máquina, al día
            if (boton.dataset.guardar !== 'otro') { document.removeEventListener('keydown', teclado, true); fondo.remove(); return; }
            // Siguiente vale: mismo tanque y fecha; número + 1; elegir otra máquina
            st.fecha = v.fecha;
            st.vale = String(Number(v.numero_vale) + 1);
            st.equipo = null; st.q = '';
            $('#sv-q').value = '';
            pintarHechos(); pintarTanques(); pintarMaquinas(); pintarDatos();
            $('#sv-q').focus();
        } catch (err) {
            mostrarError(err.message);
        } finally {
            boton.innerHTML = html;
            actualizarPie();
        }
    };

    // Eventos
    fondo.querySelectorAll('[data-cerrar]').forEach(b => b.onclick = cerrar);
    fondo.querySelectorAll('[data-guardar]').forEach(b => b.onclick = () => guardar(b));
    $('#sv-tanques').addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-c]');
        if (!b || b.dataset.c === st.c) return;
        st.c = b.dataset.c; st.equipo = null; st.vale = null;
        pintarTanques(); pintarMaquinas(); pintarDatos();
    });
    $('#sv-maquinas').addEventListener('click', (ev) => {
        if (ev.target.closest('[data-cambiar]')) {
            st.equipo = null;
            pintarMaquinas(); pintarDatos();
            $('#sv-q').focus();
            return;
        }
        const b = ev.target.closest('[data-equipo]');
        if (b) elegirEquipo(b.dataset.equipo);
    });
    $('#sv-q').addEventListener('input', (ev) => { st.q = ev.target.value; pintarMaquinas(); });
    $('#sv-q').addEventListener('keydown', (ev) => {
        if (ev.key !== 'Enter' || ev.ctrlKey) return;
        ev.preventDefault();
        const primera = $('#sv-maquinas [data-equipo]');
        if (primera) elegirEquipo(primera.dataset.equipo);
    });
    const nueva = $('#sv-nueva-maq');
    if (nueva) nueva.onclick = () => cbEquipo(null, (creado) => {
        if (!creado) return;
        if (creado.combustible !== st.c) { st.c = creado.combustible; pintarTanques(); }
        elegirEquipo(creado.id);
    }, { combustible: st.c, nombre: st.q.trim() });
    const form = $('#sv-datos');
    form.addEventListener('input', (ev) => {
        if (ev.target.name === 'fecha') st.fecha = ev.target.value;
        if (ev.target.name === 'numero_vale') st.vale = ev.target.value;
        actualizarPie();
    });
    form.addEventListener('click', (ev) => {
        const b = ev.target.closest('button');
        if (!b) return;
        if (b.dataset.litros) { form.elements.litros.value = b.dataset.litros; form.elements.litros.focus(); }
        else if (b.dataset.poner) { form.elements[b.dataset.poner].value = b.dataset.valor; }
        else if (b.dataset.dia) {
            const f = new Date(_cbHoy() + 'T12:00:00'); f.setDate(f.getDate() - Number(b.dataset.dia));
            form.elements.fecha.value = st.fecha = f.toISOString().slice(0, 10);
        }
        actualizarPie();
    });
    form.addEventListener('submit', (ev) => ev.preventDefault());

    pintarTanques(); pintarMaquinas(); pintarDatos();
    setTimeout(() => { if (!fondo.contains(document.activeElement)) $('#sv-q').focus(); }, 30);
}

/** Ingreso de combustible al tanque */
function cbIngreso() {
    const d = _cb.datos;
    if (!d) return;
    _cbModal('<i class="fas fa-arrow-down"></i> Ingreso de combustible', `
        ${_cbElegirCombustible('diesel')}
        <label>Fecha<input type="date" name="fecha" value="${_cbHoy()}" max="${_cbHoy()}" required></label>
        <label>Litros<input type="number" name="litros" min="0.1" step="0.01" inputmode="decimal" required autofocus></label>
        <label>Proveedor o de dónde vino<input type="text" name="proveedor" list="cb-dl-prov" maxlength="120" placeholder="Ej.: Saye SRL" required></label>
        <label>Hoja de ruta o factura<input type="text" name="documento" maxlength="60"></label>
        <label>Precio por litro (Bs) <small>opcional</small><input type="number" name="precio_litro" min="0" step="0.01" inputmode="decimal"></label>
        <label class="ancho">Observaciones<textarea name="observaciones" rows="2" maxlength="1000" placeholder="Ej.: lo compró el Ing. Ricardo"></textarea></label>
        ${_cbDatalist('cb-dl-prov', d.sugerencias.proveedores)}`,
        async (datos) => {
            const r = await _cbEnviar('/api/combustible/movimientos', 'POST', { ...datos, tipo: 'ingreso' });
            return `Ingreso registrado. Ahora hay ${_cbLitros(r.saldo)} L de ${CB_NOMBRE[datos.combustible].toLowerCase()}`;
        }, { boton: 'Registrar ingreso' });
}

/** Ajuste por medición del tanque */
function cbAjuste(combustible) {
    const t = _cb.datos && _cb.datos.tanques[combustible];
    if (!t) return;
    const fondo = _cbModal(`<i class="fas fa-ruler-vertical"></i> Ajustar ${CB_NOMBRE[combustible].toLowerCase()} por medición`, `
        <input type="hidden" name="combustible" value="${combustible}">
        <div class="cb-info ancho">Según el sistema hay <b>${_cbLitros(t.saldo)} L</b>. Escriba lo que se midió en el tanque: se registra la diferencia y queda en el historial.</div>
        <label>Fecha de la medición<input type="date" name="fecha" value="${_cbHoy()}" max="${_cbHoy()}" required></label>
        <label>Litros medidos<input type="number" name="medicion" min="0" step="0.01" inputmode="decimal" required autofocus></label>
        <div class="cb-info ancho" id="cb-f-dif">Diferencia: —</div>
        <label class="ancho">Explicación<textarea name="observaciones" rows="2" maxlength="900" placeholder="Cómo se midió y por qué cree que hay diferencia" required></textarea></label>`,
        async (datos) => {
            const r = await _cbEnviar('/api/combustible/movimientos', 'POST', { ...datos, tipo: 'ajuste' });
            return `Ajuste registrado. Saldo: ${_cbLitros(r.saldo)} L`;
        }, { boton: 'Registrar ajuste' });
    const medicion = fondo.querySelector('[name=medicion]');
    medicion.addEventListener('input', () => {
        const v = parseFloat(medicion.value);
        const dif = isNaN(v) ? null : Math.round((v - t.saldo) * 100) / 100;
        fondo.querySelector('#cb-f-dif').innerHTML = dif === null ? 'Diferencia: —'
            : `Diferencia: <b style="color:${dif < 0 ? '#991b1b' : '#166534'}">${dif > 0 ? '+' : ''}${_cbLitros(dif)} L</b> ${dif < 0 ? '(falta combustible)' : dif > 0 ? '(sobra combustible)' : '(igual al sistema)'}`;
    });
}

/** Anular un movimiento (con motivo) */
function cbAnular(id) {
    const m = _cb.datos && _cb.datos.movimientos.find(x => x.id === id);
    if (!m) return;
    const que = m.tipo === 'egreso' ? `el vale N° ${m.numero_vale}` : m.tipo === 'ingreso' ? 'el ingreso' : 'el ajuste';
    _cbModal(`<i class="fas fa-ban"></i> Anular ${que}`, `
        <div class="cb-info ancho">${_cbFecha(m.fecha)} · ${CB_NOMBRE[m.combustible]} · <b>${_cbLitros(Math.abs(m.litros))} L</b>${m.equipo_nombre ? ' · ' + _cbEsc(m.equipo_nombre) : ''}${m.proveedor ? ' · ' + _cbEsc(m.proveedor) : ''}.
            No se borra: queda tachado en el historial y deja de contar en el saldo.</div>
        <label class="ancho">Motivo<textarea name="motivo" rows="3" maxlength="1000" required autofocus placeholder="Ej.: se cargó dos veces, litros mal escritos"></textarea></label>`,
        async (datos) => {
            const r = await _cbEnviar(`/api/combustible/movimientos/${id}/anular`, 'POST', datos);
            return `Anulado. Saldo de ${CB_NOMBRE[m.combustible].toLowerCase()}: ${_cbLitros(r.saldo)} L`;
        }, { boton: 'Anular', clase: 'salida' });
}

/** Vale anulado en el talonario: no entregó combustible, su número no queda como faltante */
function cbValeAnulado(combustible, numero) {
    const d = _cb.datos;
    if (!d) return;
    const c = combustible || 'diesel';
    // Fecha sugerida: la del mes que se está viendo (hoy si es el mes actual)
    const fecha = d.hasta < _cbHoy() ? d.hasta : _cbHoy();
    _cbModal('<i class="fas fa-ban"></i> Vale anulado en el talonario', `
        <div class="cb-info ancho">Para un vale que se anuló en papel (mal llenado, roto, cancelado) y <b>no entregó combustible</b>.
            No cambia el saldo; el número deja de figurar como faltante y no se puede volver a usar.
            Si el vale ya está registrado con litros y está mal, anúlelo desde la lista de movimientos.</div>
        ${_cbElegirCombustible(c)}
        <label>N° de vale<input type="number" name="numero_vale" value="${numero || ''}" min="1" step="1" inputmode="numeric" required ${numero ? '' : 'autofocus'}></label>
        <label>Fecha<input type="date" name="fecha" value="${fecha}" max="${_cbHoy()}" required></label>
        <label class="ancho">Motivo<textarea name="motivo" rows="2" maxlength="1000" required ${numero ? 'autofocus' : ''} placeholder="Ej.: vale mal llenado, se anuló en el talonario"></textarea></label>`,
        async (datos) => {
            const r = await _cbEnviar('/api/combustible/vales-anulados', 'POST', datos);
            return `Vale N° ${datos.numero_vale} registrado como anulado. El próximo vale es el N° ${r.siguiente_vale}`;
        }, { boton: 'Registrar anulado', clase: 'salida' });
}

/** Quita una anulación de vale registrada por error */
function cbQuitarValeAnulado(id, numero) {
    _cbModal(`Quitar la anulación del vale N° ${numero}`, `
        <div class="cb-info ancho">El vale vuelve a figurar como faltante (o se puede registrar con sus litros). Queda en el historial quién lo quitó y por qué.</div>
        <label class="ancho">Motivo<textarea name="motivo" rows="2" maxlength="1000" required autofocus placeholder="Ej.: se marcó el número equivocado"></textarea></label>`,
        async (datos) => {
            await _cbEnviar(`/api/combustible/vales-anulados/${id}/quitar`, 'POST', datos);
            return `Se quitó la anulación del vale N° ${numero}`;
        }, { boton: 'Quitar anulación', clase: 'salida' });
}

/** Alta o edición de una máquina o vehículo */
/**
 * despues(equipo): se llama con la máquina guardada (lo usa el formulario de salida
 * para elegirla enseguida); inicial: { combustible, nombre } para una nueva.
 */
function cbEquipo(id, despues, inicial = {}) {
    const e = id ? _cb.datos.equipos.find(x => x.id === id) : null;
    const v = (k) => _cbEsc(e && e[k] != null ? e[k] : (inicial[k] || ''));
    let guardado = null;
    _cbModal(e ? `Editar ${_cbEsc(e.nombre)}` : 'Nueva máquina o vehículo', `
        <label class="ancho">Nombre<input type="text" name="nombre" value="${v('nombre')}" maxlength="120" placeholder="Ej.: Tractor Valtra, Moto XR roja" required></label>
        <label>Tipo<select name="tipo">${Object.entries(CB_TIPO_EQUIPO).map(([k, t]) => `<option value="${k}" ${e && e.tipo === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label>Usa<select name="combustible">${Object.entries(CB_NOMBRE).map(([k, t]) => `<option value="${k}" ${(e ? e.combustible : inicial.combustible || 'diesel') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label>Medidor<select name="medidor"><option value="">No se anota</option>
            <option value="horometro" ${e && e.medidor === 'horometro' ? 'selected' : ''}>Horómetro (horas)</option>
            <option value="odometro" ${e && e.medidor === 'odometro' ? 'selected' : ''}>Kilometraje (km)</option></select></label>
        <label>Placa <small>si tiene</small><input type="text" name="placa" value="${v('placa')}" maxlength="20"></label>
        <label class="ancho">Dueño <small>vacío si es de la hacienda</small><input type="text" name="propietario" value="${v('propietario')}" maxlength="120" placeholder="Ej.: René Villca (alquilada)"></label>
        ${e ? `<label class="ancho" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="activo" value="true" ${e.activo ? 'checked' : ''} style="min-height:auto"> Activo (aparece al registrar vales)</label>` : '<input type="hidden" name="activo" value="true">'}
        <label class="ancho">Observaciones<textarea name="observaciones" rows="2" maxlength="1000">${v('observaciones')}</textarea></label>`,
        async (datos) => {
            if (e && !datos.activo) datos.activo = false;
            guardado = await _cbEnviar(e ? `/api/combustible/equipos/${e.id}` : '/api/combustible/equipos', e ? 'PUT' : 'POST', datos);
            return e ? 'Cambios guardados' : 'Máquina agregada';
        }, { despues: () => { if (despues) despues(guardado); } });
}

// ── Reportes con filtros (PDF o Excel) ───────────────────────────────────────
const CB_SECCIONES = [
    ['detalle', 'Detalle de movimientos', 'Cada ingreso, vale y ajuste, con el saldo del tanque'],
    ['maquinas', 'Consumo por máquina', 'Litros, cargas y rendimiento'],
    ['personas', 'Entregado por persona', 'Cuánto recibió cada operador o chofer'],
    ['compras', 'Ingresos por proveedor', 'Litros comprados, monto y hojas de ruta'],
    ['control', 'Control de vales', 'Vales que faltan y movimientos anulados'],
    ['firmas', 'Firmas', 'Elaborado, revisado y aprobado']
];

/** Rango de fechas de los atajos del periodo */
function _cbPeriodo(clave) {
    const hoy = _cbHoy();
    const d = new Date(hoy + 'T12:00:00');
    const iso = (x) => x.toISOString().slice(0, 10);
    const inicioMes = (x) => new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1));
    if (clave === 'semana') { const a = new Date(d); a.setUTCDate(a.getUTCDate() - 6); return [iso(a), hoy]; }
    if (clave === 'mes') return [iso(inicioMes(d)), hoy];
    if (clave === 'anterior') {
        const fin = inicioMes(d); fin.setUTCDate(0);
        return [iso(inicioMes(fin)), iso(fin)];
    }
    if (clave === 'trimestre') { const a = inicioMes(d); a.setUTCMonth(a.getUTCMonth() - 2); return [iso(a), hoy]; }
    if (clave === 'anio') return [`${hoy.slice(0, 4)}-01-01`, hoy];
    return null;
}

function cbReporte() {
    const d = _cb.datos;
    if (!d) return;
    let guardado = {};
    try { guardado = JSON.parse(localStorage.getItem('cbReporteFiltros') || '{}'); } catch (_) { /* sin almacenamiento */ }
    // Por defecto, el mes que se está mirando en la pantalla
    const mesVisto = [d.desde, d.hasta > _cbHoy() ? _cbHoy() : d.hasta];
    const v = (k, def) => (guardado[k] !== undefined ? guardado[k] : def);
    const secciones = new Set(v('secciones', CB_SECCIONES.map(s => s[0])));
    const fondo = document.createElement('div');
    fondo.className = 'cb-modal-fondo';
    fondo.innerHTML = `<div class="cb-modal" role="dialog" aria-modal="true" aria-labelledby="cb-rep-titulo" style="width:min(720px,100%)">
        <div class="cb-modal-cab"><h3 id="cb-rep-titulo"><i class="fas fa-file-pdf"></i> Reporte de combustible</h3>
            <button type="button" class="cb-btn chico" data-cerrar aria-label="Cerrar"><i class="fas fa-times"></i></button></div>
        <form class="cb-modal-cuerpo" novalidate>
            <div class="ancho"><span style="font-size:.82rem;font-weight:600;color:#334155">Periodo</span>
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">
                    ${[['semana', 'Últimos 7 días'], ['mes', 'Este mes'], ['anterior', 'Mes anterior'], ['trimestre', 'Últimos 3 meses'], ['anio', 'Este año']]
                        .map(([k, t]) => `<button type="button" class="cb-chip" data-periodo="${k}">${t}</button>`).join('')}
                </div></div>
            <label>Desde<input type="date" name="desde" value="${mesVisto[0]}" max="${_cbHoy()}" required></label>
            <label>Hasta<input type="date" name="hasta" value="${mesVisto[1]}" max="${_cbHoy()}" required></label>
            <label>Combustible<select name="combustible">
                <option value="todos">Diésel y gasolina</option><option value="diesel">Solo diésel</option><option value="gasolina">Solo gasolina</option></select></label>
            <label>Movimientos<select name="tipo">
                <option value="todos">Todos</option><option value="egreso">Solo salidas (vales)</option><option value="ingreso">Solo ingresos</option><option value="ajuste">Solo ajustes</option></select></label>
            <label>Máquina o vehículo<select name="equipo_id"><option value="">Todas</option>
                ${d.equipos.map(e => `<option value="${e.id}">${_cbEsc(e.nombre)} · ${CB_NOMBRE[e.combustible]}</option>`).join('')}</select></label>
            <label>Entregado a<input type="text" name="persona" list="cb-dl-rep-personas" maxlength="120" placeholder="Todos"></label>
            <label>Proveedor<input type="text" name="proveedor" list="cb-dl-rep-prov" maxlength="120" placeholder="Todos"></label>
            <label>Ordenar el detalle por<select name="orden">
                <option value="fecha">Fecha (con saldo del tanque)</option><option value="vale">N° de vale</option><option value="maquina">Máquina</option></select></label>
            <label class="ancho" style="flex-direction:row;align-items:center;gap:8px;font-weight:500"><input type="checkbox" name="anulados" value="true" style="min-height:auto"> Incluir los movimientos anulados (tachados)</label>
            <div class="ancho"><span style="font-size:.82rem;font-weight:600;color:#334155">Qué incluir <small>(el resumen de los tanques va siempre)</small></span>
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:6px;margin-top:6px">
                    ${CB_SECCIONES.map(([k, t, ayuda]) => `<label style="flex-direction:row;align-items:flex-start;gap:8px;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;font-weight:600;cursor:pointer">
                        <input type="checkbox" name="sec" value="${k}" ${secciones.has(k) ? 'checked' : ''} style="min-height:auto;margin-top:2px">
                        <span>${t}<br><small>${ayuda}</small></span></label>`).join('')}
                </div></div>
            <div class="cb-error" role="alert"></div>
            ${_cbDatalist('cb-dl-rep-personas', d.sugerencias.entregado_a)}${_cbDatalist('cb-dl-rep-prov', d.sugerencias.proveedores)}
        </form>
        <div class="cb-modal-pie">
            <button type="button" class="cb-btn" data-cerrar>Cancelar</button>
            <button type="button" class="cb-btn" data-formato="xlsx"><i class="fas fa-file-excel" style="color:#15803d"></i> Excel</button>
            <button type="button" class="cb-btn primario" data-formato="pdf"><i class="fas fa-file-pdf"></i> Descargar PDF</button>
        </div>
    </div>`;
    document.body.appendChild(fondo);
    const f = fondo.querySelector('form');
    ['combustible', 'tipo', 'orden'].forEach(k => { if (guardado[k]) f[k].value = guardado[k]; });
    const cerrar = () => { document.removeEventListener('keydown', teclado, true); fondo.remove(); };
    const teclado = (e) => { if (e.key === 'Escape') { e.preventDefault(); cerrar(); } };
    document.addEventListener('keydown', teclado, true);
    fondo.querySelectorAll('[data-cerrar]').forEach(b => b.onclick = cerrar);
    fondo.querySelectorAll('[data-periodo]').forEach(b => b.onclick = () => {
        const [a, z] = _cbPeriodo(b.dataset.periodo);
        f.desde.value = a; f.hasta.value = z;
        fondo.querySelectorAll('[data-periodo]').forEach(x => x.classList.toggle('activo', x === b));
    });
    const error = fondo.querySelector('.cb-error');
    fondo.querySelectorAll('[data-formato]').forEach(btn => btn.onclick = async () => {
        error.style.display = 'none';
        if (!f.desde.value || !f.hasta.value) { error.textContent = 'Indique el periodo (desde y hasta)'; error.style.display = 'block'; return; }
        if (f.hasta.value < f.desde.value) { error.textContent = 'La fecha "hasta" es anterior a "desde"'; error.style.display = 'block'; return; }
        const secs = [...f.querySelectorAll('[name=sec]:checked')].map(x => x.value);
        const filtros = {
            desde: f.desde.value, hasta: f.hasta.value, combustible: f.combustible.value, tipo: f.tipo.value, equipo_id: f.equipo_id.value,
            persona: f.persona.value.trim(), proveedor: f.proveedor.value.trim(), orden: f.orden.value,
            anulados: f.anulados.checked ? 'true' : '', secciones: secs.join(',') || 'resumen'
        };
        // Recordar los filtros de este navegador (menos las fechas: cambian cada vez)
        try { localStorage.setItem('cbReporteFiltros', JSON.stringify({ combustible: filtros.combustible, tipo: filtros.tipo, orden: filtros.orden, secciones: secs })); } catch (_) { /* sin almacenamiento */ }
        const qs = new URLSearchParams(Object.entries(filtros).filter(([, x]) => x !== '' && x !== 'todos')).toString();
        const formato = btn.dataset.formato;
        const html = btn.innerHTML;
        btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generando…';
        try {
            const r = await fetch(`/api/combustible/reporte.${formato}?${qs}`, { credentials: 'include' });
            if (!r.ok) throw new Error(((await r.json().catch(() => ({}))).error) || 'No se pudo generar el reporte');
            const blob = await r.blob();
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `reporte_combustible_${filtros.desde}_al_${filtros.hasta}.${formato}`;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 10000);
            if (window.showToast) window.showToast('Reporte descargado', 'success');
        } catch (e) {
            error.textContent = e.message; error.style.display = 'block';
        } finally {
            btn.disabled = false; btn.innerHTML = html;
        }
    });
}

/** Balance del mes en Excel */
async function cbExcel(boton) {
    const html = boton.innerHTML;
    boton.disabled = true; boton.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generando…';
    try {
        const r = await fetch('/api/combustible/excel?mes=' + encodeURIComponent(_cb.mes), { credentials: 'include' });
        if (!r.ok) throw new Error(((await r.json().catch(() => ({}))).error) || 'No se pudo generar el Excel');
        const blob = await r.blob();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `balance_combustible_${_cb.mes}.xlsx`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } catch (e) {
        if (window.showToast) window.showToast(e.message, 'error'); else alert(e.message);
    } finally {
        boton.disabled = false; boton.innerHTML = html;
    }
}

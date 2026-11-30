/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPORTES DE COSECHA Y DESPACHOS (PDF / EXCEL) — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Ventana de filtros que abre el botón "Reportes" de Órdenes de Carga, para que
 * la administración baje el PDF o el Excel y lo pase a contabilidad.
 * API: GET /api/cosecha/reporte.pdf | reporte.xlsx (cosechaRoutes.js)
 */

const _rpEsc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _rpHoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });

const RP_SECCIONES = [
    ['detalle', 'Órdenes de carga', 'Cada camión con sus pesos de campo, balanza e industria'],
    ['destinos', 'Por destino', 'Silo o cliente: lo entregado y la merma de la industria'],
    ['transportadoras', 'Por transportadora', 'Viajes y toneladas por empresa (fletes)'],
    ['lotes', 'Por cultivo y lote', 'Toneladas, hectáreas y rendimiento'],
    ['pendientes', 'Pendientes', 'Borradores y órdenes sin balanza o sin guía'],
    ['firmas', 'Firmas', 'Elaborado, revisado y aprobado']
];

const _RP_CSS = `<style id="rp-css">
    .rp-fondo { position:fixed; inset:0; z-index:15000; background:rgba(15,23,42,.55); display:flex; align-items:center; justify-content:center; padding:16px; }
    .rp-modal { background:#fff; border-radius:14px; width:min(720px, 100%); max-height:92vh; display:flex; flex-direction:column; box-shadow:0 24px 60px rgba(15,23,42,.35); }
    .rp-cab { padding:14px 18px; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; gap:8px; }
    .rp-cab h3 { margin:0; font-size:1.05rem; }
    .rp-cuerpo { padding:14px 18px; overflow:auto; display:grid; grid-template-columns:1fr 1fr; gap:10px 12px; }
    .rp-cuerpo label { display:flex; flex-direction:column; gap:4px; font-size:.82rem; font-weight:600; color:#334155; }
    .rp-cuerpo .ancho { grid-column:1 / -1; }
    .rp-cuerpo input, .rp-cuerpo select { min-height:42px; padding:6px 10px; border:1px solid #cbd5e1; border-radius:8px; font:inherit; font-size:.92rem; font-weight:400; }
    .rp-cuerpo small { font-weight:400; color:#64748b; }
    .rp-pie { padding:12px 18px; border-top:1px solid #e2e8f0; display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap; }
    .rp-btn { min-height:40px; padding:0 14px; border:1px solid #cbd5e1; border-radius:8px; background:#fff; color:#334155; font:inherit; font-size:.86rem; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:6px; }
    .rp-btn.primario { background:#1b5e20; border-color:#1b5e20; color:#fff; }
    .rp-chip { min-height:34px; padding:0 12px; border:1px solid #cbd5e1; border-radius:99px; background:#fff; color:#334155; font:inherit; font-size:.82rem; cursor:pointer; }
    .rp-chip.activo { background:#0f172a; border-color:#0f172a; color:#fff; }
    .rp-secs { display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:6px; margin-top:6px; }
    .rp-secs label { flex-direction:row; align-items:flex-start; gap:8px; border:1px solid #e2e8f0; border-radius:8px; padding:8px 10px; cursor:pointer; }
    .rp-secs input { min-height:auto; margin-top:2px; }
    .rp-error { grid-column:1 / -1; background:#fef2f2; color:#991b1b; border-radius:8px; padding:9px 12px; font-size:.86rem; display:none; }
    @media (max-width: 560px) { .rp-cuerpo { grid-template-columns:1fr; } }
</style>`;

/** Rango de fechas de los atajos */
function _rpPeriodo(clave) {
    const hoy = _rpHoy();
    const d = new Date(hoy + 'T12:00:00Z');
    const iso = (x) => x.toISOString().slice(0, 10);
    const inicioMes = (x) => new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1));
    if (clave === 'semana') { const a = new Date(d); a.setUTCDate(a.getUTCDate() - 6); return [iso(a), hoy]; }
    if (clave === 'mes') return [iso(inicioMes(d)), hoy];
    if (clave === 'anterior') { const fin = inicioMes(d); fin.setUTCDate(0); return [iso(inicioMes(fin)), iso(fin)]; }
    if (clave === 'trimestre') { const a = inicioMes(d); a.setUTCMonth(a.getUTCMonth() - 2); return [iso(a), hoy]; }
    if (clave === 'anio') return [`${hoy.slice(0, 4)}-01-01`, hoy];
    return null;
}

async function ocReportes() {
    if (!document.getElementById('rp-css')) document.head.insertAdjacentHTML('beforeend', _RP_CSS);
    const valor = (id) => (document.getElementById(id) || {}).value || '';
    let guardado = {};
    try { guardado = JSON.parse(localStorage.getItem('ocReporteFiltros') || '{}'); } catch (_) { /* sin almacenamiento */ }
    const secciones = new Set(guardado.secciones || RP_SECCIONES.map(s => s[0]));
    // Por defecto: las fechas de la lista; si no hay, este mes
    const [mesDesde, mesHasta] = _rpPeriodo('mes');
    const desde = valor('oc-filtro-desde') || mesDesde;
    const hasta = valor('oc-filtro-hasta') || mesHasta;

    // Sugerencias para destino, transportadora y placa, de las órdenes ya cargadas
    let sug = { destinos: [], transportadoras: [], placas: [], lotes: [] };
    try {
        const r = await fetch('/api/cosecha/ordenes-carga', { credentials: 'include' });
        const lista = (await r.json()).ordenes || [];
        const unicos = (f) => [...new Set(lista.map(f).filter(Boolean).map(v => String(v).trim()))].sort();
        sug = { destinos: unicos(o => o.silo_destino || o.cliente), transportadoras: unicos(o => o.transportadora), placas: unicos(o => o.placa), lotes: unicos(o => o.lotes_cosechados) };
    } catch (_) { /* sin sugerencias */ }
    const dl = (id, valores) => `<datalist id="${id}">${valores.map(v => `<option value="${_rpEsc(v)}">`).join('')}</datalist>`;

    const fondo = document.createElement('div');
    fondo.className = 'rp-fondo';
    fondo.innerHTML = `<div class="rp-modal" role="dialog" aria-modal="true" aria-labelledby="rp-titulo">
        <div class="rp-cab"><h3 id="rp-titulo"><i class="fas fa-file-pdf"></i> Reporte de cosecha y despachos</h3>
            <button type="button" class="rp-btn" data-cerrar aria-label="Cerrar"><i class="fas fa-times"></i></button></div>
        <form class="rp-cuerpo" novalidate>
            <div class="ancho"><span style="font-size:.82rem;font-weight:600;color:#334155">Periodo (fecha de despacho)</span>
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">
                    ${[['semana', 'Últimos 7 días'], ['mes', 'Este mes'], ['anterior', 'Mes anterior'], ['trimestre', 'Últimos 3 meses'], ['anio', 'Este año']]
                        .map(([k, t]) => `<button type="button" class="rp-chip" data-periodo="${k}">${t}</button>`).join('')}
                </div></div>
            <label>Desde<input type="date" name="desde" value="${desde}" max="${_rpHoy()}" required></label>
            <label>Hasta<input type="date" name="hasta" value="${hasta}" max="${_rpHoy()}" required></label>
            <label>Estado<select name="estado">
                <option value="">Completas y borradores</option><option value="completa">Solo completas</option><option value="borrador">Solo borradores</option></select></label>
            <label>Cultivo<select name="cultivo"><option value="">Todos</option><option value="arroz">Arroz</option><option value="soya">Soya</option></select></label>
            <label>Destino (silo o cliente)<input type="text" name="destino" list="rp-dl-destinos" placeholder="Todos" maxlength="120"></label>
            <label>Transportadora<input type="text" name="transportadora" list="rp-dl-transp" placeholder="Todas" maxlength="120"></label>
            <label>Placa<input type="text" name="placa" list="rp-dl-placas" placeholder="Todas" maxlength="20"></label>
            <label>Lote<input type="text" name="lote" list="rp-dl-lotes" placeholder="Todos" maxlength="60"></label>
            <label class="ancho">Ordenar las órdenes por<select name="orden">
                <option value="fecha">Fecha de despacho</option><option value="oc">N° de orden</option><option value="destino">Destino</option><option value="transportadora">Transportadora</option></select></label>
            <div class="ancho"><span style="font-size:.82rem;font-weight:600;color:#334155">Qué incluir <small>(el resumen con los totales va siempre)</small></span>
                <div class="rp-secs">${RP_SECCIONES.map(([k, t, ayuda]) => `<label><input type="checkbox" name="sec" value="${k}" ${secciones.has(k) ? 'checked' : ''}>
                    <span>${t}<br><small>${ayuda}</small></span></label>`).join('')}</div></div>
            <div class="rp-error" role="alert"></div>
            ${dl('rp-dl-destinos', sug.destinos)}${dl('rp-dl-transp', sug.transportadoras)}${dl('rp-dl-placas', sug.placas)}${dl('rp-dl-lotes', sug.lotes)}
        </form>
        <div class="rp-pie">
            <button type="button" class="rp-btn" data-cerrar>Cancelar</button>
            <button type="button" class="rp-btn" data-formato="xlsx"><i class="fas fa-file-excel" style="color:#15803d"></i> Excel</button>
            <button type="button" class="rp-btn primario" data-formato="pdf"><i class="fas fa-file-pdf"></i> Descargar PDF</button>
        </div>
    </div>`;
    document.body.appendChild(fondo);
    const f = fondo.querySelector('form');
    f.estado.value = valor('oc-filtro-estado') || guardado.estado || '';
    f.cultivo.value = valor('oc-filtro-cultivo') || '';
    if (guardado.orden) f.orden.value = guardado.orden;

    const cerrar = () => { document.removeEventListener('keydown', teclado, true); fondo.remove(); };
    const teclado = (e) => { if (e.key === 'Escape') { e.preventDefault(); cerrar(); } };
    document.addEventListener('keydown', teclado, true);
    fondo.querySelectorAll('[data-cerrar]').forEach(b => b.onclick = cerrar);
    fondo.querySelectorAll('[data-periodo]').forEach(b => b.onclick = () => {
        const [a, z] = _rpPeriodo(b.dataset.periodo);
        f.desde.value = a; f.hasta.value = z;
        fondo.querySelectorAll('[data-periodo]').forEach(x => x.classList.toggle('activo', x === b));
    });
    const error = fondo.querySelector('.rp-error');
    fondo.querySelectorAll('[data-formato]').forEach(btn => btn.onclick = async () => {
        error.style.display = 'none';
        if (!f.desde.value || !f.hasta.value) { error.textContent = 'Indique el periodo (desde y hasta)'; error.style.display = 'block'; return; }
        if (f.hasta.value < f.desde.value) { error.textContent = 'La fecha "hasta" es anterior a "desde"'; error.style.display = 'block'; return; }
        const secs = [...f.querySelectorAll('[name=sec]:checked')].map(x => x.value);
        const filtros = {
            desde: f.desde.value, hasta: f.hasta.value, estado: f.estado.value, cultivo: f.cultivo.value,
            destino: f.destino.value.trim(), transportadora: f.transportadora.value.trim(), placa: f.placa.value.trim(), lote: f.lote.value.trim(),
            orden: f.orden.value, secciones: secs.join(',') || 'resumen'
        };
        try { localStorage.setItem('ocReporteFiltros', JSON.stringify({ estado: filtros.estado, orden: filtros.orden, secciones: secs })); } catch (_) { /* sin almacenamiento */ }
        const qs = new URLSearchParams(Object.entries(filtros).filter(([, x]) => x !== '')).toString();
        const formato = btn.dataset.formato;
        const html = btn.innerHTML;
        btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generando…';
        try {
            const r = await fetch(`/api/cosecha/reporte.${formato}?${qs}`, { credentials: 'include' });
            if (!r.ok) throw new Error(((await r.json().catch(() => ({}))).error) || 'No se pudo generar el reporte');
            const blob = await r.blob();
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `reporte_cosecha_${filtros.desde}_al_${filtros.hasta}.${formato}`;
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

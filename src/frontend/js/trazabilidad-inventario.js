/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * TRAZABILIDAD DE INSUMOS — ERP LaSierra360 (vista del contador)
 * ═══════════════════════════════════════════════════════════════════════════════
 * Qué producto salió de bodega y en qué orden de aplicación se usó:
 *   Salió (Nota de Salida) − Anulado − Devuelto (Devolución) = Consumo neto
 * comparado con lo que el descargo declara como aplicado. Solo lectura.
 * Datos: GET /api/inventario/trazabilidad (y /trazabilidad/excel).
 */
'use strict';

const _ti = {
    datos: null,          // { filas, porProducto, totales }
    productos: [],        // para el filtro (del primer pedido, sin filtros)
    filtros: { desde: '', hasta: '', campania: '', producto_id: '', q: '' },
    vista: 'orden'        // 'orden' | 'producto'
};

const _tiEsc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _tiNum = (n) => (n == null ? '—' : (Math.round(n * 1000) / 1000).toLocaleString('es-BO', { maximumFractionDigits: 3 }));
const _tiFecha = (f) => (f ? f.split('-').reverse().join('/') : '—');

const _TI_CSS = `<style>
    .ti-barra { display:flex; flex-wrap:wrap; gap:10px; align-items:flex-end; margin-bottom:14px; }
    .ti-barra label { display:flex; flex-direction:column; gap:4px; font-size:.78rem; font-weight:600; color:#475569; }
    .ti-barra input, .ti-barra select { min-height:42px; padding:0 10px; border:1px solid #cbd5e1; border-radius:8px; font:inherit; font-size:.9rem; background:#fff; color:#0f172a; }
    .ti-barra .ti-buscar { flex:1 1 220px; }
    .ti-barra .ti-buscar input { width:100%; }
    .ti-kpis { display:grid; grid-template-columns:repeat(auto-fit, minmax(160px, 1fr)); gap:10px; margin-bottom:14px; }
    .ti-kpi { background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:12px 14px; }
    .ti-kpi b { display:block; font-size:1.5rem; color:#0f172a; }
    .ti-kpi span { font-size:.82rem; color:#64748b; }
    .ti-kpi.alerta b { color:#b45309; }
    .ti-vistas { display:inline-flex; border:1px solid #cbd5e1; border-radius:10px; overflow:hidden; margin-bottom:12px; }
    .ti-vistas button { min-height:40px; padding:0 16px; border:none; background:#fff; color:#334155; font:inherit; font-weight:600; cursor:pointer; }
    .ti-vistas button.activo { background:#1b5e20; color:#fff; }
    .ti-orden { background:#fff; border:1px solid #e2e8f0; border-radius:12px; margin-bottom:12px; overflow:hidden; }
    .ti-orden-cab { display:flex; flex-wrap:wrap; gap:6px 18px; align-items:baseline; padding:12px 14px; background:#f8fafc; border-bottom:1px solid #e2e8f0; font-size:.88rem; color:#475569; }
    .ti-orden-cab strong { font-size:1rem; color:#0f172a; }
    .ti-tabla-cont { overflow-x:auto; }
    .ti-tabla { width:100%; border-collapse:collapse; font-size:.88rem; }
    .ti-tabla th { text-align:left; padding:8px 10px; background:#f1f5f9; color:#475569; font-size:.74rem; text-transform:uppercase; letter-spacing:.03em; white-space:nowrap; }
    .ti-tabla td { padding:8px 10px; border-top:1px solid #f1f5f9; vertical-align:top; }
    .ti-tabla td.num, .ti-tabla th.num { text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums; }
    .ti-tabla td small { display:block; color:#94a3b8; font-size:.75rem; }
    .ti-dif { font-weight:700; color:#b45309; }
    .ti-ok { color:#15803d; }
    .ti-sin { color:#94a3b8; font-style:italic; }
    .ti-tabla tr.ti-click { cursor:pointer; }
    .ti-tabla tr.ti-click:hover td { background:#f0fdf4; }
    .ti-vacio { text-align:center; padding:40px 16px; color:#64748b; background:#fff; border:1px dashed #cbd5e1; border-radius:12px; }
    .ti-nota { font-size:.8rem; color:#64748b; margin:4px 0 12px; }
</style>`;

async function loadTrazabilidadInsumos(container) {
    container.innerHTML = _TI_CSS + `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <div><h2 style="margin:0"><i class="fas fa-route"></i> Trazabilidad de Insumos</h2>
                <small style="color:#64748b">Qué producto salió de bodega y en qué orden de aplicación se usó</small></div>
            </div>
            <div class="header-actions">
                <button class="btn-secondary" id="ti-excel" onclick="tiExcel()" title="Con los filtros de fecha, campaña y producto"><i class="fas fa-file-excel"></i> Descargar Excel</button>
            </div>
        </div>
        <div class="app-content">
            <div class="ti-barra">
                <label>Salió desde<input type="date" id="ti-desde" value="${_tiEsc(_ti.filtros.desde)}" onchange="tiFiltro('desde', this.value)"></label>
                <label>Hasta<input type="date" id="ti-hasta" value="${_tiEsc(_ti.filtros.hasta)}" onchange="tiFiltro('hasta', this.value)"></label>
                <label>Campaña<select id="ti-campania" onchange="tiFiltro('campania', this.value)">
                    <option value="">Todas</option><option value="VERANO">Verano</option><option value="INVIERNO">Invierno</option>
                </select></label>
                <label>Producto<select id="ti-producto" onchange="tiFiltro('producto_id', this.value)"><option value="">Todos</option></select></label>
                <label class="ti-buscar">Buscar<input type="search" id="ti-q" placeholder="Orden, lote, quién ejecuta, nota de salida…" value="${_tiEsc(_ti.filtros.q)}" oninput="tiBuscar(this.value)"></label>
            </div>
            <div id="ti-kpis" class="ti-kpis"></div>
            <div class="ti-vistas" role="group" aria-label="Vista">
                <button type="button" data-vista="orden" onclick="tiVista('orden')">Por orden de aplicación</button>
                <button type="button" data-vista="producto" onclick="tiVista('producto')">Por producto</button>
            </div>
            <p class="ti-nota"><b>Consumo neto</b> = salió con la Nota de Salida − anulado − devuelto. <b>Diferencia</b> = consumo neto − lo que el descargo dice que se aplicó.</p>
            <div id="ti-lista"><div class="ti-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</div></div>
        </div>`;
    document.getElementById('ti-campania').value = _ti.filtros.campania;
    await tiCargar();
}

function _tiQuery() {
    const f = _ti.filtros;
    const p = new URLSearchParams();
    ['desde', 'hasta', 'campania', 'producto_id'].forEach(k => { if (f[k]) p.set(k, f[k]); });
    return p.toString();
}

async function tiCargar() {
    const lista = document.getElementById('ti-lista');
    try {
        const r = await fetch('/api/inventario/trazabilidad?' + _tiQuery(), { credentials: 'include' });
        const j = await r.json();
        if (!r.ok || !j.success) throw new Error(j.error || 'Error ' + r.status);
        _ti.datos = j.data;
        // La lista de productos del filtro se arma una vez, con todo lo que tuvo movimiento
        if (!_ti.productos.length && !_ti.filtros.producto_id) {
            _ti.productos = j.data.porProducto.map(p => ({ id: p.producto_id, nombre: p.producto, unidad: p.unidad }));
        }
        const sel = document.getElementById('ti-producto');
        if (sel) {
            sel.innerHTML = '<option value="">Todos</option>' + _ti.productos.map(p => `<option value="${p.id}">${_tiEsc(p.nombre)} (${_tiEsc(p.unidad)})</option>`).join('');
            sel.value = _ti.filtros.producto_id;
        }
        tiRender();
    } catch (e) {
        if (lista) lista.innerHTML = `<div class="ti-vacio">No se pudo cargar la trazabilidad: ${_tiEsc(e.message)}</div>`;
    }
}

/** Filas que pasan la búsqueda de texto (se filtra aquí, sin volver al servidor) */
function _tiFilas() {
    const q = _ti.filtros.q.trim().toLowerCase();
    const filas = (_ti.datos && _ti.datos.filas) || [];
    if (!q) return filas;
    return filas.filter(f => [f.numero_orden, f.lotes, f.ejecutor, f.tecnico, f.producto, f.notas_salida, f.devoluciones, f.descargos, f.cultivo]
        .some(v => String(v || '').toLowerCase().includes(q)));
}

function tiRender() {
    const filas = _tiFilas();
    const ordenes = new Set(filas.map(f => f.orden_id));
    const conDif = filas.filter(f => f.diferencia != null && Math.abs(f.diferencia) > 0.001).length;
    const sinDescargo = filas.filter(f => f.aplicado == null).length;
    document.getElementById('ti-kpis').innerHTML = `
        <div class="ti-kpi"><b>${ordenes.size}</b><span>órdenes de aplicación con productos</span></div>
        <div class="ti-kpi"><b>${new Set(filas.map(f => f.producto_id)).size}</b><span>productos usados</span></div>
        <div class="ti-kpi ${conDif ? 'alerta' : ''}"><b>${conDif}</b><span>con diferencia entre lo que salió y lo aplicado</span></div>
        <div class="ti-kpi ${sinDescargo ? 'alerta' : ''}"><b>${sinDescargo}</b><span>todavía sin descargo</span></div>`;
    document.querySelectorAll('.ti-vistas button').forEach(b => b.classList.toggle('activo', b.dataset.vista === _ti.vista));
    const lista = document.getElementById('ti-lista');
    if (!filas.length) {
        lista.innerHTML = '<div class="ti-vacio"><i class="fas fa-search"></i> No hay productos usados en órdenes con estos filtros.</div>';
        return;
    }
    lista.innerHTML = _ti.vista === 'producto' ? _tiHtmlPorProducto(filas) : _tiHtmlPorOrden(filas);
}

function _tiCeldaAplicado(f) {
    if (f.aplicado == null) return '<td class="num ti-sin">sin descargo</td><td class="num">—</td>';
    const dif = Math.abs(f.diferencia) > 0.001
        ? `<td class="num ti-dif" title="Salió y no volvió, pero el descargo no lo declara aplicado (o al revés)">${f.diferencia > 0 ? '+' : ''}${_tiNum(f.diferencia)}</td>`
        : '<td class="num ti-ok"><i class="fas fa-check"></i></td>';
    return `<td class="num">${_tiNum(f.aplicado)}<small>${_tiEsc(f.descargos)}</small></td>${dif}`;
}

function _tiHtmlPorOrden(filas) {
    const grupos = new Map();
    filas.forEach(f => { if (!grupos.has(f.orden_id)) grupos.set(f.orden_id, []); grupos.get(f.orden_id).push(f); });
    return [...grupos.values()].map(fs => {
        const o = fs[0];
        return `
        <div class="ti-orden">
            <div class="ti-orden-cab">
                <strong>${_tiEsc(o.numero_orden)}</strong>
                <span><i class="fas fa-truck-loading"></i> salió ${_tiFecha(o.fecha_salida)}</span>
                <span>${_tiEsc(o.campania || '')} · ${_tiEsc([o.cultivo, o.variedad].filter(Boolean).join(' '))}</span>
                <span><i class="fas fa-map-marker-alt"></i> ${_tiEsc(o.lotes || 'sin lotes')}${o.area_ha ? ' · ' + _tiNum(o.area_ha) + ' ha' : ''}</span>
                <span><i class="fas fa-user"></i> ${_tiEsc(o.ejecutor || '—')}</span>
            </div>
            <div class="ti-tabla-cont"><table class="ti-tabla">
                <thead><tr><th>Producto</th><th class="num">Salió</th><th class="num">Devuelto</th><th class="num">Consumo neto</th><th class="num">Aplicado (descargo)</th><th class="num">Diferencia</th></tr></thead>
                <tbody>${fs.map(f => `
                    <tr>
                        <td><b>${_tiEsc(f.producto)}</b><small>${_tiEsc(f.unidad)}</small></td>
                        <td class="num">${_tiNum(f.salida)}<small>${_tiEsc(f.notas_salida)}</small>${f.anulado ? `<small>anulado ${_tiNum(f.anulado)}</small>` : ''}</td>
                        <td class="num">${f.devuelto ? _tiNum(f.devuelto) : '—'}<small>${_tiEsc(f.devoluciones)}</small></td>
                        <td class="num"><b>${_tiNum(f.neto)}</b> ${_tiEsc(f.unidad)}</td>
                        ${_tiCeldaAplicado(f)}
                    </tr>`).join('')}
                </tbody>
            </table></div>
        </div>`;
    }).join('');
}

function _tiHtmlPorProducto(filas) {
    const mapa = new Map();
    filas.forEach(f => {
        const g = mapa.get(f.producto_id) || { id: f.producto_id, producto: f.producto, unidad: f.unidad, salida: 0, devuelto: 0, anulado: 0, neto: 0, aplicado: 0, conDesc: 0, ordenes: new Set() };
        g.salida += f.salida; g.devuelto += f.devuelto; g.anulado += f.anulado; g.neto += f.neto;
        if (f.aplicado != null) { g.aplicado += f.aplicado; g.conDesc++; }
        g.ordenes.add(f.numero_orden);
        mapa.set(f.producto_id, g);
    });
    const grupos = [...mapa.values()].sort((a, b) => a.producto.localeCompare(b.producto, 'es'));
    return `
        <div class="ti-tabla-cont" style="background:#fff;border:1px solid #e2e8f0;border-radius:12px">
        <table class="ti-tabla">
            <thead><tr><th>Producto</th><th>Órdenes</th><th class="num">Salió</th><th class="num">Devuelto</th><th class="num">Consumo neto</th><th class="num">Aplicado (descargo)</th></tr></thead>
            <tbody>${grupos.map(g => `
                <tr class="ti-click" onclick="tiVerProducto(${g.id})" title="Ver las órdenes donde se usó">
                    <td><b>${_tiEsc(g.producto)}</b><small>${_tiEsc(g.unidad)}</small></td>
                    <td>${g.ordenes.size}<small>${_tiEsc([...g.ordenes].slice(0, 4).join(', '))}${g.ordenes.size > 4 ? '…' : ''}</small></td>
                    <td class="num">${_tiNum(g.salida)}${g.anulado ? `<small>anulado ${_tiNum(g.anulado)}</small>` : ''}</td>
                    <td class="num">${g.devuelto ? _tiNum(g.devuelto) : '—'}</td>
                    <td class="num"><b>${_tiNum(g.neto)}</b> ${_tiEsc(g.unidad)}</td>
                    <td class="num">${g.conDesc ? _tiNum(g.aplicado) : '<span class="ti-sin">sin descargo</span>'}</td>
                </tr>`).join('')}
            </tbody>
        </table></div>`;
}

function tiFiltro(clave, valor) {
    _ti.filtros[clave] = valor || '';
    tiCargar();
}

let _tiTimer = null;
function tiBuscar(valor) {
    _ti.filtros.q = valor || '';
    clearTimeout(_tiTimer);
    _tiTimer = setTimeout(tiRender, 200);
}

function tiVista(v) { _ti.vista = v; tiRender(); }

/** Desde el resumen: ver ese producto orden por orden */
function tiVerProducto(id) {
    _ti.filtros.producto_id = String(id);
    _ti.vista = 'orden';
    tiCargar();
}

async function tiExcel() {
    const btn = document.getElementById('ti-excel');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generando…'; }
    try {
        const r = await fetch('/api/inventario/trazabilidad/excel?' + _tiQuery(), { credentials: 'include' });
        if (!r.ok) throw new Error('Error ' + r.status);
        const blob = await r.blob();
        const nombre = (/filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') || '') || [])[1] || 'trazabilidad_insumos.xlsx';
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = nombre;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) {
        alert('No se pudo descargar el Excel: ' + e.message);
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-file-excel"></i> Descargar Excel'; }
    }
}

window.loadTrazabilidadInsumos = loadTrazabilidadInsumos;

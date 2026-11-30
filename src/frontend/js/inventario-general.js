/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * INVENTARIO GENERAL — equipos, herramientas y bienes de Río Verde (con fotos)
 * ═══════════════════════════════════════════════════════════════════════════════
 * Vistas:
 *   inventario-general        listado (tarjetas con foto o tabla), filtros, resumen
 *   inventario-general-ficha  ficha de un ítem: fotos, datos, historial (alta y edición)
 * Distinto del inventario de agroquímicos: estos bienes no se consumen.
 */

const _ig = {
    categorias: [],
    propiedades: [],
    resumen: null,
    filtros: { q: '', categoria: '', estado: '', condicion: '', ubicacion: '', propiedad: '', bajas: false, revisar: false },
    modo: 'tarjetas',
    temporizador: null,
    carga: 0,
    listaSeq: 0,
    ficha: null,          // ítem abierto en la ficha
    fotosPendientes: []   // fotos elegidas antes de guardar un ítem nuevo
};
try { _ig.modo = localStorage.getItem('igModo') || 'tarjetas'; } catch (_) { }

const IG_CONDICION = {
    bueno: { t: 'Bueno', c: '#16a34a' }, regular: { t: 'Regular', c: '#ca8a04' }, malo: { t: 'Malo', c: '#dc2626' },
    en_reparacion: { t: 'En reparación', c: '#ea580c' }, de_baja: { t: 'De baja', c: '#64748b' }
};
const IG_UNIDADES = ['unidad', 'juego', 'par', 'kit', 'metro', 'litro', 'kg', 'rollo', 'caja'];

const _igEsc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _igNum = (n) => (n == null || n === '' ? '—' : Number(n).toLocaleString('es-BO', { maximumFractionDigits: 2 }));
const _igPuedeEditar = () => typeof currentUser !== 'undefined' && currentUser && ['administrador', 'gerente', 'contador'].includes(currentUser.rol);

async function _igJSON(url, opciones) {
    const res = await fetch(url, opciones);
    let data = {};
    try { data = await res.json(); } catch (_) { /* respuesta vacía */ }
    if (!res.ok || data.success === false) throw new Error(data.error || data.message || ('Error ' + res.status));
    return data.data;
}

const _IG_CSS = `<style>
.ig-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:14px}
.ig-kpi{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;cursor:pointer;text-align:left;font:inherit}
.ig-kpi:hover{border-color:#16a34a}.ig-kpi.activo{border-color:#16a34a;box-shadow:0 0 0 3px #dcfce7}
.ig-kpi b{display:block;font-size:1.45rem;color:#0f172a}.ig-kpi span{font-size:.78rem;color:#64748b}
.ig-kpi.alerta b{color:#b45309}.ig-kpi.peligro b{color:#dc2626}
.ig-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.ig-chip{--c:#64748b;border:1.5px solid #e2e8f0;background:#fff;border-radius:99px;padding:6px 12px;cursor:pointer;font-size:.85rem;display:inline-flex;gap:6px;align-items:center;color:#334155}
.ig-chip i{color:var(--c)}.ig-chip small{background:#f1f5f9;border-radius:99px;padding:0 7px;color:#64748b}
.ig-chip.activo{border-color:var(--c);background:color-mix(in srgb,var(--c) 10%,#fff);font-weight:600}
.ig-barra{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:14px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:10px}
.ig-barra input[type=search]{flex:1 1 240px;min-height:40px;padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px}
.ig-barra select{min-height:40px;padding:6px 8px;border:1px solid #cbd5e1;border-radius:8px;background:#fff}
.ig-barra label{display:flex;align-items:center;gap:6px;font-size:.85rem;color:#475569}
.ig-modos{display:flex;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;margin-left:auto}
.ig-modos button{border:none;background:#fff;padding:8px 12px;cursor:pointer;color:#64748b}.ig-modos button.activo{background:#1a472a;color:#fff}
.ig-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
.ig-card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;cursor:pointer;display:flex;flex-direction:column;transition:box-shadow .15s,transform .15s;text-align:left;padding:0;font:inherit;color:inherit}
.ig-card:hover{box-shadow:0 6px 18px rgba(15,23,42,.12);transform:translateY(-1px)}
.ig-card:focus-visible{outline:3px solid #16a34a}
.ig-foto{aspect-ratio:4/3;background:#f1f5f9 center/cover no-repeat;position:relative;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:2rem}
.ig-cod{position:absolute;top:8px;left:8px;background:rgba(15,23,42,.75);color:#fff;font:600 .72rem/1 monospace;padding:4px 7px;border-radius:6px}
.ig-cant{position:absolute;top:8px;right:8px;background:#fff;color:#0f172a;font-weight:700;font-size:.8rem;padding:3px 8px;border-radius:99px;box-shadow:0 1px 3px rgba(0,0,0,.2)}
.ig-cant.falta{background:#fef3c7;color:#92400e}
.ig-nfotos{position:absolute;bottom:8px;right:8px;background:rgba(15,23,42,.6);color:#fff;font-size:.7rem;padding:2px 7px;border-radius:99px}
.ig-cuerpo{padding:10px 12px;display:flex;flex-direction:column;gap:4px;flex:1}
.ig-cuerpo strong{font-size:.95rem;color:#0f172a;line-height:1.25}
.ig-sub{font-size:.78rem;color:#64748b}
.ig-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:auto;padding-top:6px}
.ig-tag{font-size:.7rem;padding:2px 8px;border-radius:99px;background:#f1f5f9;color:#475569;display:inline-flex;gap:4px;align-items:center}
.ig-dot{width:8px;height:8px;border-radius:50%;display:inline-block}
.ig-tabla{width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden;font-size:.86rem}
.ig-tabla th{background:#f8fafc;text-align:left;padding:10px;color:#475569;font-size:.75rem;text-transform:uppercase;letter-spacing:.04em}
.ig-tabla td{padding:8px 10px;border-top:1px solid #f1f5f9;vertical-align:middle}
.ig-tabla tr{cursor:pointer}.ig-tabla tbody tr:hover{background:#f8fafc}
.ig-mini{width:56px;height:42px;border-radius:6px;background:#f1f5f9 center/cover no-repeat;display:flex;align-items:center;justify-content:center;color:#cbd5e1}
.ig-vacio{text-align:center;padding:40px;color:#94a3b8;background:#fff;border-radius:12px;border:1px dashed #cbd5e1}
/* Ficha */
.ig-ficha{display:grid;grid-template-columns:minmax(280px,420px) 1fr;gap:16px;align-items:start}
@media(max-width:980px){.ig-ficha{grid-template-columns:1fr}}
.ig-panel{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:16px}
.ig-panel h3{margin:0 0 12px;font-size:1rem;color:#1a472a;display:flex;gap:8px;align-items:center}
.ig-principal{aspect-ratio:4/3;border-radius:10px;background:#f1f5f9 center/contain no-repeat;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:3rem;cursor:zoom-in}
.ig-thumbs{display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:6px;margin-top:8px}
.ig-thumb{position:relative;aspect-ratio:1;border-radius:8px;background:#f1f5f9 center/cover no-repeat;border:2px solid transparent;cursor:pointer;padding:0}
.ig-thumb.sel{border-color:#16a34a}
.ig-thumb .ig-estrella{position:absolute;top:3px;left:3px;color:#facc15;text-shadow:0 0 3px #000;font-size:.8rem}
.ig-foto-acciones{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.ig-btn{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:8px 12px;cursor:pointer;font-size:.85rem;color:#334155;min-height:40px;display:inline-flex;gap:6px;align-items:center}
.ig-btn:hover{background:#f8fafc}.ig-btn.prim{background:#1a472a;border-color:#1a472a;color:#fff}.ig-btn.prim:hover{background:#14532d}
.ig-btn.peligro{color:#b91c1c;border-color:#fecaca}.ig-btn:disabled{opacity:.5;cursor:default}
.ig-form{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px 14px}
.ig-form .ancho{grid-column:1/-1}
.ig-form label{display:flex;flex-direction:column;gap:4px;font-size:.78rem;font-weight:600;color:#475569}
.ig-form input,.ig-form select,.ig-form textarea{min-height:40px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font:inherit;font-size:.92rem;font-weight:400;color:#0f172a;background:#fff}
.ig-form textarea{min-height:72px;resize:vertical}
.ig-form input:disabled,.ig-form select:disabled,.ig-form textarea:disabled{background:#f8fafc;color:#334155}
.ig-seccion{grid-column:1/-1;font-size:.72rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#64748b;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin-top:6px}
.ig-hist{list-style:none;margin:0;padding:0;max-height:320px;overflow:auto}
.ig-hist li{border-left:3px solid #cbd5e1;padding:6px 10px;margin-bottom:8px;font-size:.84rem;white-space:pre-line}
.ig-hist li small{display:block;color:#94a3b8;font-size:.74rem}
.ig-hist li.alta{border-color:#16a34a}.ig-hist li.baja{border-color:#dc2626}.ig-hist li.foto{border-color:#2563eb}.ig-hist li.edicion{border-color:#ca8a04}.ig-hist li.mantenimiento{border-color:#0ea5e9}
.ig-aviso{background:#fef3c7;color:#92400e;border-radius:8px;padding:8px 12px;font-size:.85rem;margin-bottom:12px}
.ig-baja{background:#fee2e2;color:#991b1b;border-radius:8px;padding:8px 12px;font-size:.85rem;margin-bottom:12px}
.ig-visor{position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:10000;display:flex;align-items:center;justify-content:center;cursor:zoom-out}
.ig-visor img{max-width:94vw;max-height:92vh;border-radius:8px}
.ig-subiendo{font-size:.82rem;color:#0f766e;margin-top:6px}
.ig-modal-fondo{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px}
.ig-modal{background:#fff;border-radius:12px;max-width:440px;width:100%;max-height:90vh;overflow:auto;padding:20px}
.ig-modal h3{margin:0 0 14px;font-size:1.05rem;color:#0f172a}
.ig-modal .ig-form{grid-template-columns:1fr 1fr}
</style>`;

// ═══════════════════════════════════════════════════════════════════════════════
// LISTADO
// ═══════════════════════════════════════════════════════════════════════════════

async function loadInventarioGeneral(container) {
    const carga = ++_ig.carga;
    ++_ig.listaSeq;
    clearTimeout(_ig.temporizador);
    const vistaVigente = window.vigilarCargaVista ? window.vigilarCargaVista(container) : () => container.isConnected;
    const vigente = () => carga === _ig.carga && vistaVigente();
    window.registrarDiagnosticoVista?.('inventario-carga');
    const editar = _igPuedeEditar();
    container.innerHTML = _IG_CSS + `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <div><h2 style="margin:0"><i class="fas fa-toolbox"></i> Inventario General</h2>
                <small style="color:#64748b">Equipos, herramientas y bienes de Río Verde</small></div>
            </div>
            <div class="header-actions">
                <button class="btn-secondary" id="ig-exportar" onclick="igExportar()" title="Lo que está viendo, con los filtros aplicados"><i class="fas fa-file-excel"></i> Exportar lo filtrado</button>
                <button class="btn-secondary" id="ig-exportar-pdf" onclick="igExportar(true)" title="Todo el inventario ordenado por categoría, con fotos, usuario y hora de descarga"><i class="fas fa-file-pdf"></i> Descargar PDF</button>
                ${editar ? `<button class="btn-secondary" onclick="navigateTo('inventario-general-propiedades')" title="Quién es el dueño de cada bien (Río Verde o terceros), con su logo"><i class="fas fa-building"></i> Propiedades</button>` : ''}
                ${editar ? `<button class="btn-primary" onclick="igAbrirFicha('nuevo')"><i class="fas fa-plus"></i> Nuevo ítem</button>` : ''}
            </div>
        </div>
        <div class="app-content">
            <div id="ig-kpis" class="ig-kpis"></div>
            <div id="ig-chips" class="ig-chips"></div>
            <div class="ig-barra">
                <input type="search" id="ig-q" placeholder="Buscar por nombre, código, marca, serie, responsable o N° del papel…" value="${_igEsc(_ig.filtros.q)}" oninput="igBuscar(this.value)">
                <select id="ig-estado" onchange="igFiltro('estado', this.value)" aria-label="Estado">
                    <option value="">Nuevo y usado</option><option>Nuevo</option><option>Usado</option><option>Nuevo / Usado</option>
                </select>
                <select id="ig-condicion" onchange="igFiltro('condicion', this.value)" aria-label="Condición">
                    <option value="">Toda condición</option>
                    ${Object.entries(IG_CONDICION).filter(([k]) => k !== 'de_baja').map(([k, v]) => `<option value="${k}">${v.t}</option>`).join('')}
                    <option value="sin_evaluar">Sin evaluar</option>
                </select>
                <select id="ig-ubicacion" onchange="igFiltro('ubicacion', this.value)" aria-label="Ubicación"><option value="">Toda ubicación</option></select>
                <select id="ig-propiedad" onchange="igFiltro('propiedad', this.value)" aria-label="Propiedad"><option value="">Todo dueño</option></select>
                <label><input type="checkbox" id="ig-bajas" onchange="igFiltro('bajas', this.checked)"> Dados de baja</label>
                <div class="ig-modos" role="group" aria-label="Vista">
                    <button type="button" data-modo="tarjetas" onclick="igModo('tarjetas')" title="Tarjetas con foto"><i class="fas fa-th-large"></i></button>
                    <button type="button" data-modo="tabla" onclick="igModo('tabla')" title="Tabla"><i class="fas fa-list"></i></button>
                </div>
            </div>
            <div id="ig-lista"><div class="ig-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</div></div>
        </div>`;
    ['estado', 'condicion'].forEach(k => { const s = document.getElementById('ig-' + k); if (s) s.value = _ig.filtros[k]; });
    document.getElementById('ig-bajas').checked = _ig.filtros.bajas;
    document.querySelectorAll('.ig-modos button').forEach(b => b.classList.toggle('activo', b.dataset.modo === _ig.modo));
    try {
        const [cats, resumen, props] = await Promise.all([_igJSON('/api/inventario-general/categorias'), _igJSON('/api/inventario-general/resumen'), _igJSON('/api/inventario-general/propiedades')]);
        if (!vigente()) return;
        _ig.categorias = cats; _ig.resumen = resumen; _ig.propiedades = props;
    } catch (e) {
        if (!vigente()) return;
        document.getElementById('ig-lista').innerHTML = `<div class="ig-vacio">No se pudo cargar el inventario: ${_igEsc(e.message)}</div>`;
        return;
    }
    const selU = document.getElementById('ig-ubicacion');
    selU.innerHTML = '<option value="">Toda ubicación</option>' + (_ig.resumen.ubicaciones || []).map(u => `<option>${_igEsc(u)}</option>`).join('') + '<option value="sin_ubicacion">Sin ubicación</option>';
    selU.value = _ig.filtros.ubicacion;
    const selP = document.getElementById('ig-propiedad');
    selP.innerHTML = '<option value="">Todo dueño</option>' + _ig.propiedades.map(p => `<option value="${p.id}">${_igEsc(p.nombre)}</option>`).join('');
    selP.value = _ig.filtros.propiedad;
    _igRenderKpis();
    _igRenderChips();
    await igCargarLista();
}

function _igRenderKpis() {
    const r = _ig.resumen || {};
    const kpi = (clave, valor, texto, clase, accion) => `<button type="button" class="ig-kpi ${clase || ''} ${clave && _ig.filtros[clave] ? 'activo' : ''}" onclick="${accion}"><b>${valor}</b><span>${texto}</span></button>`;
    document.getElementById('ig-kpis').innerHTML =
        kpi('', _igNum(r.items), 'ítems activos', '', "igLimpiarFiltros()") +
        kpi('', _igNum(r.unidades), 'unidades en total', '', "igLimpiarFiltros()") +
        kpi('revisar', _igNum(r.incompletos), 'por completar (cantidad, condición o ubicación)', r.incompletos ? 'alerta' : '', "igFiltro('revisar', !_ig.filtros.revisar)") +
        kpi('', _igNum(r.sin_foto), 'sin foto', r.sin_foto ? 'alerta' : '', "igLimpiarFiltros()") +
        kpi('', _igNum(r.a_reparar), 'malos o en reparación', r.a_reparar ? 'peligro' : '', "igFiltro('condicion', 'malo')") +
        kpi('bajas', _igNum(r.bajas), 'dados de baja', '', "igFiltro('bajas', !_ig.filtros.bajas)") +
        (r.valor_bs || r.valor_usd ? kpi('', (r.valor_bs ? 'Bs ' + _igNum(r.valor_bs) : '') + (r.valor_usd ? (r.valor_bs ? ' + ' : '') + 'US$ ' + _igNum(r.valor_usd) : ''), 'valor estimado cargado', '', "igLimpiarFiltros()") : '');
}

function _igRenderChips() {
    const total = _ig.categorias.reduce((s, c) => s + c.items, 0);
    document.getElementById('ig-chips').innerHTML =
        `<button type="button" class="ig-chip ${!_ig.filtros.categoria ? 'activo' : ''}" onclick="igFiltro('categoria','')"><i class="fas fa-layer-group"></i> Todas <small>${total}</small></button>` +
        _ig.categorias.map(c => `<button type="button" class="ig-chip ${_ig.filtros.categoria === c.codigo ? 'activo' : ''}" style="--c:${c.color}" onclick="igFiltro('categoria','${c.codigo}')">
            <i class="fas ${_igEsc(c.icono)}"></i> ${_igEsc(c.nombre)} <small>${c.items}</small></button>`).join('');
}

async function igCargarLista() {
    const secuencia = ++_ig.listaSeq;
    const f = _ig.filtros;
    const qs = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => { if (v === true) qs.set(k, '1'); else if (v) qs.set(k, v); });
    const cont = document.getElementById('ig-lista');
    if (!cont) return;
    window.registrarDiagnosticoVista?.('inventario-listado');
    const vistaVigente = window.vigilarCargaVista ? window.vigilarCargaVista(cont) : () => cont.isConnected;
    const vigente = () => secuencia === _ig.listaSeq && vistaVigente() && document.getElementById('ig-lista') === cont;
    let items = [];
    try { items = await _igJSON('/api/inventario-general?' + qs.toString()); }
    catch (e) { if (vigente()) cont.innerHTML = `<div class="ig-vacio">${_igEsc(e.message)}</div>`; return; }
    if (!vigente()) return;
    if (!items.length) {
        cont.innerHTML = `<div class="ig-vacio"><i class="fas fa-search" style="font-size:2rem"></i><p>No hay ítems con esos filtros.</p></div>`;
        return;
    }
    const cond = (it) => it.condicion ? IG_CONDICION[it.condicion] : null;
    if (_ig.modo === 'tabla') {
        cont.innerHTML = `<div style="overflow-x:auto"><table class="ig-tabla"><thead><tr>
            <th></th><th>Código</th><th>Artículo</th><th>Categoría</th><th>Marca / modelo</th><th>Estado</th><th>Condición</th><th style="text-align:right">Cant.</th><th>Ubicación</th><th>Responsable</th><th></th></tr></thead><tbody>
            ${items.map(it => `<tr onclick="igAbrirFicha(${it.id})" tabindex="0" onkeydown="if(event.key==='Enter')igAbrirFicha(${it.id})">
                <td><div class="ig-mini" style="${it.foto ? `background-image:url('${_igEsc(it.foto)}')` : ''}">${it.foto ? '' : '<i class="fas fa-camera"></i>'}</div></td>
                <td style="font-family:monospace;white-space:nowrap">${_igEsc(it.codigo)}</td>
                <td><strong>${_igEsc(it.articulo)}</strong>${it.descripcion ? `<div class="ig-sub">${_igEsc(it.descripcion).slice(0, 90)}</div>` : ''}</td>
                <td><span class="ig-dot" style="background:${it.categoria_color}"></span> ${_igEsc(it.categoria)}</td>
                <td>${_igEsc([it.marca, it.modelo].filter(Boolean).join(' · ') || '—')}</td>
                <td>${_igEsc(it.estado)}</td>
                <td>${cond(it) ? `<span class="ig-dot" style="background:${cond(it).c}"></span> ${cond(it).t}` : '<span style="color:#94a3b8">Sin evaluar</span>'}</td>
                <td style="text-align:right;font-weight:600">${it.cantidad == null ? '<span style="color:#b45309">a confirmar</span>' : _igNum(it.cantidad) + ' <small style="color:#94a3b8">' + _igEsc(it.unidad) + '</small>'}</td>
                <td>${_igEsc(it.ubicacion || '—')}</td><td>${_igEsc(it.responsable || '—')}</td>
                <td><button type="button" class="ig-btn" style="padding:5px 8px;min-height:32px" title="Imprimir Kardex" onclick="event.stopPropagation(); igImprimirKardex(${it.id}, this)"><i class="fas fa-file-pdf"></i></button></td></tr>`).join('')}
            </tbody></table></div>`;
        return;
    }
    cont.innerHTML = `<div class="ig-grid">${items.map(it => `
        <button type="button" class="ig-card" onclick="igAbrirFicha(${it.id})">
            <div class="ig-foto" style="${it.foto ? `background-image:url('${_igEsc(it.foto)}')` : ''}">
                ${it.foto ? '' : `<i class="fas ${_igEsc(it.categoria_icono)}"></i>`}
                <span class="ig-cod">${_igEsc(it.codigo)}</span>
                <span class="ig-cant ${it.cantidad == null ? 'falta' : ''}">${it.cantidad == null ? '¿cant.?' : '× ' + _igNum(it.cantidad)}</span>
                ${it.fotos > 1 ? `<span class="ig-nfotos"><i class="fas fa-images"></i> ${it.fotos}</span>` : ''}
            </div>
            <div class="ig-cuerpo">
                <strong>${_igEsc(it.articulo)}</strong>
                <span class="ig-sub">${_igEsc([it.marca, it.modelo].filter(Boolean).join(' · ') || 'Sin marca')}</span>
                <div class="ig-tags">
                    <span class="ig-tag"><span class="ig-dot" style="background:${it.categoria_color}"></span>${_igEsc(it.categoria)}</span>
                    <span class="ig-tag">${_igEsc(it.estado)}</span>
                    ${cond(it) ? `<span class="ig-tag"><span class="ig-dot" style="background:${cond(it).c}"></span>${cond(it).t}</span>` : ''}
                    ${it.ubicacion ? `<span class="ig-tag"><i class="fas fa-map-marker-alt"></i>${_igEsc(it.ubicacion)}</span>` : ''}
                    ${it.propiedad_nombre && it.propiedad_nombre !== 'Río Verde' ? `<span class="ig-tag" style="background:#ede9fe;color:#5b21b6">${_igEsc(it.propiedad_nombre)}</span>` : ''}
                </div>
            </div>
        </button>`).join('')}</div>`;
}

function igBuscar(valor) {
    _ig.filtros.q = valor;
    clearTimeout(_ig.temporizador);
    _ig.temporizador = setTimeout(igCargarLista, 250);
}
function igFiltro(clave, valor) {
    _ig.filtros[clave] = valor;
    if (clave === 'condicion') { const s = document.getElementById('ig-condicion'); if (s) s.value = valor; }
    if (clave === 'bajas') { const c = document.getElementById('ig-bajas'); if (c) c.checked = !!valor; }
    _igRenderKpis(); _igRenderChips(); igCargarLista();
}
function igLimpiarFiltros() {
    clearTimeout(_ig.temporizador);
    _ig.filtros = { q: '', categoria: '', estado: '', condicion: '', ubicacion: '', propiedad: '', bajas: false, revisar: false };
    ['q', 'estado', 'condicion', 'ubicacion', 'propiedad'].forEach(k => { const el = document.getElementById('ig-' + k); if (el) el.value = ''; });
    const bajas = document.getElementById('ig-bajas');
    if (bajas) bajas.checked = false;
    _igRenderKpis(); _igRenderChips(); igCargarLista();
}
function igModo(m) {
    _ig.modo = m;
    try { localStorage.setItem('igModo', m); } catch (_) { }
    document.querySelectorAll('.ig-modos button').forEach(b => b.classList.toggle('activo', b.dataset.modo === m));
    igCargarLista();
}
/**
 * Descarga en Excel lo que se está viendo (respeta los filtros), con aviso de que salió.
 * pdf = todo el inventario activo en PDF, ordenado por categoría, con fotos, usuario y hora.
 */
async function igExportar(pdf) {
    const qs = new URLSearchParams();
    if (!pdf) Object.entries(_ig.filtros).forEach(([k, v]) => { if (v === true) qs.set(k, '1'); else if (v) qs.set(k, v); });
    const btn = document.getElementById(pdf ? 'ig-exportar-pdf' : 'ig-exportar');
    const antes = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generando…'; }
    try {
        const res = await fetch('/api/inventario-general/' + (pdf ? 'exportar-pdf' : 'exportar?' + qs.toString()), { credentials: 'include' });
        if (!res.ok) throw new Error('Error ' + res.status);
        const blob = await res.blob();
        const nombre = ((res.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/) || [])[1] || (pdf ? 'Inventario_General.pdf' : 'Inventario_General.xlsx');
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = nombre;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        const n = document.querySelectorAll('#ig-lista .ig-card, #ig-lista .ig-tabla tbody tr').length;
        if (window.showToast) window.showToast(pdf
            ? `PDF descargado: todo el inventario por categoría, con fotos (${nombre})`
            : `Excel descargado: ${n} ítem${n === 1 ? '' : 's'} (${nombre})`, 'success');
    } catch (e) {
        alert(`No se pudo generar el ${pdf ? 'PDF' : 'Excel'}: ` + e.message);
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = antes; }
    }
}
/** Kardex en PDF de un ítem: ficha completa + historial de movimientos */
async function igImprimirKardex(id, btn) {
    const antes = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>'; }
    try {
        const res = await fetch('/api/inventario-general/' + id + '/kardex-pdf', { credentials: 'include' });
        if (!res.ok) throw new Error('Error ' + res.status);
        const blob = await res.blob();
        const nombre = ((res.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/) || [])[1] || 'Kardex.pdf';
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = nombre;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        if (window.showToast) window.showToast('Kardex descargado: ' + nombre, 'success');
    } catch (e) {
        alert('No se pudo generar el kardex: ' + e.message);
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = antes; }
    }
}
function igAbrirFicha(id) {
    try { sessionStorage.setItem('igItemId', String(id)); } catch (_) { }
    navigateTo('inventario-general-ficha');
}

// ═══════════════════════════════════════════════════════════════════════════════
// FICHA (ver, editar, alta) — vista propia
// ═══════════════════════════════════════════════════════════════════════════════

async function loadInventarioGeneralFicha(container) {
    const carga = ++_ig.carga;
    ++_ig.listaSeq;
    clearTimeout(_ig.temporizador);
    const vistaVigente = window.vigilarCargaVista ? window.vigilarCargaVista(container) : () => container.isConnected;
    const vigente = () => carga === _ig.carga && vistaVigente();
    let id = 'nuevo';
    try { id = sessionStorage.getItem('igItemId') || 'nuevo'; } catch (_) { }
    const editar = _igPuedeEditar();
    if (id === 'nuevo' && !editar) return navigateTo('inventario-general');
    _ig.fotosPendientes = [];
    let item = { lista_fotos: [], historial: [], estado: 'Usado', unidad: 'unidad', moneda: 'Bs', activo: true, fecha_inventario: new Date().toISOString().slice(0, 10) };
    try {
        if (!_ig.categorias.length) _ig.categorias = await _igJSON('/api/inventario-general/categorias');
        _ig.propiedades = await _igJSON('/api/inventario-general/propiedades');
        if (!_ig.resumen) _ig.resumen = await _igJSON('/api/inventario-general/resumen');
        if (id !== 'nuevo') item = await _igJSON('/api/inventario-general/' + encodeURIComponent(id));
    } catch (e) {
        if (!vigente()) return;
        container.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><h3>No se pudo abrir el ítem</h3><p>${_igEsc(e.message)}</p>
            <button class="btn-secondary" onclick="navigateTo('inventario-general')">Volver</button></div>`;
        return;
    }
    if (!vigente()) return;
    _ig.ficha = item;
    const nuevo = id === 'nuevo';
    const dis = editar && item.activo ? '' : 'disabled';
    const f = (v) => (v == null ? '' : _igEsc(v));
    const fechaISO = (v) => (v ? String(v).slice(0, 10) : '');
    const opciones = (lista) => lista.map(x => `<option value="${_igEsc(x)}">`).join('');
    const faltan = !nuevo && [item.cantidad == null && 'la cantidad', !item.condicion && 'la condición', !item.ubicacion && 'la ubicación', !item.lista_fotos.length && 'una foto'].filter(Boolean);

    container.innerHTML = _IG_CSS + `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <div><h2 style="margin:0"><i class="fas fa-toolbox"></i> ${nuevo ? 'Nuevo ítem' : _igEsc(item.articulo)}</h2>
                <small style="color:#64748b">${nuevo ? 'Inventario General' : `<span style="font-family:monospace">${_igEsc(item.codigo)}</span> · ${_igEsc(item.categoria)}${item.numero_origen ? ' · N° ' + item.numero_origen + ' del inventario en papel' : ''}`}</small></div>
            </div>
            <div class="header-actions">
                ${!nuevo ? `<button class="btn-secondary" onclick="igImprimirKardex(${item.id}, this)"><i class="fas fa-file-pdf"></i> Imprimir Kardex</button>` : ''}
                <button class="btn-secondary" onclick="navigateTo('inventario-general')"><i class="fas fa-arrow-left"></i> Volver</button>
            </div>
        </div>
        <div class="app-content">
            ${!item.activo ? `<div class="ig-baja"><i class="fas fa-ban"></i> <strong>Dado de baja.</strong> ${_igEsc(item.motivo_baja || '')}</div>` : ''}
            ${faltan && faltan.length && item.activo ? `<div class="ig-aviso"><i class="fas fa-clipboard-check"></i> Falta completar: ${faltan.join(', ')}.</div>` : ''}
            <div class="ig-ficha">
                <div>
                    <div class="ig-panel">
                        <h3><i class="fas fa-camera"></i> Fotos</h3>
                        <div id="ig-galeria"></div>
                        ${editar && item.activo ? `
                        <div class="ig-foto-acciones">
                            <label class="ig-btn prim"><i class="fas fa-camera"></i> Tomar foto
                                <input type="file" accept="image/*" capture="environment" hidden onchange="igElegirFotos(this.files); this.value=''"></label>
                            <label class="ig-btn"><i class="fas fa-images"></i> Subir de la galería
                                <input type="file" accept="image/*" multiple hidden onchange="igElegirFotos(this.files); this.value=''"></label>
                        </div>
                        <div id="ig-subiendo" class="ig-subiendo"></div>` : ''}
                    </div>
                    ${nuevo ? '' : `
                    <div class="ig-panel" style="margin-top:16px">
                        <h3><i class="fas fa-history"></i> Historial</h3>
                        <ul class="ig-hist" id="ig-hist">${_igHtmlHistorial(item.historial)}</ul>
                    </div>`}
                </div>
                <form class="ig-panel" id="ig-form" onsubmit="event.preventDefault(); igGuardar();">
                    <h3><i class="fas fa-clipboard-list"></i> Datos del ítem</h3>
                    <div class="ig-form">
                        <div class="ig-seccion">Identificación</div>
                        <label>Categoría *<select name="categoria_id" required ${dis}>
                            <option value="">— Elegir —</option>
                            ${_ig.categorias.map(c => `<option value="${c.id}" ${String(item.categoria_id) === String(c.id) ? 'selected' : ''}>${_igEsc(c.nombre)}</option>`).join('')}</select></label>
                        <label class="ancho">Artículo *<input name="articulo" required maxlength="120" value="${f(item.articulo)}" placeholder="Ej: Motobomba de gasolina" ${dis}></label>
                        <label class="ancho">Descripción<textarea name="descripcion" maxlength="2000" placeholder="Color, medidas, potencia, accesorios…" ${dis}>${f(item.descripcion)}</textarea></label>
                        <label>Fabricante<input name="fabricante" maxlength="100" value="${f(item.fabricante)}" ${dis}></label>
                        <label>Marca<input name="marca" maxlength="80" value="${f(item.marca)}" ${dis}></label>
                        <label>Modelo<input name="modelo" maxlength="80" value="${f(item.modelo)}" ${dis}></label>
                        <label>N° de serie / Chasis<input name="numero_serie" maxlength="80" value="${f(item.numero_serie)}" ${dis}></label>
                        <label>N° en el inventario en papel<small style="display:block;font-weight:400;color:#64748b">${nuevo ? 'Correlativo por propietario — se asigna solo al guardar' : 'Correlativo por propietario — cambia solo, al dar de baja o reactivar'}</small><input name="numero_origen" type="number" value="${f(item.numero_origen)}" placeholder="${nuevo ? 'Automático' : ''}" disabled></label>
                        <label>Código de activo fijo<input name="codigo_activo_fijo" maxlength="40" value="${f(item.codigo_activo_fijo)}" placeholder="Etiqueta/placa contable (opcional)" ${dis}></label>

                        <div class="ig-seccion">Estado y cantidad</div>
                        <label>Estado (cómo llegó)<select name="estado" ${dis}>${['Nuevo', 'Usado', 'Nuevo / Usado'].map(e => `<option ${item.estado === e ? 'selected' : ''}>${e}</option>`).join('')}</select></label>
                        <label>Condición (cómo está hoy)<select name="condicion" ${dis}>
                            <option value="">Sin evaluar</option>
                            ${Object.entries(IG_CONDICION).filter(([k]) => k !== 'de_baja' || item.condicion === 'de_baja').map(([k, v]) => `<option value="${k}" ${item.condicion === k ? 'selected' : ''}>${v.t}</option>`).join('')}</select></label>
                        <label>Cantidad<input name="cantidad" type="number" min="0" step="0.01" value="${f(item.cantidad)}" placeholder="a confirmar" oninput="igRecalcularMonto()" ${dis}></label>
                        <label>Unidad<select name="unidad" ${dis}>${IG_UNIDADES.map(u => `<option ${item.unidad === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label>

                        <div class="ig-seccion">Ubicación y responsable</div>
                        <label>Sección<input name="seccion" maxlength="100" value="${f(item.seccion)}" placeholder="Área o sección del equipo" ${dis}></label>
                        <label>Ubicación<input name="ubicacion" list="ig-ubicaciones" maxlength="80" value="${f(item.ubicacion)}" placeholder="Taller, galpón, vivienda, oficina…" ${dis}></label>
                        <datalist id="ig-ubicaciones">${opciones([...new Set(['Taller', 'Galpón', 'Vivienda', 'Oficina', 'Oficina Central', 'Cocina', 'Laboratorio', 'Campo', 'Depósito de combustible', ...((_ig.resumen && _ig.resumen.ubicaciones) || [])])])}</datalist>
                        <label>Responsable<input name="responsable" list="ig-responsables" maxlength="120" value="${f(item.responsable)}" placeholder="Quién lo tiene a cargo" ${dis}></label>
                        <datalist id="ig-responsables">${opciones((_ig.resumen && _ig.resumen.responsables) || [])}</datalist>
                        <label>Propiedad<span style="display:flex;gap:6px">
                            <select name="propiedad_id" id="ig-propiedad-id" style="flex:1" ${dis}>
                                ${_ig.propiedades.map(p => `<option value="${p.id}" ${String(item.propiedad_id) === String(p.id) || (!item.propiedad_id && p.nombre === 'Río Verde') ? 'selected' : ''}>${_igEsc(p.nombre)}${p.activo === false ? ' (inactiva)' : ''}</option>`).join('')}
                            </select>
                            ${dis ? '' : `<button type="button" class="ig-btn" style="padding:0 10px" title="Crear una propiedad nueva" onclick="igPropiedadRapida()"><i class="fas fa-plus"></i></button>`}
                        </span></label>

                        <div class="ig-seccion">Ficha técnica</div>
                        <label>Peso<input name="peso" maxlength="30" placeholder="Ej: 129 Kg" value="${f(item.peso)}" ${dis}></label>
                        <label>Altura<input name="altura" maxlength="30" placeholder="Ej: 90 cm" value="${f(item.altura)}" ${dis}></label>
                        <label>Ancho<input name="ancho" maxlength="30" placeholder="Ej: 30 cm" value="${f(item.ancho)}" ${dis}></label>
                        <label>Largo<input name="largo" maxlength="30" placeholder="Ej: 150 cm" value="${f(item.largo)}" ${dis}></label>
                        <label class="ancho">Características<textarea name="caracteristicas" maxlength="2000" placeholder="Características técnicas: motor, dimensiones, capacidad…" ${dis}>${f(item.caracteristicas)}</textarea></label>
                        <label class="ancho">Función<textarea name="funcion" maxlength="2000" placeholder="Para qué se usa / en qué labores" ${dis}>${f(item.funcion)}</textarea></label>

                        <div class="ig-seccion">Valor y fechas</div>
                        <label>Fecha de adquisición<input name="fecha_adquisicion" type="date" value="${fechaISO(item.fecha_adquisicion)}" ${dis}></label>
                        <label>Valor estimado (por unidad)<input name="valor_estimado" type="number" min="0" step="0.01" value="${f(item.valor_estimado)}" oninput="igRecalcularMonto()" ${dis}></label>
                        <label>Moneda<select name="moneda" onchange="igRecalcularMonto()" ${dis}><option ${item.moneda !== 'USD' ? 'selected' : ''}>Bs</option><option ${item.moneda === 'USD' ? 'selected' : ''}>USD</option></select></label>
                        <label>Fecha de inventario<input name="fecha_inventario" type="date" value="${fechaISO(item.fecha_inventario)}" ${dis}></label>
                        <label>Monto total de este ítem<input id="ig-monto-total" type="text" value="" disabled></label>

                        <label class="ancho">Observaciones<textarea name="observaciones" maxlength="2000" ${dis}>${f(item.observaciones)}</textarea></label>
                    </div>
                    ${editar ? `
                    <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;margin-top:16px">
                        <div style="display:flex;gap:8px;flex-wrap:wrap">${nuevo ? '' : (item.activo
                            ? `<button type="button" class="ig-btn" onclick="igAbrirMantenimiento()"><i class="fas fa-wrench"></i> Registrar mantenimiento</button>
                               <button type="button" class="ig-btn peligro" onclick="igDarDeBaja()"><i class="fas fa-ban"></i> Dar de baja</button>`
                            : `<button type="button" class="ig-btn" onclick="igReactivar()"><i class="fas fa-undo"></i> Volver a activar</button>`)}</div>
                        ${item.activo ? `<div style="display:flex;gap:8px">
                            <button type="button" class="ig-btn" onclick="navigateTo('inventario-general')">Cancelar</button>
                            <button type="submit" class="ig-btn prim" id="ig-guardar"><i class="fas fa-save"></i> ${nuevo ? 'Guardar ítem' : 'Guardar cambios'}</button>
                        </div>` : ''}
                    </div>` : ''}
                </form>
            </div>
        </div>`;
    _igRenderGaleria(0);
    igRecalcularMonto();
}

/** Monto total del ítem = cantidad × valor estimado por unidad, en vivo mientras se llena el formulario */
function igRecalcularMonto() {
    const form = document.getElementById('ig-form');
    const salida = document.getElementById('ig-monto-total');
    if (!form || !salida) return;
    const cantidad = Number(form.cantidad?.value) || 0;
    const valorUnitario = Number(form.valor_estimado?.value) || 0;
    const moneda = form.moneda?.value || 'Bs';
    const total = cantidad * valorUnitario;
    salida.value = total > 0 ? `${moneda} ${_igNum(total)}` : '—';
}

/** Crear una propiedad nueva sin salir de la ficha, y dejarla seleccionada */
async function igPropiedadRapida() {
    const nombre = prompt('Nombre de la nueva propiedad (quién es el dueño del bien):');
    if (!nombre || !nombre.trim()) return;
    try {
        const p = await _igJSON('/api/inventario-general/propiedades', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre: nombre.trim() })
        });
        _ig.propiedades = await _igJSON('/api/inventario-general/propiedades');
        const sel = document.getElementById('ig-propiedad-id');
        if (sel) {
            sel.innerHTML = _ig.propiedades.map(x => `<option value="${x.id}">${_igEsc(x.nombre)}</option>`).join('');
            sel.value = p.id;
        }
        if (window.showToast) window.showToast(`Propiedad "${p.nombre}" creada`, 'success');
    } catch (e) { alert('No se pudo crear la propiedad: ' + e.message); }
}

/** Historial de la ficha */
function _igHtmlHistorial(historial) {
    return (historial || []).map(h => `<li class="${_igEsc(h.tipo)}">${_igEsc(h.detalle)}<small>${_igEsc(h.usuario || '')} · ${new Date(h.created_at).toLocaleString('es-BO')}</small></li>`).join('') || '<li>Sin movimientos.</li>';
}

/**
 * Tras subir, quitar o elegir la foto principal se refrescan solo la galería y el
 * historial: lo que se esté escribiendo en el formulario (sin guardar) no se pierde.
 */
async function _igRefrescarFotos(seleccion) {
    const item = await _igJSON('/api/inventario-general/' + _ig.ficha.id);
    _ig.ficha.lista_fotos = item.lista_fotos;
    _ig.ficha.historial = item.historial;
    _igRenderGaleria(seleccion == null ? 0 : seleccion);
    const h = document.getElementById('ig-hist');
    if (h) h.innerHTML = _igHtmlHistorial(item.historial);
}

function _igRenderGaleria(sel) {
    const cont = document.getElementById('ig-galeria');
    if (!cont || !_ig.ficha) return;
    const fotos = [..._ig.ficha.lista_fotos.map(f => ({ ...f, guardada: true })), ..._ig.fotosPendientes.map((p, i) => ({ url: p.url, pendiente: i }))];
    const editar = _igPuedeEditar() && _ig.ficha.activo;
    const actual = fotos[Math.min(sel, fotos.length - 1)];
    cont.innerHTML = `
        <div class="ig-principal" style="${actual ? `background-image:url('${_igEsc(actual.url)}')` : ''}" ${actual ? `onclick="igVerFoto('${_igEsc(actual.url)}')"` : ''}>${actual ? '' : '<i class="fas fa-camera"></i>'}</div>
        ${fotos.length ? `<div class="ig-thumbs">${fotos.map((f, i) => `
            <button type="button" class="ig-thumb ${i === Math.min(sel, fotos.length - 1) ? 'sel' : ''}" style="background-image:url('${_igEsc(f.url)}')" onclick="_igRenderGaleria(${i})" title="${f.pendiente != null ? 'Se sube al guardar' : (f.es_principal ? 'Foto principal' : '')}">
                ${f.es_principal ? '<span class="ig-estrella"><i class="fas fa-star"></i></span>' : ''}${f.pendiente != null ? '<span class="ig-estrella" style="color:#fff"><i class="fas fa-clock"></i></span>' : ''}
            </button>`).join('')}</div>` : '<p style="color:#94a3b8;font-size:.85rem;margin:8px 0 0">Sin fotos todavía.</p>'}
        ${editar && actual ? `<div class="ig-foto-acciones">
            ${actual.guardada && !actual.es_principal ? `<button type="button" class="ig-btn" onclick="igFotoPrincipal(${actual.id})"><i class="fas fa-star"></i> Usar como principal</button>` : ''}
            <button type="button" class="ig-btn peligro" onclick="${actual.guardada ? `igBorrarFoto(${actual.id})` : `igQuitarPendiente(${actual.pendiente})`}"><i class="fas fa-trash-alt"></i> Quitar esta foto</button>
        </div>` : ''}`;
}

function igVerFoto(url) {
    const v = document.createElement('div');
    v.className = 'ig-visor';
    v.innerHTML = `<img src="${_igEsc(url)}" alt="Foto del ítem">`;
    v.onclick = () => v.remove();
    document.body.appendChild(v);
}

/** Achica la foto en el navegador (lado mayor 1600 px, JPEG): una foto de celular de 5 MB queda en ~300 KB */
function _igComprimir(archivo) {
    return new Promise((resolve) => {
        const url = URL.createObjectURL(archivo);
        const img = new Image();
        img.onload = () => {
            const max = 1600, esc = Math.min(1, max / Math.max(img.width, img.height));
            const c = document.createElement('canvas');
            c.width = Math.round(img.width * esc); c.height = Math.round(img.height * esc);
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            c.toBlob(b => { URL.revokeObjectURL(url); resolve(b || archivo); }, 'image/jpeg', 0.82);
        };
        img.onerror = () => { URL.revokeObjectURL(url); resolve(archivo); };
        img.src = url;
    });
}

async function igElegirFotos(lista) {
    const archivos = [...(lista || [])].filter(a => /^image\//.test(a.type)).slice(0, 8);
    if (!archivos.length) return;
    const aviso = document.getElementById('ig-subiendo');
    if (aviso) aviso.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Preparando ' + archivos.length + ' foto(s)…';
    const blobs = await Promise.all(archivos.map(_igComprimir));
    if (!_ig.ficha.id) {
        // Ítem nuevo: las fotos esperan a que se guarde
        blobs.forEach(b => _ig.fotosPendientes.push({ blob: b, url: URL.createObjectURL(b) }));
        if (aviso) aviso.textContent = 'Las fotos se suben al guardar el ítem.';
        _igRenderGaleria(_ig.fotosPendientes.length - 1);
        return;
    }
    try {
        await _igSubir(_ig.ficha.id, blobs);
        if (aviso) aviso.textContent = '';
        if (window.showToast) window.showToast('Foto(s) agregada(s)', 'success');
        await _igRefrescarFotos(_ig.ficha.lista_fotos.length);   // muestra la recién subida
    } catch (e) {
        if (aviso) aviso.textContent = '';
        alert('No se pudieron subir las fotos: ' + e.message);
    }
}

async function _igSubir(id, blobs) {
    const fd = new FormData();
    blobs.forEach((b, i) => fd.append('fotos', b, `foto-${i + 1}.jpg`));
    return _igJSON('/api/inventario-general/' + id + '/fotos', { method: 'POST', body: fd });
}

function igQuitarPendiente(i) {
    const p = _ig.fotosPendientes.splice(i, 1)[0];
    if (p) URL.revokeObjectURL(p.url);
    _igRenderGaleria(0);
}

async function igFotoPrincipal(fotoId) {
    try {
        await _igJSON(`/api/inventario-general/${_ig.ficha.id}/fotos/${fotoId}/principal`, { method: 'PATCH' });
        await _igRefrescarFotos(0);
    } catch (e) { alert(e.message); }
}

async function igBorrarFoto(fotoId) {
    if (!confirm('¿Quitar esta foto del ítem?')) return;
    try {
        await _igJSON(`/api/inventario-general/${_ig.ficha.id}/fotos/${fotoId}`, { method: 'DELETE' });
        await _igRefrescarFotos(0);
    } catch (e) { alert(e.message); }
}

async function igGuardar() {
    const form = document.getElementById('ig-form');
    const datos = Object.fromEntries(new FormData(form).entries());
    const btn = document.getElementById('ig-guardar');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando…'; }
    try {
        const nuevo = !_ig.ficha.id;
        const r = await _igJSON('/api/inventario-general' + (nuevo ? '' : '/' + _ig.ficha.id), {
            method: nuevo ? 'POST' : 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos)
        });
        if (nuevo && _ig.fotosPendientes.length) {
            await _igSubir(r.id, _ig.fotosPendientes.map(p => p.blob));
            _ig.fotosPendientes.forEach(p => URL.revokeObjectURL(p.url));
            _ig.fotosPendientes = [];
        }
        _ig.resumen = null;
        if (window.showToast) window.showToast(nuevo ? `Ítem ${r.codigo} guardado` : (r.cambios ? 'Cambios guardados' : 'Sin cambios'), 'success');
        try { sessionStorage.setItem('igItemId', String(r.id)); } catch (_) { }
        loadInventarioGeneralFicha(document.getElementById('app-content'));
    } catch (e) {
        alert('No se pudo guardar: ' + e.message);
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-save"></i> Guardar'; }
    }
}

async function igDarDeBaja() {
    const motivo = prompt('Motivo de la baja (se perdió, se rompió sin arreglo, se vendió…):');
    if (!motivo || !motivo.trim()) return;
    try {
        await _igJSON(`/api/inventario-general/${_ig.ficha.id}/baja`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ motivo }) });
        _ig.resumen = null;
        loadInventarioGeneralFicha(document.getElementById('app-content'));
    } catch (e) { alert(e.message); }
}

async function igReactivar() {
    if (!confirm('¿Volver a activar este ítem en el inventario?')) return;
    try {
        await _igJSON(`/api/inventario-general/${_ig.ficha.id}/reactivar`, { method: 'POST' });
        _ig.resumen = null;
        loadInventarioGeneralFicha(document.getElementById('app-content'));
    } catch (e) { alert(e.message); }
}

/** Modal para registrar un mantenimiento: fecha, servicio, motivo, responsable y costo */
function igAbrirMantenimiento() {
    const hoy = new Date().toISOString().slice(0, 10);
    const fondo = document.createElement('div');
    fondo.className = 'ig-modal-fondo';
    fondo.innerHTML = `
        <div class="ig-modal">
            <h3><i class="fas fa-wrench"></i> Registrar mantenimiento</h3>
            <form id="ig-mant-form" onsubmit="event.preventDefault(); igGuardarMantenimiento();">
                <div class="ig-form">
                    <label>Fecha<input type="date" id="ig-mant-fecha" value="${hoy}" required></label>
                    <label>Responsable<input type="text" id="ig-mant-responsable" maxlength="120"></label>
                    <label class="ancho">Servicio realizado *<input type="text" id="ig-mant-servicio" maxlength="500" placeholder="Ej: cambio de aceite y filtro" required></label>
                    <label class="ancho">Motivo<input type="text" id="ig-mant-motivo" maxlength="500" placeholder="Ej: mantenimiento preventivo cada 1000 km"></label>
                    <label>Costo<input type="number" id="ig-mant-costo" min="0" step="0.01"></label>
                    <label>Moneda<select id="ig-mant-moneda"><option>Bs</option><option>USD</option></select></label>
                </div>
                <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
                    <button type="button" class="ig-btn" onclick="this.closest('.ig-modal-fondo').remove()">Cancelar</button>
                    <button type="submit" class="ig-btn prim" id="ig-mant-guardar"><i class="fas fa-save"></i> Guardar</button>
                </div>
            </form>
        </div>`;
    document.body.appendChild(fondo);
}

async function igGuardarMantenimiento() {
    const btn = document.getElementById('ig-mant-guardar');
    btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando…';
    try {
        await _igJSON(`/api/inventario-general/${_ig.ficha.id}/mantenimiento`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                fecha: document.getElementById('ig-mant-fecha').value,
                servicio: document.getElementById('ig-mant-servicio').value,
                motivo: document.getElementById('ig-mant-motivo').value,
                responsable: document.getElementById('ig-mant-responsable').value,
                costo: document.getElementById('ig-mant-costo').value,
                moneda: document.getElementById('ig-mant-moneda').value
            })
        });
        document.querySelector('.ig-modal-fondo')?.remove();
        if (window.showToast) window.showToast('Mantenimiento registrado', 'success');
        loadInventarioGeneralFicha(document.getElementById('app-content'));
    } catch (e) {
        alert('No se pudo registrar: ' + e.message);
        btn.disabled = false; btn.innerHTML = '<i class="fas fa-save"></i> Guardar';
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROPIEDADES — quién es el dueño de cada bien (Río Verde o un tercero), con logo
// ═══════════════════════════════════════════════════════════════════════════════

async function loadInventarioGeneralPropiedades(container) {
    const editar = _igPuedeEditar();
    if (!editar) return navigateTo('inventario-general');
    container.innerHTML = _IG_CSS + `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <div><h2 style="margin:0"><i class="fas fa-building"></i> Propiedades</h2>
                <small style="color:#64748b">Quién es el dueño de cada bien del Inventario General</small></div>
            </div>
            <div class="header-actions">
                <button class="btn-secondary" onclick="navigateTo('inventario-general')"><i class="fas fa-arrow-left"></i> Volver</button>
                <button class="btn-primary" onclick="igPropCrear()"><i class="fas fa-plus"></i> Nueva propiedad</button>
            </div>
        </div>
        <div class="app-content">
            <div id="ig-prop-lista" class="ig-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</div>
        </div>
        <input type="file" id="ig-prop-logo-input" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden>`;
    await igPropCargar();
}

async function igPropCargar() {
    const cont = document.getElementById('ig-prop-lista');
    if (!cont) return;
    try {
        _ig.propiedades = await _igJSON('/api/inventario-general/propiedades');
    } catch (e) { cont.innerHTML = `<div class="ig-vacio">${_igEsc(e.message)}</div>`; return; }
    if (!document.getElementById('ig-prop-lista')) return;
    cont.innerHTML = `<div style="display:grid;gap:10px;max-width:760px">${_ig.propiedades.map(p => `
        <div class="ig-panel" style="display:flex;align-items:center;gap:14px;padding:12px 16px;${p.activo ? '' : 'opacity:.6'}">
            <div style="width:52px;height:52px;border-radius:8px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;overflow:hidden;flex:none">
                ${p.logo_url ? `<img src="${_igEsc(p.logo_url)}" style="width:100%;height:100%;object-fit:contain">` : `<i class="fas fa-building" style="color:#94a3b8;font-size:1.3rem"></i>`}
            </div>
            <div style="flex:1;min-width:0">
                <strong>${_igEsc(p.nombre)}</strong>${p.activo ? '' : ' <small style="color:#dc2626">(inactiva)</small>'}
                <div class="ig-sub">${p.items} ítem(s) activo(s)</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="ig-btn" title="Subir/cambiar logo" onclick="igPropSubirLogo(${p.id})"><i class="fas fa-image"></i></button>
                ${p.logo_url ? `<button type="button" class="ig-btn" title="Quitar logo" onclick="igPropQuitarLogo(${p.id})"><i class="fas fa-trash-alt"></i></button>` : ''}
                <button type="button" class="ig-btn" title="Renombrar" onclick="igPropRenombrar(${p.id}, '${_igEsc(p.nombre).replace(/'/g, "\\'")}')"><i class="fas fa-pen"></i></button>
                <button type="button" class="ig-btn" title="${p.activo ? 'Desactivar' : 'Activar'}" onclick="igPropToggleActivo(${p.id}, ${p.activo}, '${_igEsc(p.nombre).replace(/'/g, "\\'")}')"><i class="fas fa-${p.activo ? 'ban' : 'undo'}"></i></button>
            </div>
        </div>`).join('')}</div>`;
}

async function igPropCrear() {
    const nombre = prompt('Nombre de la nueva propiedad (quién es el dueño del bien):');
    if (!nombre || !nombre.trim()) return;
    try {
        await _igJSON('/api/inventario-general/propiedades', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre: nombre.trim() })
        });
        if (window.showToast) window.showToast('Propiedad creada', 'success');
        await igPropCargar();
    } catch (e) { alert('No se pudo crear: ' + e.message); }
}

async function igPropRenombrar(id, nombreActual) {
    const nombre = prompt('Nuevo nombre:', nombreActual);
    if (!nombre || !nombre.trim() || nombre.trim() === nombreActual) return;
    try {
        await _igJSON(`/api/inventario-general/propiedades/${id}`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre: nombre.trim(), activo: true })
        });
        await igPropCargar();
    } catch (e) { alert('No se pudo renombrar: ' + e.message); }
}

async function igPropToggleActivo(id, activoActual, nombre) {
    const accion = activoActual ? 'desactivar' : 'activar';
    if (!confirm(`¿${accion.charAt(0).toUpperCase() + accion.slice(1)} "${nombre}"?`)) return;
    try {
        await _igJSON(`/api/inventario-general/propiedades/${id}`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre, activo: !activoActual })
        });
        await igPropCargar();
    } catch (e) { alert('No se pudo guardar: ' + e.message); }
}

function igPropSubirLogo(id) {
    const input = document.getElementById('ig-prop-logo-input');
    if (!input) return;
    input.onchange = async () => {
        const archivo = input.files[0];
        input.value = '';
        if (!archivo) return;
        const fd = new FormData();
        fd.append('logo', archivo);
        try {
            await _igJSON(`/api/inventario-general/propiedades/${id}/logo`, { method: 'POST', body: fd });
            if (window.showToast) window.showToast('Logo guardado', 'success');
            await igPropCargar();
        } catch (e) { alert('No se pudo subir el logo: ' + e.message); }
    };
    input.click();
}

async function igPropQuitarLogo(id) {
    if (!confirm('¿Quitar el logo de esta propiedad?')) return;
    try {
        await _igJSON(`/api/inventario-general/propiedades/${id}/logo`, { method: 'DELETE' });
        await igPropCargar();
    } catch (e) { alert('No se pudo quitar: ' + e.message); }
}

window.loadInventarioGeneral = loadInventarioGeneral;
window.loadInventarioGeneralFicha = loadInventarioGeneralFicha;
window.loadInventarioGeneralPropiedades = loadInventarioGeneralPropiedades;

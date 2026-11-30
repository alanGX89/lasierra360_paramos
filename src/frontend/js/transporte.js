/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * TRANSPORTE AUTORIZADO (COSECHA) — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Reemplaza la "FICHA TECNICA RIO VERDE" en Excel:
 *   Autorizaciones · chofer + camión + vigencia → carnet en PDF con QR
 *   Camiones · Choferes · Empresas (con fotos y vencimientos de documentos)
 * El carnet se imprime (hoja A4) o se manda por WhatsApp al chofer o al cliente
 * con su enlace público /t/<token> (el mismo que abre el QR).
 * Datos: /api/transporte/*
 */
'use strict';

const _tr = { datos: null, pestana: 'autorizaciones', q: '' };

const _trEsc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _trFecha = (f) => (f ? String(f).slice(0, 10).split('-').reverse().join('/') : '—');
const _trHoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
const _trPuedeEditar = () => ['sysadmin', 'gerente', 'administrador'].includes(window.currentUser && window.currentUser.rol);
const TR_TIPOS_CAMION = ['Trailer', 'Semirremolque', 'Pamper blanco', 'Camión', 'Volqueta'];

const _TR_CSS = `<style>
    .tr-kpis { display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:10px; margin-bottom:14px; }
    .tr-kpi { background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:12px 14px; }
    .tr-kpi b { display:block; font-size:1.5rem; color:#0f172a; } .tr-kpi span { font-size:.82rem; color:#64748b; }
    .tr-kpi.alerta b { color:#b45309; } .tr-kpi.peligro b { color:#b91c1c; }
    .tr-tabs { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px; align-items:center; }
    .tr-tab { min-height:40px; padding:0 14px; border:1px solid #cbd5e1; border-radius:10px; background:#fff; color:#334155; font:inherit; font-weight:600; cursor:pointer; }
    .tr-tab.activo { background:#1b5e20; border-color:#1b5e20; color:#fff; }
    .tr-tabs input { flex:1 1 220px; min-height:40px; padding:0 12px; border:1px solid #cbd5e1; border-radius:10px; font:inherit; }
    .tr-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(320px, 1fr)); gap:12px; }
    .tr-card { background:#fff; border:1px solid #e2e8f0; border-radius:14px; overflow:hidden; display:flex; flex-direction:column; }
    .tr-card-cab { display:flex; gap:12px; padding:12px; }
    .tr-foto { width:64px; height:78px; border-radius:10px; object-fit:cover; background:#e2e8f0; flex:none; display:flex; align-items:center; justify-content:center; color:#94a3b8; font-weight:800; font-size:1.2rem; }
    .tr-card h4 { margin:0; font-size:1rem; color:#0f172a; }
    .tr-linea { font-size:.82rem; color:#475569; margin-top:2px; }
    .tr-placa { display:inline-block; border:2px solid #0f172a; border-radius:5px; padding:0 7px; font-weight:800; letter-spacing:.5px; font-size:.85rem; margin-top:4px; }
    .tr-estado { display:inline-block; border-radius:99px; padding:2px 10px; font-size:.72rem; font-weight:700; }
    .tr-estado.vigente { background:#dcfce7; color:#166534; } .tr-estado.vencida, .tr-estado.suspendida { background:#fee2e2; color:#991b1b; }
    .tr-estado.por_iniciar { background:#e0f2fe; color:#075985; }
    .tr-alerta { margin:0 12px 8px; font-size:.78rem; border-radius:8px; padding:6px 10px; background:#fffbeb; color:#92400e; }
    .tr-alerta.mal { background:#fef2f2; color:#991b1b; }
    .tr-acciones { display:flex; flex-wrap:wrap; gap:6px; padding:10px 12px; border-top:1px solid #f1f5f9; background:#f8fafc; margin-top:auto; }
    .tr-btn { min-height:38px; padding:0 12px; border:1px solid #cbd5e1; border-radius:8px; background:#fff; color:#334155; font:inherit; font-size:.82rem; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:6px; text-decoration:none; }
    .tr-btn:hover { border-color:#1b5e20; color:#1b5e20; }
    .tr-btn.wa { background:#16a34a; border-color:#16a34a; color:#fff; } .tr-btn.wa:hover { background:#15803d; color:#fff; }
    .tr-btn.primario { background:#1b5e20; border-color:#1b5e20; color:#fff; }
    .tr-vacio { text-align:center; padding:40px 16px; color:#64748b; background:#fff; border:1px dashed #cbd5e1; border-radius:12px; }
    .tr-tabla-cont { overflow-x:auto; background:#fff; border:1px solid #e2e8f0; border-radius:12px; }
    .tr-tabla { width:100%; border-collapse:collapse; font-size:.88rem; }
    .tr-tabla th { text-align:left; padding:8px 10px; background:#f1f5f9; color:#475569; font-size:.74rem; text-transform:uppercase; white-space:nowrap; }
    .tr-tabla td { padding:8px 10px; border-top:1px solid #f1f5f9; vertical-align:middle; }
    .tr-tabla img, .tr-tabla .tr-mini { width:46px; height:46px; object-fit:cover; border-radius:8px; }
    /* Foto del camión: franja arriba de la tarjeta, con la placa encima */
    .tr-camion { position:relative; height:150px; background:#e2e8f0; overflow:hidden; }
    .tr-camion img { width:100%; height:100%; object-fit:cover; display:block; cursor:zoom-in; }
    .tr-camion-sin { height:100%; display:flex; align-items:center; justify-content:center; gap:8px; color:#94a3b8; font-size:.85rem; }
    .tr-camion .tr-placa { position:absolute; left:10px; bottom:10px; margin:0; background:#fff; font-size:.95rem; box-shadow:0 2px 6px rgba(0,0,0,.3); }
    .tr-camion .tr-estado { position:absolute; right:10px; top:10px; box-shadow:0 2px 6px rgba(0,0,0,.2); }
    .tr-camion-mas { position:absolute; right:10px; bottom:10px; min-height:30px; padding:0 10px; border:none; border-radius:99px; background:rgba(15,23,42,.7); color:#fff; font:inherit; font-size:.75rem; cursor:pointer; }
    .tr-card .tr-foto { cursor:zoom-in; }
    .tr-fotos { display:flex; gap:6px; }
    .tr-fotos img { width:96px; height:64px; object-fit:cover; border-radius:8px; cursor:zoom-in; border:1px solid #e2e8f0; }
    .tr-fotos .tr-mini { width:96px; height:64px; border-radius:8px; background:#f1f5f9; color:#94a3b8; display:flex; align-items:center; justify-content:center; font-size:.72rem; }
    /* Visor de fotos */
    .tr-visor { position:fixed; inset:0; z-index:16000; background:rgba(15,23,42,.9); display:flex; flex-direction:column; align-items:center; justify-content:center; padding:16px; gap:12px; }
    .tr-visor img { max-width:100%; max-height:calc(100vh - 120px); border-radius:10px; object-fit:contain; }
    .tr-visor-pie { display:flex; gap:8px; align-items:center; color:#e2e8f0; font-size:.9rem; flex-wrap:wrap; justify-content:center; }
    .tr-visor button { min-height:42px; min-width:42px; padding:0 14px; border:1px solid rgba(255,255,255,.3); border-radius:10px; background:rgba(255,255,255,.1); color:#fff; font:inherit; cursor:pointer; }
    .tr-modal-fondo { position:fixed; inset:0; z-index:15000; background:rgba(15,23,42,.55); display:flex; align-items:center; justify-content:center; padding:16px; }
    .tr-modal { background:#fff; border-radius:14px; width:min(620px, 100%); max-height:92vh; display:flex; flex-direction:column; box-shadow:0 24px 60px rgba(15,23,42,.35); }
    .tr-modal-cab { padding:14px 18px; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; }
    .tr-modal-cab h3 { margin:0; font-size:1.05rem; }
    .tr-modal-cuerpo { padding:14px 18px; overflow:auto; display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:12px; }
    .tr-modal-cuerpo label { display:flex; flex-direction:column; gap:4px; font-size:.8rem; font-weight:600; color:#334155; }
    .tr-modal-cuerpo .ancho { grid-column:1 / -1; }
    .tr-modal-cuerpo input, .tr-modal-cuerpo select, .tr-modal-cuerpo textarea { min-height:42px; padding:6px 10px; border:1px solid #cbd5e1; border-radius:8px; font:inherit; font-size:.9rem; }
    .tr-modal-cuerpo small { font-weight:400; color:#64748b; }
    .tr-modal-pie { padding:12px 18px; border-top:1px solid #e2e8f0; display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap; }
    @media (max-width: 560px) { .tr-modal-cuerpo { grid-template-columns:1fr; } }
</style>`;

async function loadTransporte(container) {
    const editar = _trPuedeEditar();
    container.innerHTML = _TR_CSS + `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <div><h2 style="margin:0"><i class="fas fa-id-card"></i> Transporte Autorizado</h2>
                <small style="color:#64748b">Camiones y choferes autorizados para la cosecha, con su carnet</small></div>
            </div>
            <div class="header-actions">
                <button type="button" class="btn-secondary" onclick="trEnlaceTodos()" title="Un enlace para ver el PDF con todos los carnets vigentes, sin iniciar sesión (cliente, garita, balanza)"><i class="fas fa-link"></i> Enlace de todos</button>
                <button type="button" class="btn-secondary" onclick="trImprimirCarnets(this)" title="Descarga en PDF una hoja A4 con todos los carnets vigentes, para recortar y plastificar"><i class="fas fa-file-pdf"></i> Imprimir carnets (PDF)</button>
                ${editar ? `<button class="btn-primary" onclick="trNuevaAutorizacion()"><i class="fas fa-plus"></i> Nueva autorización</button>` : ''}
            </div>
        </div>
        <div class="app-content">
            <div id="tr-kpis" class="tr-kpis"></div>
            <div class="tr-tabs" role="tablist">
                ${[['autorizaciones', 'Autorizaciones'], ['camiones', 'Camiones'], ['choferes', 'Choferes'], ['empresas', 'Empresas']].map(([k, t]) =>
                    `<button type="button" class="tr-tab" data-pestana="${k}" onclick="trPestana('${k}')">${t}</button>`).join('')}
                <input type="search" id="tr-q" placeholder="Buscar placa, chofer, C.I. o empresa…" value="${_trEsc(_tr.q)}" oninput="trBuscar(this.value)">
            </div>
            <div id="tr-lista"><div class="tr-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</div></div>
        </div>`;
    await trCargar();
}

async function trCargar() {
    try {
        const r = await fetch('/api/transporte/resumen', { credentials: 'include' });
        const j = await r.json();
        if (!r.ok || !j.success) throw new Error(j.error || 'Error ' + r.status);
        _tr.datos = j.data;
        trRender();
    } catch (e) {
        const el = document.getElementById('tr-lista');
        if (el) el.innerHTML = `<div class="tr-vacio">No se pudo cargar: ${_trEsc(e.message)}</div>`;
    }
}

function trPestana(p) { _tr.pestana = p; trRender(); }
let _trTimer = null;
function trBuscar(v) { _tr.q = v || ''; clearTimeout(_trTimer); _trTimer = setTimeout(trRender, 200); }

const _trCoincide = (...campos) => { const q = _tr.q.trim().toLowerCase(); return !q || campos.some(c => String(c || '').toLowerCase().includes(q)); };

function trRender() {
    const d = _tr.datos;
    if (!d || !document.getElementById('tr-kpis')) return;   // ya se salió del módulo
    const vigentes = d.autorizaciones.filter(a => a.situacion === 'vigente');
    const docsMal = d.autorizaciones.filter(a => a.situacion === 'vigente' && a.alertas.some(x => x.estado === 'vencido')).length;
    const docsPronto = d.autorizaciones.filter(a => a.situacion === 'vigente' && a.alertas.length && !a.alertas.some(x => x.estado === 'vencido')).length;
    document.getElementById('tr-kpis').innerHTML = `
        <div class="tr-kpi"><b>${vigentes.length}</b><span>autorizaciones vigentes</span></div>
        <div class="tr-kpi"><b>${d.camiones.filter(c => c.activo).length}</b><span>camiones</span></div>
        <div class="tr-kpi"><b>${d.choferes.filter(c => c.activo).length}</b><span>choferes</span></div>
        <div class="tr-kpi ${docsMal ? 'peligro' : ''}"><b>${docsMal}</b><span>con documentos vencidos</span></div>
        <div class="tr-kpi ${docsPronto ? 'alerta' : ''}"><b>${docsPronto}</b><span>con documentos por vencer (30 días)</span></div>`;
    document.querySelectorAll('.tr-tab').forEach(b => b.classList.toggle('activo', b.dataset.pestana === _tr.pestana));
    const el = document.getElementById('tr-lista');
    el.innerHTML = { autorizaciones: _trHtmlAutorizaciones, camiones: _trHtmlCamiones, choferes: _trHtmlChoferes, empresas: _trHtmlEmpresas }[_tr.pestana]();
}

function _trFoto(url, texto, clase = 'tr-foto') {
    return url ? `<img class="${clase}" src="${_trEsc(url)}" alt="">`
        : `<div class="${clase}">${_trEsc(String(texto || '?').split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase())}</div>`;
}

/** Fotos [url, título] que se pueden ver en grande, en el orden de las flechas del visor */
function _trFotosDe(o, chofer) {
    return [[chofer ? o.chofer_foto : null, 'Chofer'], [o.foto_frente, 'Camión de frente'], [o.foto_lateral, 'Camión de costado']]
        .filter(([u]) => u);
}

/** Visor a pantalla completa (Escape o clic afuera para cerrar, flechas para pasar) */
function trVerFoto(fotos, i = 0) {
    if (!fotos.length) return;
    document.querySelector('.tr-visor')?.remove();
    const v = document.createElement('div');
    v.className = 'tr-visor';
    v.setAttribute('role', 'dialog');
    v.setAttribute('aria-modal', 'true');
    const pintar = () => {
        const [url, titulo] = fotos[i];
        v.innerHTML = `<img src="${_trEsc(url)}" alt="${_trEsc(titulo)}">
            <div class="tr-visor-pie">
                ${fotos.length > 1 ? '<button type="button" data-paso="-1" aria-label="Anterior"><i class="fas fa-chevron-left"></i></button>' : ''}
                <span>${_trEsc(titulo)}${fotos.length > 1 ? ` · ${i + 1} de ${fotos.length}` : ''}</span>
                ${fotos.length > 1 ? '<button type="button" data-paso="1" aria-label="Siguiente"><i class="fas fa-chevron-right"></i></button>' : ''}
                <button type="button" data-cerrar><i class="fas fa-times"></i> Cerrar</button>
            </div>`;
    };
    const paso = (n) => { i = (i + n + fotos.length) % fotos.length; pintar(); };
    const cerrar = () => { document.removeEventListener('keydown', teclado, true); v.remove(); };
    const teclado = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); cerrar(); }
        else if (e.key === 'ArrowLeft') paso(-1);
        else if (e.key === 'ArrowRight') paso(1);
    };
    v.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (b && b.dataset.paso) paso(Number(b.dataset.paso));
        else if (b || e.target === v) cerrar();
    });
    document.addEventListener('keydown', teclado, true);
    pintar();
    document.body.appendChild(v);
}

function trVerFotosAut(id, i) {
    const a = _tr.datos.autorizaciones.find(x => x.id === id);
    if (a) trVerFoto(_trFotosDe(a, true), i);
}

function trVerFotosCamion(id, i) {
    const c = _tr.datos.camiones.find(x => x.id === id);
    if (c) trVerFoto(_trFotosDe(c, false), i);
}

const TR_SITUACION ={ vigente: 'Vigente', vencida: 'Vencida', suspendida: 'Suspendida', por_iniciar: 'Aún no vigente' };

function _trHtmlAutorizaciones() {
    const editar = _trPuedeEditar();
    const lista = _tr.datos.autorizaciones.filter(a => _trCoincide(a.placa, a.chofer_nombre, a.chofer_ci, a.empresa_nombre, a.codigo));
    if (!lista.length) {
        return `<div class="tr-vacio"><i class="fas fa-id-card" style="font-size:2rem;color:#cbd5e1"></i><p>${_tr.q ? 'Nada coincide con la búsqueda.' : 'Todavía no hay autorizaciones.'}</p>
            ${editar && !_tr.q ? `<p style="font-size:.9rem">Carga primero la <b>empresa</b>, el <b>camión</b> y el <b>chofer</b> (pestañas de arriba) y luego crea la autorización.</p>
            <button class="tr-btn primario" onclick="trNuevaAutorizacion()"><i class="fas fa-plus"></i> Nueva autorización</button>` : ''}</div>`;
    }
    return `<div class="tr-grid">${lista.map(a => {
        const fotos = _trFotosDe(a, true);
        const iCamion = fotos.findIndex(([, t]) => t.startsWith('Camión'));
        const camion = iCamion >= 0 ? fotos[iCamion][0] : null;
        return `
        <div class="tr-card">
            <div class="tr-camion">
                ${camion
                    ? `<img src="${_trEsc(camion)}" alt="Camión ${_trEsc(a.placa)}" loading="lazy" onclick="trVerFotosAut(${a.id}, ${iCamion})">`
                    : `<div class="tr-camion-sin"><i class="fas fa-truck"></i> Sin foto del camión</div>`}
                <span class="tr-placa">${_trEsc(a.placa)}</span>
                <span class="tr-estado ${a.situacion}">${TR_SITUACION[a.situacion]}</span>
                ${a.foto_frente && a.foto_lateral ? `<button type="button" class="tr-camion-mas" onclick="trVerFotosAut(${a.id}, ${iCamion + 1})"><i class="fas fa-images"></i> Costado</button>` : ''}
            </div>
            <div class="tr-card-cab">
                ${a.chofer_foto
                    ? `<img class="tr-foto" src="${_trEsc(a.chofer_foto)}" alt="Foto de ${_trEsc(a.chofer_nombre)}" onclick="trVerFotosAut(${a.id}, 0)">`
                    : _trFoto(null, a.chofer_nombre)}
                <div style="min-width:0;flex:1">
                    <h4>${_trEsc(a.chofer_nombre)}</h4>
                    <div class="tr-linea">C.I. ${_trEsc(a.chofer_ci || '—')} · ${_trEsc(a.chofer_celular || 'sin celular')}</div>
                    <div class="tr-linea">${_trEsc(a.empresa_nombre || 'Sin empresa')}</div>
                    <div class="tr-linea"><i class="fas fa-truck" style="color:#94a3b8"></i> ${_trEsc([a.marca, a.color].filter(Boolean).join(' · ') || '—')}</div>
                    <div class="tr-linea"><b>${_trEsc(a.codigo)}</b> · ${_trFecha(a.desde)} al ${_trFecha(a.hasta)}${a.campania ? ' · ' + _trEsc(a.campania) : ''} · ${a.viajes} viaje(s)</div>
                </div>
            </div>
            ${a.situacion === 'suspendida' && a.motivo_suspension ? `<div class="tr-alerta mal"><i class="fas fa-ban"></i> ${_trEsc(a.motivo_suspension)}</div>` : ''}
            ${a.alertas.map(x => `<div class="tr-alerta ${x.estado === 'vencido' ? 'mal' : ''}"><i class="fas fa-exclamation-triangle"></i> ${_trEsc(x.doc)} ${x.estado === 'vencido' ? 'vencido el' : 'vence el'} ${_trFecha(x.vence)}</div>`).join('')}
            <div class="tr-acciones">
                <button type="button" class="tr-btn" onclick="trDescargarPdf(this, '/api/transporte/autorizaciones/${a.id}/carnet.pdf', 'carnet_${_trEsc(a.codigo)}.pdf')" title="Descargar el carnet en PDF"><i class="fas fa-id-card"></i> Carnet PDF</button>
                <button type="button" class="tr-btn wa" onclick="trWhatsapp(${a.id})" title="Mandar el carnet por WhatsApp"><i class="fab fa-whatsapp"></i> WhatsApp</button>
                <button type="button" class="tr-btn" onclick="trCopiarEnlace(${a.id})" title="Enlace para el cliente o la garita: muestra si está vigente"><i class="fas fa-link"></i> Enlace</button>
                ${editar ? `<button type="button" class="tr-btn" onclick="trEditarAutorizacion(${a.id})"><i class="fas fa-pen"></i></button>
                ${a.estado === 'suspendida'
                    ? `<button type="button" class="tr-btn" onclick="trReactivar(${a.id})"><i class="fas fa-undo"></i> Reactivar</button>`
                    : `<button type="button" class="tr-btn" onclick="trSuspender(${a.id})" title="Suspender (ya no sale como autorizado)"><i class="fas fa-ban"></i></button>`}` : ''}
            </div>
        </div>`;
    }).join('')}</div>`;
}

function _trVence(f) {
    if (!f) return '—';
    const hoy = _trHoy();
    const en30 = new Date(Date.parse(hoy) + 30 * 86400000).toISOString().slice(0, 10);
    const color = f < hoy ? '#b91c1c' : f <= en30 ? '#b45309' : '#334155';
    return `<span style="color:${color};font-weight:${f <= en30 ? 700 : 400}">${_trFecha(f)}</span>`;
}

function _trHtmlCamiones() {
    const editar = _trPuedeEditar();
    const lista = _tr.datos.camiones.filter(c => _trCoincide(c.placa, c.marca, c.empresa_nombre, c.color));
    return `${editar ? `<p><button class="tr-btn primario" onclick="trFichaCamion()"><i class="fas fa-plus"></i> Nuevo camión</button></p>` : ''}
        ${!lista.length ? '<div class="tr-vacio">No hay camiones cargados.</div>' : `
        <div class="tr-tabla-cont"><table class="tr-tabla">
            <thead><tr><th>Fotos</th><th>Placa</th><th>Camión</th><th>Empresa</th><th>Capacidad</th><th>SOAT</th><th>Inspección</th><th></th></tr></thead>
            <tbody>${lista.map(c => `<tr style="${c.activo ? '' : 'opacity:.5'}">
                <td><div class="tr-fotos">${[[c.foto_frente, 'Frente'], [c.foto_lateral, 'Costado']].map(([u, t]) => u
                    ? `<img src="${_trEsc(u)}" alt="${t}" title="${t} · clic para ver en grande" loading="lazy" onclick="trVerFotosCamion(${c.id}, ${t === 'Frente' || !c.foto_frente ? 0 : 1})">`
                    : `<div class="tr-mini">Sin ${t.toLowerCase()}</div>`).join('')}</div></td>
                <td><span class="tr-placa">${_trEsc(c.placa)}</span></td>
                <td>${_trEsc([c.marca, c.modelo, c.color].filter(Boolean).join(' · ') || '—')}<div class="tr-linea">${_trEsc(c.tipo_camion || '')}</div></td>
                <td>${_trEsc(c.empresa_nombre || '—')}</td>
                <td>${c.capacidad_tn ? Number(c.capacidad_tn) + ' t' : '—'}${c.tara_kg ? `<div class="tr-linea">tara ${Number(c.tara_kg)} kg</div>` : ''}</td>
                <td>${_trVence(c.soat_vence)}</td><td>${_trVence(c.inspeccion_vence)}</td>
                <td>${editar ? `<button class="tr-btn" onclick="trFichaCamion(${c.id})"><i class="fas fa-pen"></i></button>` : ''}</td>
            </tr>`).join('')}</tbody></table></div>`}`;
}

function _trHtmlChoferes() {
    const editar = _trPuedeEditar();
    const lista = _tr.datos.choferes.filter(c => _trCoincide(c.nombre, c.ci, c.celular, c.empresa_nombre));
    return `${editar ? `<p><button class="tr-btn primario" onclick="trFichaChofer()"><i class="fas fa-plus"></i> Nuevo chofer</button></p>` : ''}
        ${!lista.length ? '<div class="tr-vacio">No hay choferes cargados.</div>' : `
        <div class="tr-tabla-cont"><table class="tr-tabla">
            <thead><tr><th></th><th>Chofer</th><th>C.I.</th><th>Celular</th><th>Empresa</th><th>Licencia</th><th>Vence</th><th></th></tr></thead>
            <tbody>${lista.map(c => `<tr style="${c.activo ? '' : 'opacity:.5'}">
                <td>${_trFoto(c.foto, c.nombre, '')}</td>
                <td><b>${_trEsc(c.nombre)}</b></td><td>${_trEsc(c.ci || '—')}</td><td>${_trEsc(c.celular || '—')}</td>
                <td>${_trEsc(c.empresa_nombre || '—')}</td>
                <td>${_trEsc([c.licencia_categoria, c.licencia_numero].filter(Boolean).join(' · ') || '—')}</td>
                <td>${_trVence(c.licencia_vence)}</td>
                <td>${editar ? `<button class="tr-btn" onclick="trFichaChofer(${c.id})"><i class="fas fa-pen"></i></button>` : ''}</td>
            </tr>`).join('')}</tbody></table></div>`}`;
}

function _trHtmlEmpresas() {
    const editar = _trPuedeEditar();
    const lista = _tr.datos.empresas.filter(e => _trCoincide(e.nombre, e.contacto, e.telefono, e.nit));
    const cuenta = (id, lista2) => lista2.filter(x => x.empresa_id === id).length;
    return `${editar ? `<p><button class="tr-btn primario" onclick="trFichaEmpresa()"><i class="fas fa-plus"></i> Nueva empresa</button></p>` : ''}
        ${!lista.length ? '<div class="tr-vacio">No hay empresas de transporte cargadas.</div>' : `
        <div class="tr-tabla-cont"><table class="tr-tabla">
            <thead><tr><th>Empresa</th><th>Contacto</th><th>Teléfono</th><th>NIT</th><th>Camiones</th><th>Choferes</th><th></th></tr></thead>
            <tbody>${lista.map(e => `<tr style="${e.activo ? '' : 'opacity:.5'}">
                <td><b>${_trEsc(e.nombre)}</b></td><td>${_trEsc(e.contacto || '—')}</td><td>${_trEsc(e.telefono || '—')}</td><td>${_trEsc(e.nit || '—')}</td>
                <td>${cuenta(e.id, _tr.datos.camiones)}</td><td>${cuenta(e.id, _tr.datos.choferes)}</td>
                <td>${editar ? `<button class="tr-btn" onclick="trFichaEmpresa(${e.id})"><i class="fas fa-pen"></i></button>` : ''}</td>
            </tr>`).join('')}</tbody></table></div>`}`;
}

// ── Compartir ────────────────────────────────────────────────────────────────
const _trAut = (id) => _tr.datos.autorizaciones.find(a => a.id === id);
const _trUrlVerificar = (a) => `${_tr.datos.url_base}/t/${a.token}`;

/** WhatsApp al celular del chofer con el enlace al carnet en PDF */
function trWhatsapp(id) {
    const a = _trAut(id);
    if (!a) return;
    const texto = `Hola ${a.chofer_nombre.split(' ')[0]}, este es tu carnet de transporte autorizado para la cosecha` +
        `${a.campania ? ' ' + a.campania : ''} en Hacienda Río Verde.\n` +
        `Código ${a.codigo} · placa ${a.placa} · vigente hasta ${_trFecha(a.hasta)}.\n\n` +
        `Carnet (PDF): ${_trUrlVerificar(a)}/carnet.pdf\n\nMuéstralo en garita y balanza junto a tu C.I.`;
    // Celular boliviano de 8 dígitos (6… o 7…) → con el código de país 591
    let num = String(a.chofer_celular || '').replace(/\D/g, '');
    if (num.length === 8 && /^[67]/.test(num)) num = '591' + num;
    const url = (num.length >= 10 ? `https://wa.me/${num}` : 'https://wa.me/') + '?text=' + encodeURIComponent(texto);
    window.open(url, '_blank', 'noopener');
    if (num.length < 10 && window.showToast) window.showToast('El chofer no tiene un celular válido: elige el contacto en WhatsApp', 'info');
}

/** Descarga el PDF (carnet o hoja A4) como archivo; si no hay nada que imprimir, lo dice en un modal */
async function trDescargarPdf(boton, url, nombre) {
    const html = boton ? boton.innerHTML : '';
    if (boton) { boton.disabled = true; boton.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generando…'; }
    try {
        const r = await fetch(url, { credentials: 'include' });
        if (!r.ok) {
            const j = await r.json().catch(() => ({}));
            const sinCarnets = r.status === 404;
            await avisoProceso({
                tipo: 'info', doc: 'TR',
                titulo: sinCarnets ? 'No hay carnets para imprimir' : 'No se pudo generar el PDF',
                texto: sinCarnets ? null : (j.error || 'Intente de nuevo en un momento.'),
                siguiente: sinCarnets ? 'Los carnets salen de las autorizaciones vigentes. Use "Nueva autorización" para dar a cada chofer su camión y las fechas, y vuelva a imprimir.' : null
            });
            return;
        }
        const blob = await r.blob();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = nombre;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
        if (window.showToast) window.showToast(`Descargado ${nombre}`, 'success');
    } catch (e) {
        await avisoProceso({ tipo: 'info', doc: 'TR', titulo: 'No se pudo descargar el PDF', texto: 'Revise la conexión e intente de nuevo.' });
    } finally {
        if (boton) { boton.disabled = false; boton.innerHTML = html; }
    }
}

function trImprimirCarnets(boton) {
    const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
    return trDescargarPdf(boton, '/api/transporte/carnets.pdf', `carnets_transporte_${hoy}.pdf`);
}

/** Enlace público con el PDF de todos los carnets vigentes: copiar, mandar por WhatsApp o cambiarlo */
async function trEnlaceTodos() {
    const editar = _trPuedeEditar();
    const pedir = async (metodo, cuerpo) => {
        const r = await fetch('/api/transporte/enlace-todos', {
            method: metodo, credentials: 'include',
            headers: cuerpo ? { 'Content-Type': 'application/json' } : undefined,
            body: cuerpo ? JSON.stringify(cuerpo) : undefined
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.success) throw new Error(j.error || 'Error ' + r.status);
        return j.data;
    };
    let enlace;
    try {
        enlace = await pedir('GET');
        if (!enlace && editar) enlace = await pedir('POST', {});
    } catch (e) {
        return avisoProceso({ tipo: 'info', doc: 'TR', titulo: 'No se pudo obtener el enlace', texto: e.message });
    }
    if (!enlace) {
        return avisoProceso({ tipo: 'info', doc: 'TR', titulo: 'Todavía no hay enlace', texto: 'Pida a la administración que lo cree desde este mismo botón.' });
    }

    const fondo = document.createElement('div');
    fondo.className = 'tr-modal-fondo';
    const pintar = () => {
        fondo.innerHTML = `<div class="tr-modal" role="dialog" aria-modal="true" aria-labelledby="tr-enlace-titulo">
            <div class="tr-modal-cab"><h3 id="tr-enlace-titulo"><i class="fas fa-link"></i> Enlace de todos los carnets</h3>
                <button type="button" class="tr-btn" data-cerrar aria-label="Cerrar"><i class="fas fa-times"></i></button></div>
            <div style="padding:16px 18px;display:flex;flex-direction:column;gap:12px">
                <p style="margin:0;color:#475569;font-size:.9rem">Abre el PDF con <b>todos los carnets vigentes</b> de hoy, sin iniciar sesión. Siempre muestra los de ese momento: si autorizas o suspendes un camión, el enlace no cambia.</p>
                <input type="text" readonly value="${_trEsc(enlace.url)}" onclick="this.select()" aria-label="Enlace"
                    style="min-height:44px;padding:0 12px;border:1px solid #cbd5e1;border-radius:10px;font:inherit;font-size:.85rem;background:#f8fafc">
                <div style="display:flex;flex-wrap:wrap;gap:8px">
                    <button type="button" class="tr-btn primario" data-accion="copiar"><i class="fas fa-copy"></i> Copiar</button>
                    <button type="button" class="tr-btn wa" data-accion="whatsapp"><i class="fab fa-whatsapp"></i> WhatsApp</button>
                    <a class="tr-btn" href="${_trEsc(enlace.url)}" target="_blank" rel="noopener"><i class="fas fa-file-pdf"></i> Abrir PDF</a>
                </div>
                <p style="margin:0;color:#64748b;font-size:.8rem"><i class="fas fa-user-shield"></i> Quien tenga el enlace ve los carnets (nombre, C.I. y fotos). Si se compartió de más, cámbielo: el anterior deja de funcionar.${enlace.creado_por ? ` · Creado por ${_trEsc(enlace.creado_por)}` : ''}</p>
                ${editar ? `<div><button type="button" class="tr-btn" data-accion="cambiar"><i class="fas fa-rotate"></i> Cambiar enlace</button></div>` : ''}
            </div>
        </div>`;
    };
    const cerrar = () => { document.removeEventListener('keydown', teclado, true); fondo.remove(); };
    const teclado = (e) => { if (e.key === 'Escape') { e.preventDefault(); cerrar(); } };
    fondo.addEventListener('click', async (e) => {
        if (e.target === fondo || e.target.closest('[data-cerrar]')) return cerrar();
        const b = e.target.closest('[data-accion]');
        if (!b) return;
        if (b.dataset.accion === 'copiar') {
            try { await navigator.clipboard.writeText(enlace.url); if (window.showToast) window.showToast('Enlace copiado', 'success'); }
            catch (_) { fondo.querySelector('input').select(); }
        } else if (b.dataset.accion === 'whatsapp') {
            const texto = `Carnets de transporte autorizado — Hacienda Río Verde.\nCamiones y choferes autorizados (PDF, siempre actualizado):\n${enlace.url}`;
            window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank', 'noopener');
        } else if (b.dataset.accion === 'cambiar') {
            if (!confirm('¿Cambiar el enlace? El enlace anterior dejará de funcionar para todos los que lo tengan.')) return;
            b.disabled = true;
            try {
                enlace = await pedir('POST', { nuevo: true });
                pintar();
                if (window.showToast) window.showToast('Enlace nuevo creado. El anterior ya no funciona', 'success');
            } catch (err) {
                b.disabled = false;
                if (window.showToast) window.showToast('No se pudo cambiar el enlace: ' + err.message, 'error');
            }
        }
    });
    document.addEventListener('keydown', teclado, true);
    pintar();
    document.body.appendChild(fondo);
    fondo.querySelector('[data-accion="copiar"]').focus();
}

/** Enlace de verificación (para el cliente, la garita o la balanza) */
async function trCopiarEnlace(id) {
    const a = _trAut(id);
    if (!a) return;
    const url = _trUrlVerificar(a);
    if (navigator.share) {
        try { await navigator.share({ title: `Carnet ${a.codigo} — ${a.placa}`, text: `Transporte autorizado: ${a.chofer_nombre}, placa ${a.placa}`, url }); return; }
        catch (_) { /* canceló: se copia */ }
    }
    try {
        await navigator.clipboard.writeText(url);
        if (window.showToast) window.showToast('Enlace copiado: muestra si el carnet está vigente y permite descargarlo', 'success');
    } catch (_) {
        prompt('Copia el enlace:', url);
    }
}

// ── Formularios (modal) ──────────────────────────────────────────────────────
function _trModal(titulo, cuerpo, onGuardar) {
    const fondo = document.createElement('div');
    fondo.className = 'tr-modal-fondo';
    fondo.innerHTML = `<div class="tr-modal" role="dialog" aria-modal="true" aria-labelledby="tr-modal-titulo">
        <div class="tr-modal-cab"><h3 id="tr-modal-titulo">${titulo}</h3><button type="button" class="tr-btn" data-cerrar aria-label="Cerrar"><i class="fas fa-times"></i></button></div>
        <form class="tr-modal-cuerpo" novalidate>${cuerpo}</form>
        <div class="tr-modal-pie"><button type="button" class="tr-btn" data-cerrar>Cancelar</button><button type="button" class="tr-btn primario" data-guardar><i class="fas fa-check"></i> Guardar</button></div>
    </div>`;
    document.body.appendChild(fondo);
    const cerrar = () => fondo.remove();
    fondo.querySelectorAll('[data-cerrar]').forEach(b => b.onclick = cerrar);
    const btn = fondo.querySelector('[data-guardar]');
    btn.onclick = async () => {
        btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando…';
        try {
            const datos = Object.fromEntries(new FormData(fondo.querySelector('form')).entries());
            await onGuardar(datos, fondo);
            cerrar();
            await trCargar();
        } catch (e) {
            alert(e.message);
            btn.disabled = false; btn.innerHTML = '<i class="fas fa-check"></i> Guardar';
        }
    };
    setTimeout(() => { if (fondo.contains(document.activeElement)) return; const p = fondo.querySelector('input, select'); if (p) p.focus(); }, 30);
    return fondo;
}

async function _trEnviar(url, metodo, datos) {
    const r = await fetch(url, { method: metodo, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.success === false) throw new Error(j.error || 'No se pudo guardar');
    return j.data;
}

async function _trSubirFoto(url, input) {
    if (!input || !input.files || !input.files[0]) return;
    const fd = new FormData();
    fd.append('foto', input.files[0]);
    const r = await fetch(url, { method: 'POST', credentials: 'include', body: fd });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.success === false) throw new Error(j.error || 'No se pudo subir la foto');
}

const _trOpcionesEmpresa = (sel) => `<option value="">— Sin empresa —</option>` +
    _tr.datos.empresas.filter(e => e.activo || e.id === sel).map(e => `<option value="${e.id}" ${e.id === sel ? 'selected' : ''}>${_trEsc(e.nombre)}</option>`).join('');
const _trCampo = (nombre, etiqueta, valor, extra = '') => `<label>${etiqueta}<input name="${nombre}" value="${_trEsc(valor ?? '')}" ${extra}></label>`;
const _trActivo = (activo) => `<label class="ancho" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="activo" value="1" ${activo !== false ? 'checked' : ''} style="min-height:auto;width:18px;height:18px"> Activo</label>`;

function trFichaEmpresa(id) {
    const e = id ? _tr.datos.empresas.find(x => x.id === id) : {};
    _trModal(id ? 'Editar empresa' : 'Nueva empresa de transporte', `
        <label class="ancho">Nombre<input name="nombre" value="${_trEsc(e.nombre || '')}" required placeholder="Ej: TRANSHEKINAH SRL"></label>
        ${_trCampo('contacto', 'Contacto', e.contacto)}
        ${_trCampo('telefono', 'Teléfono', e.telefono, 'inputmode="tel"')}
        ${_trCampo('nit', 'NIT', e.nit)}
        <label class="ancho">Observaciones<textarea name="observaciones">${_trEsc(e.observaciones || '')}</textarea></label>
        ${id ? _trActivo(e.activo) : ''}`,
        (d) => _trEnviar(id ? `/api/transporte/empresas/${id}` : '/api/transporte/empresas', id ? 'PUT' : 'POST', { ...d, activo: id ? !!d.activo : true }));
}

function trFichaChofer(id) {
    const c = id ? _tr.datos.choferes.find(x => x.id === id) : {};
    _trModal(id ? 'Editar chofer' : 'Nuevo chofer', `
        <label class="ancho">Nombre completo<input name="nombre" value="${_trEsc(c.nombre || '')}" required></label>
        <label>Empresa<select name="empresa_id">${_trOpcionesEmpresa(c.empresa_id)}</select></label>
        ${_trCampo('ci', 'C.I.', c.ci)}
        ${_trCampo('celular', 'Celular <small>(para mandarle el carnet)</small>', c.celular, 'inputmode="tel"')}
        ${_trCampo('licencia_numero', 'N° de licencia', c.licencia_numero)}
        ${_trCampo('licencia_categoria', 'Categoría', c.licencia_categoria, 'placeholder="C"')}
        ${_trCampo('licencia_vence', 'Licencia vence', c.licencia_vence, 'type="date"')}
        <label class="ancho">Foto del chofer <small>(JPG o PNG, de frente, para el carnet)</small><input type="file" name="_foto" accept="image/jpeg,image/png" capture="user"></label>
        <label class="ancho">Observaciones<textarea name="observaciones">${_trEsc(c.observaciones || '')}</textarea></label>
        ${id ? _trActivo(c.activo) : ''}`,
        async (d, fondo) => {
            delete d._foto;
            const guardado = await _trEnviar(id ? `/api/transporte/choferes/${id}` : '/api/transporte/choferes', id ? 'PUT' : 'POST', { ...d, activo: id ? !!d.activo : true });
            await _trSubirFoto(`/api/transporte/choferes/${guardado.id}/foto`, fondo.querySelector('[name="_foto"]'));
        });
}

function trFichaCamion(id) {
    const c = id ? _tr.datos.camiones.find(x => x.id === id) : {};
    _trModal(id ? `Editar camión ${_trEsc(c.placa)}` : 'Nuevo camión', `
        ${_trCampo('placa', 'Placa', c.placa, 'required placeholder="5668-RCA" style="text-transform:uppercase"')}
        <label>Empresa<select name="empresa_id">${_trOpcionesEmpresa(c.empresa_id)}</select></label>
        ${_trCampo('marca', 'Marca', c.marca, 'placeholder="International"')}
        ${_trCampo('modelo', 'Modelo', c.modelo)}
        ${_trCampo('color', 'Color', c.color)}
        <label>Tipo<select name="tipo_camion"><option value="">—</option>${TR_TIPOS_CAMION.map(t => `<option ${t === c.tipo_camion ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        ${_trCampo('capacidad_tn', 'Capacidad (t)', c.capacidad_tn, 'type="number" step="0.1" min="0"')}
        ${_trCampo('tara_kg', 'Tara (kg)', c.tara_kg, 'type="number" step="1" min="0"')}
        ${_trCampo('soat_vence', 'SOAT vence', c.soat_vence, 'type="date"')}
        ${_trCampo('inspeccion_vence', 'Inspección técnica vence', c.inspeccion_vence, 'type="date"')}
        <label>Foto de frente <small>(se ve la placa)</small><input type="file" name="_frente" accept="image/jpeg,image/png" capture="environment"></label>
        <label>Foto de costado<input type="file" name="_lateral" accept="image/jpeg,image/png" capture="environment"></label>
        <label class="ancho">Observaciones<textarea name="observaciones">${_trEsc(c.observaciones || '')}</textarea></label>
        ${id ? _trActivo(c.activo) : ''}`,
        async (d, fondo) => {
            delete d._frente; delete d._lateral;
            const guardado = await _trEnviar(id ? `/api/transporte/camiones/${id}` : '/api/transporte/camiones', id ? 'PUT' : 'POST', { ...d, activo: id ? !!d.activo : true });
            await _trSubirFoto(`/api/transporte/camiones/${guardado.id}/foto?tipo=frente`, fondo.querySelector('[name="_frente"]'));
            await _trSubirFoto(`/api/transporte/camiones/${guardado.id}/foto?tipo=lateral`, fondo.querySelector('[name="_lateral"]'));
        });
}

/** Campaña sugerida según el mes: invierno (mar–ago) o verano (sep–feb) */
function _trCampaniaSugerida() {
    const hoy = new Date(); const m = hoy.getMonth() + 1, a = hoy.getFullYear();
    if (m >= 3 && m <= 8) return `INVIERNO ${a}`;
    const ini = m >= 9 ? a : a - 1;
    return `VERANO ${ini}/${String(ini + 1).slice(2)}`;
}

function _trFormAutorizacion(a) {
    const d = _tr.datos;
    if (!d.choferes.some(c => c.activo) || !d.camiones.some(c => c.activo)) {
        alert('Primero carga al menos un chofer y un camión (pestañas Choferes y Camiones).');
        return null;
    }
    const hoy = _trHoy();
    const en90 = new Date(Date.parse(hoy) + 90 * 86400000).toISOString().slice(0, 10);
    return `
        <label class="ancho">Chofer<select name="chofer_id" required>${d.choferes.filter(c => c.activo || c.id === a.chofer_id).map(c => `<option value="${c.id}" ${c.id === a.chofer_id ? 'selected' : ''}>${_trEsc(c.nombre)}${c.ci ? ' · C.I. ' + _trEsc(c.ci) : ''}</option>`).join('')}</select></label>
        <label class="ancho">Camión<select name="camion_id" required>${d.camiones.filter(c => c.activo || c.id === a.camion_id).map(c => `<option value="${c.id}" ${c.id === a.camion_id ? 'selected' : ''}>${_trEsc(c.placa)} · ${_trEsc([c.marca, c.color].filter(Boolean).join(' '))}${c.empresa_nombre ? ' · ' + _trEsc(c.empresa_nombre) : ''}</option>`).join('')}</select></label>
        <label>Campaña<input name="campania" value="${_trEsc(a.campania || _trCampaniaSugerida())}" list="tr-campanias">
            <datalist id="tr-campanias"><option value="${_trCampaniaSugerida()}"></option></datalist></label>
        <label>Propiedad<input name="propiedad" value="${_trEsc(a.propiedad || 'RIO VERDE')}"></label>
        ${_trCampo('desde', 'Vigente desde', a.desde || hoy, 'type="date" required')}
        ${_trCampo('hasta', 'Vigente hasta', a.hasta || en90, 'type="date" required')}
        <label class="ancho">Observaciones<textarea name="observaciones">${_trEsc(a.observaciones || '')}</textarea></label>`;
}

function trNuevaAutorizacion() {
    const cuerpo = _trFormAutorizacion({});
    if (!cuerpo) { _tr.pestana = 'camiones'; trRender(); return; }
    _trModal('Nueva autorización (carnet)', cuerpo, async (d) => {
        const a = await _trEnviar('/api/transporte/autorizaciones', 'POST', d);
        if (window.showToast) window.showToast(`Autorización ${a.codigo} creada. Ya puedes imprimir o mandar el carnet`, 'success');
        _tr.pestana = 'autorizaciones';
    });
}

function trEditarAutorizacion(id) {
    const a = _trAut(id);
    const cuerpo = a && _trFormAutorizacion(a);
    if (!cuerpo) return;
    _trModal(`Editar autorización ${_trEsc(a.codigo)}`, cuerpo, (d) => _trEnviar(`/api/transporte/autorizaciones/${id}`, 'PUT', d));
}

async function trSuspender(id) {
    const a = _trAut(id);
    if (!a) return;
    let motivo = null;
    if (typeof confirmarProceso === 'function') {
        const r = await confirmarProceso({
            doc: 'TR', titulo: 'Suspender autorización', numero: a.codigo,
            datos: [['Chofer', a.chofer_nombre], ['Placa', a.placa]],
            efecto: 'El carnet y su QR pasan a mostrar "AUTORIZACIÓN SUSPENDIDA" y el camión deja de salir en las Órdenes de Carga.',
            motivo: { min: 5, etiqueta: 'Motivo', placeholder: 'Ej: SOAT vencido, cambió de chofer…' },
            boton: 'Suspender', peligro: true
        });
        if (!r) return;
        motivo = r.motivo;
    } else {
        motivo = prompt('Motivo de la suspensión:');
        if (!motivo) return;
    }
    try { await _trEnviar(`/api/transporte/autorizaciones/${id}/suspender`, 'POST', { motivo }); await trCargar(); }
    catch (e) { alert(e.message); }
}

async function trReactivar(id) {
    try { await _trEnviar(`/api/transporte/autorizaciones/${id}/reactivar`, 'POST', {}); await trCargar(); }
    catch (e) { alert(e.message); }
}

window.loadTransporte = loadTransporte;

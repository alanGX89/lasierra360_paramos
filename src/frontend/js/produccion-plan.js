/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * PLANIFICACIÓN — ERP LaSierra360 (RV.PPRO.01 · RV.FPRO.01.1 Programa Maestro)
 * ═══════════════════════════════════════════════════════════════════════════════
 * Programa Maestro de Campaña: índice, las 5 pestañas, cronograma y plan contra real.
 * Es una proyección: se ajusta en borrador y el gerente la aprueba (línea base).
 * Paquetes Tecnológicos: la receta por ha (etapa, DDS, insumo o labor, precio, dosis, %).
 * Comunes en produccion.js.
 */

const _pm = { plan: null, pestana: 'mapa', cont: null, carga: 0, vigente: () => true };
const _pq = { lista: [], cont: null, edit: null };
const PM_PESTANAS = [['mapa', 'Boceto en mapa', 'fa-map'], ['indice', 'Índice', 'fa-list-ol'], ['siembra', '1. Plan de siembra', 'fa-seedling'], ['preparacion', '2. Preparación', 'fa-tractor'],
    ['personal', '3. Personal', 'fa-users'], ['insumos', '4. Insumos y costos', 'fa-flask'], ['maquinaria', '5. Maquinaria', 'fa-gears'],
    ['cronograma', 'Cronograma', 'fa-calendar-days'], ['real', 'Plan vs. real', 'fa-scale-balanced']];

async function loadPlanCampania(container) {
    const carga = ++_pm.carga;
    // Las acciones siguen funcionando al restaurar una pestaña desde la caché de vistas.
    _pm.vigente = () => container.isConnected && (typeof currentView === 'undefined' || currentView === 'plan-campania');
    const vigente = window.vigilarCargaVista ? window.vigilarCargaVista(container) : _pm.vigente;
    _pm.cont = container;
    container.innerHTML = _PD_CSS + '<div class="app-content"><div class="pd-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</div></div>';
    try { await _pdContexto(); } catch (e) { if (carga === _pm.carga && vigente()) container.innerHTML = _PD_CSS + `<div class="app-content"><div class="pd-vacio">${_pdEsc(e.message)}</div></div>`; return; }
    if (carga !== _pm.carga || !vigente()) return;
    await _pmCargar();
}

async function _pmCargar() {
    if (!_pm.vigente()) return;
    const carga = ++_pm.carga, container = _pm.cont;
    const vigente = window.vigilarCargaVista ? window.vigilarCargaVista(container) : _pm.vigente;
    window.registrarDiagnosticoVista?.('planificacion-carga');
    window.PlanMapa?.desmontar();
    const camp = _pd.campania;
    let plan = null;
    try { plan = await _pdApi('GET', `/planes/${camp}`); } catch (e) { if (carga === _pm.carga && vigente()) _pdAviso(e.message, 'error'); }
    if (carga !== _pm.carga || !vigente() || container !== _pm.cont || camp !== _pd.campania) return;
    _pm.plan = plan;
    const ap = plan && plan.estado === 'aprobado';
    const acciones = `${_pdSelectorCampania('_pmCargar')}
        ${plan ? `<span class="pd-et ${ap ? 'verde' : 'ambar'}" style="font-size:.85rem;padding:6px 10px">${ap ? '<i class="fas fa-lock"></i> Aprobado' : 'Borrador'}</span>` : ''}
        ${plan && !ap && _pdPuede('plan_aprobar') ? `<button class="pd-btn primario" onclick="_pmAprobar()"><i class="fas fa-stamp"></i> Aprobar</button>` : ''}
        ${plan && ap && _pdPuede('plan_aprobar') ? `<button class="pd-btn" onclick="_pmReabrir()"><i class="fas fa-lock-open"></i> Reabrir</button>` : ''}
        ${plan ? `<button class="pd-btn" onclick="window.open('/api/produccion/planes/${camp}/reporte.pdf', '_blank')"><i class="fas fa-file-pdf"></i> PDF</button>` : ''}
        ${plan && plan.lotes.length ? `<button class="pd-btn" onclick="_pmReporteFiltrado()"><i class="fas fa-filter"></i> Reporte filtrado</button>` : ''}`;
    _pm.cont.innerHTML = _PD_CSS + _pdCabecera('fa-clipboard-list', 'Programa Maestro de Campaña', 'RV.FPRO.01.1 · proyección de la campaña: siembra, preparación, recursos, insumos y costos', acciones)
        + '<div class="app-content" id="pm-cuerpo"></div>';
    const c = document.getElementById('pm-cuerpo');
    if (!plan) {
        c.innerHTML = `<div class="pd-vacio"><i class="fas fa-clipboard-list" style="font-size:1.8rem;color:#94a3b8"></i>
            <p>La campaña <b>${_pdEsc((_pdCampania() || {}).codigo || '')}</b> todavía no tiene Programa Maestro.</p>
            <p style="font-size:.88rem">Es una proyección: se arma y se ajusta las veces que haga falta. Cuando el gerente la aprueba, queda como línea base para comparar con lo real.</p>
            ${_pdPuede('plan_editar') ? '<button class="pd-btn primario" onclick="_pmCrear()"><i class="fas fa-plus"></i> Crear el Programa Maestro</button>' : ''}</div><div id="pm-boceto-inicial"></div>`;
        window.PlanMapa?.montar(document.getElementById('pm-boceto-inicial'), _pd.campania);
        return;
    }
    _pmPintar();
}

/** Informe de todo lo que se planea cultivar, filtrado por cultivo/variedad/lote,
 * con el mapa de esos lotes y el resumen de hectáreas. */
function _pmReporteFiltrado() {
    const lotes = _pm.plan.lotes;
    const cultivos = [...new Set(lotes.map(l => l.cultivo))].filter(Boolean);
    const html = `<div class="pd-form">
        <label>Cultivo<select name="cultivo" onchange="_pmFiltrarVariedades(this)"><option value="">Todos</option>${cultivos.map(c => `<option value="${_pdEsc(c)}">${_pdEsc(c)}</option>`).join('')}</select></label>
        <label>Variedad<select name="variedad" id="pm-rf-variedad"><option value="">Todas</option></select></label>
        <label>Lote<select name="lote_id"><option value="">Todos</option>${lotes.map(l => `<option value="${l.lote_id}">${_pdEsc(l.lote)}</option>`).join('')}</select></label>
    </div>
    <p style="margin:10px 0 0;font-size:.82rem;color:#64748b">El informe trae el mapa de los lotes que coincidan, con sus hectáreas y el detalle del plan de siembra.</p>`;
    _pdVentana('Reporte filtrado del plan', html, [
        { texto: 'Cancelar' },
        { texto: '<i class="fas fa-file-pdf"></i> Generar PDF', clase: 'primario', accion: (el) => {
            const d = _pdLeer(el);
            const qs = new URLSearchParams();
            if (d.cultivo) qs.set('cultivo', d.cultivo);
            if (d.variedad) qs.set('variedad', d.variedad);
            if (d.lote_id) qs.set('lote_id', d.lote_id);
            window.open(`/api/produccion/planes/${_pm.plan.campania_id}/reporte-filtrado.pdf?${qs.toString()}`, '_blank');
        } }
    ], 520);
}

function _pmFiltrarVariedades(sel) {
    const cultivo = sel.value;
    const variedades = [...new Set(_pm.plan.lotes.filter(l => !cultivo || l.cultivo === cultivo).map(l => l.variedad).filter(Boolean))];
    const sv = document.getElementById('pm-rf-variedad');
    if (sv) sv.innerHTML = `<option value="">Todas</option>${variedades.map(v => `<option value="${_pdEsc(v)}">${_pdEsc(v)}</option>`).join('')}`;
}

async function _pmCrear() {
    try { await _pdApi('POST', '/planes', { campania_id: _pd.campania }); _pdAviso('Programa Maestro creado', 'success'); _pmCargar(); } catch (e) { _pdAviso(e.message, 'error'); }
}

const _pmEditable = () => _pdPuede('plan_editar') && _pm.plan && _pm.plan.estado === 'borrador';

function _pmPintar() {
    if (!_pm.vigente()) return;
    window.registrarDiagnosticoVista?.('planificacion-pestana', { pestana: _pm.pestana });
    window.PlanMapa?.desmontar();
    const p = _pm.plan, t = p.totales;
    const kpi = (et, v, extra, cls) => `<div class="pd-kpi ${cls || ''}"><span>${et}</span><b>${v}</b>${extra ? `<small>${extra}</small>` : ''}</div>`;
    const cultivos = [...new Set(p.lotes.map(l => l.cultivo))];
    const ed = _pmEditable();
    document.getElementById('pm-cuerpo').innerHTML = `
        <div class="pd-kpis" ${_pm.pestana === 'mapa' ? 'style="display:none"' : ''}>
            ${kpi('Lotes', t.lotes, _pdN(t.ha) + ' ha')}${kpi('Producción esperada', t.produccion_t ? _pdN(t.produccion_t, 0) + ' t' : '—', t.rend_meta ? _pdN(t.rend_meta) + ' t/ha promedio' : '')}
            ${kpi('Costo directo', _pdBs(t.costo_bs), t.costo_ha_bs ? _pdBs(t.costo_ha_bs) + ' por ha' : 'asigne paquetes')}${kpi('Ingreso esperado', _pdBs(t.ingreso_bs), 'producción × precio')}
            ${kpi('Margen esperado', _pdBs(t.margen_bs), t.ingreso_bs ? `±10 %: ${_pdBs(p.escenarios[0].margen_bs)} a ${_pdBs(p.escenarios[2].margen_bs)}` : '', 'verde')}
            ${kpi('Insumos por comprar', t.insumos_faltantes, t.insumos_sin_catalogo ? `${t.insumos_sin_catalogo} no están en el catálogo` : 'contra el stock de bodega')}
        </div>
        <details class="pd-seccion" style="background:#fff;${_pm.pestana === 'mapa' ? 'display:none' : ''}" ${!Object.keys(p.precios).length && cultivos.length ? 'open' : ''}><summary><i class="fas fa-coins"></i> Precio de venta y tipo de cambio
            <small style="font-weight:400;color:#64748b">${Object.entries(p.precios).map(([k, x]) => `${_pdEsc(k)} Bs ${_pdN(x, 0)}/t`).join(' · ') || 'sin precio'} · Bs ${_pdN(p.tipo_cambio, 2)} por US$</small></summary><div>
            <div class="pd-form" id="pm-ajustes">
                ${(cultivos.length ? cultivos : ['Soya']).map(c => `<label>Precio ${_pdEsc(c)} (Bs/t)<input type="number" min="0" step="1" data-cultivo="${_pdEsc(c)}" value="${p.precios[c] ?? ''}" ${ed ? '' : 'disabled'}></label>`).join('')}
                <label>Tipo de cambio (Bs por US$)<input name="tipo_cambio" type="number" step="0.01" min="0" value="${p.tipo_cambio}" ${ed ? '' : 'disabled'}><small>Para los paquetes en dólares</small></label>
                <label class="ancho">Observaciones<textarea name="observaciones" ${ed ? '' : 'disabled'}>${_pdEsc(p.observaciones || '')}</textarea></label>
            </div>${ed ? '<div style="margin-top:10px;display:flex;justify-content:flex-end"><button class="pd-btn primario" onclick="_pmGuardarAjustes(this)"><i class="fas fa-check"></i> Guardar</button></div>' : ''}
        </div></details>
        ${p.estado === 'aprobado' ? `<div class="pd-alerta verde"><i class="fas fa-lock"></i> Aprobado por <b>${_pdEsc(p.aprobado_por)}</b> el ${new Date(p.aprobado_en).toLocaleDateString('es-BO', { timeZone: 'America/La_Paz' })}. Es la línea base; para cambiarlo, reábralo.</div>` : ''}
        <div class="pd-tabs" style="margin-top:12px">${PM_PESTANAS.map(([k, n, i]) => `<button class="pd-tab ${_pm.pestana === k ? 'activo' : ''}" onclick="_pm.pestana='${k}'; _pmPintar()"><i class="fas ${i}"></i> ${n}</button>`).join('')}</div>
        <div id="pm-pestana"></div>`;
    _pmPestana();
}

function _pmPestana() {
    const p = _pm.plan, el = document.getElementById('pm-pestana'), ed = _pmEditable();
    const tabla = (cab, filas, vacio) => filas.length ? `<div class="pd-tabla-envuelta"><table class="pd-tabla"><thead><tr>${cab}</tr></thead><tbody>${filas.join('')}</tbody></table></div>` : `<div class="pd-vacio">${vacio}</div>`;
    const quitar = (tipo, id) => (ed ? `<button class="pd-btn chico peligro" onclick="_pmQuitar('${tipo}', ${id})" title="Quitar"><i class="fas fa-trash"></i></button>` : '');
    if (_pm.pestana === 'mapa') {
        window.PlanMapa?.montar(el, _pd.campania);
    } else if (_pm.pestana === 'indice') {
        el.innerHTML = `<div class="pd-caja"><h3><i class="fas fa-list-ol"></i> Índice del Programa Maestro</h3>${tabla('<th>Módulo de planificación</th><th>Responsable</th><th>Llenado</th><th>Detalle</th><th></th>',
            p.indice.map((i, n) => `<tr><td><b>${_pdEsc(i.modulo)}</b></td><td>${_pdEsc(i.responsable)}</td><td style="min-width:140px"><div class="pd-barra"><i style="width:${i.avance}%;background:${i.avance >= 100 ? '#16a34a' : (i.avance ? '#d97706' : '#dc2626')}"></i></div><small>${i.avance} %</small></td>
                <td>${_pdEsc(i.detalle)}</td><td><button class="pd-btn chico" onclick="_pm.pestana='${['siembra', 'preparacion', 'personal', 'insumos', 'maquinaria'][n]}'; _pmPintar()">Abrir</button></td></tr>`), '')}</div>`;
    } else if (_pm.pestana === 'siembra') {
        el.innerHTML = `<div class="pd-caja"><h3><i class="fas fa-seedling"></i> 1. Plan de siembra ${ed ? '<button class="pd-btn chico primario" style="margin-left:auto" onclick="_pmLotes()"><i class="fas fa-plus"></i> Agregar lotes</button>' : ''}</h3>
            ${tabla('<th>Lote</th><th class="num">Ha</th><th>Cultivo · variedad</th><th>Preparación</th><th>Siembra est.</th><th>Densidad</th><th class="num">Rend. meta</th><th class="num">Producción</th><th>Paquete</th><th class="num">Costo/ha</th><th class="num">Equilibrio</th><th></th>',
                p.lotes.map(l => `<tr><td><b>${_pdEsc(l.lote)}</b></td><td class="num">${_pdN(l.area_ha)}</td><td>${_pdEsc(l.cultivo)} · <b>${_pdEsc(l.variedad || '—')}</b>${l.uso ? ` <span class="pd-et gris">${l.uso}</span>` : ''}</td>
                    <td>${_pdEsc(l.sistema_preparacion || '—')}</td><td>${_pdF(l.fecha_siembra_est)}</td><td>${_pdEsc(l.densidad || '—')}</td><td class="num">${l.rendimiento_meta === null ? '—' : _pdN(l.rendimiento_meta) + ' t/ha'}</td>
                    <td class="num">${l.produccion_t === null ? '—' : _pdN(l.produccion_t, 1) + ' t'}</td><td>${_pdEsc(l.paquete || '—')}</td><td class="num">${_pdBs(l.costo_ha_bs)}</td>
                    <td class="num" title="Rendimiento para cubrir el costo directo">${l.rend_equilibrio === null ? '—' : _pdN(l.rend_equilibrio) + ' t/ha'}</td>
                    <td style="white-space:nowrap">${ed ? `<button class="pd-btn chico" onclick="_pmLotes(${l.id})"><i class="fas fa-pen"></i></button>` : ''}${quitar('lote', l.id)}</td></tr>`)
                    .concat(p.lotes.length ? [`<tr class="pd-total"><td>TOTAL</td><td class="num">${_pdN(p.totales.ha)}</td><td colspan="4"></td><td class="num">${p.totales.rend_meta ? _pdN(p.totales.rend_meta) + ' t/ha' : ''}</td>
                        <td class="num">${_pdN(p.totales.produccion_t, 1)} t</td><td></td><td class="num">${_pdBs(p.totales.costo_ha_bs)}</td><td colspan="2"></td></tr>`] : []),
                'Agregue los lotes que se van a sembrar: cultivo, variedad, fecha, densidad y rendimiento meta.')}</div>`;
    } else if (_pm.pestana === 'preparacion') {
        el.innerHTML = `<div class="pd-caja"><h3><i class="fas fa-tractor"></i> 2. Preparación del suelo prevista</h3>
            ${tabla('<th>Lote</th><th>Cultivo</th><th>Sistema</th><th>Labor</th><th class="num">HP</th><th class="num">Ha/día</th><th class="num">Diésel L/ha</th><th class="num">Días</th><th class="num">Diésel total</th><th>Inicio</th><th>Fin</th><th></th>',
                p.preparacion.map(x => `<tr><td><b>${_pdEsc(x.lote || 'Todos')}</b></td><td>${_pdEsc(x.cultivo || '—')}</td><td>${_pdEsc(x.sistema_preparacion || '—')}</td><td>${_pdEsc(x.labor)}</td>
                    <td class="num">${_pdN(x.potencia_hp, 0)}</td><td class="num">${_pdN(x.rendimiento_ha_dia)}</td><td class="num">${_pdN(x.diesel_l_ha)}</td><td class="num">${_pdN(x.dias, 1)}</td>
                    <td class="num">${x.diesel_total === null ? '—' : _pdN(x.diesel_total, 0) + ' L'}</td><td>${_pdF(x.fecha_inicio)}</td><td>${_pdF(x.fecha_fin)}</td><td>${quitar('preparacion', x.id)}</td></tr>`),
                'Sin labores de preparación previstas.')}
            ${ed ? `<h4 style="margin:14px 0 6px">Agregar labor prevista</h4><div class="pd-form" id="pm-prep">
                <label>Lote<select name="lote_id"><option value="">Todos los lotes del plan</option>${p.lotes.map(l => `<option value="${l.lote_id}">${_pdEsc(l.lote)}</option>`).join('')}</select></label>
                <label>Labor<input name="labor" list="pm-labores" placeholder="Rastra pesada"><datalist id="pm-labores">${_pd.ctx.catalogos.labores.map(x => `<option value="${x}">`).join('')}</datalist></label>
                <label>Sistema<select name="sistema_preparacion"><option value="">—</option>${PP_SISTEMAS.map(s => `<option>${s}</option>`).join('')}</select></label>
                <label>Cultivo<input name="cultivo" value="Soya"></label><label>Potencia (HP)<input name="potencia_hp" type="number" min="0"></label>
                <label>Rendimiento (ha/día)<input name="rendimiento_ha_dia" type="number" step="0.1" min="0"></label><label>Diésel (L/ha)<input name="diesel_l_ha" type="number" step="0.1" min="0"></label>
                <label>Inicio<input name="fecha_inicio" type="date"></label><label>Fin<input name="fecha_fin" type="date"></label></div>
                <button class="pd-btn primario chico" style="margin-top:8px" onclick="_pmAgregar('preparacion', 'pm-prep', this)"><i class="fas fa-plus"></i> Agregar</button>` : ''}</div>`;
    } else if (_pm.pestana === 'personal' || _pm.pestana === 'maquinaria') {
        const pers = _pm.pestana === 'personal';
        const filas = p.recursos.filter(r => r.clase === (pers ? 'personal' : 'maquinaria'));
        const cab = pers ? ['Nombre y apellido', 'Cargo / rol', 'Especialidad / labor', 'Tipo de contrato', 'Estatus'] : ['Código ID', 'Equipo / modelo', 'Implemento', 'Potencia / ancho', 'Horas máq. / ha', 'Cantidad'];
        el.innerHTML = `<div class="pd-caja"><h3><i class="fas ${pers ? 'fa-users' : 'fa-gears'}"></i> ${pers ? '3. Recursos: personal' : '5. Asignación de maquinaria'}</h3>
            ${tabla(cab.map(c => `<th>${c}</th>`).join('') + '<th></th>', filas.map(r => `<tr><td><b>${_pdEsc(r.nombre)}</b></td><td>${_pdEsc(r.detalle1 || '—')}</td><td>${_pdEsc(r.detalle2 || '—')}</td>
                <td>${_pdEsc(r.detalle3 || '—')}</td><td>${_pdEsc(r.estatus || '—')}</td>${pers ? '' : `<td>${_pdN(r.cantidad)}</td>`}<td>${quitar('recurso', r.id)}</td></tr>`),
                pers ? 'Sin personal asignado (permanentes, temporales, contratistas).' : 'Sin maquinaria asignada (tractores, sembradoras, fumigadoras, cosechadoras).')}
            ${ed ? `<h4 style="margin:14px 0 6px">Agregar</h4><div class="pd-form" id="pm-recurso"><input type="hidden" name="clase" value="${pers ? 'personal' : 'maquinaria'}">
                ${pers ? `<label>Nombre o puesto<input name="nombre"></label><label>Cargo / rol<input name="detalle1"></label><label>Especialidad / labor<input name="detalle2"></label>
                    <label>Tipo de contrato<select name="detalle3"><option>Permanente</option><option>Temporal</option><option>Contratista</option></select></label><label>Estatus<input name="estatus" placeholder="Confirmado, por contratar…"></label>`
                : `<label>Código<input name="nombre" list="pm-tractores" placeholder="T-01"><datalist id="pm-tractores">${_pd.ctx.tractores.map(t => `<option value="${_pdEsc(t.identificador)}">${_pdEsc((t.marca || '') + ' ' + (t.modelo || ''))}</option>`).join('')}</datalist></label>
                    <label>Equipo / modelo<input name="detalle1"></label><label>Implemento<input name="detalle2"></label><label>Potencia / ancho<input name="detalle3"></label>
                    <label>Horas máq. / ha<input name="estatus"></label><label>Cantidad<input name="cantidad" type="number" min="0" step="1" value="1"></label>`}</div>
                <button class="pd-btn primario chico" style="margin-top:8px" onclick="_pmAgregar('recursos', 'pm-recurso', this)"><i class="fas fa-plus"></i> Agregar</button>` : ''}</div>`;
    } else if (_pm.pestana === 'insumos') {
        el.innerHTML = `<div class="pd-caja"><h3><i class="fas fa-flask"></i> 4. Programación de insumos: necesidad contra stock
                <button class="pd-btn chico" style="margin-left:auto" onclick="navigateTo ? navigateTo('paquetes') : null"><i class="fas fa-box-open"></i> Paquetes tecnológicos</button></h3>
            <p style="color:#64748b;font-size:.85rem;margin:0 0 8px">Cantidad = ha del lote × dosis × % del paquete asignado. "A comprar" = lo que falta contra el stock de bodega.</p>
            ${tabla('<th>Insumo</th><th>Tipo</th><th>Etapas</th><th class="num">Necesario</th><th class="num">Stock</th><th class="num">A comprar</th><th class="num">Costo</th>',
                p.insumos.map(i => `<tr><td><b>${_pdEsc(i.descripcion)}</b>${i.producto_id ? '' : ' <span class="pd-et gris" title="No está enlazado al catálogo de bodega">sin catálogo</span>'}</td><td>${_pdEsc(i.tipo || '—')}</td>
                    <td><small>${_pdEsc(i.etapas)}</small></td><td class="num">${_pdN(i.cantidad, 1)} ${_pdEsc(i.unidad || '')}</td><td class="num">${i.stock === null ? '—' : _pdN(i.stock, 1)}</td>
                    <td class="num">${i.faltante === null ? '—' : (i.faltante > 0 ? `<span class="pd-et rojo">${_pdN(i.faltante, 1)}</span>` : '<span class="pd-et verde">0</span>')}</td>
                    <td class="num">${i.sin_precio ? '<span class="pd-et ambar">sin precio</span>' : _pdBs(i.costo_bs)}</td></tr>`),
                'Asigne un paquete tecnológico a los lotes del plan para calcular los insumos.')}</div>`;
    } else if (_pm.pestana === 'cronograma') {
        el.innerHTML = `<div class="pd-caja"><h3><i class="fas fa-calendar-days"></i> Cronograma previsto</h3><p style="color:#64748b;font-size:.85rem;margin:0 0 8px">Fecha estimada de siembra + DDS de cada etapa del paquete.</p>
            ${tabla('<th>Fecha</th><th>Etapa</th><th class="num">DDS</th><th class="num">Ha</th><th>Lotes</th>', p.cronograma.map(c => `<tr><td><b>${_pdF(c.fecha)}</b></td><td>${_pdEsc(c.etapa)}</td>
                <td class="num">${c.dds}</td><td class="num">${_pdN(c.ha)}</td><td><small>${_pdEsc(c.lotes.join(', '))}</small></td></tr>`), 'Indique la fecha estimada de siembra y el paquete de los lotes.')}</div>`;
    } else {
        el.innerHTML = `<div class="pd-caja"><h3><i class="fas fa-scale-balanced"></i> Plan contra real</h3>
            <p style="color:#64748b;font-size:.85rem;margin:0 0 8px">Ha planificadas contra ha sembradas (Avance de Siembra). La diferencia es lo que enseña para la próxima campaña.</p>
            ${tabla('<th>Lote</th><th>Cultivo · variedad</th><th class="num">Ha plan</th><th class="num">Ha sembradas</th><th class="num">Diferencia</th>', p.plan_vs_real.map(r => {
                const dif = r.ha_real - r.ha_plan;
                return `<tr><td><b>${_pdEsc(r.lote)}</b></td><td>${_pdEsc(r.cultivo)} · ${_pdEsc(r.variedad || '—')}</td><td class="num">${_pdN(r.ha_plan)}</td><td class="num">${_pdN(r.ha_real)}</td>
                    <td class="num">${r.ha_real ? `<span class="pd-et ${Math.abs(dif) < 0.5 ? 'verde' : (dif < 0 ? 'ambar' : 'azul')}">${dif > 0 ? '+' : ''}${_pdN(dif)}</span>` : '<span class="pd-et gris">sin sembrar</span>'}</td></tr>`;
            }), 'Sin lotes en el plan.')}</div>`;
    }
}

async function _pmGuardarAjustes(btn) {
    const el = document.getElementById('pm-ajustes');
    const precios = {};
    el.querySelectorAll('[data-cultivo]').forEach(i => { if (i.value !== '') precios[i.dataset.cultivo] = i.value; });
    btn.disabled = true;
    try { _pm.plan = await _pdApi('PUT', `/planes/${_pm.plan.id}`, { ..._pdLeer(el), precios }); _pdAviso('Guardado', 'success'); _pmPintar(); }
    catch (e) { _pdAviso(e.message, 'error'); } finally { btn.disabled = false; }
}

async function _pmAgregar(tipo, cont, btn) {
    btn.disabled = true;
    try { _pm.plan = await _pdApi('POST', `/planes/${_pm.plan.id}/${tipo}`, _pdLeer(document.getElementById(cont))); _pdAviso('Agregado', 'success'); _pmPintar(); }
    catch (e) { _pdAviso(e.message, 'error'); } finally { btn.disabled = false; }
}

async function _pmQuitar(tipo, id) {
    if (!confirm('¿Quitar esta fila del plan?')) return;
    try { _pm.plan = await _pdApi('DELETE', `/planes/${tipo}/${id}`); _pmPintar(); } catch (e) { _pdAviso(e.message, 'error'); }
}

/** Agregar lotes al plan (varios con los mismos datos) o editar uno */
async function _pmLotes(id) {
    const l = id ? _pm.plan.lotes.find(x => x.id === id) : null;
    const paquetes = await _pdApi('GET', '/paquetes').catch(() => []);
    const en = new Set(_pm.plan.lotes.map(x => x.lote_id));
    const v = (k) => (l && l[k] !== null && l[k] !== undefined ? _pdEsc(l[k]) : '');
    const html = `<div class="pd-form">
            ${l ? `<label>Lote<input value="${_pdEsc(l.lote)}" disabled></label><label>Ha<input name="area_ha" type="number" step="0.01" min="0" value="${v('area_ha')}"></label>` : ''}
            <label>Cultivo<input name="cultivo" list="pm-cultivos" value="${v('cultivo') || 'Soya'}"><datalist id="pm-cultivos">${['Soya', 'Arroz', 'Maíz', 'Chía', 'Sorgo'].map(c => `<option value="${c}">`).join('')}</datalist></label>
            <label>Variedad<input name="variedad" list="pm-variedades" value="${v('variedad')}"><datalist id="pm-variedades">${_pd.ctx.variedades.map(x => `<option value="${_pdEsc(x.nombre)}">${_pdEsc(x.cultivo)}</option>`).join('')}</datalist></label>
            <label>Uso<select name="uso"><option value="">—</option><option value="grano" ${l && l.uso === 'grano' ? 'selected' : ''}>Grano</option><option value="semilla" ${l && l.uso === 'semilla' ? 'selected' : ''}>Semilla</option></select></label>
            <label>Sistema de preparación<select name="sistema_preparacion"><option value="">—</option>${PP_SISTEMAS.map(s => `<option ${l && l.sistema_preparacion === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
            <label>Fecha estimada de siembra<input name="fecha_siembra_est" type="date" value="${v('fecha_siembra_est')}"></label>
            <label>Densidad<input name="densidad" value="${v('densidad')}" placeholder="14 sem/m · 70 kg/ha"></label>
            <label>Rendimiento meta (t/ha)<input name="rendimiento_meta" type="number" step="0.01" min="0" value="${v('rendimiento_meta')}"></label>
            <label>Paquete tecnológico<select name="paquete_id"><option value="">—</option>${paquetes.filter(x => x.activo).map(x => `<option value="${x.id}" ${l && l.paquete_id === x.id ? 'selected' : ''}>${_pdEsc(x.nombre)} (${_pdEsc(x.cultivo)})</option>`).join('')}</select>
                ${paquetes.length ? '' : '<small>Todavía no hay paquetes: créelos en Paquetes Tecnológicos.</small>'}</label>
            <label class="ancho">Maquinaria clave<input name="maquinaria" value="${v('maquinaria')}"></label>
            <label class="ancho">Observaciones<input name="observaciones" value="${v('observaciones')}"></label>
            ${l ? `<label class="ancho">Motivo del cambio <small style="color:#64748b">(obligatorio si modifica algo — queda en el historial del lote)</small>
                <textarea name="motivo" rows="2" placeholder="Ej: se amplió a 18 ha porque el lote vecino quedó libre"></textarea></label>` : ''}
        </div>
        ${l ? `<p style="margin:14px 0 0;font-size:.82rem"><a href="#" onclick="_pmHistorialLote(${l.id}); return false;"><i class="fas fa-clock-rotate-left"></i> Ver historial de cambios de este lote</a></p>` : `<div style="display:flex;gap:8px;align-items:center;margin:14px 0 8px;flex-wrap:wrap"><b>Lotes</b> <small id="pp-cuenta" style="color:#64748b">ninguno elegido</small>
            <input type="search" placeholder="Filtrar (A, B1, C…)" style="margin-left:auto;min-height:34px;border:1px solid #cbd5e1;border-radius:8px;padding:0 8px" oninput="_ppFiltrarLotes(this)"></div>
            <p style="margin:0 0 6px;font-size:.8rem;color:#64748b">Cada lote entra con su área del mapa. Si un lote lleva dos variedades, agréguelo dos veces y ajuste las ha de cada una.</p>
            <div class="pd-lotes">${_pd.ctx.lotes.map(x => `<label data-n="${_pdEsc(x.nombre.toUpperCase())}" class="${en.has(x.id) ? 'ocupado' : ''}" style="${en.has(x.id) ? 'cursor:pointer;opacity:.7' : ''}">
                <input type="checkbox" value="${x.id}" onchange="this.parentElement.classList.toggle('marcado', this.checked); _ppContar(this)">
                <b>${_pdEsc(x.nombre)}</b><small>${x.area_ha ? _pdN(x.area_ha) + ' ha' : ''}${en.has(x.id) ? ' · ya en el plan' : ''}</small></label>`).join('')}</div>`}`;
    _pdVentana(l ? `Lote ${_pdEsc(l.lote)} en el plan` : 'Agregar lotes al plan de siembra', html, [
        { texto: 'Cancelar' },
        { texto: '<i class="fas fa-check"></i> Guardar', clase: 'primario', accion: async (el) => {
            const d = _pdLeer(el);
            if (l) _pm.plan = await _pdApi('PUT', `/planes/lotes/${l.id}`, d);
            else {
                d.lote_ids = [...el.querySelectorAll('.pd-lotes input:checked')].map(i => parseInt(i.value, 10));
                _pm.plan = await _pdApi('POST', `/planes/${_pm.plan.id}/lotes`, d);
            }
            _pdAviso('Plan actualizado', 'success');
            _pmPintar();
        } }
    ], 860);
}

/** Línea de tiempo de cambios de un lote del plan — qué campo, de qué a qué, y por qué. */
async function _pmHistorialLote(planLoteId) {
    const hist = await _pdApi('GET', `/planes/lotes/${planLoteId}/historial`).catch((e) => { _pdAviso(e.message, 'error'); return []; });
    const html = hist.length
        ? `<ul class="pd-lista-mini">${hist.map(h => `
            <li style="flex-direction:column;align-items:stretch;gap:3px">
                <div style="display:flex;justify-content:space-between;gap:8px"><b>${_pdEsc(h.etiqueta)}</b><span style="color:#64748b">${_pdEsc(h.usuario || 'sistema')} · ${_pdF(h.created_at)}</span></div>
                <div>${_pdEsc(h.valor_anterior ?? '—')} → <b>${_pdEsc(h.valor_nuevo ?? '—')}</b></div>
                <div style="color:#475569;font-style:italic">“${_pdEsc(h.motivo)}”</div>
            </li>`).join('')}</ul>`
        : '<p style="color:#64748b">Este lote no tiene cambios registrados todavía.</p>';
    _pdVentana('Historial de cambios', html, [{ texto: 'Cerrar' }], 620);
}

function _pmAprobar() {
    const t = _pm.plan.totales;
    _pdVentana('Aprobar el Programa Maestro', `<p style="margin-top:0">Al aprobarlo queda como <b>línea base</b> de la campaña: ${t.lotes} lotes, ${_pdN(t.ha)} ha,
        producción esperada ${_pdN(t.produccion_t, 0)} t, costo directo ${_pdBs(t.costo_bs)}. Después se compara con lo real.</p>
        <p style="color:#64748b;font-size:.88rem">No bloquea nada: se puede sembrar un lote que no esté en el plan. Para cambiarlo después hay que reabrirlo, y queda constancia.</p>`,
        [{ texto: 'Cancelar' }, { texto: '<i class="fas fa-stamp"></i> Aprobar', clase: 'primario', accion: async () => { await _pdApi('POST', `/planes/${_pm.plan.id}/aprobar`); _pdAviso('Programa Maestro aprobado', 'success'); _pmCargar(); } }], 560);
}

function _pmReabrir() {
    _pdVentana('Reabrir el Programa Maestro', `<p style="margin-top:0">Vuelve a borrador para ajustarlo. La línea base aprobada se conserva y el motivo queda en las observaciones.</p>
        <div class="pd-form"><label class="ancho">Motivo<textarea name="motivo" autofocus></textarea></label></div>`,
        [{ texto: 'Cancelar' }, { texto: 'Reabrir', clase: 'primario', accion: async (el) => { await _pdApi('POST', `/planes/${_pm.plan.id}/reabrir`, _pdLeer(el)); _pdAviso('Plan reabierto', 'success'); _pmCargar(); } }], 520);
}

// ═══════════════════════════════════════════════════════════════════════════════
// PAQUETES TECNOLÓGICOS
// ═══════════════════════════════════════════════════════════════════════════════
async function loadPaquetes(container) {
    _pq.cont = container;
    container.innerHTML = _PD_CSS + '<div class="app-content"><div class="pd-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</div></div>';
    try { await _pdContexto(); } catch (e) { container.innerHTML = _PD_CSS + `<div class="app-content"><div class="pd-vacio">${_pdEsc(e.message)}</div></div>`; return; }
    await _pqLista();
}

async function _pqLista() {
    _pq.lista = await _pdApi('GET', '/paquetes').catch(e => { _pdAviso(e.message, 'error'); return []; });
    const ed = _pdPuede('plan_editar');
    const tieneEjemplo = _pq.lista.some(p => /ejemplo del Programa Maestro/i.test(p.nombre));
    _pq.cont.innerHTML = _PD_CSS + _pdCabecera('fa-box-open', 'Paquetes Tecnológicos', 'La receta por hectárea de cada cultivo (pestaña 4 del Programa Maestro): se arma una vez y se usa en todos los lotes',
        ed ? `<button class="pd-btn primario" onclick="_pqEditar()"><i class="fas fa-plus"></i> Nuevo paquete</button>
              ${tieneEjemplo ? '' : '<button class="pd-btn" onclick="_pqEjemplo(this)"><i class="fas fa-file-import"></i> Cargar el ejemplo de soya</button>'}` : '')
        + `<div class="app-content">${_pq.lista.length ? `<div class="pd-tabla-envuelta"><table class="pd-tabla" style="background:#fff;border-radius:12px"><thead><tr><th>Paquete</th><th>Cultivo</th><th>Moneda</th>
            <th class="num">Ítems</th><th class="num">Costo/ha (sin cosecha)</th><th class="num">Cosecha/ha</th><th>Pendiente</th><th class="num">Lotes del plan</th><th></th></tr></thead><tbody>
            ${_pq.lista.map(p => `<tr class="${p.activo ? '' : 'apagada'}"><td><b>${_pdEsc(p.nombre)}</b>${p.descripcion ? `<br><small style="color:#64748b">${_pdEsc(p.descripcion)}</small>` : ''}</td>
                <td>${_pdEsc(p.cultivo)}</td><td>${p.moneda === 'USD' ? 'US$' : 'Bs'}</td><td class="num">${p.items}</td><td class="num">${_pdN(p.costo_ha)}</td><td class="num">${_pdN(p.cosecha_ha)}</td>
                <td>${p.sin_precio ? `<span class="pd-et ambar">${p.sin_precio} insumo(s) sin precio</span>` : '<span class="pd-et verde">completo</span>'}</td><td class="num">${p.usado_en}</td>
                <td><button class="pd-btn chico" onclick="_pqEditar(${p.id})">${ed ? '<i class="fas fa-pen"></i> Editar' : '<i class="fas fa-eye"></i> Ver'}</button></td></tr>`).join('')}
            </tbody></table></div>` : `<div class="pd-vacio"><i class="fas fa-box-open" style="font-size:1.6rem;color:#94a3b8"></i><p>Todavía no hay paquetes tecnológicos.</p>
                <p style="font-size:.88rem">Puede empezar por el ejemplo de soya del Programa Maestro (siembra, secuencial, 7 aplicaciones, desecación y cosecha) y completar los precios.</p></div>`}</div>`;
}

async function _pqEjemplo(btn) {
    btn.disabled = true;
    try { const p = await _pdApi('POST', '/paquetes/ejemplo'); _pdAviso(`Paquete "${p.nombre}" creado con ${p.items.length} filas`, 'success'); _pqEditar(p.id); }
    catch (e) { _pdAviso(e.message, 'error'); btn.disabled = false; }
}

async function _pqEditar(id) {
    const [p, productos] = await Promise.all([id ? _pdApi('GET', `/paquetes/${id}`) : Promise.resolve({ nombre: '', cultivo: 'Soya', moneda: 'USD', descripcion: '', activo: true, items: [] }), _pdProductos()]);
    _pq.edit = p;
    const ed = _pdPuede('plan_editar'), dis = ed ? '' : 'disabled';
    _pq.cont.innerHTML = _PD_CSS + _pdCabecera('fa-box-open', id ? 'Paquete: ' + _pdEsc(p.nombre) : 'Nuevo paquete tecnológico', 'Costo/ha = precio × dosis × % · Cantidad en el plan = ha × dosis × %',
        `<button class="pd-btn" onclick="_pqLista()"><i class="fas fa-arrow-left"></i> Volver</button>${ed ? '<button class="pd-btn primario" onclick="_pqGuardar(this)"><i class="fas fa-check"></i> Guardar</button>' : ''}`)
        + `<div class="app-content"><div class="pd-caja"><div class="pd-form" id="pq-cab">
            <label>Nombre<input name="nombre" value="${_pdEsc(p.nombre)}" ${dis}></label><label>Cultivo<input name="cultivo" value="${_pdEsc(p.cultivo)}" ${dis}></label>
            <label>Moneda de los precios<select name="moneda" ${dis} onchange="_pqTotales()"><option value="USD" ${p.moneda === 'USD' ? 'selected' : ''}>Dólares (US$)</option><option value="BOB" ${p.moneda === 'BOB' ? 'selected' : ''}>Bolivianos (Bs)</option></select></label>
            <label style="flex-direction:row;align-items:center;gap:8px;margin-top:20px"><input type="checkbox" name="activo" ${p.activo ? 'checked' : ''} ${dis} style="min-height:auto;width:18px;height:18px"> Activo</label>
            <label class="ancho">Descripción<input name="descripcion" value="${_pdEsc(p.descripcion || '')}" ${dis}></label></div></div>
        <div class="pd-caja"><h3><i class="fas fa-table-list"></i> Etapas, insumos y labores <span id="pq-tot" style="margin-left:auto;font-size:.85rem;font-weight:600;color:#166534"></span></h3>
            <datalist id="pq-productos">${productos.map(x => `<option value="${_pdEsc(x.nombre)}">${_pdEsc(x.ingrediente_activo || '')}</option>`).join('')}</datalist>
            <div class="pd-tabla-envuelta"><table class="pd-tabla" id="pq-items"><thead><tr><th>Etapa</th><th class="num">DDS</th><th>I/L/C</th><th>Insumo o labor</th><th>Tipo</th><th>Casa comercial</th>
                <th>Unidad</th><th class="num">Precio</th><th class="num">Dosis/ha</th><th class="num">%</th><th class="num">Costo/ha</th><th></th></tr></thead><tbody></tbody></table></div>
            ${ed ? `<div style="display:flex;gap:8px;margin-top:8px"><button class="pd-btn chico" onclick="_pqFila()"><i class="fas fa-plus"></i> Agregar fila</button></div>` : ''}
            <p style="color:#64748b;font-size:.8rem">I = insumo · L = labor · C = cosecha. Si el nombre del insumo coincide con un producto de bodega, queda enlazado (se compara con el stock al planificar).</p>
        </div></div>`;
    (p.items.length ? p.items : [{ etapa: 'Siembra', dds: 0, clase: 'I', porcentaje: 100 }]).forEach(it => _pqFila(it));
    _pqTotales();
}

function _pqFila(it = {}) {
    const ed = _pdPuede('plan_editar'), dis = ed ? '' : 'disabled';
    const tb = document.querySelector('#pq-items tbody');
    const ultima = tb.lastElementChild;
    const etapa = it.etapa !== undefined ? it.etapa : (ultima ? ultima.querySelector('[data-k=etapa]').value : '');
    const dds = it.dds !== undefined ? it.dds : (ultima ? ultima.querySelector('[data-k=dds]').value : '');
    const tr = document.createElement('tr');
    // Los números llegan como "50.0000" (NUMERIC de la base): se muestran sin ceros de más
    const limpio = (val, tipo) => (val === null || val === undefined || val === '' ? '' : (tipo === 'number' ? String(Number(val)) : _pdEsc(val)));
    const inp = (k, val, tipo = 'text', ancho = 90, extra = '') => `<input data-k="${k}" type="${tipo}" value="${limpio(val, tipo)}" ${dis} ${extra}
        style="width:${ancho}px;min-height:32px;border:1px solid #cbd5e1;border-radius:6px;padding:0 6px;${tipo === 'number' ? 'text-align:right;' : ''}" oninput="_pqTotales()">`;
    tr.innerHTML = `<td>${inp('etapa', etapa, 'text', 110)}</td><td>${inp('dds', dds, 'number', 56)}</td>
        <td><select data-k="clase" ${dis} onchange="_pqTotales()" style="min-height:32px;border:1px solid #cbd5e1;border-radius:6px">${['I', 'L', 'C'].map(c => `<option ${it.clase === c ? 'selected' : ''}>${c}</option>`).join('')}</select></td>
        <td>${inp('descripcion', it.descripcion, 'text', 220, 'list="pq-productos"')}<input type="hidden" data-k="producto_id" value="${it.producto_id || ''}">
            ${it.producto_id ? `<br><small style="color:#166534" title="Enlazado al catálogo">✓ ${_pdEsc(it.producto_nombre || 'en bodega')}</small>` : ''}</td>
        <td>${inp('tipo', it.tipo, 'text', 100)}</td><td>${inp('casa_comercial', it.casa_comercial, 'text', 100)}</td><td>${inp('unidad', it.unidad, 'text', 56)}</td>
        <td>${inp('precio', it.precio, 'number', 72, 'step="0.0001" min="0"')}</td><td>${inp('dosis', it.dosis, 'number', 72, 'step="0.0001" min="0"')}</td>
        <td>${inp('porcentaje', it.porcentaje ?? 100, 'number', 56, 'step="1" min="0" max="100"')}</td><td class="num" data-costo>—</td>
        <td>${ed ? '<button class="pd-btn chico peligro" onclick="this.closest(\'tr\').remove(); _pqTotales()"><i class="fas fa-trash"></i></button>' : ''}</td>`;
    tb.appendChild(tr);
    if (it.precio === null && it.clase === 'I') tr.querySelector('[data-k=precio]').style.background = '#fffbeb';
}

function _pqItems() {
    return [...document.querySelectorAll('#pq-items tbody tr')].map(tr => {
        const d = {};
        tr.querySelectorAll('[data-k]').forEach(i => { d[i.dataset.k] = i.value.trim(); });
        // Enlace al catálogo: si el nombre coincide exactamente con un producto de bodega
        const pr = (_pd.productos || []).find(x => x.nombre.toUpperCase() === d.descripcion.toUpperCase());
        d.producto_id = d.clase === 'I' && pr ? pr.id : (d.clase === 'I' ? d.producto_id : '');
        return d;
    }).filter(d => d.descripcion || d.etapa);
}

function _pqTotales() {
    const filas = [...document.querySelectorAll('#pq-items tbody tr')];
    const t = { I: 0, L: 0, C: 0 };
    filas.forEach(tr => {
        const g = (k) => tr.querySelector(`[data-k=${k}]`).value;
        const c = Number(g('precio') || 0) * Number(g('dosis') || 0) * Number(g('porcentaje') || 0) / 100;
        t[g('clase')] += c;
        tr.querySelector('[data-costo]').textContent = c ? _pdN(c) : '—';
    });
    const mon = (document.querySelector('#pq-cab [name=moneda]') || {}).value === 'BOB' ? 'Bs' : 'US$';
    const el = document.getElementById('pq-tot');
    if (el) el.textContent = `Insumos ${mon} ${_pdN(t.I)} · Labores ${mon} ${_pdN(t.L)} · Cosecha ${mon} ${_pdN(t.C)} · Total ${mon} ${_pdN(t.I + t.L + t.C)} por ha`;
}

async function _pqGuardar(btn) {
    const d = { ..._pdLeer(document.getElementById('pq-cab')), items: _pqItems() };
    btn.disabled = true;
    try {
        const p = await _pdApi(_pq.edit.id ? 'PUT' : 'POST', _pq.edit.id ? `/paquetes/${_pq.edit.id}` : '/paquetes', d);
        _pdAviso('Paquete guardado', 'success');
        _pqEditar(p.id);
    } catch (e) { _pdAviso(e.message, 'error'); btn.disabled = false; }
}

// ═══════════════════════════════════════════════════════════════════════════════
// VARIEDADES — catálogo por cultivo, con su ciclo (días a cosecha)
// ═══════════════════════════════════════════════════════════════════════════════
const _vr = { lista: [], cont: null };
const VR_CICLO_SUGERIDO = { soya: 120, 'maíz': 105, maiz: 105, girasol: 115, sorgo: 100, trigo: 140, arroz: 150, 'chía': 110, chia: 110 };

async function loadVariedades(container) {
    _vr.cont = container;
    container.innerHTML = _PD_CSS + '<div class="app-content"><div class="pd-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</div></div>';
    try { await _pdContexto(); } catch (e) { container.innerHTML = _PD_CSS + `<div class="app-content"><div class="pd-vacio">${_pdEsc(e.message)}</div></div>`; return; }
    await _vrLista();
}

async function _vrLista() {
    _vr.lista = await _pdApi('GET', '/variedades').catch(e => { _pdAviso(e.message, 'error'); return []; });
    const ed = _pdPuede('plan_editar');
    const porCultivo = _vr.lista.reduce((m, v) => ((m[v.cultivo] ??= []).push(v), m), {});
    _vr.cont.innerHTML = _PD_CSS + _pdCabecera('fa-seedling', 'Variedades', 'Una sola lista por cultivo — evita que "TMG 7062" y "tmg7062" queden como si fueran dos variedades distintas',
        ed ? `<button class="pd-btn primario" onclick="_vrEditar()"><i class="fas fa-plus"></i> Nueva variedad</button>` : '')
        + `<div class="app-content">${Object.keys(porCultivo).length ? Object.entries(porCultivo).sort(([a], [b]) => a.localeCompare(b)).map(([cultivo, vs]) => `
            <div class="pd-caja">
                <h3><i class="fas fa-leaf"></i> ${_pdEsc(cultivo)}</h3>
                <div class="pd-tabla-envuelta"><table class="pd-tabla"><thead><tr><th>Variedad</th><th class="num">Ciclo (días)</th><th>Estado</th><th></th></tr></thead><tbody>
                    ${vs.sort((a, b) => a.nombre.localeCompare(b.nombre)).map(v => `<tr class="${v.activo ? '' : 'apagada'}">
                        <td><b>${_pdEsc(v.nombre)}</b></td><td class="num">${v.ciclo_dias}</td>
                        <td>${v.activo ? '<span class="pd-et verde">activa</span>' : '<span class="pd-et gris">inactiva</span>'}</td>
                        <td><button class="pd-btn chico" onclick="_vrEditar(${v.id})">${ed ? '<i class="fas fa-pen"></i> Editar' : '<i class="fas fa-eye"></i> Ver'}</button></td></tr>`).join('')}
                </tbody></table></div>
            </div>`).join('') : `<div class="pd-vacio"><i class="fas fa-seedling" style="font-size:1.6rem;color:#94a3b8"></i><p>Todavía no hay variedades cargadas.</p>
                <p style="font-size:.88rem">Se usan al armar el plan de siembra y en el Control de Siembra, para calcular DDS y fecha estimada de cosecha.</p></div>`}</div>`;
}

function _vrEditar(id) {
    const v = id ? _vr.lista.find(x => x.id === id) : null;
    const ed = _pdPuede('plan_editar');
    const cultivosConocidos = [...new Set(_vr.lista.map(x => x.cultivo))];
    const html = `<div class="pd-form">
        <label>Cultivo<input name="cultivo" list="vr-cultivos" value="${v ? _pdEsc(v.cultivo) : ''}" ${ed ? '' : 'disabled'} oninput="_vrSugerirCiclo(this)">
            <datalist id="vr-cultivos">${cultivosConocidos.map(c => `<option value="${_pdEsc(c)}">`).join('')}</datalist></label>
        <label>Nombre de la variedad<input name="nombre" value="${v ? _pdEsc(v.nombre) : ''}" ${ed ? '' : 'disabled'} placeholder="Ej: TMG 7062"></label>
        <label>Ciclo (días a cosecha)<input name="ciclo_dias" type="number" min="30" max="400" value="${v ? v.ciclo_dias : ''}" ${ed ? '' : 'disabled'}></label>
        ${v ? `<label>Estado<select name="activo" ${ed ? '' : 'disabled'}><option value="true" ${v.activo ? 'selected' : ''}>Activa</option><option value="false" ${!v.activo ? 'selected' : ''}>Inactiva (no aparece como sugerencia)</option></select></label>` : ''}
    </div>
    <p style="margin:10px 0 0;font-size:.82rem;color:#64748b">Si ya existe una variedad con ese mismo nombre para ese cultivo, se avisa en vez de duplicarla.</p>`;
    _pdVentana(v ? `Variedad: ${_pdEsc(v.nombre)}` : 'Nueva variedad', html,
        ed ? [{ texto: 'Cancelar' }, { texto: '<i class="fas fa-check"></i> Guardar', clase: 'primario', accion: async (el) => {
            const d = _pdLeer(el);
            await _pdApi(v ? 'PUT' : 'POST', v ? `/variedades/${v.id}` : '/variedades', d);
            _pdAviso('Variedad guardada', 'success');
            await _vrLista();
        } }] : [{ texto: 'Cerrar' }], 480);
}

/** Sugiere el ciclo típico del cultivo elegido, si el campo todavía está vacío. */
function _vrSugerirCiclo(input) {
    const campo = input.closest('.pd-form').querySelector('[name=ciclo_dias]');
    if (campo && !campo.value) {
        const sugerido = VR_CICLO_SUGERIDO[input.value.trim().toLowerCase()];
        if (sugerido) campo.value = sugerido;
    }
}

window.loadPlanCampania = loadPlanCampania;
window.loadPaquetes = loadPaquetes;
window.loadVariedades = loadVariedades;

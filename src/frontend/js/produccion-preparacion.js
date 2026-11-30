/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * PREPARACIÓN DEL ÁREA — ERP LaSierra360 (RV.PPRO.02 · RV.FPRO.02.1)
 * ═══════════════════════════════════════════════════════════════════════════════
 * Órdenes de preparación por lote, con los 4 bloques del Control Integral:
 *   1 Contexto · 2 Inspección (riesgos y oportunidades por separado, análisis de suelo)
 *   3 Ejecución (labores con la revisión de la máquina, enmiendas, desvíos)
 *   4 Liberación (verificación final, sin desvíos ni riesgos abiertos, firma)
 * Modos del menú: 'ordenes' (todas), 'labores' (las que se están trabajando),
 * 'liberacion' (las que esperan el V°B°). Comunes en produccion.js.
 */

const _pp = { modo: 'ordenes', lista: [], totales: null, cont: null, q: '', abierta: null, bloque: 1 };
const PP_SISTEMAS = ['Convencional', 'Siembra directa', 'Labranza mínima', 'Labranza de conservación', 'Arroz (camellones y riego)'];
const PP_CAL = { bien: ['Bien', ''], atencion: ['Atención', 'atencion'], mal: ['Mal', 'mal'] };
const PP_INSP = [['accesos', 'Accesos'], ['drenajes', 'Drenajes'], ['erosion', 'Erosión'], ['compactacion', 'Compactación'], ['malezas', 'Malezas']];
const PP_ESTADO = { programada: ['Programada', 'gris'], en_labores: ['En labores', 'ambar'], liberada: ['Liberada', 'verde'], anulada: ['Anulada', 'rojo'] };

async function loadPreparacion(container, modo) {
    _pp.cont = container;
    _pp.modo = modo || 'ordenes';
    _pp.abierta = null;
    container.innerHTML = _PD_CSS + '<div class="app-content"><div class="pd-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</div></div>';
    try { await _pdContexto(); } catch (e) { container.innerHTML = _PD_CSS + `<div class="app-content"><div class="pd-vacio">${_pdEsc(e.message)}</div></div>`; return; }
    await _ppCargar();
}

async function _ppCargar() {
    const camp = _pd.campania;
    const titulos = { ordenes: ['Órdenes e Inspección', 'Una orden por lote: inspección inicial, riesgos y oportunidades, labores y liberación'],
        labores: ['Labores y Enmiendas', 'Pasadas de máquina con su revisión, enmiendas y desvíos, lote por lote'],
        liberacion: ['Liberación de Lotes', 'Inspección final y V°B° del Coordinador de Campo: sin liberación el lote no se siembra'] };
    const [t, sub] = titulos[_pp.modo] || titulos.ordenes;
    const acciones = `${_pdSelectorCampania('_ppCargar')}
        ${_pdPuede('prep_editar') ? `<button class="pd-btn primario" onclick="_ppProgramar()"><i class="fas fa-calendar-plus"></i> Programar lotes</button>` : ''}
        <button class="pd-btn" onclick="window.open('/api/produccion/preparaciones/reporte.pdf?campania_id=${camp}', '_blank')"><i class="fas fa-file-pdf"></i> RV.FPRO.02.1</button>`;
    _pp.cont.innerHTML = _PD_CSS + _pdCabecera('fa-tractor', 'Preparación del Área · ' + t, sub, acciones) + '<div class="app-content" id="pp-cuerpo"><div class="pd-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</div></div>';
    try {
        const d = await _pdApi('GET', `/preparaciones?campania_id=${camp}`);
        _pp.lista = d.ordenes; _pp.totales = d.totales;
        if (_pp.abierta) return _ppAbrir(_pp.abierta, _pp.bloque);
        _ppPintarLista();
    } catch (e) { document.getElementById('pp-cuerpo').innerHTML = `<div class="pd-vacio">${_pdEsc(e.message)}</div>`; }
}

function _ppPintarLista() {
    const t = _pp.totales;
    const kpi = (et, v, extra, cls) => `<div class="pd-kpi ${cls || ''}"><span>${et}</span><b>${v}</b>${extra ? `<small>${extra}</small>` : ''}</div>`;
    const modos = [['ordenes', 'Todas las órdenes', 'fa-list'], ['labores', 'Labores y enmiendas', 'fa-person-digging'], ['liberacion', 'Por liberar', 'fa-flag-checkered']];
    document.getElementById('pp-cuerpo').innerHTML = `
        <div class="pd-kpis">
            ${kpi('Órdenes', t.ordenes, `${t.programadas} programadas`)}${kpi('En labores', t.en_labores)}
            ${kpi('Liberadas', t.liberadas, `${_pdN(t.ha_liberadas)} ha habilitadas`, 'verde')}
            ${kpi('Ha trabajadas', _pdN(t.ha_trabajadas), `${_pdN(t.horas, 1)} h máquina`)}${kpi('Diésel', _pdN(t.diesel_l, 0) + ' L', _pdBs(t.costo_bs) + ' en labores')}
            ${kpi('Desvíos abiertos', t.desvios_abiertos, t.desvios_abiertos ? 'impiden liberar' : 'ninguno', t.desvios_abiertos ? '' : '')}
        </div>
        <div class="pd-tabs">${modos.map(([k, n, i]) => `<button class="pd-tab ${_pp.modo === k ? 'activo' : ''}" onclick="_pp.modo='${k}'; _ppPintarLista()"><i class="fas ${i}"></i> ${n}</button>`).join('')}</div>
        <div class="pd-barra-filtros"><input type="search" placeholder="Buscar lote…" value="${_pdEsc(_pp.q)}" oninput="_pp.q = this.value; _ppTabla()"></div>
        <div id="pp-tabla"></div>`;
    _ppTabla();
}

function _ppTabla() {
    const q = _pp.q.trim().toUpperCase();
    let filas = _pp.lista.filter(p => !q || p.lote.toUpperCase().includes(q));
    if (_pp.modo === 'labores') filas = filas.filter(p => ['programada', 'en_labores'].includes(p.estado));
    if (_pp.modo === 'liberacion') filas = filas.filter(p => ['programada', 'en_labores'].includes(p.estado));
    const el = document.getElementById('pp-tabla');
    if (!_pp.lista.length) {
        el.innerHTML = `<div class="pd-vacio"><i class="fas fa-tractor" style="font-size:1.6rem;color:#94a3b8"></i><p>No hay órdenes de preparación en esta campaña.</p>
            ${_pdPuede('prep_editar') ? '<button class="pd-btn primario" onclick="_ppProgramar()"><i class="fas fa-calendar-plus"></i> Programar lotes</button>' : ''}</div>`;
        return;
    }
    if (!filas.length) { el.innerHTML = `<div class="pd-vacio">${_pp.modo === 'ordenes' ? 'Nada coincide.' : 'No hay lotes pendientes en esta vista.'}</div>`; return; }
    const insp = (p) => (p.insp_fecha ? `<span class="pd-et verde">${_pdF(p.insp_fecha)}</span>` : '<span class="pd-et gris">pendiente</span>');
    const bloque = _pp.modo === 'labores' ? 3 : (_pp.modo === 'liberacion' ? 4 : 1);
    el.innerHTML = `<div class="pd-tabla-envuelta"><table class="pd-tabla"><thead><tr><th class="num">N°</th><th>Lote</th><th class="num">Área</th><th>Estado</th><th>Inspección</th>
        <th>Labores</th><th class="num">Ha trab.</th><th>Pendiente</th><th></th></tr></thead><tbody>
        ${filas.map(p => {
            const [en, ec] = PP_ESTADO[p.estado];
            const pend = [];
            if (p.desvios_abiertos) pend.push(`<span class="pd-et rojo">${p.desvios_abiertos} desvío(s)</span>`);
            if (p.riesgos_abiertos) pend.push(`<span class="pd-et ambar">${p.riesgos_abiertos} riesgo(s)</span>`);
            if (!p.insp_fecha && p.estado !== 'anulada') pend.push('<span class="pd-et gris">inspección</span>');
            return `<tr class="${p.estado === 'anulada' ? 'apagada' : ''}"><td class="num">${p.numero}</td><td><b>${_pdEsc(p.lote)}</b>${p.cultivo_establecer ? `<br><small style="color:#64748b">${_pdEsc(p.cultivo_establecer)}</small>` : ''}</td>
                <td class="num">${_pdN(p.lib_area_habilitada || p.area_ha)}</td><td><span class="pd-et ${ec}">${en}</span></td><td>${insp(p)}</td>
                <td>${p.labores ? _pdEsc(p.labores_hechas) : '—'}${p.enmiendas ? ` <span class="pd-et azul">${p.enmiendas} enmienda(s)</span>` : ''}</td>
                <td class="num">${_pdN(p.ha_trabajadas)}</td><td>${p.estado === 'liberada' ? `<small>${_pdEsc(p.liberado_por || '')}</small>` : (pend.join(' ') || (p.estado === 'anulada' ? '' : '<span class="pd-et verde">lista para liberar</span>'))}</td>
                <td><button class="pd-btn chico ${p.estado !== 'liberada' && p.estado !== 'anulada' && _pp.modo !== 'ordenes' ? 'primario' : ''}" onclick="_ppAbrir(${p.id}, ${bloque})">
                    ${_pp.modo === 'labores' ? '<i class="fas fa-person-digging"></i> Labores' : (_pp.modo === 'liberacion' ? '<i class="fas fa-flag-checkered"></i> Liberar' : '<i class="fas fa-folder-open"></i> Abrir')}</button></td></tr>`;
        }).join('')}</tbody></table></div>`;
}

/** Programar varios lotes de una vez */
function _ppProgramar() {
    const ocupados = new Set(_pp.lista.filter(p => p.estado !== 'anulada').map(p => p.lote_id));
    const lotes = _pd.ctx.lotes;
    const html = `<div class="pd-form">
            <label>Cultivo a establecer<input name="cultivo_establecer" list="pp-cultivos" value="Soya"><datalist id="pp-cultivos">${['Soya', 'Arroz', 'Maíz', 'Chía', 'Sorgo'].map(c => `<option value="${c}">`).join('')}</datalist></label>
            <label>Sistema de preparación<select name="sistema_preparacion"><option value="">—</option>${PP_SISTEMAS.map(s => `<option>${s}</option>`).join('')}</select></label>
            <label>Inicio previsto<input name="fecha_inicio" type="date"></label><label>Fin previsto<input name="fecha_fin" type="date"></label>
            <label class="ancho">Observaciones<input name="observaciones" placeholder="Opcional"></label>
        </div>
        <div style="display:flex;gap:8px;align-items:center;margin:14px 0 8px;flex-wrap:wrap"><b>Lotes</b> <small id="pp-cuenta" style="color:#64748b">ninguno elegido</small>
            <input type="search" placeholder="Filtrar (A, B1, C…)" style="margin-left:auto;min-height:34px;border:1px solid #cbd5e1;border-radius:8px;padding:0 8px" oninput="_ppFiltrarLotes(this)"></div>
        <div class="pd-lotes">${lotes.map(l => `<label class="${ocupados.has(l.id) ? 'ocupado' : ''}" data-n="${_pdEsc(l.nombre.toUpperCase())}" title="${ocupados.has(l.id) ? 'Ya tiene orden en esta campaña' : ''}">
            <input type="checkbox" value="${l.id}" ${ocupados.has(l.id) ? 'disabled' : ''} onchange="this.parentElement.classList.toggle('marcado', this.checked); _ppContar(this)">
            <b>${_pdEsc(l.nombre)}</b><small>${l.area_ha ? _pdN(l.area_ha) + ' ha' : ''}${ocupados.has(l.id) ? ' · ya tiene' : ''}</small></label>`).join('')}</div>`;
    _pdVentana('Programar la preparación de lotes', html, [
        { texto: 'Cancelar' },
        { texto: '<i class="fas fa-check"></i> Programar', clase: 'primario', accion: async (el) => {
            const d = _pdLeer(el);
            d.lote_ids = [...el.querySelectorAll('.pd-lotes input:checked')].map(i => parseInt(i.value, 10));
            d.campania_id = _pd.campania;
            const r = await _pdApi('POST', '/preparaciones', d);
            _pdAviso(`${r.creadas.length} orden(es) programada(s)${r.ya_tenian.length ? ` · ya tenían: ${r.ya_tenian.join(', ')}` : ''}`, 'success');
            _ppCargar();
        } }
    ], 820);
}
function _ppFiltrarLotes(i) { const q = i.value.trim().toUpperCase(); i.closest('.pd-v-cuerpo').querySelectorAll('.pd-lotes label').forEach(l => { l.style.display = !q || l.dataset.n.startsWith(q) || l.dataset.n.includes(q) ? '' : 'none'; }); }
function _ppContar(i) {
    const marc = [...i.closest('.pd-v-cuerpo').querySelectorAll('.pd-lotes input:checked')];
    const ha = marc.reduce((t, x) => t + Number((_pd.ctx.lotes.find(l => l.id === parseInt(x.value, 10)) || {}).area_ha || 0), 0);
    i.closest('.pd-v-cuerpo').querySelector('#pp-cuenta').textContent = marc.length ? `${marc.length} lote(s) · ${_pdN(ha)} ha` : 'ninguno elegido';
}

// ── Ficha de una orden: 4 bloques ───────────────────────────────────────────
async function _ppAbrir(id, bloque) {
    _pp.abierta = id; _pp.bloque = bloque || _pp.bloque || 1;
    const cuerpo = document.getElementById('pp-cuerpo');
    let p;
    try { p = await _pdApi('GET', `/preparaciones/${id}`); } catch (e) { _pdAviso(e.message, 'error'); _pp.abierta = null; return _ppPintarLista(); }
    _pp.actual = p;
    const [en, ec] = PP_ESTADO[p.estado];
    const abierta = ['programada', 'en_labores'].includes(p.estado);
    const bloques = [[1, 'Contexto', 'fa-map'], [2, 'Inspección inicial', 'fa-magnifying-glass'], [3, 'Ejecución', 'fa-person-digging'], [4, 'Liberación', 'fa-flag-checkered']];
    cuerpo.innerHTML = `
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px">
            <button class="pd-btn" onclick="_pp.abierta = null; _ppCargar()"><i class="fas fa-arrow-left"></i> Volver</button>
            <h3 style="margin:0;font-size:1.15rem">Orden N° ${p.numero} · Lote ${_pdEsc(p.lote)}</h3><span class="pd-et ${ec}">${en}</span>
            <span style="color:#64748b;font-size:.85rem">${_pdN(p.area_ha)} ha · ${_pdEsc(p.campania)}</span>
            <span style="margin-left:auto;display:flex;gap:6px">
                <button class="pd-btn" onclick="window.open('/api/produccion/preparaciones/reporte.pdf?id=${p.id}', '_blank')"><i class="fas fa-file-pdf"></i> PDF de la orden</button>
                ${_pdPuede('prep_liberar') && p.estado !== 'anulada' ? `<button class="pd-btn peligro" onclick="_ppAnular(${p.id})"><i class="fas fa-ban"></i> Anular</button>` : ''}
            </span>
        </div>
        ${p.estado === 'anulada' ? `<div class="pd-alerta roja">Orden anulada: ${_pdEsc(p.anulada_motivo || '')}</div>` : ''}
        <div class="pd-tabs">${bloques.map(([n, t, i]) => `<button class="pd-tab ${_pp.bloque === n ? 'activo' : ''}" onclick="_pp.bloque=${n}; _ppBloque()"><i class="fas ${i}"></i> ${n}. ${t}</button>`).join('')}</div>
        <div id="pp-bloque"></div>`;
    _ppBloque();
}

function _ppBloque() {
    const p = _pp.actual, el = document.getElementById('pp-bloque');
    document.querySelectorAll('#pp-cuerpo .pd-tabs .pd-tab').forEach((b, i) => b.classList.toggle('activo', i + 1 === _pp.bloque));
    const editable = _pdPuede('prep_editar') && ['programada', 'en_labores'].includes(p.estado);
    const dis = editable ? '' : 'disabled';
    const v = (k) => (p[k] === null || p[k] === undefined ? '' : _pdEsc(p[k]));
    const guardar = editable ? `<div style="margin-top:12px;display:flex;justify-content:flex-end"><button class="pd-btn primario" onclick="_ppGuardar(this)"><i class="fas fa-check"></i> Guardar</button></div>` : '';

    if (_pp.bloque === 1) {
        const h = p.historial;
        el.innerHTML = `<div class="pd-dos"><div class="pd-caja"><h3><i class="fas fa-map"></i> Bloque 1 · Contexto y planificación</h3><div class="pd-form">
                <label>Área (ha)<input name="area_ha" type="number" step="0.01" value="${v('area_ha')}" ${dis}></label>
                <label>Cultivo a establecer<input name="cultivo_establecer" value="${v('cultivo_establecer')}" ${dis}></label>
                <label>Sistema de preparación<select name="sistema_preparacion" ${dis}><option value="">—</option>${PP_SISTEMAS.map(s => `<option ${p.sistema_preparacion === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
                <label>Inicio<input name="fecha_inicio" type="date" value="${v('fecha_inicio')}" ${dis}></label><label>Fin<input name="fecha_fin" type="date" value="${v('fecha_fin')}" ${dis}></label>
                <label>Condiciones climáticas<input name="clima" value="${v('clima')}" placeholder="Seco, húmedo, lluvias…" ${dis}></label>
                <label class="ancho">Cultivo anterior<input name="cultivo_anterior" value="${v('cultivo_anterior')}" ${dis}><small>Sale solo del historial del lote; se puede corregir.</small></label>
                <label class="ancho">Observaciones<textarea name="observaciones" ${dis}>${v('observaciones')}</textarea></label>
            </div>${guardar}</div>
            <div class="pd-caja"><h3><i class="fas fa-clock-rotate-left"></i> Historial del lote (§4.3)</h3>
                ${h.siembras.length ? `<b style="font-size:.85rem">Siembras anteriores</b><ul class="pd-lista-mini">${h.siembras.map(s => `<li><span>${_pdEsc(s.campania)} · ${_pdEsc(s.cultivo)} ${_pdEsc(s.variedad || '')}</span><small>${_pdN(s.area_ha)} ha${s.rendimiento_tn ? ' · ' + _pdN(s.rendimiento_tn) + ' t' : ''}</small></li>`).join('')}</ul>` : '<p style="color:#64748b;font-size:.85rem">Sin siembras registradas antes.</p>'}
                ${h.aplicaciones.length ? `<b style="font-size:.85rem">Aplicaciones (OA)</b><ul class="pd-lista-mini">${h.aplicaciones.slice(0, 8).map(a => `<li><span>${_pdEsc(a.numero_orden)} · ${_pdF(a.fecha)}</span><small>${_pdEsc((a.productos || '').slice(0, 60))}</small></li>`).join('')}</ul>` : '<p style="color:#64748b;font-size:.85rem">Sin aplicaciones registradas.</p>'}
                ${h.preparaciones.length ? `<b style="font-size:.85rem">Preparaciones anteriores</b><ul class="pd-lista-mini">${h.preparaciones.map(x => `<li><span>${_pdEsc(x.campania)} · ${_pdEsc(x.labores || '—')}</span><small>${_pdEsc(x.estado)}</small></li>`).join('')}</ul>` : ''}
            </div></div>`;
    } else if (_pp.bloque === 2) {
        const cal = (k) => `<div class="pd-campo">${PP_INSP.find(x => x[0] === k)[1]}<div class="pd-opciones">${Object.entries(PP_CAL).map(([c, [n, cls]]) =>
            `<label><input type="radio" name="insp_${k}" value="${c}" ${p['insp_' + k] === c ? 'checked' : ''} ${dis}><span class="${cls}">${n}</span></label>`).join('')}</div></div>`;
        const riesgos = p.riesgos.filter(r => r.tipo === 'riesgo'), ops = p.riesgos.filter(r => r.tipo === 'oportunidad');
        const lista = (arr, tipo) => arr.length ? `<ul class="pd-lista-mini">${arr.map(r => `<li><span><b>${_pdEsc(r.descripcion)}</b><br><small>${tipo === 'riesgo' ? 'Medida' : 'Cómo se evalúa'}: ${_pdEsc(r.accion || '—')}</small>
            ${r.estado === 'cerrado' ? `<br><small style="color:#166534">✓ ${_pdEsc(r.resultado || '')} (${_pdEsc(r.cerrado_por || '')})</small>` : ''}</span>
            ${r.estado === 'abierto' ? (editable ? `<button class="pd-btn chico" onclick="_ppCerrarRiesgo(${r.id}, '${tipo}')">${tipo === 'riesgo' ? 'Mitigado' : 'Evaluar'}</button>` : `<span class="pd-et ${tipo === 'riesgo' ? 'rojo' : 'gris'}">abierto</span>`) : '<span class="pd-et verde">cerrado</span>'}</li>`).join('')}</ul>`
            : `<p style="color:#64748b;font-size:.85rem;margin:4px 0">${tipo === 'riesgo' ? 'Sin riesgos identificados.' : 'Sin oportunidades registradas.'}</p>`;
        el.innerHTML = `<div class="pd-caja"><h3><i class="fas fa-magnifying-glass"></i> Bloque 2 · Inspección inicial</h3>
                <div class="pd-form">${PP_INSP.map(([k]) => cal(k)).join('')}
                    <label>Fecha de inspección<input name="insp_fecha" type="date" value="${v('insp_fecha')}" max="${_pdHoy()}" ${dis}></label>
                    <label class="ancho">Observaciones de la inspección<textarea name="insp_observaciones" ${dis}>${v('insp_observaciones')}</textarea></label></div>
                ${p.insp_por ? `<small style="color:#64748b">Inspeccionó: ${_pdEsc(p.insp_por)}</small>` : ''}
                <details class="pd-seccion" style="margin-top:12px" ${p.suelo_requerido ? 'open' : ''}><summary><i class="fas fa-flask"></i> Muestreo y análisis de suelo (si la gerencia lo dispone)</summary><div><div class="pd-form">
                    <label style="flex-direction:row;align-items:center;gap:8px" class="ancho"><input type="checkbox" name="suelo_requerido" ${p.suelo_requerido ? 'checked' : ''} ${dis} style="min-height:auto;width:18px;height:18px"> La gerencia pidió análisis de suelo</label>
                    <label>Fecha<input name="suelo_fecha" type="date" value="${v('suelo_fecha')}" ${dis}></label><label>Laboratorio<input name="suelo_laboratorio" value="${v('suelo_laboratorio')}" ${dis}></label>
                    <label>pH<input name="suelo_ph" type="number" step="0.01" min="0" max="14" value="${v('suelo_ph')}" ${dis}></label><label>Textura<input name="suelo_textura" value="${v('suelo_textura')}" ${dis}></label>
                    <label>Materia orgánica (%)<input name="suelo_mo" type="number" step="0.01" value="${v('suelo_mo')}" ${dis}></label><label>Salinidad<input name="suelo_salinidad" value="${v('suelo_salinidad')}" ${dis}></label>
                    <label class="ancho">Macro y micronutrientes<textarea name="suelo_nutrientes" ${dis}>${v('suelo_nutrientes')}</textarea></label>
                    <label class="ancho">Enmiendas que requiere<textarea name="suelo_enmiendas" ${dis}>${v('suelo_enmiendas')}</textarea></label>
                </div></div></details>${guardar}</div>
            <div class="pd-dos" style="grid-template-columns:1fr 1fr">
                <div class="pd-caja"><h3><i class="fas fa-triangle-exclamation" style="color:#b91c1c"></i> Riesgos operativos y su medida (6.1.2)</h3>${lista(riesgos, 'riesgo')}
                    ${editable ? `<div class="pd-form" style="margin-top:8px" id="pp-nuevo-riesgo"><label class="ancho">Riesgo<input name="descripcion" placeholder="Ej. compactación alta en la cabecera"></label>
                        <label class="ancho">Medida para controlarlo<input name="accion" placeholder="Ej. subsolar antes de la rastra"></label></div>
                        <button class="pd-btn chico" style="margin-top:6px" onclick="_ppAgregarRiesgo('riesgo', 'pp-nuevo-riesgo')"><i class="fas fa-plus"></i> Agregar riesgo</button>` : ''}</div>
                <div class="pd-caja"><h3><i class="fas fa-lightbulb" style="color:#ca8a04"></i> Oportunidades de mejora (6.1.3)</h3>${lista(ops, 'oportunidad')}
                    ${editable ? `<div class="pd-form" style="margin-top:8px" id="pp-nueva-op"><label class="ancho">Oportunidad<input name="descripcion" placeholder="Ej. labranza de conservación"></label>
                        <label class="ancho">Cómo se va a evaluar su eficacia<input name="accion" placeholder="Ej. comparar rendimiento con el lote vecino"></label></div>
                        <button class="pd-btn chico" style="margin-top:6px" onclick="_ppAgregarRiesgo('oportunidad', 'pp-nueva-op')"><i class="fas fa-plus"></i> Agregar oportunidad</button>` : ''}</div>
            </div>`;
    } else if (_pp.bloque === 3) {
        const cat = _pd.ctx.catalogos;
        const labores = p.labores, enm = p.enmiendas;
        el.innerHTML = `
            ${editable ? `<div class="pd-caja"><h3><i class="fas fa-person-digging"></i> Registrar labor</h3><div class="pd-form" id="pp-labor">
                <label>Labor<select name="labor" onchange="_ppTipoLabor(this)">${cat.labores.map(l => `<option>${l}</option>`).join('')}</select></label>
                <label>Fecha<input name="fecha" type="date" value="${_pdHoy()}" max="${_pdHoy()}"></label>
                <label>Máquina${_pd.ctx.tractores.length ? `<select name="tractor_id"><option value="">Otra (escribir)</option>${_pd.ctx.tractores.map(t => `<option value="${t.id}">${_pdEsc(t.identificador)} ${_pdEsc(t.marca || '')}</option>`).join('')}</select>` : ''}
                    <input name="maquina" placeholder="T-01 John Deere, servicio de…" style="margin-top:4px"></label>
                <label>Implemento<input name="implemento" placeholder="Rastra, subsolador…"></label>
                <label>Operador<input name="operador"></label>
                <label>Ha trabajadas<input name="ha" type="number" step="0.01" min="0" placeholder="de ${_pdN(p.area_ha)}"></label>
                <label>Horas máquina<input name="horas" type="number" step="0.1" min="0"></label>
                <label>Diésel (L)<input name="diesel_l" type="number" step="0.1" min="0"></label>
                <label>Costo (Bs)<input name="costo_bs" type="number" step="0.01" min="0" placeholder="si es servicio"></label>
                <label class="ancho">Observaciones<input name="observaciones"></label>
                <div class="ancho" id="pp-checklist"><div class="pd-alerta" style="margin:4px 0 6px"><b><i class="fas fa-screwdriver-wrench"></i> Revisión de la máquina antes de entrar (§4.8)</b> — con fallas no puede ingresar al campo.
                    <button type="button" class="pd-btn chico" style="margin-left:8px" onclick="this.closest('#pp-checklist').querySelectorAll('input').forEach(i => i.checked = true)">Todo OK</button></div>
                    <div class="pd-opciones">${cat.checklist.map(([k, n]) => `<label><input type="checkbox" name="chk_${k}"><span>${n}</span></label>`).join('')}</div></div>
                </div><div style="margin-top:10px;display:flex;justify-content:flex-end"><button class="pd-btn primario" onclick="_ppRegistrar('labores', 'pp-labor', this)"><i class="fas fa-plus"></i> Registrar labor</button></div></div>` : ''}
            <div class="pd-caja"><h3><i class="fas fa-list-check"></i> Labores registradas</h3>${labores.length ? `<div class="pd-tabla-envuelta"><table class="pd-tabla"><thead><tr><th>Fecha</th><th>Labor</th><th>Máquina</th><th>Operador</th>
                <th class="num">Ha</th><th class="num">Horas</th><th class="num">Diésel</th><th class="num">Costo Bs</th><th>Revisión</th><th></th></tr></thead><tbody>
                ${labores.map(l => `<tr class="${l.anulada ? 'apagada' : ''}" title="${l.anulada ? 'Anulada: ' + _pdEsc(l.anulada_motivo || '') : ''}"><td>${_pdF(l.fecha)}</td><td><b>${_pdEsc(l.labor)}</b>${l.implemento ? `<br><small>${_pdEsc(l.implemento)}</small>` : ''}</td>
                    <td>${_pdEsc(l.tractor || l.maquina || '—')}</td><td>${_pdEsc(l.operador || '—')}</td><td class="num">${_pdN(l.ha)}</td><td class="num">${_pdN(l.horas, 1)}</td><td class="num">${_pdN(l.diesel_l, 0)}</td>
                    <td class="num">${_pdN(l.costo_bs, 0)}</td><td>${Object.keys(l.checklist || {}).length ? '<span class="pd-et verde">OK 7/7</span>' : '<span class="pd-et gris">no aplica</span>'}</td>
                    <td>${editable && !l.anulada ? `<button class="pd-btn chico peligro" onclick="_ppAnularRegistro('labor', ${l.id})" title="Anular (cargada por error)"><i class="fas fa-ban"></i></button>` : ''}</td></tr>`).join('')}
                </tbody></table></div>` : '<p style="color:#64748b">Sin labores todavía.</p>'}</div>
            <div class="pd-dos" style="grid-template-columns:1fr 1fr">
                <div class="pd-caja"><h3><i class="fas fa-sack-xmark"></i> Enmiendas</h3>
                    ${enm.length ? `<ul class="pd-lista-mini">${enm.map(e => `<li class="${e.anulada ? 'apagada' : ''}"><span style="${e.anulada ? 'text-decoration:line-through;color:#94a3b8' : ''}">${_pdF(e.fecha)} · <b>${_pdEsc(e.enmienda)}</b> ${_pdEsc(e.producto || '')} · ${_pdN(e.cantidad)} ${_pdEsc(e.unidad || '')}${e.ha ? ` en ${_pdN(e.ha)} ha` : ''}${e.nota_salida ? ` · ${_pdEsc(e.nota_salida)}` : ''}</span>
                        ${editable && !e.anulada ? `<button class="pd-btn chico peligro" onclick="_ppAnularRegistro('enmienda', ${e.id})"><i class="fas fa-ban"></i></button>` : ''}</li>`).join('')}</ul>` : '<p style="color:#64748b;font-size:.85rem">Sin enmiendas.</p>'}
                    ${editable ? `<div class="pd-form" id="pp-enmienda" style="margin-top:8px">
                        <label>Enmienda<select name="enmienda">${cat.enmiendas.map(x => `<option>${x}</option>`).join('')}</select></label>
                        <label>Producto<input name="producto" list="pp-productos" placeholder="Del catálogo o escrito"><datalist id="pp-productos"></datalist></label>
                        <label>Cantidad<input name="cantidad" type="number" step="0.01" min="0"></label>
                        <label>Unidad<select name="unidad"><option>kg</option><option>t</option><option>L</option><option>sacos</option></select></label>
                        <label>Ha<input name="ha" type="number" step="0.01" min="0"></label>
                        <label>Nota de salida<input name="nota_salida" placeholder="NS-…"></label>
                        <label>Fecha<input name="fecha" type="date" value="${_pdHoy()}" max="${_pdHoy()}"></label></div>
                        <button class="pd-btn chico" style="margin-top:6px" onclick="_ppRegistrar('enmiendas', 'pp-enmienda', this)"><i class="fas fa-plus"></i> Registrar enmienda</button>` : ''}</div>
                <div class="pd-caja"><h3><i class="fas fa-bolt" style="color:#b91c1c"></i> Desvíos y contingencias</h3>
                    <p style="color:#64748b;font-size:.8rem;margin:0 0 6px">Derrames, errores de dosis, fallas, lluvia: se anotan en el momento y quedan abiertos hasta resolverse. Reportarlos protege al equipo, no lo castiga.</p>
                    ${p.desvios.length ? `<ul class="pd-lista-mini">${p.desvios.map(d => `<li><span>${_pdF(d.fecha)} · <b>${_pdEsc(d.tipo)}</b>: ${_pdEsc(d.descripcion)}${d.accion ? `<br><small>Acción: ${_pdEsc(d.accion)}</small>` : ''}
                        ${d.estado === 'cerrado' ? `<br><small style="color:#166534">✓ ${_pdEsc(d.cierre || '')} (${_pdEsc(d.cerrado_por || '')})</small>` : ''}</span>
                        ${d.estado === 'abierto' ? (editable ? `<button class="pd-btn chico" onclick="_ppCerrarDesvio(${d.id})">Resolver</button>` : '<span class="pd-et rojo">abierto</span>') : '<span class="pd-et verde">cerrado</span>'}</li>`).join('')}</ul>` : '<p style="color:#64748b;font-size:.85rem">Sin desvíos.</p>'}
                    ${editable ? `<div class="pd-form" id="pp-desvio" style="margin-top:8px">
                        <label>Tipo<select name="tipo">${cat.desvios.map(x => `<option>${x}</option>`).join('')}</select></label>
                        <label>Fecha<input name="fecha" type="date" value="${_pdHoy()}" max="${_pdHoy()}"></label>
                        <label class="ancho">Qué pasó<input name="descripcion"></label>
                        <label class="ancho">Impacto<input name="impacto" placeholder="Opcional"></label>
                        <label class="ancho">Acción inmediata<input name="accion" placeholder="Opcional"></label></div>
                        <button class="pd-btn chico" style="margin-top:6px" onclick="_ppRegistrar('desvios', 'pp-desvio', this)"><i class="fas fa-plus"></i> Registrar desvío</button>` : ''}</div>
            </div>`;
        if (editable) _pdProductos().then(lista => { const dl = document.getElementById('pp-productos'); if (dl) dl.innerHTML = lista.map(x => `<option value="${_pdEsc(x.nombre)}">`).join(''); });
    } else {
        const cat = _pd.ctx.catalogos;
        if (p.estado === 'liberada') {
            el.innerHTML = `<div class="pd-caja"><h3><i class="fas fa-flag-checkered" style="color:#16a34a"></i> Lote liberado</h3>
                <div class="pd-alerta verde"><b>${_pdN(p.lib_area_habilitada)} ha habilitadas</b> · V°B° ${_pdEsc(p.liberado_por || '')} el ${new Date(p.liberado_en).toLocaleString('es-BO', { timeZone: 'America/La_Paz' })}</div>
                ${p.lib_observaciones ? `<p>${_pdEsc(p.lib_observaciones)}</p>` : ''}
                ${p.lib_firma ? `<img src="${p.lib_firma}" alt="Firma" style="max-width:260px;border:1px solid #e2e8f0;border-radius:8px">` : ''}</div>`;
            return;
        }
        const falta = p.requisitos;
        const puedeLiberar = _pdPuede('prep_liberar') && p.estado !== 'anulada';
        el.innerHTML = `<div class="pd-caja"><h3><i class="fas fa-flag-checkered"></i> Bloque 4 · Inspección final y liberación</h3>
            ${falta.length ? `<div class="pd-alerta roja"><b>Antes de liberar falta:</b><br>${falta.map(f => '• ' + _pdEsc(f)).join('<br>')}</div>`
                : '<div class="pd-alerta verde"><i class="fas fa-check"></i> Inspección hecha, sin desvíos ni riesgos abiertos. Falta la verificación final y la firma.</div>'}
            ${puedeLiberar ? `<div id="pp-liberar"><b style="font-size:.9rem">Verificación final (§4.9)</b>
                <div class="pd-opciones" style="margin:8px 0 12px">${cat.liberacion.map(([k, n]) => `<label><input type="checkbox" name="${k}"><span>${n}</span></label>`).join('')}</div>
                <div class="pd-form"><label>Área habilitada para sembrar (ha)<input name="lib_area_habilitada" type="number" step="0.01" min="0" value="${v('area_ha')}"></label>
                    <label class="ancho">Observaciones<input name="lib_observaciones"></label></div>
                <b style="display:block;margin:12px 0 6px;font-size:.9rem">Firma del Coordinador de Campo</b><div id="pp-firma"></div>
                <div style="margin-top:12px;display:flex;justify-content:flex-end"><button class="pd-btn primario" ${falta.length ? 'disabled title="Resuelva lo pendiente primero"' : ''} onclick="_ppLiberar(this)">
                    <i class="fas fa-flag-checkered"></i> Liberar el lote</button></div></div>`
                : '<p style="color:#64748b">La liberación la firma el Coordinador de Campo.</p>'}</div>`;
        if (puedeLiberar) _pp.firma = _pdFirma(document.getElementById('pp-firma'));
    }
}

function _ppTipoLabor(sel) {
    const limpieza = /^(Limpieza|Retiro)/.test(sel.value);
    const c = document.getElementById('pp-checklist');
    if (c) c.style.display = limpieza ? 'none' : '';
}

async function _ppActualizar(p, msg) {
    _pp.actual = p;
    if (msg) _pdAviso(msg, 'success');
    const idx = _pp.lista.findIndex(x => x.id === p.id);
    if (idx >= 0) _pp.lista[idx] = { ..._pp.lista[idx], estado: p.estado };
    _ppAbrir(p.id, _pp.bloque);
}

async function _ppGuardar(btn) {
    btn.disabled = true;
    try {
        const d = _pdLeer(document.getElementById('pp-bloque'));
        _ppActualizar(await _pdApi('PUT', `/preparaciones/${_pp.actual.id}`, d), 'Guardado');
    } catch (e) { _pdAviso(e.message, 'error'); } finally { btn.disabled = false; }
}

async function _ppAgregarRiesgo(tipo, cont) {
    try {
        const d = _pdLeer(document.getElementById(cont));
        _ppActualizar(await _pdApi('POST', `/preparaciones/${_pp.actual.id}/riesgos`, { ...d, tipo }), tipo === 'riesgo' ? 'Riesgo agregado' : 'Oportunidad agregada');
    } catch (e) { _pdAviso(e.message, 'error'); }
}

function _ppCerrarRiesgo(id, tipo) {
    _pdVentana(tipo === 'riesgo' ? 'Riesgo mitigado' : 'Evaluación de la oportunidad',
        `<div class="pd-form"><label class="ancho">${tipo === 'riesgo' ? '¿Cómo quedó mitigado?' : '¿Qué resultado dio?'}<textarea name="resultado" autofocus></textarea></label></div>`,
        [{ texto: 'Cancelar' }, { texto: 'Guardar', clase: 'primario', accion: async (el) => _ppActualizar(await _pdApi('POST', `/preparaciones/riesgos/${id}/cerrar`, _pdLeer(el)), 'Registrado') }], 520);
}

async function _ppRegistrar(tipo, cont, btn) {
    const el = document.getElementById(cont);
    const d = _pdLeer(el);
    if (tipo === 'labores') {
        d.checklist = {};
        for (const k of Object.keys(d).filter(k => k.startsWith('chk_'))) { d.checklist[k.slice(4)] = d[k]; delete d[k]; }
    }
    if (tipo === 'enmiendas' && d.producto && _pd.productos) {
        const pr = _pd.productos.find(x => x.nombre.toUpperCase() === d.producto.toUpperCase());
        if (pr) d.producto_id = pr.id;
    }
    btn.disabled = true;
    try {
        const nombres = { labores: 'Labor registrada', enmiendas: 'Enmienda registrada', desvios: 'Desvío registrado: queda abierto hasta resolverse' };
        _ppActualizar(await _pdApi('POST', `/preparaciones/${_pp.actual.id}/${tipo}`, d), nombres[tipo]);
    } catch (e) { _pdAviso(e.message, 'error'); } finally { btn.disabled = false; }
}

function _ppAnularRegistro(tipo, id) {
    _pdVentana(`Anular ${tipo === 'labor' ? 'la labor' : 'la enmienda'}`, `<p style="margin-top:0">No se borra: queda tachada con el motivo.</p>
        <div class="pd-form"><label class="ancho">Motivo<input name="motivo" autofocus placeholder="Ej. cargada dos veces"></label></div>`,
        [{ texto: 'Cancelar' }, { texto: 'Anular', clase: 'peligro', accion: async (el) => _ppActualizar(await _pdApi('POST', `/preparaciones/${tipo}/${id}/anular`, _pdLeer(el)), 'Anulado') }], 480);
}

function _ppCerrarDesvio(id) {
    _pdVentana('Resolver el desvío', `<div class="pd-form"><label class="ancho">¿Cómo se resolvió?<textarea name="cierre" autofocus></textarea></label></div>`,
        [{ texto: 'Cancelar' }, { texto: 'Cerrar desvío', clase: 'primario', accion: async (el) => _ppActualizar(await _pdApi('POST', `/preparaciones/desvios/${id}/cerrar`, _pdLeer(el)), 'Desvío cerrado') }], 520);
}

async function _ppLiberar(btn) {
    const d = _pdLeer(document.getElementById('pp-liberar'));
    d.lib_firma = _pp.firma && _pp.firma.valor();
    if (!d.lib_firma) return _pdAviso('Falta la firma', 'warning');
    btn.disabled = true;
    try {
        const p = await _pdApi('POST', `/preparaciones/${_pp.actual.id}/liberar`, d);
        _pdAviso(`Lote ${p.lote} liberado: ${_pdN(p.lib_area_habilitada)} ha listas para sembrar`, 'success');
        _ppActualizar(p);
    } catch (e) { _pdAviso(e.message, 'error'); btn.disabled = false; }
}

function _ppAnular(id) {
    _pdVentana('Anular la orden de preparación', `<p style="margin-top:0">La orden queda anulada con el motivo (no se borra). Si el lote ya tiene siembras con esta liberación, no se puede anular.</p>
        <div class="pd-form"><label class="ancho">Motivo<textarea name="motivo" autofocus></textarea></label></div>`,
        [{ texto: 'Cancelar' }, { texto: 'Anular', clase: 'peligro', accion: async (el) => { await _pdApi('POST', `/preparaciones/${id}/anular`, _pdLeer(el)); _pdAviso('Orden anulada', 'success'); _pp.abierta = null; _ppCargar(); } }], 520);
}

window.loadPreparacion = loadPreparacion;

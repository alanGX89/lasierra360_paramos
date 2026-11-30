/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * ORDEN NUEVA — Wizard 3 pasos con Selector de Zonas y Lotes
 * LaSierra360 ERP
 * ═══════════════════════════════════════════════════════════════════════════════
 */

window.OrdenNuevaModule = (function () {

    let _paso = 1;
    let _bloques = {};
    let _bloqueActivo = null;
    let _seleccion = new Set();   // Set<id_lote_mapa>
    let _lotesMapa = {};          // { id: loteObj }
    let _productos = [];           // [{ id,nombre,ia,segmento,dosis,unidad,total }]
    let _inventario = [];
    let _inventarioFiltrado = [];
    let _numeroOrden = '';
    let _borradorActivo = false;   // no guardar el borrador mientras se arma la vista
    let _editando = null;          // { id, numero } al editar un borrador guardado en el servidor

    // ────────────────────────────────────────────────────────────────────────
    // BORRADOR EN EL NAVEGADOR
    // Lo escrito se guarda en este navegador mientras se arma la orden: si se
    // recarga la página, vence la sesión o se sale a otra vista, al volver se
    // ofrece continuar. Se borra al guardar/emitir la orden o al empezar de nuevo.
    // ────────────────────────────────────────────────────────────────────────
    const _CAMPOS = ['oa-tipo-proceso', 'oa-auxiliar-id', 'oa-campania', 'oa-cultivo', 'oa-variedad',
        'oa-fecha-ejecucion', 'oa-dias', 'oa-turno', 'oa-num-operadores', 'oa-observaciones'];
    const _CAMPOS_PROCESO = ['oa-siembra-poblacion', 'oa-siembra-tratamiento', 'oa-cosecha-humedad', 'oa-cosecha-rendimiento'];
    const _BORRADOR_DIAS = 7;
    let _timerBorrador = null;

    function _claveBorrador() { return 'oaBorrador:' + (window.currentUser?.id || 'anon'); }

    function _leerBorrador() {
        try {
            const b = JSON.parse(localStorage.getItem(_claveBorrador()) || 'null');
            if (!b || Date.now() - b.guardado > _BORRADOR_DIAS * 86400000) return null;
            return b;
        } catch { return null; }
    }

    function _borrarBorrador() {
        clearTimeout(_timerBorrador);
        try { localStorage.removeItem(_claveBorrador()); } catch {}
    }

    function _guardarBorrador() {
        if (!_borradorActivo) return;
        clearTimeout(_timerBorrador);
        _timerBorrador = setTimeout(() => {
            // Si ya se salió de la vista, no guardar un formulario vacío encima
            if (!_borradorActivo || !document.getElementById('oa-campania')) return;
            const campos = {};
            [..._CAMPOS, ..._CAMPOS_PROCESO].forEach(id => {
                const el = document.getElementById(id);
                if (el) campos[id] = el.value;
            });
            const b = {
                guardado: Date.now(), paso: _paso, lotes: [..._seleccion], campos, editando: _editando,
                productos: _productos.map(p => ({ id: p.id, nombre: p.nombre, ia: p.ia, segmento: p.segmento, dosis: p.dosis, unidad: p.unidad }))
            };
            const hayAlgo = b.lotes.length || b.productos.length ||
                ['oa-campania', 'oa-cultivo', 'oa-variedad', 'oa-observaciones'].some(id => (campos[id] || '').trim());
            try {
                if (hayAlgo) localStorage.setItem(_claveBorrador(), JSON.stringify(b));
                else localStorage.removeItem(_claveBorrador());
            } catch {}
        }, 300);
    }

    function _haceCuanto(ms) {
        const min = Math.round((Date.now() - ms) / 60000);
        if (min < 1) return 'hace un momento';
        if (min < 60) return `hace ${min} min`;
        const h = Math.round(min / 60);
        return h < 24 ? `hace ${h} h` : `hace ${Math.round(h / 24)} día(s)`;
    }

    /** Filas «Lotes / Productos / Datos / paso» para los modales del borrador */
    function _resumenHtml(idsLotes, prods, campos, paso, etiquetaPaso, editando) {
        const lotes = idsLotes.map(id => _lotesMapa[id]).filter(Boolean)
            .sort((x, y) => x.nombre.localeCompare(y.nombre, 'es', { numeric: true }));
        const ha = lotes.reduce((s, l) => s + (l.area_ha || 0), 0);
        const nombresLotes = lotes.length > 8
            ? lotes.slice(0, 8).map(l => l.nombre).join(', ') + ` y ${lotes.length - 8} más`
            : lotes.map(l => l.nombre).join(', ');
        const filas = [
            ...(editando ? [['Borrador', `${editando.numero} (número oficial al emitir)`]] : []),
            ['Lotes', lotes.length ? `${lotes.length} (${ha.toFixed(2)} ha): ${nombresLotes}` : 'Ninguno todavía'],
            ['Productos', prods.length ? prods.map(p => p.dosis ? `${p.nombre} ${p.dosis} ${p.unidad}` : p.nombre).join(', ') : 'Ninguno todavía']
        ];
        const datos = [campos['oa-campania'], campos['oa-cultivo'], campos['oa-variedad']].filter(Boolean).join(' · ');
        if (datos) filas.push(['Datos', datos]);
        filas.push([etiquetaPaso, ['', 'Paso 1 · Lotes', 'Paso 2 · Datos generales', 'Paso 3 · Productos y dosis'][paso] || 'Paso 1 · Lotes']);
        return '<dl style="display:contents">' + filas.map(([k, v]) => `<dt>${_h(k)}</dt><dd>${_h(v)}</dd>`).join('') + '</dl>';
    }

    /**
     * Confirma lo que se recuperó, con lo que quedó de verdad en el formulario.
     * @param {Object} b borrador restaurado
     * @param {{titulo?: string, texto?: string, nota?: string}} [opc]
     */
    function _avisarRecuperado(b, opc = {}) {
        const overlay = document.getElementById('oa-recuperado-overlay');
        if (!overlay) { _toast(opc.titulo || 'Se recuperó la orden que estabas armando', 'success'); return; }
        document.getElementById('oa-recuperado-titulo').textContent = opc.titulo || 'Se recuperó tu orden';
        overlay.querySelector('.oa-recuperado-texto').textContent =
            opc.texto || 'Todo lo que habías armado está de vuelta en el formulario.';
        const campos = {};
        ['oa-campania', 'oa-cultivo', 'oa-variedad'].forEach(id => { campos[id] = document.getElementById(id)?.value || ''; });
        document.getElementById('oa-recuperado-datos').innerHTML =
            _resumenHtml([..._seleccion], _productos, campos, _paso, 'Estás en', _editando);

        // Lotes guardados que ya no están en el mapa (borrados o con 0 ha)
        const perdidos = (b.lotes || []).length - _seleccion.size;
        const avisos = [];
        if (perdidos > 0) avisos.push(`${perdidos} lote(s) del borrador ya no están disponibles en el mapa y no se recuperaron. Revisa la lista de lotes.`);
        if (opc.nota) avisos.push(opc.nota);
        const aviso = document.getElementById('oa-recuperado-aviso');
        aviso.style.display = avisos.length ? '' : 'none';
        aviso.innerHTML = avisos.map(a => `<div><i class="fas fa-exclamation-triangle"></i> ${_h(a)}</div>`).join('');

        overlay.classList.add('visible');
        const cerrar = () => {
            overlay.classList.remove('visible');
            document.removeEventListener('keydown', teclas, true);
        };
        const teclas = (e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); cerrar(); } };
        document.getElementById('oa-recuperado-ok').onclick = cerrar;
        overlay.onclick = (e) => { if (e.target === overlay) cerrar(); };
        document.addEventListener('keydown', teclas, true);
        document.getElementById('oa-recuperado-ok').focus();
    }

    /** Muestra qué quedó guardado y espera la respuesta: true = continuar, false = empezar de nuevo */
    function _preguntarBorrador(b) {
        const overlay = document.getElementById('oa-borrador-overlay');
        if (!overlay) return Promise.resolve(true);
        document.getElementById('oa-borrador-hace').textContent = _haceCuanto(b.guardado);
        document.getElementById('oa-borrador-datos').innerHTML =
            _resumenHtml(b.lotes || [], b.productos || [], b.campos || {}, b.paso, 'Ibas en', b.editando);
        overlay.classList.add('visible');

        return new Promise(resolve => {
            const responder = (continuar) => {
                overlay.classList.remove('visible');
                document.removeEventListener('keydown', teclas, true);
                resolve(continuar);
            };
            // Enter continúa; Escape no hace nada (hay que elegir)
            const teclas = (e) => { if (e.key === 'Enter') { e.preventDefault(); responder(true); } };
            document.getElementById('oa-borrador-continuar').onclick = () => responder(true);
            document.getElementById('oa-borrador-nueva').onclick = () => responder(false);
            document.addEventListener('keydown', teclas, true);
            document.getElementById('oa-borrador-continuar').focus();
        });
    }

    // ────────────────────────────────────────────────────────────────────────
    // BORRADORES GUARDADOS EN EL SERVIDOR ("Guardar borrador")
    // Llevan número provisional (BORRADOR-n) y reciben el oficial al emitirse.
    // ────────────────────────────────────────────────────────────────────────

    /** Lee un borrador del servidor y lo deja con la forma del borrador del navegador */
    async function _cargarDeServidor(id) {
        try {
            const res = await fetch('/api/ordenes/' + id);
            if (!res.ok) throw new Error('No se encontró el borrador');
            const o = await res.json();
            if (!['borrador', 'rechazada'].includes(o.estado)) {
                throw new Error(`La orden ${o.numero_orden} ya fue emitida: no se puede editar`);
            }
            const porNombre = {};
            Object.values(_lotesMapa).forEach(l => { porNombre[_norm(l.nombre)] = l.id; });
            const dp = o.datos_proceso || {};
            const porHa = u => String(u || '').toLowerCase() === 'kg' ? 'kg/ha' : 'L/ha';
            return {
                guardado: Date.now(), paso: 1, editando: { id: o.id, numero: o.numero_orden },
                lotes: (o.lotes || []).map(l => l.lote_mapa_id || porNombre[_norm(l.lote)]).filter(Boolean),
                campos: {
                    'oa-tipo-proceso': o.tipo_proceso || 'fumigacion',
                    'oa-auxiliar-id': o.auxiliar_id ? String(o.auxiliar_id) : '',
                    'oa-campania': o.campania || '', 'oa-cultivo': o.cultivo || '', 'oa-variedad': o.variedad || '',
                    'oa-fecha-ejecucion': o.fecha_ejecucion ? String(o.fecha_ejecucion).slice(0, 10) : '',
                    'oa-dias': String(o.dias_estimados || 1), 'oa-turno': o.turno_recomendado || '',
                    'oa-num-operadores': String(o.numero_operadores || 1),
                    'oa-observaciones': o.comentarios_supervisor || '',
                    'oa-siembra-poblacion': dp.siembra_poblacion || '', 'oa-siembra-tratamiento': dp.siembra_tratamiento || '',
                    'oa-cosecha-humedad': dp.cosecha_humedad || '', 'oa-cosecha-rendimiento': dp.cosecha_rendimiento || ''
                },
                productos: (o.productos || []).map(p => {
                    const inv = _inventario.find(x => _norm(x.nombre) === _norm(p.nombre));
                    return {
                        id: inv ? inv.id : 'sin-id:' + p.nombre, nombre: p.nombre,
                        ia: p.ingrediente_activo || '', segmento: p.segmento || '',
                        dosis: parseFloat(p.dosis) || '', unidad: porHa(p.unidad)
                    };
                })
            };
        } catch (e) {
            _toast(e.message, 'error');
            return null;
        }
    }

    /** ¿El borrador del servidor sigue existiendo y se puede editar? */
    async function _sigueEditable(id) {
        try {
            const res = await fetch('/api/ordenes/' + id);
            if (!res.ok) return false;
            const o = await res.json();
            return ['borrador', 'rechazada'].includes(o.estado);
        } catch { return false; }
    }

    /** Franja "Editando el borrador …" arriba del formulario */
    function _mostrarEdicion() {
        const banner = document.getElementById('oa-editando-banner');
        if (banner) banner.style.display = _editando ? '' : 'none';
        const num = document.getElementById('oa-editando-numero');
        if (num) num.textContent = _editando ? _editando.numero : '';
        const lista = document.getElementById('oa-borradores-guardados');
        if (lista && _editando) lista.style.display = 'none';
    }

    /** En una orden nueva, lista los borradores del usuario para retomarlos */
    async function _listarBorradoresGuardados() {
        const el = document.getElementById('oa-borradores-guardados');
        if (!el || _editando) return;
        try {
            const res = await fetch('/api/ordenes?estado=borrador');
            if (!res.ok) return;
            const data = await res.json();
            const miId = window.currentUser?.id;
            const lista = (Array.isArray(data) ? data : (data.data || []))
                .filter(o => o.estado === 'borrador' && (!miId || o.tecnico_id === miId));
            if (!lista.length || _editando) { el.style.display = 'none'; return; }
            el.innerHTML = `
                <div class="oa-borradores-titulo"><i class="fas fa-folder-open"></i> Tienes ${lista.length} borrador(es) guardado(s)</div>
                ${lista.map(o => `
                    <div class="oa-borradores-fila">
                        <div><b>${_h(o.numero_orden)}</b> · ${_h(o.cultivo || '—')} · ${Number(o.area_total || 0).toFixed(2)} ha
                            <small>${o.updated_at ? '· ' + _h(new Date(o.updated_at).toLocaleString('es-BO', { dateStyle: 'short', timeStyle: 'short', hour12: false })) : ''}</small></div>
                        <button type="button" class="oa-btn oa-btn-secondary" onclick="OrdenNuevaModule.editarBorrador(${o.id})">
                            <i class="fas fa-pen"></i> Continuar
                        </button>
                    </div>`).join('')}`;
            el.style.display = '';
        } catch { /* sin lista: se puede abrir desde Mis Órdenes */ }
    }

    /**
     * Abre un borrador guardado en el formulario para seguir editándolo
     * (desde Mis Órdenes o desde la lista de Nueva Orden).
     */
    async function editarBorrador(id) {
        id = parseInt(id, 10);
        const local = _leerBorrador();
        const otraEnCurso = local && (!local.editando || local.editando.id !== id) &&
            ((local.lotes || []).length || (local.productos || []).length);
        if (otraEnCurso && typeof window.confirmarProceso === 'function') {
            const ok = await window.confirmarProceso({
                doc: 'OA', titulo: 'Abrir borrador guardado',
                texto: 'En el formulario tienes otra orden sin terminar.',
                datos: [['Lotes', String((local.lotes || []).length)], ['Productos', String((local.productos || []).length)]],
                efecto: 'Si abres este borrador, esa orden sin terminar se descarta.',
                boton: 'Abrir borrador'
            });
            if (!ok) return;
        }
        if (otraEnCurso || (local && !local.editando)) _borrarBorrador();
        sessionStorage.setItem('oaEditarId', String(id));
        if (window.navigateTo) window.navigateTo('orden-nueva');
    }

    /** Deja de editar el borrador: lo guardado en el servidor queda como estaba */
    async function salirEdicion() {
        if (typeof window.confirmarProceso === 'function') {
            const ok = await window.confirmarProceso({
                doc: 'OA', titulo: 'Salir sin guardar', numero: _editando && _editando.numero,
                efecto: 'Los cambios que no guardaste se pierden. El borrador queda como estaba en Mis Órdenes.',
                boton: 'Salir sin guardar'
            });
            if (!ok) return;
        }
        _borradorActivo = false;
        _borrarBorrador();
        _editando = null;
        if (window.navigateTo) window.navigateTo('orden-lista');
    }

    /** Vuelve a poner en el formulario lo guardado (los lotes, salvo que vengan del mapa) */
    async function _restaurarBorrador(b, conLotes) {
        _editando = b.editando || null;
        _mostrarEdicion();
        const c = b.campos || {};
        _CAMPOS.forEach(id => {
            const el = document.getElementById(id);
            if (el && c[id]) el.value = c[id];   // vacío no pisa lo que ya puso el mapa
        });
        actualizarCamposProceso();
        _CAMPOS_PROCESO.forEach(id => {
            const el = document.getElementById(id);
            if (el && c[id] !== undefined) el.value = c[id];
        });
        if (conLotes) {
            _seleccion = new Set((b.lotes || []).filter(id => (_lotesMapa[id]?.area_ha || 0) > 0));
        }
        // Stock y unidad de hoy, del inventario recién cargado
        _productos = (b.productos || []).map(p => {
            const inv = _inventario.find(x => x.id === p.id) || {};
            return { ...p, total: 0, stock: parseFloat(inv.stock_actual) || 0, unidadStock: inv.unidad || (p.unidad === 'kg/ha' ? 'kg' : 'L') };
        });
        _renderProductosLista();
        _refrescarListaVisible();
        _actualizarResumen();
        await actualizarNumero();
    }

    // ────────────────────────────────────────────────────────────────────────
    // INICIALIZACIÓN
    // ────────────────────────────────────────────────────────────────────────
    async function inicializar() {
        console.log("[OA] Inicializando módulo...");
        _borradorActivo = false;
        clearTimeout(_timerBorrador);
        _editando = null;
        _paso = 1;
        _bloques = {};
        _bloqueActivo = null;
        _seleccion = new Set();
        _lotesMapa = {};
        _productos = [];
        _numeroOrden = '';

        // Fecha por defecto = hoy
        const hoy = new Date().toISOString().split('T')[0];
        const fechaEl = document.getElementById('oa-fecha-ejecucion');
        if (fechaEl) fechaEl.value = hoy;

        // Cargar lotes, inventario y (si aplica) auxiliares en paralelo
        // window.currentUser lo pone navigation.js; si no está aún, consultamos la sesión
        if (!window.currentUser) {
            try {
                const s = await fetch('/api/session').then(r => r.json());
                if (s.authenticated) window.currentUser = s.user;
            } catch (_) {}
        }

        // Quien crea la OA (Franklin, rol tecnico_agronomo) decide quién la ejecuta:
        // él mismo o un auxiliar. 'encargado_agronomo' es el nombre viejo del rol.
        const rolActual = window.currentUser?.rol;
        const asignaEjecutor = ['tecnico_agronomo', 'encargado_agronomo'].includes(rolActual);
        const promesas = [_cargarLotes(), _cargarInventario()];
        if (asignaEjecutor) {
            promesas.push(_cargarAuxiliares());
        }
        await Promise.all(promesas);

        const auxiliarField = document.getElementById('oa-auxiliar-field');
        if (auxiliarField && asignaEjecutor) {
            auxiliarField.style.display = '';
        }

        // REVISAR SI HAY SELECCIÓN PREVIA DESDE EL MAPA (Fase 2)
        const preSeleccionStr = sessionStorage.getItem('lotesOAPreSeleccionados');
        const volvioDelMapa = sessionStorage.getItem('oaVolverDelMapa') === '1';
        sessionStorage.removeItem('oaVolverDelMapa');
        if (preSeleccionStr) {
            try {
                const preSeleccion = JSON.parse(preSeleccionStr);
                if (preSeleccion && preSeleccion.lotes && preSeleccion.lotes.length > 0) {
                    preSeleccion.lotes.forEach(l => _seleccion.add(l.id));
                    _actualizarResumen();
                    
                    const cultivosUnicos = new Set(preSeleccion.lotes.map(l => l.cultivo).filter(c => c));
                    if (cultivosUnicos.size === 1) {
                        const selectCultivo = document.getElementById('oa-cultivo');
                        if (selectCultivo) selectCultivo.value = [...cultivosUnicos][0];
                    }
                    setTimeout(() => _toast(`Cargados ${preSeleccion.lotes.length} lotes desde el mapa`, 'success'), 500);
                }
            } catch (e) {
                console.error("Error al parsear lotes pre-seleccionados:", e);
            }
            sessionStorage.removeItem('lotesOAPreSeleccionados');
        }

        // Abre en el paso 1 (lotes) mostrando el primer grupo
        irPaso(1);
        _actualizarResumen();

        // Listeners
        const tipoProcesoEl = document.getElementById('oa-tipo-proceso');
        if (tipoProcesoEl) {
            tipoProcesoEl.addEventListener('change', function() {
                actualizarCamposProceso();
                actualizarNumero();
            });
            actualizarCamposProceso();
        }

        const campaniaEl = document.getElementById('oa-campania');
        if (campaniaEl) {
            console.log("[OA] Listener de campaña vinculado");
            // Usamos una función anónima para que no haya problemas con el contexto
            campaniaEl.addEventListener('change', function() {
                actualizarNumero();
            });
            
            // Si ya tiene valor (ej: pre-seleccionado), cargar número
            if (campaniaEl.value) {
                actualizarNumero();
            }
        }

        // ¿Se pidió abrir un borrador guardado (Mis Órdenes → Editar)?
        const editarId = parseInt(sessionStorage.getItem('oaEditarId') || '', 10) || null;
        sessionStorage.removeItem('oaEditarId');

        // ¿Quedó una orden a medio armar en este navegador? Al volver del mapa se
        // recupera sin preguntar (los lotes son los del mapa); si no, se pregunta.
        const borrador = _leerBorrador();
        if (editarId && !(borrador && borrador.editando && borrador.editando.id === editarId)) {
            // Abrir el borrador tal como está guardado en el servidor
            const delServidor = await _cargarDeServidor(editarId);
            if (delServidor) {
                await _restaurarBorrador(delServidor, true);
                _avisarRecuperado(delServidor, {
                    titulo: `Borrador ${delServidor.editando.numero} abierto`,
                    texto: 'Puedes cambiarlo y volver a guardarlo, o emitirlo: al emitirlo recibe el siguiente número de la campaña.'
                });
            }
        } else if (borrador) {
            const continuar = volvioDelMapa || await _preguntarBorrador(borrador);
            if (continuar) {
                // Si el borrador del servidor se borró o ya se emitió, esto queda como orden nueva
                let nota = '';
                if (borrador.editando && !(await _sigueEditable(borrador.editando.id))) {
                    nota = `El borrador ${borrador.editando.numero} ya no existe o ya se emitió: esta orden se guardará como una nueva.`;
                    borrador.editando = null;
                }
                await _restaurarBorrador(borrador, !preSeleccionStr);
                if (!volvioDelMapa && borrador.paso > 1) {
                    irPaso(2);
                    if (borrador.paso === 3) irPaso(3);
                }
                if (!volvioDelMapa || nota) _avisarRecuperado(borrador, { nota });
            } else {
                _borrarBorrador();
            }
        }
        _mostrarEdicion();
        _listarBorradoresGuardados();

        // Desde aquí, cada cambio queda guardado en el navegador
        _borradorActivo = true;
        const wrap = document.querySelector('.oa-wizard-wrap');
        if (wrap && !wrap.dataset.borrador) {
            wrap.dataset.borrador = '1';
            wrap.addEventListener('input', _guardarBorrador);
            wrap.addEventListener('change', _guardarBorrador);
        }
        _guardarBorrador();
    }

    function actualizarCamposProceso() {
        const tipo = document.getElementById('oa-tipo-proceso')?.value;
        const container = document.getElementById('oa-campos-proceso');
        if (!container) return;

        container.innerHTML = '';
        container.style.display = (tipo === 'siembra' || tipo === 'cosecha') ? 'block' : 'none';

        if (tipo === 'siembra') {
            const tmpl = document.getElementById('tmpl-siembra');
            if (tmpl) container.appendChild(tmpl.content.cloneNode(true));
        } else if (tipo === 'cosecha') {
            const tmpl = document.getElementById('tmpl-cosecha');
            if (tmpl) container.appendChild(tmpl.content.cloneNode(true));
        }
    }

    // ────────────────────────────────────────────────────────────────────────
    // DATOS
    // ────────────────────────────────────────────────────────────────────────
    async function _cargarLotes() {
        try {
            const res = await fetch('/api/lotes-mapa/para-oa');
            if (!res.ok) throw new Error('No se pudo cargar los lotes');
            const data = await res.json();
            _bloques = data.zonas || data.bloques || {};
            for (const lotes of Object.values(_bloques)) {
                for (const l of lotes) { _lotesMapa[l.id] = l; }
            }
            // Sin bloques cargados todo cae en "Sin bloque" (176 lotes en una lista):
            // se agrupan por la letra del nombre (A, B, C, ER, Z…) para encontrarlos rápido.
            const nombres = Object.keys(_bloques);
            if (nombres.length === 1 && nombres[0] === 'Sin bloque') {
                const porLetra = {};
                for (const l of _bloques['Sin bloque']) {
                    const letra = ((l.nombre || '').match(/^[A-Za-z]+/) || ['Otros'])[0].toUpperCase();
                    (porLetra[letra] = porLetra[letra] || []).push(l);
                }
                const orden = (a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true });
                _bloques = {};
                Object.keys(porLetra).sort().forEach(k => { _bloques[k] = porLetra[k].sort(orden); });
            }
            _renderBloqueTabs();
        } catch (e) {
            const el = document.getElementById('oa-bloque-tabs');
            if (el) el.innerHTML = '<div style="color:#dc2626;font-size:0.85rem;">Error: ' + e.message + '</div>';
        }
    }

    async function _cargarInventario() {
        try {
            const res = await fetch('/api/inventario/productos');
            if (!res.ok) throw new Error();
            const data = await res.json();
            const lista = data.data || data.productos || (Array.isArray(data) ? data : []);
            _inventario = lista.filter(p => p.activo !== false);
        } catch {
            _inventario = [];
        }
    }

    async function _cargarAuxiliares() {
        // Puede ejecutar la orden un auxiliar o cualquier otro técnico agrónomo
        // (p. ej. Edwin Mejía, Leonardo Paraba); el propio usuario es "Yo mismo".
        const select = document.getElementById('oa-auxiliar-id');
        if (!select) return;
        const miId = window.currentUser?.id;
        const grupos = [
            { rol: 'tecnico_agronomo', etiqueta: 'Técnicos agrónomos' },
            { rol: 'auxiliar_agronomo', etiqueta: 'Auxiliares' }
        ];
        for (const g of grupos) {
            try {
                const res = await fetch('/api/usuarios/rol/' + g.rol);
                if (!res.ok) continue;
                const data = await res.json();
                const usuarios = (data.usuarios || data.data || [])
                    .filter(u => u.activo !== false && u.id !== miId)
                    .sort((a, b) => (a.nombre_completo || a.username).localeCompare(b.nombre_completo || b.username));
                if (!usuarios.length) continue;
                const optgroup = document.createElement('optgroup');
                optgroup.label = g.etiqueta;
                usuarios.forEach(u => {
                    const opt = document.createElement('option');
                    opt.value = u.id;
                    opt.textContent = u.nombre_completo || u.username;
                    optgroup.appendChild(opt);
                });
                select.appendChild(optgroup);
            } catch {
                // No bloquea — asignar ejecutor es opcional
            }
        }
    }

    async function actualizarNumero() {
        console.log("[OA] actualizarNumero disparado");
        const campaniaEl = document.getElementById('oa-campania');
        const campania = campaniaEl ? campaniaEl.value : null;
        
        console.log("[OA] Campaña seleccionada:", campania);
        
        if (!campania) {
            _setNumero("-");
            _numeroOrden = '';
            return;
        }

        _setNumero("Cargando...");

        try {
            const anio = new Date().getFullYear();
            const url = `/api/ordenes/proximo-numero?campania=${campania}&anio=${anio}`;
            console.log("[OA] Fetching:", url);
            
            const res = await fetch(url);
            if (!res.ok) throw new Error("Status " + res.status);
            
            const data = await res.json();
            console.log("[OA] Data recibida:", data);
            
            _numeroOrden = data.numeroOrden || data.numero_orden || '';
            _setNumero(_numeroOrden);
        } catch (err) {
            console.error("[OA] Error en actualizarNumero:", err);
            _setNumero("Error");
            _numeroOrden = '';
        }
    }

    function _setNumero(num) {
        const badge = document.getElementById('oa-numero-badge');
        const display = document.getElementById('oa-numero-display');
        if (badge) badge.textContent = num;
        // El número de arriba es el provisional mientras se edita un borrador
        if (display) display.textContent = _editando ? _editando.numero
            : (num && num !== "-" && num !== "Cargando..." && num !== "Error") ? num : '';
    }

    // ────────────────────────────────────────────────────────────────────────
    // NAVEGACIÓN
    // ────────────────────────────────────────────────────────────────────────
    // Paso 1 = lotes, paso 2 = datos generales, paso 3 = productos.
    // Los lotes van primero: así ir al mapa y volver no pierde lo ya escrito.
    function irPaso(n) {
        if (n > 1 && _seleccion.size === 0) {
            _toast('Selecciona al menos un lote', 'warning');
            return;
        }
        if (n > 2 && !_validarPaso1()) return;

        for (let i = 1; i <= 3; i++) {
            const ind = document.getElementById(`step-ind-${i}`);
            if (ind) {
                ind.classList.remove('active', 'done');
                if (i < n) ind.classList.add('done');
                else if (i === n) ind.classList.add('active');
            }
            const p = document.getElementById(`oa-step-${i}`);
            if (p) p.classList.toggle('active', i === n);
        }

        _paso = n;
        _guardarBorrador();
        if (n === 1 && !_bloqueActivo) {
            const primerBloque = Object.keys(_bloques)[0];
            if (primerBloque) verBloque(primerBloque);
        }
        if (n === 3) _actualizarResumenPaso3();
    }

    function _validarPaso1() {
        const campania = document.getElementById('oa-campania')?.value;
        const cultivo = document.getElementById('oa-cultivo')?.value;
        const fecha = document.getElementById('oa-fecha-ejecucion')?.value;

        if (!campania) { _toast('Selecciona la campaña', 'warning'); return false; }
        if (!cultivo)  { _toast('Selecciona el cultivo', 'warning'); return false; }
        if (!fecha)    { _toast('Ingresa la fecha', 'warning'); return false; }
        if (!_numeroOrden) { _toast('Espera al número de orden', 'warning'); return false; }
        return true;
    }

    // ────────────────────────────────────────────────────────────────────────
    // LOTES
    // ────────────────────────────────────────────────────────────────────────
    function _renderBloqueTabs() {
        const el = document.getElementById('oa-bloque-tabs');
        if (!el) return;
        const names = Object.keys(_bloques);
        if (!names.length) {
            el.innerHTML = '<div style="color:#94a3b8;padding:10px;">No hay lotes.</div>';
            return;
        }
        el.innerHTML = names.map(b => `
            <div class="oa-bloque-tab" id="bloque-tab-${_slugify(b)}" onclick="OrdenNuevaModule.verBloque('${_esc(b)}')">
                <i class="fas fa-layer-group"></i> ${b} <span class="badge-count">${_bloques[b].length}</span>
            </div>`).join('');
    }

    function verBloque(nombre) {
        document.querySelectorAll('.oa-bloque-tab').forEach(t => t.classList.remove('active'));
        const tab = document.getElementById(`bloque-tab-${_slugify(nombre)}`);
        if (tab) tab.classList.add('active');
        _bloqueActivo = nombre;
        const lotes = _bloques[nombre] || [];
        const label = document.getElementById('oa-bloque-label');
        if (label) label.textContent = `${nombre} — ${lotes.length} lotes`;
        _renderLoteList(lotes);
    }

    function _renderLoteList(lotes) {
        const el = document.getElementById('oa-lote-list');
        if (!el) return;
        if (!lotes.length) {
            el.innerHTML = '<div style="padding:20px;text-align:center;color:#94a3b8;font-size:0.85rem;">Ningún lote coincide.</div>';
            return;
        }
        el.innerHTML = lotes.map(l => {
            const sel = _seleccion.has(l.id);
            const hasArea = l.area_ha > 0;
            return `
            <div class="oa-lote-item ${sel ? 'selected' : ''} ${!hasArea ? 'invalid' : ''}" 
                 id="lote-item-${l.id}" 
                 onclick="OrdenNuevaModule.toggleLote(${l.id})">
                <div class="oa-lote-check">${sel ? '<i class="fas fa-check"></i>' : ''}</div>
                <div class="oa-lote-name">${_h(l.nombre)}</div>
                <div class="oa-lote-tags">
                    ${hasArea 
                        ? `<span class="oa-lote-tag area">${l.area_ha} ha</span>` 
                        : `<span class="oa-lote-tag warning"><i class="fas fa-exclamation-triangle"></i> 0 ha</span>`}
                    ${l.cultivo ? `<span class="oa-lote-tag cultivo">${l.cultivo}</span>` : ''}
                </div>
            </div>`;
        }).join('');
    }

    function toggleLote(id) {
        const lote = _lotesMapa[id];
        if (!lote || lote.area_ha <= 0) {
            _toast('No se puede seleccionar un lote con 0 ha.', 'warning');
            return;
        }

        if (_seleccion.has(id)) _seleccion.delete(id);
        else _seleccion.add(id);

        const item = document.getElementById(`lote-item-${id}`);
        if (item) {
            const sel = _seleccion.has(id);
            item.classList.toggle('selected', sel);
            const chk = item.querySelector('.oa-lote-check');
            if (chk) chk.innerHTML = sel ? '<i class="fas fa-check"></i>' : '';
        }
        _actualizarResumen();
    }

    function seleccionarTodoBloque() {
        if (!_bloqueActivo) return;
        const lotes = _bloques[_bloqueActivo] || [];
        let algunCero = false;
        lotes.forEach(l => {
            if (l.area_ha > 0) _seleccion.add(l.id);
            else algunCero = true;
        });
        if (algunCero) _toast('Algunos lotes se omitieron por tener 0 ha.', 'info');
        verBloque(_bloqueActivo);
        _actualizarResumen();
    }

    function deseleccionarTodoBloque() {
        if (!_bloqueActivo) return;
        (_bloques[_bloqueActivo] || []).forEach(l => _seleccion.delete(l.id));
        verBloque(_bloqueActivo);
        _actualizarResumen();
    }

    function _haSeleccion() {
        let ha = 0;
        for (const id of _seleccion) { ha += _lotesMapa[id]?.area_ha || 0; }
        return ha;
    }

    function _actualizarResumen() {
        const ha = _haSeleccion();
        const elL = document.getElementById('oa-total-lotes');
        const elH = document.getElementById('oa-total-ha');
        const elB = document.getElementById('oa-total-bloques');
        if (elL) elL.textContent = _seleccion.size;
        if (elH) elH.textContent = ha.toFixed(2);
        if (elB) {
            const grupos = new Set();
            for (const [nombre, lotes] of Object.entries(_bloques)) {
                if (lotes.some(l => _seleccion.has(l.id))) grupos.add(nombre);
            }
            elB.textContent = grupos.size;
        }
        _renderChips();
        _recalcularTotalesProductos();
        _guardarBorrador();
    }

    // Fichas de los lotes elegidos, con × para quitar cada uno
    function _renderChips() {
        const el = document.getElementById('oa-lotes-chips');
        if (!el) return;
        const elegidos = [..._seleccion].map(id => _lotesMapa[id]).filter(Boolean)
            .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
        el.innerHTML = elegidos.map(l =>
            `<span class="oa-chip">${_h(l.nombre)}<button type="button" title="Quitar" onclick="OrdenNuevaModule.quitarLote(${l.id})">×</button></span>`
        ).join('') + (elegidos.length > 1
            ? '<button type="button" class="oa-chip-limpiar" onclick="OrdenNuevaModule.limpiarSeleccion()">Quitar todos</button>'
            : '');
    }

    function quitarLote(id) {
        _seleccion.delete(id);
        _refrescarListaVisible();
        _actualizarResumen();
    }

    function limpiarSeleccion() {
        _seleccion.clear();
        _refrescarListaVisible();
        _actualizarResumen();
    }

    // Vuelve a dibujar la lista que se está viendo (búsqueda o bloque activo)
    function _refrescarListaVisible() {
        const q = document.getElementById('oa-lotes-buscar')?.value || '';
        if (q.trim()) buscarLotes(q);
        else if (_bloqueActivo) verBloque(_bloqueActivo);
    }

    // Buscador: filtra en todos los bloques a la vez
    function buscarLotes(q) {
        const query = (q || '').trim().toLowerCase();
        if (!query) {
            if (_bloqueActivo) verBloque(_bloqueActivo);
            return;
        }
        const encontrados = Object.values(_lotesMapa)
            .filter(l => (l.nombre || '').toLowerCase().includes(query))
            .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
        const label = document.getElementById('oa-bloque-label');
        if (label) label.textContent = `Búsqueda «${q.trim()}» — ${encontrados.length} lotes`;
        _renderLoteList(encontrados);
    }

    /**
     * Interpreta la lista de lotes escrita como en el papel:
     *   "A3P-B3 AL B7"      → A3P, B3, B4, B5, B6, B7
     *   "Z1-2-6-7-9-10-11"  → Z1, Z2, Z6, Z7, Z9, Z10, Z11 (el número suelto hereda la letra)
     *   "B14P 1, A10N"      → nombres exactos
     * Coma, punto y coma, salto de línea o guion separan; «al» / «a» / «..» marcan un rango.
     */
    function _parsearLotes(texto) {
        const porNombre = {};
        for (const l of Object.values(_lotesMapa)) porNombre[_norm(l.nombre)] = l;
        const ids = new Set();
        const noEncontrados = [];

        const agregarNombre = (nombre) => {
            const exacto = porNombre[_norm(nombre)];
            if (exacto) { ids.add(exacto.id); return true; }
            // "B13" sin sufijo: toma B13N y B13P si existen
            const prefijo = _norm(nombre);
            const variantes = Object.values(_lotesMapa).filter(l => {
                const n = _norm(l.nombre);
                return n.startsWith(prefijo) && /^\D/.test(n.slice(prefijo.length));
            });
            variantes.forEach(l => ids.add(l.id));
            return variantes.length > 0;
        };

        let letraPrevia = '';
        const piezas = (texto || '').split(/[,;\n]+|\s+-\s+|-/).map(s => s.trim()).filter(Boolean);
        for (const pieza of piezas) {
            const rango = pieza.match(/^([A-Za-z]*)\s*(\d+)\s*(?:al|a|\.\.)\s*([A-Za-z]*)\s*(\d+)$/i);
            if (rango) {
                const letra = (rango[1] || rango[3] || letraPrevia).toUpperCase();
                const desde = parseInt(rango[2], 10), hasta = parseInt(rango[4], 10);
                for (let n = Math.min(desde, hasta); n <= Math.max(desde, hasta); n++) {
                    if (!agregarNombre(letra + n)) noEncontrados.push(letra + n);
                }
                letraPrevia = letra;
                continue;
            }
            const nombre = /^\d+$/.test(pieza) ? letraPrevia + pieza : pieza;
            if (!agregarNombre(nombre)) noEncontrados.push(nombre);
            const letra = nombre.match(/^[A-Za-z]+/);
            if (letra) letraPrevia = letra[0].toUpperCase();
        }
        return { ids, noEncontrados };
    }

    function agregarLotesDesdeTexto() {
        const input = document.getElementById('oa-lotes-texto');
        if (!input || !input.value.trim()) return;
        const { ids, noEncontrados } = _parsearLotes(input.value);
        let agregados = 0, sinArea = 0;
        ids.forEach(id => {
            if ((_lotesMapa[id]?.area_ha || 0) <= 0) { sinArea++; return; }
            if (!_seleccion.has(id)) agregados++;
            _seleccion.add(id);
        });
        _refrescarListaVisible();
        _actualizarResumen();
        if (noEncontrados.length) {
            _toast(`No encontré: ${noEncontrados.join(', ')}`, 'warning');
        } else {
            input.value = '';
        }
        if (agregados) _toast(`${agregados} lote(s) agregados`, 'success');
        if (sinArea) _toast(`${sinArea} lote(s) omitidos por tener 0 ha`, 'info');
    }

    // Ir al mapa a marcar lotes; al tocar "Siguiente" vuelve aquí con ellos
    function elegirEnMapa() {
        sessionStorage.setItem('oaIniciarEnMapa', '1');
        sessionStorage.setItem('oaVolverDelMapa', '1');   // al volver, recuperar el borrador sin preguntar
        if (window.navigateTo) window.navigateTo('mapas');
    }

    function _actualizarResumenPaso3() {
        const ha = _haSeleccion();
        const p3l = document.getElementById('p3-total-lotes');
        const p3h = document.getElementById('p3-total-ha');
        if (p3l) p3l.textContent = `${_seleccion.size} lotes`;
        if (p3h) p3h.textContent = `${ha.toFixed(2)} ha`;
        _recalcularTotalesProductos();
    }

    // ────────────────────────────────────────────────────────────────────────
    // PRODUCTOS
    // ────────────────────────────────────────────────────────────────────────
    function abrirModalProducto() {
        _inventarioFiltrado = [..._inventario];
        _renderModalProductos();
        document.getElementById('oa-prod-modal-overlay')?.classList.add('visible');
    }

    function cerrarModalProducto() {
        document.getElementById('oa-prod-modal-overlay')?.classList.remove('visible');
    }

    function filtrarProductosModal(q) {
        const query = q.toLowerCase().trim();
        _inventarioFiltrado = !query ? [..._inventario] : _inventario.filter(p => 
            (p.nombre || '').toLowerCase().includes(query) || 
            (p.ingrediente_activo || '').toLowerCase().includes(query)
        );
        _renderModalProductos();
    }

    function _renderModalProductos() {
        const el = document.getElementById('oa-prod-modal-lista');
        if (!el) return;
        el.innerHTML = _inventarioFiltrado.map(p => `
            <div class="oa-prod-list-item" onclick="OrdenNuevaModule.agregarProducto(${p.id}, '${_esc(p.nombre)}', '${_esc(p.ingrediente_activo)}', '${_esc(p.segmento)}')">
                <div>
                    <div class="oa-prod-list-nombre">${p.nombre}</div>
                    <div class="oa-prod-list-ia">${p.ingrediente_activo || ''} · ${p.segmento || ''}</div>
                </div>
                <div class="oa-prod-list-stock">${p.stock_actual || 0} ${p.unidad || ''}</div>
            </div>`).join('');
    }

    function agregarProducto(id, nombre, ia, segmento) {
        if (_productos.find(p => p.id === id)) {
            _toast('Producto ya agregado', 'warning');
            return;
        }
        // Stock y unidad del inventario: un producto en kg se dosifica en kg/ha
        const inv = _inventario.find(p => p.id === id) || {};
        const enKg = String(inv.unidad || '').toLowerCase() === 'kg';
        _productos.push({
            id, nombre, ia, segmento, dosis: '', unidad: enKg ? 'kg/ha' : 'L/ha', total: 0,
            stock: parseFloat(inv.stock_actual) || 0, unidadStock: inv.unidad || (enKg ? 'kg' : 'L')
        });
        _renderProductosLista();
        cerrarModalProducto();
        _guardarBorrador();
    }

    function eliminarProducto(idx) {
        _productos.splice(idx, 1);
        _renderProductosLista();
        _guardarBorrador();
    }

    function _renderProductosLista() {
        const el = document.getElementById('oa-productos-lista');
        if (!el) return;
        el.innerHTML = _productos.map((p, i) => `
            <div class="oa-producto-card">
                <div class="oa-producto-header">
                    <div><b>${p.nombre}</b><br/><small>${p.ia || ''}</small></div>
                    <button class="oa-btn-remove" onclick="OrdenNuevaModule.eliminarProducto(${i})">×</button>
                </div>
                <div class="oa-producto-dosis-row">
                    <input class="oa-input" type="number" step="0.01" value="${p.dosis}" oninput="OrdenNuevaModule.actualizarDosis(${i}, this.value)">
                    <select class="oa-select" onchange="OrdenNuevaModule.actualizarUnidad(${i}, this.value)">
                        <option value="L/ha" ${p.unidad==='L/ha'?'selected':''}>L/ha</option>
                        <option value="kg/ha" ${p.unidad==='kg/ha'?'selected':''}>kg/ha</option>
                        <option value="L" ${p.unidad==='L'?'selected':''}>L total</option>
                    </select>
                    <div class="oa-total-badge" id="prod-total-${i}">${_calcTotal(p).toFixed(2)}</div>
                </div>
                <div class="oa-stock-info" id="prod-stock-${i}"></div>
            </div>`).join('');
        _productos.forEach((p, i) => _actualizarStockProducto(i));
    }

    // Avisa en el momento si la orden pide más de lo que hay en bodega
    function _actualizarStockProducto(idx) {
        const p = _productos[idx];
        const el = document.getElementById(`prod-stock-${idx}`);
        if (!el || p.stock === undefined) return;
        const total = _calcTotal(p);
        const falta = total > p.stock;
        el.classList.toggle('falta', falta);
        el.textContent = falta
            ? `Stock en bodega: ${p.stock} ${p.unidadStock} — faltan ${(total - p.stock).toFixed(2)} ${p.unidadStock}`
            : `Stock en bodega: ${p.stock} ${p.unidadStock}`;
    }

    function actualizarDosis(idx, val) {
        _productos[idx].dosis = parseFloat(val) || 0;
        _actualizarTotalProducto(idx);
    }
    function actualizarUnidad(idx, val) {
        _productos[idx].unidad = val;
        _actualizarTotalProducto(idx);
    }
    function _actualizarTotalProducto(idx) {
        const p = _productos[idx];
        p.total = _calcTotal(p);
        const el = document.getElementById(`prod-total-${idx}`);
        if (el) el.textContent = p.total.toFixed(2);
        _actualizarStockProducto(idx);
    }
    function _recalcularTotalesProductos() {
        _productos.forEach((p, i) => _actualizarTotalProducto(i));
    }
    function _calcTotal(p) {
        if (!p.dosis) return 0;
        if (p.unidad.includes('/ha')) return p.dosis * _haSeleccion();
        return p.dosis;
    }

    // ────────────────────────────────────────────────────────────────────────
    // GUARDAR
    // ────────────────────────────────────────────────────────────────────────
    async function guardar(estado = 'borrador') {
        if (!_numeroOrden) { 
            _toast('El número de orden no ha sido generado. Verifique la campaña.', 'warning'); 
            return; 
        }
        
        if (_seleccion.size === 0) {
            _toast('Debe seleccionar al menos un lote.', 'warning');
            irPaso(1);
            return;
        }

        if (!_validarPaso1()) {
            irPaso(2);
            return;
        }
        
        if (_productos.length === 0) { 
            _toast('Debe agregar al menos un producto agroquímico.', 'warning'); 
            irPaso(3);
            return; 
        }

        // Obtener datos del técnico de la sesión global (navigation.js)
        const tecnicoNombre = window.currentUser?.nombreCompleto || window.currentUser?.username || 'Técnico';
        const tecnicoId = window.currentUser?.id || null;

        // Capturar datos dinámicos de proceso
        const tipoProceso = document.getElementById('oa-tipo-proceso').value;
        const datosProceso = {};
        if (tipoProceso === 'siembra') {
            datosProceso.siembra_poblacion = document.getElementById('oa-siembra-poblacion')?.value;
            datosProceso.siembra_tratamiento = document.getElementById('oa-siembra-tratamiento')?.value;
        } else if (tipoProceso === 'cosecha') {
            datosProceso.cosecha_humedad = document.getElementById('oa-cosecha-humedad')?.value;
            datosProceso.cosecha_rendimiento = document.getElementById('oa-cosecha-rendimiento')?.value;
        }

        const areaTotal = Math.round(_haSeleccion() * 100) / 100;
        if (areaTotal <= 0) {
            _toast('El área total seleccionada debe ser mayor a 0 ha.', 'warning');
            irPaso(1);
            return;
        }

        // Construir Payload completo para OrdenAplicacionService
        const payload = {
            // Sin número: lo da el servidor (provisional si es borrador, el siguiente al emitir)
            fecha_orden: new Date().toISOString().split('T')[0],
            campania: document.getElementById('oa-campania').value,
            cultivo: document.getElementById('oa-cultivo').value,
            variedad: document.getElementById('oa-variedad')?.value || '',
            fecha_ejecucion: document.getElementById('oa-fecha-ejecucion').value,
            dias_estimados: parseInt(document.getElementById('oa-dias')?.value || 1),
            turno_recomendado: document.getElementById('oa-turno')?.value || '',
            numero_operadores: parseInt(document.getElementById('oa-num-operadores')?.value || 1),
            comentarios_supervisor: document.getElementById('oa-observaciones')?.value || '',
            tipo_proceso: tipoProceso,
            datos_proceso: datosProceso,
            area_total: areaTotal,
            estado: estado, // 'borrador' o 'pendiente'

            // Quién ejecuta: un auxiliar, o vacío si la ejecuta el mismo técnico
            auxiliar_id: (() => {
                const sel = document.getElementById('oa-auxiliar-id');
                return sel && sel.value ? parseInt(sel.value) : null;
            })(),
            auxiliar_nombre: (() => {
                const sel = document.getElementById('oa-auxiliar-id');
                return sel && sel.value && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '';
            })(),

            // Lotes (Filtrar por seguridad los que tengan 0 ha para evitar error CHECK en DB)
            lotes: [..._seleccion]
                .filter(id => _lotesMapa[id] && _lotesMapa[id].area_ha > 0)
                .map(id => ({
                    lote: _lotesMapa[id].nombre,
                    hectareas: _lotesMapa[id].area_ha,
                    lote_mapa_id: id
                })),
            
            // Productos (El repo espera 'cantidad_total')
            productos: _productos.map(p => ({
                nombre: p.nombre,
                ingrediente_activo: p.ia,
                segmento: p.segmento,
                dosis: p.dosis,
                unidad: p.unidad,
                cantidad_total: p.total,
                es_excepcion: false
            })),
            
            // Operadores (opcional por ahora en creación rápida)
            operadores: []
        };

        console.log("[OA] Enviando payload:", payload);

        try {
            // Editando un borrador: se guarda sobre el mismo (PUT) y, si se emite,
            // recién ahí recibe su número oficial (POST /enviar)
            const editando = _editando;
            const res = await fetch(editando ? `/api/ordenes/${editando.id}` : '/api/ordenes', {
                method: editando ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(editando ? { ...payload, estado: 'borrador' } : payload)
            });

            const result = await res.json();

            if (!res.ok || result.success === false) {
                // Si el backend devuelve una lista de errores de validación
                if (result.errores && Array.isArray(result.errores)) {
                    const errorMsg = result.errores.join('\n');
                    throw new Error(errorMsg);
                }
                // Si es un error genérico
                throw new Error(result.error || result.message || 'Error desconocido en el servidor');
            }

            let orden = result.data || result.orden || {};
            if (editando && estado === 'pendiente') {
                const r2 = await fetch(`/api/ordenes/${editando.id}/enviar`, { method: 'POST' });
                const j2 = await r2.json();
                if (!r2.ok || !j2.success) {
                    throw new Error((j2.errores || []).join('\n') || j2.error || 'No se pudo emitir el borrador');
                }
                orden = j2.data || orden;
            }
            const numero = orden.numero_orden || orden.numeroOrden || '';

            _borrarBorrador();
            _borradorActivo = false;
            _editando = null;
            _toast(estado === 'pendiente'
                ? `Orden ${numero} emitida`
                : `Borrador ${numero} guardado. Lo encuentras en Mis Órdenes para seguir editándolo.`, 'success');
            
            // Pausa para visualización
            setTimeout(() => {
                if (window.navigateTo) window.navigateTo('orden-lista');
            }, 1500);
            
        } catch (e) {
            console.error("[OA] Error detallado al guardar:", e);
            // Mostrar el error real al usuario en un alert si es muy largo, o toast si es corto
            if (e.message.length > 50) {
                alert('No se pudo guardar la orden:\n\n' + e.message);
            } else {
                _toast(e.message, 'error');
            }
        }
    }

    // ────────────────────────────────────────────────────────────────────────
    // HELPERS
    // ────────────────────────────────────────────────────────────────────────
    function _toast(m, t) { if (window.showToast) window.showToast(m, t); else alert(m); }
    function _esc(s) { return (s || '').replace(/'/g, "\\'").replace(/"/g, '&quot;'); }
    function _slugify(s) { return (s || '').toLowerCase().replace(/[^a-z0-9]/g, '-'); }
    function _norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
    // Escapa texto antes de meterlo en HTML
    function _h(s) {
        return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    return {
        inicializar,
        actualizarNumero,
        irPaso,
        verBloque,
        toggleLote,
        seleccionarTodoBloque,
        deseleccionarTodoBloque,
        buscarLotes,
        agregarLotesDesdeTexto,
        elegirEnMapa,
        quitarLote,
        limpiarSeleccion,
        abrirModalProducto,
        cerrarModalProducto,
        filtrarProductosModal,
        agregarProducto,
        eliminarProducto,
        actualizarDosis,
        actualizarUnidad,
        actualizarCamposProceso,
        editarBorrador,
        salirEdicion,
        guardar
    };

})();

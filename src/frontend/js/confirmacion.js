/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONFIRMACIÓN DE PROCESOS (NS, OA, DES, DEV) — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Ventana única para confirmar los pasos que no se deshacen con un clic:
 * muestra qué se va a hacer y con qué datos, exige marcar "Revisé los datos"
 * (y escribir el motivo cuando corresponde), arranca con el foco en Cancelar
 * (Enter/Escape no confirman) y bloquea el doble clic.
 *
 *   const r = await confirmarProceso({
 *       doc: 'NS', titulo: 'Emitir Nota de Salida', numero: 'OA-V-25/26-036',
 *       texto: '…', datos: [['Técnico', 'Franklin']],
 *       tabla: { cab: ['Producto', 'Sale'], filas: [['Apache', '7 L']] },
 *       efecto: 'Descuenta los productos del inventario.',
 *       avisos: ['…'], boton: 'Emitir Nota de Salida', peligro: false,
 *       motivo: { min: 10, placeholder: '…' }      // opcional
 *   });
 *   if (!r) return;          // canceló
 *   r.motivo                 // si se pidió
 */

const _CONF_DOCS = {
    NS: { nombre: 'Nota de Salida', icono: 'fa-truck-loading', color: '#2563eb' },
    OA: { nombre: 'Orden de Aplicación', icono: 'fa-clipboard-list', color: '#0f766e' },
    DES: { nombre: 'Descargo', icono: 'fa-file-signature', color: '#7c3aed' },
    DEV: { nombre: 'Devolución', icono: 'fa-undo-alt', color: '#ca8a04' },
    TR: { nombre: 'Transporte autorizado', icono: 'fa-id-card', color: '#1b5e20' }
};

const _confEsc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function confirmarProceso(op) {
    return new Promise((resolve) => {
        const doc = _CONF_DOCS[op.doc] || _CONF_DOCS.NS;
        const peligro = !!op.peligro;
        const colorBoton = peligro ? '#dc2626' : '#15803d';
        const anterior = document.activeElement;
        const fondo = document.createElement('div');
        fondo.className = 'conf-fondo';
        fondo.setAttribute('role', 'presentation');
        fondo.innerHTML = `
            <style>
                .conf-fondo{position:fixed;inset:0;z-index:20000;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px}
                .conf-caja{background:#fff;border-radius:14px;width:min(640px,100%);max-height:92vh;display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(15,23,42,.35);overflow:hidden}
                .conf-cab{display:flex;gap:12px;align-items:center;padding:16px 20px;border-bottom:1px solid #e2e8f0}
                .conf-ico{width:42px;height:42px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#fff;font-size:1.1rem;flex:none}
                .conf-cab h3{margin:0;font-size:1.08rem;color:#0f172a}.conf-cab small{color:#64748b}
                .conf-cuerpo{padding:16px 20px;overflow:auto}
                .conf-texto{margin:0 0 12px;color:#334155;font-size:.93rem}
                .conf-datos{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px 14px;margin-bottom:12px;background:#f8fafc;border-radius:10px;padding:10px 12px}
                .conf-datos div{font-size:.82rem;color:#64748b}.conf-datos b{display:block;color:#0f172a;font-size:.92rem}
                .conf-tabla{width:100%;border-collapse:collapse;font-size:.85rem;margin-bottom:12px}
                .conf-tabla th{background:#f1f5f9;text-align:left;padding:7px 8px;color:#475569;font-size:.75rem;text-transform:uppercase;letter-spacing:.03em}
                .conf-tabla td{padding:6px 8px;border-top:1px solid #f1f5f9}
                .conf-tabla td.num{text-align:right;font-family:monospace;white-space:nowrap}
                .conf-tabla tr.cero td{color:#94a3b8}
                .conf-efecto{display:flex;gap:8px;align-items:flex-start;background:#eff6ff;color:#1e40af;border-radius:8px;padding:9px 12px;font-size:.88rem;margin-bottom:10px}
                .conf-efecto.peligro{background:#fef2f2;color:#991b1b}
                .conf-aviso{display:flex;gap:8px;background:#fef3c7;color:#92400e;border-radius:8px;padding:8px 12px;font-size:.85rem;margin-bottom:8px}
                .conf-motivo{width:100%;min-height:84px;padding:10px;border:1px solid #cbd5e1;border-radius:8px;font:inherit;resize:vertical;box-sizing:border-box}
                .conf-cuenta{font-size:.75rem;color:#94a3b8;text-align:right;margin-top:2px}
                .conf-check{display:flex;gap:10px;align-items:center;padding:10px 12px;border:1.5px solid #e2e8f0;border-radius:10px;cursor:pointer;font-size:.92rem;color:#0f172a;margin-top:6px}
                .conf-check input{width:20px;height:20px;accent-color:${colorBoton};flex:none}
                .conf-check:has(input:checked){border-color:${colorBoton};background:color-mix(in srgb, ${colorBoton} 6%, #fff)}
                .conf-pie{display:flex;justify-content:flex-end;gap:10px;padding:14px 20px;border-top:1px solid #e2e8f0;flex-wrap:wrap}
                .conf-btn{min-height:44px;padding:0 18px;border-radius:8px;font-weight:600;cursor:pointer;font-size:.92rem;border:1px solid #cbd5e1;background:#fff;color:#334155}
                .conf-btn:focus-visible{outline:3px solid #93c5fd;outline-offset:2px}
                .conf-ok{background:${colorBoton};border-color:${colorBoton};color:#fff}
                .conf-ok:disabled{opacity:.4;cursor:not-allowed}
            </style>
            <div class="conf-caja" role="dialog" aria-modal="true" aria-labelledby="conf-titulo">
                <div class="conf-cab">
                    <div class="conf-ico" style="background:${doc.color}"><i class="fas ${doc.icono}"></i></div>
                    <div><h3 id="conf-titulo">${_confEsc(op.titulo)}</h3>
                    <small>${_confEsc(doc.nombre)}${op.numero ? ' · ' + _confEsc(op.numero) : ''}</small></div>
                </div>
                <div class="conf-cuerpo">
                    ${op.texto ? `<p class="conf-texto">${_confEsc(op.texto)}</p>` : ''}
                    ${(op.datos || []).length ? `<div class="conf-datos">${op.datos.map(([k, v]) => `<div>${_confEsc(k)}<b>${_confEsc(v == null || v === '' ? '—' : v)}</b></div>`).join('')}</div>` : ''}
                    ${op.tabla && op.tabla.filas && op.tabla.filas.length ? `
                        <div style="max-height:260px;overflow:auto"><table class="conf-tabla">
                            <thead><tr>${op.tabla.cab.map((c, i) => `<th style="${i ? 'text-align:right' : ''}">${_confEsc(c)}</th>`).join('')}</tr></thead>
                            <tbody>${op.tabla.filas.map(f => `<tr class="${f.cero ? 'cero' : ''}">${f.map((c, i) => `<td class="${i ? 'num' : ''}">${_confEsc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
                        </table></div>` : ''}
                    ${(op.avisos || []).map(a => `<div class="conf-aviso"><i class="fas fa-exclamation-triangle" style="margin-top:2px"></i><span>${_confEsc(a)}</span></div>`).join('')}
                    ${op.efecto ? `<div class="conf-efecto ${peligro ? 'peligro' : ''}"><i class="fas fa-info-circle" style="margin-top:2px"></i><span>${_confEsc(op.efecto)}</span></div>` : ''}
                    ${op.motivo ? `
                        <label style="display:block;font-size:.85rem;font-weight:600;color:#334155;margin:8px 0 4px" for="conf-motivo">${_confEsc(op.motivo.etiqueta || 'Motivo')} (mínimo ${op.motivo.min || 10} caracteres)</label>
                        <textarea id="conf-motivo" class="conf-motivo" maxlength="1000" placeholder="${_confEsc(op.motivo.placeholder || '')}"></textarea>
                        <div class="conf-cuenta" id="conf-cuenta">0 / ${op.motivo.min || 10}</div>` : ''}
                    <label class="conf-check"><input type="checkbox" id="conf-revise"> <span>${_confEsc(op.casilla || 'Revisé los datos y quiero continuar')}</span></label>
                </div>
                <div class="conf-pie">
                    <button type="button" class="conf-btn" id="conf-cancelar">Cancelar</button>
                    <button type="button" class="conf-btn conf-ok" id="conf-ok" disabled><i class="fas ${peligro ? 'fa-exclamation-circle' : 'fa-check'}"></i> ${_confEsc(op.boton || 'Confirmar')}</button>
                </div>
            </div>`;
        document.body.appendChild(fondo);

        const ok = fondo.querySelector('#conf-ok');
        const check = fondo.querySelector('#conf-revise');
        const motivo = fondo.querySelector('#conf-motivo');
        const cuenta = fondo.querySelector('#conf-cuenta');
        const min = op.motivo ? (op.motivo.min || 10) : 0;
        const habilitar = () => {
            const largo = motivo ? motivo.value.trim().length : 0;
            if (cuenta) { cuenta.textContent = `${largo} / ${min}`; cuenta.style.color = largo >= min ? '#15803d' : '#94a3b8'; }
            ok.disabled = !check.checked || (motivo && largo < min);
        };
        check.addEventListener('change', habilitar);
        if (motivo) motivo.addEventListener('input', habilitar);

        let cerrado = false;
        const cerrar = (valor) => {
            if (cerrado) return;
            cerrado = true;
            document.removeEventListener('keydown', teclado, true);
            fondo.remove();
            if (anterior && anterior.focus) { try { anterior.focus(); } catch (_) { } }
            resolve(valor);
        };
        const teclado = (e) => {
            if (e.key === 'Escape') { e.preventDefault(); cerrar(null); }
            // Enter nunca confirma (salvo dentro del motivo, que es texto)
            if (e.key === 'Enter' && e.target !== motivo && e.target !== ok) e.preventDefault();
        };
        document.addEventListener('keydown', teclado, true);
        fondo.querySelector('#conf-cancelar').onclick = () => cerrar(null);
        fondo.addEventListener('mousedown', (e) => { if (e.target === fondo) fondo.dataset.fuera = '1'; });
        fondo.addEventListener('click', (e) => { if (e.target === fondo && fondo.dataset.fuera) cerrar(null); delete fondo.dataset.fuera; });
        ok.onclick = () => {
            if (ok.disabled) return;
            ok.disabled = true;     // sin doble clic
            ok.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Procesando…';
            cerrar({ motivo: motivo ? motivo.value.trim() : '' });
        };
        setTimeout(() => (motivo || fondo.querySelector('#conf-cancelar')).focus(), 30);
    });
}

/**
 * Aviso de que un proceso terminó bien (en vez de alert()): mismo estilo que la
 * confirmación, con un solo botón. Enter o Escape lo cierran.
 *
 *   await avisoProceso({
 *       doc: 'NS', titulo: 'Nota de Salida emitida', numero: 'SP-INV-26-006',
 *       texto: 'Los productos ya se descontaron del inventario.',
 *       datos: [['Orden', 'OA-INV-26-006']],
 *       siguiente: 'Entrega los productos a quien ejecuta la orden.',
 *       tipo: 'ok' | 'info'      // por defecto 'ok' (check verde)
 *   });
 */
function avisoProceso(op) {
    return new Promise((resolve) => {
        const doc = _CONF_DOCS[op.doc] || _CONF_DOCS.NS;
        const info = op.tipo === 'info';
        const color = info ? '#2563eb' : '#15803d';
        const anterior = document.activeElement;
        const fondo = document.createElement('div');
        fondo.className = 'aviso-fondo';
        fondo.setAttribute('role', 'presentation');
        fondo.innerHTML = `
            <style>
                .aviso-fondo{position:fixed;inset:0;z-index:20000;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px}
                .aviso-caja{background:#fff;border-radius:16px;width:min(480px,100%);max-height:92vh;overflow:auto;box-shadow:0 24px 60px rgba(15,23,42,.35);text-align:center;padding:28px 24px 22px}
                .aviso-ico{width:60px;height:60px;border-radius:50%;margin:0 auto 12px;display:flex;align-items:center;justify-content:center;font-size:1.6rem}
                .aviso-caja h3{margin:0;font-size:1.2rem;color:#0f172a}
                .aviso-sub{margin:4px 0 0;color:#64748b;font-size:.88rem}
                .aviso-texto{margin:14px 0 0;color:#334155;font-size:.95rem;line-height:1.5}
                .aviso-datos{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px 14px;margin:14px 0 0;background:#f8fafc;border-radius:10px;padding:10px 12px;text-align:left}
                .aviso-datos div{font-size:.8rem;color:#64748b}.aviso-datos b{display:block;color:#0f172a;font-size:.92rem}
                .aviso-sig{display:flex;gap:8px;align-items:flex-start;text-align:left;margin:14px 0 0;background:#eff6ff;color:#1e40af;border-radius:10px;padding:10px 12px;font-size:.88rem}
                .aviso-btn{margin-top:20px;min-height:46px;min-width:160px;padding:0 22px;border:none;border-radius:10px;font:inherit;font-weight:600;font-size:.95rem;color:#fff;cursor:pointer}
                .aviso-btn:focus-visible{outline:3px solid #93c5fd;outline-offset:2px}
            </style>
            <div class="aviso-caja" role="alertdialog" aria-modal="true" aria-labelledby="aviso-titulo" aria-describedby="aviso-texto">
                <div class="aviso-ico" style="background:${info ? '#dbeafe' : '#dcfce7'};color:${color}"><i class="fas ${info ? 'fa-info' : 'fa-check'}"></i></div>
                <h3 id="aviso-titulo">${_confEsc(op.titulo)}</h3>
                <p class="aviso-sub"><i class="fas ${doc.icono}" style="color:${doc.color}"></i> ${_confEsc(doc.nombre)}${op.numero ? ' · <b>' + _confEsc(op.numero) + '</b>' : ''}</p>
                ${op.texto ? `<p class="aviso-texto" id="aviso-texto">${_confEsc(op.texto)}</p>` : ''}
                ${(op.datos || []).length ? `<div class="aviso-datos">${op.datos.map(([k, v]) => `<div>${_confEsc(k)}<b>${_confEsc(v == null || v === '' ? '—' : v)}</b></div>`).join('')}</div>` : ''}
                ${op.siguiente ? `<div class="aviso-sig"><i class="fas fa-arrow-right" style="margin-top:3px"></i><span>${_confEsc(op.siguiente)}</span></div>` : ''}
                <button type="button" class="aviso-btn" id="aviso-ok" style="background:${color}">${_confEsc(op.boton || 'Entendido')}</button>
            </div>`;
        document.body.appendChild(fondo);

        let cerrado = false;
        const cerrar = () => {
            if (cerrado) return;
            cerrado = true;
            document.removeEventListener('keydown', teclado, true);
            fondo.remove();
            if (anterior && anterior.focus) { try { anterior.focus(); } catch (_) { } }
            resolve();
        };
        const teclado = (e) => {
            if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); cerrar(); }
        };
        document.addEventListener('keydown', teclado, true);
        fondo.querySelector('#aviso-ok').onclick = cerrar;
        fondo.addEventListener('click', (e) => { if (e.target === fondo) cerrar(); });
        setTimeout(() => fondo.querySelector('#aviso-ok').focus(), 30);
    });
}

/** Evita que el mismo proceso se dispare dos veces mientras espera al servidor */
const _procesosEnCurso = new Set();
async function _unaVez(clave, fn) {
    if (_procesosEnCurso.has(clave)) return;
    _procesosEnCurso.add(clave);
    try { return await fn(); } finally { _procesosEnCurso.delete(clave); }
}

/** Datos de un documento para mostrar en la confirmación (si falla, se confirma igual sin detalle) */
async function _confDatos(url) {
    try {
        const r = await fetch(url, { credentials: 'include' });
        const j = await r.json();
        return j.data || j;
    } catch (_) { return null; }
}

const _confNum = (n) => (n == null || n === '' ? '—' : String(Math.round(parseFloat(n) * 10) / 10));

window.confirmarProceso = confirmarProceso;
window.avisoProceso = avisoProceso;

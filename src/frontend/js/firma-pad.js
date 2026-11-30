/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MI FIRMA DIGITAL — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Cada usuario dibuja su firma una sola vez (con el dedo, lápiz o mouse) y
 * queda guardada en su perfil. De ahí en más se reutiliza sola en los
 * documentos que la necesitan (p. ej. el Descargo de Aplicación), con su
 * nombre completo y rol según el proceso.
 *
 * Responsive a propósito: el lienzo usa Pointer Events (mouse/táctil/lápiz
 * por igual) y se ajusta al ancho disponible, para firmar cómodo desde un
 * celular o una tablet en el campo.
 *
 *   await MiFirma.abrir();   // true si quedó guardada/actualizada
 */

(function () {
    const _esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    function _datosUsuarioActual() {
        const u = window.currentUser || {};
        return {
            nombre: u.nombreCompleto || u.username || '',
            rol: (typeof getRolLabel === 'function' ? getRolLabel(u.rol) : u.rol) || '',
            firmaUrl: u.firmaUrl || ''
        };
    }

    function abrir() {
        return new Promise((resolve) => {
            const { nombre, rol, firmaUrl } = _datosUsuarioActual();
            let firmaActual = firmaUrl;
            let guardando = false;

            const fondo = document.createElement('div');
            fondo.className = 'firma-fondo';
            fondo.innerHTML = `
                <style>
                    .firma-fondo{position:fixed;inset:0;z-index:20000;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:14px}
                    .firma-caja{background:#fff;border-radius:14px;width:min(520px,100%);max-height:94vh;display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(15,23,42,.35);overflow:hidden}
                    .firma-cab{display:flex;gap:12px;align-items:center;padding:16px 20px;border-bottom:1px solid #e2e8f0;background:#1a472a;color:#fff}
                    .firma-cab i.icono-cab{font-size:1.2rem;flex:none}
                    .firma-cab h3{margin:0;font-size:1.05rem;flex:1}
                    .firma-cab small{display:block;opacity:.85;font-size:.78rem;font-weight:400}
                    .firma-cerrar{background:none;border:none;color:#fff;font-size:1.4rem;cursor:pointer;opacity:.85;line-height:1}
                    .firma-cerrar:hover{opacity:1}
                    .firma-cuerpo{padding:18px 20px;overflow:auto}
                    .firma-hint{font-size:.85rem;color:#64748b;margin:0 0 12px}
                    .firma-lienzo-caja{position:relative;width:100%;height:min(42vh,240px);min-height:160px;border:2px dashed #cbd5e1;border-radius:10px;background:#fff;touch-action:none;overflow:hidden}
                    .firma-lienzo-caja::after{content:'';position:absolute;left:8%;right:8%;bottom:34px;border-bottom:1px solid #cbd5e1}
                    .firma-lienzo{width:100%;height:100%;display:block;touch-action:none;cursor:crosshair}
                    .firma-placeholder{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:.85rem;pointer-events:none;text-align:center;padding:0 20px}
                    .firma-preview-caja{width:100%;border:1px solid #e2e8f0;border-radius:10px;padding:14px;display:flex;align-items:center;justify-content:center;background:#f8fafc;min-height:120px}
                    .firma-preview-caja img{max-width:100%;max-height:150px}
                    .firma-persona{display:flex;align-items:center;gap:10px;background:#f1f5f9;border-radius:10px;padding:10px 12px;margin-bottom:14px}
                    .firma-persona i{color:#1a472a;font-size:1.1rem}
                    .firma-persona b{display:block;font-size:.92rem;color:#0f172a}
                    .firma-persona span{display:block;font-size:.78rem;color:#64748b}
                    .firma-acciones{display:flex;gap:10px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap}
                    .firma-btn{min-height:44px;padding:0 16px;border-radius:8px;font-weight:600;cursor:pointer;font-size:.9rem;border:1px solid #cbd5e1;background:#fff;color:#334155;display:inline-flex;align-items:center;gap:6px}
                    .firma-btn:disabled{opacity:.45;cursor:not-allowed}
                    .firma-btn-ok{background:#15803d;border-color:#15803d;color:#fff}
                    .firma-btn-peligro{background:transparent;border-color:transparent;color:#b91c1c;margin-right:auto;font-size:.82rem;padding:0 4px}
                    @media (max-width:420px){.firma-acciones{justify-content:stretch}.firma-acciones .firma-btn{flex:1;justify-content:center}}
                </style>
                <div class="firma-caja" role="dialog" aria-modal="true" aria-label="Mi firma digital">
                    <div class="firma-cab">
                        <i class="fas fa-signature icono-cab"></i>
                        <h3>Mi firma digital<small>Se usa en los documentos que necesiten tu firma</small></h3>
                        <button type="button" class="firma-cerrar" aria-label="Cerrar" data-accion="cerrar">&times;</button>
                    </div>
                    <div class="firma-cuerpo" id="firma-cuerpo"></div>
                </div>
            `;
            document.body.appendChild(fondo);
            const cuerpo = fondo.querySelector('#firma-cuerpo');

            function personaHtml() {
                return `
                    <div class="firma-persona">
                        <i class="fas fa-user-circle"></i>
                        <div>
                            <b>${_esc(nombre) || 'Tu nombre'}</b>
                            <span>${_esc(rol) || 'Rol'}</span>
                        </div>
                    </div>
                `;
            }

            function cerrar(resultado) {
                fondo.remove();
                resolve(resultado);
            }

            fondo.querySelector('[data-accion="cerrar"]').addEventListener('click', () => cerrar(false));
            fondo.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar(false); });

            // ── Vista: ya hay firma guardada ────────────────────────────────────
            function mostrarPreview() {
                cuerpo.innerHTML = `
                    ${personaHtml()}
                    <div class="firma-preview-caja"><img src="${_esc(firmaActual)}" alt="Tu firma"></div>
                    <div class="firma-acciones">
                        <button type="button" class="firma-btn firma-btn-peligro" data-accion="eliminar"><i class="fas fa-trash-alt"></i> Eliminar firma</button>
                        <button type="button" class="firma-btn" data-accion="refirmar"><i class="fas fa-pen"></i> Volver a firmar</button>
                        <button type="button" class="firma-btn firma-btn-ok" data-accion="listo"><i class="fas fa-check"></i> Listo</button>
                    </div>
                `;
                cuerpo.querySelector('[data-accion="refirmar"]').addEventListener('click', mostrarLienzo);
                cuerpo.querySelector('[data-accion="listo"]').addEventListener('click', () => cerrar(true));
                cuerpo.querySelector('[data-accion="eliminar"]').addEventListener('click', async () => {
                    if (!window.confirm('¿Eliminar tu firma guardada? La próxima vez que haga falta, se te va a pedir firmar de nuevo.')) return;
                    try {
                        await fetch('/api/perfil/me/firma', { method: 'DELETE' });
                        firmaActual = '';
                        if (window.currentUser) window.currentUser.firmaUrl = '';
                        document.dispatchEvent(new CustomEvent('firma-actualizada', { detail: { firmaUrl: '' } }));
                    } catch (_) { /* sigue igual si falla */ }
                    mostrarLienzo();
                });
            }

            // ── Vista: lienzo para dibujar ───────────────────────────────────────
            function mostrarLienzo() {
                cuerpo.innerHTML = `
                    ${personaHtml()}
                    <p class="firma-hint"><i class="fas fa-hand-pointer"></i> Firma con el dedo, un lápiz óptico o el mouse dentro del recuadro.</p>
                    <div class="firma-lienzo-caja">
                        <canvas class="firma-lienzo" id="firma-lienzo"></canvas>
                        <div class="firma-placeholder" id="firma-placeholder">Tu firma va aquí</div>
                    </div>
                    <div class="firma-acciones">
                        <button type="button" class="firma-btn" data-accion="borrar"><i class="fas fa-eraser"></i> Borrar</button>
                        <button type="button" class="firma-btn firma-btn-ok" data-accion="guardar" disabled><i class="fas fa-save"></i> Guardar firma</button>
                    </div>
                `;

                const canvas = cuerpo.querySelector('#firma-lienzo');
                const placeholder = cuerpo.querySelector('#firma-placeholder');
                const btnGuardar = cuerpo.querySelector('[data-accion="guardar"]');
                const ctx = canvas.getContext('2d');
                let dibujando = false;
                let tieneTrazo = false;
                let puntoAnterior = null;

                function ajustarTamano() {
                    const caja = canvas.getBoundingClientRect();
                    const dpr = window.devicePixelRatio || 1;
                    canvas.width = Math.max(1, Math.round(caja.width * dpr));
                    canvas.height = Math.max(1, Math.round(caja.height * dpr));
                    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                    ctx.lineWidth = 2.4;
                    ctx.lineCap = 'round';
                    ctx.lineJoin = 'round';
                    ctx.strokeStyle = '#0f172a';
                }
                ajustarTamano();
                // Si el usuario rota la tablet antes de firmar, se reajusta sin perder nada (está vacío).
                window.addEventListener('resize', () => { if (!tieneTrazo) ajustarTamano(); });

                function posicion(ev) {
                    const r = canvas.getBoundingClientRect();
                    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
                }

                function empezar(ev) {
                    ev.preventDefault();
                    dibujando = true;
                    puntoAnterior = posicion(ev);
                    canvas.setPointerCapture && canvas.setPointerCapture(ev.pointerId);
                }
                function mover(ev) {
                    if (!dibujando) return;
                    ev.preventDefault();
                    const p = posicion(ev);
                    ctx.beginPath();
                    ctx.moveTo(puntoAnterior.x, puntoAnterior.y);
                    ctx.lineTo(p.x, p.y);
                    ctx.stroke();
                    puntoAnterior = p;
                    if (!tieneTrazo) {
                        tieneTrazo = true;
                        placeholder.style.display = 'none';
                        btnGuardar.disabled = false;
                    }
                }
                function terminar() { dibujando = false; }

                canvas.addEventListener('pointerdown', empezar);
                canvas.addEventListener('pointermove', mover);
                canvas.addEventListener('pointerup', terminar);
                canvas.addEventListener('pointercancel', terminar);
                canvas.addEventListener('pointerleave', terminar);

                cuerpo.querySelector('[data-accion="borrar"]').addEventListener('click', () => {
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                    tieneTrazo = false;
                    placeholder.style.display = 'flex';
                    btnGuardar.disabled = true;
                });

                btnGuardar.addEventListener('click', async () => {
                    if (guardando || !tieneTrazo) return;
                    guardando = true;
                    btnGuardar.disabled = true;
                    btnGuardar.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando...';
                    try {
                        const base64 = canvas.toDataURL('image/png');
                        const resp = await fetch('/api/perfil/me/firma', {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ firma_base64: base64 })
                        });
                        const r = await resp.json();
                        if (!r.success) throw new Error(r.error || 'No se pudo guardar la firma');
                        firmaActual = r.data.firma_url;
                        if (window.currentUser) window.currentUser.firmaUrl = firmaActual;
                        document.dispatchEvent(new CustomEvent('firma-actualizada', { detail: { firmaUrl: firmaActual } }));
                        cerrar(true);
                    } catch (error) {
                        if (window.showToast) window.showToast(error.message || 'Error al guardar la firma', 'error');
                        else alert(error.message || 'Error al guardar la firma');
                        guardando = false;
                        btnGuardar.disabled = !tieneTrazo;
                        btnGuardar.innerHTML = '<i class="fas fa-save"></i> Guardar firma';
                    }
                });
            }

            if (firmaActual) mostrarPreview();
            else mostrarLienzo();
        });
    }

    window.MiFirma = { abrir };
})();

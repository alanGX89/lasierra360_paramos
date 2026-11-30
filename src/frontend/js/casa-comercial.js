/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CASAS COMERCIALES (proveedores de agroquímicos) - Frontend
 * ═══════════════════════════════════════════════════════════════════════════════
 * Catálogo de contacto de cada casa comercial. No altera el inventario de
 * productos: "Ver productos" solo consulta (lectura) qué productos del
 * inventario están asociados a esa casa.
 */

let casasComercialesCache = [];

async function loadCasaComercialLista(container) {
    try {
        const resHtml = await fetch('/frontend/views/erp/inventario/casas-comerciales.html');
        if (!resHtml.ok) throw new Error('No se pudo cargar la vista');
        container.innerHTML = await resHtml.text();
        await cargarListaCasasComerciales();
    } catch (error) {
        console.error('Error cargando casas comerciales:', error);
        container.innerHTML = '<div class="alert alert-danger">Error al cargar Casas Comerciales</div>';
    }
}

async function cargarListaCasasComerciales() {
    const tbody = document.getElementById('cc-tabla-tbody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="6"><div class="cc-loader"><i class="fas fa-circle-notch"></i><p>Cargando casas comerciales...</p></div></td></tr>`;

    try {
        const resp = await fetch('/api/casas-comerciales?activo=' + (document.getElementById('cc-ver-inactivas')?.checked ? 'false' : 'true'));
        const data = await resp.json();
        casasComercialesCache = data.success ? data.data : [];
        renderCasasComerciales();
    } catch (error) {
        console.error('Error consultando casas comerciales:', error);
        tbody.innerHTML = `<tr><td colspan="6"><div class="cc-error"><i class="fas fa-exclamation-triangle"></i> No se pudo conectar con el servidor</div></td></tr>`;
    }
}

function renderCasasComerciales() {
    const tbody = document.getElementById('cc-tabla-tbody');
    if (!tbody) return;

    if (casasComercialesCache.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:40px;color:#64748b;">
            <i class="fas fa-building" style="font-size:2.5rem;opacity:.4;margin-bottom:10px;display:block;"></i>
            No hay casas comerciales registradas</td></tr>`;
        return;
    }

    tbody.innerHTML = casasComercialesCache.map((c) => {
        const cJson = JSON.stringify(c).replace(/"/g, '&quot;');
        const estadoBadge = c.activo
            ? '<span class="cc-badge cc-badge-activo">Activa</span>'
            : '<span class="cc-badge cc-badge-inactivo">Inactiva</span>';
        const origenTxt = c.origen === 'excel' ? '<span title="Cargada desde Excel"><i class="fas fa-file-excel" style="color:#16a34a;"></i></span>' : '';
        return `
            <tr>
                <td><strong>${_ccEsc(c.nombre)}</strong> ${origenTxt}</td>
                <td>${_ccEsc(c.contacto) || '<span style="color:#94a3b8;">—</span>'}</td>
                <td>${_ccEsc(c.telefono) || '<span style="color:#94a3b8;">—</span>'}</td>
                <td>${_ccEsc(c.email) || '<span style="color:#94a3b8;">—</span>'}</td>
                <td style="text-align:center;">
                    <button class="cc-btn-link" onclick="verProductosCasaComercial(${c.id}, '${_ccEsc(c.nombre)}')">
                        <i class="fas fa-flask"></i> ${c.productos_count} producto${c.productos_count == 1 ? '' : 's'}
                    </button>
                </td>
                <td style="text-align:right;white-space:nowrap;">
                    ${estadoBadge}
                    <button class="cc-btn-icon cc-btn-edit" onclick="editarCasaComercial(${cJson})" title="Editar"><i class="fas fa-edit"></i></button>
                    ${c.activo
                        ? `<button class="cc-btn-icon cc-btn-delete" onclick="desactivarCasaComercial(${c.id}, '${_ccEsc(c.nombre)}')" title="Desactivar"><i class="fas fa-ban"></i></button>`
                        : `<button class="cc-btn-icon cc-btn-restore" onclick="reactivarCasaComercial(${c.id}, '${_ccEsc(c.nombre)}')" title="Reactivar"><i class="fas fa-rotate-left"></i></button>`}
                </td>
            </tr>`;
    }).join('');
}

function _ccEsc(s) {
    return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function abrirModalCasaComercial() {
    document.getElementById('form-cc').reset();
    document.getElementById('cc-id').value = '';
    document.getElementById('cc-activo-row').style.display = 'none';
    document.getElementById('modal-cc-title').textContent = 'Nueva Casa Comercial';
    document.getElementById('modal-cc').classList.add('show');
}

function cerrarModalCasaComercial() {
    document.getElementById('modal-cc').classList.remove('show');
}

function editarCasaComercial(c) {
    document.getElementById('form-cc').reset();
    document.getElementById('modal-cc-title').textContent = 'Editar: ' + c.nombre;
    document.getElementById('cc-id').value = c.id;
    document.getElementById('cc-nombre').value = c.nombre || '';
    document.getElementById('cc-contacto').value = c.contacto || '';
    document.getElementById('cc-telefono').value = c.telefono || '';
    document.getElementById('cc-email').value = c.email || '';
    document.getElementById('cc-direccion').value = c.direccion || '';
    document.getElementById('cc-observaciones').value = c.observaciones || '';
    document.getElementById('cc-activo-row').style.display = '';
    document.getElementById('cc-activo').checked = c.activo !== false;
    document.getElementById('modal-cc').classList.add('show');
}

async function guardarCasaComercial(event) {
    event.preventDefault();
    const id = document.getElementById('cc-id').value;
    const btn = document.getElementById('btn-submit-cc');
    const payload = {
        nombre: document.getElementById('cc-nombre').value,
        contacto: document.getElementById('cc-contacto').value,
        telefono: document.getElementById('cc-telefono').value,
        email: document.getElementById('cc-email').value,
        direccion: document.getElementById('cc-direccion').value,
        observaciones: document.getElementById('cc-observaciones').value,
        activo: id ? document.getElementById('cc-activo').checked : true
    };

    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando...';
    try {
        const resp = await fetch(id ? `/api/casas-comerciales/${id}` : '/api/casas-comerciales', {
            method: id ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await resp.json();
        if (data.success) {
            if (typeof showToast === 'function') showToast('Casa comercial guardada', 'success');
            cerrarModalCasaComercial();
            cargarListaCasasComerciales();
        } else {
            alert('Error: ' + (data.message || data.error || 'No se pudo guardar'));
        }
    } catch (error) {
        console.error(error);
        alert('Error de conexión al guardar');
    } finally {
        btn.disabled = false;
        btn.innerHTML = 'Guardar';
    }
}

async function desactivarCasaComercial(id, nombre) {
    if (!confirm(`¿Desactivar "${nombre}"? No se borra, queda en el historial y se puede reactivar.`)) return;
    try {
        const resp = await fetch(`/api/casas-comerciales/${id}`, { method: 'DELETE' });
        const data = await resp.json();
        if (data.success) { cargarListaCasasComerciales(); }
        else alert('No se pudo desactivar: ' + (data.message || data.error));
    } catch (error) {
        console.error(error);
        alert('Error de conexión');
    }
}

async function reactivarCasaComercial(id, nombre) {
    try {
        const resp = await fetch(`/api/casas-comerciales/${id}/reactivar`, { method: 'POST' });
        const data = await resp.json();
        if (data.success) { cargarListaCasasComerciales(); }
        else alert('No se pudo reactivar: ' + (data.message || data.error));
    } catch (error) {
        console.error(error);
        alert('Error de conexión');
    }
}

async function verProductosCasaComercial(id, nombre) {
    document.getElementById('modal-cc-prod-title').textContent = 'Productos de ' + nombre;
    document.getElementById('modal-cc-productos').classList.add('show');
    const body = document.getElementById('cc-prod-body');
    body.innerHTML = '<div class="cc-loader"><i class="fas fa-circle-notch"></i><p>Cargando...</p></div>';

    try {
        const resp = await fetch(`/api/casas-comerciales/${id}/productos`);
        const data = await resp.json();
        const productos = data.success ? data.data : [];
        if (productos.length === 0) {
            body.innerHTML = '<p style="color:#64748b;text-align:center;padding:20px;">No hay productos del inventario asociados a esta casa comercial.</p>';
            return;
        }
        body.innerHTML = `
            <table class="cc-table" style="margin:0;">
                <thead><tr><th>Producto</th><th>Categoría</th><th>Unidad</th><th style="text-align:right;">Stock</th></tr></thead>
                <tbody>
                    ${productos.map((p) => `
                        <tr>
                            <td>${_ccEsc(p.nombre_comercial || p.nombre)}</td>
                            <td>${_ccEsc(p.categoria)}${p.segmento ? ` <span style="color:#94a3b8;">(${_ccEsc(p.segmento)})</span>` : ''}</td>
                            <td>${_ccEsc(p.unidad)}</td>
                            <td style="text-align:right;">${p.stock_actual ?? ''}</td>
                        </tr>`).join('')}
                </tbody>
            </table>`;
    } catch (error) {
        console.error(error);
        body.innerHTML = '<p style="color:#991b1b;text-align:center;padding:20px;">Error al cargar los productos.</p>';
    }
}

function cerrarModalCasaComercialProductos() {
    document.getElementById('modal-cc-productos').classList.remove('show');
}

// Registro global para navigation.js
window.loadCasaComercialLista = loadCasaComercialLista;
window.cargarListaCasasComerciales = cargarListaCasasComerciales;
window.abrirModalCasaComercial = abrirModalCasaComercial;
window.cerrarModalCasaComercial = cerrarModalCasaComercial;
window.editarCasaComercial = editarCasaComercial;
window.guardarCasaComercial = guardarCasaComercial;
window.desactivarCasaComercial = desactivarCasaComercial;
window.reactivarCasaComercial = reactivarCasaComercial;
window.verProductosCasaComercial = verProductosCasaComercial;
window.cerrarModalCasaComercialProductos = cerrarModalCasaComercialProductos;

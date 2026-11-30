/**
 * Lógica de UI para Reportes de Tractores
 */

// Carga la vista para que Franklin reporte un tractor
async function loadTractorReportar(container) {
    try {
        const resHtml = await fetch('/frontend/views/erp/tractores/reportar.html');
        if (!resHtml.ok) throw new Error('No se pudo cargar la vista reportar.html');
        const html = await resHtml.text();
        container.innerHTML = html;

        // Inicializar preview de imagen
        const fileInput = document.getElementById('tr-foto');
        if (fileInput) {
            fileInput.addEventListener('change', function (e) {
                const preview = document.getElementById('tr-preview-img');
                const file = e.target.files[0];
                if (file) {
                    const reader = new FileReader();
                    reader.onload = function (e) {
                        preview.src = e.target.result;
                        preview.style.display = 'block';
                    }
                    reader.readAsDataURL(file);
                } else {
                    preview.src = '#';
                    preview.style.display = 'none';
                }
            });
        }

        // Cargar máquinas (tractores) dinámicamente
        try {
            const select = document.getElementById('tr-identificador');
            if (select) {
                const tractoresRes = await fetch('/api/tractores-gestion/catalogo');
                const data = await tractoresRes.json();
                if (data.success && data.data) {
                    select.innerHTML = '<option value="" disabled selected>Seleccione la unidad...</option>';
                    data.data.forEach(t => {
                        if (t.estado_general === 'ACTIVO') {
                            const option = document.createElement('option');
                            option.value = t.identificador;
                            option.textContent = `${t.identificador} — ${t.marca} ${t.modelo}`;
                            select.appendChild(option);
                        }
                    });
                    const optionOtro = document.createElement('option');
                    optionOtro.value = 'Otro';
                    optionOtro.textContent = 'Otro equipo temporal...';
                    select.appendChild(optionOtro);
                }
            }
        } catch (err) {
            console.error('Error cargando máquinas:', err);
        }
    } catch (error) {
        console.error('Error cargando formulario de reporte de tractor:', error);
        container.innerHTML = '<div class="alert alert-danger">Error al cargar la vista de reporte de tractores</div>';
    }
}

// Guarda un nuevo reporte de tractor enviado por Franklin
async function guardarReporteTractor(event) {
    event.preventDefault();

    const form = document.getElementById('form-reporte-tractor');
    const formData = new FormData(form);

    const btnSubmit = document.getElementById('btn-guardar-tractor');
    const defaultText = btnSubmit.innerHTML;
    btnSubmit.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando...';
    btnSubmit.disabled = true;

    try {
        const res = await fetch('/api/tractores/reporte', {
            method: 'POST',
            body: formData
        });

        const data = await res.json();
        if (data.success) {
            alert('Reporte de tractor enviado correctamente.');
            form.reset();
            document.getElementById('tr-preview-img').style.display = 'none';
            // Volver al dashboard o mantener en la página
            if (typeof navigateTo === 'function') navigateTo('dashboard');
        } else {
            alert('Error al guardar: ' + (data.errores ? data.errores.join(', ') : data.error));
        }
    } catch (e) {
        console.error('Error enviando reporte:', e);
        alert('Error conectando al servidor.');
    } finally {
        btnSubmit.innerHTML = defaultText;
        btnSubmit.disabled = false;
    }
}

// Carga la vista para listar los estados de tractores (para Ricardo y Mayerly)
async function loadTractoresLista(container) {
    try {
        const resHtml = await fetch('/frontend/views/erp/tractores/lista.html');
        if (!resHtml.ok) throw new Error('No se pudo cargar la vista lista.html');
        const html = await resHtml.text();
        container.innerHTML = html;
        await cargarListaTractoresPremium();
    } catch (error) {
        console.error('Error cargando lista de tractores:', error);
        container.innerHTML = '<div class="alert alert-danger">Error al cargar la lista de tractores</div>';
    }
}

// Variables locales para Premium UI
let tractoresCatalogo = [];
let reportesTelemetria = [];

async function cargarListaTractoresPremium() {
    const tbody = document.getElementById('lista-tractores-premium-tbody');
    if (!tbody) return;

    tbody.innerHTML = `
        <tr>
            <td colspan="7">
                <div class="loader-container">
                    <i class="fas fa-circle-notch"></i>
                    <h3 style="margin:0; font-weight:600;">Cargando catálogo...</h3>
                </div>
            </td>
        </tr>
    `;

    try {
        // Paralelizamos carga de tractores catalogo y reportes (telemetría)
        const [catalogoRes, telemetriaRes] = await Promise.all([
            fetch('/api/tractores-gestion/catalogo'),
            fetch('/api/tractores/reportes')
        ]);

        const catalogoData = await catalogoRes.json();
        const telemetriaData = await telemetriaRes.json();

        tractoresCatalogo = catalogoData.success && catalogoData.data ? catalogoData.data : [];
        reportesTelemetria = telemetriaData.success && telemetriaData.data ? telemetriaData.data : [];

        renderTractores();
    } catch (error) {
        console.error('Error fetching data:', error);
        tbody.innerHTML = `
            <tr>
                <td colspan="7">
                    <div style="background: #fee2e2; border-radius: 12px; padding: 20px; color: #991b1b; display: flex; align-items: center; gap: 15px;">
                        <i class="fas fa-exclamation-triangle fa-2x"></i>
                        <div>
                            <strong style="display:block;">Fallo de Conexión</strong>
                            <span>Imposible descargar datos.</span>
                        </div>
                    </div>
                </td>
            </tr>
        `;
    }
}

function renderTractores() {
    const tbody = document.getElementById('lista-tractores-premium-tbody');
    if (tractoresCatalogo.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; padding: 40px; color: #64748b;">
                    <i class="fas fa-box-open" style="font-size: 3rem; margin-bottom: 15px; opacity: 0.5;"></i>
                    <h4>No hay tractores en el catálogo</h4>
                </td>
            </tr>`;
        return;
    }

    tbody.innerHTML = tractoresCatalogo.map(t => {
        // Buscar si hay último reporte para estado operativo
        const reporte = reportesTelemetria.find(r => r.tractor_identificador === t.identificador);
        let opStatus = reporte ? reporte.estado : 'OPERATIVO'; // Default a operativo si no hay reporte adverso o sin reporte
        let badgeClass = 'badge-operativo';
        let iconClass = 'fa-check-circle';

        if (opStatus === 'DETENIDO') { badgeClass = 'badge-detenido'; iconClass = 'fa-times-circle'; }
        else if (opStatus === 'MANTENIMIENTO') { badgeClass = 'badge-manten'; iconClass = 'fa-tools'; }

        const statusCatClass = t.estado_general === 'ACTIVO' ? 'badge-activo' : 'badge-inactivo';
        const propText = t.tipo_propiedad === 'PROPIO' ? 'Propio' : `Tercero (${t.proveedor || 'N/A'})`;

        const fotoHtml = t.foto_url
            ? `<img src="${t.foto_url}" class="tractor-avatar" alt="Foto">`
            : `<div class="tractor-avatar"><i class="fas fa-tractor"></i></div>`;

        // Escapar objeto para el botón de edición
        const tJson = JSON.stringify(t).replace(/"/g, '&quot;');

        return `
            <tr>
                <td>${fotoHtml}</td>
                <td><strong>${t.identificador}</strong></td>
                <td>${t.marca || 'N/A'} <br> <span style="font-size: 0.8rem; color: #64748b;">${t.modelo || ''}</span></td>
                <td>${propText}${(t.choferes || []).length ? `<br><span style="font-size: 0.8rem; color: #64748b;"><i class="fas fa-user"></i> ${t.choferes.map(c => String(c).replace(/[&<>"]/g, '')).join(', ')}</span>` : ''}</td>
                <td><span class="badge-status ${statusCatClass}">${t.estado_general}</span></td>
                <td><span class="badge-status ${badgeClass}"><i class="fas ${iconClass}"></i> ${opStatus}</span></td>
                <td style="text-align: right;">
                    <button class="btn-icon btn-edit" onclick="editarTractor(${tJson})" title="Editar"><i class="fas fa-edit"></i></button>
                    <button class="btn-icon btn-delete" onclick="borrarTractor(${t.id}, '${t.identificador}')" title="Eliminar"><i class="fas fa-trash-alt"></i></button>
                </td>
            </tr>
        `;
    }).join('');
}

// Funciones del Modal
function abrirModalTractor() {
    document.getElementById('form-tractor').reset();
    document.getElementById('tr-id').value = '';
    document.getElementById('modal-tractor-title').textContent = 'Registrar Nuevo Tractor';
    document.getElementById('modal-tractor').classList.add('show');
}

function cerrarModalTractor() {
    document.getElementById('modal-tractor').classList.remove('show');
}

function editarTractor(tractor) {
    document.getElementById('form-tractor').reset();
    document.getElementById('modal-tractor-title').textContent = 'Editar Tractor: ' + tractor.identificador;
    document.getElementById('tr-id').value = tractor.id;
    document.getElementById('tr-identificador').value = tractor.identificador;
    document.getElementById('tr-marca').value = tractor.marca || '';
    document.getElementById('tr-modelo').value = tractor.modelo || '';
    document.getElementById('tr-tipo').value = tractor.tipo_propiedad || 'PROPIO';
    document.getElementById('tr-proveedor').value = tractor.proveedor || '';
    document.getElementById('tr-estado-cat').value = tractor.estado_general || 'ACTIVO';
    document.getElementById('tr-choferes').value = (tractor.choferes || []).join('\n');

    document.getElementById('modal-tractor').classList.add('show');
}

async function guardarTractorPremium(event) {
    event.preventDefault();
    const form = document.getElementById('form-tractor');
    const formData = new FormData(form);
    const id = document.getElementById('tr-id').value;
    const btnSubmit = document.getElementById('btn-submit-tractor');

    btnSubmit.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando...';
    btnSubmit.disabled = true;

    try {
        const url = id ? `/api/tractores-gestion/catalogo/${id}` : '/api/tractores-gestion/catalogo';
        const method = id ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method: method,
            body: formData
        });

        const data = await response.json();

        if (data.success) {
            if (typeof showToast === 'function') showToast('Tractor guardado exitosamente', 'success');
            else alert('Tractor guardado exitosamente');

            cerrarModalTractor();
            cargarListaTractoresPremium();
        } else {
            alert('Error: ' + (data.errores ? data.errores.join('\\n') : 'No se pudo guardar'));
        }
    } catch (error) {
        console.error('Error saving tractor:', error);
        alert('Error de conexión al guardar el tractor');
    } finally {
        btnSubmit.innerHTML = 'Guardar';
        btnSubmit.disabled = false;
    }
}

async function borrarTractor(id, ident) {
    if (!confirm(`¿Estás seguro de eliminar el tractor "${ident}"?\nEsta acción no se puede deshacer.`)) {
        return;
    }

    try {
        const response = await fetch(`/api/tractores-gestion/catalogo/${id}`, { method: 'DELETE' });
        const data = await response.json();

        if (data.success) {
            if (typeof showToast === 'function') showToast('Tractor eliminado', 'success');
            else alert('Tractor eliminado');
            cargarListaTractoresPremium();
        } else {
            alert('No se pudo eliminar: ' + (data.errores ? data.errores.join('\\n') : data.error));
        }
    } catch (error) {
        console.error('Error deleteing tractor:', error);
        alert('Error de conexión al eliminar');
    }
}

// Register for navigation.js to use
window.loadTractorReportar = loadTractorReportar;
window.loadTractoresLista = loadTractoresLista;
window.guardarReporteTractor = guardarReporteTractor;
window.cargarListaTractoresPremium = cargarListaTractoresPremium;
window.abrirModalTractor = abrirModalTractor;
window.cerrarModalTractor = cerrarModalTractor;
window.editarTractor = editarTractor;
window.guardarTractorPremium = guardarTractorPremium;
window.borrarTractor = borrarTractor;

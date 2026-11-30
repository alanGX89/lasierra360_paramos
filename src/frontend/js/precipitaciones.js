/**
 * Lógica del frontend para el módulo de Precipitaciones (Visual Grid)
 */

let preciChart = null;
let reportPluChart = null;
let reportMonthlyChart = null;
let reportDonutChart = null;
let currentPluviometros = [];
let hasUnsavedChanges = false;

const CHART_PALETTE = [
    '#0ea5e9', // Sky blue
    '#10b981', // Emerald green
    '#f59e0b', // Amber
    '#8b5cf6', // Violet
    '#ec4899', // Rose
    '#14b8a6', // Teal
    '#6366f1', // Indigo
    '#f97316', // Orange
    '#a855f7'  // Purple
];

// Nombres de los meses en español
const monthNames = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

/**
 * Punto de entrada del módulo
 */
async function loadPrecipitaciones(container) {
    try {
        hasUnsavedChanges = false;

        // Reset chart references to avoid Canvas reuse errors in Chart.js
        if (preciChart && typeof preciChart.destroy === 'function') preciChart.destroy();
        if (reportPluChart && typeof reportPluChart.destroy === 'function') reportPluChart.destroy();
        if (reportMonthlyChart && typeof reportMonthlyChart.destroy === 'function') reportMonthlyChart.destroy();
        if (reportDonutChart && typeof reportDonutChart.destroy === 'function') reportDonutChart.destroy();

        preciChart = null;
        reportPluChart = null;
        reportMonthlyChart = null;
        reportDonutChart = null;

        // Cargar vista HTML
        const response = await fetch('/frontend/views/erp/precipitaciones/lista.html');
        if (!response.ok) throw new Error('Error al cargar la vista de precipitaciones');
        
        container.innerHTML = await response.text();
        
        // Renderizar botones de acción (Importar/Exportar) en la cabecera
        renderPreciActions();

        // Inicializar año select (rango de 5 años)
        initYearSelect();

        // Inicializar gráfico de Chart.js
        initPreciChart();
        
        // Cargar lista de pluviómetros y luego inicializar la cuadrícula
        await loadPluviometros();

        // Registrar los Event Listeners del DOM
        setupPreciEvents();
        
    } catch (error) {
        console.error(error);
        container.innerHTML = `<div class="alert alert-danger">${error.message}</div>`;
    }
}

/**
 * Renderiza los botones de Importación y Exportación en el header
 */
function renderPreciActions() {
    const actionsContainer = document.getElementById('preci-header-actions');
    if (!actionsContainer) return;
    
    let actionsHtml = '';
    const rol = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.rol : '';
    
    const canCreate = ['sysadmin', 'administrativa', 'administrador', 'tecnico', 'tecnico_agronomo', 'encargado_agronomo'].includes(rol);
    const canView = ['sysadmin', 'gerente', 'tecnico', 'tecnico_agronomo', 'administrativa', 'administrador', 'encargado_agronomo'].includes(rol);
    
    if (canCreate) {
        actionsHtml += `
            <button class="btn btn-primary" onclick="openPreciImportModal()" style="margin-right: 10px;">
                <i class="fas fa-file-import"></i> Importar CSV
            </button>
        `;
    }
    
    if (canView) {
        actionsHtml += `
            <button class="btn btn-secondary" onclick="exportarPrecipitacionesCSV()">
                <i class="fas fa-file-export"></i> Exportar CSV
            </button>
        `;
    }
    
    actionsContainer.innerHTML = actionsHtml;
}

/**
 * Llena el selector de años con el año actual y adyacentes
 */
function initYearSelect() {
    const select = document.getElementById('preci-year-select');
    if (!select) return;

    const currentYear = new Date().getFullYear();
    select.innerHTML = '';
    
    // Rango de 2 años atrás y 2 adelante
    for (let y = currentYear - 2; y <= currentYear + 2; y++) {
        const option = document.createElement('option');
        option.value = y;
        option.textContent = y;
        if (y === currentYear) option.selected = true;
        select.appendChild(option);
    }
}

/**
 * Carga los pluviómetros únicos registrados y los inyecta en el selector
 */
async function loadPluviometros() {
    const select = document.getElementById('preci-plu-select');
    if (!select) return;

    try {
        const response = await fetch('/api/precipitaciones/pluviometros');
        if (!response.ok) throw new Error('Error al cargar pluviómetros');
        
        currentPluviometros = await response.json();
        
        select.innerHTML = '';

        if (currentPluviometros.length === 0) {
            // Si no hay ninguno, forzar la creación de uno inicial
            const optNone = document.createElement('option');
            optNone.value = '';
            optNone.textContent = 'Ninguno registrado — Crear...';
            select.appendChild(optNone);
        } else {
            currentPluviometros.forEach(p => {
                const option = document.createElement('option');
                option.value = p;
                option.textContent = p;
                select.appendChild(option);
            });
        }

        // Añadir opción de creación
        const optAdd = document.createElement('option');
        optAdd.value = '_NEW_';
        optAdd.innerHTML = '+ Agregar nuevo pluviómetro...';
        optAdd.style.fontWeight = 'bold';
        optAdd.style.color = 'var(--primary-color)';
        select.appendChild(optAdd);

        // Si hay pluviómetros, cargar la cuadrícula con el primero
        if (currentPluviometros.length > 0) {
            select.selectedIndex = 0;
            buildGridStructure();
            await loadGridData();
        } else {
            // Abrir modal de creación si está vacío
            openPreciModal('modal-new-pluviometro');
        }

    } catch (error) {
        console.error(error);
        showToast('Error cargando pluviómetros', 'danger');
    }
}

/**
 * Construye la estructura de la cuadrícula de inputs de 12 meses
 * deshabilitando los días imposibles del calendario.
 */
function buildGridStructure() {
    const tbody = document.getElementById('preci-grid-body');
    if (!tbody) return;

    const year = parseInt(document.getElementById('preci-year-select').value);
    tbody.innerHTML = '';

    monthNames.forEach((monthName, mIndex) => {
        const tr = document.createElement('tr');
        
        // Columna Sticky del nombre del mes
        const tdMonth = document.createElement('td');
        tdMonth.className = 'sticky-col-data';
        tdMonth.textContent = monthName;
        tr.appendChild(tdMonth);

        // Obtener días reales del mes
        const daysInMonth = new Date(year, mIndex + 1, 0).getDate();

        // Construir celdas de días (1 al 31)
        for (let day = 1; day <= 31; day++) {
            const td = document.createElement('td');
            
            if (day > daysInMonth) {
                // Día inválido (Ej: Feb 30, Abr 31)
                td.className = 'cell-disabled';
                td.innerHTML = '<input type="text" class="grid-cell-input" value="-" disabled title="Día no existente">';
            } else {
                // Día válido
                td.innerHTML = `
                    <input type="number" 
                           class="grid-cell-input" 
                           data-month="${mIndex + 1}" 
                           data-day="${day}" 
                           min="0" 
                           step="any" 
                           placeholder="-"
                           title="${day} de ${monthName} de ${year}">
                `;
            }
            tr.appendChild(td);
        }

        // Columna Sticky de total mensual
        const tdTotal = document.createElement('td');
        tdTotal.className = 'total-col-data month-total';
        tdTotal.id = `total-month-${mIndex + 1}`;
        tdTotal.textContent = '0.0';
        tr.appendChild(tdTotal);

        tbody.appendChild(tr);
    });

    // Registrar eventos dinámicos sobre los inputs recién creados
    setupGridInputEvents();
}

/**
 * Carga los registros de precipitación del año y pluviómetro actual
 * y rellena los inputs correspondientes de la cuadrícula.
 */
async function loadGridData() {
    const select = document.getElementById('preci-plu-select');
    if (!select || !select.value || select.value === '_NEW_') return;

    const year = document.getElementById('preci-year-select').value;
    const pluviometro = select.value;

    const statusEl = document.getElementById('grid-status');
    statusEl.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Cargando cuadrícula...';
    
    // Deshabilitar botón temporalmente
    document.getElementById('btn-save-grid').disabled = true;

    try {
        const response = await fetch(`/api/precipitaciones?anio=${year}&pluviometro=${encodeURIComponent(pluviometro)}`);
        if (!response.ok) throw new Error('Error al obtener datos');
        
        const data = await response.json();
        
        // Resetear todos los inputs de la cuadrícula
        const inputs = document.querySelectorAll('.grid-cell-input:not([disabled])');
        inputs.forEach(input => {
            input.value = '';
            input.classList.remove('has-value', 'is-dirty');
            input.dataset.original = '';
        });

        // Poblar con los registros de la DB
        data.forEach(r => {
            if (r.eliminado) return; // Saltar eliminados lógicamente

            // r.fecha formato: YYYY-MM-DDT00:00:00.000Z
            const date = new Date(r.fecha);
            const m = date.getUTCMonth() + 1;
            const d = date.getUTCDate();
            
            const input = document.querySelector(`.grid-cell-input[data-month="${m}"][data-day="${d}"]`);
            if (input) {
                // Formatear eliminando decimales innecesarios (ej. 5.00 -> 5)
                const val = parseFloat(r.precipitacion);
                input.value = val;
                input.classList.add('has-value');
                input.dataset.original = val; // Almacenar valor original para verificar "dirty"
            }
        });

        hasUnsavedChanges = false;
        updateGridStatus();
        calculateTotals();

    } catch (error) {
        console.error(error);
        showToast('Error al cargar datos de precipitaciones', 'danger');
        statusEl.innerHTML = '<i class="fas fa-exclamation-circle" style="color: #ef4444;"></i> Error de carga';
    } finally {
        document.getElementById('btn-save-grid').disabled = false;
    }
}

/**
 * Añade controladores de eventos de entrada y focus para la cuadrícula
 */
function setupGridInputEvents() {
    const inputs = document.querySelectorAll('.grid-cell-input:not([disabled])');

    inputs.forEach(input => {
        // Al modificar el valor del input
        input.addEventListener('input', () => {
            const original = input.dataset.original || '';
            const current = input.value;
            
            if (parseFloat(current) === parseFloat(original) || (current === '' && original === '')) {
                input.classList.remove('is-dirty');
            } else {
                input.classList.add('is-dirty');
            }

            hasUnsavedChanges = Array.from(document.querySelectorAll('.grid-cell-input.is-dirty')).length > 0;
            updateGridStatus();
            calculateTotals();
        });

        // Facilitar navegación con flechas de teclado (Premium UX)
        input.addEventListener('keydown', (e) => {
            const month = parseInt(input.dataset.month);
            const day = parseInt(input.dataset.day);
            let target = null;

            if (e.key === 'ArrowUp') {
                target = document.querySelector(`.grid-cell-input[data-month="${month - 1}"][data-day="${day}"]`);
            } else if (e.key === 'ArrowDown') {
                target = document.querySelector(`.grid-cell-input[data-month="${month + 1}"][data-day="${day}"]`);
            } else if (e.key === 'ArrowLeft') {
                target = document.querySelector(`.grid-cell-input[data-month="${month}"][data-day="${day - 1}"]`);
            } else if (e.key === 'ArrowRight') {
                target = document.querySelector(`.grid-cell-input[data-month="${month}"][data-day="${day + 1}"]`);
            }

            if (target && !target.disabled) {
                e.preventDefault();
                target.focus();
                target.select();
            }
        });
    });
}

/**
 * Calcula dinámicamente sumas mensuales, anuales, y actualiza los indicadores/gráficos
 */
function calculateTotals() {
    const monthlyTotals = Array(12).fill(0);
    let annualTotal = 0;
    let daysWithRain = 0;
    
    // Calcular por cada mes
    for (let m = 1; m <= 12; m++) {
        let monthSum = 0;
        const monthInputs = document.querySelectorAll(`.grid-cell-input[data-month="${m}"]:not([disabled])`);
        
        monthInputs.forEach(input => {
            const val = parseFloat(input.value);
            if (!isNaN(val) && val > 0) {
                monthSum += val;
                daysWithRain++;
            }
        });
        
        monthlyTotals[m - 1] = monthSum;
        annualTotal += monthSum;

        const totalCell = document.getElementById(`total-month-${m}`);
        if (totalCell) {
            totalCell.textContent = monthSum > 0 ? monthSum.toFixed(1) : '0.0';
        }
    }

    // Actualizar tarjetas de métricas en el UI
    document.getElementById('stats-total-anual').textContent = `${annualTotal.toFixed(2)} mm`;
    document.getElementById('stats-dias-lluvia').textContent = `${daysWithRain} ${daysWithRain === 1 ? 'día' : 'días'}`;

    // Obtener mes con más lluvia
    let maxRain = -1;
    let maxMonthName = 'Ninguno';
    
    monthlyTotals.forEach((total, index) => {
        if (total > maxRain && total > 0) {
            maxRain = total;
            maxMonthName = `${monthNames[index]} (${total.toFixed(1)} mm)`;
        }
    });
    
    document.getElementById('stats-mes-maximo').textContent = annualTotal > 0 ? maxMonthName : '-';

    // Actualizar gráfico de barras
    if (preciChart) {
        preciChart.data.datasets[0].data = monthlyTotals;
        preciChart.update();
    }
}

/**
 * Muestra el estado actual de sincronización de la cuadrícula
 */
function updateGridStatus() {
    const statusEl = document.getElementById('grid-status');
    const discardBtn = document.getElementById('btn-discard-changes');
    const saveBtn = document.getElementById('btn-save-grid');
    
    if (statusEl) {
        if (hasUnsavedChanges) {
            statusEl.innerHTML = '<i class="fas fa-exclamation-triangle" style="color: #f59e0b;"></i> Hay cambios sin guardar';
        } else {
            statusEl.innerHTML = '<i class="fas fa-check-circle" style="color: #10b981;"></i> Datos sincronizados';
        }
    }

    if (discardBtn) {
        discardBtn.style.display = hasUnsavedChanges ? 'inline-block' : 'none';
        discardBtn.disabled = !hasUnsavedChanges;
    }

    if (saveBtn) {
        saveBtn.style.display = hasUnsavedChanges ? 'inline-block' : 'none';
    }
}

/**
 * Descarta los cambios locales no guardados en la cuadrícula
 */
function discardPreciChanges() {
    if (!hasUnsavedChanges) return;
    
    if (confirm('¿Está seguro de que desea descartar todos los cambios no guardados?')) {
        const inputs = document.querySelectorAll('.grid-cell-input:not([disabled])');
        inputs.forEach(input => {
            const original = input.dataset.original || '';
            input.value = original;
            input.classList.remove('is-dirty');
            if (original !== '') {
                input.classList.add('has-value');
            } else {
                input.classList.remove('has-value');
            }
        });
        
        hasUnsavedChanges = false;
        updateGridStatus();
        calculateTotals();
        showToast('Cambios descartados', 'info');
    }
}

/**
 * Guarda el estado completo de la cuadrícula a la base de datos
 */
async function savePreciGrid() {
    const select = document.getElementById('preci-plu-select');
    if (!select || !select.value || select.value === '_NEW_') return;

    const year = parseInt(document.getElementById('preci-year-select').value);
    const pluviometro = select.value;
    const btn = document.getElementById('btn-save-grid');

    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando...';

    // Compilar listado de celdas con datos ingresados
    const dataRecords = [];
    const inputs = document.querySelectorAll('.grid-cell-input:not([disabled])');

    inputs.forEach(input => {
        const valStr = input.value.trim();
        if (valStr !== '') {
            const val = parseFloat(valStr);
            if (!isNaN(val) && val >= 0) {
                const m = String(input.dataset.month).padStart(2, '0');
                const d = String(input.dataset.day).padStart(2, '0');
                dataRecords.push({
                    fecha: `${year}-${m}-${d}`,
                    precipitacion: val
                });
            }
        }
    });

    try {
        const response = await fetch('/api/precipitaciones/grid', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                anio: year,
                pluviometro: pluviometro,
                datos: dataRecords
            })
        });

        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.message || 'Error al guardar los datos');
        }

        showToast('Cambios guardados con éxito', 'success');
        await loadGridData();

    } catch (error) {
        console.error(error);
        alert(error.message);
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-save"></i> Guardar Cambios';
    }
}

/**
 * Inicializa y configura los selectores del panel de control
 */
function setupPreciEvents() {
    const yearSelect = document.getElementById('preci-year-select');
    const pluSelect = document.getElementById('preci-plu-select');

    // Cambiar de año
    yearSelect.addEventListener('change', () => {
        if (hasUnsavedChanges && !confirm('Tienes cambios sin guardar que se perderán. ¿Deseas cambiar de año igualmente?')) {
            // Revertir selección
            yearSelect.value = yearSelect.dataset.prev || new Date().getFullYear();
            return;
        }
        yearSelect.dataset.prev = yearSelect.value;
        buildGridStructure();
        loadGridData();
    });
    yearSelect.dataset.prev = yearSelect.value;

    // Cambiar de pluviómetro
    pluSelect.addEventListener('change', () => {
        if (pluSelect.value === '_NEW_') {
            // Abrir modal de creación
            pluSelect.value = pluSelect.dataset.prev || '';
            openPreciModal('modal-new-pluviometro');
            return;
        }

        if (hasUnsavedChanges && !confirm('Tienes cambios sin guardar que se perderán. ¿Deseas cambiar de pluviómetro igualmente?')) {
            // Revertir selección
            pluSelect.value = pluSelect.dataset.prev || '';
            return;
        }
        pluSelect.dataset.prev = pluSelect.value;
        loadGridData();
    });
    pluSelect.dataset.prev = pluSelect.value;

    // Formulario de importación CSV
    const formImport = document.getElementById('form-import-preci');
    if (formImport) {
        formImport.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const fileInput = document.getElementById('preci-file');
            if (!fileInput.files[0]) return;
            
            const btn = document.getElementById('btn-upload-csv');
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Importando...';
            
            const formData = new FormData();
            formData.append('file', fileInput.files[0]);
            
            try {
                const response = await fetch('/api/precipitaciones/import', {
                    method: 'POST',
                    body: formData
                });
                
                const result = await response.json();
                const resultsDiv = document.getElementById('import-results');
                resultsDiv.style.display = 'block';
                
                if (response.ok) {
                    document.getElementById('import-success').textContent = result.message;
                    document.getElementById('import-errors').textContent = result.errors && result.errors.length > 0 
                        ? `Errores en filas: ${result.errors.length} (detalles en la consola)` : '';
                    
                    showToast('Importación completada', 'success');
                    closePreciModal('modal-preci-import');
                    
                    // Recargar lista completa de pluviómetros y reiniciar vista
                    await loadPluviometros();
                } else {
                    throw new Error(result.message || 'Error en la importación');
                }
                
            } catch (error) {
                document.getElementById('import-results').style.display = 'block';
                document.getElementById('import-errors').textContent = error.message;
            } finally {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-upload"></i> Importar';
            }
        });
    }
}

/**
 * Crea una nueva opción de pluviómetro localmente y la selecciona
 */
function createNewPluviometroOption() {
    const input = document.getElementById('new-plu-name');
    const select = document.getElementById('preci-plu-select');
    
    if (!input || !select) return;

    const name = input.value.trim();
    if (!name) {
        alert('Ingrese un nombre válido');
        return;
    }

    // Verificar si ya existe
    const exists = Array.from(select.options).some(opt => opt.value.toLowerCase() === name.toLowerCase());
    if (exists) {
        alert('Este pluviómetro ya está registrado');
        return;
    }

    // Agregar nueva opción antes de la de creación
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    select.insertBefore(option, select.options[select.options.length - 1]);
    
    // Seleccionar y disparar carga
    select.value = name;
    select.dataset.prev = name;
    input.value = '';

    closePreciModal('modal-new-pluviometro');
    showToast(`Pluviómetro "${name}" añadido a la vista. Guarde la cuadrícula para registrarlo permanentemente.`, 'success');
    
    buildGridStructure();
    loadGridData();
}

/**
 * Inicializa el gráfico Chart.js
 */
function initPreciChart() {
    const ctx = document.getElementById('preci-chart-canvas');
    if (!ctx) return;
    
    if (preciChart) {
        preciChart.destroy();
    }
    
    // Detectar si está en dark mode para colores de grilla
    const isDarkMode = document.documentElement.classList.contains('dark-mode');
    const gridColor = isDarkMode ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)';
    const textColor = isDarkMode ? '#94a3b8' : '#64748b';

    preciChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
            datasets: [{
                label: 'Precipitación',
                data: Array(12).fill(0),
                backgroundColor: 'rgba(14, 165, 233, 0.65)',
                borderColor: '#0ea5e9',
                borderWidth: 1.5,
                borderRadius: 5,
                hoverBackgroundColor: 'rgba(14, 165, 233, 0.85)'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return ` ${context.parsed.y.toFixed(1)} mm`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    grid: { color: gridColor },
                    ticks: {
                        color: textColor,
                        font: { size: 9 }
                    }
                },
                x: {
                    grid: { display: false },
                    ticks: {
                        color: textColor,
                        font: { size: 9 }
                    }
                }
            }
        }
    });
}

/**
 * Modales helpers
 */
function openPreciImportModal() {
    document.getElementById('form-import-preci').reset();
    document.getElementById('import-results').style.display = 'none';
    openPreciModal('modal-preci-import');
}

function openPreciModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.add('show');
}

function closePreciModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.remove('show');
}

/**
 * Redirecciona al endpoint de exportación CSV
 */
function exportarPrecipitacionesCSV() {
    const url = '/api/precipitaciones/export';
    window.open(url, '_blank');
}

/**
 * Cambia la pestaña activa de precipitaciones (Datos / Reporte)
 */
function switchPreciTab(tabName) {
    // Evitar salir si hay cambios sin guardar
    if (tabName !== 'datos' && hasUnsavedChanges) {
        if (!confirm('Tiene cambios sin guardar que se perderán. ¿Desea cambiar de pestaña igualmente?')) {
            return;
        }
    }
    
    // Cambiar clases de botones de pestaña
    const tabBtns = document.querySelectorAll('.preci-tab-btn');
    tabBtns.forEach(btn => {
        if (btn.dataset.tab === tabName) {
            btn.classList.add('active');
            btn.style.borderBottom = '3px solid var(--primary-color)';
            btn.style.color = 'var(--primary-color)';
        } else {
            btn.classList.remove('active');
            btn.style.borderBottom = '3px solid transparent';
            btn.style.color = 'var(--text-secondary)';
        }
    });

    // Mostrar/ocultar contenidos
    const contents = document.querySelectorAll('.preci-tab-content');
    contents.forEach(content => {
        if (content.id === `preci-tab-content-${tabName}`) {
            content.style.display = 'block';
            setTimeout(() => content.classList.add('active'), 10);
        } else {
            content.classList.remove('active');
            content.style.display = 'none';
        }
    });

    // Ocultar botones de acción en cabecera si estamos en reporte
    const headerActions = document.getElementById('preci-header-actions');
    if (headerActions) {
        headerActions.style.display = (tabName === 'datos') ? 'block' : 'none';
    }

    // Si entramos a reporte, inicializar selector de año y cargar datos del reporte
    if (tabName === 'reporte') {
        initReportYearSelect();
        loadReportData();
    }
}

/**
 * Inicializa el selector de años para el reporte gerencial
 */
function initReportYearSelect() {
    const select = document.getElementById('preci-report-year-select');
    if (!select) return;

    if (select.options.length > 0) return; // ya inicializado

    const currentYear = new Date().getFullYear();
    select.innerHTML = '';
    
    for (let y = currentYear - 2; y <= currentYear + 2; y++) {
        const option = document.createElement('option');
        option.value = y;
        option.textContent = y;
        if (y === currentYear) option.selected = true;
        select.appendChild(option);
    }

    select.addEventListener('change', () => {
        loadReportData();
    });
}

/**
 * Carga los datos agregados para todos los pluviómetros del año seleccionado y genera el reporte
 */
async function loadReportData() {
    const select = document.getElementById('preci-report-year-select');
    if (!select || !select.value) return;

    const year = select.value;
    const tableBody = document.getElementById('report-summary-table-body');
    
    if (tableBody) {
        tableBody.innerHTML = '<tr><td colspan="5" style="text-align: center;"><i class="fas fa-spinner fa-spin"></i> Cargando datos del reporte...</td></tr>';
    }

    try {
        const response = await fetch(`/api/precipitaciones?anio=${year}`);
        if (!response.ok) throw new Error('Error al obtener datos de precipitaciones');
        
        const data = await response.json();
        
        // Filtrar activos
        const activeData = data.filter(r => !r.eliminado);
        
        const pluviometrosMap = {};
        const uniqueDates = new Set();
        
        let maxRain = 0;
        let maxRainDate = '-';
        let maxRainPluviometro = '-';
        
        activeData.forEach(r => {
            const val = parseFloat(r.precipitacion);
            if (isNaN(val) || val <= 0) return;
            
            const dateStr = new Date(r.fecha).toISOString().split('T')[0];
            const dateObj = new Date(r.fecha);
            const monthIdx = dateObj.getUTCMonth();
            const dayStr = dateObj.toLocaleDateString('es-ES', { timeZone: 'UTC' });
            
            uniqueDates.add(dateStr);
            
            if (!pluviometrosMap[r.pluviometro]) {
                pluviometrosMap[r.pluviometro] = {
                    total: 0,
                    max: 0,
                    maxFecha: '-',
                    days: new Set(),
                    monthly: Array(12).fill(0),
                    allValues: []
                };
            }
            
            const pl = pluviometrosMap[r.pluviometro];
            pl.total += val;
            pl.days.add(dateStr);
            pl.monthly[monthIdx] += val;
            pl.allValues.push(val);
            
            if (val > pl.max) {
                pl.max = val;
                pl.maxFecha = dayStr;
            }
            
            if (val > maxRain) {
                maxRain = val;
                maxRainDate = dayStr;
                maxRainPluviometro = r.pluviometro;
            }
        });
        
        const pluNames = Object.keys(pluviometrosMap).sort();
        
        // --- KPI 1: Promedio Anual ---
        let promAnual = 0;
        if (pluNames.length > 0) {
            const sumTotals = pluNames.reduce((sum, name) => sum + pluviometrosMap[name].total, 0);
            promAnual = sumTotals / pluNames.length;
        }
        document.getElementById('kpi-preci-promedio').textContent = `${promAnual.toFixed(1)} mm`;
        
        // --- KPI 2: Máxima Lluvia Diaria ---
        document.getElementById('kpi-preci-max-dia').textContent = `${maxRain.toFixed(1)} mm`;
        document.getElementById('kpi-preci-max-dia-detalle').textContent = maxRain > 0 
            ? `${maxRainDate} en ${maxRainPluviometro}` 
            : '-';
            
        // --- KPI 3: Mes más lluvioso ---
        const monthlySumAggregated = Array(12).fill(0);
        activeData.forEach(r => {
            const val = parseFloat(r.precipitacion);
            if (isNaN(val) || val <= 0) return;
            const dateObj = new Date(r.fecha);
            const monthIdx = dateObj.getUTCMonth();
            monthlySumAggregated[monthIdx] += val;
        });
        
        let maxMonthVal = 0;
        let maxMonthIdx = -1;
        monthlySumAggregated.forEach((sum, idx) => {
            if (sum > maxMonthVal) {
                maxMonthVal = sum;
                maxMonthIdx = idx;
            }
        });
        
        document.getElementById('kpi-preci-max-mes').textContent = maxMonthIdx !== -1 
            ? `${monthNames[maxMonthIdx]} (${maxMonthVal.toFixed(1)} mm)` 
            : '-';
            
        // --- KPI 4: Días de Lluvia ---
        document.getElementById('kpi-preci-dias').textContent = `${uniqueDates.size} ${uniqueDates.size === 1 ? 'día' : 'días'}`;
        
        // --- RENDERIZAR TABLA DE RESUMEN ---
        if (tableBody) {
            tableBody.innerHTML = '';
            if (pluNames.length === 0) {
                tableBody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--text-secondary);">No hay datos registrados en este año</td></tr>';
            } else {
                pluNames.forEach(name => {
                    const pl = pluviometrosMap[name];
                    const avgEvent = pl.days.size > 0 ? (pl.total / pl.days.size).toFixed(1) : '0.0';
                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td style="font-weight: 600;">${name}</td>
                        <td style="text-align: right; font-weight: 700; color: var(--primary-color);">${pl.total.toFixed(1)} mm</td>
                        <td style="text-align: right;">${pl.max.toFixed(1)} mm <span style="font-size: 0.75rem; color: var(--text-secondary);">(${pl.maxFecha})</span></td>
                        <td style="text-align: right;">${pl.days.size} días</td>
                        <td style="text-align: right; color: var(--text-secondary); font-weight: 600;">${avgEvent} mm</td>
                    `;
                    tableBody.appendChild(tr);
                });
            }
        }
        
        // --- RENDERIZAR GRÁFICOS ---
        const isDarkMode = document.documentElement.classList.contains('dark-mode');
        const gridColor = isDarkMode ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)';
        const textColor = isDarkMode ? '#94a3b8' : '#64748b';
        
        // Gráfico 1: Comparativa de Pluviómetros (Barras)
        const pluTotals = pluNames.map(name => pluviometrosMap[name].total);
        renderReportPluChart(pluNames, pluTotals, gridColor, textColor);
        
        // Gráfico 2: Evolución Mensual Comparada (Líneas)
        renderReportMonthlyLineChart(pluNames, pluviometrosMap, gridColor, textColor);
        
        // Gráfico 3: Intensidad de Precipitaciones (Dona)
        let lloviznaCount = 0; // < 5mm
        let moderadaCount = 0; // 5 - 20mm
        let fuerteCount = 0;    // > 20mm
        
        activeData.forEach(r => {
            const val = parseFloat(r.precipitacion);
            if (isNaN(val) || val <= 0) return;
            if (val < 5) lloviznaCount++;
            else if (val <= 20) moderadaCount++;
            else fuerteCount++;
        });
        
        renderReportDonutChart([lloviznaCount, moderadaCount, fuerteCount], textColor);
        
    } catch (error) {
        console.error(error);
        showToast('Error al cargar reporte de precipitaciones', 'danger');
        if (tableBody) {
            tableBody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: #ef4444;">Error al cargar datos del reporte</td></tr>';
        }
    }
}

/**
 * Renderiza el gráfico de barras comparativo de pluviómetros
 */
function renderReportPluChart(labels, data, gridColor, textColor) {
    const ctx = document.getElementById('report-pluviometros-chart');
    if (!ctx) return;
    
    if (reportPluChart) {
        reportPluChart.destroy();
    }
    
    reportPluChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Lluvia Acumulada (mm)',
                data: data,
                backgroundColor: 'rgba(16, 185, 129, 0.65)',
                borderColor: '#10b981',
                borderWidth: 1.5,
                borderRadius: 6,
                hoverBackgroundColor: 'rgba(16, 185, 129, 0.85)'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return ` ${context.parsed.y.toFixed(1)} mm`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    grid: { color: gridColor },
                    ticks: { color: textColor, font: { size: 9.5 } }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: textColor, font: { size: 9.5 } }
                }
            }
        }
    });
}

/**
 * Renderiza el gráfico de líneas de evolución mensual comparada
 */
function renderReportMonthlyLineChart(pluNames, pluviometrosMap, gridColor, textColor) {
    const ctx = document.getElementById('report-mensual-line-chart');
    if (!ctx) return;
    
    if (reportMonthlyChart) {
        reportMonthlyChart.destroy();
    }
    
    const datasets = pluNames.map((name, idx) => {
        const color = CHART_PALETTE[idx % CHART_PALETTE.length];
        return {
            label: name,
            data: pluviometrosMap[name].monthly,
            borderColor: color,
            backgroundColor: color + '1A',
            borderWidth: 2.5,
            pointBackgroundColor: color,
            pointRadius: 3.5,
            tension: 0.35,
            fill: false
        };
    });
    
    reportMonthlyChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
            datasets: datasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: textColor, boxWidth: 12, font: { size: 9.5 } }
                },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    callbacks: {
                        label: function(context) {
                            return ` ${context.dataset.label}: ${context.parsed.y.toFixed(1)} mm`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    grid: { color: gridColor },
                    ticks: { color: textColor, font: { size: 9.5 } }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: textColor, font: { size: 9.5 } }
                }
            }
        }
    });
}

/**
 * Renderiza el gráfico de dona de distribución de intensidad de lluvia
 */
function renderReportDonutChart(data, textColor) {
    const ctx = document.getElementById('report-rangos-donut-chart');
    if (!ctx) return;
    
    if (reportDonutChart) {
        reportDonutChart.destroy();
    }
    
    const total = data.reduce((a, b) => a + b, 0);
    
    reportDonutChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Llovizna (< 5 mm)', 'Moderada (5 - 20 mm)', 'Fuerte (> 20 mm)'],
            datasets: [{
                data: data,
                backgroundColor: [
                    'rgba(14, 165, 233, 0.7)',  // Sky
                    'rgba(245, 158, 11, 0.7)',  // Amber
                    'rgba(239, 68, 68, 0.7)'    // Red
                ],
                borderColor: [
                    '#0ea5e9',
                    '#f59e0b',
                    '#ef4444'
                ],
                borderWidth: 1.5,
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: textColor, boxWidth: 12, font: { size: 13} }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const val = context.parsed;
                            const pct = total > 0 ? ((val / total) * 100).toFixed(1) : '0.0';
                            return ` ${context.label}: ${val} ${val === 1 ? 'evento' : 'eventos'} (${pct}%)`;
                        }
                    }
                }
            },
            cutout: '65%'
        }
    });
}


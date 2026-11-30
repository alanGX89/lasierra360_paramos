// VARIABLES GLOBALES
let lotesSeleccionadosArray = [];
let lotesConHectareasSeleccionados = []; // Nuevo: guardar objetos {lote, hectareas}
let productosCounter = 0;
let firmaRecepcionPad = null;
let firmaOperadorPad = null;

// Variables para guardar las firmas y evitar que se borren
let firmaRecepcionGuardada = null;
let firmaOperadorGuardada = null;

// Variables para selección múltiple mejorada
let isSelecting = false;
let selectionMode = null; // 'select' o 'deselect'
let touchTimer = null;
let lotesDisponiblesActuales = []; // Almacenar lotes actualmente mostrados

// Variables para sistema multi-operador
let numeroOperadores = 1;
let operadoresConfig = [];
let lotesPorOperador = {}; // {operador1: [lotes], operador2: [lotes]}

// Variables para sistema de excepciones (sub-aplicaciones)
let excepcionesCounter = 0;
let excepciones = [];

// Variable para usuario actual
let usuarioActual = null;

// Variable para modo edicion
let ordenEditandoId = null;

// ==================== FUNCIONES DE AUTENTICACION ====================

// Verificar sesion al cargar
async function verificarSesion() {
    try {
        const response = await fetch('/api/session');
        const data = await response.json();

        if (!data.authenticated) {
            window.location.href = '/login';
            return false;
        }

        usuarioActual = data.user;
        document.getElementById('userName').textContent = `Usuario: ${data.user.nombreCompleto || data.user.username}`;

        // Si es usuario ERP, mostrar botón para volver
        const rolesERP = ['gerente', 'tecnico', 'encargado_agronomo', 'auxiliar_agronomo', 'administrativa', 'contador', 'sysadmin', 'tecnico_agronomo', 'administrador'];
        if (rolesERP.includes(data.user.rol)) {
            mostrarBotonVolverERP();
        }


        return true;
    } catch (error) {
        console.error('Error verificando sesion:', error);
        window.location.href = '/login';
        return false;
    }
}

// Mostrar botón para volver al ERP
function mostrarBotonVolverERP() {
    const userInfo = document.getElementById('userInfo');
    if (!userInfo) return;

    // Crear botón de volver al ERP
    const btnVolverERP = document.createElement('button');
    btnVolverERP.innerHTML = '<i class="fas fa-arrow-left"></i> Volver al ERP';
    btnVolverERP.style.cssText = 'background: #1565c0; color: white; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; font-size: 0.9rem; margin-right: 10px;';
    btnVolverERP.onclick = function() {
        window.location.href = '/erp';
    };

    // Insertar al inicio del userInfo
    userInfo.insertBefore(btnVolverERP, userInfo.firstChild);
}

// Cerrar sesion
async function cerrarSesion() {
    if (!confirm('¿Estas seguro de cerrar sesion?')) return;

    try {
        await fetch('/api/logout', { method: 'POST' });
        window.location.href = '/login';
    } catch (error) {
        console.error('Error cerrando sesion:', error);
        window.location.href = '/login';
    }
}

// Función auxiliar para obtener fecha en formato YYYY-MM-DD sin problemas de zona horaria
function obtenerFechaLocal(fecha) {
    const year = fecha.getFullYear();
    const month = String(fecha.getMonth() + 1).padStart(2, '0');
    const day = String(fecha.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// INICIALIZACIÓN
document.addEventListener('DOMContentLoaded', async function() {
    // Verificar sesion primero
    const autenticado = await verificarSesion();
    if (!autenticado) return;

    // Auto-llenar tecnico con usuario logueado
    if (usuarioActual) {
        const tecnicoInput = document.getElementById('tecnico');
        tecnicoInput.value = (usuarioActual.nombreCompleto || usuarioActual.username).toUpperCase();
    }

    // Establecer fecha y hora actual (inmutable por defecto)
    const ahora = new Date();
    const hoy = obtenerFechaLocal(ahora);
    const horaActual = ahora.toTimeString().slice(0, 5); // HH:MM

    document.getElementById('fechaOrden').value = hoy;
    document.getElementById('horaOrden').value = horaActual;
    document.getElementById('fechaEjecucion').value = hoy;

    // Seleccionar campaña automáticamente según el mes
    // Verano: Octubre - Marzo, Invierno: Abril - Septiembre
    const mes = ahora.getMonth(); // 0-11
    const campaniaAuto = (mes >= 9 || mes <= 2) ? 'VERANO' : 'INVIERNO';
    document.getElementById('campania').value = campaniaAuto;

    // Generar número de orden autoincremental
    generarNumeroOrden();

    // Calcular fecha culminación inicial
    calcularFechaCulminacion();

    // Inicializar canvas de firmas
    inicializarFirmas();

    // Agregar primer producto
    agregarProducto();

    // Cargar historial
    cargarHistorial();

    // Redimensionar canvas en resize
    window.addEventListener('resize', redimensionarCanvas);

    // Listener para recalcular fecha culminación
    document.getElementById('fechaEjecucion').addEventListener('change', calcularFechaCulminacion);
    document.getElementById('diasEstimados').addEventListener('change', calcularFechaCulminacion);

    // Inicializar configuración de operadores
    configurarOperadores();

    // Detectar modo edicion: ?editar=ID
    const urlParams = new URLSearchParams(window.location.search);
    const editarId = urlParams.get('editar');
    if (editarId) {
        await cargarOrdenParaEdicion(parseInt(editarId));
    }
});

// ==================== VALIDACION DE CAMPOS OBLIGATORIOS ====================

function validarCamposObligatorios() {
    const errores = [];

    // Campaña
    const campania = document.getElementById('campania').value;
    if (!campania) {
        errores.push('Campaña es obligatorio');
        document.getElementById('campania').classList.add('field-error');
    } else {
        document.getElementById('campania').classList.remove('field-error');
    }

    // Turno Recomendado (al menos uno seleccionado)
    const turnosSeleccionados = document.querySelectorAll('input[name="turnoRecomendado"]:checked');
    if (turnosSeleccionados.length === 0) {
        errores.push('Debe seleccionar al menos un Turno Recomendado');
    }

    // Lotes seleccionados
    if (lotesSeleccionadosArray.length === 0) {
        errores.push('Debe seleccionar al menos un Lote');
    }

    // Al menos un producto
    if (productosCounter === 0) {
        errores.push('Debe agregar al menos un Producto');
    }

    // Operador configurado
    const operador1 = document.getElementById('operador1');
    if (operador1 && !operador1.value) {
        errores.push('Debe seleccionar el Operador 1');
        operador1.classList.add('field-error');
    } else if (operador1) {
        operador1.classList.remove('field-error');
    }

    // Maquina configurada
    const maquina1 = document.getElementById('maquina1');
    if (maquina1 && !maquina1.value) {
        errores.push('Debe seleccionar la Máquina para Operador 1');
        maquina1.classList.add('field-error');
    } else if (maquina1) {
        maquina1.classList.remove('field-error');
    }

    // Mostrar panel de validación si hay errores
    const panelValidacion = document.getElementById('validacionPanel');
    const listaValidacion = document.getElementById('listaValidacion');

    if (errores.length > 0) {
        listaValidacion.innerHTML = errores.map(e => `<li>${e}</li>`).join('');
        panelValidacion.style.display = 'block';
        panelValidacion.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return false;
    } else {
        panelValidacion.style.display = 'none';
        return true;
    }
}

// TOGGLE OTRO HORARIO (Habilitar campo cuando selecciona OTRO en turno)
function toggleOtroHorario() {
    const otroCheckbox = document.querySelector('input[name="turnoRecomendado"][value="OTRO"]');
    const horarioInput = document.getElementById('horarioEspecifico');

    if (otroCheckbox && otroCheckbox.checked) {
        horarioInput.disabled = false;
        horarioInput.style.backgroundColor = '#fff';
        horarioInput.focus();
    } else {
        horarioInput.disabled = true;
        horarioInput.style.backgroundColor = '#f5f5f5';
        horarioInput.value = '';
    }
}

// TOGGLE OTRO BOQUILLA (Mostrar input cuando selecciona OTRO)
function toggleOtroBoquilla(operadorNum) {
    const select = document.getElementById(`boquilla${operadorNum}`);
    const otroInput = document.getElementById(`otroBoquilla${operadorNum}`);

    if (select && otroInput) {
        if (select.value === 'OTRO') {
            otroInput.style.display = 'block';
            otroInput.focus();
        } else {
            otroInput.style.display = 'none';
            otroInput.value = '';
        }
    }
}

// TOGGLE OTRO CAUDAL (Mostrar input cuando selecciona OTRO)
function toggleOtroCaudal(operadorNum) {
    const select = document.getElementById(`caudal${operadorNum}`);
    const otroInput = document.getElementById(`otroCaudal${operadorNum}`);

    if (select && otroInput) {
        if (select.value === 'OTRO') {
            otroInput.style.display = 'block';
            otroInput.focus();
        } else {
            otroInput.style.display = 'none';
            otroInput.value = '';
        }
    }
}

// TOGGLE OTRO BOQUILLA EXCEPCION
function toggleOtroBoquillaExc(excId) {
    const select = document.getElementById(`boquilla-excepcion-${excId}`);
    const otroInput = document.getElementById(`otroBoquilla-excepcion-${excId}`);

    if (select && otroInput) {
        if (select.value === 'OTRO') {
            otroInput.style.display = 'block';
            otroInput.focus();
        } else {
            otroInput.style.display = 'none';
            otroInput.value = '';
        }
    }
}

// TOGGLE OTRO CAUDAL EXCEPCION
function toggleOtroCaudalExc(excId) {
    const select = document.getElementById(`caudal-excepcion-${excId}`);
    const otroInput = document.getElementById(`otroCaudal-excepcion-${excId}`);

    if (select && otroInput) {
        if (select.value === 'OTRO') {
            otroInput.style.display = 'block';
            otroInput.focus();
        } else {
            otroInput.style.display = 'none';
            otroInput.value = '';
        }
    }
}

// Funcion auxiliar para obtener valor de boquilla (select o input otro)
function obtenerValorBoquilla(operadorNum) {
    const select = document.getElementById(`boquilla${operadorNum}`);
    const otroInput = document.getElementById(`otroBoquilla${operadorNum}`);

    if (select && select.value === 'OTRO' && otroInput) {
        return otroInput.value || '';
    }
    return select ? select.value : '';
}

// Funcion auxiliar para obtener valor de caudal (select o input otro)
function obtenerValorCaudal(operadorNum) {
    const select = document.getElementById(`caudal${operadorNum}`);
    const otroInput = document.getElementById(`otroCaudal${operadorNum}`);

    if (select && select.value === 'OTRO' && otroInput) {
        return otroInput.value || '';
    }
    return select ? select.value : '';
}

// GENERAR NÚMERO DE ORDEN AUTOINCREMENTAL CON CAMPAÑA Y AÑO
// NOTA: Esta función solo muestra el próximo número, NO incrementa el contador
// El contador se incrementa solo al guardar la orden en el servidor
async function generarNumeroOrden() {
    const campania = document.getElementById('campania').value;

    // Si no hay campaña seleccionada, mostrar placeholder
    if (!campania) {
        document.getElementById('numeroOrden').value = 'Seleccione campania primero';
        return null;
    }

    // Obtener el año de la fecha de orden
    const fechaOrden = document.getElementById('fechaOrden').value;
    const anio = new Date(fechaOrden).getFullYear();

    try {
        const response = await fetch(`/api/ordenes/proximo-numero?campania=${campania}&anio=${anio}`);
        const data = await response.json();

        if (response.ok) {
            document.getElementById('numeroOrden').value = data.numeroOrden;
            return data.numeroOrden;
        } else {
            console.error('Error obteniendo numero de orden:', data.error);
            // Fallback local si falla la API
            return generarNumeroOrdenLocal();
        }
    } catch (error) {
        console.error('Error de conexion:', error);
        // Fallback local si no hay conexion
        return generarNumeroOrdenLocal();
    }
}

// Fallback local para generar numero de orden si no hay conexion
function generarNumeroOrdenLocal() {
    const campania = document.getElementById('campania').value;
    const fechaOrden = document.getElementById('fechaOrden').value;
    const anio = new Date(fechaOrden).getFullYear();
    const anioActual = anio.toString().slice(-2);
    const anioSiguiente = (anio + 1).toString().slice(-2);
    const prefijoCampania = campania === 'VERANO' ? 'VER' : 'INV';

    // Formato: VER25/26 para VERANO, INV26 para INVIERNO
    const prefijoCompleto = campania === 'VERANO'
        ? `${prefijoCampania}${anioActual}/${anioSiguiente}`
        : `${prefijoCampania}${anioActual}`;

    // Usar timestamp como numero temporal
    const numeroTemp = Date.now().toString().slice(-3);
    const numeroOrden = `${prefijoCompleto}-OA-${numeroTemp}`;
    document.getElementById('numeroOrden').value = numeroOrden;
    return numeroOrden;
}

// Función para incrementar el contador al guardar la orden
// NOTA: El servidor se encarga de incrementar el contador automaticamente
function incrementarContadorOrden() {
    // Ya no es necesario - el servidor incrementa el contador al guardar
    console.log('Contador incrementado en el servidor');
}

// CALCULAR FECHA DE CULMINACIÓN AUTOMÁTICAMENTE
function calcularFechaCulminacion() {
    const fechaEjecucion = document.getElementById('fechaEjecucion').value;
    const diasEstimados = parseInt(document.getElementById('diasEstimados').value) || 1;

    if (fechaEjecucion) {
        const fecha = new Date(fechaEjecucion + 'T00:00:00');
        fecha.setDate(fecha.getDate() + diasEstimados - 1); // -1 porque el día de inicio cuenta

        // Guardar en formato ISO (YYYY-MM-DD) para PostgreSQL
        const fechaCulminacion = fecha.toISOString().split('T')[0];
        document.getElementById('fechaCulminacion').value = fechaCulminacion;
    }
}

// === SISTEMA MULTI-OPERADOR ===

function configurarOperadores() {
    numeroOperadores = parseInt(document.getElementById('numeroOperadores').value);
    const container = document.getElementById('configuracionOperadores');

    // Opciones de máquinas (incluye DRON)
    const maquinasOptions = `
        <option value="">Seleccionar...</option>
        <option value="DRON">DRON</option>
        <option value="STARA">STARA</option>
        <option value="JACTO">JACTO</option>
    `;

    // Opciones de tipo de tanque
    const tipoTanqueOptions = `
        <option value="">Seleccionar...</option>
        <option value="LIQUIDO">LIQUIDO</option>
        <option value="SOLIDO">SOLIDO</option>
    `;

    if (numeroOperadores === 1) {
        // Un solo operador - interfaz reorganizada
        container.innerHTML = `
            <div style="background: linear-gradient(to right, #e8f5e9, #ffffff); padding: 16px; border-radius: 10px; border: 2px solid var(--border-color); margin-bottom: 16px;">
                <h3 style="color: var(--primary-dark); margin-bottom: 14px; font-size: 1.1rem;">
                    👤 Configuración del Operador
                </h3>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px;">
                    <div class="form-group">
                        <label>Operador <span class="required-indicator">*</span></label>
                        <select id="operador1" required>
                            <option value="">Seleccionar...</option>
                            ${OPERADORES.map(op => `<option value="${op}">${op}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Máquina <span class="required-indicator">*</span></label>
                        <select id="maquina1" required onchange="actualizarBoquillaPorMaquina(1)">
                            ${maquinasOptions}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Tipo de Tanque <span class="required-indicator">*</span></label>
                        <select id="tipoTanque1" required onchange="actualizarCaudalPorTipoTanque(1)">
                            ${tipoTanqueOptions}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Boquilla</label>
                        <select id="boquilla1" onchange="toggleOtroBoquilla(1)">
                            <option value="">Seleccionar...</option>
                            <option value="0.1">0.1</option>
                            <option value="0.15">0.15</option>
                            <option value="0.2">0.2</option>
                            <option value="OTRO">OTRO</option>
                        </select>
                        <input type="text" id="otroBoquilla1" placeholder="Especificar..." style="display: none; margin-top: 6px;">
                    </div>
                    <div class="form-group">
                        <label id="labelCaudal1">Caudal</label>
                        <select id="caudal1" onchange="toggleOtroCaudal(1)">
                            <option value="">Primero seleccione Tipo de Tanque</option>
                        </select>
                        <input type="text" id="otroCaudal1" placeholder="Especificar..." style="display: none; margin-top: 6px;">
                    </div>
                </div>
            </div>
        `;

        operadoresConfig = [{id: 1, operador: '', maquina: '', boquilla: '', caudal: '', tipoTanque: ''}];
        lotesPorOperador = {};

    } else {
        // Dos operadores - interfaz reorganizada
        container.innerHTML = `
            <div style="background: linear-gradient(to right, #e8f5e9, #ffffff); padding: 16px; border-radius: 10px; border: 2px solid var(--border-color); margin-bottom: 16px;">
                <h3 style="color: var(--primary-dark); margin-bottom: 14px; font-size: 1.1rem;">
                    👥 Operador 1
                </h3>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px;">
                    <div class="form-group">
                        <label>Nombre <span class="required-indicator">*</span></label>
                        <select id="operador1" onchange="actualizarOpcionesOperador2()" required>
                            <option value="">Seleccionar...</option>
                            ${OPERADORES.map(op => `<option value="${op}">${op}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Máquina <span class="required-indicator">*</span></label>
                        <select id="maquina1" required onchange="actualizarBoquillaPorMaquina(1)">
                            ${maquinasOptions}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Tipo de Tanque <span class="required-indicator">*</span></label>
                        <select id="tipoTanque1" required onchange="actualizarCaudalPorTipoTanque(1)">
                            ${tipoTanqueOptions}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Boquilla</label>
                        <select id="boquilla1" onchange="toggleOtroBoquilla(1)">
                            <option value="">Seleccionar...</option>
                            <option value="0.1">0.1</option>
                            <option value="0.15">0.15</option>
                            <option value="0.2">0.2</option>
                            <option value="OTRO">OTRO</option>
                        </select>
                        <input type="text" id="otroBoquilla1" placeholder="Especificar..." style="display: none; margin-top: 6px;">
                    </div>
                    <div class="form-group">
                        <label id="labelCaudal1">Caudal</label>
                        <select id="caudal1" onchange="toggleOtroCaudal(1)">
                            <option value="">Primero seleccione Tipo de Tanque</option>
                        </select>
                        <input type="text" id="otroCaudal1" placeholder="Especificar..." style="display: none; margin-top: 6px;">
                    </div>
                </div>
                <div class="form-group" style="margin-top: 12px;">
                    <label>Lotes Asignados al Operador 1</label>
                    <div id="lotesOperador1" class="selected-lotes" style="min-height: 60px;">
                        <p class="text-muted">Primero selecciona lotes en la sección "Selección de Lotes"</p>
                    </div>
                </div>
            </div>

            <div style="background: linear-gradient(to right, #fff3e0, #ffffff); padding: 16px; border-radius: 10px; border: 2px solid #ffcc80; margin-bottom: 16px;">
                <h3 style="color: #f57c00; margin-bottom: 14px; font-size: 1.1rem;">
                    👥 Operador 2
                </h3>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px;">
                    <div class="form-group">
                        <label>Nombre <span class="required-indicator">*</span></label>
                        <select id="operador2" required>
                            <option value="">Seleccionar...</option>
                            ${OPERADORES.map(op => `<option value="${op}">${op}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Máquina <span class="required-indicator">*</span></label>
                        <select id="maquina2" required onchange="actualizarBoquillaPorMaquina(2)">
                            ${maquinasOptions}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Tipo de Tanque <span class="required-indicator">*</span></label>
                        <select id="tipoTanque2" required onchange="actualizarCaudalPorTipoTanque(2)">
                            ${tipoTanqueOptions}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Boquilla</label>
                        <select id="boquilla2" onchange="toggleOtroBoquilla(2)">
                            <option value="">Seleccionar...</option>
                            <option value="0.1">0.1</option>
                            <option value="0.15">0.15</option>
                            <option value="0.2">0.2</option>
                            <option value="OTRO">OTRO</option>
                        </select>
                        <input type="text" id="otroBoquilla2" placeholder="Especificar..." style="display: none; margin-top: 6px;">
                    </div>
                    <div class="form-group">
                        <label id="labelCaudal2">Caudal</label>
                        <select id="caudal2" onchange="toggleOtroCaudal(2)">
                            <option value="">Primero seleccione Tipo de Tanque</option>
                        </select>
                        <input type="text" id="otroCaudal2" placeholder="Especificar..." style="display: none; margin-top: 6px;">
                    </div>
                </div>
                <div class="form-group" style="margin-top: 12px;">
                    <label>Lotes Asignados al Operador 2</label>
                    <div id="lotesOperador2" class="selected-lotes" style="min-height: 60px;">
                        <p class="text-muted">Primero selecciona lotes en la sección "Selección de Lotes"</p>
                    </div>
                </div>
            </div>

            <div style="background: #e3f2fd; padding: 12px; border-radius: 8px; border-left: 4px solid #2196f3; margin-bottom: 12px;">
                <p style="margin: 0; color: #1565c0; font-size: 0.9rem;">
                    💡 <strong>Instrucciones:</strong> Selecciona los lotes abajo, luego haz clic en los botones "Asignar a Operador" para distribuir los lotes entre los operadores.
                </p>
            </div>
        `;

        operadoresConfig = [
            {id: 1, operador: '', maquina: '', tipoTanque: ''},
            {id: 2, operador: '', maquina: '', tipoTanque: ''}
        ];
        lotesPorOperador = {operador1: [], operador2: []};
    }

    // Mostrar/ocultar botones de asignar lotes
    const botonesAsignar = document.getElementById('botonesAsignarLotes');
    if (botonesAsignar) {
        botonesAsignar.style.display = numeroOperadores === 2 ? 'block' : 'none';
    }

    // Actualizar interfaz de productos
    actualizarCamposOperadorEnProductos();
}

// Actualiza la boquilla segun la maquina seleccionada
function actualizarBoquillaPorMaquina(operadorNum) {
    const maquinaSelect = document.getElementById(`maquina${operadorNum}`);
    const boquillaSelect = document.getElementById(`boquilla${operadorNum}`);
    const otroBoquilla = document.getElementById(`otroBoquilla${operadorNum}`);

    if (!maquinaSelect || !boquillaSelect) return;

    const maquina = maquinaSelect.value;

    if (maquina === 'DRON') {
        // DRON tiene boquilla regulable (no editable)
        boquillaSelect.innerHTML = '<option value="REGULABLE" selected>REGULABLE</option>';
        boquillaSelect.disabled = true;
        boquillaSelect.style.backgroundColor = '#e0e0e0';
        boquillaSelect.style.cursor = 'not-allowed';
        if (otroBoquilla) otroBoquilla.style.display = 'none';
    } else {
        // Otras maquinas tienen opciones normales
        boquillaSelect.innerHTML = `
            <option value="">Seleccionar...</option>
            <option value="0.1">0.1</option>
            <option value="0.15">0.15</option>
            <option value="0.2">0.2</option>
            <option value="OTRO">OTRO</option>
        `;
        boquillaSelect.disabled = false;
        boquillaSelect.style.backgroundColor = '';
        boquillaSelect.style.cursor = '';
    }
}

// Actualiza las opciones de caudal segun el tipo de tanque
function actualizarCaudalPorTipoTanque(operadorNum) {
    const tipoTanqueSelect = document.getElementById(`tipoTanque${operadorNum}`);
    const caudalSelect = document.getElementById(`caudal${operadorNum}`);
    const labelCaudal = document.getElementById(`labelCaudal${operadorNum}`);
    const otroCaudal = document.getElementById(`otroCaudal${operadorNum}`);

    if (!tipoTanqueSelect || !caudalSelect) return;

    const tipoTanque = tipoTanqueSelect.value;

    if (tipoTanque === 'LIQUIDO') {
        // Caudal en LT/HA para liquidos
        if (labelCaudal) labelCaudal.textContent = 'Caudal (LT/HA)';
        caudalSelect.innerHTML = `
            <option value="">Seleccionar...</option>
            <option value="10">10 LT/HA</option>
            <option value="15">15 LT/HA</option>
            <option value="20">20 LT/HA</option>
            <option value="30">30 LT/HA</option>
            <option value="40">40 LT/HA</option>
            <option value="50">50 LT/HA</option>
            <option value="60">60 LT/HA</option>
            <option value="OTRO">OTRO</option>
        `;
        if (otroCaudal) otroCaudal.placeholder = 'Especificar LT/HA...';
    } else if (tipoTanque === 'SOLIDO') {
        // Caudal en KG/HA para solidos
        if (labelCaudal) labelCaudal.textContent = 'Caudal (KG/HA)';
        caudalSelect.innerHTML = `
            <option value="">Seleccionar...</option>
            <option value="5">5 KG/HA</option>
            <option value="10">10 KG/HA</option>
            <option value="15">15 KG/HA</option>
            <option value="20">20 KG/HA</option>
            <option value="25">25 KG/HA</option>
            <option value="30">30 KG/HA</option>
            <option value="OTRO">OTRO</option>
        `;
        if (otroCaudal) otroCaudal.placeholder = 'Especificar KG/HA...';
    } else {
        // Sin seleccion
        if (labelCaudal) labelCaudal.textContent = 'Caudal';
        caudalSelect.innerHTML = '<option value="">Primero seleccione Tipo de Tanque</option>';
    }

    // Ocultar el campo "otro" cuando cambia el tipo
    if (otroCaudal) otroCaudal.style.display = 'none';
}

function actualizarOpcionesOperador2() {
    const operador1 = document.getElementById('operador1').value;
    const operador2Select = document.getElementById('operador2');

    if (!operador2Select) return;

    const valorActual = operador2Select.value;
    operador2Select.innerHTML = '<option value="">Seleccionar...</option>';

    OPERADORES.forEach(op => {
        if (op !== operador1) {
            operador2Select.innerHTML += `<option value="${op}" ${op === valorActual ? 'selected' : ''}>${op}</option>`;
        }
    });
}

function asignarLotesAOperador(operadorNum) {
    if (lotesSeleccionadosArray.length === 0) {
        alert('No hay lotes seleccionados para asignar');
        return;
    }

    const key = `operador${operadorNum}`;

    // Agregar lotes al operador
    lotesConHectareasSeleccionados.forEach(loteObj => {
        if (!lotesPorOperador[key]) {
            lotesPorOperador[key] = [];
        }

        // Evitar duplicados
        if (!lotesPorOperador[key].find(l => l.lote === loteObj.lote)) {
            lotesPorOperador[key].push(loteObj);
        }
    });

    // Limpiar selección actual
    lotesSeleccionadosArray = [];
    lotesConHectareasSeleccionados = [];
    actualizarLotesSeleccionados();

    // Actualizar UI de lotes disponibles
    document.querySelectorAll('.lote-chip').forEach(chip => {
        chip.classList.remove('selected');
    });

    // Actualizar vista de lotes asignados
    actualizarLotesAsignados();

    alert(`Lotes asignados al Operador ${operadorNum}`);
}

function actualizarLotesAsignados() {
    // Actualizar Operador 1
    const container1 = document.getElementById('lotesOperador1');
    if (container1) {
        const lotes1 = lotesPorOperador.operador1 || [];
        if (lotes1.length === 0) {
            container1.innerHTML = '<p class="text-muted">No hay lotes asignados</p>';
        } else {
            const areaTotal1 = lotes1.reduce((sum, l) => sum + l.hectareas, 0);
            container1.innerHTML = `
                <div style="margin-bottom: 8px; font-weight: 600; color: var(--success-color);">
                    Total: ${areaTotal1.toFixed(2)} ha
                </div>
                ${lotes1.map(l => `
                    <span class="selected-chip">
                        ${l.lote} (${l.hectareas} ha)
                        <span class="remove" onclick="removerLoteDeOperador(1, '${l.lote}')">×</span>
                    </span>
                `).join('')}
            `;
        }
    }

    // Actualizar Operador 2
    const container2 = document.getElementById('lotesOperador2');
    if (container2) {
        const lotes2 = lotesPorOperador.operador2 || [];
        if (lotes2.length === 0) {
            container2.innerHTML = '<p class="text-muted">No hay lotes asignados</p>';
        } else {
            const areaTotal2 = lotes2.reduce((sum, l) => sum + l.hectareas, 0);
            container2.innerHTML = `
                <div style="margin-bottom: 8px; font-weight: 600; color: #f57c00;">
                    Total: ${areaTotal2.toFixed(2)} ha
                </div>
                ${lotes2.map(l => `
                    <span class="selected-chip" style="background-color: #ff9800;">
                        ${l.lote} (${l.hectareas} ha)
                        <span class="remove" onclick="removerLoteDeOperador(2, '${l.lote}')">×</span>
                    </span>
                `).join('')}
            `;
        }
    }

    // Actualizar área total general
    calcularAreaTotal();
}

function removerLoteDeOperador(operadorNum, lote) {
    const key = `operador${operadorNum}`;
    lotesPorOperador[key] = lotesPorOperador[key].filter(l => l.lote !== lote);
    actualizarLotesAsignados();
}

function actualizarCamposOperadorEnProductos() {
    // Esta función actualiza los productos existentes cuando cambia el número de operadores
    // Se llamará cada vez que se cambie el selector de operadores
    const productos = document.querySelectorAll('.producto-item');
    productos.forEach((producto, index) => {
        const id = index + 1;
        if (document.getElementById(`producto-select-${id}`)) {
            // Re-renderizar el producto con los nuevos campos
            const productoActual = document.getElementById(`producto-select-${id}`).value;
            if (productoActual) {
                // Guardar datos actuales y re-crear
                setTimeout(() => cargarDetallesProducto(id), 100);
            }
        }
    });
}

// TABS
function showTab(tabName, element) {
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });

    document.getElementById(tabName).classList.add('active');
    if (element) {
        element.classList.add('active');
    }

    if (tabName === 'historial') {
        cargarHistorial();
    }

    if (tabName === 'ordenes-creadas') {
        cargarOrdenesCreadas();
    }
}

// === CARGAR ORDENES CREADAS (NUEVA PESTAÑA) ===
async function cargarOrdenesCreadas() {
    const resumenContainer = document.getElementById('resumenOrdenesContainer');
    const listaContainer = document.getElementById('listaOrdenesContainer');

    resumenContainer.innerHTML = '<p style="color: rgba(255,255,255,0.7);">Cargando...</p>';
    listaContainer.innerHTML = '<p class="text-muted">Cargando ordenes...</p>';

    let ordenes = [];

    try {
        const response = await fetch('/api/ordenes');
        if (response.ok) {
            ordenes = await response.json();
        } else {
            resumenContainer.innerHTML = '<p style="color: #ff8a80;">Error al cargar ordenes</p>';
            listaContainer.innerHTML = '<p class="text-muted">Error al cargar ordenes del servidor</p>';
            return;
        }
    } catch (error) {
        console.error('Error:', error);
        resumenContainer.innerHTML = '<p style="color: #ff8a80;">Error de conexion</p>';
        listaContainer.innerHTML = '<p class="text-muted">Error de conexion con el servidor</p>';
        return;
    }

    if (ordenes.length === 0) {
        resumenContainer.innerHTML = '<p style="color: rgba(255,255,255,0.7);">No hay ordenes creadas</p>';
        listaContainer.innerHTML = '<p class="text-muted">No hay ordenes guardadas. Crea una orden primero.</p>';
        return;
    }

    // === CALCULAR ESTADISTICAS ===
    const totalOrdenes = ordenes.length;
    const ordenesVerano = ordenes.filter(o => o.campania === 'VERANO').length;
    const ordenesInvierno = ordenes.filter(o => o.campania === 'INVIERNO').length;

    let areaVerano = 0, areaInvierno = 0;
    ordenes.forEach(o => {
        const area = parseFloat(o.area_total) || 0;
        if (o.campania === 'VERANO') areaVerano += area;
        else if (o.campania === 'INVIERNO') areaInvierno += area;
    });

    // Contar productos
    const productosCount = {};
    ordenes.forEach(o => {
        if (o.productos && Array.isArray(o.productos)) {
            o.productos.forEach(p => {
                const nombre = p.nombre || p.nombre_producto || 'Sin nombre';
                productosCount[nombre] = (productosCount[nombre] || 0) + 1;
            });
        }
    });
    const topProductos = Object.entries(productosCount).sort((a, b) => b[1] - a[1]).slice(0, 5);

    // Contar tecnicos
    const tecnicosCount = {};
    ordenes.forEach(o => {
        const tec = o.tecnico || 'Sin asignar';
        tecnicosCount[tec] = (tecnicosCount[tec] || 0) + 1;
    });

    // === MOSTRAR RESUMEN ===
    resumenContainer.innerHTML = `
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; margin-bottom: 20px;">
            <div style="background: linear-gradient(135deg, #ff9800, #f57c00); padding: 20px; border-radius: 12px; text-align: center;">
                <div style="font-size: 2.5rem; font-weight: bold;">${ordenesVerano}</div>
                <div style="font-size: 1rem;">☀️ VERANO</div>
                <div style="font-size: 0.9rem; opacity: 0.9; margin-top: 4px;">${areaVerano.toFixed(2)} ha</div>
            </div>
            <div style="background: linear-gradient(135deg, #2196f3, #1976d2); padding: 20px; border-radius: 12px; text-align: center;">
                <div style="font-size: 2.5rem; font-weight: bold;">${ordenesInvierno}</div>
                <div style="font-size: 1rem;">❄️ INVIERNO</div>
                <div style="font-size: 0.9rem; opacity: 0.9; margin-top: 4px;">${areaInvierno.toFixed(2)} ha</div>
            </div>
            <div style="background: linear-gradient(135deg, #2e7d32, #1a472a); padding: 20px; border-radius: 12px; text-align: center;">
                <div style="font-size: 2.5rem; font-weight: bold;">${totalOrdenes}</div>
                <div style="font-size: 1rem;">📋 TOTAL ORDENES</div>
                <div style="font-size: 0.9rem; opacity: 0.9; margin-top: 4px;">${(areaVerano + areaInvierno).toFixed(2)} ha total</div>
            </div>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
            <div style="background: rgba(255,255,255,0.1); padding: 16px; border-radius: 10px;">
                <div style="font-weight: 600; margin-bottom: 10px;">🧪 Top 5 Productos:</div>
                ${topProductos.length > 0 ? topProductos.map((p, i) => `
                    <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid rgba(255,255,255,0.1);">
                        <span>${i + 1}. ${p[0]}</span>
                        <span style="background: rgba(255,255,255,0.2); padding: 2px 10px; border-radius: 10px;">${p[1]}</span>
                    </div>
                `).join('') : '<div style="opacity: 0.7;">Sin productos</div>'}
            </div>
            <div style="background: rgba(255,255,255,0.1); padding: 16px; border-radius: 10px;">
                <div style="font-weight: 600; margin-bottom: 10px;">👨‍🔬 Ordenes por Tecnico:</div>
                ${Object.entries(tecnicosCount).map(([tec, count]) => `
                    <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid rgba(255,255,255,0.1);">
                        <span>${tec}</span>
                        <span style="background: rgba(255,255,255,0.2); padding: 2px 10px; border-radius: 10px;">${count}</span>
                    </div>
                `).join('')}
            </div>
        </div>
    `;

    // === MOSTRAR LISTA DE ORDENES ===
    listaContainer.innerHTML = '';

    ordenes.forEach((orden, index) => {
        const areaTotal = parseFloat(orden.area_total) || 0;
        const productosNombres = orden.productos && orden.productos.length > 0
            ? orden.productos.map(p => p.nombre || p.nombre_producto).join(', ')
            : 'Sin productos';
        const cantidadLotes = orden.lote ? orden.lote.split(',').filter(l => l.trim()).length : 0;

        const item = document.createElement('div');
        item.style.cssText = 'background: white; border-radius: 12px; margin-bottom: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1); border-left: 5px solid var(--primary-color);';

        item.innerHTML = `
            <div style="background: linear-gradient(135deg, #2e7d32, #1a472a); color: white; padding: 14px 18px;">
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
                    <div>
                        <div style="font-size: 1.2rem; font-weight: 700;">${orden.numero_orden || 'Sin numero'}</div>
                        <div style="display: flex; gap: 8px; margin-top: 6px; font-size: 0.85rem;">
                            <span style="background: rgba(255,255,255,0.25); padding: 3px 10px; border-radius: 12px;">${orden.campania || 'N/A'}</span>
                            <span style="background: rgba(255,255,255,0.25); padding: 3px 10px; border-radius: 12px;">📅 ${orden.fecha_orden || 'N/A'}</span>
                        </div>
                    </div>
                    <div style="text-align: right;">
                        <div style="font-size: 1.3rem; font-weight: 700;">${areaTotal.toFixed(2)} ha</div>
                        <div style="font-size: 0.85rem; opacity: 0.9;">${cantidadLotes} lote(s)</div>
                    </div>
                </div>
            </div>
            <div style="padding: 14px 18px;">
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; font-size: 0.9rem; color: #333;">
                    <div><strong>👨‍🔬 Tecnico:</strong> ${orden.tecnico || 'N/A'}</div>
                    <div><strong>✅ Autoriza:</strong> ${orden.autoriza || 'RICARDO'}</div>
                    <div><strong>🎯 Turno:</strong> ${orden.turno_recomendado || 'N/A'}</div>
                    <div><strong>📅 Ejecucion:</strong> ${orden.fecha_ejecucion || 'N/A'}</div>
                </div>
                <div style="margin-top: 10px; padding: 10px; background: #f5f5f5; border-radius: 6px; font-size: 0.9rem;">
                    <strong>🗺️ Lotes:</strong> ${orden.lote || 'N/A'}
                </div>
                <div style="margin-top: 8px; padding: 10px; background: #e8f5e9; border-radius: 6px; font-size: 0.9rem;">
                    <strong>📦 Productos:</strong> ${productosNombres}
                </div>
            </div>
            <div style="background: #f5f5f5; padding: 10px 18px; display: flex; gap: 8px; flex-wrap: wrap;">
                <button class="btn-success" onclick="exportarOrdenPDFById(${orden.id})" style="padding: 6px 14px; font-size: 0.85rem;">PDF</button>
                <button class="btn-success" onclick="exportarOrdenExcelById(${orden.id})" style="padding: 6px 14px; font-size: 0.85rem;">Excel</button>
                <button class="btn-danger" onclick="eliminarOrden(${orden.id})" style="padding: 6px 14px; font-size: 0.85rem;">Eliminar</button>
            </div>
        `;

        listaContainer.appendChild(item);
    });
}

// FILTRAR LOTES POR BLOQUE CON HECTÁREAS
// FUNCIÓN PARA ORDENAR LOTES (A1N, A2N, A3N, ..., A10N, A11N, etc.)
function ordenarLotes(lotes) {
    return lotes.sort((a, b) => {
        // Extraer partes del nombre del lote: letra(s) + número + sufijo
        const regex = /^([A-Z]+)(\d+)([A-Z]*)$/i;
        const matchA = a.lote.match(regex);
        const matchB = b.lote.match(regex);

        if (matchA && matchB) {
            // Comparar letra del bloque primero
            if (matchA[1] !== matchB[1]) {
                return matchA[1].localeCompare(matchB[1]);
            }
            // Luego comparar número (como número, no string)
            const numA = parseInt(matchA[2]);
            const numB = parseInt(matchB[2]);
            if (numA !== numB) {
                return numA - numB;
            }
            // Finalmente comparar sufijo
            return (matchA[3] || '').localeCompare(matchB[3] || '');
        }
        // Fallback a comparación de strings
        return a.lote.localeCompare(b.lote);
    });
}

function filtrarLotes() {
    const checkboxes = document.querySelectorAll('.checkbox-group input[type="checkbox"]');
    const bloquesSeleccionados = Array.from(checkboxes)
        .filter(cb => cb.checked)
        .map(cb => cb.value);

    const lotesContainer = document.getElementById('lotesDisponibles');
    const botonesSeleccion = document.getElementById('botonesSeleccion');

    if (bloquesSeleccionados.length === 0) {
        lotesContainer.innerHTML = '<p class="text-muted">Selecciona al menos un bloque para ver los lotes disponibles</p>';
        botonesSeleccion.style.display = 'none';
        lotesDisponiblesActuales = [];
        return;
    }

    // Mostrar botones de selección rápida
    botonesSeleccion.style.display = 'block';

    lotesContainer.innerHTML = '';
    lotesDisponiblesActuales = [];

    // Recolectar todos los lotes de los bloques seleccionados
    let todosLosLotes = [];
    bloquesSeleccionados.forEach(bloque => {
        const lotesDelBloque = LOTES_CON_HECTAREAS[bloque] || [];
        todosLosLotes = todosLosLotes.concat(lotesDelBloque);
    });

    // Ordenar lotes correctamente (A1N, A2N, A3N, ..., A10N, etc.)
    todosLosLotes = ordenarLotes(todosLosLotes);

    todosLosLotes.forEach(loteObj => {
        lotesDisponiblesActuales.push(loteObj);

        const chip = document.createElement('div');
        chip.className = 'lote-chip';
        chip.setAttribute('data-lote', loteObj.lote);
        chip.innerHTML = `${loteObj.lote} <small style="opacity: 0.8;">(${loteObj.hectareas} ha)</small>`;

        // Click normal
        chip.onclick = (e) => toggleLoteConModificador(loteObj, chip, e);

        // Touch events para selección sostenida
        chip.addEventListener('touchstart', (e) => handleTouchStart(e, loteObj, chip));
        chip.addEventListener('touchmove', handleTouchMove);
        chip.addEventListener('touchend', handleTouchEnd);

        // Mouse events para arrastrar (desktop)
        chip.addEventListener('mousedown', (e) => handleMouseDown(e, loteObj, chip));
        chip.addEventListener('mouseenter', (e) => handleMouseEnter(e, loteObj, chip));
        chip.addEventListener('mouseup', handleMouseUp);

        if (lotesSeleccionadosArray.includes(loteObj.lote)) {
            chip.classList.add('selected');
        }

        lotesContainer.appendChild(chip);
    });

    // Eventos globales para detener selección
    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('touchend', handleTouchEnd);
}

// TOGGLE SELECCIÓN DE LOTE CON HECTÁREAS
function toggleLote(loteObj, chip) {
    const index = lotesSeleccionadosArray.indexOf(loteObj.lote);

    if (index > -1) {
        // Remover
        lotesSeleccionadosArray.splice(index, 1);
        lotesConHectareasSeleccionados = lotesConHectareasSeleccionados.filter(l => l.lote !== loteObj.lote);
        chip.classList.remove('selected');
    } else {
        // Agregar
        lotesSeleccionadosArray.push(loteObj.lote);
        lotesConHectareasSeleccionados.push(loteObj);
        chip.classList.add('selected');
    }

    actualizarLotesSeleccionados();
    calcularAreaTotal();
}

// TOGGLE CON MODIFICADOR (Ctrl/Cmd para selección múltiple)
function toggleLoteConModificador(loteObj, chip, event) {
    // Si está en modo de selección arrastrada, no hacer nada
    if (isSelecting) return;

    // Si presiona Ctrl o Cmd, permite selección múltiple sin deseleccionar otros
    if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        toggleLote(loteObj, chip);
    } else {
        // Click normal
        toggleLote(loteObj, chip);
    }
}

// === FUNCIONES DE SELECCIÓN MÚLTIPLE POR ARRASTRE (TOUCH) ===

function handleTouchStart(e, loteObj, chip) {
    // Iniciar timer para detectar "long press"
    touchTimer = setTimeout(() => {
        isSelecting = true;
        selectionMode = lotesSeleccionadosArray.includes(loteObj.lote) ? 'deselect' : 'select';
        toggleLote(loteObj, chip);
        chip.style.transform = 'scale(1.1)';

        // Feedback visual
        navigator.vibrate && navigator.vibrate(50);
    }, 300); // 300ms para activar selección múltiple
}

function handleTouchMove(e) {
    if (touchTimer) {
        clearTimeout(touchTimer);
        touchTimer = null;
    }

    if (!isSelecting) return;

    e.preventDefault();

    const touch = e.touches[0];
    const element = document.elementFromPoint(touch.clientX, touch.clientY);

    if (element && element.classList.contains('lote-chip')) {
        const loteNombre = element.getAttribute('data-lote');
        const loteObj = lotesDisponiblesActuales.find(l => l.lote === loteNombre);

        if (loteObj) {
            const isSelected = lotesSeleccionadosArray.includes(loteObj.lote);

            // Aplicar selección o deselección según el modo
            if (selectionMode === 'select' && !isSelected) {
                toggleLote(loteObj, element);
            } else if (selectionMode === 'deselect' && isSelected) {
                toggleLote(loteObj, element);
            }
        }
    }
}

function handleTouchEnd(e) {
    if (touchTimer) {
        clearTimeout(touchTimer);
        touchTimer = null;
    }

    isSelecting = false;
    selectionMode = null;

    // Resetear transformaciones
    document.querySelectorAll('.lote-chip').forEach(chip => {
        chip.style.transform = '';
    });
}

// === FUNCIONES DE SELECCIÓN MÚLTIPLE POR ARRASTRE (MOUSE - DESKTOP) ===

function handleMouseDown(e, loteObj, chip) {
    e.preventDefault();

    // Si presiona Ctrl, no activar modo arrastre
    if (e.ctrlKey || e.metaKey) return;

    isSelecting = true;
    selectionMode = lotesSeleccionadosArray.includes(loteObj.lote) ? 'deselect' : 'select';
    toggleLote(loteObj, chip);
}

function handleMouseEnter(e, loteObj, chip) {
    if (!isSelecting) return;

    const isSelected = lotesSeleccionadosArray.includes(loteObj.lote);

    // Aplicar selección o deselección según el modo
    if (selectionMode === 'select' && !isSelected) {
        toggleLote(loteObj, chip);
    } else if (selectionMode === 'deselect' && isSelected) {
        toggleLote(loteObj, chip);
    }
}

function handleMouseUp() {
    isSelecting = false;
    selectionMode = null;
}

// === BOTONES DE SELECCIÓN RÁPIDA ===

function seleccionarTodosLotes() {
    lotesDisponiblesActuales.forEach(loteObj => {
        if (!lotesSeleccionadosArray.includes(loteObj.lote)) {
            lotesSeleccionadosArray.push(loteObj.lote);
            lotesConHectareasSeleccionados.push(loteObj);
        }
    });

    // Actualizar UI
    document.querySelectorAll('.lote-chip').forEach(chip => {
        chip.classList.add('selected');
    });

    actualizarLotesSeleccionados();
    calcularAreaTotal();
}

function deseleccionarTodosLotes() {
    // Remover solo los lotes actualmente visibles
    lotesDisponiblesActuales.forEach(loteObj => {
        const index = lotesSeleccionadosArray.indexOf(loteObj.lote);
        if (index > -1) {
            lotesSeleccionadosArray.splice(index, 1);
            lotesConHectareasSeleccionados = lotesConHectareasSeleccionados.filter(l => l.lote !== loteObj.lote);
        }
    });

    // Actualizar UI
    document.querySelectorAll('.lote-chip').forEach(chip => {
        chip.classList.remove('selected');
    });

    actualizarLotesSeleccionados();
    calcularAreaTotal();
}

function invertirSeleccion() {
    lotesDisponiblesActuales.forEach(loteObj => {
        const index = lotesSeleccionadosArray.indexOf(loteObj.lote);

        if (index > -1) {
            // Está seleccionado, remover
            lotesSeleccionadosArray.splice(index, 1);
            lotesConHectareasSeleccionados = lotesConHectareasSeleccionados.filter(l => l.lote !== loteObj.lote);
        } else {
            // No está seleccionado, agregar
            lotesSeleccionadosArray.push(loteObj.lote);
            lotesConHectareasSeleccionados.push(loteObj);
        }
    });

    // Actualizar UI
    document.querySelectorAll('.lote-chip').forEach(chip => {
        const loteNombre = chip.getAttribute('data-lote');
        if (lotesSeleccionadosArray.includes(loteNombre)) {
            chip.classList.add('selected');
        } else {
            chip.classList.remove('selected');
        }
    });

    actualizarLotesSeleccionados();
    calcularAreaTotal();
}

// ACTUALIZAR VISTA DE LOTES SELECCIONADOS CON HECTÁREAS
function actualizarLotesSeleccionados() {
    const container = document.getElementById('lotesSeleccionados');
    const panelInfoLotes = document.getElementById('panelInfoLotes');
    const infoLotesCultivo = document.getElementById('infoLotesCultivo');

    if (lotesSeleccionadosArray.length === 0) {
        container.innerHTML = '<p class="text-muted">No hay lotes seleccionados</p>';
        // Ocultar paneles
        const infoPanel = document.getElementById('infoLotesSeleccionados');
        if (infoPanel) infoPanel.style.display = 'none';
        if (panelInfoLotes) panelInfoLotes.style.display = 'none';
        return;
    }

    container.innerHTML = '';

    // Agrupar por variedad con info completa
    const lotePorVariedad = {};
    const lotesConInfoCompleta = [];

    lotesConHectareasSeleccionados.forEach(loteObj => {
        // Obtener info completa del lote incluyendo calculos de cosecha
        const infoCompleta = obtenerInfoCompletaLote(loteObj.lote);
        infoCompleta.hectareas = loteObj.hectareas;
        lotesConInfoCompleta.push(infoCompleta);

        const variedad = infoCompleta.variedad || 'Sin sembrar';

        if (!lotePorVariedad[variedad]) {
            lotePorVariedad[variedad] = [];
        }
        lotePorVariedad[variedad].push(infoCompleta);

        const chip = document.createElement('span');
        chip.className = 'selected-chip';

        // Mostrar variedad en el chip si esta sembrado
        if (infoCompleta.variedad) {
            chip.innerHTML = `${loteObj.lote} (${loteObj.hectareas} ha) <small style="color: #666;">[${infoCompleta.variedad}]</small> <span class="remove" onclick="removerLote('${loteObj.lote}')">&times;</span>`;
            chip.style.background = '#e8f5e9';
        } else {
            chip.innerHTML = `${loteObj.lote} (${loteObj.hectareas} ha) <span class="remove" onclick="removerLote('${loteObj.lote}')">&times;</span>`;
            chip.style.background = '#fff3e0';
        }
        container.appendChild(chip);
    });

    // Mostrar resumen de variedades con countdown de cosecha
    mostrarResumenVariedades(lotePorVariedad);

    // Mostrar panel de informacion de cultivo
    mostrarPanelInfoCultivo(lotePorVariedad, infoLotesCultivo, panelInfoLotes);
}

// MOSTRAR PANEL DE INFORMACION DE CULTIVO CON COUNTDOWN DE COSECHA
function mostrarPanelInfoCultivo(lotePorVariedad, container, panel) {
    if (!container || !panel) return;

    let html = '';

    for (const [variedad, lotes] of Object.entries(lotePorVariedad)) {
        if (variedad === 'Sin sembrar') continue;

        const totalHa = lotes.reduce((sum, l) => sum + l.hectareas, 0);
        const cantLotes = lotes.length;
        const primerLote = lotes[0];

        // Calcular clase CSS para countdown
        let countdownClass = 'countdown-green';
        let countdownText = '';
        if (primerLote.dias_para_cosecha !== null) {
            if (primerLote.dias_para_cosecha <= 0) {
                countdownClass = 'countdown-red';
                countdownText = primerLote.dias_para_cosecha === 0 ? '¡HOY ES LA COSECHA!' : `¡${Math.abs(primerLote.dias_para_cosecha)} días PASADOS!`;
            } else if (primerLote.dias_para_cosecha <= 15) {
                countdownClass = 'countdown-red';
                countdownText = `${primerLote.dias_para_cosecha} días para cosecha`;
            } else if (primerLote.dias_para_cosecha <= 30) {
                countdownClass = 'countdown-yellow';
                countdownText = `${primerLote.dias_para_cosecha} días para cosecha`;
            } else {
                countdownText = `${primerLote.dias_para_cosecha} días para cosecha`;
            }
        }

        html += `
            <div style="background: white; padding: 12px; border-radius: 8px; border: 1px solid #ddd; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 0.9rem;">
                    <div><strong>Cultivo:</strong> ${primerLote.cultivo || 'N/A'}</div>
                    <div><strong>Variedad:</strong> ${variedad}</div>
                    <div><strong>Ciclo:</strong> ${primerLote.ciclo_dias || 'N/A'} días</div>
                    <div><strong>Lotes:</strong> ${cantLotes} (${totalHa.toFixed(2)} ha)</div>
                    <div><strong>Fecha Siembra:</strong> ${formatearFecha(primerLote.fecha_siembra)}</div>
                    <div><strong>Días desde siembra:</strong> ${primerLote.dias_desde_siembra || 'N/A'}</div>
                    <div><strong>Fecha Est. Cosecha:</strong> ${formatearFecha(primerLote.fecha_cosecha)}</div>
                    <div class="${countdownClass}" style="font-size: 1rem;">⏱️ ${countdownText}</div>
                </div>
            </div>
        `;
    }

    // Verificar si hay lotes sin sembrar
    if (lotePorVariedad['Sin sembrar']) {
        const lotesSinSembrar = lotePorVariedad['Sin sembrar'];
        const totalHaSinSembrar = lotesSinSembrar.reduce((sum, l) => sum + l.hectareas, 0);
        html += `
            <div style="background: #fff3e0; padding: 12px; border-radius: 8px; border: 2px solid #f57c00;">
                <strong style="color: #f57c00;">⚠️ Lotes sin sembrar:</strong> ${lotesSinSembrar.length} lote(s) - ${totalHaSinSembrar.toFixed(2)} ha
                <br><small style="color: #666;">Lotes: ${lotesSinSembrar.map(l => l.lote).join(', ')}</small>
            </div>
        `;
    }

    if (html) {
        container.innerHTML = html;
        panel.style.display = 'block';
    } else {
        panel.style.display = 'none';
    }
}

// MOSTRAR RESUMEN DE VARIEDADES DE LOTES SELECCIONADOS
function mostrarResumenVariedades(lotePorVariedad) {
    let infoPanel = document.getElementById('infoLotesSeleccionados');

    // Crear panel si no existe
    if (!infoPanel) {
        const container = document.getElementById('lotesSeleccionados').parentElement;
        infoPanel = document.createElement('div');
        infoPanel.id = 'infoLotesSeleccionados';
        infoPanel.style.cssText = 'margin-top: 12px; padding: 12px; background: linear-gradient(to right, #e3f2fd, #fff); border-radius: 8px; border: 2px solid #2196f3;';
        container.appendChild(infoPanel);
    }

    let html = '<h4 style="color: #1976d2; margin-bottom: 10px; font-size: 0.95rem;">📋 Resumen por Variedad:</h4>';
    html += '<div style="display: grid; gap: 8px;">';

    for (const [variedad, lotes] of Object.entries(lotePorVariedad)) {
        const totalHa = lotes.reduce((sum, l) => sum + l.hectareas, 0);
        const cantLotes = lotes.length;
        const primerLote = lotes[0];

        // Info de cosecha
        let cosechaInfo = '';
        if (primerLote.dias_para_cosecha !== null) {
            const clase = primerLote.dias_para_cosecha <= 15 ? 'countdown-red' :
                         primerLote.dias_para_cosecha <= 30 ? 'countdown-yellow' : 'countdown-green';
            cosechaInfo = ` | <span class="${clase}">⏱️ ${primerLote.dias_para_cosecha} días</span>`;
        }

        const bgColor = variedad === 'Sin sembrar' ? '#fff3e0' : '#e8f5e9';
        const textColor = variedad === 'Sin sembrar' ? '#f57c00' : '#2e7d32';

        html += `
            <div style="background: ${bgColor}; padding: 8px 12px; border-radius: 6px; border-left: 4px solid ${textColor};">
                <strong style="color: ${textColor};">${variedad}</strong>: ${cantLotes} lote(s) - ${totalHa.toFixed(2)} ha${cosechaInfo}
            </div>
        `;
    }

    html += '</div>';
    infoPanel.innerHTML = html;
    infoPanel.style.display = 'block';
}

// CALCULAR ÁREA TOTAL AUTOMÁTICAMENTE
function calcularAreaTotal() {
    const areaTotal = lotesConHectareasSeleccionados.reduce((sum, loteObj) => sum + loteObj.hectareas, 0);
    document.getElementById('areaTotal').value = `${areaTotal.toFixed(2)} ha`;

    // Recalcular volúmenes de productos
    for (let i = 1; i <= productosCounter; i++) {
        if (document.getElementById(`dosis-${i}`)) {
            calcularVolumen(i, areaTotal);
        }
    }

    return areaTotal;
}

// REMOVER LOTE
function removerLote(lote) {
    const index = lotesSeleccionadosArray.indexOf(lote);
    if (index > -1) {
        lotesSeleccionadosArray.splice(index, 1);
        lotesConHectareasSeleccionados = lotesConHectareasSeleccionados.filter(l => l.lote !== lote);
    }

    // Actualizar chips de lotes disponibles
    const chips = document.querySelectorAll('.lote-chip');
    chips.forEach(chip => {
        if (chip.textContent.includes(lote)) {
            chip.classList.remove('selected');
        }
    });

    actualizarLotesSeleccionados();
    calcularAreaTotal();
}

// AGREGAR PRODUCTO CON DETALLES COMPLETOS
function agregarProducto() {
    productosCounter++;
    const container = document.getElementById('productosContainer');

    const productoDiv = document.createElement('div');
    productoDiv.className = 'producto-item';
    productoDiv.id = `producto-${productosCounter}`;

    // Determinar número de columnas según número de operadores
    const numOps = parseInt(document.getElementById('numeroOperadores')?.value || 1);
    const campoOperador = numOps === 2 ? `
        <div class="form-group">
            <label>Aplicado por</label>
            <select id="operador-producto-${productosCounter}" style="background-color: #fff3e0; border-color: #ffcc80;">
                <option value="">Seleccionar...</option>
                <option value="operador1">Operador 1</option>
                <option value="operador2">Operador 2</option>
                <option value="ambos">Ambos</option>
            </select>
        </div>
    ` : '';

    productoDiv.style.gridTemplateColumns = numOps === 2 ? '40px 2fr 1fr 1fr 1fr 1fr auto' : '40px 2fr 1fr 1fr 1fr auto';

    productoDiv.innerHTML = `
        <div class="producto-numero">${productosCounter}</div>
        <div class="form-group">
            <label>Producto</label>
            <select id="producto-select-${productosCounter}" onchange="cargarDetallesProducto(${productosCounter})" required>
                <option value="">Seleccionar producto...</option>
                ${PRODUCTOS.map(p => `<option value="${p.nombre}">${p.nombre}</option>`).join('')}
            </select>
            <small id="detalle-producto-${productosCounter}" style="display: block; margin-top: 4px; font-size: 0.8rem; color: var(--text-secondary);"></small>
        </div>
        <div class="form-group">
            <label>Ingrediente Activo</label>
            <input type="text" id="ingrediente-${productosCounter}" readonly style="background-color: #f5f5f5; font-size: 0.85rem;">
        </div>
        <div class="form-group">
            <label>Segmento</label>
            <input type="text" id="segmento-${productosCounter}" readonly style="background-color: #f5f5f5; font-size: 0.85rem;">
        </div>
        <div class="form-group">
            <label>Dosis (Lt/Kg/Ha)</label>
            <input type="number" id="dosis-${productosCounter}" step="0.01" placeholder="0.00" oninput="calcularVolumen(${productosCounter})">
            <small id="dosis-sugerida-${productosCounter}" style="display: block; margin-top: 2px; font-size: 0.75rem; color: var(--success-color);"></small>
        </div>
        ${campoOperador}
        <div class="form-group">
            <label>Volumen Total</label>
            <div class="volumen-calculado" id="volumen-${productosCounter}">0.00</div>
        </div>
        <button type="button" class="btn-danger" onclick="eliminarProducto(${productosCounter})">×</button>
    `;

    container.appendChild(productoDiv);
}

// CARGAR DETALLES DEL PRODUCTO SELECCIONADO
function cargarDetallesProducto(id) {
    const selectElem = document.getElementById(`producto-select-${id}`);
    const productoNombre = selectElem.value;

    if (!productoNombre) {
        document.getElementById(`ingrediente-${id}`).value = '';
        document.getElementById(`segmento-${id}`).value = '';
        document.getElementById(`dosis-${id}`).value = '';
        document.getElementById(`dosis-sugerida-${id}`).textContent = '';
        document.getElementById(`detalle-producto-${id}`).textContent = '';
        return;
    }

    const producto = PRODUCTOS.find(p => p.nombre === productoNombre);

    if (producto) {
        document.getElementById(`ingrediente-${id}`).value = producto.ingredienteActivo;
        document.getElementById(`segmento-${id}`).value = producto.segmento;
        document.getElementById(`dosis-${id}`).value = producto.dosis;
        document.getElementById(`dosis-sugerida-${id}`).textContent = `Sugerida: ${producto.dosis}`;
        document.getElementById(`detalle-producto-${id}`).innerHTML = `<strong>${producto.segmento}</strong> | ${producto.ingredienteActivo}`;

        // Calcular volumen con dosis sugerida
        calcularVolumen(id);
    }
}

// ELIMINAR PRODUCTO
function eliminarProducto(id) {
    const elemento = document.getElementById(`producto-${id}`);
    if (elemento) {
        elemento.remove();
    }
}

// === SISTEMA DE EXCEPCIONES (SUB-APLICACIONES) ===

// Abrir sección de excepciones
function abrirExcepcion() {
    const seccion = document.getElementById('seccionExcepciones');
    seccion.style.display = 'block';

    // Si no hay excepciones, agregar la primera
    if (excepcionesCounter === 0) {
        agregarExcepcion();
    }

    // Scroll hacia la sección
    seccion.scrollIntoView({ behavior: 'smooth' });
}

// Variables para lotes por excepción
let lotesExcepcionSeleccionados = {}; // {excepcionId: [lotes]}

// Agregar una nueva excepción
function agregarExcepcion() {
    excepcionesCounter++;
    const excId = excepcionesCounter;
    const container = document.getElementById('excepcionesContainer');

    // Inicializar lotes seleccionados para esta excepción
    lotesExcepcionSeleccionados[excId] = [];

    const excepcionDiv = document.createElement('div');
    excepcionDiv.className = 'excepcion-item';
    excepcionDiv.id = `excepcion-${excId}`;
    excepcionDiv.style.cssText = 'background: white; border: 2px solid #ffcc80; border-radius: 10px; padding: 16px; margin-bottom: 16px;';

    // Opciones de máquinas
    const maquinasOptions = `
        <option value="">Seleccionar...</option>
        <option value="STARA">STARA</option>
        <option value="JACTO">JACTO</option>
    `;

    excepcionDiv.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
            <h4 style="margin: 0; color: #f57c00;">⚠️ Excepción #${excId}</h4>
            <button type="button" class="btn-danger" onclick="eliminarExcepcion(${excId})" style="padding: 5px 10px;">×</button>
        </div>

        <!-- Selección de Bloques para Excepción -->
        <div class="form-group">
            <label style="color: #f57c00; font-weight: 600;">Seleccionar Bloques</label>
            <div class="checkbox-group" style="display: flex; flex-wrap: wrap; gap: 10px;">
                <label class="checkbox-label" style="display: flex; align-items: center; gap: 5px;">
                    <input type="checkbox" value="A" onchange="filtrarLotesExcepcion(${excId})"><span>Bloque A</span>
                </label>
                <label class="checkbox-label" style="display: flex; align-items: center; gap: 5px;">
                    <input type="checkbox" value="B" onchange="filtrarLotesExcepcion(${excId})"><span>Bloque B</span>
                </label>
                <label class="checkbox-label" style="display: flex; align-items: center; gap: 5px;">
                    <input type="checkbox" value="Z" onchange="filtrarLotesExcepcion(${excId})"><span>Bloque Z</span>
                </label>
                <label class="checkbox-label" style="display: flex; align-items: center; gap: 5px;">
                    <input type="checkbox" value="C" onchange="filtrarLotesExcepcion(${excId})"><span>Bloque C</span>
                </label>
            </div>
        </div>

        <!-- Lotes disponibles para excepción -->
        <div class="form-group">
            <label>Lotes Disponibles <small style="color: #666;">(Click para seleccionar)</small></label>
            <div id="lotes-disponibles-exc-${excId}" class="lotes-container" style="min-height: 60px; max-height: 150px; overflow-y: auto;">
                <p class="text-muted">Selecciona al menos un bloque para ver los lotes</p>
            </div>
        </div>

        <!-- Lotes seleccionados para excepción -->
        <div class="form-group">
            <label>Lotes Seleccionados para esta Excepción</label>
            <div id="lotes-seleccionados-exc-${excId}" class="selected-lotes" style="min-height: 40px;">
                <p class="text-muted">No hay lotes seleccionados</p>
            </div>
            <div id="area-exc-${excId}" style="margin-top: 8px; padding: 8px; background: #e8f5e9; border-radius: 6px; font-weight: 600; color: #2e7d32; text-align: center;">
                Área: 0.00 ha
            </div>
        </div>

        <!-- Configuración específica -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin-bottom: 12px;">
            <div class="form-group">
                <label>Operador</label>
                <select id="operador-excepcion-${excId}">
                    <option value="">Seleccionar...</option>
                    ${OPERADORES.map(op => `<option value="${op}">${op}</option>`).join('')}
                </select>
            </div>
            <div class="form-group">
                <label>Máquina</label>
                <select id="maquina-excepcion-${excId}">
                    ${maquinasOptions}
                </select>
            </div>
            <div class="form-group">
                <label>Boquilla</label>
                <select id="boquilla-excepcion-${excId}" onchange="toggleOtroBoquillaExc(${excId})">
                    <option value="">Seleccionar...</option>
                    <option value="0.1">0.1</option>
                    <option value="0.15">0.15</option>
                    <option value="0.2">0.2</option>
                    <option value="OTRO">OTRO</option>
                </select>
                <input type="text" id="otroBoquilla-excepcion-${excId}" placeholder="Especificar..." style="display: none; margin-top: 6px;">
            </div>
            <div class="form-group">
                <label>Caudal Lt/Ha</label>
                <select id="caudal-excepcion-${excId}" onchange="toggleOtroCaudalExc(${excId})">
                    <option value="">Seleccionar...</option>
                    <option value="40">40</option>
                    <option value="50">50</option>
                    <option value="60">60</option>
                    <option value="OTRO">OTRO</option>
                </select>
                <input type="text" id="otroCaudal-excepcion-${excId}" placeholder="Especificar..." style="display: none; margin-top: 6px;">
            </div>
        </div>

        <!-- Productos de la excepción -->
        <div class="form-group">
            <label style="color: #f57c00; font-weight: 600;">Productos de esta sub-aplicación</label>
            <div id="productos-excepcion-${excId}">
                <!-- Productos de excepción se agregarán aquí -->
            </div>
            <button type="button" class="btn-small" onclick="agregarProductoExcepcion(${excId})" style="margin-top: 8px;">
                + Agregar Producto
            </button>
        </div>

        <!-- Comentarios -->
        <div class="form-group">
            <label>Comentarios de la excepción</label>
            <textarea id="comentarios-excepcion-${excId}" rows="2"
                style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 6px;"
                placeholder="Escriba las observaciones o razones de esta sub-aplicación..."></textarea>
        </div>
    `;

    container.appendChild(excepcionDiv);

    // Agregar primer producto automáticamente
    agregarProductoExcepcion(excId);
}

// Filtrar lotes para una excepción específica
function filtrarLotesExcepcion(excId) {
    const excepcionDiv = document.getElementById(`excepcion-${excId}`);
    const checkboxes = excepcionDiv.querySelectorAll('.checkbox-group input[type="checkbox"]');
    const bloquesSeleccionados = Array.from(checkboxes)
        .filter(cb => cb.checked)
        .map(cb => cb.value);

    const lotesContainer = document.getElementById(`lotes-disponibles-exc-${excId}`);

    if (bloquesSeleccionados.length === 0) {
        lotesContainer.innerHTML = '<p class="text-muted">Selecciona al menos un bloque para ver los lotes</p>';
        return;
    }

    lotesContainer.innerHTML = '';

    // Recolectar y ordenar lotes
    let todosLosLotes = [];
    bloquesSeleccionados.forEach(bloque => {
        const lotesDelBloque = LOTES_CON_HECTAREAS[bloque] || [];
        todosLosLotes = todosLosLotes.concat(lotesDelBloque);
    });

    todosLosLotes = ordenarLotes(todosLosLotes);

    todosLosLotes.forEach(loteObj => {
        const chip = document.createElement('div');
        chip.className = 'lote-chip';
        chip.setAttribute('data-lote', loteObj.lote);
        chip.innerHTML = `${loteObj.lote} <small style="opacity: 0.8;">(${loteObj.hectareas} ha)</small>`;

        // Verificar si ya está seleccionado
        const yaSeleccionado = lotesExcepcionSeleccionados[excId]?.find(l => l.lote === loteObj.lote);
        if (yaSeleccionado) {
            chip.classList.add('selected');
        }

        chip.onclick = () => toggleLoteExcepcion(excId, loteObj, chip);

        lotesContainer.appendChild(chip);
    });
}

// Toggle lote en excepción
function toggleLoteExcepcion(excId, loteObj, chip) {
    if (!lotesExcepcionSeleccionados[excId]) {
        lotesExcepcionSeleccionados[excId] = [];
    }

    const index = lotesExcepcionSeleccionados[excId].findIndex(l => l.lote === loteObj.lote);

    if (index > -1) {
        // Remover
        lotesExcepcionSeleccionados[excId].splice(index, 1);
        chip.classList.remove('selected');
    } else {
        // Agregar
        lotesExcepcionSeleccionados[excId].push(loteObj);
        chip.classList.add('selected');
    }

    actualizarLotesSeleccionadosExcepcion(excId);
}

// Actualizar visualización de lotes seleccionados en excepción
function actualizarLotesSeleccionadosExcepcion(excId) {
    const container = document.getElementById(`lotes-seleccionados-exc-${excId}`);
    const areaDiv = document.getElementById(`area-exc-${excId}`);
    const lotes = lotesExcepcionSeleccionados[excId] || [];

    if (lotes.length === 0) {
        container.innerHTML = '<p class="text-muted">No hay lotes seleccionados</p>';
        areaDiv.textContent = 'Área: 0.00 ha';
        return;
    }

    container.innerHTML = '';
    let areaTotal = 0;

    lotes.forEach(loteObj => {
        areaTotal += loteObj.hectareas;
        const chip = document.createElement('span');
        chip.className = 'selected-lote';
        chip.innerHTML = `${loteObj.lote} (${loteObj.hectareas} ha) <button type="button" onclick="removerLoteExcepcion(${excId}, '${loteObj.lote}')">×</button>`;
        container.appendChild(chip);
    });

    areaDiv.textContent = `Área: ${areaTotal.toFixed(2)} ha`;

    // Recalcular volúmenes de productos
    recalcularVolumenesExcepcion(excId);
}

// Remover lote de excepción
function removerLoteExcepcion(excId, lote) {
    if (lotesExcepcionSeleccionados[excId]) {
        lotesExcepcionSeleccionados[excId] = lotesExcepcionSeleccionados[excId].filter(l => l.lote !== lote);
        actualizarLotesSeleccionadosExcepcion(excId);

        // Actualizar chip en la lista de disponibles
        const chip = document.querySelector(`#lotes-disponibles-exc-${excId} .lote-chip[data-lote="${lote}"]`);
        if (chip) {
            chip.classList.remove('selected');
        }
    }
}

// Agregar producto a una excepción
let productosExcepcionCounter = {};

function agregarProductoExcepcion(excepcionId) {
    if (!productosExcepcionCounter[excepcionId]) {
        productosExcepcionCounter[excepcionId] = 0;
    }
    productosExcepcionCounter[excepcionId]++;

    const productoId = `${excepcionId}-${productosExcepcionCounter[excepcionId]}`;
    const container = document.getElementById(`productos-excepcion-${excepcionId}`);

    const productoDiv = document.createElement('div');
    productoDiv.id = `producto-exc-${productoId}`;
    productoDiv.style.cssText = 'display: grid; grid-template-columns: 2fr 1fr 1fr 1fr auto; gap: 8px; align-items: end; margin-bottom: 8px; padding: 10px; background: #fffde7; border-radius: 6px; border: 1px solid #ffe082;';

    productoDiv.innerHTML = `
        <div class="form-group" style="margin-bottom: 0;">
            <label style="font-size: 0.8rem;">Producto</label>
            <select id="producto-exc-select-${productoId}" onchange="cargarDetallesProductoExcepcion('${productoId}', ${excepcionId})" style="font-size: 0.85rem;">
                <option value="">Seleccionar...</option>
                ${PRODUCTOS.map(p => `<option value="${p.nombre}">${p.nombre}</option>`).join('')}
            </select>
        </div>
        <div class="form-group" style="margin-bottom: 0;">
            <label style="font-size: 0.8rem;">Ingrediente</label>
            <input type="text" id="ingrediente-exc-${productoId}" readonly style="font-size: 0.75rem; background: #f5f5f5;">
        </div>
        <div class="form-group" style="margin-bottom: 0;">
            <label style="font-size: 0.8rem;">Dosis</label>
            <input type="number" id="dosis-exc-${productoId}" step="0.01" placeholder="0.00" style="font-size: 0.85rem;" oninput="calcularVolumenExcepcion('${productoId}', ${excepcionId})">
        </div>
        <div class="form-group" style="margin-bottom: 0;">
            <label style="font-size: 0.8rem;">Vol. Total</label>
            <input type="text" id="volumen-exc-${productoId}" readonly style="font-size: 0.85rem; background: #e8f5e9; font-weight: 600;" value="0.00">
        </div>
        <button type="button" class="btn-danger" onclick="eliminarProductoExcepcion('${productoId}')" style="padding: 5px 8px; font-size: 0.9rem;">×</button>
    `;

    container.appendChild(productoDiv);
}

// Cargar detalles del producto en excepción
function cargarDetallesProductoExcepcion(productoId, excId) {
    const selectElem = document.getElementById(`producto-exc-select-${productoId}`);
    const productoNombre = selectElem.value;

    if (!productoNombre) {
        document.getElementById(`ingrediente-exc-${productoId}`).value = '';
        document.getElementById(`dosis-exc-${productoId}`).value = '';
        document.getElementById(`volumen-exc-${productoId}`).value = '0.00';
        return;
    }

    const producto = PRODUCTOS.find(p => p.nombre === productoNombre);

    if (producto) {
        document.getElementById(`ingrediente-exc-${productoId}`).value = producto.ingredienteActivo || '';
        document.getElementById(`dosis-exc-${productoId}`).value = producto.dosis;

        // Calcular volumen
        calcularVolumenExcepcion(productoId, excId);
    }
}

// Calcular volumen para producto de excepción
function calcularVolumenExcepcion(productoId, excId) {
    const lotes = lotesExcepcionSeleccionados[excId] || [];
    const area = lotes.reduce((sum, l) => sum + l.hectareas, 0);
    const dosis = parseFloat(document.getElementById(`dosis-exc-${productoId}`).value) || 0;
    const volumen = (area * dosis).toFixed(2);

    document.getElementById(`volumen-exc-${productoId}`).value = volumen;
}

// Recalcular todos los volúmenes de una excepción
function recalcularVolumenesExcepcion(excId) {
    const container = document.getElementById(`productos-excepcion-${excId}`);
    if (!container) return;

    const productoDivs = container.children;
    for (let i = 0; i < productoDivs.length; i++) {
        const productoDiv = productoDivs[i];
        const idMatch = productoDiv.id.match(/producto-exc-(\d+-\d+)/);
        if (idMatch) {
            calcularVolumenExcepcion(idMatch[1], excId);
        }
    }
}

// Eliminar producto de excepción
function eliminarProductoExcepcion(productoId) {
    const elemento = document.getElementById(`producto-exc-${productoId}`);
    if (elemento) {
        elemento.remove();
    }
}

// Eliminar excepción completa
function eliminarExcepcion(id) {
    const elemento = document.getElementById(`excepcion-${id}`);
    if (elemento) {
        elemento.remove();
    }

    // Si no quedan excepciones, ocultar sección
    const container = document.getElementById('excepcionesContainer');
    if (container.children.length === 0) {
        document.getElementById('seccionExcepciones').style.display = 'none';
        excepcionesCounter = 0;
    }
}

// Obtener datos de todas las excepciones
function obtenerDatosExcepciones() {
    const excepcionesData = [];

    for (let i = 1; i <= excepcionesCounter; i++) {
        const excepcionDiv = document.getElementById(`excepcion-${i}`);
        if (!excepcionDiv) continue;

        // Obtener lotes seleccionados del nuevo sistema
        const lotesSeleccionados = lotesExcepcionSeleccionados[i] || [];
        const lotesNombres = lotesSeleccionados.map(l => l.lote);
        const areaExcepcion = lotesSeleccionados.reduce((sum, l) => sum + l.hectareas, 0);

        // Obtener productos
        const productosContainer = document.getElementById(`productos-excepcion-${i}`);
        const productosExc = [];

        if (productosContainer) {
            const productoDivs = productosContainer.children;
            for (let j = 0; j < productoDivs.length; j++) {
                const productoId = `${i}-${j + 1}`;
                const selectElem = document.getElementById(`producto-exc-select-${productoId}`);
                const dosisElem = document.getElementById(`dosis-exc-${productoId}`);
                const ingredienteElem = document.getElementById(`ingrediente-exc-${productoId}`);
                const volumenElem = document.getElementById(`volumen-exc-${productoId}`);

                if (selectElem && selectElem.value) {
                    productosExc.push({
                        nombre: selectElem.value,
                        ingredienteActivo: ingredienteElem?.value || '',
                        dosis: parseFloat(dosisElem?.value || 0),
                        volumen: parseFloat(volumenElem?.value || 0)
                    });
                }
            }
        }

        // Obtener boquilla de excepcion (puede ser OTRO)
        let boquillaExc = document.getElementById(`boquilla-excepcion-${i}`)?.value || '';
        if (boquillaExc === 'OTRO') {
            boquillaExc = document.getElementById(`otroBoquilla-excepcion-${i}`)?.value || '';
        }

        // Obtener caudal de excepcion (puede ser OTRO)
        let caudalExc = document.getElementById(`caudal-excepcion-${i}`)?.value || '';
        if (caudalExc === 'OTRO') {
            caudalExc = document.getElementById(`otroCaudal-excepcion-${i}`)?.value || '';
        }

        excepcionesData.push({
            id: i,
            lotes: lotesNombres,
            lotesDetalle: lotesSeleccionados,
            area: areaExcepcion.toFixed(2),
            operador: document.getElementById(`operador-excepcion-${i}`)?.value || '',
            maquina: document.getElementById(`maquina-excepcion-${i}`)?.value || '',
            boquilla: boquillaExc,
            caudal: caudalExc,
            comentarios: document.getElementById(`comentarios-excepcion-${i}`)?.value || '',
            productos: productosExc
        });
    }

    return excepcionesData;
}

// CALCULAR VOLUMEN CON ÁREA TOTAL
function calcularVolumen(id, areaManual = null) {
    const area = areaManual !== null ? areaManual : calcularAreaTotal();
    const dosis = parseFloat(document.getElementById(`dosis-${id}`).value) || 0;
    const volumen = (area * dosis).toFixed(2);

    document.getElementById(`volumen-${id}`).textContent = volumen + ' Lt/Kg';
}
// FIRMAS DIGITALES
function inicializarFirmas() {
    const canvasRecepcion = document.getElementById('firmaRecepcion');
    const canvasOperador = document.getElementById('firmaOperador');

    redimensionarCanvas();

    setupCanvas(canvasRecepcion);
    setupCanvas(canvasOperador);
}

function redimensionarCanvas() {
    const canvasRecepcion = document.getElementById('firmaRecepcion');
    const canvasOperador = document.getElementById('firmaOperador');

    if (canvasRecepcion) {
        const parent = canvasRecepcion.parentElement;
        const width = Math.min(parent.offsetWidth - 40, 400);
        canvasRecepcion.width = width;
        canvasRecepcion.height = 200;

        // Restaurar firma si existe
        if (firmaRecepcionGuardada && firmaRecepcionGuardada !== 'data:,') {
            const img = new Image();
            img.onload = function() {
                const ctx = canvasRecepcion.getContext('2d');
                ctx.drawImage(img, 0, 0, width, 200);
            };
            img.src = firmaRecepcionGuardada;
        }
    }

    if (canvasOperador) {
        const parent = canvasOperador.parentElement;
        const width = Math.min(parent.offsetWidth - 40, 400);
        canvasOperador.width = width;
        canvasOperador.height = 200;

        // Restaurar firma si existe
        if (firmaOperadorGuardada && firmaOperadorGuardada !== 'data:,') {
            const img = new Image();
            img.onload = function() {
                const ctx = canvasOperador.getContext('2d');
                ctx.drawImage(img, 0, 0, width, 200);
            };
            img.src = firmaOperadorGuardada;
        }
    }
}

function setupCanvas(canvas) {
    const ctx = canvas.getContext('2d');
    let drawing = false;
    let lastX = 0;
    let lastY = 0;

    function getCoordinates(e) {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;

        if (e.touches && e.touches[0]) {
            return {
                x: (e.touches[0].clientX - rect.left) * scaleX,
                y: (e.touches[0].clientY - rect.top) * scaleY
            };
        }
        return {
            x: (e.clientX - rect.left) * scaleX,
            y: (e.clientY - rect.top) * scaleY
        };
    }

    function startDrawing(e) {
        e.preventDefault();
        drawing = true;
        const coords = getCoordinates(e);
        lastX = coords.x;
        lastY = coords.y;
    }

    function draw(e) {
        e.preventDefault();
        if (!drawing) return;

        const coords = getCoordinates(e);

        ctx.beginPath();
        ctx.moveTo(lastX, lastY);
        ctx.lineTo(coords.x, coords.y);
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.stroke();

        lastX = coords.x;
        lastY = coords.y;
    }

    function stopDrawing(e) {
        e.preventDefault();
        drawing = false;

        // Guardar la firma automáticamente cuando se termina de dibujar
        if (canvas.id === 'firmaRecepcion') {
            firmaRecepcionGuardada = canvas.toDataURL();
        } else if (canvas.id === 'firmaOperador') {
            firmaOperadorGuardada = canvas.toDataURL();
        }
    }

    // Mouse events
    canvas.addEventListener('mousedown', startDrawing);
    canvas.addEventListener('mousemove', draw);
    canvas.addEventListener('mouseup', stopDrawing);
    canvas.addEventListener('mouseout', stopDrawing);

    // Touch events - passive: false es necesario para que preventDefault() funcione
    canvas.addEventListener('touchstart', startDrawing, { passive: false });
    canvas.addEventListener('touchmove', draw, { passive: false });
    canvas.addEventListener('touchend', stopDrawing, { passive: false });
    canvas.addEventListener('touchcancel', stopDrawing, { passive: false });
}

function limpiarFirma(canvasId) {
    const canvas = document.getElementById(canvasId);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Limpiar también la firma guardada
    if (canvasId === 'firmaRecepcion') {
        firmaRecepcionGuardada = null;
    } else if (canvasId === 'firmaOperador') {
        firmaOperadorGuardada = null;
    }
}

// OBTENER DATOS DEL FORMULARIO
function obtenerDatosFormulario() {
    const productos = [];
    const numOps = parseInt(document.getElementById('numeroOperadores')?.value || 1);

    for (let i = 1; i <= productosCounter; i++) {
        const selectElem = document.getElementById(`producto-select-${i}`);
        const dosisElem = document.getElementById(`dosis-${i}`);
        const volumenElem = document.getElementById(`volumen-${i}`);
        const ingredienteElem = document.getElementById(`ingrediente-${i}`);
        const segmentoElem = document.getElementById(`segmento-${i}`);
        const operadorProductoElem = document.getElementById(`operador-producto-${i}`);

        if (selectElem && dosisElem && selectElem.value) {
            const producto = {
                nombre: selectElem.value,
                ingredienteActivo: ingredienteElem ? ingredienteElem.value : '',
                segmento: segmentoElem ? segmentoElem.value : '',
                dosis: parseFloat(dosisElem.value) || 0,
                volumen: parseFloat(volumenElem.textContent) || 0
            };

            // Si hay 2 operadores, agregar quién aplicó el producto
            if (numOps === 2 && operadorProductoElem) {
                producto.aplicadoPor = operadorProductoElem.value;
            }

            productos.push(producto);
        }
    }

    const firmaRecepcion = document.getElementById('firmaRecepcion').toDataURL();
    const firmaOperador = document.getElementById('firmaOperador').toDataURL();

    // Obtener datos de operadores
    const operador1Elem = document.getElementById('operador1');
    const maquina1Elem = document.getElementById('maquina1');
    const tipoTanque1Elem = document.getElementById('tipoTanque1');

    let datosOperadores = {};

    if (numOps === 1) {
        const tipoTanque = tipoTanque1Elem?.value || '';
        const unidadCaudal = tipoTanque === 'LIQUIDO' ? 'LT/HA' : (tipoTanque === 'SOLIDO' ? 'KG/HA' : '');
        datosOperadores = {
            numeroOperadores: 1,
            operadores: [{
                id: 1,
                nombre: operador1Elem?.value || '',
                maquina: maquina1Elem?.value || '',
                tipoTanque: tipoTanque,
                boquilla: obtenerValorBoquilla(1),
                caudal: obtenerValorCaudal(1),
                unidadCaudal: unidadCaudal,
                lotes: lotesConHectareasSeleccionados
            }]
        };
    } else {
        const operador2Elem = document.getElementById('operador2');
        const maquina2Elem = document.getElementById('maquina2');
        const tipoTanque2Elem = document.getElementById('tipoTanque2');

        const tipoTanque1 = tipoTanque1Elem?.value || '';
        const tipoTanque2 = tipoTanque2Elem?.value || '';
        const unidadCaudal1 = tipoTanque1 === 'LIQUIDO' ? 'LT/HA' : (tipoTanque1 === 'SOLIDO' ? 'KG/HA' : '');
        const unidadCaudal2 = tipoTanque2 === 'LIQUIDO' ? 'LT/HA' : (tipoTanque2 === 'SOLIDO' ? 'KG/HA' : '');

        datosOperadores = {
            numeroOperadores: 2,
            operadores: [
                {
                    id: 1,
                    nombre: operador1Elem?.value || '',
                    maquina: maquina1Elem?.value || '',
                    tipoTanque: tipoTanque1,
                    boquilla: obtenerValorBoquilla(1),
                    caudal: obtenerValorCaudal(1),
                    unidadCaudal: unidadCaudal1,
                    lotes: lotesPorOperador.operador1 || []
                },
                {
                    id: 2,
                    nombre: operador2Elem?.value || '',
                    maquina: maquina2Elem?.value || '',
                    tipoTanque: tipoTanque2,
                    boquilla: obtenerValorBoquilla(2),
                    caudal: obtenerValorCaudal(2),
                    unidadCaudal: unidadCaudal2,
                    lotes: lotesPorOperador.operador2 || []
                }
            ]
        };
    }

    // Calcular área total por operador
    datosOperadores.operadores.forEach(op => {
        op.areaTotal = op.lotes.reduce((sum, l) => sum + l.hectareas, 0);
    });

    // Obtener turnos seleccionados (múltiple)
    const turnosCheckboxes = document.querySelectorAll('input[name="turnoRecomendado"]:checked');
    const turnosSeleccionados = Array.from(turnosCheckboxes).map(cb => cb.value);

    // Obtener cultivo/variedad/ciclo desde los lotes seleccionados
    const infoLotes = obtenerInfoCultivoDesdeLotos();

    // Obtener excepciones si las hay
    const excepcionesData = obtenerDatosExcepciones();

    // Identificar bloques aplicados
    const bloquesAplicados = identificarBloques(lotesSeleccionadosArray);

    // Lotes con info completa incluyendo cosecha
    const lotesConInfoCosecha = lotesConHectareasSeleccionados.map(loteObj => {
        const info = obtenerInfoCompletaLote(loteObj.lote);
        return {
            ...loteObj,
            cultivo: info.cultivo,
            variedad: info.variedad,
            fecha_siembra: info.fecha_siembra,
            ciclo_dias: info.ciclo_dias,
            fecha_cosecha: info.fecha_cosecha,
            dias_para_cosecha: info.dias_para_cosecha
        };
    });

    return {
        id: Date.now(),
        numeroOrden: document.getElementById('numeroOrden').value,
        fechaOrden: document.getElementById('fechaOrden').value,
        horaOrden: document.getElementById('horaOrden').value,
        fechaEjecucion: document.getElementById('fechaEjecucion').value,
        diasEstimados: parseInt(document.getElementById('diasEstimados').value) || 1,
        fechaCulminacion: document.getElementById('fechaCulminacion').value,
        propiedad: document.getElementById('propiedad').value,
        campania: document.getElementById('campania').value,
        turnoRecomendado: turnosSeleccionados.join(', '),
        horarioEspecifico: document.getElementById('horarioEspecifico').value,
        tecnico: document.getElementById('tecnico').value,
        lote: lotesSeleccionadosArray.join(', '),
        lotesDetalle: lotesConInfoCosecha,
        bloquesAplicados: bloquesAplicados,
        cultivo: infoLotes.cultivos.join(', '),
        variedad: infoLotes.variedades.join(', '),
        cicloVariedad: infoLotes.ciclos.join(', '),
        maquina: maquina1Elem?.value || '',
        area: calcularAreaTotal(),
        autoriza: document.getElementById('autoriza').value,
        operador: operador1Elem?.value || '',
        comentariosSupervisor: document.getElementById('comentariosSupervisor').value,
        ...datosOperadores,
        productos: productos,
        excepciones: excepcionesData,
        firmaRecepcion: firmaRecepcion,
        firmaOperador: firmaOperador
    };
}

// Funcion para obtener info de cultivo/variedad/ciclo desde los lotes seleccionados
function obtenerInfoCultivoDesdeLotos() {
    const cultivos = new Set();
    const variedades = new Set();
    const ciclos = new Set();

    lotesSeleccionadosArray.forEach(nombreLote => {
        const info = obtenerInfoCompletaLote(nombreLote);
        if (info.cultivo) cultivos.add(info.cultivo);
        if (info.variedad) variedades.add(info.variedad);
        if (info.ciclo_dias) ciclos.add(info.ciclo_dias + ' dias');
    });

    return {
        cultivos: Array.from(cultivos),
        variedades: Array.from(variedades),
        ciclos: Array.from(ciclos)
    };
}

// IDENTIFICAR BLOQUES A PARTIR DE LOS LOTES
function identificarBloques(lotes) {
    const bloques = new Set();

    lotes.forEach(lote => {
        // Extraer la letra del bloque (primer carácter)
        const match = lote.match(/^([A-Z]+)/i);
        if (match) {
            bloques.add(match[1].toUpperCase());
        }
    });

    return Array.from(bloques).sort();
}

// GUARDAR ORDEN
async function guardarOrden() {
    // Validar campos obligatorios antes de obtener datos
    if (!validarCamposObligatorios()) {
        return; // La funcion ya muestra el panel de errores
    }

    const datos = obtenerDatosFormulario();

    // Validar que no haya productos repetidos
    const productosRepetidos = validarProductosRepetidos(datos.productos);
    if (productosRepetidos.length > 0) {
        alert('Error: No se pueden repetir productos en una orden.\n\nProductos duplicados:\n- ' + productosRepetidos.join('\n- ') +
              '\n\nUse el boton de Excepcion si necesita aplicar el mismo producto a diferentes lotes.');
        return;
    }

    // Validación básica adicional
    if (datos.productos.length === 0) {
        alert('Por favor agregue al menos un producto a la orden');
        return;
    }

    // Preparar datos para la API
    const ordenData = {
        numeroOrden: datos.numeroOrden,
        fechaOrden: datos.fechaOrden,
        horaOrden: datos.horaOrden,
        fechaEjecucion: datos.fechaEjecucion,
        diasEstimados: datos.diasEstimados,
        fechaCulminacion: datos.fechaCulminacion,
        propiedad: datos.propiedad,
        campania: datos.campania,
        turnoRecomendado: datos.turnoRecomendado,
        horarioEspecifico: datos.horarioEspecifico,
        tecnico: datos.tecnico,
        cultivo: datos.cultivo,
        otroCultivo: datos.otroCultivo || null,
        variedad: datos.variedad,
        cicloVariedad: datos.cicloVariedad,
        autoriza: datos.autoriza,
        numeroOperadores: datos.numeroOperadores,
        comentariosSupervisor: datos.comentariosSupervisor,
        areaTotal: datos.area,
        firmaRecepcion: datos.firmaRecepcion,
        firmaOperador: datos.firmaOperador,
        lotes: datos.lotesDetalle || [],
        operadores: datos.operadores || [],
        productos: datos.productos.map(p => ({
            nombre: p.nombre,
            ingredienteActivo: p.ingredienteActivo,
            segmento: p.segmento,
            dosis: p.dosis,
            unidad: p.unidad || 'L',
            cantidadTotal: p.volumen,
            esExcepcion: false
        }))
    };

    try {
        // Determinar si es creacion o edicion
        const esEdicion = !!ordenEditandoId;
        const url = esEdicion ? '/api/ordenes/' + ordenEditandoId : '/api/ordenes';
        const method = esEdicion ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method: method,
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(ordenData)
        });

        const result = await response.json();

        if (response.ok && result.success) {
            // Enviar para aprobación (BORRADOR/RECHAZADA → PENDIENTE)
            const ordenId = esEdicion ? ordenEditandoId : (result.id || result.data?.id);
            if (ordenId) {
                try {
                    await fetch('/api/ordenes/' + ordenId + '/enviar', { method: 'POST' });
                } catch (e) {
                    console.warn('No se pudo enviar para aprobación:', e);
                }
            }

            if (esEdicion) {
                alert('Orden ' + ordenData.numeroOrden + ' actualizada y reenviada para aprobacion!');
                // Volver al ERP
                ordenEditandoId = null;
                window.location.href = '/erp#orden-lista';
            } else {
                alert('Orden ' + ordenData.numeroOrden + ' guardada y enviada para aprobacion!');
                // Recargar historial
                cargarHistorial();
                // Limpiar formulario automaticamente para nueva orden
                limpiarFormulario();
            }
        } else {
            // Manejar tanto 'error' (string) como 'errores' (array)
            let mensajeError = result.error || '';
            if (!mensajeError && result.errores && Array.isArray(result.errores)) {
                mensajeError = result.errores.join('\n- ');
            }
            alert('Error al guardar la orden:\n- ' + (mensajeError || 'Error desconocido'));
        }
    } catch (error) {
        console.error('Error de conexion:', error);
        alert('Error de conexion con el servidor. Verifique que el servidor este corriendo.');
    }
}

// VALIDAR PRODUCTOS NO REPETIDOS
function validarProductosRepetidos(productos) {
    const nombresProductos = productos.map(p => p.nombre).filter(n => n);
    const repetidos = [];
    const vistos = {};

    nombresProductos.forEach(nombre => {
        if (vistos[nombre]) {
            if (!repetidos.includes(nombre)) {
                repetidos.push(nombre);
            }
        }
        vistos[nombre] = true;
    });

    return repetidos;
}

// GUARDAR BORRADOR
function guardarBorrador() {
    const datos = obtenerDatosFormulario();
    localStorage.setItem('ordenBorrador', JSON.stringify(datos));
    alert('Borrador guardado!');
}

// LIMPIAR FORMULARIO
function limpiarFormulario() {
    document.getElementById('ordenForm').reset();

    // Establecer fecha y hora actual
    const ahora = new Date();
    const hoy = obtenerFechaLocal(ahora);
    const horaActual = ahora.toTimeString().slice(0, 5);

    document.getElementById('fechaOrden').value = hoy;
    document.getElementById('horaOrden').value = horaActual;
    document.getElementById('fechaEjecucion').value = hoy;
    document.getElementById('propiedad').value = 'RIO VERDE';

    // Reestablecer tecnico con usuario logueado
    if (usuarioActual) {
        document.getElementById('tecnico').value = (usuarioActual.nombreCompleto || usuarioActual.username).toUpperCase();
    }

    // Reestablecer autoriza = RICARDO
    document.getElementById('autoriza').value = 'RICARDO';

    // Seleccionar campaña automáticamente según el mes
    const mes = ahora.getMonth(); // 0-11
    const campaniaAuto = (mes >= 9 || mes <= 2) ? 'VERANO' : 'INVIERNO';
    document.getElementById('campania').value = campaniaAuto;

    // Generar nuevo número de orden
    generarNumeroOrden();

    // Recalcular fecha culminación
    calcularFechaCulminacion();

    // Resetear lotes
    lotesSeleccionadosArray = [];
    lotesConHectareasSeleccionados = [];
    lotesDisponiblesActuales = [];
    actualizarLotesSeleccionados();
    document.getElementById('areaTotal').value = '0.00 ha';

    // Ocultar panel de info lotes
    const panelInfoLotes = document.getElementById('panelInfoLotes');
    if (panelInfoLotes) panelInfoLotes.style.display = 'none';

    // Ocultar panel de validacion
    const validacionPanel = document.getElementById('validacionPanel');
    if (validacionPanel) validacionPanel.style.display = 'none';

    // Resetear variables de selección múltiple
    isSelecting = false;
    selectionMode = null;
    if (touchTimer) {
        clearTimeout(touchTimer);
        touchTimer = null;
    }

    // Limpiar lotes disponibles
    document.getElementById('lotesDisponibles').innerHTML = '<p class="text-muted">Selecciona al menos un bloque para ver los lotes disponibles</p>';
    document.getElementById('botonesSeleccion').style.display = 'none';

    // Desmarcar bloques
    document.querySelectorAll('.checkbox-group input[type="checkbox"][onchange="filtrarLotes()"]').forEach(cb => cb.checked = false);

    // Desmarcar turnos
    document.querySelectorAll('input[name="turnoRecomendado"]').forEach(cb => cb.checked = false);

    // Resetear sistema multi-operador
    numeroOperadores = 1;
    operadoresConfig = [];
    lotesPorOperador = {};
    document.getElementById('numeroOperadores').value = '1';
    configurarOperadores();

    // Limpiar comentarios
    document.getElementById('comentariosSupervisor').value = '';

    document.getElementById('productosContainer').innerHTML = '';
    productosCounter = 0;
    agregarProducto();

    // Limpiar excepciones
    excepcionesCounter = 0;
    excepciones = [];
    document.getElementById('excepcionesContainer').innerHTML = '';
    document.getElementById('seccionExcepciones').style.display = 'none';

    limpiarFirma('firmaRecepcion');
    limpiarFirma('firmaOperador');

    // Scroll al inicio del formulario
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ==================== MODO EDICION ====================

async function cargarOrdenParaEdicion(id) {
    try {
        const response = await fetch('/api/ordenes/' + id);
        if (!response.ok) throw new Error('No se pudo cargar la orden');
        const result = await response.json();
        const o = result.data || result;

        // Solo se pueden editar ordenes en borrador o rechazadas
        if (o.estado !== 'borrador' && o.estado !== 'rechazada') {
            alert('Solo se pueden editar ordenes en estado borrador o rechazadas.');
            return;
        }

        ordenEditandoId = o.id;

        // Mostrar banner de edicion
        const header = document.querySelector('.form-header') || document.querySelector('h1');
        if (header) {
            const banner = document.createElement('div');
            banner.id = 'banner-edicion';
            banner.style.cssText = 'background:#fff3e0;border:1px solid #ffcc02;border-left:4px solid #f57c00;border-radius:8px;padding:14px;margin-bottom:16px;';

            let bannerContent = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">' +
                '<i class="fas fa-edit" style="color:#f57c00"></i>' +
                '<strong style="color:#e65100">Editando Orden ' + (o.numero_orden || '') + '</strong></div>';

            if (o.estado === 'rechazada' && o.motivo_rechazo) {
                bannerContent += '<div style="background:#ffebee;border-radius:6px;padding:10px;margin-top:8px">' +
                    '<strong style="color:#c62828"><i class="fas fa-exclamation-triangle"></i> Motivo de rechazo:</strong>' +
                    '<p style="margin:6px 0 0;color:#333">' + o.motivo_rechazo + '</p></div>';
            }

            banner.innerHTML = bannerContent;
            header.parentNode.insertBefore(banner, header.nextSibling);
        }

        // Cambiar titulo y boton
        const titulo = document.querySelector('h1');
        if (titulo) titulo.innerHTML = '<i class="fas fa-edit"></i> Editar Orden de Aplicacion';

        const btnGuardar = document.querySelector('button[onclick="guardarOrden()"]');
        if (btnGuardar) {
            btnGuardar.innerHTML = '<i class="fas fa-save"></i> Guardar Cambios y Reenviar';
            btnGuardar.style.background = '#f57c00';
        }

        // Llenar campos basicos
        document.getElementById('numeroOrden').value = o.numero_orden || '';
        document.getElementById('fechaOrden').value = o.fecha_orden ? o.fecha_orden.split('T')[0] : '';
        document.getElementById('horaOrden').value = o.hora_orden || '';
        document.getElementById('fechaEjecucion').value = o.fecha_ejecucion ? o.fecha_ejecucion.split('T')[0] : '';
        document.getElementById('diasEstimados').value = o.dias_estimados || 1;
        document.getElementById('propiedad').value = o.propiedad || 'RIO VERDE';
        document.getElementById('campania').value = o.campania || 'VERANO';
        document.getElementById('tecnico').value = o.tecnico || '';
        document.getElementById('autoriza').value = o.autoriza || 'RICARDO';
        document.getElementById('comentariosSupervisor').value = o.comentarios_supervisor || '';

        // Horario especifico
        const horarioEsp = document.getElementById('horarioEspecifico');
        if (horarioEsp && o.horario_especifico) horarioEsp.value = o.horario_especifico;

        // Turnos (checkboxes)
        if (o.turno_recomendado) {
            const turnos = o.turno_recomendado.split(',').map(t => t.trim());
            document.querySelectorAll('input[name="turnoRecomendado"]').forEach(cb => {
                cb.checked = turnos.includes(cb.value);
            });
        }

        // Numero de operadores
        const numOps = o.numero_operadores || (o.operadores ? o.operadores.length : 1);
        document.getElementById('numeroOperadores').value = numOps;
        configurarOperadores();

        // Llenar datos de operadores
        if (o.operadores && o.operadores.length > 0) {
            o.operadores.forEach(function(op, idx) {
                const num = idx + 1;
                const opElem = document.getElementById('operador' + num);
                const maqElem = document.getElementById('maquina' + num);
                if (opElem) opElem.value = op.nombre_operador || op.nombre || '';
                if (maqElem) maqElem.value = op.maquina || '';
            });
        }

        // Lotes - marcar como seleccionados
        if (o.lotes && o.lotes.length > 0) {
            lotesSeleccionadosArray = o.lotes.map(function(l) { return l.lote || l.nombre || l; });
            lotesConHectareasSeleccionados = o.lotes.map(function(l) {
                return { lote: l.lote || l.nombre || l, hectareas: parseFloat(l.hectareas || l.area || 0) };
            });
            actualizarLotesSeleccionados();
            document.getElementById('areaTotal').value = (o.area_total || calcularAreaTotal()) + ' ha';
        }

        // Productos - limpiar el producto default y agregar los de la orden
        document.getElementById('productosContainer').innerHTML = '';
        productosCounter = 0;

        if (o.productos && o.productos.length > 0) {
            o.productos.forEach(function(p) {
                agregarProducto();
                const idx = productosCounter;
                const selectElem = document.getElementById('producto-select-' + idx);
                const dosisElem = document.getElementById('dosis-' + idx);
                const ingredienteElem = document.getElementById('ingrediente-' + idx);
                const segmentoElem = document.getElementById('segmento-' + idx);
                const volumenElem = document.getElementById('volumen-' + idx);

                if (selectElem) selectElem.value = p.nombre || p.nombre_producto || '';
                if (dosisElem) dosisElem.value = p.dosis || 0;
                if (ingredienteElem) ingredienteElem.value = p.ingrediente_activo || p.ingredienteActivo || '';
                if (segmentoElem) segmentoElem.value = p.segmento || '';
                if (volumenElem) volumenElem.textContent = p.cantidad_total || p.cantidadTotal || p.volumen || 0;
            });
        } else {
            agregarProducto();
        }

        // Recalcular fecha culminacion
        calcularFechaCulminacion();

        // Ir a tab de nueva orden
        const tabNueva = document.querySelector('[data-tab="nueva-orden"]');
        if (tabNueva) tabNueva.click();

        console.log('Orden ' + o.numero_orden + ' cargada para edicion');

    } catch (error) {
        console.error('Error cargando orden para edicion:', error);
        alert('Error al cargar la orden: ' + error.message);
    }
}

// GENERAR PANEL DE RESUMEN DEL HISTORIAL
function generarResumenHistorial(historial) {
    // Calcular estadisticas
    const totalOrdenes = historial.length;

    // Ordenes por campania
    const ordenesPorCampania = {
        VERANO: historial.filter(o => o.campania === 'VERANO').length,
        INVIERNO: historial.filter(o => o.campania === 'INVIERNO').length
    };

    // Area total aplicada
    let areaTotalVerano = 0;
    let areaTotalInvierno = 0;
    historial.forEach(orden => {
        const area = parseFloat(orden.area_total) || 0;
        if (orden.campania === 'VERANO') {
            areaTotalVerano += area;
        } else if (orden.campania === 'INVIERNO') {
            areaTotalInvierno += area;
        }
    });
    const areaTotalGeneral = areaTotalVerano + areaTotalInvierno;

    // Productos mas utilizados
    const productosCount = {};
    historial.forEach(orden => {
        if (orden.productos && Array.isArray(orden.productos)) {
            orden.productos.forEach(prod => {
                const nombre = prod.nombre || 'Sin nombre';
                productosCount[nombre] = (productosCount[nombre] || 0) + 1;
            });
        }
    });

    // Ordenar productos por frecuencia
    const productosOrdenados = Object.entries(productosCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5); // Top 5

    // Tecnicos con mas ordenes
    const tecnicosCount = {};
    historial.forEach(orden => {
        const tecnico = orden.tecnico || 'Sin asignar';
        tecnicosCount[tecnico] = (tecnicosCount[tecnico] || 0) + 1;
    });
    const tecnicosOrdenados = Object.entries(tecnicosCount)
        .sort((a, b) => b[1] - a[1]);

    // Bloques mas aplicados (calcular desde lotes si no existe bloquesAplicados)
    const bloquesCount = { A: 0, B: 0, C: 0, Z: 0 };
    historial.forEach(orden => {
        let bloques = [];
        if (orden.bloquesAplicados && Array.isArray(orden.bloquesAplicados)) {
            bloques = orden.bloquesAplicados;
        } else if (orden.lote) {
            // Calcular bloques desde los nombres de lotes
            const lotesArray = orden.lote.split(',').map(l => l.trim());
            bloques = identificarBloques(lotesArray);
        }
        bloques.forEach(bloque => {
            if (bloquesCount.hasOwnProperty(bloque)) {
                bloquesCount[bloque]++;
            }
        });
    });

    // Crear el panel HTML
    const panel = document.createElement('div');
    panel.className = 'resumen-historial';
    panel.style.cssText = 'margin-bottom: 24px; padding: 20px; background: linear-gradient(135deg, #1a237e 0%, #283593 50%, #3949ab 100%); border-radius: 16px; color: white; box-shadow: 0 8px 32px rgba(26, 35, 126, 0.3);';

    // Productos top HTML
    let productosTopHTML = '';
    if (productosOrdenados.length > 0) {
        productosTopHTML = productosOrdenados.map((p, i) =>
            `<span style="display: inline-block; background: rgba(255,255,255,0.2); padding: 4px 10px; border-radius: 20px; margin: 2px; font-size: 0.85rem;">${i+1}. ${p[0]} (${p[1]})</span>`
        ).join('');
    } else {
        productosTopHTML = '<span style="color: rgba(255,255,255,0.7);">Sin datos</span>';
    }

    // Tecnicos HTML
    let tecnicosHTML = tecnicosOrdenados.map(t =>
        `<span style="display: inline-block; background: rgba(255,255,255,0.15); padding: 3px 8px; border-radius: 12px; margin: 2px; font-size: 0.8rem;">${t[0]}: ${t[1]}</span>`
    ).join('');

    panel.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; flex-wrap: wrap; gap: 10px;">
            <h3 style="margin: 0; font-size: 1.3rem; display: flex; align-items: center; gap: 8px;">
                📊 RESUMEN GENERAL DE ORDENES
            </h3>
            <span style="background: rgba(255,255,255,0.2); padding: 6px 14px; border-radius: 20px; font-size: 0.9rem;">
                Total: <strong>${totalOrdenes}</strong> orden(es)
            </span>
        </div>

        <!-- Estadisticas por Campania -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin-bottom: 16px;">
            <div style="background: linear-gradient(135deg, #ff9800, #f57c00); padding: 16px; border-radius: 12px; text-align: center;">
                <div style="font-size: 2rem; font-weight: bold;">${ordenesPorCampania.VERANO}</div>
                <div style="font-size: 0.9rem; opacity: 0.9;">☀️ VERANO</div>
                <div style="font-size: 0.8rem; margin-top: 4px; opacity: 0.8;">${areaTotalVerano.toFixed(2)} ha</div>
            </div>
            <div style="background: linear-gradient(135deg, #2196f3, #1976d2); padding: 16px; border-radius: 12px; text-align: center;">
                <div style="font-size: 2rem; font-weight: bold;">${ordenesPorCampania.INVIERNO}</div>
                <div style="font-size: 0.9rem; opacity: 0.9;">❄️ INVIERNO</div>
                <div style="font-size: 0.8rem; margin-top: 4px; opacity: 0.8;">${areaTotalInvierno.toFixed(2)} ha</div>
            </div>
            <div style="background: linear-gradient(135deg, #2e7d32, #1a472a); padding: 16px; border-radius: 12px; text-align: center;">
                <div style="font-size: 2rem; font-weight: bold;">${areaTotalGeneral.toFixed(2)}</div>
                <div style="font-size: 0.9rem; opacity: 0.9;">🌾 HECTAREAS TOTALES</div>
                <div style="font-size: 0.8rem; margin-top: 4px; opacity: 0.8;">Área aplicada</div>
            </div>
        </div>

        <!-- Bloques aplicados -->
        <div style="background: rgba(255,255,255,0.1); padding: 12px 16px; border-radius: 10px; margin-bottom: 12px;">
            <div style="font-weight: 600; margin-bottom: 8px;">🏗️ Aplicaciones por Bloque:</div>
            <div style="display: flex; gap: 12px; flex-wrap: wrap;">
                <span style="background: #2e7d32; padding: 6px 14px; border-radius: 8px;">Bloque A: <strong>${bloquesCount.A}</strong></span>
                <span style="background: #1e88e5; padding: 6px 14px; border-radius: 8px;">Bloque B: <strong>${bloquesCount.B}</strong></span>
                <span style="background: #8e24aa; padding: 6px 14px; border-radius: 8px;">Bloque Z: <strong>${bloquesCount.Z}</strong></span>
                <span style="background: #f4511e; padding: 6px 14px; border-radius: 8px;">Bloque C: <strong>${bloquesCount.C}</strong></span>
            </div>
        </div>

        <!-- Productos mas usados -->
        <div style="background: rgba(255,255,255,0.1); padding: 12px 16px; border-radius: 10px; margin-bottom: 12px;">
            <div style="font-weight: 600; margin-bottom: 8px;">🧪 Top 5 Productos más Utilizados:</div>
            <div style="display: flex; flex-wrap: wrap; gap: 4px;">
                ${productosTopHTML}
            </div>
        </div>

        <!-- Tecnicos -->
        <div style="background: rgba(255,255,255,0.1); padding: 12px 16px; border-radius: 10px;">
            <div style="font-weight: 600; margin-bottom: 8px;">👨‍🔬 Ordenes por Técnico:</div>
            <div style="display: flex; flex-wrap: wrap; gap: 4px;">
                ${tecnicosHTML || '<span style="color: rgba(255,255,255,0.7);">Sin datos</span>'}
            </div>
        </div>
    `;

    return panel;
}

// CARGAR HISTORIAL
async function cargarHistorial() {
    const container = document.getElementById('historialContainer');
    container.innerHTML = '<p class="text-muted">Cargando ordenes...</p>';

    let historial = [];

    try {
        const response = await fetch('/api/ordenes');
        console.log('Respuesta del servidor:', response.status);
        if (response.ok) {
            historial = await response.json();
            console.log('Ordenes recibidas:', historial.length, historial);
        } else {
            console.error('Error cargando historial desde servidor:', response.status);
            container.innerHTML = '<p class="text-muted">Error al cargar ordenes del servidor</p>';
            return;
        }
    } catch (error) {
        console.error('Error de conexion:', error);
        container.innerHTML = '<p class="text-muted">Error de conexion con el servidor</p>';
        return;
    }

    if (historial.length === 0) {
        container.innerHTML = '<p class="text-muted">No hay ordenes guardadas. Crea una orden primero.</p>';
        return;
    }

    container.innerHTML = '';

    // Guardar historial en variable global para funciones de exportacion
    window.historialOrdenes = historial;
    console.log('Mostrando', historial.length, 'ordenes en historial');

    // === PANEL DE RESUMEN GENERAL ===
    // TEMPORALMENTE DESACTIVADO PARA DEBUG
    // try {
    //     const resumenPanel = generarResumenHistorial(historial);
    //     container.appendChild(resumenPanel);
    // } catch (err) {
    //     console.error('Error generando resumen:', err);
    // }

    // === LISTA DE ORDENES ===
    console.log('Iniciando renderizado de', historial.length, 'ordenes');
    historial.forEach((orden, index) => {
        console.log('Procesando orden', index + 1, ':', orden.numero_orden || orden.numeroOrden);

        try {
        const item = document.createElement('div');
        item.className = 'historial-item';
        item.style.cssText = 'margin-bottom: 16px; padding: 0; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.1); display: block !important; visibility: visible !important;';

        // Construir lista de productos con detalles
        let productosHTML = '';
        if (orden.productos && orden.productos.length > 0) {
            productosHTML = '<div style="margin-top: 12px;"><strong style="color: var(--primary-dark);">📦 Productos Aplicados:</strong><ul style="margin: 8px 0; padding-left: 20px; color: var(--text-secondary);">';
            orden.productos.forEach(prod => {
                const volumenVal = parseFloat(prod.volumen) || parseFloat(prod.cantidad_total) || 0;
                const volumenText = volumenVal > 0 ? `${volumenVal.toFixed(2)} L` : 'N/A';
                const dosisText = prod.dosis || 'N/A';
                productosHTML += `<li><strong>${prod.nombre || 'Sin nombre'}</strong> - Dosis: ${dosisText} - Vol: ${volumenText}</li>`;
            });
            productosHTML += '</ul></div>';
        }

        // Información de operadores
        let operadoresHTML = '';
        if (orden.numeroOperadores === 2 && orden.operadores) {
            operadoresHTML = '<div style="margin-top: 12px;"><strong style="color: var(--primary-dark);">👥 Operadores:</strong><div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px;">';
            orden.operadores.forEach(op => {
                const lotesTexto = op.lotes && op.lotes.length > 0 ? op.lotes.map(l => l.lote).join(', ') : 'Sin lotes';
                const areaTexto = op.areaTotal ? op.areaTotal.toFixed(2) : '0.00';
                const color = op.id === 1 ? '#2e7d32' : '#f57c00';
                const unidadCaudal = op.unidadCaudal || (op.tipoTanque === 'LIQUIDO' ? 'LT/HA' : (op.tipoTanque === 'SOLIDO' ? 'KG/HA' : ''));
                operadoresHTML += `
                    <div style="background: ${op.id === 1 ? '#e8f5e9' : '#fff3e0'}; padding: 10px; border-radius: 8px; border: 2px solid ${color};">
                        <div style="font-weight: 600; color: ${color};">Operador ${op.id}: ${op.nombre || 'N/A'}</div>
                        <div style="font-size: 0.85rem; margin-top: 4px;">Máquina: ${op.maquina || 'N/A'} | Tanque: ${op.tipoTanque || 'N/A'}</div>
                        <div style="font-size: 0.85rem;">Boquilla: ${op.boquilla || 'N/A'} | Caudal: ${op.caudal || 'N/A'} ${unidadCaudal}</div>
                        <div style="font-size: 0.85rem;">Lotes: ${lotesTexto}</div>
                        <div style="font-size: 0.85rem; font-weight: 600;">Área: ${areaTexto} ha</div>
                    </div>
                `;
            });
            operadoresHTML += '</div></div>';
        }

        // Mostrar Bloques aplicados y Lotes
        let bloquesLotesHTML = '';
        const bloques = orden.bloquesAplicados || identificarBloques((orden.lote || '').split(', ').filter(l => l));
        const lotes = orden.lote || 'N/A';

        bloquesLotesHTML = `
            <div style="margin-top: 12px; padding: 12px; background: linear-gradient(to right, #e3f2fd, #ffffff); border-radius: 8px; border: 2px solid #2196f3;">
                <div style="display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start;">
                    <div style="flex: 1; min-width: 120px;">
                        <strong style="color: #1976d2;">🏗️ Bloques:</strong>
                        <div style="margin-top: 6px; display: flex; flex-wrap: wrap; gap: 6px;">
                            ${bloques.length > 0 ? bloques.map(b => `
                                <span style="display: inline-block; padding: 4px 12px; background: #2196f3; color: white; border-radius: 20px; font-weight: 600; font-size: 0.9rem;">
                                    Bloque ${b}
                                </span>
                            `).join('') : '<span style="color: #666;">N/A</span>'}
                        </div>
                    </div>
                    <div style="flex: 2; min-width: 200px;">
                        <strong style="color: #1976d2;">🗺️ Lotes:</strong>
                        <div style="margin-top: 6px; font-size: 0.9rem; color: var(--text-secondary); word-break: break-word;">
                            ${lotes}
                        </div>
                    </div>
                </div>
            </div>
        `;

        // Mostrar Excepciones si las hay
        let excepcionesHTML = '';
        if (orden.excepciones && orden.excepciones.length > 0) {
            excepcionesHTML = '<div style="margin-top: 12px;"><strong style="color: #f57c00;">⚠️ Sub-Aplicaciones (Excepciones):</strong>';
            orden.excepciones.forEach((exc, idx) => {
                const lotesExc = exc.lotes ? exc.lotes.join(', ') : 'N/A';
                const productosExc = exc.productos ? exc.productos.map(p => `${p.nombre} (${p.dosis})`).join(', ') : 'N/A';
                excepcionesHTML += `
                    <div style="background: #fff3e0; padding: 10px; border-radius: 8px; border: 2px solid #ffcc80; margin-top: 8px;">
                        <div style="font-weight: 600; color: #f57c00; margin-bottom: 4px;">Excepción #${idx + 1}</div>
                        <div style="font-size: 0.85rem;"><strong>Lotes:</strong> ${lotesExc}</div>
                        <div style="font-size: 0.85rem;"><strong>Operador:</strong> ${exc.operador || 'N/A'} | <strong>Máquina:</strong> ${exc.maquina || 'N/A'}</div>
                        <div style="font-size: 0.85rem;"><strong>Productos:</strong> ${productosExc}</div>
                        ${exc.comentarios ? `<div style="font-size: 0.85rem; font-style: italic; margin-top: 4px;">"${exc.comentarios}"</div>` : ''}
                    </div>
                `;
            });
            excepcionesHTML += '</div>';
        }

        // Fechas de ejecución
        const fechaEjecucion = orden.fechaEjecucion || orden.fechaConc || 'N/A';
        const diasEstimados = orden.diasEstimados || 1;
        const fechaCulminacion = orden.fechaCulminacion || 'N/A';

        // Cantidad de lotes y área
        const cantidadLotes = orden.lotes ? orden.lotes.length : (orden.lote ? orden.lote.split(',').filter(l => l.trim()).length : 0);
        const areaTotal = parseFloat(orden.area) || parseFloat(orden.area_total) || 0;

        // Productos resumen
        const productosNombres = orden.productos && orden.productos.length > 0
            ? orden.productos.map(p => p.nombre || p.nombre_producto).join(', ')
            : 'Sin productos';

        item.innerHTML = `
            <div class="historial-header" style="background: linear-gradient(135deg, var(--primary-color), var(--primary-dark)); color: white; padding: 14px 18px; border-radius: 10px 10px 0 0;">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 10px;">
                    <div>
                        <div class="historial-title" style="font-size: 1.3rem; font-weight: 700; margin-bottom: 6px;">${orden.numeroOrden || orden.numero_orden || `Orden #${index + 1}`}</div>
                        <div style="display: flex; flex-wrap: wrap; gap: 8px; font-size: 0.9rem;">
                            <span style="background: rgba(255,255,255,0.25); padding: 3px 10px; border-radius: 12px;">${orden.campania || 'N/A'}</span>
                            <span style="background: rgba(255,255,255,0.25); padding: 3px 10px; border-radius: 12px;">📅 ${orden.fechaOrden || orden.fecha_orden}</span>
                        </div>
                    </div>
                    <div style="text-align: right;">
                        <div style="font-size: 1.4rem; font-weight: 700;">${areaTotal.toFixed(2)} ha</div>
                        <div style="font-size: 0.85rem; opacity: 0.9;">${cantidadLotes} lote(s)</div>
                    </div>
                </div>
            </div>
            <div class="historial-info" style="background: white; padding: 14px 18px; border: 2px solid var(--border-color); border-top: none;">
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px; font-size: 0.95rem;">
                    <div><strong>🌾 Cultivo:</strong> ${orden.cultivo || 'Según lotes'}</div>
                    <div><strong>🧬 Variedad:</strong> ${orden.variedad || 'Según lotes'}</div>
                    <div><strong>👨‍🔬 Técnico:</strong> ${orden.tecnico || 'N/A'}</div>
                    <div><strong>✅ Autoriza:</strong> ${orden.autoriza || 'RICARDO'}</div>
                    <div><strong>🎯 Turno:</strong> ${orden.turnoRecomendado || orden.turno_recomendado || 'N/A'}</div>
                    <div><strong>📅 Ejecución:</strong> ${fechaEjecucion}</div>
                </div>
                <div style="margin-top: 10px; padding: 10px; background: #f5f5f5; border-radius: 6px;">
                    <strong>🗺️ Lotes:</strong> ${orden.lote || 'N/A'}
                </div>
                <div style="margin-top: 10px; padding: 10px; background: #e8f5e9; border-radius: 6px;">
                    <strong>📦 Productos:</strong> ${productosNombres}
                </div>
            </div>
            <div class="historial-actions" style="background: #f5f5f5; padding: 10px 16px; border-radius: 0 0 10px 10px; border: 2px solid var(--border-color); border-top: none; display: flex; gap: 8px; flex-wrap: wrap;">
                <button class="btn-secondary" onclick="toggleDetalleHistorial(${index})" style="padding: 8px 16px;">Ver Más</button>
                <button class="btn-success" onclick="exportarOrdenPDF(${index})" style="padding: 8px 16px;">PDF</button>
                <button class="btn-success" onclick="exportarOrdenExcel(${index})" style="padding: 8px 16px;">Excel</button>
                <button class="btn-danger" onclick="eliminarOrden(${orden.id})" style="padding: 8px 16px;">Eliminar</button>
            </div>
            <div id="detalle-historial-${index}" class="historial-detalle" style="display: none; background: #fafafa; padding: 16px 18px; border: 2px solid var(--border-color); border-top: none; margin-top: -2px;">
                <h4 style="color: var(--primary-dark); margin-bottom: 12px;">Detalles Completos</h4>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; padding: 12px; background: white; border-radius: 8px; margin-bottom: 12px;">
                    <div><strong>⏱️ Días Estimados:</strong> ${diasEstimados} día(s)</div>
                    <div><strong>🏁 Culminación:</strong> ${fechaCulminacion}</div>
                    <div><strong>🕐 Hora Orden:</strong> ${orden.horaOrden || orden.hora_orden || 'N/A'}</div>
                    <div><strong>🏠 Propiedad:</strong> ${orden.propiedad || 'RIO VERDE'}</div>
                </div>
                ${bloquesLotesHTML}
                ${operadoresHTML}
                ${productosHTML}
                ${excepcionesHTML}
            </div>
        `;

        container.appendChild(item);
        console.log('Orden', index + 1, 'agregada al DOM. Total elementos en container:', container.children.length);
        } catch (err) {
            console.error('Error procesando orden', index + 1, ':', err);
            console.error('Stack trace:', err.stack);
        }
    });

    console.log('Renderizado completado. Total items en container:', container.children.length);
    console.log('Container visible:', container.offsetHeight, 'px');

    // TEMPORALMENTE DESACTIVADO PARA DEBUG
    // Agregar Informe General Consolidado al final
    // try {
    //     agregarInformeGeneral(historial);
    // } catch (err) {
    //     console.error('Error agregando informe general:', err);
    // }
}

// TOGGLE PARA EXPANDIR/COLAPSAR DETALLES DEL HISTORIAL
function toggleDetalleHistorial(index) {
    const detalle = document.getElementById(`detalle-historial-${index}`);
    const icon = document.getElementById(`expand-icon-${index}`);

    if (detalle.style.display === 'none') {
        detalle.style.display = 'block';
        icon.textContent = '▲';
    } else {
        detalle.style.display = 'none';
        icon.textContent = '▼';
    }
}

// AGREGAR INFORME GENERAL CONSOLIDADO
function agregarInformeGeneral(historial) {
    if (historial.length === 0) return;

    const container = document.getElementById('historialContainer');

    // Calcular totales consolidados
    const consolidado = {};
    let areaTotal = 0;
    let ordenesTotales = historial.length;

    historial.forEach(orden => {
        // Sumar área total
        areaTotal += parseFloat(orden.area || 0);

        // Consolidar productos
        if (orden.productos && orden.productos.length > 0) {
            orden.productos.forEach(prod => {
                if (!consolidado[prod.nombre]) {
                    consolidado[prod.nombre] = {
                        nombre: prod.nombre,
                        ingredienteActivo: prod.ingredienteActivo || '',
                        segmento: prod.segmento || '',
                        volumenTotal: 0,
                        aplicaciones: 0
                    };
                }
                consolidado[prod.nombre].volumenTotal += parseFloat(prod.volumen || 0);
                consolidado[prod.nombre].aplicaciones += 1;
            });
        }
    });

    // Convertir consolidado a array y ordenar por volumen total
    const productosConsolidados = Object.values(consolidado).sort((a, b) => b.volumenTotal - a.volumenTotal);

    // Crear HTML del informe
    const informeDiv = document.createElement('div');
    informeDiv.className = 'informe-general';
    informeDiv.style.cssText = 'margin-top: 30px; padding: 20px; background: linear-gradient(135deg, #f5f5f5, #e8f5e9); border: 3px solid var(--primary-color); border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.15);';

    let productosTableHTML = '';
    if (productosConsolidados.length > 0) {
        productosTableHTML = `
            <table style="width: 100%; border-collapse: collapse; margin-top: 16px; background: white; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
                <thead>
                    <tr style="background: linear-gradient(135deg, var(--primary-color), var(--primary-dark)); color: white;">
                        <th style="padding: 12px; text-align: left; border: 1px solid rgba(255,255,255,0.2);">#</th>
                        <th style="padding: 12px; text-align: left; border: 1px solid rgba(255,255,255,0.2);">Producto</th>
                        <th style="padding: 12px; text-align: left; border: 1px solid rgba(255,255,255,0.2);">Ingrediente Activo</th>
                        <th style="padding: 12px; text-align: left; border: 1px solid rgba(255,255,255,0.2);">Segmento</th>
                        <th style="padding: 12px; text-align: center; border: 1px solid rgba(255,255,255,0.2);">Aplicaciones</th>
                        <th style="padding: 12px; text-align: right; border: 1px solid rgba(255,255,255,0.2);">Volumen Total (L)</th>
                    </tr>
                </thead>
                <tbody>
        `;

        productosConsolidados.forEach((prod, idx) => {
            const rowColor = idx % 2 === 0 ? '#ffffff' : '#f9f9f9';
            productosTableHTML += `
                <tr style="background: ${rowColor}; border-bottom: 1px solid #e0e0e0;">
                    <td style="padding: 10px; border: 1px solid #e0e0e0; font-weight: 600; color: var(--primary-dark);">${idx + 1}</td>
                    <td style="padding: 10px; border: 1px solid #e0e0e0; font-weight: 600;">${prod.nombre}</td>
                    <td style="padding: 10px; border: 1px solid #e0e0e0; font-size: 0.9rem; color: var(--text-secondary);">${prod.ingredienteActivo || 'N/A'}</td>
                    <td style="padding: 10px; border: 1px solid #e0e0e0; font-size: 0.9rem;">${prod.segmento || 'N/A'}</td>
                    <td style="padding: 10px; border: 1px solid #e0e0e0; text-align: center; font-weight: 600; color: #1976d2;">${prod.aplicaciones}</td>
                    <td style="padding: 10px; border: 1px solid #e0e0e0; text-align: right; font-weight: 700; color: var(--primary-dark); font-size: 1.05rem;">${prod.volumenTotal.toFixed(2)}</td>
                </tr>
            `;
        });

        productosTableHTML += `
                </tbody>
            </table>
        `;
    } else {
        productosTableHTML = '<p style="text-align: center; color: var(--text-secondary); margin-top: 16px;">No hay productos registrados en las órdenes.</p>';
    }

    informeDiv.innerHTML = `
        <div style="text-align: center; margin-bottom: 20px;">
            <h2 style="color: var(--primary-dark); font-size: 1.8rem; margin-bottom: 8px; text-shadow: 1px 1px 2px rgba(0,0,0,0.1);">
                📊 INFORME GENERAL CONSOLIDADO
            </h2>
            <p style="color: var(--text-secondary); font-size: 1rem;">Resumen de todas las aplicaciones registradas</p>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; margin-bottom: 20px;">
            <div style="background: white; padding: 16px; border-radius: 10px; border: 2px solid var(--primary-color); text-align: center; box-shadow: 0 2px 6px rgba(0,0,0,0.1);">
                <div style="font-size: 2.5rem; font-weight: 700; color: var(--primary-dark); margin-bottom: 4px;">${ordenesTotales}</div>
                <div style="font-size: 0.95rem; color: var(--text-secondary); font-weight: 600;">Órdenes Totales</div>
            </div>
            <div style="background: white; padding: 16px; border-radius: 10px; border: 2px solid #2e7d32; text-align: center; box-shadow: 0 2px 6px rgba(0,0,0,0.1);">
                <div style="font-size: 2.5rem; font-weight: 700; color: #2e7d32; margin-bottom: 4px;">${areaTotal.toFixed(2)}</div>
                <div style="font-size: 0.95rem; color: var(--text-secondary); font-weight: 600;">Hectáreas Totales</div>
            </div>
            <div style="background: white; padding: 16px; border-radius: 10px; border: 2px solid #1976d2; text-align: center; box-shadow: 0 2px 6px rgba(0,0,0,0.1);">
                <div style="font-size: 2.5rem; font-weight: 700; color: #1976d2; margin-bottom: 4px;">${productosConsolidados.length}</div>
                <div style="font-size: 0.95rem; color: var(--text-secondary); font-weight: 600;">Productos Diferentes</div>
            </div>
        </div>

        <div style="background: white; padding: 16px; border-radius: 10px; border: 2px solid var(--border-color); margin-bottom: 16px;">
            <h3 style="color: var(--primary-dark); margin-bottom: 12px; font-size: 1.3rem;">📦 Productos Consolidados</h3>
            ${productosTableHTML}
        </div>

        <div style="display: flex; gap: 12px; flex-wrap: wrap; justify-content: center; margin-top: 20px;">
            <button class="btn-success" onclick="imprimirInformeGeneral()" style="flex: 1; min-width: 180px; font-size: 1.05rem; padding: 12px 20px;">
                🖨️ Imprimir Informe
            </button>
            <button class="btn-success" onclick="exportarInformeGeneralPDF()" style="flex: 1; min-width: 180px; font-size: 1.05rem; padding: 12px 20px;">
                📄 Exportar PDF
            </button>
            <button class="btn-success" onclick="exportarInformeGeneralExcel()" style="flex: 1; min-width: 180px; font-size: 1.05rem; padding: 12px 20px;">
                📊 Exportar Excel
            </button>
        </div>
    `;

    container.appendChild(informeDiv);
}

// IMPRIMIR INFORME GENERAL
function imprimirInformeGeneral() {
    const informeDiv = document.querySelector('.informe-general');
    if (!informeDiv) {
        alert('No hay informe general para imprimir');
        return;
    }

    const ventanaImpresion = window.open('', '_blank');
    ventanaImpresion.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Informe General Consolidado</title>
            ${typeof estilosMarcaDocumento === 'function' ? estilosMarcaDocumento() : ''}
            <style>
                @media print {
                    @page { size: letter; margin: 1cm; }
                }
                body {
                    font-family: Arial, sans-serif;
                    padding: 20px;
                    max-width: 1200px;
                    margin: 0 auto;
                }
                h2 {
                    color: #2e7d32;
                    text-align: center;
                    margin-bottom: 10px;
                }
                table {
                    width: 100%;
                    border-collapse: collapse;
                    margin: 20px 0;
                }
                th, td {
                    border: 1px solid #ddd;
                    padding: 10px;
                    text-align: left;
                }
                th {
                    background-color: #2e7d32;
                    color: white;
                    font-weight: bold;
                }
                tr:nth-child(even) {
                    background-color: #f9f9f9;
                }
                .stats {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 20px;
                    margin: 20px 0;
                }
                .stat-card {
                    border: 2px solid #2e7d32;
                    border-radius: 8px;
                    padding: 15px;
                    text-align: center;
                }
                .stat-value {
                    font-size: 2rem;
                    font-weight: bold;
                    color: #2e7d32;
                }
                .stat-label {
                    color: #666;
                    margin-top: 5px;
                }
            </style>
        </head>
        <body>
            ${typeof cabeceraDocumentoHtml === 'function' ? cabeceraDocumentoHtml('INFORME_CONSOLIDADO', 'Informe General Consolidado', new Date().toLocaleDateString('es-BO')) : ''}
            ${informeDiv.innerHTML}
            ${typeof pieDocumentoHtml === 'function' ? '<div style="margin-top:24px;border-top:1px solid #ddd;padding-top:6px">' + pieDocumentoHtml('Hacienda Río Verde') + '</div>' : ''}
            <script>
                window.onload = function() {
                    window.print();
                    // window.close(); // Descomentar si deseas que se cierre automáticamente
                };
            </script>
        </body>
        </html>
    `);
    ventanaImpresion.document.close();
}

// EXPORTAR INFORME GENERAL A PDF
function exportarInformeGeneralPDF() {
    const historial = window.historialOrdenes || [];

    if (historial.length === 0) {
        alert('No hay ordenes para generar el informe');
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('l', 'mm', 'letter'); // Formato horizontal (landscape) carta

    // Encabezado
    doc.setFillColor(102, 187, 106);
    doc.rect(0, 0, 280, 25, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.setFont(undefined, 'bold');
    doc.text('INFORME GENERAL CONSOLIDADO', 140, 15, { align: 'center' });

    // Calcular totales
    const consolidado = {};
    let areaTotal = 0;

    historial.forEach(orden => {
        areaTotal += parseFloat(orden.area || 0);

        if (orden.productos && orden.productos.length > 0) {
            orden.productos.forEach(prod => {
                if (!consolidado[prod.nombre]) {
                    consolidado[prod.nombre] = {
                        nombre: prod.nombre,
                        ingredienteActivo: prod.ingredienteActivo || '',
                        segmento: prod.segmento || '',
                        volumenTotal: 0,
                        aplicaciones: 0
                    };
                }
                consolidado[prod.nombre].volumenTotal += parseFloat(prod.volumen || 0);
                consolidado[prod.nombre].aplicaciones += 1;
            });
        }
    });

    const productosConsolidados = Object.values(consolidado).sort((a, b) => b.volumenTotal - a.volumenTotal);

    // Estadísticas
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(12);
    let y = 35;

    doc.setFont(undefined, 'bold');
    doc.text(`Órdenes Totales: ${historial.length}`, 20, y);
    doc.text(`Hectáreas Totales: ${areaTotal.toFixed(2)} ha`, 100, y);
    doc.text(`Productos Diferentes: ${productosConsolidados.length}`, 200, y);

    y += 15;

    // Tabla de productos consolidados
    const productosData = productosConsolidados.map((p, i) => [
        i + 1,
        p.nombre,
        p.ingredienteActivo || 'N/A',
        p.segmento || 'N/A',
        p.aplicaciones,
        p.volumenTotal.toFixed(2)
    ]);

    doc.autoTable({
        startY: y,
        head: [['#', 'Producto', 'Ingrediente Activo', 'Segmento', 'Aplicaciones', 'Volumen Total (L)']],
        body: productosData,
        theme: 'grid',
        headStyles: {
            fillColor: [102, 187, 106],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            halign: 'center'
        },
        columnStyles: {
            0: { halign: 'center', cellWidth: 15 },
            1: { halign: 'left', cellWidth: 60 },
            2: { halign: 'left', cellWidth: 60 },
            3: { halign: 'left', cellWidth: 40 },
            4: { halign: 'center', cellWidth: 30 },
            5: { halign: 'right', cellWidth: 35 }
        },
        alternateRowStyles: { fillColor: [232, 245, 233] }
    });

    // Guardar PDF
    const fecha = new Date().toISOString().split('T')[0];
    doc.save(`informe_general_${fecha}.pdf`);
}

// EXPORTAR INFORME GENERAL A EXCEL
function exportarInformeGeneralExcel() {
    const historial = window.historialOrdenes || [];

    if (historial.length === 0) {
        alert('No hay ordenes para generar el informe');
        return;
    }

    // Calcular consolidado
    const consolidado = {};
    let areaTotal = 0;

    historial.forEach(orden => {
        areaTotal += parseFloat(orden.area || 0);

        if (orden.productos && orden.productos.length > 0) {
            orden.productos.forEach(prod => {
                if (!consolidado[prod.nombre]) {
                    consolidado[prod.nombre] = {
                        nombre: prod.nombre,
                        ingredienteActivo: prod.ingredienteActivo || '',
                        segmento: prod.segmento || '',
                        volumenTotal: 0,
                        aplicaciones: 0
                    };
                }
                consolidado[prod.nombre].volumenTotal += parseFloat(prod.volumen || 0);
                consolidado[prod.nombre].aplicaciones += 1;
            });
        }
    });

    const productosConsolidados = Object.values(consolidado).sort((a, b) => b.volumenTotal - a.volumenTotal);

    // Crear datos para Excel
    let excelData = [];

    // Encabezado
    excelData.push(['INFORME GENERAL CONSOLIDADO']);
    excelData.push([]);

    // Estadísticas
    excelData.push(['RESUMEN GENERAL']);
    excelData.push(['Órdenes Totales', historial.length]);
    excelData.push(['Hectáreas Totales', areaTotal.toFixed(2)]);
    excelData.push(['Productos Diferentes', productosConsolidados.length]);
    excelData.push([]);

    // Tabla de productos
    excelData.push(['PRODUCTOS CONSOLIDADOS']);
    excelData.push(['#', 'Producto', 'Ingrediente Activo', 'Segmento', 'Aplicaciones', 'Volumen Total (L)']);

    productosConsolidados.forEach((prod, idx) => {
        excelData.push([
            idx + 1,
            prod.nombre,
            prod.ingredienteActivo || 'N/A',
            prod.segmento || 'N/A',
            prod.aplicaciones,
            prod.volumenTotal.toFixed(2)
        ]);
    });

    // Crear workbook y worksheet
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(excelData);

    // Ajustar anchos de columna
    ws['!cols'] = [
        { wch: 5 },
        { wch: 40 },
        { wch: 40 },
        { wch: 25 },
        { wch: 15 },
        { wch: 20 }
    ];

    XLSX.utils.book_append_sheet(wb, ws, 'Informe General');

    // Descargar archivo
    const fecha = new Date().toISOString().split('T')[0];
    XLSX.writeFile(wb, `informe_general_${fecha}.xlsx`);
}

// FILTRAR HISTORIAL
function filtrarHistorial() {
    const busqueda = document.getElementById('buscarHistorial').value.toLowerCase();
    const fecha = document.getElementById('filtroFecha').value;

    const items = document.querySelectorAll('.historial-item');

    items.forEach(item => {
        const texto = item.textContent.toLowerCase();
        const cumpleBusqueda = texto.includes(busqueda);
        const cumpleFecha = !fecha || item.querySelector('.historial-fecha').textContent === fecha;

        item.style.display = (cumpleBusqueda && cumpleFecha) ? 'block' : 'none';
    });
}

// VER ORDEN
function verOrden(index) {
    const historial = window.historialOrdenes || [];
    const orden = historial[index];

    if (!orden) return;

    // Cambiar a tab de nueva orden
    showTab('nueva-orden');
    document.querySelectorAll('.tab-btn')[0].click();

    // Llenar formulario con datos (solo campos que existen)
    const setValueSafe = (id, value) => {
        const elem = document.getElementById(id);
        if (elem && value !== undefined) elem.value = value;
    };

    setValueSafe('fechaOrden', orden.fechaOrden);
    setValueSafe('horaOrden', orden.horaOrden);
    setValueSafe('fechaEjecucion', orden.fechaEjecucion);
    setValueSafe('propiedad', orden.propiedad);
    setValueSafe('campania', orden.campania);
    setValueSafe('tecnico', orden.tecnico);
    setValueSafe('comentariosSupervisor', orden.comentariosSupervisor);

    // Cargar productos
    document.getElementById('productosContainer').innerHTML = '';
    productosCounter = 0;

    orden.productos.forEach(producto => {
        agregarProducto();
        const selectElem = document.getElementById(`producto-select-${productosCounter}`);
        const dosisElem = document.getElementById(`dosis-${productosCounter}`);

        selectElem.value = producto.nombre;
        dosisElem.value = producto.dosis;
        calcularVolumen(productosCounter);
    });

    // Cargar firmas
    if (orden.firmaRecepcion) {
        const canvasRecepcion = document.getElementById('firmaRecepcion');
        const ctxRecepcion = canvasRecepcion.getContext('2d');
        const imgRecepcion = new Image();
        imgRecepcion.onload = function() {
            ctxRecepcion.drawImage(imgRecepcion, 0, 0);
        };
        imgRecepcion.src = orden.firmaRecepcion;
    }

    if (orden.firmaOperador) {
        const canvasOperador = document.getElementById('firmaOperador');
        const ctxOperador = canvasOperador.getContext('2d');
        const imgOperador = new Image();
        imgOperador.onload = function() {
            ctxOperador.drawImage(imgOperador, 0, 0);
        };
        imgOperador.src = orden.firmaOperador;
    }
}

// ELIMINAR ORDEN
async function eliminarOrden(ordenId) {
    if (!confirm('¿Estas seguro de eliminar esta orden?')) return;

    try {
        const response = await fetch(`/api/ordenes/${ordenId}`, {
            method: 'DELETE'
        });

        const result = await response.json();

        if (response.ok && result.success) {
            alert('Orden eliminada exitosamente');
            cargarHistorial();
        } else {
            alert('Error al eliminar la orden: ' + (result.error || 'Error desconocido'));
        }
    } catch (error) {
        console.error('Error de conexion:', error);
        alert('Error de conexion con el servidor');
    }
}

// EXPORTAR PDF
function exportarPDF() {
    const datos = obtenerDatosFormulario();
    generarPDF(datos);
}

function exportarOrdenPDF(index) {
    // Usar historial global cargado desde el servidor
    const historial = window.historialOrdenes || [];
    const datos = historial[index];
    if (datos) {
        generarPDF(datos);
    } else {
        alert('Error: No se encontro la orden');
    }
}

function generarPDF(datos) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'mm', 'letter'); // Formato carta vertical

    const pageWidth = 216; // Ancho carta en mm
    const margin = 15;
    const contentWidth = pageWidth - (margin * 2);

    // Encabezado con logo - colores verdes
    doc.setFillColor(102, 187, 106);
    doc.rect(0, 0, pageWidth, 28, 'F');

    // Agregar logo
    try {
        const logoImg = new Image();
        logoImg.src = '/public/assets/images/lasierra360-logo.png';
        doc.addImage(logoImg, 'WEBP', margin, 4, 20, 20);
    } catch (e) {
        console.log('Logo no disponible');
    }

    // Título y número de orden
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont(undefined, 'bold');
    doc.text('ORDEN DE APLICACIÓN', pageWidth / 2, 12, { align: 'center' });

    doc.setFontSize(12);
    doc.text(datos.numeroOrden || 'Sin número', pageWidth / 2, 22, { align: 'center' });

    // Información general
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(9);
    let y = 35;

    // Fila 1: Fechas
    doc.setFont(undefined, 'bold');
    doc.text('Fecha Orden:', margin, y);
    doc.setFont(undefined, 'normal');
    doc.text(`${datos.fechaOrden} ${datos.horaOrden || ''}`, margin + 28, y);

    doc.setFont(undefined, 'bold');
    doc.text('Fecha Ejecución:', 80, y);
    doc.setFont(undefined, 'normal');
    doc.text(`${datos.fechaEjecucion || 'N/A'}`, 110, y);

    doc.setFont(undefined, 'bold');
    doc.text('Días Est.:', 145, y);
    doc.setFont(undefined, 'normal');
    doc.text(`${datos.diasEstimados || 1}`, 162, y);

    doc.setFont(undefined, 'bold');
    doc.text('Culminación:', 170, y);
    doc.setFont(undefined, 'normal');
    doc.text(`${datos.fechaCulminacion || 'N/A'}`, 190, y);

    y += 6;

    // Fila 2: Propiedad, Campaña, Turno
    doc.setFont(undefined, 'bold');
    doc.text('Propiedad:', margin, y);
    doc.setFont(undefined, 'normal');
    doc.text(`${datos.propiedad || 'RIO VERDE'}`, margin + 23, y);

    doc.setFont(undefined, 'bold');
    doc.text('Campaña:', 70, y);
    doc.setFont(undefined, 'normal');
    doc.text(`${datos.campania || 'N/A'}`, 92, y);

    doc.setFont(undefined, 'bold');
    doc.text('Turno:', 130, y);
    doc.setFont(undefined, 'normal');
    const turno = datos.turnoRecomendado || 'N/A';
    doc.text(turno.length > 25 ? turno.substring(0, 25) + '...' : turno, 145, y);

    y += 6;

    // Fila 3: Técnico, Cultivo, Variedad, Ciclo
    doc.setFont(undefined, 'bold');
    doc.text('Técnico:', margin, y);
    doc.setFont(undefined, 'normal');
    doc.text(`${datos.tecnico || 'N/A'}`, margin + 18, y);

    doc.setFont(undefined, 'bold');
    doc.text('Cultivo:', 60, y);
    doc.setFont(undefined, 'normal');
    doc.text(`${datos.cultivo || 'N/A'}`, 78, y);

    doc.setFont(undefined, 'bold');
    doc.text('Variedad:', 110, y);
    doc.setFont(undefined, 'normal');
    doc.text(`${datos.variedad || 'N/A'}`, 130, y);

    doc.setFont(undefined, 'bold');
    doc.text('Ciclo:', 160, y);
    doc.setFont(undefined, 'normal');
    doc.text(`${datos.cicloVariedad || 'N/A'}`, 173, y);

    y += 6;

    // Fila 4: Autoriza, Área Total
    doc.setFont(undefined, 'bold');
    doc.text('Autoriza:', margin, y);
    doc.setFont(undefined, 'normal');
    doc.text(`${datos.autoriza || 'N/A'}`, margin + 20, y);

    doc.setFont(undefined, 'bold');
    doc.text('Área Total:', 80, y);
    doc.setFont(undefined, 'normal');
    const areaTotal = typeof datos.area === 'number' ? datos.area.toFixed(2) : datos.area;
    doc.text(`${areaTotal || '0.00'} ha`, 102, y);

    y += 8;

    // Sección de Bloques y Lotes
    doc.setFillColor(232, 245, 233);
    doc.rect(margin, y - 3, contentWidth, 12, 'F');

    doc.setFont(undefined, 'bold');
    doc.setFontSize(9);
    doc.text('BLOQUES:', margin + 2, y + 2);

    const bloques = datos.bloquesAplicados || [];
    doc.setFont(undefined, 'normal');
    doc.text(bloques.length > 0 ? bloques.join(', ') : 'N/A', margin + 22, y + 2);

    doc.setFont(undefined, 'bold');
    doc.text('LOTES:', margin + 2, y + 7);
    doc.setFont(undefined, 'normal');
    const lotesTexto = datos.lote || 'N/A';
    const lotesRecortados = lotesTexto.length > 100 ? lotesTexto.substring(0, 100) + '...' : lotesTexto;
    doc.text(lotesRecortados, margin + 16, y + 7);

    y += 14;

    // Información de Operadores
    const numOps = datos.numeroOperadores || 1;
    const operadores = datos.operadores || [];

    if (numOps === 1 && operadores.length > 0) {
        const op = operadores[0];
        const unidadCaudal = op.unidadCaudal || (op.tipoTanque === 'LIQUIDO' ? 'LT/HA' : (op.tipoTanque === 'SOLIDO' ? 'KG/HA' : ''));

        doc.setFont(undefined, 'bold');
        doc.text('Operador:', margin, y);
        doc.setFont(undefined, 'normal');
        doc.text(`${op.nombre || 'N/A'}`, margin + 22, y);

        doc.setFont(undefined, 'bold');
        doc.text('Máquina:', 70, y);
        doc.setFont(undefined, 'normal');
        doc.text(`${op.maquina || 'N/A'}`, 88, y);

        doc.setFont(undefined, 'bold');
        doc.text('Tanque:', 110, y);
        doc.setFont(undefined, 'normal');
        doc.text(`${op.tipoTanque || 'N/A'}`, 128, y);

        y += 6;

        doc.setFont(undefined, 'bold');
        doc.text('Boquilla:', margin, y);
        doc.setFont(undefined, 'normal');
        doc.text(`${op.boquilla || 'N/A'}`, margin + 22, y);

        doc.setFont(undefined, 'bold');
        doc.text('Caudal:', 70, y);
        doc.setFont(undefined, 'normal');
        doc.text(`${op.caudal || 'N/A'} ${unidadCaudal}`, 88, y);

        y += 8;
    } else if (numOps === 2) {
        // Dos operadores
        operadores.forEach((op, idx) => {
            const color = idx === 0 ? [232, 245, 233] : [255, 243, 224];
            const unidadCaudal = op.unidadCaudal || (op.tipoTanque === 'LIQUIDO' ? 'LT/HA' : (op.tipoTanque === 'SOLIDO' ? 'KG/HA' : ''));
            doc.setFillColor(...color);
            doc.rect(margin, y - 3, contentWidth, 12, 'F');

            doc.setFont(undefined, 'bold');
            doc.setTextColor(idx === 0 ? 67 : 245, idx === 0 ? 160 : 124, idx === 0 ? 71 : 0);
            doc.text(`OPERADOR ${idx + 1}:`, margin + 2, y + 2);

            doc.setTextColor(0, 0, 0);
            doc.setFont(undefined, 'normal');
            doc.text(`${op.nombre || 'N/A'} | Máq: ${op.maquina || 'N/A'} | Tanque: ${op.tipoTanque || 'N/A'}`, margin + 35, y + 2);
            doc.text(`Boq: ${op.boquilla || 'N/A'} | Caudal: ${op.caudal || 'N/A'} ${unidadCaudal}`, margin + 35, y + 7);

            const lotesOp = op.lotes || [];
            const areaOp = op.areaTotal || 0;
            doc.setFontSize(8);
            doc.text(`Lotes: ${lotesOp.map(l => l.lote).join(', ') || 'N/A'} (${areaOp.toFixed(2)} ha)`, margin + 35, y + 12);
            doc.setFontSize(9);

            y += 16;
        });
    }

    // Tabla de productos
    const productosData = datos.productos.map((p, i) => [
        i + 1,
        p.nombre,
        p.ingredienteActivo || 'N/A',
        p.segmento || 'N/A',
        p.dosis ? p.dosis.toFixed(2) : '0.00',
        p.volumen ? p.volumen.toFixed(2) : '0.00'
    ]);

    doc.autoTable({
        startY: y,
        head: [['#', 'PRODUCTO', 'INGREDIENTE ACTIVO', 'SEGMENTO', 'DOSIS (Lt/Kg/Ha)', 'VOLUMEN TOTAL']],
        body: productosData,
        theme: 'grid',
        headStyles: {
            fillColor: [102, 187, 106],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            fontSize: 8,
            halign: 'center'
        },
        bodyStyles: {
            fontSize: 8
        },
        columnStyles: {
            0: { halign: 'center', cellWidth: 10 },
            1: { halign: 'left', cellWidth: 40 },
            2: { halign: 'left', cellWidth: 45 },
            3: { halign: 'left', cellWidth: 30 },
            4: { halign: 'center', cellWidth: 25 },
            5: { halign: 'center', cellWidth: 25 }
        },
        alternateRowStyles: { fillColor: [232, 245, 233] },
        margin: { left: margin, right: margin }
    });

    y = doc.lastAutoTable.finalY + 5;

    // Excepciones (Sub-Aplicaciones)
    if (datos.excepciones && datos.excepciones.length > 0) {
        doc.setFillColor(255, 243, 224);
        doc.rect(margin, y, contentWidth, 8, 'F');
        doc.setFont(undefined, 'bold');
        doc.setFontSize(10);
        doc.setTextColor(245, 124, 0);
        doc.text('SUB-APLICACIONES (EXCEPCIONES)', pageWidth / 2, y + 5, { align: 'center' });
        y += 10;

        datos.excepciones.forEach((exc, idx) => {
            doc.setTextColor(0, 0, 0);
            doc.setFont(undefined, 'bold');
            doc.setFontSize(9);
            doc.text(`Excepción #${idx + 1}`, margin, y);

            doc.setFont(undefined, 'normal');
            doc.setFontSize(8);
            y += 4;
            doc.text(`Operador: ${exc.operador || 'N/A'} | Máquina: ${exc.maquina || 'N/A'} | Área: ${exc.area || '0.00'} ha`, margin, y);
            y += 4;
            doc.text(`Lotes: ${exc.lotes ? exc.lotes.join(', ') : 'N/A'}`, margin, y);
            y += 4;

            if (exc.productos && exc.productos.length > 0) {
                doc.text(`Productos: ${exc.productos.map(p => `${p.nombre} (${p.dosis})`).join(', ')}`, margin, y);
                y += 4;
            }

            if (exc.comentarios) {
                doc.setFont(undefined, 'italic');
                doc.text(`"${exc.comentarios}"`, margin, y);
                y += 4;
            }
            y += 2;
        });
    }

    // Comentarios del supervisor
    if (datos.comentariosSupervisor) {
        doc.setFont(undefined, 'bold');
        doc.setFontSize(9);
        doc.text('Comentarios del Supervisor:', margin, y);
        y += 4;
        doc.setFont(undefined, 'normal');
        doc.setFontSize(8);
        const comentarios = doc.splitTextToSize(datos.comentariosSupervisor, contentWidth);
        doc.text(comentarios, margin, y);
        y += comentarios.length * 4 + 2;
    }

    // Firmas
    if (y < 240) {
        y += 5;
        doc.setDrawColor(200, 200, 200);
        doc.line(margin, y, margin + 70, y);
        doc.line(pageWidth - margin - 70, y, pageWidth - margin, y);

        y += 5;
        doc.setFont(undefined, 'bold');
        doc.setFontSize(9);
        doc.text('Firma Recepción', margin + 25, y);
        doc.text('Firma Operador', pageWidth - margin - 45, y);

        if (datos.firmaRecepcion && datos.firmaRecepcion !== 'data:,') {
            try {
                doc.addImage(datos.firmaRecepcion, 'PNG', margin, y - 30, 70, 25);
            } catch (e) {
                console.log('Firma recepción no disponible');
            }
        }
        if (datos.firmaOperador && datos.firmaOperador !== 'data:,') {
            try {
                doc.addImage(datos.firmaOperador, 'PNG', pageWidth - margin - 70, y - 30, 70, 25);
            } catch (e) {
                console.log('Firma operador no disponible');
            }
        }
    }

    // Pie de página
    doc.setFontSize(7);
    doc.setTextColor(128, 128, 128);
    doc.text(`Generado: ${new Date().toLocaleString('es-ES')}`, margin, 270);
    doc.text('Sistema de Órdenes de Aplicación - LASIERRA360', pageWidth - margin, 270, { align: 'right' });

    // Descargar
    const numeroOrdenSafe = (datos.numeroOrden || 'SinNumero').replace(/[/\\?%*:|"<>]/g, '-');
    doc.save(`Orden_${numeroOrdenSafe}_${datos.fechaOrden}.pdf`);
}

// EXPORTAR EXCEL
function exportarExcel() {
    const datos = obtenerDatosFormulario();
    generarExcel(datos);
}

function exportarOrdenExcel(index) {
    const historial = window.historialOrdenes || [];
    const datos = historial[index];
    if (datos) {
        generarExcel(datos);
    } else {
        alert('Error: No se encontro la orden');
    }
}

function generarExcel(datos) {
    const wb = XLSX.utils.book_new();

    // Hoja de información general
    const infoData = [
        ['ORDEN DE APLICACIÓN - ' + (datos.numeroOrden || 'Sin número')],
        [],
        ['INFORMACIÓN GENERAL'],
        ['Fecha Orden', datos.fechaOrden, 'Hora', datos.horaOrden || 'N/A'],
        ['Fecha Ejecución', datos.fechaEjecucion || 'N/A', 'Días Estimados', datos.diasEstimados || 1],
        ['Fecha Culminación', datos.fechaCulminacion || 'N/A'],
        [],
        ['Propiedad', datos.propiedad || 'RIO VERDE', 'Campaña', datos.campania || 'N/A'],
        ['Turno Recomendado', datos.turnoRecomendado || 'N/A'],
        ['Técnico', datos.tecnico || 'N/A', 'Autoriza', datos.autoriza || 'N/A'],
        ['Cultivo', datos.cultivo || 'N/A', 'Variedad', datos.variedad || 'N/A'],
        ['Ciclo Variedad', datos.cicloVariedad || 'N/A'],
        ['Área Total', (datos.area || 0) + ' ha'],
        [],
        ['BLOQUES APLICADOS', (datos.bloquesAplicados || []).join(', ') || 'N/A'],
        ['LOTES', datos.lote || 'N/A'],
        []
    ];

    // Información de operadores
    if (datos.numeroOperadores === 2 && datos.operadores) {
        infoData.push(['OPERADORES']);
        datos.operadores.forEach((op, idx) => {
            const lotesOp = op.lotes ? op.lotes.map(l => l.lote).join(', ') : 'N/A';
            const areaOp = op.areaTotal ? op.areaTotal.toFixed(2) : '0.00';
            const unidadCaudal = op.unidadCaudal || (op.tipoTanque === 'LIQUIDO' ? 'LT/HA' : (op.tipoTanque === 'SOLIDO' ? 'KG/HA' : ''));
            infoData.push([`Operador ${idx + 1}`, op.nombre || 'N/A', 'Máquina', op.maquina || 'N/A']);
            infoData.push(['Tipo Tanque', op.tipoTanque || 'N/A', 'Boquilla', op.boquilla || 'N/A']);
            infoData.push(['Caudal', `${op.caudal || 'N/A'} ${unidadCaudal}`, 'Área', areaOp + ' ha']);
            infoData.push(['Lotes Asignados', lotesOp]);
            infoData.push([]);
        });
    } else if (datos.operadores && datos.operadores.length > 0) {
        const op = datos.operadores[0];
        const unidadCaudal = op.unidadCaudal || (op.tipoTanque === 'LIQUIDO' ? 'LT/HA' : (op.tipoTanque === 'SOLIDO' ? 'KG/HA' : ''));
        infoData.push(['OPERADOR']);
        infoData.push(['Nombre', op.nombre || 'N/A', 'Máquina', op.maquina || 'N/A']);
        infoData.push(['Tipo Tanque', op.tipoTanque || 'N/A', 'Boquilla', op.boquilla || 'N/A']);
        infoData.push(['Caudal', `${op.caudal || 'N/A'} ${unidadCaudal}`]);
        infoData.push([]);
    }

    // Productos
    infoData.push(['PRODUCTOS APLICADOS']);
    infoData.push(['#', 'PRODUCTO', 'INGREDIENTE ACTIVO', 'SEGMENTO', 'DOSIS (Lt/Kg/Ha)', 'VOLUMEN TOTAL']);

    datos.productos.forEach((p, i) => {
        infoData.push([
            i + 1,
            p.nombre,
            p.ingredienteActivo || 'N/A',
            p.segmento || 'N/A',
            p.dosis || 0,
            p.volumen || 0
        ]);
    });

    // Excepciones
    if (datos.excepciones && datos.excepciones.length > 0) {
        infoData.push([]);
        infoData.push(['SUB-APLICACIONES (EXCEPCIONES)']);

        datos.excepciones.forEach((exc, idx) => {
            infoData.push([`Excepción #${idx + 1}`]);
            infoData.push(['Lotes', exc.lotes ? exc.lotes.join(', ') : 'N/A']);
            infoData.push(['Operador', exc.operador || 'N/A', 'Máquina', exc.maquina || 'N/A']);
            infoData.push(['Área', exc.area || '0.00', 'Comentarios', exc.comentarios || '']);

            if (exc.productos && exc.productos.length > 0) {
                infoData.push(['Productos de Excepción:']);
                exc.productos.forEach(p => {
                    infoData.push(['', p.nombre, 'Dosis:', p.dosis, 'Volumen:', p.volumen || 0]);
                });
            }
            infoData.push([]);
        });
    }

    // Comentarios del supervisor
    if (datos.comentariosSupervisor) {
        infoData.push([]);
        infoData.push(['COMENTARIOS DEL SUPERVISOR']);
        infoData.push([datos.comentariosSupervisor]);
    }

    const ws = XLSX.utils.aoa_to_sheet(infoData);

    // Ajustar anchos de columna
    ws['!cols'] = [
        { wch: 20 },
        { wch: 30 },
        { wch: 20 },
        { wch: 30 },
        { wch: 20 },
        { wch: 20 }
    ];

    XLSX.utils.book_append_sheet(wb, ws, 'Orden');

    // Descargar
    const numeroOrdenSafe = (datos.numeroOrden || 'SinNumero').replace(/[/\\?%*:|"<>]/g, '-');
    XLSX.writeFile(wb, `Orden_${numeroOrdenSafe}_${datos.fechaOrden}.xlsx`);
}

// ============================================
// INTEGRACIÓN CON SISTEMA DE MAPAS
// ============================================

// Función para agregar lotes seleccionados desde el mapa
function agregarLoteDesdeMap(nombreLote, hectareas = 1.0) {
    // Verificar si el lote ya está seleccionado
    if (lotesSeleccionadosArray.includes(nombreLote)) {
        console.log(`Lote ${nombreLote} ya está seleccionado`);
        return;
    }

    // Agregar a arrays
    lotesSeleccionadosArray.push(nombreLote);
    lotesConHectareasSeleccionados.push({
        lote: nombreLote,
        hectareas: hectareas
    });

    // Actualizar UI
    actualizarLotesSeleccionados();
    calcularAreaTotal();

    // Mostrar botones de asignación si hay 2 operadores
    const numOperadores = parseInt(document.getElementById('numeroOperadores').value);
    if (numOperadores === 2) {
        document.getElementById('botonesAsignarLotes').style.display = 'block';
    }
}

// Función para limpiar lotes seleccionados desde mapa
function limpiarLotesSeleccionados() {
    lotesSeleccionadosArray = [];
    lotesConHectareasSeleccionados = [];
    actualizarLotesSeleccionados();
    calcularAreaTotal();
}

/**
 * ═══════════════════════════════════════════════════════════════════════
 * ÓRDENES CREADAS - VISTA Y LÓGICA
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Archivo JavaScript para la vista de órdenes creadas.
 * Gestiona la carga, filtrado, visualización y exportación de órdenes.
 *
 * @version 2.0.0
 * @date 2026-01-25
 */

// ═══════════════════════════════════════════════════════════════════════
// VARIABLES GLOBALES
// ═══════════════════════════════════════════════════════════════════════

let todasLasOrdenes = [];
let ordenesFiltradas = [];
let usuarioActual = null;

// ═══════════════════════════════════════════════════════════════════════
// AUTENTICACIÓN
// ═══════════════════════════════════════════════════════════════════════

/**
 * Verifica que el usuario esté autenticado
 * @returns {Promise<boolean>}
 */
async function verificarSesion() {
    try {
        const response = await fetch('/api/session');
        const data = await response.json();

        if (!data.authenticated) {
            window.location.href = '/login';
            return false;
        }

        usuarioActual = data.user;
        document.getElementById('userName').innerHTML = `<i class="fas fa-user-circle"></i> ${data.user.nombreCompleto || data.user.username}`;

        // Si es usuario ERP, mostrar botón para volver
        const rolesERP = ['gerente', 'tecnico', 'encargado_agronomo', 'auxiliar_agronomo', 'administrativa'];
        if (rolesERP.includes(data.user.rol)) {
            mostrarBotonVolverERP();
        }

        return true;
    } catch (error) {
        console.error('Error verificando sesión:', error);
        window.location.href = '/login';
        return false;
    }
}

/**
 * Muestra botón para volver al ERP (solo para usuarios ERP)
 */
function mostrarBotonVolverERP() {
    const headerActions = document.querySelector('.header-actions');
    if (!headerActions) return;

    // Crear botón de volver al ERP
    const btnVolverERP = document.createElement('button');
    btnVolverERP.className = 'btn';
    btnVolverERP.innerHTML = '<i class="fas fa-arrow-left"></i> Volver al ERP';
    btnVolverERP.style.cssText = 'background: #1565c0; color: white; border: none;';
    btnVolverERP.onclick = function() {
        window.location.href = '/erp';
    };

    // Insertar al inicio
    headerActions.insertBefore(btnVolverERP, headerActions.firstChild);
}

/**
 * Cierra la sesión del usuario
 */
async function cerrarSesion() {
    if (!confirm('¿Estás seguro de cerrar sesión?')) return;

    try {
        await fetch('/api/logout', { method: 'POST' });
        window.location.href = '/login';
    } catch (error) {
        console.error('Error cerrando sesión:', error);
        window.location.href = '/login';
    }
}

// ═══════════════════════════════════════════════════════════════════════
// CARGA DE ÓRDENES
// ═══════════════════════════════════════════════════════════════════════

/**
 * Carga todas las órdenes desde la API
 */
async function cargarOrdenes() {
    const loadingContainer = document.getElementById('loadingContainer');
    const ordenesContainer = document.getElementById('ordenesContainer');
    const emptyContainer = document.getElementById('emptyContainer');
    const statsContainer = document.getElementById('statsContainer');

    // Mostrar loading
    loadingContainer.style.display = 'block';
    ordenesContainer.style.display = 'none';
    emptyContainer.style.display = 'none';

    try {
        const response = await fetch('/api/ordenes');

        if (!response.ok) {
            throw new Error('Error al cargar órdenes');
        }

        todasLasOrdenes = await response.json();
        ordenesFiltradas = [...todasLasOrdenes];

        console.log('Órdenes cargadas:', todasLasOrdenes.length);
        console.log('Órdenes:', todasLasOrdenes);

        // Ocultar loading
        loadingContainer.style.display = 'none';

        if (todasLasOrdenes.length === 0) {
            // Mostrar empty state
            emptyContainer.style.display = 'block';
        } else {
            // Mostrar órdenes
            ordenesContainer.style.display = 'grid';
            mostrarEstadisticas();
            poblarFiltros();
            mostrarOrdenes();
        }

    } catch (error) {
        console.error('Error cargando órdenes:', error);
        loadingContainer.innerHTML = `
            <div style="color: white; text-align: center;">
                <h2>❌ Error al cargar órdenes</h2>
                <p>${error.message}</p>
                <button onclick="location.reload()" class="btn btn-primary" style="margin-top: 20px;">
                    🔄 Reintentar
                </button>
            </div>
        `;
    }
}

// ═══════════════════════════════════════════════════════════════════════
// ESTADÍSTICAS
// ═══════════════════════════════════════════════════════════════════════

/**
 * Calcula y muestra las estadísticas de las órdenes
 */
function mostrarEstadisticas() {
    const statsContainer = document.getElementById('statsContainer');

    // Calcular estadísticas
    const totalOrdenes = todasLasOrdenes.length;
    const ordenesVerano = todasLasOrdenes.filter(o => o.campania === 'VERANO').length;
    const ordenesInvierno = todasLasOrdenes.filter(o => o.campania === 'INVIERNO').length;

    let areaTotal = 0;
    let areaVerano = 0;
    let areaInvierno = 0;

    todasLasOrdenes.forEach(o => {
        const area = parseFloat(o.area_total) || 0;
        areaTotal += area;
        if (o.campania === 'VERANO') areaVerano += area;
        else if (o.campania === 'INVIERNO') areaInvierno += area;
    });

    // Mostrar estadísticas
    statsContainer.innerHTML = `
        <div class="stat-card">
            <div class="stat-value" style="color: #ff9800;">${ordenesVerano}</div>
            <div class="stat-label"><i class="fas fa-sun"></i> Órdenes Verano</div>
            <div class="stat-sublabel">${areaVerano.toFixed(2)} ha</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" style="color: #2196f3;">${ordenesInvierno}</div>
            <div class="stat-label"><i class="fas fa-snowflake"></i> Órdenes Invierno</div>
            <div class="stat-sublabel">${areaInvierno.toFixed(2)} ha</div>
        </div>
        <div class="stat-card">
            <div class="stat-value">${totalOrdenes}</div>
            <div class="stat-label"><i class="fas fa-clipboard-list"></i> Total Órdenes</div>
            <div class="stat-sublabel">${areaTotal.toFixed(2)} ha totales</div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════════════
// FILTROS
// ═══════════════════════════════════════════════════════════════════════

/**
 * Puebla los selectores de filtros con las opciones disponibles
 */
function poblarFiltros() {
    const filterTecnico = document.getElementById('filterTecnico');

    // Obtener técnicos únicos
    const tecnicos = [...new Set(todasLasOrdenes.map(o => o.tecnico).filter(t => t))];

    // Agregar opciones
    tecnicos.forEach(tecnico => {
        const option = document.createElement('option');
        option.value = tecnico;
        option.textContent = tecnico;
        filterTecnico.appendChild(option);
    });
}

/**
 * Filtra las órdenes según los criterios seleccionados
 */
function filtrarOrdenes() {
    const searchText = document.getElementById('searchInput').value.toLowerCase();
    const filterCampania = document.getElementById('filterCampania').value;
    const filterTecnico = document.getElementById('filterTecnico').value;
    const filterEstado = document.getElementById('filterEstado').value;

    ordenesFiltradas = todasLasOrdenes.filter(orden => {
        // Filtro de búsqueda
        const matchSearch = !searchText ||
            orden.numero_orden?.toLowerCase().includes(searchText) ||
            orden.numeroOrden?.toLowerCase().includes(searchText);

        // Filtro de campaña
        const matchCampania = !filterCampania || orden.campania === filterCampania;

        // Filtro de técnico
        const matchTecnico = !filterTecnico || orden.tecnico === filterTecnico;

        // Filtro de estado
        const matchEstado = !filterEstado || orden.estado === filterEstado;

        return matchSearch && matchCampania && matchTecnico && matchEstado;
    });

    mostrarOrdenes();
}

// ═══════════════════════════════════════════════════════════════════════
// VISUALIZACIÓN DE ÓRDENES
// ═══════════════════════════════════════════════════════════════════════

/**
 * Muestra las órdenes filtradas en el contenedor
 */
function mostrarOrdenes() {
    const ordenesContainer = document.getElementById('ordenesContainer');

    if (ordenesFiltradas.length === 0) {
        ordenesContainer.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 60px 20px; background: white; border-radius: 12px;">
                <i class="fas fa-search" style="font-size: 3rem; color: #ccc; margin-bottom: 15px;"></i>
                <h2 style="color: #666;">No se encontraron órdenes</h2>
                <p style="color: #999;">Intenta cambiar los filtros de búsqueda</p>
            </div>
        `;
        return;
    }

    ordenesContainer.innerHTML = ordenesFiltradas.map(orden => crearTarjetaOrden(orden)).join('');
}

/**
 * Crea el HTML para una tarjeta de orden
 * @param {Object} orden - Objeto de orden
 * @returns {string} HTML de la tarjeta
 */
function crearTarjetaOrden(orden) {
    const numeroOrden = orden.numero_orden || orden.numeroOrden;
    const campania = orden.campania || 'N/A';
    const fecha = orden.fecha_orden || orden.fechaOrden || 'N/A';
    const tecnico = orden.tecnico || 'No especificado';
    const area = parseFloat(orden.area_total) || 0;
    const estado = orden.estado || 'activo';
    const cultivo = orden.cultivo || 'N/A';
    const variedad = orden.variedad || 'N/A';

    const claseCampania = campania.toLowerCase();
    const badgeClass = campania === 'VERANO' ? 'badge-verano' : 'badge-invierno';

    return `
        <div class="orden-card ${claseCampania}">
            <div class="orden-header">
                <div class="orden-numero">${numeroOrden}</div>
                <div class="orden-badge ${badgeClass}">${campania}</div>
            </div>
            <div class="orden-info">
                <div class="info-row">
                    <span class="info-label"><i class="fas fa-calendar-alt"></i> Fecha:</span>
                    <span class="info-value">${fecha}</span>
                </div>
                <div class="info-row">
                    <span class="info-label"><i class="fas fa-user-tie"></i> Técnico:</span>
                    <span class="info-value">${tecnico}</span>
                </div>
                <div class="info-row">
                    <span class="info-label"><i class="fas fa-seedling"></i> Cultivo:</span>
                    <span class="info-value">${cultivo}</span>
                </div>
                <div class="info-row">
                    <span class="info-label"><i class="fas fa-leaf"></i> Variedad:</span>
                    <span class="info-value">${variedad}</span>
                </div>
                <div class="info-row">
                    <span class="info-label"><i class="fas fa-ruler-combined"></i> Área Total:</span>
                    <span class="info-value">${area.toFixed(2)} ha</span>
                </div>
                <div class="info-row">
                    <span class="info-label"><i class="fas fa-chart-line"></i> Estado:</span>
                    <span class="info-value" style="color: ${estado === 'activo' ? '#2e7d32' : '#666'};">
                        ${estado.toUpperCase()}
                    </span>
                </div>
            </div>
            <div class="orden-actions">
                <button onclick="verDetalles(${orden.id})" class="btn btn-primary btn-small">
                    <i class="fas fa-eye"></i> Ver Detalles
                </button>
                <button onclick="exportarPDF(${orden.id})" class="btn btn-secondary btn-small">
                    <i class="fas fa-file-pdf"></i> Exportar PDF
                </button>
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════════════
// ACCIONES DE ÓRDENES
// ═══════════════════════════════════════════════════════════════════════

/**
 * Muestra los detalles completos de una orden en un modal
 * @param {number} ordenId - ID de la orden
 */
async function verDetalles(ordenId) {
    try {
        // Obtener detalles completos desde la API
        const response = await fetch(`/api/ordenes/${ordenId}`);

        if (!response.ok) {
            throw new Error('Error al cargar detalles de la orden');
        }

        const orden = await response.json();
        mostrarModalDetalles(orden);

    } catch (error) {
        console.error('Error cargando detalles:', error);
        alert('Error al cargar los detalles de la orden');
    }
}

/**
 * Muestra el modal con los detalles de la orden
 * @param {Object} orden - Objeto con los datos de la orden
 */
function mostrarModalDetalles(orden) {
    const modalBody = document.getElementById('modalBody');
    const campaniaClass = orden.campania === 'VERANO' ? 'verano' : 'invierno';

    // Información básica
    let html = `
        <div class="modal-section">
            <div class="modal-section-title">
                <i class="fas fa-info-circle"></i> Información General
            </div>
            <div class="modal-info-grid">
                <div class="modal-info-item">
                    <div class="modal-info-label"><i class="fas fa-hashtag"></i> Número de Orden</div>
                    <div class="modal-info-value">${orden.numero_orden}</div>
                </div>
                <div class="modal-info-item">
                    <div class="modal-info-label"><i class="fas fa-calendar-alt"></i> Fecha</div>
                    <div class="modal-info-value">${orden.fecha_orden}</div>
                </div>
                <div class="modal-info-item">
                    <div class="modal-info-label"><i class="fas fa-leaf"></i> Campaña</div>
                    <div class="modal-info-value">
                        <span class="campaign-badge-modal ${campaniaClass}">${orden.campania}</span>
                    </div>
                </div>
                <div class="modal-info-item">
                    <div class="modal-info-label"><i class="fas fa-user-tie"></i> Técnico</div>
                    <div class="modal-info-value">${orden.tecnico || 'No especificado'}</div>
                </div>
                <div class="modal-info-item">
                    <div class="modal-info-label"><i class="fas fa-chart-line"></i> Estado</div>
                    <div class="modal-info-value" style="color: ${orden.estado === 'activo' ? '#2e7d32' : '#666'};">
                        ${orden.estado ? orden.estado.toUpperCase() : 'ACTIVO'}
                    </div>
                </div>
                <div class="modal-info-item">
                    <div class="modal-info-label"><i class="fas fa-ruler-combined"></i> Área Total</div>
                    <div class="modal-info-value">${orden.area_total} ha</div>
                </div>
            </div>
        </div>
    `;

    // Información del cultivo
    html += `
        <div class="modal-section">
            <div class="modal-section-title">
                <i class="fas fa-seedling"></i> Información del Cultivo
            </div>
            <div class="modal-info-grid">
                <div class="modal-info-item">
                    <div class="modal-info-label"><i class="fas fa-seedling"></i> Cultivo</div>
                    <div class="modal-info-value">${orden.cultivo || 'No especificado'}</div>
                </div>
                <div class="modal-info-item">
                    <div class="modal-info-label"><i class="fas fa-leaf"></i> Variedad</div>
                    <div class="modal-info-value">${orden.variedad || 'No especificada'}</div>
                </div>
                <div class="modal-info-item">
                    <div class="modal-info-label"><i class="fas fa-calendar-day"></i> Edad del Cultivo</div>
                    <div class="modal-info-value">${orden.edad_cultivo || 'No especificada'}</div>
                </div>
                <div class="modal-info-item">
                    <div class="modal-info-label"><i class="fas fa-bug"></i> Plaga Objetivo</div>
                    <div class="modal-info-value">${orden.plaga_objetivo || 'No especificada'}</div>
                </div>
            </div>
        </div>
    `;

    // Lotes
    if (orden.lotes && orden.lotes.length > 0) {
        html += `
            <div class="modal-section">
                <div class="modal-section-title">
                    <i class="fas fa-map-marked-alt"></i> Lotes (${orden.lotes.length})
                </div>
                <table class="modal-table">
                    <thead>
                        <tr>
                            <th><i class="fas fa-hashtag"></i> Número</th>
                            <th><i class="fas fa-tag"></i> Nombre</th>
                            <th><i class="fas fa-ruler-combined"></i> Hectáreas</th>
                            <th><i class="fas fa-user"></i> Operador</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${orden.lotes.map(lote => `
                            <tr>
                                <td>${lote.numero_lote}</td>
                                <td>${lote.nombre_lote || '-'}</td>
                                <td>${lote.hectareas} ha</td>
                                <td>${lote.operador_asignado || 'No asignado'}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // Operadores
    if (orden.operadores && orden.operadores.length > 0) {
        html += `
            <div class="modal-section">
                <div class="modal-section-title">
                    <i class="fas fa-users"></i> Operadores Asignados (${orden.operadores.length})
                </div>
                <table class="modal-table">
                    <thead>
                        <tr>
                            <th><i class="fas fa-hashtag"></i> Número</th>
                            <th><i class="fas fa-user"></i> Nombre</th>
                            <th><i class="fas fa-tractor"></i> Máquina</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${orden.operadores.map(op => `
                            <tr>
                                <td>${op.numero_operador}</td>
                                <td>${op.nombre_operador || '-'}</td>
                                <td>${op.maquina || '-'}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // Productos
    if (orden.productos && orden.productos.length > 0) {
        html += `
            <div class="modal-section">
                <div class="modal-section-title">
                    <i class="fas fa-flask"></i> Productos Aplicados (${orden.productos.length})
                </div>
                <table class="modal-table">
                    <thead>
                        <tr>
                            <th><i class="fas fa-box"></i> Producto</th>
                            <th><i class="fas fa-atom"></i> Ingrediente Activo</th>
                            <th><i class="fas fa-tag"></i> Segmento</th>
                            <th><i class="fas fa-vial"></i> Dosis</th>
                            <th><i class="fas fa-weight"></i> Cantidad Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${orden.productos.map(prod => `
                            <tr>
                                <td><strong>${prod.nombre_producto}</strong></td>
                                <td>${prod.ingrediente_activo || '-'}</td>
                                <td>${prod.segmento || '-'}</td>
                                <td>${prod.dosis} ${prod.unidad || ''}</td>
                                <td>${prod.cantidad_total || '-'}</td>
                            </tr>
                            ${prod.es_excepcion ? `
                                <tr>
                                    <td colspan="5" style="background: #fff3cd; padding: 8px;">
                                        <i class="fas fa-exclamation-triangle" style="color: #856404;"></i>
                                        <strong>Excepción:</strong> Solo para lotes: ${prod.excepcion_lotes}
                                    </td>
                                </tr>
                            ` : ''}
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // Observaciones
    if (orden.observaciones) {
        html += `
            <div class="modal-section">
                <div class="modal-section-title">
                    <i class="fas fa-comment-alt"></i> Observaciones
                </div>
                <div class="modal-info-item">
                    <div class="modal-info-value">${orden.observaciones}</div>
                </div>
            </div>
        `;
    }

    // Metadata
    html += `
        <div class="modal-section">
            <div class="modal-section-title">
                <i class="fas fa-clock"></i> Información de Registro
            </div>
            <div class="modal-info-grid">
                <div class="modal-info-item">
                    <div class="modal-info-label"><i class="fas fa-calendar-plus"></i> Fecha de Creación</div>
                    <div class="modal-info-value">${orden.created_at || 'No disponible'}</div>
                </div>
                <div class="modal-info-item">
                    <div class="modal-info-label"><i class="fas fa-user"></i> Creado por</div>
                    <div class="modal-info-value">${orden.tecnico || usuarioActual?.username || 'No disponible'}</div>
                </div>
            </div>
        </div>
    `;

    modalBody.innerHTML = html;
    document.getElementById('modalDetalles').classList.add('show');
}

/**
 * Cierra el modal de detalles
 * @param {Event} event - Evento de click (opcional)
 */
function cerrarModalDetalles(event) {
    // Si se hace clic fuera del modal-content, cerrar
    if (!event || event.target === event.currentTarget) {
        document.getElementById('modalDetalles').classList.remove('show');
    }
}

/**
 * Exporta una orden a PDF con formato profesional
 * @param {number} ordenId - ID de la orden
 */
async function exportarPDF(ordenId) {
    try {
        // Cargar detalles completos desde la API
        const response = await fetch(`/api/ordenes/${ordenId}`);
        if (!response.ok) {
            throw new Error('Error al cargar detalles de la orden');
        }

        const orden = await response.json();

        // Inicializar jsPDF
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();

        // Colores corporativos
        const colorVerde = [46, 125, 50];
        const colorVerdeClaro = [102, 187, 106];
        const colorNaranja = [255, 152, 0];
        const colorAzul = [33, 150, 243];
        const colorGris = [102, 102, 102];

        // ============================================
        // HEADER CON LOGO Y TÍTULO
        // ============================================

        // Logo (intentar cargar, si falla continuar sin él)
        try {
            const logoImg = await cargarImagenBase64('/public/assets/images/lasierra360-logo.png');
            doc.addImage(logoImg, 'WEBP', 15, 10, 25, 25);
        } catch (error) {
            console.log('Logo no disponible, continuando sin él');
        }

        // Título principal
        doc.setFontSize(20);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...colorVerde);
        doc.text('LASIERRA360', 45, 20);

        doc.setFontSize(16);
        doc.setTextColor(...colorGris);
        doc.text('ORDEN DE APLICACIÓN AGRÍCOLA', 45, 28);

        // Línea separadora
        doc.setDrawColor(...colorVerdeClaro);
        doc.setLineWidth(1);
        doc.line(15, 38, 195, 38);

        // Número de orden destacado
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...colorVerde);
        doc.text(`N° ${orden.numero_orden}`, 15, 48);

        // Badge de campaña
        const badgeX = 150;
        const badgeY = 43;
        if (orden.campania === 'VERANO') {
            doc.setFillColor(...colorNaranja);
        } else {
            doc.setFillColor(...colorAzul);
        }
        doc.roundedRect(badgeX, badgeY, 45, 8, 2, 2, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.text(orden.campania, badgeX + 22.5, badgeY + 5.5, { align: 'center' });

        let yPos = 58;

        // ============================================
        // INFORMACIÓN GENERAL
        // ============================================

        yPos = agregarSeccion(doc, 'INFORMACIÓN GENERAL', yPos);

        const infoGeneral = [
            ['Fecha de Orden:', orden.fecha_orden],
            ['Técnico Responsable:', orden.tecnico || 'No especificado'],
            ['Estado:', (orden.estado || 'activo').toUpperCase()],
            ['Área Total:', `${orden.area_total} ha`]
        ];

        doc.autoTable({
            startY: yPos,
            head: [],
            body: infoGeneral,
            theme: 'plain',
            styles: { fontSize: 10, cellPadding: 3 },
            columnStyles: {
                0: { fontStyle: 'bold', cellWidth: 50, textColor: colorGris },
                1: { cellWidth: 130 }
            },
            margin: { left: 15 }
        });

        yPos = doc.lastAutoTable.finalY + 10;

        // ============================================
        // INFORMACIÓN DEL CULTIVO
        // ============================================

        yPos = agregarSeccion(doc, 'INFORMACIÓN DEL CULTIVO', yPos);

        const infoCultivo = [
            ['Cultivo:', orden.cultivo || 'No especificado'],
            ['Variedad:', orden.variedad || 'No especificada'],
            ['Edad del Cultivo:', orden.edad_cultivo || 'No especificada'],
            ['Plaga Objetivo:', orden.plaga_objetivo || 'No especificada']
        ];

        doc.autoTable({
            startY: yPos,
            head: [],
            body: infoCultivo,
            theme: 'plain',
            styles: { fontSize: 10, cellPadding: 3 },
            columnStyles: {
                0: { fontStyle: 'bold', cellWidth: 50, textColor: colorGris },
                1: { cellWidth: 130 }
            },
            margin: { left: 15 }
        });

        yPos = doc.lastAutoTable.finalY + 10;

        // ============================================
        // LOTES
        // ============================================

        if (orden.lotes && orden.lotes.length > 0) {
            yPos = verificarNuevaPagina(doc, yPos, 40);
            yPos = agregarSeccion(doc, `LOTES (${orden.lotes.length})`, yPos);

            const lotesData = orden.lotes.map(lote => [
                lote.numero_lote,
                lote.nombre_lote || '-',
                `${lote.hectareas} ha`,
                lote.operador_asignado || 'No asignado'
            ]);

            doc.autoTable({
                startY: yPos,
                head: [['N°', 'Nombre', 'Hectáreas', 'Operador']],
                body: lotesData,
                theme: 'grid',
                headStyles: {
                    fillColor: colorVerdeClaro,
                    textColor: [255, 255, 255],
                    fontStyle: 'bold',
                    fontSize: 10
                },
                styles: { fontSize: 9, cellPadding: 4 },
                margin: { left: 15, right: 15 }
            });

            yPos = doc.lastAutoTable.finalY + 10;
        }

        // ============================================
        // OPERADORES
        // ============================================

        if (orden.operadores && orden.operadores.length > 0) {
            yPos = verificarNuevaPagina(doc, yPos, 40);
            yPos = agregarSeccion(doc, `OPERADORES ASIGNADOS (${orden.operadores.length})`, yPos);

            const operadoresData = orden.operadores.map(op => [
                op.numero_operador,
                op.nombre_operador || '-',
                op.maquina || '-'
            ]);

            doc.autoTable({
                startY: yPos,
                head: [['N° Operador', 'Nombre', 'Máquina']],
                body: operadoresData,
                theme: 'grid',
                headStyles: {
                    fillColor: colorVerdeClaro,
                    textColor: [255, 255, 255],
                    fontStyle: 'bold',
                    fontSize: 10
                },
                styles: { fontSize: 9, cellPadding: 4 },
                margin: { left: 15, right: 15 }
            });

            yPos = doc.lastAutoTable.finalY + 10;
        }

        // ============================================
        // PRODUCTOS APLICADOS
        // ============================================

        if (orden.productos && orden.productos.length > 0) {
            yPos = verificarNuevaPagina(doc, yPos, 50);
            yPos = agregarSeccion(doc, `PRODUCTOS APLICADOS (${orden.productos.length})`, yPos);

            const productosData = orden.productos.map(prod => [
                prod.nombre_producto,
                prod.ingrediente_activo || '-',
                prod.segmento || '-',
                `${prod.dosis} ${prod.unidad || ''}`,
                prod.cantidad_total || '-',
                prod.es_excepcion ? `Solo lotes: ${prod.excepcion_lotes}` : 'Todos'
            ]);

            doc.autoTable({
                startY: yPos,
                head: [['Producto', 'I.A.', 'Segmento', 'Dosis', 'Cantidad', 'Aplicación']],
                body: productosData,
                theme: 'grid',
                headStyles: {
                    fillColor: colorVerdeClaro,
                    textColor: [255, 255, 255],
                    fontStyle: 'bold',
                    fontSize: 9
                },
                styles: { fontSize: 8, cellPadding: 3 },
                margin: { left: 15, right: 15 }
            });

            yPos = doc.lastAutoTable.finalY + 10;
        }

        // ============================================
        // OBSERVACIONES
        // ============================================

        if (orden.observaciones) {
            yPos = verificarNuevaPagina(doc, yPos, 30);
            yPos = agregarSeccion(doc, 'OBSERVACIONES', yPos);

            doc.setFontSize(10);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(0, 0, 0);
            const obsLines = doc.splitTextToSize(orden.observaciones, 170);
            doc.text(obsLines, 15, yPos);
            yPos += obsLines.length * 5 + 10;
        }

        // ============================================
        // FIRMAS
        // ============================================

        yPos = verificarNuevaPagina(doc, yPos, 80);
        yPos += 10;

        // Línea separadora antes de firmas
        doc.setDrawColor(...colorVerdeClaro);
        doc.setLineWidth(0.5);
        doc.line(15, yPos, 195, yPos);
        yPos += 15;

        // Título de firmas
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...colorVerde);
        doc.text('FIRMAS Y APROBACIONES', 105, yPos, { align: 'center' });
        yPos += 15;

        // Firma del Técnico
        doc.setDrawColor(0, 0, 0);
        doc.line(25, yPos, 85, yPos);
        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(0, 0, 0);
        doc.text('Firma del Técnico', 55, yPos + 5, { align: 'center' });
        doc.setFont('helvetica', 'bold');
        doc.text(orden.tecnico || '', 55, yPos + 10, { align: 'center' });

        // Firma del Supervisor
        doc.line(115, yPos, 175, yPos);
        doc.setFont('helvetica', 'normal');
        doc.text('Firma del Supervisor', 145, yPos + 5, { align: 'center' });
        doc.setFont('helvetica', 'bold');
        doc.text('', 145, yPos + 10, { align: 'center' });

        yPos += 25;

        // Firma del Operador
        doc.line(25, yPos, 85, yPos);
        doc.setFont('helvetica', 'normal');
        doc.text('Firma del Operador', 55, yPos + 5, { align: 'center' });

        // Firma del Gerente
        doc.line(115, yPos, 175, yPos);
        doc.text('Firma del Gerente', 145, yPos + 5, { align: 'center' });

        // ============================================
        // FOOTER EN TODAS LAS PÁGINAS
        // ============================================

        const pageCount = doc.internal.getNumberOfPages();
        for (let i = 1; i <= pageCount; i++) {
            doc.setPage(i);

            // Línea separadora
            doc.setDrawColor(...colorVerdeClaro);
            doc.setLineWidth(0.5);
            doc.line(15, 282, 195, 282);

            // Footer
            doc.setFontSize(8);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(...colorGris);
            doc.text('LASIERRA360 - Sistema de Órdenes de Aplicación Agrícola', 15, 287);
            doc.text(`Página ${i} de ${pageCount}`, 195, 287, { align: 'right' });
            doc.text(`Generado: ${new Date().toLocaleString('es-ES')}`, 105, 292, { align: 'center' });
        }

        // ============================================
        // GUARDAR PDF
        // ============================================

        const filename = `Orden_${orden.numero_orden.replace(/\//g, '-')}_${new Date().getTime()}.pdf`;
        doc.save(filename);

        alert('✅ PDF generado exitosamente');

    } catch (error) {
        console.error('Error generando PDF:', error);
        alert('❌ Error al generar el PDF: ' + error.message);
    }
}

/**
 * Carga una imagen y la convierte a base64
 * @param {string} url - URL de la imagen
 * @returns {Promise<string>} Imagen en base64
 */
function cargarImagenBase64(url) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'Anonymous';
        img.onload = function() {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = reject;
        img.src = url;
    });
}

/**
 * Agrega una sección con título
 * @param {jsPDF} doc - Documento PDF
 * @param {string} titulo - Título de la sección
 * @param {number} y - Posición Y
 * @returns {number} Nueva posición Y
 */
function agregarSeccion(doc, titulo, y) {
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(46, 125, 50);
    doc.text(titulo, 15, y);

    // Línea debajo del título
    doc.setDrawColor(102, 187, 106);
    doc.setLineWidth(0.5);
    doc.line(15, y + 2, 195, y + 2);

    return y + 8;
}

/**
 * Verifica si necesita nueva página
 * @param {jsPDF} doc - Documento PDF
 * @param {number} y - Posición Y actual
 * @param {number} espacio - Espacio necesario
 * @returns {number} Nueva posición Y
 */
function verificarNuevaPagina(doc, y, espacio) {
    if (y + espacio > 270) {
        doc.addPage();
        return 20;
    }
    return y;
}

/**
 * Elimina una orden
 * @param {number} ordenId - ID de la orden
 */
async function eliminarOrden(ordenId) {
    const orden = todasLasOrdenes.find(o => o.id === ordenId);
    if (!orden) {
        alert('Orden no encontrada');
        return;
    }

    if (!confirm(`¿Estás seguro de eliminar la orden ${orden.numero_orden || orden.numeroOrden}?`)) {
        return;
    }

    try {
        const response = await fetch(`/api/ordenes/${ordenId}`, {
            method: 'DELETE'
        });

        if (!response.ok) {
            throw new Error('Error al eliminar la orden');
        }

        alert('Orden eliminada exitosamente');
        await cargarOrdenes(); // Recargar órdenes
    } catch (error) {
        console.error('Error eliminando orden:', error);
        alert('Error al eliminar la orden');
    }
}

// ═══════════════════════════════════════════════════════════════════════
// INICIALIZACIÓN
// ═══════════════════════════════════════════════════════════════════════

/**
 * Inicializa la página cuando el DOM está listo
 */
document.addEventListener('DOMContentLoaded', async function() {
    console.log('Inicializando vista de órdenes...');

    // Verificar sesión
    const autenticado = await verificarSesion();
    if (!autenticado) {
        console.log('Usuario no autenticado, redirigiendo...');
        return;
    }

    console.log('Usuario autenticado, cargando órdenes...');

    // Cargar órdenes
    await cargarOrdenes();
});

// Cerrar modal con tecla ESC
document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
        const modal = document.getElementById('modalDetalles');
        if (modal && modal.classList.contains('show')) {
            cerrarModalDetalles();
        }
    }
});

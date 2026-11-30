/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * NAVEGACIÓN ERP - LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Maneja la navegación lateral, menús desplegables y carga de vistas por rol.
 *
 * Roles y menús:
 * - gerente          (Ricardo): Dashboard, Aprobaciones, Inventario, Usuarios, Reportes
 * - tecnico_agronomo (Franklin): Dashboard, OA, NS, Devoluciones, Descargos
 * - administrador    (Mayerly): Dashboard, Notas de Salida, Aprobar Devoluciones
 *
 * @version 1.0.0
 * @date 2026-01-29
 */

// ═══════════════════════════════════════════════════════════════════════════════
// COMPATIBILIDAD: hashes viejos de #fitosanitario → #monitoreo
// ═══════════════════════════════════════════════════════════════════════════════
// El módulo se renombró de "Fitosanitario" a "Monitoreo" para no confundirlo
// con "Aplicaciones Fitosanitarias" (son cosas distintas). Esto traduce
// enlaces/marcadores/localStorage viejos para que sigan funcionando.
const VISTAS_LEGACY = {
    'fitosanitario': 'monitoreo',
    'tareas-fitosanitarias': 'tareas-monitoreo',
    'tareas-fitosanitarias-nueva': 'tareas-monitoreo-nueva',
    'tareas-fitosanitarias-mias': 'tareas-monitoreo-mias',
    'trazabilidad-fitosanitaria': 'trazabilidad-monitoreo',
};
function normalizarVistaLegacy(view) {
    return (view && VISTAS_LEGACY[view]) || view;
}

// ═══════════════════════════════════════════════════════════════════════════════
// INTERCEPTOR DE PETICIONES (REDIRECCIÓN POR INACTIVIDAD/EXPIRACIÓN DE SESIÓN)
// ═══════════════════════════════════════════════════════════════════════════════
(function() {
    const originalFetch = window.fetch;
    window.fetch = async function(...args) {
        try {
            const response = await originalFetch(...args);
            if (response.status === 401 && window.location.pathname !== '/login') {
                console.warn('Sesión expirada o no autorizada (401). Redirigiendo al login...');
                window.location.href = '/login';
            }
            return response;
        } catch (error) {
            throw error;
        }
    };
})();

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIGURACIÓN DE MENÚS POR ROL
// ═══════════════════════════════════════════════════════════════════════════════


// Menú ordenado según el ciclo de la campaña (propuesta_menu_erp.html):
//   Campaña (planificación → siembra → monitoreo → aplicaciones → cosecha),
//   Bodega, Maquinaria y flota, Mapas, Costos y Rentabilidad, Administración.
// Cada rol ve primero las secciones de su trabajo diario. Solo pantallas que ya
// existen; los módulos que faltan (Preparación del área, Ficha del lote, Flota…)
// figuran con pronto: true y abren la pantalla "en construcción". { seccion: '…' } es solo un título.
// Ojo: este menú también define a qué vistas entra cada rol (getAllowedViewsForRole).
const MENUS_POR_ROL = {
    sysadmin: [
        { id: 'dashboard', icon: 'fas fa-home', label: 'Dashboard', view: 'dashboard' },
        { seccion: 'Campaña' },
        { id: 'ficha-lote', icon: 'fas fa-map-location-dot', label: 'Ficha del Lote', view: 'pronto-ficha-lote', pronto: true },
        {
            id: 'planificacion', icon: 'fas fa-calendar-check', label: 'Planificación',
            submenu: [
                { id: 'plan-campania', icon: 'fas fa-clipboard-list', label: 'Programa Maestro de Campaña', view: 'plan-campania' },
                { id: 'paquetes', icon: 'fas fa-box-open', label: 'Paquetes Tecnológicos', view: 'paquetes' },
                { id: 'variedades', icon: 'fas fa-seedling', label: 'Variedades', view: 'variedades' },
                { id: 'calendario', icon: 'fas fa-calendar-alt', label: 'Calendario Agrícola', view: 'calendario' },
                { id: 'precipitaciones', icon: 'fas fa-cloud-rain', label: 'Precipitaciones', view: 'precipitaciones' }
            ]
        },
        {
            id: 'preparacion', icon: 'fas fa-tractor', label: 'Preparación del Área',
            submenu: [
                { id: 'prep-plan', icon: 'fas fa-clipboard-check', label: 'Órdenes e Inspección', view: 'prep-ordenes' },
                { id: 'prep-labores', icon: 'fas fa-person-digging', label: 'Labores y Enmiendas', view: 'prep-labores' },
                { id: 'prep-liberacion', icon: 'fas fa-flag-checkered', label: 'Liberación de Lotes', view: 'prep-liberacion' }
            ]
        },
        { id: 'siembra-avance', icon: 'fas fa-hourglass-half', label: 'Avance de Siembra y DDS', view: 'siembra-avance' },
        { id: 'fitosanitario', icon: 'fas fa-bug', label: 'Monitoreo de Plagas', view: 'monitoreo' },
        { id: 'aplicaciones', icon: 'fas fa-spray-can', label: 'Aplicaciones Fitosanitarias', view: 'seguimiento-flujo' },
        { id: 'control-cosecha', icon: 'fas fa-scale-balanced', label: 'Control de Cosecha', view: 'pronto-control-cosecha', pronto: true },
        { id: 'transporte', icon: 'fas fa-id-card', label: 'Transporte Autorizado', view: 'transporte' },
        { seccion: 'Bodega' },
        {
            id: 'inventario', icon: 'fas fa-warehouse', label: 'Insumos (agroquímicos)',
            submenu: [
                { id: 'productos', icon: 'fas fa-boxes', label: 'Productos', view: 'inventario-productos' },
                { id: 'producto-nuevo', icon: 'fas fa-plus-circle', label: 'Nuevo Producto', view: 'inventario-producto-nuevo' },
                { id: 'stock-ingreso', icon: 'fas fa-truck-loading', label: 'Cargar Stock', view: 'inventario-stock-ingreso' },
                { id: 'analisis', icon: 'fas fa-chart-pie', label: 'Análisis de Stock', view: 'inventario-analisis' },
                { id: 'carga-excel', icon: 'fas fa-file-excel', label: 'Carga desde Excel', view: 'inventario-carga-excel' },
                { id: 'historial', icon: 'fas fa-history', label: 'Historial de Cargas', view: 'inventario-historial' }
            ]
        },
        { id: 'inv-general', icon: 'fas fa-toolbox', label: 'Inventario General (equipos)', view: 'inventario-general' },
        { seccion: 'Maquinaria y flota' },
        { id: 'combustible', icon: 'fas fa-gas-pump', label: 'Combustible', view: 'combustible' },
        { id: 'flota', icon: 'fas fa-truck-pickup', label: 'Flota Vehicular', view: 'pronto-flota', pronto: true },
        { seccion: 'Personal y Comedor' },
        { id: 'comedor', icon: 'fas fa-utensils', label: 'Comedor (planilla del día)', view: 'comedor' },
        { id: 'viveres', icon: 'fas fa-basket-shopping', label: 'Víveres', view: 'comedor-viveres' },
        { seccion: 'Mapas' },
        {
            id: 'mapas-root', icon: 'fas fa-map-marked-alt', label: 'Mapas de Lotes',
            submenu: [
                { id: 'ver-mapas', icon: 'fas fa-map', label: 'Ver Mapas', view: 'mapas' },
                { id: 'editor-mapas', icon: 'fas fa-pencil-alt', label: 'Editor de Lotes', view: 'mapas-editor' }
            ]
        },
        { seccion: 'Costos y Rentabilidad' },
        { id: 'rentabilidad', icon: 'fas fa-chart-line', label: 'Rentabilidad', view: 'rentabilidad' },
        { id: 'reportes', icon: 'fas fa-chart-bar', label: 'Reportes', view: 'reportes' },
        { seccion: 'Administración' },
        {
            id: 'administracion', icon: 'fas fa-cogs', label: 'Administración del Sistema',
            submenu: [
                { id: 'usuarios-admin', icon: 'fas fa-users-cog', label: 'Gestión de Usuarios', view: 'usuarios' },
                { id: 'buzon-admin', icon: 'fas fa-inbox', label: 'Buzón de Sugerencias', view: 'admin-buzon' },
                { id: 'logs-sistema', icon: 'fas fa-clipboard-list', label: 'Logs del Sistema', view: 'admin-logs' },
                { id: 'sesiones', icon: 'fas fa-user-clock', label: 'Sesiones Activas', view: 'admin-sesiones' },
                { id: 'config', icon: 'fas fa-sliders-h', label: 'Configuración', view: 'admin-config' },
                { id: 'salud', icon: 'fas fa-heart-pulse', label: 'Salud del Sistema', view: 'pronto-salud', pronto: true }
            ]
        }
    ],
    // Gerente: primero cuánto se gana, después cómo va la campaña y el mapa
    gerente: [
        { id: 'dashboard', icon: 'fas fa-home', label: 'Dashboard', view: 'dashboard' },
        { seccion: 'Costos y Rentabilidad' },
        { id: 'rentabilidad', icon: 'fas fa-chart-line', label: 'Rentabilidad', view: 'rentabilidad' },
        { id: 'valorizar', icon: 'fas fa-calculator', label: 'Valorizar Lotes', view: 'inventario-valorizar' },
        { id: 'reportes', icon: 'fas fa-chart-bar', label: 'Reportes', view: 'reportes' },
        { seccion: 'Campaña' },
        { id: 'ficha-lote', icon: 'fas fa-map-location-dot', label: 'Ficha del Lote', view: 'pronto-ficha-lote', pronto: true },
        {
            id: 'planificacion', icon: 'fas fa-calendar-check', label: 'Planificación',
            submenu: [
                { id: 'plan-campania', icon: 'fas fa-clipboard-list', label: 'Programa Maestro de Campaña', view: 'plan-campania' },
                { id: 'paquetes', icon: 'fas fa-box-open', label: 'Paquetes Tecnológicos', view: 'paquetes' },
                { id: 'variedades', icon: 'fas fa-seedling', label: 'Variedades', view: 'variedades' },
                { id: 'calendario', icon: 'fas fa-calendar-alt', label: 'Calendario Agrícola', view: 'calendario' },
                { id: 'precipitaciones', icon: 'fas fa-cloud-rain', label: 'Precipitaciones', view: 'precipitaciones' }
            ]
        },
        {
            id: 'preparacion', icon: 'fas fa-tractor', label: 'Preparación del Área',
            submenu: [
                { id: 'prep-plan', icon: 'fas fa-clipboard-check', label: 'Órdenes e Inspección', view: 'prep-ordenes' },
                { id: 'prep-liberacion', icon: 'fas fa-flag-checkered', label: 'Liberación de Lotes', view: 'prep-liberacion' }
            ]
        },
        { id: 'siembra-avance', icon: 'fas fa-hourglass-half', label: 'Avance de Siembra y DDS', view: 'siembra-avance' },
        {
            id: 'fitosanitario', icon: 'fas fa-bug', label: 'Monitoreo de Plagas',
            submenu: [
                { id: 'fito-resumen', icon: 'fas fa-chart-line', label: 'Mapa de campo', view: 'monitoreo' },
                { id: 'fito-trazabilidad', icon: 'fas fa-route', label: 'Trazabilidad', view: 'trazabilidad-monitoreo' }
            ]
        },
        { id: 'aplicaciones', icon: 'fas fa-spray-can', label: 'Aplicaciones Fitosanitarias', view: 'seguimiento-flujo' },
        { id: 'control-cosecha', icon: 'fas fa-scale-balanced', label: 'Control de Cosecha', view: 'pronto-control-cosecha', pronto: true },
        { id: 'transporte', icon: 'fas fa-id-card', label: 'Transporte Autorizado', view: 'transporte' },
        { seccion: 'Mapas' },
        {
            id: 'mapas-root', icon: 'fas fa-map-marked-alt', label: 'Mapas de Lotes',
            submenu: [
                { id: 'ver-mapas', icon: 'fas fa-map', label: 'Ver Mapas', view: 'mapas' },
                { id: 'editor-mapas', icon: 'fas fa-pencil-alt', label: 'Editor de Lotes', view: 'mapas-editor' }
            ]
        },
        { seccion: 'Bodega' },
        {
            id: 'inventario', icon: 'fas fa-warehouse', label: 'Insumos (agroquímicos)',
            submenu: [
                { id: 'productos', icon: 'fas fa-boxes', label: 'Productos', view: 'inventario-productos' },
                { id: 'producto-nuevo', icon: 'fas fa-plus-circle', label: 'Nuevo Producto', view: 'inventario-producto-nuevo' },
                { id: 'movimientos', icon: 'fas fa-exchange-alt', label: 'Movimientos', view: 'inventario-movimientos' },
                { id: 'analisis', icon: 'fas fa-chart-pie', label: 'Análisis de Stock', view: 'inventario-analisis' },
                { id: 'carga-excel', icon: 'fas fa-file-excel', label: 'Carga desde Excel', view: 'inventario-carga-excel' },
                { id: 'historial', icon: 'fas fa-history', label: 'Historial de Cargas', view: 'inventario-historial' }
            ]
        },
        { id: 'inv-general', icon: 'fas fa-toolbox', label: 'Inventario General (equipos)', view: 'inventario-general' },
        { seccion: 'Maquinaria y flota' },
        { id: 'tractores', icon: 'fas fa-tractor', label: 'Tractores', view: 'tractores-lista' },
        { id: 'combustible', icon: 'fas fa-gas-pump', label: 'Combustible', view: 'combustible' },
        { id: 'flota', icon: 'fas fa-truck-pickup', label: 'Flota Vehicular', view: 'pronto-flota', pronto: true },
        { seccion: 'Personal y Comedor' },
        { id: 'comedor', icon: 'fas fa-utensils', label: 'Comedor (planilla del día)', view: 'comedor' },
        { id: 'viveres', icon: 'fas fa-basket-shopping', label: 'Víveres', view: 'comedor-viveres' },
        { seccion: 'Administración' },
        { id: 'usuarios', icon: 'fas fa-users-cog', label: 'Usuarios', view: 'usuarios' },
        { id: 'buzon', icon: 'fas fa-inbox', label: 'Buzón de Sugerencias', view: 'admin-buzon' }
    ],
    // Coordinador de Campo: vive en la campaña; el mapa decide por lote
    tecnico_agronomo: [
        { id: 'dashboard', icon: 'fas fa-home', label: 'Dashboard', view: 'dashboard' },
        { seccion: 'Campaña' },
        { id: 'ficha-lote', icon: 'fas fa-map-location-dot', label: 'Ficha del Lote', view: 'pronto-ficha-lote', pronto: true },
        {
            id: 'planificacion', icon: 'fas fa-calendar-check', label: 'Planificación',
            submenu: [
                { id: 'plan-campania', icon: 'fas fa-clipboard-list', label: 'Programa Maestro de Campaña', view: 'plan-campania' },
                { id: 'paquetes', icon: 'fas fa-box-open', label: 'Paquetes Tecnológicos', view: 'paquetes' },
                { id: 'variedades', icon: 'fas fa-seedling', label: 'Variedades', view: 'variedades' },
                { id: 'calendario', icon: 'fas fa-calendar-alt', label: 'Calendario Agrícola', view: 'calendario' },
                { id: 'precipitaciones', icon: 'fas fa-cloud-rain', label: 'Precipitaciones', view: 'precipitaciones' }
            ]
        },
        {
            id: 'preparacion', icon: 'fas fa-tractor', label: 'Preparación del Área',
            submenu: [
                { id: 'prep-plan', icon: 'fas fa-clipboard-check', label: 'Órdenes e Inspección', view: 'prep-ordenes' },
                { id: 'prep-labores', icon: 'fas fa-person-digging', label: 'Labores y Enmiendas', view: 'prep-labores' },
                { id: 'prep-liberacion', icon: 'fas fa-flag-checkered', label: 'Liberación de Lotes', view: 'prep-liberacion' }
            ]
        },
        {
            id: 'siembra', icon: 'fas fa-seedling', label: 'Siembra',
            submenu: [
                { id: 'campanias-siembras', icon: 'fas fa-seedling', label: 'Campañas y Siembras', view: 'campanias-siembras' },
                { id: 'siembra-avance', icon: 'fas fa-hourglass-half', label: 'Avance de Siembra y DDS', view: 'siembra-avance' }
            ]
        },
        {
            id: 'fitosanitario', icon: 'fas fa-bug', label: 'Monitoreo de Plagas',
            submenu: [
                { id: 'fito-resumen', icon: 'fas fa-chart-line', label: 'Mapa de campo', view: 'monitoreo' },
                { id: 'fito-asignar', icon: 'fas fa-map-location-dot', label: 'Asignar Visitas de Campo', view: 'tareas-monitoreo' },
                { id: 'fito-trazabilidad', icon: 'fas fa-route', label: 'Trazabilidad', view: 'trazabilidad-monitoreo' }
            ]
        },
        {
            id: 'aplicaciones', icon: 'fas fa-spray-can', label: 'Aplicaciones Fitosanitarias',
            submenu: [
                { id: 'nueva-oa', icon: 'fas fa-plus', label: 'Nueva Orden', view: 'orden-nueva' },
                // Lista de OA con los borradores guardados (Editar / Eliminar)
                { id: 'mis-oa', icon: 'fas fa-clipboard-list', label: 'Mis Órdenes', view: 'orden-lista' },
                { id: 'seguimiento', icon: 'fas fa-route', label: 'Mis Órdenes y Aplicaciones', view: 'seguimiento-flujo' },
                { id: 'mis-da', icon: 'fas fa-file-signature', label: 'Mis Descargos', view: 'descargo-lista' },
                { id: 'nueva-dev', icon: 'fas fa-plus', label: 'Devolución manual (excepción)', view: 'devolucion-nueva' }
            ]
        },
        { id: 'control-cosecha', icon: 'fas fa-scale-balanced', label: 'Control de Cosecha', view: 'pronto-control-cosecha', pronto: true },
        { seccion: 'Mapas' },
        {
            id: 'mapas-root', icon: 'fas fa-map-marked-alt', label: 'Mapas de Lotes',
            submenu: [
                { id: 'ver-mapas', icon: 'fas fa-map', label: 'Ver Mapas', view: 'mapas' },
                { id: 'editor-mapas', icon: 'fas fa-pencil-alt', label: 'Editor de Lotes', view: 'mapas-editor' }
            ]
        },
        { seccion: 'Bodega' },
        {
            id: 'inventario-agroquimicos', icon: 'fas fa-warehouse', label: 'Inventario de Agroquímicos',
            submenu: [
                { id: 'productos-agroquimicos', icon: 'fas fa-boxes', label: 'Productos', view: 'inventario-productos' },
                { id: 'analisis-agroquimicos', icon: 'fas fa-chart-pie', label: 'Análisis de Stock', view: 'inventario-analisis' },
                { id: 'casas-comerciales', icon: 'fas fa-building', label: 'Casas Comerciales', view: 'inventario-casa-comercial' }
            ]
        },
        { id: 'inv-general', icon: 'fas fa-toolbox', label: 'Inventario General (equipos)', view: 'inventario-general' },
        { seccion: 'Maquinaria y flota' },
        { id: 'tractores', icon: 'fas fa-tractor', label: 'Tractores', view: 'tractor-reportar' }
    ],
    // Administrador (bodega): sus pendientes y la bodega son el trabajo diario
    administrador: [
        { id: 'dashboard', icon: 'fas fa-home', label: 'Dashboard', view: 'dashboard' },
        {
            id: 'pendientes', icon: 'fas fa-inbox', label: 'Pendientes', view: 'pendientes-mayerly', badge: 'pendientes-total'
        },
        { id: 'historial-da', icon: 'fas fa-file-signature', label: 'Historial de Descargos', view: 'descargo-lista' },
        { seccion: 'Bodega' },
        {
            id: 'inventario', icon: 'fas fa-warehouse', label: 'Insumos (agroquímicos)',
            submenu: [
                { id: 'consulta', icon: 'fas fa-search', label: 'Consultar Stock', view: 'inventario-consulta' },
                { id: 'stock-ingreso', icon: 'fas fa-truck-loading', label: 'Cargar Stock', view: 'inventario-stock-ingreso' },
                { id: 'producto-nuevo', icon: 'fas fa-plus-circle', label: 'Nuevo Producto', view: 'inventario-producto-nuevo' },
                { id: 'analisis', icon: 'fas fa-chart-pie', label: 'Análisis de Stock', view: 'inventario-analisis' },
                { id: 'carga-excel', icon: 'fas fa-file-excel', label: 'Carga desde Excel', view: 'inventario-carga-excel' },
                { id: 'historial', icon: 'fas fa-history', label: 'Historial de Cargas', view: 'inventario-historial' },
                { id: 'casas-comerciales', icon: 'fas fa-building', label: 'Casas Comerciales', view: 'inventario-casa-comercial' }
            ]
        },
        { id: 'inv-general', icon: 'fas fa-toolbox', label: 'Inventario General (equipos)', view: 'inventario-general' },
        { seccion: 'Campaña' },
        { id: 'ficha-lote', icon: 'fas fa-map-location-dot', label: 'Ficha del Lote', view: 'pronto-ficha-lote', pronto: true },
        {
            id: 'planificacion', icon: 'fas fa-calendar-check', label: 'Planificación',
            submenu: [
                { id: 'plan-campania', icon: 'fas fa-clipboard-list', label: 'Programa Maestro de Campaña', view: 'plan-campania' },
                { id: 'paquetes', icon: 'fas fa-box-open', label: 'Paquetes Tecnológicos', view: 'paquetes' },
                { id: 'variedades', icon: 'fas fa-seedling', label: 'Variedades', view: 'variedades' },
                { id: 'calendario', icon: 'fas fa-calendar-alt', label: 'Calendario Agrícola', view: 'calendario' },
                { id: 'precipitaciones', icon: 'fas fa-cloud-rain', label: 'Precipitaciones', view: 'precipitaciones' }
            ]
        },
        {
            id: 'preparacion', icon: 'fas fa-tractor', label: 'Preparación del Área',
            submenu: [
                { id: 'prep-plan', icon: 'fas fa-clipboard-check', label: 'Órdenes e Inspección', view: 'prep-ordenes' },
                { id: 'prep-labores', icon: 'fas fa-person-digging', label: 'Labores y Enmiendas', view: 'prep-labores' }
            ]
        },
        { id: 'siembra-avance', icon: 'fas fa-hourglass-half', label: 'Avance de Siembra y DDS', view: 'siembra-avance' },
        {
            id: 'fitosanitario', icon: 'fas fa-bug', label: 'Monitoreo de Plagas',
            submenu: [
                { id: 'fito-resumen', icon: 'fas fa-chart-line', label: 'Mapa de campo', view: 'monitoreo' },
                { id: 'fito-trazabilidad', icon: 'fas fa-route', label: 'Trazabilidad', view: 'trazabilidad-monitoreo' }
            ]
        },
        { id: 'aplicaciones', icon: 'fas fa-spray-can', label: 'Aplicaciones Fitosanitarias', view: 'seguimiento-flujo' },
        {
            id: 'logistica', icon: 'fas fa-truck', label: 'Cosecha y Despachos',
            submenu: [
                { id: 'oc-lista', icon: 'fas fa-list', label: 'Órdenes de Carga', view: 'cosecha-oc-lista', badge: 'oc-borradores' },
                { id: 'oc-nueva', icon: 'fas fa-plus-circle', label: 'Nueva Orden de Carga', view: 'cosecha-oc-form' },
                { id: 'transporte', icon: 'fas fa-id-card', label: 'Transporte Autorizado', view: 'transporte' },
                { id: 'control-cosecha', icon: 'fas fa-scale-balanced', label: 'Control de Cosecha', view: 'pronto-control-cosecha', pronto: true }
            ]
        },
        { seccion: 'Maquinaria y flota' },
        { id: 'tractores', icon: 'fas fa-tractor', label: 'Tractores', view: 'tractores-lista' },
        { id: 'combustible', icon: 'fas fa-gas-pump', label: 'Combustible', view: 'combustible' },
        { id: 'flota', icon: 'fas fa-truck-pickup', label: 'Flota Vehicular', view: 'pronto-flota', pronto: true },
        { seccion: 'Personal y Comedor' },
        { id: 'comedor', icon: 'fas fa-utensils', label: 'Comedor (planilla del día)', view: 'comedor' },
        { id: 'viveres', icon: 'fas fa-basket-shopping', label: 'Víveres', view: 'comedor-viveres' },
        { seccion: 'Mapas' },
        { id: 'ver-mapas', icon: 'fas fa-map-marked-alt', label: 'Mapas de Lotes', view: 'mapas' }
    ],
    // Contador: costos, valorización y rentabilidad primero; bodega para el kardex
    contador: [
        { id: 'dashboard', icon: 'fas fa-home', label: 'Dashboard', view: 'dashboard' },
        { seccion: 'Costos y Rentabilidad' },
        { id: 'costos-siembra', icon: 'fas fa-coins', label: 'Costos de la Siembra', view: 'costos-siembra' },
        { id: 'valorizar', icon: 'fas fa-calculator', label: 'Valorizar Lotes', view: 'inventario-valorizar' },
        { id: 'rentabilidad', icon: 'fas fa-chart-line', label: 'Rentabilidad', view: 'rentabilidad' },
        { id: 'reportes', icon: 'fas fa-chart-bar', label: 'Reportes', view: 'reportes' },
        { seccion: 'Bodega' },
        // Qué producto salió y en qué orden de aplicación se usó
        { id: 'trazabilidad-inv', icon: 'fas fa-route', label: 'Trazabilidad de Insumos', view: 'inventario-trazabilidad' },
        { id: 'productos', icon: 'fas fa-boxes', label: 'Productos', view: 'inventario-productos' },
        { id: 'analisis', icon: 'fas fa-chart-pie', label: 'Análisis de Stock', view: 'inventario-analisis' },
        { id: 'inv-general', icon: 'fas fa-toolbox', label: 'Inventario General (equipos)', view: 'inventario-general' },
        { seccion: 'Campaña' },
        { id: 'ficha-lote', icon: 'fas fa-map-location-dot', label: 'Ficha del Lote', view: 'pronto-ficha-lote', pronto: true },
        { id: 'plan-campania', icon: 'fas fa-clipboard-list', label: 'Programa Maestro de Campaña', view: 'plan-campania' },
        { id: 'siembra-avance', icon: 'fas fa-hourglass-half', label: 'Avance de Siembra y DDS', view: 'siembra-avance' },
        { id: 'control-cosecha', icon: 'fas fa-scale-balanced', label: 'Control de Cosecha', view: 'pronto-control-cosecha', pronto: true },
        { seccion: 'Maquinaria y flota' },
        { id: 'combustible', icon: 'fas fa-gas-pump', label: 'Combustible', view: 'combustible' },
        { seccion: 'Personal y Comedor' },
        { id: 'comedor', icon: 'fas fa-utensils', label: 'Comedor (planilla del día)', view: 'comedor' },
        { id: 'viveres', icon: 'fas fa-basket-shopping', label: 'Víveres', view: 'comedor-viveres' }
    ],
    // Técnico de Campo: lo que hace en el campo (casi todo desde el celular)
    auxiliar_agronomo: [
        { id: 'dashboard', icon: 'fas fa-home', label: 'Dashboard', view: 'dashboard' },
        { seccion: 'Campaña' },
        { id: 'calendario', icon: 'fas fa-calendar-alt', label: 'Calendario Agrícola', view: 'calendario' },
        { id: 'mis-tareas-fito', icon: 'fas fa-tasks', label: 'Mis Tareas de Campo', view: 'tareas-monitoreo-mias' },
        { id: 'prep-labores', icon: 'fas fa-person-digging', label: 'Labores de Preparación', view: 'prep-labores' },
        { id: 'siembra-avance', icon: 'fas fa-hourglass-half', label: 'Avance de Siembra', view: 'siembra-avance' },
        {
            id: 'aplicaciones', icon: 'fas fa-spray-can', label: 'Mis Aplicaciones Fitosanitarias',
            submenu: [
                { id: 'seguimiento', icon: 'fas fa-route', label: 'Pendientes de Descargo', view: 'seguimiento-flujo' },
                { id: 'nuevo-da', icon: 'fas fa-spray-can', label: 'Nuevo Descargo (pintar mapa)', view: 'descargo-nuevo' },
                { id: 'nueva-dev', icon: 'fas fa-plus', label: 'Devolución manual (excepción)', view: 'devolucion-nueva' }
            ]
        },
        { seccion: 'Maquinaria y flota' },
        { id: 'tractores', icon: 'fas fa-tractor', label: 'Tractores', view: 'tractor-reportar' },
        { seccion: 'Mapas' },
        { id: 'ver-mapas', icon: 'fas fa-map-marked-alt', label: 'Mapas de Lotes', view: 'mapas' }
    ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// ESTADO GLOBAL
// ═══════════════════════════════════════════════════════════════════════════════

let currentUser = null;
let currentView = 'dashboard';
let _navSeq = 0;             // guard contra race conditions de navegación
let _vistaPendiente = null;
const _diagnosticoVistas = [];
function registrarDiagnosticoVista(evento, datos = {}) {
    _diagnosticoVistas.push({ hora: new Date().toISOString(), evento, vista: currentView, ...datos });
    if (_diagnosticoVistas.length > 80) _diagnosticoVistas.shift();
}
// Solo metadatos de navegación en memoria: sin formularios, credenciales ni llamadas al servidor.
window.diagnosticoVistas = () => _diagnosticoVistas.map(e => ({ ...e }));
window.registrarDiagnosticoVista = registrarDiagnosticoVista;
function vigilarCargaVista(container) {
    const secuencia = _navSeq;
    return () => secuencia === _navSeq && (!container || container.isConnected);
}
window.vigilarCargaVista = vigilarCargaVista;
let _ignoreNextHashChange = false; // evita doble carga al escribir el hash desde navigateTo
let badges = {
    pendientes: 0,
    'ns-pendientes': 0,
    'da-pendientes': 0,
    'dev-pendientes': 0
};
let badgePollingInterval = null;
const BADGE_POLL_SECONDS = 30;

// ═══════════════════════════════════════════════════════════════════════════════
// VISTAS VIVAS
// Al salir de un módulo se guarda tal como quedó (filtros, pestaña, búsqueda,
// posición) y, al volver desde el menú o con Atrás, aparece al instante en vez
// de armarse de cero. No se guardan formularios, mapas ni iframes, ni una vista
// donde se guardó algo; y cualquier cambio guardado en el servidor (POST, PUT,
// PATCH, DELETE) las descarta todas, para no mostrar datos viejos.
// ═══════════════════════════════════════════════════════════════════════════════

const VISTA_VIVA_MAX_MS = 5 * 60 * 1000;   // pasado esto, se vuelve a cargar
const VISTA_VIVA_AVISO_MS = 60 * 1000;     // desde aquí se ofrece "Actualizar"
const VISTAS_VIVAS_MAX = 8;
const VISTAS_NO_VIVAS = new Set([
    // Formularios: al volver deben empezar limpios (los que tienen borrador lo recuperan solos)
    'orden-nueva', 'ns-nueva', 'devolucion-nueva', 'descargo-nuevo', 'inventario-carga', 'inventario-carga-excel',
    'inventario-producto-nuevo', 'inventario-stock-ingreso', 'tractor-reportar', 'tareas-monitoreo-nueva', 'cosecha-oc-form',
    // Mapas y calendario: se dibujan según el tamaño de la pantalla
    'mapas', 'mapas-editor', 'monitoreo', 'tareas-monitoreo', 'calendario'
]);
const _vistasVivas = new Map();   // vista → { frag, scroll, ts }
let _vistaCargadaOk = false;      // la vista actual terminó de cargar bien
let _vistaEntradaTs = 0;
let _ultimaMutacionTs = 0;

// Cualquier cambio guardado deja viejas las vistas guardadas
(function vigilarCambiosGuardados() {
    if (!window.fetch || window.fetch._vigilado) return;
    const original = window.fetch;
    const vigilado = async function (input, init) {
        const r = await original.apply(window, arguments);
        const metodo = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        if (r.ok && !['GET', 'HEAD', 'OPTIONS'].includes(metodo)) {
            const url = typeof input === 'string' ? input : (input && input.url) || '';
            if (!/\/api\/(push|logs?)\b/.test(url)) {
                _ultimaMutacionTs = Date.now();
                _vistasVivas.clear();
            }
        }
        return r;
    };
    vigilado._vigilado = true;
    window.fetch = vigilado;
})();

/** Elementos con scroll (la página, el contenedor y listas internas) para dejarlos igual al volver */
function _scrollDeVista(content) {
    const lista = [document.scrollingElement, content.closest('.app-main'), content, ...content.querySelectorAll('*')];
    return lista.filter(el => el && (el.scrollTop > 0 || el.scrollLeft > 0))
        .map(el => ({ el, top: el.scrollTop, left: el.scrollLeft }));
}

function _guardarVistaViva(view, content) {
    _vistasVivas.delete(view);
    if (!_vistaCargadaOk || VISTAS_NO_VIVAS.has(view) || MODULOS_EN_CONSTRUCCION[view]) return;
    if (_ultimaMutacionTs > _vistaEntradaTs) return;                       // aquí se guardó algo
    if (!content.firstChild || content.querySelector('.loading-view, .leaflet-container, iframe')) return;
    // Algo seguía cargando (un spinner a la vista): al volver se quedaría así
    if ([...content.querySelectorAll('.fa-spinner')].some(el => el.offsetParent !== null)) return;
    const scroll = _scrollDeVista(content);
    const frag = document.createDocumentFragment();
    while (content.firstChild) frag.appendChild(content.firstChild);
    _vistasVivas.set(view, { frag, scroll, ts: Date.now() });
    while (_vistasVivas.size > VISTAS_VIVAS_MAX) _vistasVivas.delete(_vistasVivas.keys().next().value);
}

/** Aviso discreto cuando lo que se ve tiene más de un minuto, con botón para actualizar */
function _avisoVistaViva(ts) {
    document.getElementById('vista-viva-aviso')?.remove();
    const minutos = Math.floor((Date.now() - ts) / 60000);
    if (ts == null || Date.now() - ts < VISTA_VIVA_AVISO_MS) return;
    const aviso = document.createElement('button');
    aviso.type = 'button';
    aviso.id = 'vista-viva-aviso';
    aviso.title = 'Volver a cargar esta pantalla con los datos de ahora';
    aviso.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:900;display:flex;align-items:center;gap:8px;min-height:40px;padding:0 14px;border:1px solid #cbd5e1;border-radius:999px;background:#fff;color:#334155;font:inherit;font-size:.85rem;box-shadow:0 4px 14px rgba(15,23,42,.15);cursor:pointer';
    aviso.innerHTML = `<i class="fas fa-clock" style="color:#64748b"></i> Datos de hace ${minutos} min · <b style="color:#15803d"><i class="fas fa-rotate-right"></i> Actualizar</b>`;
    aviso.onclick = () => navigateTo(currentView);
    document.body.appendChild(aviso);
}

// ═══════════════════════════════════════════════════════════════════════════════
// INICIALIZACIÓN
// ═══════════════════════════════════════════════════════════════════════════════
// LIMPIAR CACHÉ CORRUPTO (prevenir loops de redirección)
// ═══════════════════════════════════════════════════════════════════════════════

function cleanupCorruptedCache() {
    // Detectar si estamos en un loop de redirección
    const lastVisit = sessionStorage.getItem('lastERPVisit');
    const now = Date.now();

    if (lastVisit && (now - parseInt(lastVisit)) < 2000) {
        console.warn('⚠️ Loop de redirección detectado. Limpiando caché...');
        localStorage.removeItem('currentView');
        sessionStorage.removeItem('lastERPVisit');
    } else {
        sessionStorage.setItem('lastERPVisit', now.toString());
    }
}

// ═══════════════════════════════════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', async () => {
    cleanupCorruptedCache();
    await initNavigation();
});

async function initNavigation() {
    try {
        console.log('Iniciando navegación ERP...');

        // Verificar sesión
        const session = await checkSession();
        console.log('Sesión verificada:', session.authenticated ? session.user?.rol : 'No autenticado');

        if (!session.authenticated) {
            window.location.href = '/login';
            return;
        }

        // Chequeo periódico de sesión para redireccionar si expira por inactividad
        setInterval(async () => {
            try {
                const currentSession = await checkSession();
                if (!currentSession.authenticated) {
                    console.warn('Sesión expirada detectada por el chequeo periódico. Redirigiendo...');
                    window.location.href = '/login';
                }
            } catch (err) {
                console.error('Error en chequeo periódico de sesión:', err);
            }
        }, 30000); // Cada 30 segundos

        currentUser = session.user;
        window.currentUser = session.user; // expuesto para módulos externos

        // Renderizar sidebar
        console.log('Renderizando sidebar para rol:', currentUser.rol);
        renderSidebar();

        // Cargar badges (contadores) - no bloquear si falla
        try {
            await loadBadges();
        } catch (badgeError) {
            console.warn('Error al cargar badges (no crítico):', badgeError);
        }

        // Polling automático de notificaciones
        startBadgePolling();

        // Cargar vista inicial — prioridad: hash de la URL → localStorage → dashboard
        const hashView    = location.hash ? normalizarVistaLegacy(location.hash.slice(1)) : null; // quita el '#'
        const savedView   = normalizarVistaLegacy(localStorage.getItem('currentView'));
        const allowedViews = getAllowedViewsForRole(currentUser.rol);

        let initialView = window.APP_DEPLOYMENT?.mapsOnly ? 'mapas' : 'dashboard';
        const candidate = hashView || savedView;
        if (candidate && allowedViews.has(candidate)) {
            initialView = candidate;
        } else if (candidate) {
            console.warn(`Vista '${candidate}' no válida o sin permiso. Usando dashboard.`);
            localStorage.removeItem('currentView');
        }

        // Listener: botones Atrás / Adelante del browser
        window.addEventListener('hashchange', () => {
            if (_ignoreNextHashChange) { _ignoreNextHashChange = false; return; }
            const view = location.hash ? normalizarVistaLegacy(location.hash.slice(1)) : 'dashboard';
            if (view && view !== currentView && allowedViews.has(view)) {
                navigateTo(view, { reusar: true });
            }
        });

        console.log('Cargando vista inicial:', initialView);
        navigateTo(initialView);

        // Event listeners
        setupEventListeners();

        console.log('Navegación ERP inicializada correctamente');
    } catch (error) {
        console.error('Error crítico al inicializar navegación:', error);
        // Mostrar error en el contenido principal
        const content = document.getElementById('app-content');
        if (content) {
            content.innerHTML = `
                <div class="empty-state" style="padding: 40px; text-align: center;">
                    <i class="fas fa-exclamation-triangle" style="font-size: 3rem; color: #c62828; margin-bottom: 15px;"></i>
                    <h3>Error al cargar el sistema</h3>
                    <p>${error.message || 'Error desconocido'}</p>
                    <button onclick="window.location.reload()" style="margin-top: 15px; padding: 10px 20px; background: #1a472a; color: white; border: none; border-radius: 6px; cursor: pointer;">
                        <i class="fas fa-sync"></i> Reintentar
                    </button>
                </div>
            `;
        }
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// Vistas que no están en el menú pero se abren desde botones de otras vistas
// (p. ej. "Registrar descargo" desde la orden), para no repetir entradas en el menú
const VISTAS_DESDE_BOTONES = {
    tecnico_agronomo: ['descargo-nuevo', 'inventario-general-ficha'],
    administrador: ['ns-nueva', 'inventario-general-ficha', 'inventario-general-propiedades'],   // Despachar: Nota de Salida de una orden
    gerente: ['inventario-general-ficha', 'inventario-general-propiedades'],
    sysadmin: ['inventario-general-ficha'],
    contador: ['inventario-general-ficha', 'inventario-general-propiedades']
};

function getAllowedViewsForRole(rol) {
    if (window.APP_DEPLOYMENT?.mapsOnly) {
        const permisos = currentUser?.permisos || [];
        return new Set([
            ...(permisos.includes('mapas:ver') ? ['mapas'] : []),
            ...(permisos.includes('mapas:editar') ? ['mapas-editor'] : [])
        ]);
    }
    const menus = MENUS_POR_ROL[rol] || [];
    const views = new Set(VISTAS_DESDE_BOTONES[rol] || []);

    menus.forEach(menu => {
        if (menu.view) {
            views.add(menu.view);
        }
        if (menu.submenu && Array.isArray(menu.submenu)) {
            menu.submenu.forEach(sub => {
                if (sub.view) {
                    views.add(sub.view);
                }
            });
        }
    });

    return views;
}

// RENDERIZADO DEL SIDEBAR
// ═══════════════════════════════════════════════════════════════════════════════

function renderSidebar() {
    const sidebar = document.getElementById('app-sidebar');
    if (!sidebar) {
        console.error('Sidebar element not found!');
        return;
    }

    console.log('renderSidebar: Rol del usuario:', currentUser?.rol);
    const menus = window.APP_DEPLOYMENT?.mapsOnly
        ? [...getAllowedViewsForRole(currentUser?.rol)].map(view => ({
            id: view, view, icon: 'fas fa-map', label: view === 'mapas' ? 'Ver Mapas' : 'Editor de Lotes'
        })) : MENUS_POR_ROL[currentUser?.rol] || [];
    console.log('renderSidebar: Menus cargados:', menus.length);

    sidebar.innerHTML = `
        <!-- Header -->
        <div class="sidebar-header">
            <img src="/public/assets/images/lasierra360-icono.png" alt="LaSierra360" class="sidebar-logo" onerror="this.style.display='none'">
            <div class="sidebar-brand">
                <h1>${window.APP_DEPLOYMENT?.mapsOnly ? 'Agro<b>Paramo</b>' : 'LaSierra<b>360</b>'}</h1>
                <span>${window.APP_DEPLOYMENT?.mapsOnly ? 'Mapas de Lotes' : 'Sistema ERP Agrícola'}</span>
            </div>
        </div>

        <!-- Botones Rápidos (Fase 1 Franklin) -->
        <div class="sidebar-quick-nav">
            <button class="btn-quick" onclick="window.history.back()" title="Atrás">
                <i class="fas fa-arrow-left"></i>
                <span>Atrás</span>
            </button>
            <button class="btn-quick" onclick="navigateTo('dashboard');return false;" title="Dashboard">
                <i class="fas fa-th-large"></i>
                <span>Dashboard</span>
            </button>
        </div>

        <!-- Usuario -->
        <div class="sidebar-user">
            <div class="user-avatar">${currentUser.fotoUrl
                ? `<img src="${currentUser.fotoUrl}" alt="" onerror="this.remove()">`
                : getInitials(currentUser.nombreCompleto || currentUser.username)}</div>
            <div class="user-info">
                <div class="user-name">${currentUser.nombreCompleto || currentUser.username}</div>
                <div class="user-role">${getRolLabel(currentUser.rol)}</div>
            </div>
            <div class="sidebar-notif-actions">
                <button id="btn-mi-firma" class="btn-notif" onclick="window.MiFirma && window.MiFirma.abrir()"
                    title="${currentUser.firmaUrl ? 'Ver/actualizar mi firma' : 'Firmar (aún no tienes una firma guardada)'}">
                    <i class="fas fa-signature" style="${currentUser.firmaUrl ? '' : 'opacity:.6;'}"></i>
                </button>
                <button id="btn-refresh-notif" class="btn-notif" onclick="refreshNotifications()" title="Actualizar notificaciones">
                    <i class="fas fa-sync-alt"></i>
                </button>
                <div class="btn-notif bell-wrapper" title="Notificaciones">
                    <i class="fas fa-bell"></i>
                    <span id="bell-badge" class="bell-badge" style="display:none;">0</span>
                </div>
            </div>
        </div>

        <!-- Navegación -->
        <nav class="sidebar-nav">
            ${renderMenuConSecciones(menus)}
        </nav>

        <!-- Footer -->
        <div class="sidebar-footer">
            <button class="sidebar-toggle" onclick="toggleSidebar()">
                <i class="fas fa-chevron-left"></i>
            </button>
            <button class="btn-logout" onclick="logout()">
                <i class="fas fa-sign-out-alt"></i>
                <span>Cerrar Sesión</span>
            </button>
        </div>
    `;

    // Actualizar badges
    updateBadges();
}

// ── Secciones del menú (Campaña, Bodega…) que se contraen enteras ──────────────
// Lo que va antes del primer título (Dashboard, Pendientes) queda siempre visible.
// Las secciones contraídas se recuerdan en este navegador.
const _CLAVE_SECCIONES = 'menuSeccionesContraidas';

function _seccionesContraidas() {
    try { return new Set(JSON.parse(localStorage.getItem(_CLAVE_SECCIONES) || '[]')); }
    catch (_) { return new Set(); }
}

function _slugSeccion(nombre) {
    return String(nombre).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

function renderMenuConSecciones(menus) {
    const contraidas = _seccionesContraidas();
    let html = '';
    let abierta = false;
    menus.forEach(menu => {
        if (menu.seccion) {
            if (abierta) html += '</div></div>';
            const slug = _slugSeccion(menu.seccion);
            html += `
                <div class="nav-section${contraidas.has(slug) ? ' contraida' : ''}" id="seccion-${slug}">
                    <button type="button" class="nav-section-title nav-section-toggle" onclick="toggleSeccion('${slug}')"
                            title="Contraer o expandir ${menu.seccion}">
                        <span>${menu.seccion}</span>
                        <i class="fas fa-chevron-down"></i>
                    </button>
                    <div class="nav-section-body">`;
            abierta = true;
        } else {
            html += renderMenuItem(menu);
        }
    });
    if (abierta) html += '</div></div>';
    return html;
}

function toggleSeccion(slug) {
    const sec = document.getElementById(`seccion-${slug}`);
    if (!sec) return;
    sec.classList.toggle('contraida');
    const contraidas = _seccionesContraidas();
    if (sec.classList.contains('contraida')) contraidas.add(slug); else contraidas.delete(slug);
    try { localStorage.setItem(_CLAVE_SECCIONES, JSON.stringify([...contraidas])); } catch (_) {}
}

// Marca de módulo en construcción (ver MODULOS_EN_CONSTRUCCION)
const _PRONTO = '<em class="nav-pronto" title="Módulo en construcción">Pronto</em>';

function renderMenuItem(menu) {
    if (menu.submenu) {
        const todoPronto = menu.submenu.every(sub => sub.pronto);
        return `
            <div class="nav-dropdown" id="dropdown-${menu.id}">
                <div class="nav-dropdown-toggle" onclick="toggleDropdown('${menu.id}')">
                    <span class="nav-icon-text">
                        <i class="${menu.icon}"></i>
                        <span>${menu.label}</span>
                        ${todoPronto ? _PRONTO : ''}
                    </span>
                    ${menu.badge ? `<span class="nav-badge" data-badge="${menu.badge}">0</span>` : ''}
                    ${(!menu.badge && menu.submenu.some(sub => sub.badge))
                        ? `<span class="nav-badge nav-badge-suma" data-badge-suma="${menu.submenu.filter(sub => sub.badge).map(sub => sub.badge).join(',')}" title="Pendientes dentro de este grupo" style="display:none">0</span>`
                        : ''}
                    <i class="fas fa-chevron-down"></i>
                </div>
                <div class="nav-dropdown-menu">
                    ${menu.submenu.map(sub => `
                        <a class="nav-item" href="#${sub.view}" data-view="${sub.view}" onclick="navigateTo('${sub.view}', { reusar: true });return false;">
                            <i class="${sub.icon}"></i>
                            <span>${sub.label}</span>
                            ${sub.pronto ? _PRONTO : ''}
                            ${sub.badge ? `<span class="nav-badge" data-badge="${sub.badge}">0</span>` : ''}
                        </a>
                    `).join('')}
                </div>
            </div>
        `;
    } else {
        return `
            <a class="nav-item" href="#${menu.view}" data-view="${menu.view}" onclick="navigateTo('${menu.view}', { reusar: true });return false;">
                <i class="${menu.icon}"></i>
                <span>${menu.label}</span>
                ${menu.pronto ? _PRONTO : ''}
                ${menu.badge ? `<span class="nav-badge" data-badge="${menu.badge}">0</span>` : ''}
            </a>
        `;
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// NAVEGACIÓN
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * opciones.reusar: true desde el menú y con Atrás/Adelante — si la vista quedó
 * guardada hace poco, se muestra tal cual la dejó. Las llamadas del propio código
 * (después de guardar, abrir un detalle, etc.) siempre cargan de nuevo.
 */
async function navigateTo(view, opciones = {}) {
    if (window.APP_DEPLOYMENT?.mapsOnly && !getAllowedViewsForRole(currentUser?.rol).has(view)) {
        view = 'mapas';
        if (!getAllowedViewsForRole(currentUser?.rol).has(view)) return;
    }
    // Un segundo toque en el módulo abierto no debe reiniciar su pantalla o formulario.
    if (opciones.reusar && view === currentView && (_vistaCargadaOk || _vistaPendiente === view)) {
        registrarDiagnosticoVista('navegacion-repetida-omitida', { destino: view });
        document.getElementById('app-sidebar')?.classList.remove('mobile-open');
        document.getElementById('mobile-overlay')?.classList.remove('show');
        return;
    }
    const mySeq = ++_navSeq; // cada llamada tiene su propio número de secuencia
    _vistaPendiente = null;
    registrarDiagnosticoVista('navegacion', { destino: view, origen: opciones.reusar ? 'menu/historial' : 'accion',
        llamada: new Error().stack?.split('\n').slice(2, 5).join('\n') });

    const content = document.getElementById('app-content');
    document.getElementById('vista-viva-aviso')?.remove();
    if (content && currentView !== view) _guardarVistaViva(currentView, content);
    else _vistasVivas.delete(view);   // la misma vista otra vez = actualizar
    _vistaCargadaOk = false;

    currentView = view;
    localStorage.setItem('currentView', view);

    // Sincronizar URL — suprimir el hashchange para no disparar doble carga
    if (location.hash !== '#' + view) {
        _ignoreNextHashChange = true;
        location.hash = view;
    }

    // Actualizar clases activas
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
        if (item.dataset.view === view) {
            item.classList.add('active');
            // Abrir el módulo y la sección que contienen la vista, para ver dónde se está
            item.closest('.nav-dropdown')?.classList.add('open');
            item.closest('.nav-section')?.classList.remove('contraida');
        }
    });

    // En tablet/móvil el menú se cierra solo al elegir una vista
    const sidebarEl = document.getElementById('app-sidebar');
    if (sidebarEl?.classList.contains('mobile-open')) {
        sidebarEl.classList.remove('mobile-open');
        document.getElementById('mobile-overlay')?.classList.remove('show');
    }

    // Cargar contenido de la vista
    if (!content) return;

    // Vuelta a una vista guardada: aparece tal como quedó
    const viva = opciones.reusar ? _vistasVivas.get(view) : null;
    _vistasVivas.delete(view);
    if (viva && Date.now() - viva.ts < VISTA_VIVA_MAX_MS) {
        content.textContent = '';
        content.appendChild(viva.frag);
        viva.scroll.forEach(s => { s.el.scrollTop = s.top; s.el.scrollLeft = s.left; });
        _vistaEntradaTs = Date.now();
        _vistaCargadaOk = true;
        _avisoVistaViva(viva.ts);
        return;
    }

    content.innerHTML = '<div class="loading-view"><i class="fas fa-spinner fa-spin fa-2x"></i><p>Cargando...</p></div>';
    _vistaPendiente = view;
    _vistaEntradaTs = Date.now();

    try {
        await loadView(view, content);
        // Si llegó otra navegación mientras esperábamos, descartar este resultado
        if (mySeq !== _navSeq) return;
        _vistaCargadaOk = true;
        registrarDiagnosticoVista('vista-lista', { destino: view });
    } catch (error) {
        if (mySeq !== _navSeq) return;
        console.error('Error al cargar vista:', error);
        content.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-exclamation-triangle"></i>
                <h3>Error al cargar</h3>
                <p>${error.message}</p>
            </div>
        `;
    } finally {
        if (mySeq === _navSeq) _vistaPendiente = null;
    }
}

async function loadView(view, container) {
    const viewLoaders = {
        'dashboard': loadDashboard,
        'orden-nueva': loadOrdenNueva,
        'orden-lista': loadOrdenLista,
        'orden-aprobadas': loadOrdenAprobadas,
        'aprobar-oa': loadAprobarOA,
        'ns-pendientes': loadNSPendientes,
        'ns-nueva': loadNSNueva,
        'ns-lista': loadNSLista,
        'devolucion-nueva': loadDevolucionNueva,
        'devolucion-lista': loadDevolucionLista,
        'dev-aprobar': loadDevAprobar,
        'aprobar-da': loadAprobarDA,
        'pendientes-mayerly': loadPendientesMayerly,
        'campanias-siembras': loadCampaniasSiembras,
        // Producción (produccion*.js): planificación, preparación del área y siembra
        'siembra-avance': (c) => loadSiembraAvance(c),
        'prep-ordenes': (c) => loadPreparacion(c, 'ordenes'),
        'prep-labores': (c) => loadPreparacion(c, 'labores'),
        'prep-liberacion': (c) => loadPreparacion(c, 'liberacion'),
        'plan-campania': (c) => loadPlanCampania(c),
        'paquetes': (c) => loadPaquetes(c),
        'variedades': (c) => loadVariedades(c),
        'rentabilidad': loadRentabilidad,
        'costos-siembra': loadCostosSiembra,
        'descargo-nuevo': loadDescargoNuevo,
        'descargo-lista': loadDescargoLista,
        'inventario-productos': loadInventarioProductos,
        'inventario-movimientos': loadInventarioMovimientos,
        'inventario-carga': loadInventarioCarga,
        'inventario-carga-excel': loadInventarioCargaExcel,
        'inventario-producto-nuevo': loadInventarioProductoNuevo,
        'inventario-stock-ingreso': loadInventarioStockIngreso,
        'inventario-historial': loadInventarioHistorial,
        'inventario-analisis': loadInventarioAnalisis,
        'inventario-consulta': loadInventarioConsulta,
        'inventario-valorizar': loadInventarioValorizar,
        'inventario-casa-comercial': loadCasaComercialLista,
        'inventario-general': (c) => loadInventarioGeneral(c),
        'inventario-trazabilidad': (c) => loadTrazabilidadInsumos(c),
        'transporte': (c) => loadTransporte(c),
        'combustible': (c) => loadCombustible(c),
        'comedor': (c) => loadComedor(c, 'planilla'),
        'comedor-viveres': (c) => loadComedor(c, 'viveres'),
        'inventario-general-ficha': (c) => loadInventarioGeneralFicha(c),
        'inventario-general-propiedades': (c) => loadInventarioGeneralPropiedades(c),
        'usuarios': loadUsuarios,
        'admin-usuarios': loadAdminUsuarios,
        'admin-buzon': loadAdminBuzon,
        'admin-logs': loadAdminLogs,
        'admin-sesiones': loadAdminSesiones,
        'admin-config': loadAdminConfig,
        'reportes': loadReportes,
        'mapas': loadMapas,
        'mapas-editor': loadMapasEditor,
        'ordenes-legacy': loadOrdenesLegacy,
        'seguimiento-flujo': loadSeguimientoFlujo,
        'tractor-reportar': loadTractorReportar,
        'tractores-lista': loadTractoresLista,
        'calendario': loadCalendario,
        'precipitaciones': loadPrecipitaciones,
        'monitoreo': loadFitosanitario,
        'tareas-monitoreo': (c) => typeof loadTareasFitosanitarias === 'function' ? loadTareasFitosanitarias(c) : (c.innerHTML = '<div class="alert alert-danger">Módulo de tareas no disponible</div>'),
        'tareas-monitoreo-nueva': (c) => typeof loadTareasFitosanitariasNueva === 'function' ? loadTareasFitosanitariasNueva(c) : (c.innerHTML = '<div class="alert alert-danger">Módulo de tareas no disponible</div>'),
        'tareas-monitoreo-mias': (c) => typeof loadTareasMias === 'function' ? loadTareasMias(c) : (c.innerHTML = '<div class="alert alert-danger">Módulo de tareas no disponible</div>'),
        'trazabilidad-monitoreo': (c) => typeof loadTrazabilidadFitosanitaria === 'function' ? loadTrazabilidadFitosanitaria(c) : (c.innerHTML = '<div class="alert alert-danger">Módulo de trazabilidad no disponible</div>'),
        'cosecha-oc-lista': loadCosechaOcLista,
        'cosecha-oc-form':  loadCosechaOcForm,
    };

    const loader = viewLoaders[view];
    if (loader) {
        await loader(container);
    } else if (MODULOS_EN_CONSTRUCCION[view]) {
        loadEnConstruccion(container, view);
    } else {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-tools"></i>
                <h3>Vista en desarrollo</h3>
                <p>Esta sección estará disponible próximamente.</p>
            </div>
        `;
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// MÓDULOS EN CONSTRUCCIÓN
// Ya figuran en el menú (con la marca "Pronto") para ver cómo queda el ERP,
// pero todavía no hacen nada: muestran qué harán y a dónde ir mientras tanto.
// ═══════════════════════════════════════════════════════════════════════════════

const MODULOS_EN_CONSTRUCCION = {
    'pronto-ficha-lote': {
        titulo: 'Ficha del Lote', icono: 'fas fa-map-location-dot', seccion: 'Campaña',
        que: 'Una página por lote y campaña con su línea de tiempo: preparación, siembra, cada monitoreo, cada aplicación con sus productos, la cosecha y lo que costó por hectárea.',
        campo: 'El agricultor piensa por lote ("¿qué le pasó al A13?"). Además, el historial que pide la preparación del área (cultivo anterior, rotación, aplicaciones, rendimiento) sale de aquí solo.',
        mientras: [['mapas', 'Ver Mapas'], ['seguimiento-flujo', 'Aplicaciones Fitosanitarias']]
    },
    'pronto-prep-plan': {
        titulo: 'Plan e Inspección Inicial', icono: 'fas fa-clipboard-check', seccion: 'Campaña › Preparación del Área', doc: 'RV.PPRO.02 · RV.FPRO.02.1',
        que: 'Accesos, drenajes, erosión, compactación y malezas del lote; riesgos con sus medidas y oportunidades con su evaluación, en secciones separadas. Incluye el análisis de suelo cuando la gerencia lo pide.',
        campo: 'Lo que hoy se llena en papel queda ligado al lote y sirve de evidencia para la auditoría.',
        mientras: [['mapas', 'Ver Mapas']]
    },
    'pronto-prep-labores': {
        titulo: 'Labores y Enmiendas', icono: 'fas fa-person-digging', seccion: 'Campaña › Preparación del Área', doc: 'RV.FPRO.02.1',
        que: 'Subsolado, arado, rastra, nivelación, camellones y surcos, con máquina, hectáreas y fechas; enmiendas (cal, yeso, materia orgánica) que salen de bodega. Antes de cada labor, la revisión de la máquina.',
        campo: 'Lo caro de preparar son las pasadas de máquina. Registrar hectáreas por labor y máquina deja ver el costo de preparación por hectárea, que hoy se pierde.',
        mientras: [['tractor-reportar', 'Tractores'], ['tractores-lista', 'Tractores']]
    },
    'pronto-prep-liberacion': {
        titulo: 'Liberación de Lotes', icono: 'fas fa-flag-checkered', seccion: 'Campaña › Preparación del Área', doc: 'RV.PPRO.02',
        que: 'Inspección final (nivelación, drenajes, humedad, obstáculos) y el V°B° del Coordinador de Campo. Sin liberación, el lote no se podrá sembrar en el sistema.',
        campo: 'El procedimiento lo exige; el sistema lo hace cumplir y deja la evidencia.',
        mientras: [['mapas', 'Ver Mapas']]
    },
    'pronto-siembra-avance': {
        titulo: 'Avance de Siembra y DDS', icono: 'fas fa-hourglass-half', seccion: 'Campaña › Siembra', doc: 'RV.FPRO.03.1',
        que: 'Hectáreas sembradas por variedad, días después de siembra (DDS) de cada lote y fecha estimada de cosecha (siembra final + ciclo + 5 días), calculados solos.',
        campo: 'Los DDS son el reloj de la campaña: "A13 cumple 30 DDS, toca monitoreo".',
        mientras: [['campanias-siembras', 'Campañas y Siembras'], ['calendario', 'Calendario Agrícola']]
    },
    'pronto-control-cosecha': {
        titulo: 'Control de Cosecha', icono: 'fas fa-scale-balanced', seccion: 'Campaña › Cosecha', doc: 'RV.FPRO.03.1 (Resumen)',
        que: 'El resumen del Excel hecho solo: por lote, variedad e industria, hectáreas cosechadas, avance, toneladas netas, rendimiento y transporte.',
        campo: 'La diferencia entre el peso de balanza y el peso líquido en la industria es plata: mostrarla por camión y por industria deja ver qué destino descuenta más.',
        mientras: [['cosecha-oc-lista', 'Órdenes de Carga']]
    },
    'pronto-flota': {
        titulo: 'Flota Vehicular', icono: 'fas fa-truck-pickup', seccion: 'Maquinaria y flota',
        que: 'Camionetas: combustible con kilómetros por litro, solicitudes de mantenimiento con aprobación, cambios de aceite e implementos (hoy en los Excel de control de autos).',
        campo: 'El consumo por kilómetro y los mantenimientos atrasados son los gastos que se escapan sin que nadie los vea.',
        mientras: [['tractores-lista', 'Tractores']]
    },
    'pronto-salud': {
        titulo: 'Salud del Sistema', icono: 'fas fa-heart-pulse', seccion: 'Administración',
        que: 'La caja negra de las recargas y salidas al login, las migraciones pendientes y los datos duplicados, en un solo lugar.',
        campo: 'Ver los problemas antes de que el usuario los sufra en campo.',
        mientras: [['admin-logs', 'Logs del Sistema']]
    }
};

function loadEnConstruccion(container, view) {
    const m = MODULOS_EN_CONSTRUCCION[view];
    const permitidas = getAllowedViewsForRole(currentUser?.rol);
    const vistos = new Set();
    const mientras = (m.mientras || []).filter(([v]) => permitidas.has(v) && !vistos.has(v) && vistos.add(v));
    container.innerHTML = `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <h2><i class="${m.icono}"></i> ${m.titulo}</h2>
            </div>
        </div>
        <div class="app-content">
            <div class="pronto-caja">
                <div class="pronto-icono"><i class="${m.icono}"></i></div>
                <span class="pronto-chip"><i class="fas fa-person-digging"></i> En construcción</span>
                <h3>${m.titulo}</h3>
                <p class="pronto-ruta">${m.seccion}${m.doc ? ' · ' + m.doc : ''}</p>
                <p class="pronto-aviso">Este módulo se encuentra en construcción. Así se verá su lugar en el menú; pronto estará disponible.</p>
                <div class="pronto-bloque">
                    <b><i class="fas fa-list-check"></i> Qué va a hacer</b>
                    <p>${m.que}</p>
                </div>
                ${m.campo ? `<div class="pronto-bloque campo">
                    <b><i class="fas fa-seedling"></i> Por qué importa en el campo</b>
                    <p>${m.campo}</p>
                </div>` : ''}
                ${mientras.length ? `<div class="pronto-mientras">
                    <span>Mientras tanto puedes usar:</span>
                    ${mientras.map(([v, l]) => `<button type="button" class="btn-action success" onclick="navigateTo('${v}')"><i class="fas fa-arrow-right"></i> ${l}</button>`).join('')}
                </div>` : ''}
            </div>
        </div>
        <style>
            .pronto-caja { max-width: 680px; margin: 24px auto; background: var(--bg-card, #fff); border: 1px solid var(--border-color, #e2e8f0);
                           border-radius: 16px; padding: 32px 28px; text-align: center; box-shadow: 0 4px 18px rgba(15, 23, 42, 0.06); }
            .pronto-icono { width: 76px; height: 76px; margin: 0 auto 14px; border-radius: 20px; display: flex; align-items: center; justify-content: center;
                            font-size: 2rem; color: #1b5e20; background: linear-gradient(135deg, #e8f5e9, #f1f8e9); border: 1px solid #c8e6c9; }
            .pronto-chip { display: inline-flex; align-items: center; gap: 6px; background: #fef3c7; color: #92400e; border: 1px solid #fde68a;
                           border-radius: 99px; padding: 4px 12px; font-size: 0.78rem; font-weight: 700; }
            .pronto-caja h3 { margin: 12px 0 4px; font-size: 1.35rem; color: var(--text-primary, #0f172a); }
            .pronto-ruta { margin: 0 0 14px; color: var(--text-secondary, #64748b); font-size: 0.85rem; }
            .pronto-aviso { margin: 0 auto 20px; max-width: 480px; color: var(--text-primary, #334155); font-size: 0.95rem; }
            .pronto-bloque { text-align: left; background: var(--bg-secondary, #f8fafc); border-radius: 10px; padding: 12px 16px; margin-bottom: 10px; }
            .pronto-bloque b { display: block; color: var(--text-primary, #0f172a); font-size: 0.88rem; margin-bottom: 4px; }
            .pronto-bloque b i { color: #2e7d32; margin-right: 6px; }
            .pronto-bloque p { margin: 0; color: var(--text-secondary, #475569); font-size: 0.88rem; line-height: 1.5; }
            .pronto-bloque.campo { background: #f0fdf4; border: 1px solid #bbf7d0; }
            .pronto-mientras { margin-top: 18px; display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; align-items: center; }
            .pronto-mientras span { width: 100%; color: var(--text-secondary, #64748b); font-size: 0.85rem; }
        </style>
    `;
}

// ═══════════════════════════════════════════════════════════════════════════════
// FUNCIONES DE UI
// ═══════════════════════════════════════════════════════════════════════════════

function toggleSidebar() {
    const sidebar = document.getElementById('app-sidebar');
    sidebar.classList.toggle('collapsed');
    localStorage.setItem('sidebarCollapsed', sidebar.classList.contains('collapsed'));
}

function toggleDropdown(id) {
    const dropdown = document.getElementById(`dropdown-${id}`);
    dropdown.classList.toggle('open');
}

function toggleMobileMenu() {
    const sidebar = document.getElementById('app-sidebar');
    const overlay = document.getElementById('mobile-overlay');
    sidebar.classList.toggle('mobile-open');
    overlay.classList.toggle('show');
}

// ═══════════════════════════════════════════════════════════════════════════════
// BADGES Y CONTADORES
// ═══════════════════════════════════════════════════════════════════════════════

async function loadBadges() {
    if (window.APP_DEPLOYMENT?.mapsOnly) return;
    try {
        // Cargar contadores según el rol. Las órdenes ya no esperan aprobación gerencial,
        // así que solo Mayerly tiene pendientes que atender.
        if (currentUser.rol === 'administrativa' || currentUser.rol === 'administrador') {
            // OA aprobadas pendientes de NS (sin NS existente)
            try {
                let response = await fetch('/api/notas-salida/ordenes-disponibles');
                if (!response.ok) {
                    response = await fetch('/api/ordenes/aprobadas');
                }
                if (response.ok) {
                    const data = await response.json();
                    badges['ns-pendientes'] = data.total || 0;
                }
            } catch (e) {
                console.warn('No se pudo cargar badge de NS pendientes:', e);
            }

            // Descargos registrados esperando su validación
            try {
                const response = await fetch('/api/descargos?estado=registrado');
                if (response.ok) badges['da-pendientes'] = (await response.json()).total || 0;
            } catch (e) {
                console.warn('No se pudo cargar badge de descargos por validar:', e);
            }

            // Devoluciones esperando su aprobación
            try {
                const response = await fetch('/api/devoluciones/pendientes');
                if (response.ok) badges['dev-pendientes'] = (await response.json()).total || 0;
            } catch (e) {
                console.warn('No se pudo cargar badge de devoluciones por aprobar:', e);
            }
        }

        badges['pendientes-total'] = (badges['ns-pendientes'] || 0) + (badges['da-pendientes'] || 0) + (badges['dev-pendientes'] || 0);
        updateBadges();
    } catch (error) {
        console.error('Error al cargar badges:', error);
    }
}

function updateBadges() {
    Object.entries(badges).forEach(([key, value]) => {
        const badgeElements = document.querySelectorAll(`[data-badge="${key}"]`);
        badgeElements.forEach(el => {
            el.textContent = value;
            el.style.display = value > 0 ? 'inline-block' : 'none';
        });
    });

    // Grupos: muestran la suma de los contadores de sus opciones mientras están cerrados
    document.querySelectorAll('[data-badge-suma]').forEach(el => {
        const total = el.dataset.badgeSuma.split(',').reduce((suma, key) => suma + (badges[key] || 0), 0);
        el.textContent = total;
        el.style.display = total > 0 ? 'inline-block' : 'none';
    });

    // Actualizar campana del header
    const totalNotif = Object.values(badges).reduce((sum, v) => sum + v, 0);
    const bellBadge = document.getElementById('bell-badge');
    if (bellBadge) {
        bellBadge.textContent = totalNotif;
        bellBadge.style.display = totalNotif > 0 ? 'flex' : 'none';
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// POLLING DE NOTIFICACIONES (Auto-refresh cada 30s)
// ═══════════════════════════════════════════════════════════════════════════════

function startBadgePolling() {
    if (window.APP_DEPLOYMENT?.mapsOnly) return;
    if (badgePollingInterval) clearInterval(badgePollingInterval);
    badgePollingInterval = setInterval(async () => {
        const prevBadges = { ...badges };
        await loadBadges();

        // Detectar nuevas notificaciones
        Object.entries(badges).forEach(([key, value]) => {
            const prev = prevBadges[key] || 0;
            if (value > prev) {
                const diff = value - prev;
                const labels = {
                    'pendientes': `${diff} nueva(s) orden(es) pendiente(s) de aprobacion`,
                    'ns-pendientes': `${diff} orden(es) lista(s) para despacho`,
                    'da-pendientes': `${diff} descargo(s) por validar`,
                    'dev-pendientes': `${diff} devolucion(es) pendiente(s)`
                };
                showToast(labels[key] || `${diff} nueva(s) notificacion(es)`, 'info');
            }
        });
    }, BADGE_POLL_SECONDS * 1000);
}

function stopBadgePolling() {
    if (badgePollingInterval) {
        clearInterval(badgePollingInterval);
        badgePollingInterval = null;
    }
}

async function refreshNotifications() {
    if (window.APP_DEPLOYMENT?.mapsOnly) return;
    const btn = document.getElementById('btn-refresh-notif');
    if (btn) {
        btn.classList.add('spinning');
        btn.disabled = true;
    }
    try {
        const prevBadges = { ...badges };
        await loadBadges();

        const totalPrev = Object.values(prevBadges).reduce((s, v) => s + v, 0);
        const totalNow = Object.values(badges).reduce((s, v) => s + v, 0);

        if (totalNow > totalPrev) {
            showToast(`${totalNow - totalPrev} nueva(s) notificacion(es)`, 'info');
        } else {
            showToast('Notificaciones actualizadas', 'success');
        }
    } catch (e) {
        showToast('Error al actualizar', 'error');
    } finally {
        if (btn) {
            setTimeout(() => {
                btn.classList.remove('spinning');
                btn.disabled = false;
            }, 600);
        }
    }
}

function showToast(message, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.style.cssText = 'position:fixed;top:20px;right:20px;z-index:10000;display:flex;flex-direction:column;gap:10px;pointer-events:none;';
        document.body.appendChild(container);
    }

    const icons = { info: 'fas fa-bell', success: 'fas fa-check-circle', error: 'fas fa-exclamation-circle', warning: 'fas fa-exclamation-triangle' };
    const colors = { info: '#1a472a', success: '#2e7d32', error: '#c62828', warning: '#f57c00' };

    const toast = document.createElement('div');
    toast.style.cssText = `
        background: ${colors[type] || colors.info};
        color: white;
        padding: 12px 20px;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 0.9rem;
        pointer-events: auto;
        animation: toastSlideIn 0.3s ease;
        max-width: 360px;
        cursor: pointer;
    `;
    toast.innerHTML = `<i class="${icons[type] || icons.info}"></i><span>${message}</span>`;
    toast.onclick = () => toast.remove();

    container.appendChild(toast);

    setTimeout(() => {
        toast.style.animation = 'toastSlideOut 0.3s ease forwards';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

/**
 * Muestra un modal de confirmación con estilo ERP
 * @param {Object} options { title, message, confirmText, cancelText, onConfirm, onCancel, type }
 */
function showConfirmModal(options = {}) {
    const {
        title = 'Confirmación',
        message = '¿Está seguro de realizar esta acción?',
        confirmText = 'Confirmar',
        cancelText = 'Cancelar',
        onConfirm = null,
        onCancel = null,
        type = 'primary' // primary, danger, warning
    } = options;

    // Eliminar modal anterior si existe
    const oldModal = document.getElementById('erp-sys-modal');
    if (oldModal) oldModal.remove();

    const modal = document.createElement('div');
    modal.id = 'erp-sys-modal';
    modal.className = 'erp-modal-overlay';
    
    const iconClass = type === 'danger' ? 'fa-exclamation-circle' : (type === 'warning' ? 'fa-exclamation-triangle' : 'fa-question-circle');
    const colorClass = type === 'danger' ? 'danger' : (type === 'warning' ? 'warning' : 'primary');

    modal.innerHTML = `
        <div class="erp-modal-container animate-in">
            <div class="erp-modal-header ${colorClass}">
                <i class="fas ${iconClass}"></i>
                <h3>${title}</h3>
                <button class="erp-modal-close" id="modal-close-btn">&times;</button>
            </div>
            <div class="erp-modal-body">
                <p>${message}</p>
            </div>
            <div class="erp-modal-footer">
                <button class="btn-erp-modal secondary" id="modal-cancel-btn">${cancelText}</button>
                <button class="btn-erp-modal ${colorClass}" id="modal-confirm-btn">${confirmText}</button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    // Eventos
    const closeModal = () => {
        modal.querySelector('.erp-modal-container').classList.replace('animate-in', 'animate-out');
        setTimeout(() => modal.remove(), 300);
    };

    document.getElementById('modal-close-btn').onclick = () => { if (onCancel) onCancel(); closeModal(); };
    document.getElementById('modal-cancel-btn').onclick = () => { if (onCancel) onCancel(); closeModal(); };
    document.getElementById('modal-confirm-btn').onclick = () => { if (onConfirm) onConfirm(); closeModal(); };
    
    // Cerrar al hacer clic fuera
    modal.onclick = (e) => { if (e.target === modal) { if (onCancel) onCancel(); closeModal(); } };
}

// Globalizar para que otros módulos lo usen
window.showConfirmModal = showConfirmModal;
window.showToast = showToast;

// Inyectar CSS de animaciones de toast (una sola vez)
(function injectToastCSS() {
    if (document.getElementById('toast-animations')) return;
    const style = document.createElement('style');
    style.id = 'toast-animations';
    style.textContent = `
        @keyframes toastSlideIn { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes toastSlideOut { from { transform: translateX(0); opacity: 1; } to { transform: translateX(100%); opacity: 0; } }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .spinning i { animation: spin 0.6s linear infinite; }
    `;
    document.head.appendChild(style);
})();

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

async function checkSession() {
    try {
        const response = await fetch('/api/session');
        if (!response.ok) {
            console.warn('Respuesta de sesión no OK:', response.status);
            return { authenticated: false };
        }
        const data = await response.json();
        return data;
    } catch (error) {
        console.error('Error verificando sesión:', error);
        return { authenticated: false };
    }
}

async function logout() {
    stopBadgePolling();
    try {
        await fetch('/api/logout', { method: 'POST' });
        window.location.href = '/login';
    } catch (error) {
        console.error('Error al cerrar sesión:', error);
    }
}

function getInitials(name) {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
}

function getRolLabel(rol) {
    const labels = {
        sysadmin: 'Administrador del Sistema',
        gerente: 'Gerente General',
        // Nombres visibles; los roles internos (tecnico_agronomo, auxiliar_agronomo) no cambian
        tecnico: 'Coordinador de Campo',
        tecnico_agronomo: 'Coordinador de Campo',
        administrador: 'Administrador',
        encargado_agronomo: 'Coordinador de Campo',
        auxiliar_agronomo: 'Técnico de Campo',
        administrativa: 'Administrativa',
        admin: 'Administrador',
        editor_mapa: 'Editor de Mapas',
        comercial: 'Demo Comercial',
        contador: 'Contador'
    };
    return labels[rol] || rol;

}

function setupEventListeners() {
    // Restaurar estado del sidebar
    if (localStorage.getItem('sidebarCollapsed') === 'true') {
        document.getElementById('app-sidebar')?.classList.add('collapsed');
    }

    // Mobile menu
    const mobileOverlay = document.getElementById('mobile-overlay');
    if (mobileOverlay) {
        mobileOverlay.addEventListener('click', toggleMobileMenu);
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// LOADERS DE VISTAS (se implementarán en archivos separados)
// ═══════════════════════════════════════════════════════════════════════════════

// Dashboard - Carga vista parcial
async function loadDashboard(container) {
    const loaded = await loadPartialView('dashboard.html', container);
    if (!loaded) {
        // Fallback: dashboard basico inline
        container.innerHTML = `
            <div class="app-header">
                <div class="header-title">
                    <button class="mobile-menu-btn" onclick="toggleMobileMenu()">
                        <i class="fas fa-bars"></i>
                    </button>
                    <h2>Dashboard</h2>
                </div>
            </div>
            <div class="app-content">
                <div style="padding: 40px; text-align: center; color: #666;">
                    <i class="fas fa-info-circle" style="font-size: 2rem; margin-bottom: 10px;"></i>
                    <p>Bienvenido al Sistema ERP LaSierra360</p>
                    <p>Selecciona una opcion del menu para comenzar.</p>
                </div>
            </div>
        `;
    }
}

async function fetchStats() {
    try {
        const [ordenesRes, inventarioRes] = await Promise.all([
            fetch('/api/ordenes/estadisticas').then(r => r.json()).catch(() => ({ data: {} })),
            fetch('/api/inventario/estadisticas').then(r => r.json()).catch(() => ({ data: {} }))
        ]);

        return {
            ordenes: ordenesRes.data || {},
            inventario: inventarioRes.data || {}
        };
    } catch (error) {
        console.error('Error al cargar estadísticas:', error);
        return { ordenes: {}, inventario: {} };
    }
}

function renderStatCards(stats) {
    const rol = currentUser.rol;

    if (rol === 'gerente') {
        return `
            <div class="stat-card">
                <div class="stat-icon warning"><i class="fas fa-hourglass-half"></i></div>
                <div class="stat-info">
                    <h3>${stats.ordenes.pendientesAprobacion || 0}</h3>
                    <p>Pendientes de Aprobar</p>
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-icon success"><i class="fas fa-check-circle"></i></div>
                <div class="stat-info">
                    <h3>${stats.ordenes.aprobadas || 0}</h3>
                    <p>OA Aprobadas</p>
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-icon primary"><i class="fas fa-boxes"></i></div>
                <div class="stat-info">
                    <h3>${stats.inventario.totalProductos || 0}</h3>
                    <p>Productos en Inventario</p>
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-icon danger"><i class="fas fa-exclamation-triangle"></i></div>
                <div class="stat-info">
                    <h3>${stats.inventario.stockBajo || 0}</h3>
                    <p>Stock Bajo</p>
                </div>
            </div>
        `;
    } else if (rol === 'contador') {
        return `
            <div class="stat-card">
                <div class="stat-icon primary"><i class="fas fa-boxes"></i></div>
                <div class="stat-info">
                    <h3>${stats.inventario.totalProductos || 0}</h3>
                    <p>Productos en Inventario</p>
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-icon danger"><i class="fas fa-exclamation-triangle"></i></div>
                <div class="stat-info">
                    <h3>${stats.inventario.stockBajo || 0}</h3>
                    <p>Stock Bajo</p>
                </div>
            </div>
        `;
    } else if (rol === 'tecnico_agronomo' || rol === 'tecnico' || rol === 'encargado_agronomo' || rol === 'auxiliar_agronomo') {

        return `
            <div class="stat-card">
                <div class="stat-icon primary"><i class="fas fa-clipboard-list"></i></div>
                <div class="stat-info">
                    <h3>${stats.ordenes.total || 0}</h3>
                    <p>Total Órdenes</p>
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-icon warning"><i class="fas fa-hourglass-half"></i></div>
                <div class="stat-info">
                    <h3>${stats.ordenes.porEstado?.pendiente || 0}</h3>
                    <p>Pendientes</p>
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-icon success"><i class="fas fa-check-circle"></i></div>
                <div class="stat-info">
                    <h3>${stats.ordenes.aprobadas || 0}</h3>
                    <p>Aprobadas</p>
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-icon info"><i class="fas fa-tractor"></i></div>
                <div class="stat-info">
                    <h3>${stats.ordenes.ejecutadas || 0}</h3>
                    <p>Ejecutadas</p>
                </div>
            </div>
        `;
    } else if (rol === 'auxiliar_agronomo') {
        return `
            <div class="stat-card">
                <div class="stat-icon primary"><i class="fas fa-truck-loading"></i></div>
                <div class="stat-info">
                    <h3>—</h3>
                    <p>NS Asignadas</p>
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-icon warning"><i class="fas fa-undo-alt"></i></div>
                <div class="stat-info">
                    <h3>—</h3>
                    <p>Devoluciones</p>
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-icon success"><i class="fas fa-file-invoice"></i></div>
                <div class="stat-info">
                    <h3>—</h3>
                    <p>Descargos</p>
                </div>
            </div>
        `;
    } else if (rol === 'administrador' || rol === 'administrativa') {
        return `
            <div class="stat-card">
                <div class="stat-icon warning"><i class="fas fa-clipboard-check"></i></div>
                <div class="stat-info">
                    <h3>${stats.ordenes.aprobadas || 0}</h3>
                    <p>OA para Despachar</p>
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-icon primary"><i class="fas fa-truck"></i></div>
                <div class="stat-info">
                    <h3>0</h3>
                    <p>NS Emitidas Hoy</p>
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-icon info"><i class="fas fa-undo"></i></div>
                <div class="stat-info">
                    <h3>0</h3>
                    <p>Devoluciones Pendientes</p>
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-icon success"><i class="fas fa-boxes"></i></div>
                <div class="stat-info">
                    <h3>${stats.inventario.totalProductos || 0}</h3>
                    <p>Productos Disponibles</p>
                </div>
            </div>
        `;
    }

    return `
        <div class="stat-card">
            <div class="stat-icon primary"><i class="fas fa-chart-line"></i></div>
            <div class="stat-info">
                <h3>${stats.ordenes.total || 0}</h3>
                <p>Total Órdenes</p>
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CARGA DINÁMICA DE VISTAS PARCIALES
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Carga una vista parcial desde el servidor y la inyecta en el contenedor
 * @param {string} path - Ruta relativa a /frontend/views/erp/
 * @param {HTMLElement} container - Contenedor donde inyectar el HTML
 */
// Detecta si nginx monta la app bajo un subpath (ej: /erp)
const _basePath = (function() {
    const p = window.location.pathname;
    const m = p.match(/^(\/erp)/);
    return m ? m[1] : '';
})();

async function loadPartialView(path, container) {
    const vigente = vigilarCargaVista(container);
    try {
        const response = await fetch(`${_basePath}/frontend/views/erp/${path}`);
        if (!response.ok) {
            throw new Error(`Vista no encontrada: ${path}`);
        }
        const html = await response.text();
        if (!vigente()) {
            registrarDiagnosticoVista('respuesta-anterior-omitida', { origen: 'vista-parcial' });
            return true; // evita que el loader viejo ejecute su pantalla alternativa
        }

        // Inyectar el HTML
        container.innerHTML = html;

        // Ejecutar scripts inline del HTML cargado
        const scripts = container.querySelectorAll('script');
        scripts.forEach(oldScript => {
            const newScript = document.createElement('script');
            if (oldScript.src) {
                newScript.src = oldScript.src;
            } else {
                newScript.textContent = oldScript.textContent;
            }
            oldScript.parentNode.replaceChild(newScript, oldScript);
        });

        return true;
    } catch (error) {
        if (!vigente()) return true;
        console.error('Error cargando vista parcial:', error);
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-exclamation-triangle"></i>
                <h3>Error al cargar vista</h3>
                <p>${error.message}</p>
            </div>
        `;
        return false;
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// LOADERS DE ÓRDENES DE APLICACIÓN
// ═══════════════════════════════════════════════════════════════════════════════

async function loadOrdenNueva(container) {
    // El paso 1 del formulario son los lotes: se eligen escribiendo, con casillas
    // o con el botón "Elegir en el mapa" (que vuelve aquí con la selección).
    const loaded = await loadPartialView('ordenes/nueva.html', container);
    if (loaded && window.OrdenNuevaModule) {
        window.OrdenNuevaModule.inicializar();
    } else if (!loaded) {
        container.innerHTML = `
            <div class="app-header">
                <div class="header-title">
                    <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                    <h2><i class="fas fa-plus-circle"></i> Nueva Orden de Aplicación</h2>
                </div>
            </div>
            <div class="app-content">
                <div class="empty-state">
                    <i class="fas fa-tools" style="font-size:3rem;color:#ccc;margin-bottom:15px;display:block;"></i>
                    <h3>Vista no disponible</h3>
                    <p>No se pudo cargar el formulario de nueva OA.</p>
                </div>
            </div>
        `;
    }
}

async function loadOrdenLista(container) {
    // Cargar vista parcial de lista de órdenes
    const loaded = await loadPartialView('ordenes/lista.html', container);
    if (!loaded) {
        // Fallback: mostrar mensaje en desarrollo (NO redirigir a vista legacy)
        container.innerHTML = `
            <div class="app-header">
                <div class="header-title">
                    <button class="mobile-menu-btn" onclick="toggleMobileMenu()">
                        <i class="fas fa-bars"></i>
                    </button>
                    <h2><i class="fas fa-clipboard-list"></i> Mis Órdenes</h2>
                </div>
            </div>
            <div class="app-content">
                <div class="empty-state">
                    <i class="fas fa-tools" style="font-size: 3rem; color: #ccc; margin-bottom: 15px;"></i>
                    <h3>Vista en desarrollo</h3>
                    <p>La lista de órdenes estará disponible próximamente.</p>
                    <p style="margin-top: 15px; color: #999; font-size: 0.9rem;">
                        <strong>Temporal:</strong> Puedes acceder a la vista legacy en
                        <a href="/ordenes" target="_blank" style="color: #2e7d32;">este enlace</a>
                    </p>
                </div>
            </div>
        `;
    }
}

async function loadOrdenAprobadas(container) {
    container.innerHTML = await generateTableView('Órdenes Aprobadas', 'orden-aprobadas');
}

async function loadAprobarOA(container) {
    container.innerHTML = await generateAprobacionesView();
}

async function loadNSPendientes(container) {
    container.innerHTML = await generateNSPendientesView();
}

// ─── Bandeja unificada de Mayerly: despacho + descargos + devoluciones ────────
// Junta las tres pantallas de "pendiente de hacer algo" en una sola, con
// pestañas, para no obligarla a entrar a tres lugares distintos del menú.

async function loadPendientesMayerly(container) {
    container.innerHTML = `
        <style>
            .btn-pendientes-tab {
                display:flex;align-items:center;gap:8px;padding:10px 16px;border-radius:10px;
                border:1.5px solid #e2e8f0;background:#fff;color:#475569;font-weight:600;
                font-size:.88rem;cursor:pointer;min-height:44px;
            }
            .btn-pendientes-tab.activo { border-color:#2e7d32;background:#e8f5e9;color:#1a472a; }
            .btn-pendientes-tab .nav-badge { position:static;margin-left:2px; }
        </style>
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <h1><i class="fas fa-inbox"></i> Pendientes</h1>
            </div>
        </div>
        <div class="app-content">
            <div class="pendientes-tabs" style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap;">
                <button class="btn-pendientes-tab activo" data-tab="ns" onclick="_cambiarTabPendientes('ns')">
                    <i class="fas fa-truck-loading"></i> Por Despachar <span class="nav-badge" data-badge="ns-pendientes" style="display:none;">0</span>
                </button>
                <button class="btn-pendientes-tab" data-tab="da" onclick="_cambiarTabPendientes('da')">
                    <i class="fas fa-file-signature"></i> Descargos por Validar <span class="nav-badge" data-badge="da-pendientes" style="display:none;">0</span>
                </button>
                <button class="btn-pendientes-tab" data-tab="dev" onclick="_cambiarTabPendientes('dev')">
                    <i class="fas fa-undo-alt"></i> Devoluciones por Aprobar <span class="nav-badge" data-badge="dev-pendientes" style="display:none;">0</span>
                </button>
            </div>

            <div id="tab-panel-ns" class="pendientes-panel">
                <div class="loading-state"><i class="fas fa-spinner fa-spin"></i> Cargando…</div>
            </div>
            <div id="da-aprobar-content" class="pendientes-panel" style="display:none;">
                <div class="loading-state"><i class="fas fa-spinner fa-spin"></i> Cargando…</div>
            </div>
            <div id="dev-aprobar-content" class="pendientes-panel" style="display:none;">
                <div class="loading-state"><i class="fas fa-spinner fa-spin"></i> Cargando…</div>
            </div>
        </div>

        <!-- Modal rechazo (lo usa la pestaña de Devoluciones) -->
        <div class="modal-overlay" id="dev-rechazo-modal" style="display:none;">
            <div class="modal-dialog" style="max-width:480px;">
                <div class="modal-header">
                    <h3><i class="fas fa-times-circle" style="color:#dc2626"></i> Rechazar Devolución</h3>
                </div>
                <div class="modal-body" style="padding:20px;">
                    <p style="margin-bottom:12px;color:#555">Indique el motivo del rechazo (mínimo 10 caracteres):</p>
                    <textarea id="dev-rechazo-motivo" rows="4" style="width:100%;padding:10px;border:1px solid #d1d5db;border-radius:6px;resize:vertical;font-size:14px;" placeholder="Ej: Producto en buen estado, no corresponde devolución…"></textarea>
                    <input type="hidden" id="dev-rechazo-id">
                </div>
                <div class="modal-footer" style="padding:16px 20px;display:flex;justify-content:flex-end;gap:10px;border-top:1px solid #e5e7eb;">
                    <button class="btn-secondary" onclick="document.getElementById('dev-rechazo-modal').style.display='none'">Cancelar</button>
                    <button class="btn-danger" onclick="confirmarRechazoDevolucion()" style="background:#dc2626;color:#fff;border:none;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:14px;">
                        <i class="fas fa-times"></i> Confirmar Rechazo
                    </button>
                </div>
            </div>
        </div>`;

    document.getElementById('tab-panel-ns').innerHTML = await generateNSPendientesView() + await _nsPorEntregarHtml();
    await _renderDescargosPendientes();
    await _renderDevPendientes();
}

// Notas ya emitidas cuyo producto todavía no se entregó a quien ejecuta: hasta
// que se registra la entrega, el ejecutor no puede hacer su descargo.
async function _nsPorEntregarHtml() {
    let notas = [];
    try {
        const resp = await fetch('/api/notas-salida?estado=despachada');
        if (resp.ok) notas = (await resp.json()).data || [];
    } catch (e) { /* sin conexión: no se muestra la sección */ }
    if (!notas.length) return '';
    return `
        <div class="app-content" style="padding-top:0">
            <div class="data-table-container">
                <div class="data-table-header">
                    <span class="data-table-title"><i class="fas fa-handshake"></i> Por entregar al ejecutor</span>
                </div>
                <p style="margin:0;padding:12px 20px;color:#475569;font-size:.88rem">
                    Ya salieron de bodega. Registra la entrega cuando el ejecutor reciba los productos: desde ahí puede hacer su descargo.</p>
                <table class="data-table">
                    <thead><tr><th>N° Nota</th><th>N° Orden</th><th>Fecha</th><th>Despachó</th><th>Acciones</th></tr></thead>
                    <tbody>
                        ${notas.map(n => `
                            <tr>
                                <td><strong>${_esc(n.numero_ns || '')}</strong></td>
                                <td>${_esc(n.numero_oa || '')}</td>
                                <td>${n.fecha_emision ? String(n.fecha_emision).split('T')[0] : '—'}</td>
                                <td>${_esc(n.despachado_por || '—')}</td>
                                <td>
                                    <button class="btn-action info" onclick="verDetalleNS(${n.id})"><i class="fas fa-eye"></i> Ver</button>
                                    <button class="btn-action success" onclick="entregarNS(${n.id})"><i class="fas fa-handshake"></i> Entregar</button>
                                </td>
                            </tr>`).join('')}
                    </tbody>
                </table>
            </div>
        </div>`;
}

function _cambiarTabPendientes(tab) {
    document.querySelectorAll('.btn-pendientes-tab').forEach((b) => b.classList.toggle('activo', b.dataset.tab === tab));
    document.getElementById('tab-panel-ns').style.display = tab === 'ns' ? 'block' : 'none';
    document.getElementById('da-aprobar-content').style.display = tab === 'da' ? 'block' : 'none';
    document.getElementById('dev-aprobar-content').style.display = tab === 'dev' ? 'block' : 'none';
}

/**
 * Despacho de una orden (Nota de Salida) en su propia vista. La orden llega
 * desde el botón "Despachar" (crearNS); sin orden elegida, se listan las que
 * están listas para despacho. Al recargar la página sigue en la misma orden.
 */
async function loadNSNueva(container) {
    var ordenId = null;
    try { ordenId = sessionStorage.getItem('nsOrdenId'); } catch (_) { }
    if (!ordenId) {
        container.innerHTML = await generateNSPendientesView();
        return;
    }
    await _nsRenderDespacho(parseInt(ordenId, 10), container);
}

async function loadNSLista(container) {
    container.innerHTML = await generateNSListaView();
}

async function loadDevolucionNueva(container) {
    container.innerHTML = await generateDevolucionNuevaView();
}

async function loadDevolucionLista(container) {
    container.innerHTML = await generateDevolucionListaView();
}

async function loadDevAprobar(container) {
    container.innerHTML = `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <h1><i class="fas fa-undo-alt"></i> Aprobar Devoluciones</h1>
            </div>
            <div class="header-actions">
                <button class="btn-secondary" onclick="loadDevAprobar(document.getElementById('main-content'))">
                    <i class="fas fa-sync-alt"></i> Actualizar
                </button>
            </div>
        </div>
        <div class="app-content" id="dev-aprobar-content">
            <div class="loading-state"><i class="fas fa-spinner fa-spin"></i> Cargando devoluciones pendientes…</div>
        </div>
        <!-- Modal rechazo -->
        <div class="modal-overlay" id="dev-rechazo-modal" style="display:none;">
            <div class="modal-dialog" style="max-width:480px;">
                <div class="modal-header">
                    <h3><i class="fas fa-times-circle" style="color:#dc2626"></i> Rechazar Devolución</h3>
                </div>
                <div class="modal-body" style="padding:20px;">
                    <p style="margin-bottom:12px;color:#555">Indique el motivo del rechazo (mínimo 10 caracteres):</p>
                    <textarea id="dev-rechazo-motivo" rows="4" style="width:100%;padding:10px;border:1px solid #d1d5db;border-radius:6px;resize:vertical;font-size:14px;" placeholder="Ej: Producto en buen estado, no corresponde devolución…"></textarea>
                    <input type="hidden" id="dev-rechazo-id">
                </div>
                <div class="modal-footer" style="padding:16px 20px;display:flex;justify-content:flex-end;gap:10px;border-top:1px solid #e5e7eb;">
                    <button class="btn-secondary" onclick="document.getElementById('dev-rechazo-modal').style.display='none'">Cancelar</button>
                    <button class="btn-danger" onclick="confirmarRechazoDevolucion()" style="background:#dc2626;color:#fff;border:none;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:14px;">
                        <i class="fas fa-times"></i> Confirmar Rechazo
                    </button>
                </div>
            </div>
        </div>`;
    await _renderDevPendientes();
}

async function loadAprobarDA(container) {
    container.innerHTML = `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <h1><i class="fas fa-file-signature"></i> Aprobar Descargos</h1>
            </div>
            <div class="header-actions">
                <button class="btn-secondary" onclick="loadAprobarDA(document.getElementById('app-content'))">
                    <i class="fas fa-sync-alt"></i> Actualizar
                </button>
            </div>
        </div>
        <div class="app-content" id="da-aprobar-content">
            <div class="loading-state"><i class="fas fa-spinner fa-spin"></i> Cargando descargos pendientes...</div>
        </div>`;
    await _renderDescargosPendientes();
}

async function _renderDescargosPendientes() {
    const content = document.getElementById('da-aprobar-content');
    if (!content) return;

    const rol = currentUser?.rol || window.currentUser?.rol || '';
    const ROLES_CAMPO = ['tecnico_agronomo', 'tecnico', 'encargado_agronomo', 'auxiliar_agronomo'];
    const esCampo = ROLES_CAMPO.includes(rol);

    try {
        const resp = await fetch('/api/descargos', { credentials: 'include' });
        const data = await resp.json();

        if (!data.success) throw new Error(data.error || 'Error al cargar descargos');

        let lista = Array.isArray(data.data) ? data.data : [];

        // El técnico ve sus descargos sin cerrar (en borrador, devueltos o en revisión).
        // Mayerly ve solo los que el técnico ya envió y esperan su OK.
        if (esCampo) {
            const uid = currentUser?.id || window.currentUser?.id;
            lista = lista.filter(d => (d.ejecutado_por_id === uid || d.tecnico_id === uid)
                && ['borrador', 'registrado'].includes(d.estado));
        } else {
            lista = lista.filter(d => d.estado === 'registrado');
        }

        if (lista.length === 0) {
            content.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-check-circle" style="color:#10b981;font-size:40px;display:block;margin-bottom:12px"></i>
                    <h3>Sin descargos pendientes</h3>
                    <p>${esCampo ? 'No tienes descargos sin cerrar.' : 'No hay descargos esperando tu revisión.'}</p>
                </div>`;
            return;
        }

        // Despachado (NS) − Aplicado (descargo) = Sobrante, que vuelve con la Devolución
        const detalleProductos = (da) => (da.productos_aplicados || []).map(p => {
            const desp = parseFloat(p.cantidad_despachada) || 0;
            const apl = parseFloat(p.cantidad_aplicada) || 0;
            const sobra = Math.round((desp - apl) * 100) / 100;
            const exceso = apl > desp + 0.001;
            return `<div style="display:flex;gap:10px;font-size:.8rem;white-space:nowrap;${exceso ? 'color:#b91c1c;font-weight:600' : ''}">
                        <span style="min-width:120px">${_esc(p.producto_nombre || p.nombre)}</span>
                        <span>salió ${desp}</span><span>aplicó ${apl}</span>
                        <span>${exceso ? 'aplicó de más' : 'sobra ' + Math.max(sobra, 0)}</span>
                    </div>`;
        }).join('') || '<em style="color:#9ca3af">Sin productos</em>';

        const filas = lista.map(da => {
            let estado, acciones;
            if (esCampo) {
                estado = da.estado === 'borrador' && da.motivo_rechazo
                    ? `<span class="status-badge" style="background:#b91c1c;color:#fff;padding:2px 8px;border-radius:10px;font-size:.75rem">DEVUELTO</span>
                       <div style="font-size:.8rem;color:#991b1b;margin-top:4px;max-width:260px;white-space:normal">${_esc(da.motivo_rechazo)}</div>`
                    : `<span class="status-badge" style="background:${da.estado === 'registrado' ? '#1565c0' : '#888'};color:#fff;padding:2px 8px;border-radius:10px;font-size:.75rem">${da.estado === 'registrado' ? 'EN REVISIÓN' : 'BORRADOR'}</span>`;
                acciones = da.estado === 'borrador'
                    ? `<button class="btn-action primary" style="font-size:.8rem;padding:5px 10px" onclick="navigateTo('descargo-nuevo')">Completar y enviar</button>`
                    : '<span style="color:#999;font-size:.8rem;font-style:italic">Esperando a Mayerly</span>';
            } else {
                estado = da.numero_dev
                    ? `<span style="font-size:.8rem">Devolución ${_esc(da.numero_dev)}</span>`
                    : '<span style="font-size:.8rem;color:#6b7280">Sin sobrante</span>';
                acciones = `
                    <button class="btn-action primary" style="font-size:.8rem;padding:5px 10px;margin-right:6px" onclick="accionDA(${da.id},'validar','Dar OK')">
                        <i class="fas fa-check"></i> Dar OK
                    </button>
                    <button class="btn-action" style="font-size:.8rem;padding:5px 10px;margin-right:6px" onclick="verDescargo(${da.id})" title="Ver el informe con el mapa pintado">
                        <i class="fas fa-map-location-dot"></i> Ver mapa
                    </button>
                    <button class="btn-action" style="font-size:.8rem;padding:5px 10px;margin-right:6px" onclick="descargarPDFDescargo(${da.id})" title="Descargar/imprimir el descargo">
                        <i class="fas fa-file-pdf"></i> Imprimir
                    </button>
                    <button class="btn-action" style="font-size:.8rem;padding:5px 10px;background:#dc2626;color:#fff" onclick="abrirRechazoDescargo(${da.id}, '${_esc(da.numero_da)}')">
                        <i class="fas fa-undo"></i> Devolver
                    </button>`;
            }

            return `
                <tr>
                    <td><strong>${_esc(da.numero_da || '—')}</strong></td>
                    <td>${_esc(da.numero_oa || da.numero_orden || '—')}</td>
                    <td>${_esc(da.ejecutado_por || da.tecnico_nombre || '—')}</td>
                    <td>${da.fecha_aplicacion ? formatFechaCorta(da.fecha_aplicacion) : '—'}</td>
                    <td>${da.area_aplicada || 0} ha</td>
                    <td>${detalleProductos(da)}</td>
                    <td>${estado}</td>
                    <td style="white-space:nowrap">${acciones}</td>
                </tr>`;
        }).join('');

        content.innerHTML = `
            ${esCampo ? '' : `<p style="margin:0 0 12px;color:#475569;font-size:.9rem">
                Revisa que lo aplicado más el sobrante cuadre con lo que salió de bodega.
                <strong>Dar OK</strong> cierra la orden. <strong>Devolver</strong> se lo regresa al técnico con el motivo.
                El sobrante vuelve al stock cuando apruebas la devolución, en la pestaña Devoluciones.</p>`}
            <div class="data-table-container" style="overflow-x:auto">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>N° Descargo</th>
                            <th>N° OA</th>
                            <th>Ejecutado por</th>
                            <th>Fecha Aplic.</th>
                            <th>Área</th>
                            <th>Productos</th>
                            <th>${esCampo ? 'Estado' : 'Devolución'}</th>
                            <th>Acción</th>
                        </tr>
                    </thead>
                    <tbody>${filas}</tbody>
                </table>
            </div>
            <div class="modal-overlay" id="da-rechazo-modal" style="display:none;">
                <div class="modal-dialog" style="max-width:480px;">
                    <div class="modal-header">
                        <h3><i class="fas fa-undo" style="color:#dc2626"></i> Devolver descargo <span id="da-rechazo-numero"></span></h3>
                    </div>
                    <div class="modal-body" style="padding:20px;">
                        <p style="margin-bottom:12px;color:#555">El descargo vuelve al técnico como borrador. Indica qué debe corregir (mínimo 10 caracteres):</p>
                        <textarea id="da-rechazo-motivo" rows="4" style="width:100%;padding:10px;border:1px solid #d1d5db;border-radius:6px;resize:vertical;font-size:14px;" placeholder="Ej: Big Gran figura con 19 L aplicados pero la orden pedía 18 L. Revisar el área pintada."></textarea>
                        <input type="hidden" id="da-rechazo-id">
                        <p id="da-rechazo-error" style="color:#dc2626;font-size:.85rem;margin:8px 0 0" hidden></p>
                    </div>
                    <div class="modal-footer" style="padding:16px 20px;display:flex;justify-content:flex-end;gap:10px;border-top:1px solid #e5e7eb;">
                        <button class="btn-secondary" onclick="document.getElementById('da-rechazo-modal').style.display='none'">Cancelar</button>
                        <button onclick="confirmarRechazoDescargo()" style="background:#dc2626;color:#fff;border:none;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:14px;">
                            <i class="fas fa-undo"></i> Devolver al técnico
                        </button>
                    </div>
                </div>
            </div>`;

    } catch (e) {
        content.innerHTML = `
            <div class="empty-state" style="color:#c62828">
                <p><strong>Error:</strong> ${_esc(e.message)}</p>
                <button class="btn-action" onclick="_renderDescargosPendientes()">Reintentar</button>
            </div>`;
    }
}

async function accionDA(daId, endpoint, etiqueta) {
    const da = await _confDatos('/api/descargos/' + daId);
    const prods = (da && da.productos_aplicados) || [];
    const devuelve = prods.filter(p => parseFloat(p.cantidad_devuelta) > 0);
    const conf = await confirmarProceso({
        doc: 'DES', titulo: etiqueta === 'Dar OK' ? 'Dar el OK al descargo' : etiqueta, numero: da && da.numero_da,
        texto: 'Confirma que lo que el técnico informó como aplicado es correcto.',
        datos: da ? [['Orden', da.numero_oa], ['Ejecutó', da.ejecutado_por], ['Área aplicada', (da.area_aplicada || 0) + ' ha'], ['Lotes', da.lotes_aplicados]] : [],
        tabla: prods.length ? { cab: ['Producto', 'Salió', 'Aplicado', 'Vuelve'], filas: prods.map(p => [p.producto_nombre || p.nombre, _confNum(p.cantidad_despachada), _confNum(p.cantidad_aplicada), _confNum(p.cantidad_devuelta)]) } : null,
        avisos: devuelve.length ? ['Hay ' + devuelve.length + ' producto(s) que vuelven a bodega' + (da && da.numero_dev ? ' en la devolución ' + da.numero_dev : '') + ': esa devolución se aprueba aparte cuando llegue el producto.'] : [],
        efecto: 'Al confirmar, el descargo queda validado y la orden pasa a ejecutada. Ya no se puede devolver al técnico.',
        boton: 'Dar el OK'
    });
    if (!conf) return;
    try {
        const resp = await fetch('/api/descargos/' + daId + '/' + endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({})
        });
        const result = await resp.json();
        if (resp.ok && result.success) {
            await _renderDescargosPendientes();
            loadBadges();
        } else {
            alert('Error: ' + (result.error || 'No se pudo completar la accion'));
        }
    } catch (e) {
        alert('Error: ' + e.message);
    }
}

async function abrirRechazoDescargo(daId, numero) {
    const da = await _confDatos('/api/descargos/' + daId);
    const conf = await confirmarProceso({
        doc: 'DES', titulo: 'Devolver el descargo al técnico', numero: numero || (da && da.numero_da), peligro: true,
        datos: da ? [['Orden', da.numero_oa], ['Ejecutó', da.ejecutado_por], ['Área aplicada', (da.area_aplicada || 0) + ' ha']] : [],
        efecto: 'El descargo vuelve al técnico como borrador para corregirlo, y la devolución pendiente que generó se anula.',
        motivo: { min: 10, etiqueta: 'Qué debe corregir el técnico', placeholder: 'Ej: Big Gran figura con 19 L aplicados pero salieron 18 L. Revisar el área pintada.' },
        boton: 'Devolver al técnico'
    });
    if (!conf) return;
    try {
        const resp = await fetch('/api/descargos/' + daId + '/rechazar', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
            body: JSON.stringify({ motivo: conf.motivo })
        });
        const result = await resp.json();
        if (resp.ok && result.success) { await _renderDescargosPendientes(); loadBadges(); }
        else alert('No se pudo devolver el descargo: ' + (result.error || ''));
    } catch (e) { alert('Error: ' + e.message); }
}

// (ventana anterior, ya no se usa)
function _abrirRechazoDescargoAntiguo(daId, numero) {
    document.getElementById('da-rechazo-id').value = daId;
    document.getElementById('da-rechazo-numero').textContent = numero || '';
    document.getElementById('da-rechazo-motivo').value = '';
    document.getElementById('da-rechazo-error').hidden = true;
    document.getElementById('da-rechazo-modal').style.display = 'flex';
}

async function confirmarRechazoDescargo() {
    const id = document.getElementById('da-rechazo-id').value;
    const motivo = document.getElementById('da-rechazo-motivo').value.trim();
    const error = document.getElementById('da-rechazo-error');
    if (motivo.length < 10) {
        error.textContent = 'Escribe qué debe corregir el técnico (mínimo 10 caracteres).';
        error.hidden = false;
        return;
    }
    try {
        const resp = await fetch('/api/descargos/' + id + '/rechazar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ motivo })
        });
        const result = await resp.json();
        if (resp.ok && result.success) {
            document.getElementById('da-rechazo-modal').style.display = 'none';
            await _renderDescargosPendientes();
            loadBadges();
        } else {
            error.textContent = result.error || 'No se pudo devolver el descargo.';
            error.hidden = false;
        }
    } catch (e) {
        error.textContent = e.message;
        error.hidden = false;
    }
}

// compatibilidad con llamadas anteriores
async function confirmarAprobarDA(daId) {
    await accionDA(daId, 'validar', 'Dar OK');
}

async function _renderDevPendientes() {
    const content = document.getElementById('dev-aprobar-content');
    if (!content) return;

    try {
        const resp = await fetch('/api/devoluciones/pendientes');
        const data = await resp.json();

        if (!data.success) throw new Error(data.error || 'Error al cargar');

        const devoluciones = data.data || [];

        if (devoluciones.length === 0) {
            content.innerHTML = `
                <div class="empty-state" style="padding:60px 20px;text-align:center;color:#6b7280;">
                    <i class="fas fa-check-circle" style="font-size:48px;color:#22c55e;margin-bottom:16px;display:block;"></i>
                    <h3 style="margin:0 0 8px;">Sin devoluciones pendientes</h3>
                    <p style="margin:0;">Todas las devoluciones han sido procesadas.</p>
                </div>`;
            return;
        }

        const filas = devoluciones.map(dev => {
            const fecha    = dev.fecha_devolucion ? new Date(dev.fecha_devolucion).toLocaleDateString('es-BO') : '—';
            const productos = (dev.items || []).map(it =>
                `<span style="display:inline-block;background:#f3f4f6;padding:2px 8px;border-radius:12px;font-size:12px;margin:2px;">${it.nombre_producto || it.producto}: ${it.cantidad_devuelta ?? it.cantidad} ${it.unidad||''}</span>`
            ).join('') || '<em style="color:#9ca3af">Sin detalle</em>';

            return `
            <tr>
                <td style="padding:14px 12px;font-weight:600;color:#1e293b;">${dev.numero_dev || '—'}</td>
                <td style="padding:14px 12px;">${dev.numero_orden || dev.orden_numero || '—'}</td>
                <td style="padding:14px 12px;">${dev.devuelto_por || dev.tecnico || '—'}</td>
                <td style="padding:14px 12px;">${fecha}</td>
                <td style="padding:14px 12px;">${productos}</td>
                <td style="padding:14px 12px;color:#6b7280;font-size:13px;">${dev.motivo || dev.observaciones || '—'}</td>
                <td style="padding:14px 12px;white-space:nowrap;">
                    <button onclick="aprobarDevolucion(${dev.id})"
                        style="background:#16a34a;color:#fff;border:none;padding:7px 14px;border-radius:6px;cursor:pointer;font-size:13px;margin-right:6px;">
                        <i class="fas fa-check"></i> Aprobar
                    </button>
                    <button onclick="abrirRechazoDevolucion(${dev.id})"
                        style="background:#dc2626;color:#fff;border:none;padding:7px 14px;border-radius:6px;cursor:pointer;font-size:13px;">
                        <i class="fas fa-times"></i> Rechazar
                    </button>
                </td>
            </tr>`;
        }).join('');

        content.innerHTML = `
            <div style="background:#fff;border-radius:10px;border:1px solid #e5e7eb;overflow:hidden;">
                <div style="padding:16px 20px;border-bottom:1px solid #e5e7eb;display:flex;align-items:center;gap:10px;">
                    <span style="background:#fef3c7;color:#92400e;padding:4px 12px;border-radius:20px;font-size:13px;font-weight:600;">
                        <i class="fas fa-clock"></i> ${devoluciones.length} pendiente${devoluciones.length !== 1 ? 's' : ''}
                    </span>
                </div>
                <div style="overflow-x:auto;">
                    <table style="width:100%;border-collapse:collapse;">
                        <thead>
                            <tr style="background:#f8fafc;text-align:left;">
                                <th style="padding:12px;border-bottom:2px solid #e5e7eb;color:#374151;font-size:13px;">N° DEV</th>
                                <th style="padding:12px;border-bottom:2px solid #e5e7eb;color:#374151;font-size:13px;">OA</th>
                                <th style="padding:12px;border-bottom:2px solid #e5e7eb;color:#374151;font-size:13px;">Técnico</th>
                                <th style="padding:12px;border-bottom:2px solid #e5e7eb;color:#374151;font-size:13px;">Fecha</th>
                                <th style="padding:12px;border-bottom:2px solid #e5e7eb;color:#374151;font-size:13px;">Productos</th>
                                <th style="padding:12px;border-bottom:2px solid #e5e7eb;color:#374151;font-size:13px;">Motivo</th>
                                <th style="padding:12px;border-bottom:2px solid #e5e7eb;color:#374151;font-size:13px;">Acción</th>
                            </tr>
                        </thead>
                        <tbody>${filas}</tbody>
                    </table>
                </div>
            </div>`;

    } catch (err) {
        content.innerHTML = `
            <div class="empty-state" style="padding:60px 20px;text-align:center;color:#dc2626;">
                <i class="fas fa-exclamation-triangle" style="font-size:36px;margin-bottom:12px;display:block;"></i>
                <h3 style="margin:0 0 8px;">Error al cargar devoluciones</h3>
                <p style="margin:0;color:#6b7280;">${err.message}</p>
            </div>`;
    }
}

async function aprobarDevolucion(devId) {
    const dev = await _confDatos('/api/devoluciones/' + devId);
    const its = (dev && dev.items) || [];
    const conf = await confirmarProceso({
        doc: 'DEV', titulo: 'Aprobar devolución', numero: dev && dev.numero_dev,
        texto: 'Confirme que el producto llegó físicamente a bodega en estas cantidades.',
        datos: dev ? [['Orden', dev.numero_oa], ['Nota de Salida', dev.numero_ns], ['Devuelve', dev.devuelto_por]] : [],
        tabla: its.length ? { cab: ['Producto', 'Vuelve', 'Unidad'], filas: its.map(it => [it.producto_nombre, _confNum(it.cantidad_devuelta != null ? it.cantidad_devuelta : it.cantidad), it.unidad || '']) } : null,
        efecto: 'Al confirmar, estas cantidades vuelven a sumarse al inventario.',
        casilla: 'Revisé que el producto llegó a bodega',
        boton: 'Aprobar y reingresar al stock'
    });
    if (!conf) return;

    try {
        const resp = await fetch(`/api/devoluciones/${devId}/aprobar-y-procesar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
        });
        const data = await resp.json();

        if (!resp.ok || !data.success) throw new Error(data.error || 'Error al aprobar');

        if (typeof showToast === 'function') showToast('Devolución aprobada — inventario actualizado', 'success');
        await _renderDevPendientes();

    } catch (err) {
        if (typeof showToast === 'function') showToast('Error: ' + err.message, 'error');
        else alert('Error: ' + err.message);
    }
}

async function abrirRechazoDevolucion(devId) {
    const dev = await _confDatos('/api/devoluciones/' + devId);
    const conf = await confirmarProceso({
        doc: 'DEV', titulo: 'Rechazar devolución', numero: dev && dev.numero_dev, peligro: true,
        datos: dev ? [['Orden', dev.numero_oa], ['Devuelve', dev.devuelto_por]] : [],
        efecto: 'La devolución queda rechazada y no se reingresa nada al inventario.',
        motivo: { min: 10, etiqueta: 'Motivo del rechazo', placeholder: 'Ej: llegaron 2 L y no 5 L' },
        boton: 'Rechazar devolución'
    });
    if (!conf) return;
    try {
        const resp = await fetch(`/api/devoluciones/${devId}/rechazar`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ motivo: conf.motivo })
        });
        const data = await resp.json();
        if (!resp.ok || !data.success) throw new Error(data.error || 'Error al rechazar');
        if (typeof showToast === 'function') showToast('Devolución rechazada', 'info');
        await _renderDevPendientes();
    } catch (err) {
        if (typeof showToast === 'function') showToast('Error: ' + err.message, 'error'); else alert('Error: ' + err.message);
    }
}

// (ventana anterior, ya no se usa)
function _abrirRechazoDevolucionAntiguo(devId) {
    document.getElementById('dev-rechazo-id').value = devId;
    document.getElementById('dev-rechazo-motivo').value = '';
    document.getElementById('dev-rechazo-modal').style.display = 'flex';
    document.getElementById('dev-rechazo-modal').style.alignItems = 'center';
    document.getElementById('dev-rechazo-modal').style.justifyContent = 'center';
    setTimeout(() => document.getElementById('dev-rechazo-motivo').focus(), 100);
}

async function confirmarRechazoDevolucion() {
    const devId  = document.getElementById('dev-rechazo-id').value;
    const motivo = document.getElementById('dev-rechazo-motivo').value.trim();

    if (!motivo || motivo.length < 10) {
        alert('El motivo debe tener al menos 10 caracteres.');
        return;
    }

    try {
        const resp = await fetch(`/api/devoluciones/${devId}/rechazar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ motivo })
        });
        const data = await resp.json();

        if (!resp.ok || !data.success) throw new Error(data.error || 'Error al rechazar');

        document.getElementById('dev-rechazo-modal').style.display = 'none';
        if (typeof showToast === 'function') showToast('Devolución rechazada', 'info');
        await _renderDevPendientes();

    } catch (err) {
        if (typeof showToast === 'function') showToast('Error: ' + err.message, 'error');
        else alert('Error: ' + err.message);
    }
}

async function loadInventarioProductos(container) {
    container.innerHTML = await generateInventarioView();
}

async function loadInventarioMovimientos(container) {
    container.innerHTML = await generateTableView('Movimientos de Inventario', 'inv-mov');
}

async function loadInventarioCarga(container) {
    container.innerHTML = '<div class="empty-state"><i class="fas fa-upload"></i><h3>Carga Masiva</h3><p>Funcionalidad en desarrollo</p></div>';
}

async function loadInventarioCargaExcel(container) {
    // Cargar vista parcial de carga desde Excel
    const loaded = await loadPartialView('inventario/carga.html', container);
    if (!loaded) {
        container.innerHTML = `
            <div class="app-header">
                <div class="header-title">
                    <button class="mobile-menu-btn" onclick="toggleMobileMenu()">
                        <i class="fas fa-bars"></i>
                    </button>
                    <h2><i class="fas fa-file-excel"></i> Carga desde Excel</h2>
                </div>
            </div>
            <div class="app-content">
                <div class="empty-state">
                    <i class="fas fa-exclamation-triangle"></i>
                    <h3>Error al cargar vista</h3>
                    <p>No se pudo cargar la vista de carga de inventario.</p>
                </div>
            </div>
        `;
    }
}

async function loadInventarioHistorial(container) {
    // Cargar vista parcial de historial de cargas
    const loaded = await loadPartialView('inventario/historial.html', container);
    if (!loaded) {
        container.innerHTML = `
            <div class="app-header">
                <div class="header-title">
                    <button class="mobile-menu-btn" onclick="toggleMobileMenu()">
                        <i class="fas fa-bars"></i>
                    </button>
                    <h2><i class="fas fa-history"></i> Historial de Cargas</h2>
                </div>
            </div>
            <div class="app-content">
                <div class="empty-state">
                    <i class="fas fa-exclamation-triangle"></i>
                    <h3>Error al cargar vista</h3>
                    <p>No se pudo cargar el historial de cargas.</p>
                </div>
            </div>
        `;
    }
}

async function loadInventarioAnalisis(container) {
    // Cargar vista parcial de análisis de stock
    const loaded = await loadPartialView('inventario/analisis.html', container);
    if (!loaded) {
        container.innerHTML = `
            <div class="app-header">
                <div class="header-title">
                    <button class="mobile-menu-btn" onclick="toggleMobileMenu()">
                        <i class="fas fa-bars"></i>
                    </button>
                    <h2><i class="fas fa-chart-pie"></i> Analisis de Stock</h2>
                </div>
            </div>
            <div class="app-content">
                <div class="empty-state">
                    <i class="fas fa-exclamation-triangle"></i>
                    <h3>Error al cargar vista</h3>
                    <p>No se pudo cargar el análisis de stock.</p>
                </div>
            </div>
        `;
    }
}

async function loadInventarioProductoNuevo(container) {
    const loaded = await loadPartialView('inventario/producto-nuevo.html', container);
    if (loaded && window.InventarioModule) {
        window.InventarioModule.initNuevoProducto();
    }
}

async function loadInventarioConsulta(container) {
    container.innerHTML = await generateInventarioView(true);
}

// Descarga el PDF del inventario actual (foto para comparar antes/después de un flujo)
async function descargarInventarioPdf() {
    const soloStock = document.getElementById('inv-pdf-solo-stock')?.checked;
    try {
        const resp = await fetch('/api/inventario/reporte-pdf' + (soloStock ? '?solo_con_stock=1' : ''), { credentials: 'include' });
        if (!resp.ok) throw new Error('El servidor respondió ' + resp.status);
        const blob = await resp.blob();
        const disp = resp.headers.get('Content-Disposition') || '';
        const nombre = (disp.match(/filename="([^"]+)"/) || [])[1] || 'inventario.pdf';
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = nombre;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        showToast('PDF del inventario descargado', 'success');
    } catch (e) {
        showToast('No se pudo descargar el PDF: ' + e.message, 'error');
    }
}

async function loadUsuarios(container) {
    const loaded = await loadPartialView('admin/usuarios.html', container);
    if (!loaded) {
        container.innerHTML = await generateAdminUsuariosView();
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// LOADERS DE ADMINISTRACIÓN DEL SISTEMA
// ═══════════════════════════════════════════════════════════════════════════════

async function loadAdminUsuarios(container) {
    const loaded = await loadPartialView('admin/usuarios.html', container);
    if (!loaded) {
        container.innerHTML = await generateAdminUsuariosView();
    }
}

async function loadAdminBuzon(container) {
    await loadPartialView('admin/buzon.html', container);
}

async function loadAdminLogs(container) {
    const loaded = await loadPartialView('admin/logs.html', container);
    if (!loaded) {
        container.innerHTML = await generateAdminLogsView();
    }
}

async function loadAdminSesiones(container) {
    container.innerHTML = await generateAdminSesionesView();
}

async function loadAdminConfig(container) {
    container.innerHTML = `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <h2><i class="fas fa-sliders-h"></i> Configuracion del Sistema</h2>
            </div>
        </div>
        <div class="app-content">
            <div class="empty-state">
                <i class="fas fa-tools"></i>
                <h3>En desarrollo</h3>
                <p>La configuracion del sistema estara disponible proximamente.</p>
            </div>
        </div>
    `;
}

async function generateAdminUsuariosView() {
    // Cargar usuarios desde la API
    let usuarios = [];
    let errorMsg = '';

    try {
        const response = await fetch('/api/usuarios?incluirInactivos=true');
        if (response.ok) {
            const data = await response.json();
            usuarios = data.usuarios || data.data || [];
        } else {
            errorMsg = 'Error al cargar usuarios';
        }
    } catch (e) {
        console.error('Error cargando usuarios:', e);
        errorMsg = 'No se pudo conectar con el servidor';
    }

    const rolesDisponibles = [
        { value: 'sysadmin', label: 'Administrador' },
        { value: 'gerente', label: 'Gerente' },
        { value: 'tecnico_agronomo', label: 'Tecnico Agronomo' },
        { value: 'administrador', label: 'Administrador' },
        { value: 'contador', label: 'Contador' },
        { value: 'tecnico', label: 'Técnico (heredado)' },
        { value: 'gerente', label: 'Gerente' },
        { value: 'sysadmin', label: 'Administrador Sistema' }
    ];


    let tablaUsuarios = '';
    if (errorMsg) {
        tablaUsuarios = '<tr><td colspan="6" style="text-align:center;color:#c62828;">' + errorMsg + '</td></tr>';
    } else if (usuarios.length === 0) {
        tablaUsuarios = '<tr><td colspan="6" style="text-align:center;">No hay usuarios registrados</td></tr>';
    } else {
        tablaUsuarios = usuarios.map(function (u) {
            const estadoClass = u.activo ? 'success' : 'danger';
            const estadoText = u.activo ? 'Activo' : 'Inactivo';
            const btnAccion = u.activo
                ? '<button class="btn-sm danger" onclick="desactivarUsuario(' + u.id + ')"><i class="fas fa-user-slash"></i></button>'
                : '<button class="btn-sm success" onclick="activarUsuario(' + u.id + ')"><i class="fas fa-user-check"></i></button>';

            return '<tr>' +
                '<td>' + u.id + '</td>' +
                '<td><strong>' + (u.username || '') + '</strong></td>' +
                '<td>' + (u.nombre_completo || '') + '</td>' +
                '<td>' + (u.ci || '-') + '</td>' +
                '<td>' + (u.fecha_nacimiento ? u.fecha_nacimiento.split('T')[0] : '-') + '</td>' +
                '<td><span class="badge badge-' + (u.rol || 'default') + '">' + (u.rol || '-') + '</span></td>' +
                '<td><span class="status-badge ' + estadoClass + '">' + estadoText + '</span></td>' +
                '<td class="actions">' +
                '<button class="btn-sm primary" onclick="editarUsuario(' + u.id + ')"><i class="fas fa-edit"></i></button>' +
                btnAccion +
                '</td>' +
                '</tr>';
        }).join('');
    }

    return '<div class="app-header">' +
        '<div class="header-title">' +
        '<button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>' +
        '<h2><i class="fas fa-users-cog"></i> Gestion de Usuarios</h2>' +
        '</div>' +
        '<div class="header-actions">' +
        '<button class="btn-action success" onclick="mostrarModalNuevoUsuario()">' +
        '<i class="fas fa-user-plus"></i> Nuevo Usuario' +
        '</button>' +
        '</div>' +
        '</div>' +
        '<div class="app-content">' +
        '<div class="data-table-container">' +
        '<table class="data-table">' +
        '<thead>' +
        '<tr>' +
        '<th>ID</th>' +
        '<th>Usuario</th>' +
        '<th>Nombre</th>' +
        '<th>CI</th>' +
        '<th>Nacimiento</th>' +
        '<th>Rol</th>' +
        '<th>Estado</th>' +
        '<th>Acciones</th>' +
        '</tr>' +
        '</thead>' +
        '<tbody>' + tablaUsuarios + '</tbody>' +
        '</table>' +
        '</div>' +
        '</div>' +
        '<style>' +
        '.badge { padding: 4px 10px; border-radius: 12px; font-size: 0.8rem; font-weight: 500; }' +
        '.badge-sysadmin { background: #7c3aed; color: white; }' +
        '.badge-gerente { background: #1565c0; color: white; }' +
        '.badge-tecnico { background: #2e7d32; color: white; }' +
        '.badge-administrativa { background: #ef6c00; color: white; }' +
        '.badge-contador { background: #00796b; color: white; }' +
        '.badge-default { background: #757575; color: white; }' +

        '.status-badge { padding: 4px 10px; border-radius: 12px; font-size: 0.75rem; }' +
        '.status-badge.success { background: #e8f5e9; color: #2e7d32; }' +
        '.status-badge.danger { background: #ffebee; color: #c62828; }' +
        '.btn-sm { padding: 6px 10px; border: none; border-radius: 6px; cursor: pointer; margin: 0 2px; }' +
        '.btn-sm.primary { background: #e3f2fd; color: #1565c0; }' +
        '.btn-sm.primary:hover { background: #bbdefb; }' +
        '.btn-sm.danger { background: #ffebee; color: #c62828; }' +
        '.btn-sm.danger:hover { background: #ffcdd2; }' +
        '.btn-sm.success { background: #e8f5e9; color: #2e7d32; }' +
        '.btn-sm.success:hover { background: #c8e6c9; }' +
        '.actions { white-space: nowrap; }' +
        '</style>';
}

async function generateAdminLogsView() {
    return `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <h2><i class="fas fa-clipboard-list"></i> Logs del Sistema</h2>
            </div>
        </div>
        <div class="app-content">
            <div class="empty-state">
                <i class="fas fa-tools"></i>
                <h3>Logs del sistema</h3>
                <p>Esta funcionalidad esta en desarrollo.</p>
            </div>
        </div>
    `;
}

async function generateAdminSesionesView() {
    let sesionesHtml = '';
    try {
        const response = await fetch('/api/sistema/sesiones');
        const data = await response.json();
        if (data.success && data.data.length > 0) {
            const filas = data.data.map(s => {
                const iconoRol = s.username === 'admin' ? 'fa-shield-alt' :
                    s.username === 'ricardo' ? 'fa-user-tie' :
                        s.username === 'franklin' ? 'fa-leaf' : 'fa-user';
                return '<tr>' +
                    '<td><i class="fas ' + iconoRol + '" style="margin-right:6px;color:#1a472a"></i> ' + (s.nombre_completo || s.username) + '</td>' +
                    '<td><code>' + (s.username || '-') + '</code></td>' +
                    '<td>' + (s.ip_address || '-') + '</td>' +
                    '<td>' + formatearFecha(s.inicio_sesion) + '</td>' +
                    '<td>' + formatearFecha(s.ultimo_acceso) + '</td>' +
                    '<td><button class="btn-action btn-danger-sm" onclick="cerrarSesion(' + s.id + ')" title="Cerrar sesion"><i class="fas fa-times-circle"></i></button></td>' +
                    '</tr>';
            }).join('');
            sesionesHtml = '<table class="data-table" id="tabla-sesiones"><thead><tr>' +
                '<th>Usuario</th><th>Username</th><th>IP</th><th>Inicio</th><th>Ultimo acceso</th><th>Acciones</th>' +
                '</tr></thead><tbody>' + filas + '</tbody></table>';
        } else {
            sesionesHtml = '<div class="empty-state"><i class="fas fa-check-circle"></i><h3>Sin sesiones activas</h3><p>No hay sesiones activas en este momento.</p></div>';
        }
    } catch (e) {
        sesionesHtml = '<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><h3>Error</h3><p>No se pudieron cargar las sesiones: ' + e.message + '</p></div>';
    }

    return `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <h2><i class="fas fa-user-clock"></i> Sesiones Activas</h2>
            </div>
            <div class="header-actions">
                <button class="btn-action" onclick="navigateTo('admin-sesiones')" title="Actualizar">
                    <i class="fas fa-sync-alt"></i> Actualizar
                </button>
            </div>
        </div>
        <div class="app-content">
            ${sesionesHtml}
        </div>
        <style>
            .btn-danger-sm { background:#e53935; color:white; border:none; border-radius:6px; padding:6px 10px; cursor:pointer; font-size:13px; }
            .btn-danger-sm:hover { background:#c62828; }
        </style>
    `;
}

function formatearFecha(fecha) {
    if (!fecha) return '-';
    const d = new Date(fecha);
    return d.toLocaleString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// Acciones de administración
async function mostrarModalNuevoUsuario() {
    // Crear modal para nuevo usuario
    const modalHtml = '<div id="modal-usuario" class="modal-overlay">' +
        '<div class="modal-content">' +
        '<div class="modal-header">' +
        '<h3><i class="fas fa-user-plus"></i> Nuevo Usuario</h3>' +
        '<button class="modal-close" onclick="cerrarModalUsuario()">&times;</button>' +
        '</div>' +
        '<form id="form-nuevo-usuario" onsubmit="guardarNuevoUsuario(event)">' +
        '<div class="form-group">' +
        '<label>Usuario *</label>' +
        '<input type="text" id="nuevo-username" required placeholder="nombre.usuario" pattern="[a-z0-9._]+" title="Solo letras minusculas, numeros, punto y guion bajo">' +
        '</div>' +
        '<div class="form-group">' +
        '<label>Nombre Completo *</label>' +
        '<input type="text" id="nuevo-nombre" required placeholder="Nombre Apellido">' +
        '</div>' +
        '<div class="form-group">' +
        '<label>Email</label>' +
        '<input type="email" id="nuevo-email" placeholder="usuario@ejemplo.com">' +
        '</div>' +
        '<div class="form-group">' +
        '<label>Contrasena *</label>' +
        '<input type="password" id="nuevo-password" required minlength="6" placeholder="Minimo 6 caracteres">' +
        '</div>' +
        '<div class="grid-2">' +
        '<div class="form-group">' +
        '<label>Nº Carnet (CI)</label>' +
        '<input type="text" id="nuevo-ci" placeholder="1234567">' +
        '</div>' +
        '<div class="form-group">' +
        '<label>Fecha Nacimiento</label>' +
        '<input type="date" id="nuevo-fecha-nacimiento">' +
        '</div>' +
        '</div>' +
        '<div class="form-group">' +
        '<label>Rol *</label>' +
        '<select id="nuevo-rol" required>' +
        '<option value="">-- Seleccionar --</option>' +
        '<option value="gerente">Gerente</option>' +
        '<option value="tecnico_agronomo">Técnico Agrónomo</option>' +
        '<option value="administrador">Administrador</option>' +
        '<option value="contador">Contador</option>' +
        '<option value="auxiliar_agronomo">Auxiliar Agrónomo</option>' +

        '</select>' +
        '</div>' +
        '<div class="modal-actions">' +
        '<button type="button" class="btn-cancel" onclick="cerrarModalUsuario()">Cancelar</button>' +
        '<button type="submit" class="btn-save"><i class="fas fa-save"></i> Guardar</button>' +
        '</div>' +
        '</form>' +
        '</div>' +
        '</div>' +
        '<style>' +
        '.modal-overlay { position:fixed; top:0; left:0; right:0; bottom:0; background:rgba(0,0,0,0.5); display:flex; align-items:center; justify-content:center; z-index:9999; }' +
        '.modal-content { background:white; border-radius:12px; width:90%; max-width:450px; box-shadow:0 10px 40px rgba(0,0,0,0.2); }' +
        '.modal-header { display:flex; justify-content:space-between; align-items:center; padding:20px; border-bottom:1px solid #eee; }' +
        '.modal-header h3 { margin:0; color:#1a472a; }' +
        '.modal-close { background:none; border:none; font-size:24px; cursor:pointer; color:#666; }' +
        '#form-nuevo-usuario { padding:20px; }' +
        '.form-group { margin-bottom:15px; }' +
        '.form-group label { display:block; margin-bottom:5px; font-weight:500; color:#333; }' +
        '.form-group input, .form-group select { width:100%; padding:10px; border:1px solid #ddd; border-radius:6px; font-size:14px; }' +
        '.form-group input:focus, .form-group select:focus { outline:none; border-color:#1a472a; }' +
        '.modal-actions { display:flex; gap:10px; justify-content:flex-end; margin-top:20px; }' +
        '.btn-cancel { padding:10px 20px; border:1px solid #ddd; background:#f5f5f5; border-radius:6px; cursor:pointer; }' +
        '.btn-save { padding:10px 20px; border:none; background:#1a472a; color:white; border-radius:6px; cursor:pointer; }' +
        '.btn-save:hover { background:#2e7d32; }' +
        '</style>';

    document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function cerrarModalUsuario() {
    const modal = document.getElementById('modal-usuario');
    if (modal) modal.remove();
}

async function guardarNuevoUsuario(event) {
    event.preventDefault();

    const datos = {
        username: document.getElementById('nuevo-username').value.trim().toLowerCase(),
        nombre_completo: document.getElementById('nuevo-nombre').value.trim(),
        email: document.getElementById('nuevo-email').value.trim(),
        password: document.getElementById('nuevo-password').value,
        rol: document.getElementById('nuevo-rol').value,
        ci: document.getElementById('nuevo-ci').value.trim(),
        fecha_nacimiento: document.getElementById('nuevo-fecha-nacimiento').value || null
    };

    try {
        const response = await fetch('/api/usuarios', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datos)
        });

        const data = await response.json();

        if (data.success || response.ok) {
            alert('Usuario creado exitosamente');
            cerrarModalUsuario();
            navigateTo('admin-usuarios');
        } else {
            alert('Error: ' + (data.error || data.errores?.join(', ') || 'Error desconocido'));
        }
    } catch (e) {
        alert('Error al crear usuario: ' + e.message);
    }
}

async function editarUsuario(id) {
    // Cargar datos del usuario
    try {
        const response = await fetch('/api/usuarios/' + id);
        if (!response.ok) {
            alert('Error al cargar usuario');
            return;
        }
        const data = await response.json();
        const usuario = data.usuario || data;

        const modalHtml = '<div id="modal-usuario" class="modal-overlay">' +
            '<div class="modal-content">' +
            '<div class="modal-header">' +
            '<h3><i class="fas fa-user-edit"></i> Editar Usuario</h3>' +
            '<button class="modal-close" onclick="cerrarModalUsuario()">&times;</button>' +
            '</div>' +
            '<form id="form-editar-usuario" onsubmit="guardarEdicionUsuario(event, ' + id + ')">' +
            '<div class="form-group">' +
            '<label>Usuario</label>' +
            '<input type="text" id="edit-username" value="' + (usuario.username || '') + '" required pattern="[a-z0-9._]+">' +
            '</div>' +
            '<div class="form-group">' +
            '<label>Nombre Completo</label>' +
            '<input type="text" id="edit-nombre" value="' + (usuario.nombre_completo || '') + '" required>' +
            '</div>' +
            '<div class="form-group">' +
            '<label>Email</label>' +
            '<input type="email" id="edit-email" value="' + (usuario.email || '') + '">' +
            '</div>' +
            '<div class="form-group">' +
            '<label>Rol</label>' +
            '<select id="edit-rol" required>' +
            '<option value="gerente"' + (usuario.rol === 'gerente' ? ' selected' : '') + '>Gerente</option>' +
            '<option value="tecnico_agronomo"' + (usuario.rol === 'tecnico_agronomo' ? ' selected' : '') + '>Tecnico Agronomo</option>' +
            '<option value="administrador"' + (usuario.rol === 'administrador' ? ' selected' : '') + '>Administrador</option>' +
            '<option value="contador"' + (usuario.rol === 'contador' ? ' selected' : '') + '>Contador</option>' +
            '<option value="tecnico"' + (usuario.rol === 'tecnico' ? ' selected' : '') + '>Técnico (heredado)</option>' +
            '<option value="administrativa"' + (usuario.rol === 'administrativa' ? ' selected' : '') + '>Administrativa</option>' +

            '</select>' +
            '</div>' +
            '<div class="grid-2">' +
            '<div class="form-group">' +
            '<label>Nº Carnet (CI)</label>' +
            '<input type="text" id="edit-ci" value="' + (usuario.ci || '') + '" placeholder="1234567">' +
            '</div>' +
            '<div class="form-group">' +
            '<label>Fecha Nacimiento</label>' +
            '<input type="date" id="edit-fecha-nacimiento" value="' + (usuario.fecha_nacimiento ? usuario.fecha_nacimiento.split('T')[0] : '') + '">' +
            '</div>' +
            '</div>' +
            '<div class="modal-actions">' +
            '<button type="button" class="btn-cancel" onclick="cerrarModalUsuario()">Cancelar</button>' +
            '<button type="submit" class="btn-save"><i class="fas fa-save"></i> Guardar</button>' +
            '</div>' +
            '</form>' +
            '</div>' +
            '</div>';

        document.body.insertAdjacentHTML('beforeend', modalHtml);
    } catch (e) {
        alert('Error: ' + e.message);
    }
}

async function guardarEdicionUsuario(event, id) {
    event.preventDefault();

    const datos = {
        username: document.getElementById('edit-username').value.trim().toLowerCase(),
        nombre_completo: document.getElementById('edit-nombre').value.trim(),
        email: document.getElementById('edit-email').value.trim(),
        rol: document.getElementById('edit-rol').value,
        ci: document.getElementById('edit-ci').value.trim(),
        fecha_nacimiento: document.getElementById('edit-fecha-nacimiento').value || null
    };

    try {
        const response = await fetch('/api/usuarios/' + id, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datos)
        });

        const data = await response.json();

        if (data.success || response.ok) {
            alert('Usuario actualizado');
            cerrarModalUsuario();
            navigateTo('admin-usuarios');
        } else {
            alert('Error: ' + (data.error || data.errores?.join(', ') || 'Error desconocido'));
        }
    } catch (e) {
        alert('Error al actualizar: ' + e.message);
    }
}

async function desactivarUsuario(id) {
    if (!confirm('Desactivar este usuario? No podra iniciar sesion.')) return;
    try {
        const response = await fetch('/api/usuarios/' + id, { method: 'DELETE' });
        const data = await response.json();
        if (data.success || response.ok) {
            alert('Usuario desactivado');
            navigateTo('admin-usuarios');
        } else {
            alert('Error: ' + (data.error || 'No se pudo desactivar'));
        }
    } catch (e) {
        alert('Error al desactivar: ' + e.message);
    }
}

async function activarUsuario(id) {
    try {
        const response = await fetch('/api/usuarios/' + id + '/reactivar', { method: 'POST' });
        const data = await response.json();
        if (data.success || response.ok) {
            alert('Usuario activado');
            navigateTo('admin-usuarios');
        } else {
            alert('Error: ' + (data.error || 'No se pudo activar'));
        }
    } catch (e) {
        alert('Error al activar: ' + e.message);
    }
}

async function eliminarUsuario(id) {
    if (!confirm('ELIMINAR este usuario permanentemente? Esta accion no se puede deshacer.')) return;
    if (!confirm('Esta COMPLETAMENTE seguro?')) return;

    try {
        const response = await fetch('/api/usuarios/' + id, { method: 'DELETE' });
        const data = await response.json();
        if (data.success) {
            alert('Usuario eliminado');
            navigateTo('admin-usuarios');
        } else {
            alert('Error: ' + data.error);
        }
    } catch (e) {
        alert('Error al eliminar: ' + e.message);
    }
}

async function cerrarSesion(id) {
    if (!confirm('Cerrar esta sesion?')) return;
    try {
        const response = await fetch('/api/sistema/sesiones/' + id + '/cerrar', { method: 'POST' });
        const data = await response.json();
        if (data.success) {
            alert('Sesion cerrada');
            navigateTo('admin-sesiones');
        } else {
            alert('Error: ' + data.error);
        }
    } catch (e) {
        alert('Error: ' + e.message);
    }
}

function filtrarLogs() {
    const nivel = document.getElementById('filtroNivel').value;
    const filas = document.querySelectorAll('#tabla-logs tbody tr');
    filas.forEach(fila => {
        if (!nivel || fila.classList.contains('log-' + nivel) || fila.querySelector('.badge-' + nivel)) {
            fila.style.display = '';
        } else {
            fila.style.display = 'none';
        }
    });
}

async function loadReportes(container) {
    container.innerHTML = '<div class="empty-state"><i class="fas fa-chart-bar"></i><h3>Reportes</h3><p>Funcionalidad en desarrollo</p></div>';
}

async function loadMapas(container) {
    let proyectos = [];
    try {
        const res = await fetch('/api/mapas/proyectos');
        proyectos = await res.json();
    } catch (e) {
        console.error('Error cargando proyectos:', e);
    }

    const proyectosHTML = proyectos.length > 0 ? proyectos.map(p => `
        <div style="background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.08); transition: transform 0.2s;">
            <div style="height: 180px; background: #f8f9fa; display: flex; align-items: center; justify-content: center; overflow: hidden;">
                <img src="/mapas/img/${p.archivo_svg}" alt="${p.nombre}" style="max-width: 100%; max-height: 100%; object-fit: contain;" onerror="this.parentElement.innerHTML='<i class=\\'fas fa-map\\' style=\\'font-size:3rem;color:#bdc3c7\\'></i>'">
            </div>
            <div style="padding: 15px;">
                <h3 style="margin: 0 0 5px 0; color: #2c3e50;">${p.nombre}</h3>
                <p style="color: #7f8c8d; font-size: 0.9rem; margin: 0 0 10px 0;">${p.descripcion || 'Sin descripcion'}</p>
                <span style="background: #ebf5fb; color: #2980b9; padding: 4px 12px; border-radius: 12px; font-size: 0.85rem; font-weight: 600;">${p.total_lotes || 0} lotes</span>
            </div>
            <div style="padding: 10px 15px 15px; display: flex; gap: 10px;">
                <button onclick="window.open('/mapas/mapa.html?id=${p.id}', '_blank')" style="flex: 1; padding: 10px; background: #5b8def; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600;">
                    <i class="fas fa-eye"></i> Ver Mapa
                </button>
            </div>
        </div>
    `).join('') : '<div style="text-align:center;padding:40px;color:#95a5a6;"><i class="fas fa-map" style="font-size:3rem;margin-bottom:15px;display:block;color:#bdc3c7;"></i><h3 style="color:#7f8c8d;">No hay mapas disponibles</h3><p>Los editores de mapas pueden crear nuevos proyectos.</p></div>';

    container.innerHTML = `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <h2><i class="fas fa-map-marked-alt" style="margin-right:8px;"></i>Mapas de Lotes</h2>
            </div>
        </div>
        <div class="app-content">
            <p style="color: #7f8c8d; margin-bottom: 20px;">Visualiza los mapas interactivos de los lotes. Haz clic en "Ver Mapa" para explorar los lotes dibujados.</p>
            <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 20px;">
                ${proyectosHTML}
            </div>
        </div>
    `;
}

async function loadMapasEditor(container) {
    let proyectos = [];
    let svgDisponibles = [];
    try {
        const [resProyectos, resSvg] = await Promise.all([
            fetch('/api/mapas/proyectos'),
            fetch('/api/mapas/svg-disponibles')
        ]);
        proyectos = await resProyectos.json();
        svgDisponibles = await resSvg.json();
    } catch (e) {
        console.error('Error cargando datos del editor:', e);
    }

    const svgOptions = svgDisponibles.map(s => `<option value="${s}">${s}</option>`).join('');

    const proyectosHTML = proyectos.length > 0 ? proyectos.map(p => `
        <div style="background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
            <div style="height: 180px; background: #f8f9fa; display: flex; align-items: center; justify-content: center; overflow: hidden;">
                <img src="/mapas/img/${p.archivo_svg}" alt="${p.nombre}" style="max-width: 100%; max-height: 100%; object-fit: contain;" onerror="this.parentElement.innerHTML='<i class=\\'fas fa-map\\' style=\\'font-size:3rem;color:#bdc3c7\\'></i>'">
            </div>
            <div style="padding: 15px;">
                <h3 style="margin: 0 0 5px 0; color: #2c3e50;">${p.nombre}</h3>
                <p style="color: #7f8c8d; font-size: 0.9rem; margin: 0 0 10px 0;">${p.descripcion || 'Sin descripcion'}</p>
                <span style="background: #ebf5fb; color: #2980b9; padding: 4px 12px; border-radius: 12px; font-size: 0.85rem; font-weight: 600;">${p.total_lotes || 0} lotes</span>
            </div>
            <div style="padding: 10px 15px 15px; display: flex; gap: 10px;">
                <button onclick="window.open('/mapas/mapa.html?id=${p.id}', '_blank')" style="flex: 1; padding: 10px; background: #5b8def; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600;">
                    <i class="fas fa-eye"></i> Ver
                </button>
                <button onclick="window.open('/mapas/editor.html?id=${p.id}', '_blank')" style="flex: 1; padding: 10px; background: #34495e; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600;">
                    <i class="fas fa-pencil-alt"></i> Editar
                </button>
                <button onclick="eliminarProyectoMapaERP(${p.id}, '${p.nombre.replace(/'/g, "\\'")}')" style="padding: 10px 14px; background: #e74c3c; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600;">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        </div>
    `).join('') : '<div style="text-align:center;padding:40px;color:#95a5a6;"><i class="fas fa-pencil-alt" style="font-size:3rem;margin-bottom:15px;display:block;color:#bdc3c7;"></i><h3 style="color:#7f8c8d;">No hay proyectos</h3><p>Crea un nuevo proyecto para comenzar a dibujar lotes.</p></div>';

    container.innerHTML = `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <h2><i class="fas fa-pencil-alt" style="margin-right:8px;"></i>Editor de Mapas</h2>
            </div>
        </div>
        <div class="app-content">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 10px;">
                <p style="color: #7f8c8d; margin: 0;">Crea y edita proyectos de mapas. Dibuja lotes sobre planos SVG.</p>
                <button onclick="document.getElementById('modalNuevoProyectoERP').style.display='flex'" style="padding: 12px 24px; background: #5b8def; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600; font-size: 1rem;">
                    <i class="fas fa-plus"></i> Nuevo Proyecto
                </button>
            </div>
            <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 20px;">
                ${proyectosHTML}
            </div>
        </div>

        <!-- Modal Nuevo Proyecto -->
        <div id="modalNuevoProyectoERP" style="display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.5); z-index:10000; align-items:center; justify-content:center;">
            <div style="background:white; border-radius:16px; padding:30px; width:90%; max-width:500px; box-shadow:0 20px 60px rgba(0,0,0,0.2);">
                <h2 style="margin:0 0 20px 0; color:#2c3e50;"><i class="fas fa-plus-circle"></i> Nuevo Proyecto de Mapa</h2>
                <div style="margin-bottom:15px;">
                    <label style="display:block; font-weight:600; margin-bottom:5px; color:#2c3e50;">Nombre del Proyecto *</label>
                    <input type="text" id="nuevoProyectoNombreERP" placeholder="Ej: Bloque A - Rio Verde" style="width:100%; padding:12px; border:2px solid #dce1e8; border-radius:8px; font-size:1rem; box-sizing:border-box; background:#f8f9fa;">
                </div>
                <div style="margin-bottom:15px;">
                    <label style="display:block; font-weight:600; margin-bottom:5px; color:#2c3e50;">Descripcion</label>
                    <textarea id="nuevoProyectoDescERP" placeholder="Descripcion del proyecto..." rows="3" style="width:100%; padding:12px; border:2px solid #dce1e8; border-radius:8px; font-size:1rem; resize:vertical; box-sizing:border-box; background:#f8f9fa;"></textarea>
                </div>
                <div style="margin-bottom:15px;">
                    <label style="display:block; font-weight:600; margin-bottom:5px; color:#2c3e50;">Archivo SVG (Plano) *</label>
                    <select id="nuevoProyectoSvgERP" style="width:100%; padding:12px; border:2px solid #dce1e8; border-radius:8px; font-size:1rem; background:#f8f9fa;">
                        <option value="">-- Selecciona un plano SVG --</option>
                        ${svgOptions}
                    </select>
                </div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:20px;">
                    <div>
                        <label style="display:block; font-weight:600; margin-bottom:5px; color:#2c3e50;">Ancho</label>
                        <input type="number" id="nuevoProyectoAnchoERP" value="816" style="width:100%; padding:12px; border:2px solid #dce1e8; border-radius:8px; font-size:1rem; box-sizing:border-box; background:#f8f9fa;">
                    </div>
                    <div>
                        <label style="display:block; font-weight:600; margin-bottom:5px; color:#2c3e50;">Alto</label>
                        <input type="number" id="nuevoProyectoAltoERP" value="1056" style="width:100%; padding:12px; border:2px solid #dce1e8; border-radius:8px; font-size:1rem; box-sizing:border-box; background:#f8f9fa;">
                    </div>
                </div>
                <div style="display:flex; gap:10px; justify-content:flex-end;">
                    <button onclick="document.getElementById('modalNuevoProyectoERP').style.display='none'" style="padding:12px 24px; background:#ecf0f1; color:#2c3e50; border:none; border-radius:8px; cursor:pointer; font-weight:600;">Cancelar</button>
                    <button onclick="crearProyectoMapaERP()" style="padding:12px 24px; background:#5b8def; color:white; border:none; border-radius:8px; cursor:pointer; font-weight:600;">Crear y Editar</button>
                </div>
            </div>
        </div>
    `;
}

async function crearProyectoMapaERP() {
    const nombre = document.getElementById('nuevoProyectoNombreERP').value.trim();
    const descripcion = document.getElementById('nuevoProyectoDescERP').value.trim();
    const archivo_svg = document.getElementById('nuevoProyectoSvgERP').value;
    const ancho = parseInt(document.getElementById('nuevoProyectoAnchoERP').value) || 816;
    const alto = parseInt(document.getElementById('nuevoProyectoAltoERP').value) || 1056;

    if (!nombre || !archivo_svg) {
        alert('Nombre y archivo SVG son obligatorios.');
        return;
    }

    try {
        const res = await fetch('/api/mapas/proyectos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nombre, descripcion, archivo_svg, ancho, alto })
        });

        if (!res.ok) {
            const err = await res.json();
            throw new Error(err.error || 'Error al crear proyecto');
        }

        const proyecto = await res.json();
        document.getElementById('modalNuevoProyectoERP').style.display = 'none';
        alert('Proyecto creado exitosamente. Se abrira el editor.');
        window.open(`/mapas/editor.html?id=${proyecto.id}`, '_blank');
        navigateTo('mapas-editor');
    } catch (error) {
        alert('Error: ' + error.message);
    }
}

async function eliminarProyectoMapaERP(id, nombre) {
    if (!confirm(`¿Eliminar el proyecto "${nombre}" y todos sus lotes?`)) return;

    try {
        const res = await fetch(`/api/mapas/proyectos/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Error al eliminar');
        alert('Proyecto eliminado.');
        navigateTo('mapas-editor');
    } catch (error) {
        alert('Error: ' + error.message);
    }
}

async function loadOrdenesLegacy(container) {
    window.location.href = '/ordenes';
}

// ═══════════════════════════════════════════════════════════════════════════════
// GENERADORES DE VISTAS
// ═══════════════════════════════════════════════════════════════════════════════

async function generateTableView(title, type) {
    return `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <h2>${title}</h2>
            </div>
        </div>
        <div class="app-content">
            <div class="data-table-container">
                <div class="data-table-header">
                    <span class="data-table-title"><i class="fas fa-list"></i> ${title}</span>
                </div>
                <div class="empty-state">
                    <i class="fas fa-inbox"></i>
                    <h3>Sin registros</h3>
                    <p>No hay datos para mostrar en esta sección.</p>
                </div>
            </div>
        </div>
    `;
}

async function generateAprobacionesView() {
    let ordenes = [];
    try {
        const response = await fetch('/api/ordenes/pendientes');
        const data = await response.json();
        ordenes = data.data || [];
    } catch (e) {
        console.error('Error:', e);
    }

    return `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <h2>Órdenes Pendientes de Aprobación</h2>
            </div>
        </div>
        <div class="app-content">
            <div class="data-table-container">
                <div class="data-table-header">
                    <span class="data-table-title"><i class="fas fa-clipboard-check"></i> Pendientes de Aprobación</span>
                    <button class="btn-action info" onclick="loadBadges(); navigateTo('aprobar-oa');">
                        <i class="fas fa-sync"></i> Actualizar
                    </button>
                </div>
                ${ordenes.length > 0 ? `
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>N° Orden</th>
                                <th>Fecha</th>
                                <th>Técnico</th>
                                <th>Cultivo</th>
                                <th>Área (Ha)</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${ordenes.map(o => `
                                <tr>
                                    <td><strong>${o.numeroOrden || o.numero_orden}</strong></td>
                                    <td>${o.fechaOrden || o.fecha_orden}</td>
                                    <td>${o.tecnico}</td>
                                    <td>${o.cultivo}</td>
                                    <td>${o.areaTotal || o.area_total || 0}</td>
                                    <td>
                                        <button class="btn-action info" onclick="verDetalleOA(${o.id})">
                                            <i class="fas fa-eye"></i>
                                        </button>
                                        <button class="btn-action success" onclick="aprobarOA(${o.id})">
                                            <i class="fas fa-check"></i> Aprobar
                                        </button>
                                        <button class="btn-action danger" onclick="rechazarOA(${o.id})">
                                            <i class="fas fa-times"></i> Rechazar
                                        </button>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                ` : `
                    <div class="empty-state">
                        <i class="fas fa-check-circle"></i>
                        <h3>Sin órdenes pendientes</h3>
                        <p>No hay órdenes de aplicación esperando aprobación.</p>
                    </div>
                `}
            </div>
        </div>
    `;
}

async function generateNSPendientesView() {
    let ordenes = [];
    try {
        // Usar ordenes-disponibles que filtra las que ya tienen NS
        let response = await fetch('/api/notas-salida/ordenes-disponibles');
        if (!response.ok) {
            // Fallback a ordenes aprobadas
            response = await fetch('/api/ordenes/aprobadas');
        }
        const data = await response.json();
        ordenes = data.data || [];
    } catch (e) {
        console.error('Error cargando ordenes para NS:', e);
    }

    return `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <h2>Órdenes Aprobadas - Crear Nota de Salida</h2>
            </div>
        </div>
        <div class="app-content">
            <div class="data-table-container">
                <div class="data-table-header">
                    <span class="data-table-title"><i class="fas fa-clipboard-check"></i> OA Listas para Despacho</span>
                </div>
                ${ordenes.length > 0 ? `
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>N° Orden</th>
                                <th>Fecha Aprobación</th>
                                <th>Técnico</th>
                                <th>Productos</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${ordenes.map(o => `
                                <tr>
                                    <td><strong>${o.numeroOrden || o.numero_orden}</strong></td>
                                    <td>${o.fecha_aprobacion ? new Date(o.fecha_aprobacion).toLocaleDateString('es-BO') : 'N/A'}</td>
                                    <td>${o.tecnico}</td>
                                    <td>${(o.productos || []).length} productos</td>
                                    <td>
                                        <button class="btn-action info" onclick="verDetalleOA(${o.id})">
                                            <i class="fas fa-eye"></i> Ver
                                        </button>
                                        <button class="btn-action success" onclick="crearNS(${o.id})">
                                            <i class="fas fa-truck"></i> Crear NS
                                        </button>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                ` : `
                    <div class="empty-state">
                        <i class="fas fa-inbox"></i>
                        <h3>Sin órdenes aprobadas</h3>
                        <p>No hay órdenes de aplicación aprobadas pendientes de despacho.</p>
                    </div>
                `}
            </div>
        </div>
    `;
}

async function generateNSListaView() {
    var notas = [];
    try {
        var response = await fetch('/api/notas-salida');
        if (response.ok) {
            var data = await response.json();
            notas = data.data || [];
        }
    } catch (e) {
        console.error('Error cargando NS:', e);
    }

    var filasHtml = '';
    if (notas.length > 0) {
        for (var i = 0; i < notas.length; i++) {
            var n = notas[i];
            var estadoClass = n.estado || 'pendiente';

            var acciones = '<button class="btn-action info" onclick="verDetalleNS(' + n.id + ')"><i class="fas fa-eye"></i> Ver</button>';
            if (n.estado === 'pendiente') {
                acciones += ' <button class="btn-action success" onclick="despacharNS(' + n.id + ')"><i class="fas fa-check-circle"></i> Confirmar</button>';
                acciones += ' <button class="btn-action danger" onclick="cancelarNS(' + n.id + ')"><i class="fas fa-times"></i></button>';
            }
            if (n.estado === 'despachada') {
                acciones += ' <button class="btn-action success" onclick="entregarNS(' + n.id + ')"><i class="fas fa-handshake"></i> Entregar</button>';
            }

            filasHtml += '<tr>' +
                '<td><strong>' + (n.numero_ns || n.numeroNS || '') + '</strong></td>' +
                '<td>' + (n.numero_oa || n.numeroOA || '') + '</td>' +
                '<td>' + (n.fecha_emision ? n.fecha_emision.split('T')[0] : 'N/A') + '</td>' +
                '<td><span class="status-badge ' + estadoClass + '">' + (n.estado || '').toUpperCase() + '</span></td>' +
                '<td>' + (n.despachado_por || '-') + '</td>' +
                '<td>' + (n.recibido_por || '-') + '</td>' +
                '<td>' + acciones + '</td>' +
                '</tr>';
        }
    }

    return '<div class="app-header">' +
        '<div class="header-title">' +
        '<button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>' +
        '<h2>Mis Notas de Salida</h2>' +
        '</div></div>' +
        '<div class="app-content"><div class="data-table-container">' +
        '<div class="data-table-header">' +
        '<span class="data-table-title"><i class="fas fa-truck-loading"></i> Notas de Salida</span>' +
        '</div>' +
        (notas.length > 0 ?
            '<table class="data-table"><thead><tr>' +
            '<th>N* NS</th><th>N* OA</th><th>Fecha</th><th>Estado</th><th>Despachado por</th><th>Recibido por</th><th>Acciones</th>' +
            '</tr></thead><tbody>' + filasHtml + '</tbody></table>'
            :
            '<div class="empty-state"><i class="fas fa-inbox"></i>' +
            '<h3>Sin notas de salida</h3>' +
            '<p>No se han creado notas de salida aun. Ve a "OA para Despacho" para crear una.</p>' +
            '</div>'
        ) +
        '</div></div>';
}

async function verDetalleNS(id) {
    try {
        var response = await fetch('/api/notas-salida/' + id);
        if (!response.ok) throw new Error('No se pudo cargar la NS');
        var data = await response.json();
        var n = data.data || data;

        var itemsHtml = '';
        var items = n.items || [];
        if (items.length > 0) {
            itemsHtml = '<table class="data-table" style="margin-top:10px"><thead><tr>' +
                '<th>Producto</th><th>Cant. Solicitada</th><th>Cant. Despachada</th><th>Unidad</th><th>Nota de Despacho</th>' +
                '</tr></thead><tbody>';
            for (var i = 0; i < items.length; i++) {
                var it = items[i];
                itemsHtml += '<tr>' +
                    '<td>' + (it.producto_nombre || '') + '</td>' +
                    '<td>' + _nsNum(it.cantidad_solicitada || 0) + '</td>' +
                    '<td>' + _nsNum(it.cantidad_despachada || 0) + '</td>' +
                    '<td>' + (it.unidad || 'L') + '</td>' +
                    '<td style="font-style:italic;color:#555">' + (it.observaciones || '-') + '</td>' +
                    '</tr>';
            }
            itemsHtml += '</tbody></table>';
        } else {
            itemsHtml = '<p style="color:#888">Sin items</p>';
        }

        var modalHtml = '<div id="modal-detalle-ns" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center">' +
            '<div style="background:white;border-radius:12px;padding:24px;max-width:650px;width:95%;max-height:85vh;overflow-y:auto;box-shadow:0 8px 32px rgba(0,0,0,0.3)">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">' +
            '<h3 style="margin:0"><i class="fas fa-file-alt"></i> ' + (n.numero_ns || '') + '</h3>' +
            '<button onclick="cerrarModalDetalleNS()" style="background:none;border:none;font-size:24px;cursor:pointer">&times;</button>' +
            '</div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px">' +
            '<div><strong>Estado:</strong> ' + (n.estado || '').toUpperCase() + '</div>' +
            '<div><strong>OA Asociada:</strong> ' + (n.numero_oa || 'N/A') + '</div>' +
            '<div><strong>Fecha Emision:</strong> ' + (n.fecha_emision ? n.fecha_emision.split('T')[0] : 'N/A') + '</div>' +
            '<div><strong>Despachado por:</strong> ' + (n.despachado_por || 'N/A') + '</div>' +
            '<div><strong>Recibido por:</strong> ' + (n.recibido_por || 'Pendiente') + '</div>' +
            '<div><strong>Fecha Despacho:</strong> ' + (n.fecha_despacho ? n.fecha_despacho.split('T')[0] : 'Pendiente') + '</div>' +
            '</div>' +
            (n.observaciones ? '<div style="margin-bottom:12px"><strong>Observaciones:</strong> ' + n.observaciones + '</div>' : '') +
            '<h4 style="margin:8px 0"><i class="fas fa-boxes"></i> Items Despachados</h4>' +
            itemsHtml +
            '</div></div>';

        document.body.insertAdjacentHTML('beforeend', modalHtml);
    } catch (error) {
        alert('Error al cargar detalle NS: ' + error.message);
    }
}

function cerrarModalDetalleNS() {
    var modal = document.getElementById('modal-detalle-ns');
    if (modal) modal.remove();
}

// ═══════════════════════════════════════════════════════════════════════════
// DEVOLUCIONES (DEV) — el técnico devuelve productos no usados de una NS
// entregada; Mayerly aprueba/rechaza desde "Aprobar Devoluciones".
// ═══════════════════════════════════════════════════════════════════════════

var _devNsSeleccionada = null; // { id, numero_ns, numero_oa, orden_aplicacion_id }

async function generateDevolucionNuevaView() {
    var nsEntregadas = [];
    try {
        var response = await fetch('/api/notas-salida?estado=entregada');
        if (response.ok) {
            var data = await response.json();
            nsEntregadas = data.data || [];
        }
    } catch (e) {
        console.error('Error cargando notas de salida entregadas:', e);
    }

    var opcionesNS = '';
    for (var i = 0; i < nsEntregadas.length; i++) {
        var n = nsEntregadas[i];
        opcionesNS += '<option value="' + n.id + '">' +
            (n.numero_ns || n.numeroNS) + ' — OA ' + (n.numero_oa || n.numeroOA || 'N/A') +
            '</option>';
    }

    var cuerpo;
    if (nsEntregadas.length === 0) {
        cuerpo = '<div class="empty-state"><i class="fas fa-inbox"></i>' +
            '<h3>No hay notas de salida entregadas</h3>' +
            '<p>Solo se puede crear una devolución a partir de una Nota de Salida ya entregada.</p></div>';
    } else {
        cuerpo = '<div class="data-table-container" style="padding:20px;max-width:700px;">' +
            '<div class="form-group">' +
            '<label>Nota de Salida (entregada) *</label>' +
            '<select id="dev-ns-select" class="form-control" onchange="devCargarItemsNS(this.value)">' +
            '<option value="">Selecciona una NS...</option>' + opcionesNS +
            '</select></div>' +
            '<div class="form-group">' +
            '<label>Fecha de devolución *</label>' +
            '<input type="date" id="dev-fecha" class="form-control" value="' + new Date().toISOString().split('T')[0] + '">' +
            '</div>' +
            '<div class="form-group">' +
            '<label>Motivo general *</label>' +
            '<select id="dev-motivo" class="form-control">' +
            '<option value="sobrante">Sobrante</option>' +
            '<option value="danado">Dañado</option>' +
            '<option value="vencido">Vencido</option>' +
            '<option value="error_despacho">Error de despacho</option>' +
            '<option value="cambio_orden">Cambio de orden</option>' +
            '<option value="otro">Otro</option>' +
            '</select></div>' +
            '<div class="form-group">' +
            '<label>Observaciones</label>' +
            '<textarea id="dev-observaciones" class="form-control" rows="3"></textarea>' +
            '</div>' +
            '<div id="dev-items-container">' +
            '<p style="color:#888;">Selecciona una nota de salida para ver sus productos.</p>' +
            '</div>' +
            '<button class="btn-primary" onclick="devEnviarDevolucion()" style="margin-top:15px;">' +
            '<i class="fas fa-paper-plane"></i> Registrar devolución</button>' +
            '</div>';
    }

    return '<div class="app-header">' +
        '<div class="header-title">' +
        '<button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>' +
        '<h2><i class="fas fa-undo-alt"></i> Nueva Devolución</h2>' +
        '</div></div>' +
        '<div class="app-content">' + cuerpo + '</div>';
}

// Al elegir la NS, trae sus items despachados para elegir cuánto devolver
// de cada uno (por defecto, todo lo despachado).
async function devCargarItemsNS(nsId) {
    var cont = document.getElementById('dev-items-container');
    if (!nsId) {
        _devNsSeleccionada = null;
        cont.innerHTML = '<p style="color:#888;">Selecciona una nota de salida para ver sus productos.</p>';
        return;
    }
    cont.innerHTML = '<p style="color:#888;"><i class="fas fa-spinner fa-spin"></i> Cargando productos…</p>';
    try {
        var response = await fetch('/api/notas-salida/' + nsId);
        if (!response.ok) throw new Error('No se pudo cargar la NS');
        var data = await response.json();
        var n = data.data || data;
        _devNsSeleccionada = {
            id: n.id,
            numero_ns: n.numero_ns || n.numeroNS,
            numero_oa: n.numero_oa || n.numeroOA,
            orden_aplicacion_id: n.orden_aplicacion_id || n.ordenAplicacionId
        };

        var items = n.items || [];
        if (items.length === 0) {
            cont.innerHTML = '<p style="color:#888;">Esta NS no tiene productos despachados.</p>';
            return;
        }

        var filas = '';
        for (var i = 0; i < items.length; i++) {
            var it = items[i];
            var cantidadDespachada = it.cantidad_despachada || 0;
            filas += '<tr>' +
                '<td><input type="checkbox" class="dev-item-check" data-idx="' + i + '" checked></td>' +
                '<td>' + (it.producto_nombre || '') + '</td>' +
                '<td>' + _nsNum(cantidadDespachada) + ' ' + (it.unidad || 'L') + '</td>' +
                '<td><input type="number" class="form-control dev-item-cantidad" data-idx="' + i +
                '" min="0" max="' + cantidadDespachada + '" step="0.01" value="' + cantidadDespachada + '" style="width:100px;"></td>' +
                '</tr>';
        }

        window._devItemsNS = items;
        cont.innerHTML = '<label style="display:block;margin-bottom:8px;font-weight:600;">Productos a devolver</label>' +
            '<table class="data-table"><thead><tr>' +
            '<th></th><th>Producto</th><th>Despachado</th><th>Cantidad a devolver</th>' +
            '</tr></thead><tbody>' + filas + '</tbody></table>';
    } catch (e) {
        cont.innerHTML = '<p style="color:#c62828;">Error al cargar productos: ' + e.message + '</p>';
    }
}

async function devEnviarDevolucion() {
    if (!_devNsSeleccionada) {
        alert('Selecciona una nota de salida.');
        return;
    }
    var fecha = document.getElementById('dev-fecha').value;
    var motivo = document.getElementById('dev-motivo').value;
    var observaciones = document.getElementById('dev-observaciones').value;

    var items = [];
    var checks = document.querySelectorAll('.dev-item-check');
    for (var i = 0; i < checks.length; i++) {
        if (!checks[i].checked) continue;
        var idx = parseInt(checks[i].getAttribute('data-idx'), 10);
        var cantidadInput = document.querySelector('.dev-item-cantidad[data-idx="' + idx + '"]');
        var cantidad = parseFloat(cantidadInput.value);
        if (!cantidad || cantidad <= 0) continue;
        var itOriginal = window._devItemsNS[idx];
        items.push({
            producto_id: itOriginal.producto_id,
            producto_nombre: itOriginal.producto_nombre,
            cantidad: cantidad,
            unidad: itOriginal.unidad || 'L'
        });
    }

    if (items.length === 0) {
        alert('Selecciona al menos un producto con cantidad mayor a 0.');
        return;
    }

    try {
        var response = await fetch('/api/devoluciones/desde-ns/' + _devNsSeleccionada.id, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                numero_ns: _devNsSeleccionada.numero_ns,
                numero_oa: _devNsSeleccionada.numero_oa,
                orden_aplicacion_id: _devNsSeleccionada.orden_aplicacion_id,
                fecha_devolucion: fecha,
                motivo_general: motivo,
                observaciones: observaciones,
                items: items
            })
        });
        var data = await response.json();
        if (!response.ok || !data.success) {
            throw new Error((data.errores && data.errores.join(', ')) || data.error || 'Error al crear la devolución');
        }
        if (window.showToast) window.showToast('Devolución registrada correctamente', 'success');
        else alert('Devolución registrada correctamente');
        navigateTo('devolucion-lista');
    } catch (e) {
        alert('Error: ' + e.message);
    }
}

async function generateDevolucionListaView() {
    var devoluciones = [];
    try {
        // Ricardo (gerente) solo visualiza — necesita ver TODAS las devoluciones.
        var rolActual = (window.currentUser && window.currentUser.rol) || '';
        var urlDev = ['gerente', 'administrador', 'sysadmin'].includes(rolActual) ? '/api/devoluciones' : '/api/devoluciones/mis-devoluciones';
        var response = await fetch(urlDev);
        if (response.ok) {
            var data = await response.json();
            devoluciones = data.data || [];
        }
    } catch (e) {
        console.error('Error cargando devoluciones:', e);
    }

    var filasHtml = '';
    var estadoLabels = { pendiente: 'PENDIENTE', aprobada: 'APROBADA', rechazada: 'RECHAZADA', procesada: 'PROCESADA' };
    for (var i = 0; i < devoluciones.length; i++) {
        var dv = devoluciones[i];
        filasHtml += '<tr>' +
            '<td><strong>' + (dv.numero_dev || dv.numeroDEV || '') + '</strong></td>' +
            '<td>' + (dv.numero_ns || '') + '</td>' +
            '<td>' + (dv.numero_oa || '') + '</td>' +
            '<td>' + (dv.fecha_devolucion ? dv.fecha_devolucion.split('T')[0] : 'N/A') + '</td>' +
            '<td><span class="status-badge ' + (dv.estado || 'pendiente') + '">' + (estadoLabels[dv.estado] || (dv.estado || '').toUpperCase()) + '</span></td>' +
            '<td>' + (dv.motivo_general || dv.motivoGeneral || '-') + '</td>' +
            '</tr>';
    }

    return '<div class="app-header">' +
        '<div class="header-title">' +
        '<button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>' +
        '<h2><i class="fas fa-undo-alt"></i> Mis Devoluciones</h2>' +
        '</div></div>' +
        '<div class="app-content"><div class="data-table-container">' +
        '<div class="data-table-header">' +
        '<span class="data-table-title"><i class="fas fa-undo-alt"></i> Devoluciones</span>' +
        '</div>' +
        (devoluciones.length > 0 ?
            '<table class="data-table"><thead><tr>' +
            '<th>N° DEV</th><th>N° NS</th><th>N° OA</th><th>Fecha</th><th>Estado</th><th>Motivo</th>' +
            '</tr></thead><tbody>' + filasHtml + '</tbody></table>'
            :
            '<div class="empty-state"><i class="fas fa-inbox"></i>' +
            '<h3>Sin devoluciones</h3>' +
            '<p>Aun no has registrado ninguna devolución. Ve a "Nueva Devolución" para crear una.</p>' +
            '</div>'
        ) +
        '</div></div>';
}

async function despacharNS(id) {
    try {
        // Cargar detalle de la NS para mostrar productos
        var nsResp = await fetch('/api/notas-salida/' + id);
        if (!nsResp.ok) throw new Error('No se pudo cargar la NS');
        var nsJson = await nsResp.json();
        var ns = nsJson.data || nsJson;
        var items = ns.items || [];

        if (items.length === 0) {
            alert('Esta nota no tiene items para despachar');
            return;
        }

        // Verificar stock actual de cada item
        var itemsHtml = '<table class="data-table" style="margin-top:10px"><thead><tr>' +
            '<th>Producto</th><th>Cant. Solicitada</th><th>A Despachar</th><th>Stock Actual</th><th>Estado</th>' +
            '</tr></thead><tbody>';
        var hayProblemas = false;
        var problemasTexto = [];

        for (var i = 0; i < items.length; i++) {
            var it = items[i];
            var cantDespachar = parseFloat(it.cantidad_despachada || 0);
            var cantSolicitada = parseFloat(it.cantidad_solicitada || cantDespachar);
            var stockActual = '?';
            var estadoHtml = '<span style="color:#888">Sin verificar</span>';

            // Verificar stock si tiene producto_id
            if (it.producto_id) {
                try {
                    var prodResp = await fetch('/api/inventario/productos/' + it.producto_id);
                    if (prodResp.ok) {
                        var prodData = await prodResp.json();
                        var prod = prodData.data || prodData;
                        stockActual = parseFloat(prod.stock_actual || 0);

                        if (stockActual >= cantDespachar) {
                            estadoHtml = '<span style="color:#2e7d32"><i class="fas fa-check-circle"></i> OK</span>';
                        } else {
                            hayProblemas = true;
                            estadoHtml = '<span style="color:#c62828"><i class="fas fa-times-circle"></i> Insuficiente</span>';
                            problemasTexto.push((it.producto_nombre || '') + ': necesita ' + _nsNum(cantDespachar) + ', disponible ' + _nsNum(stockActual));
                        }
                    }
                } catch (e) {
                    console.warn('Error verificando stock:', e);
                }
            }

            itemsHtml += '<tr style="' + (hayProblemas && estadoHtml.indexOf('Insuficiente') > -1 ? 'background:#ffebee' : '') + '">' +
                '<td>' + (it.producto_nombre || '') + '</td>' +
                '<td>' + _nsNum(cantSolicitada) + '</td>' +
                '<td>' + _nsNum(cantDespachar) + '</td>' +
                '<td>' + (stockActual === '?' ? '?' : _nsNum(stockActual)) + ' ' + (it.unidad || 'L') + '</td>' +
                '<td>' + estadoHtml + '</td>' +
                '</tr>';
        }
        itemsHtml += '</tbody></table>';

        var warningBlock = '';
        if (hayProblemas) {
            warningBlock = '<div style="background:#ffebee;border:1px solid #ef9a9a;border-left:4px solid #c62828;border-radius:8px;padding:12px;margin-bottom:16px">' +
                '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">' +
                '<i class="fas fa-exclamation-triangle" style="color:#c62828"></i>' +
                '<strong style="color:#c62828">Stock Insuficiente</strong>' +
                '</div>' +
                '<ul style="margin:0;padding-left:20px;color:#333">';
            for (var w = 0; w < problemasTexto.length; w++) {
                warningBlock += '<li>' + problemasTexto[w] + '</li>';
            }
            warningBlock += '</ul></div>';
        }

        var btnDespachar = hayProblemas ?
            '<button disabled style="padding:10px 24px;border:none;border-radius:6px;background:#ccc;color:#666;cursor:not-allowed"><i class="fas fa-ban"></i> No se puede confirmar (stock insuficiente)</button>' :
            '<button onclick="confirmarDespachoNS(' + id + ')" class="btn-action success" style="padding:10px 24px;border:none;border-radius:6px;cursor:pointer;background:#2e7d32;color:white"><i class="fas fa-check-circle"></i> Confirmar Despacho</button>';

        var modalHtml = '<div id="modal-despachar-ns" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center">' +
            '<div style="background:white;border-radius:12px;padding:24px;max-width:750px;width:95%;max-height:85vh;overflow-y:auto;box-shadow:0 8px 32px rgba(0,0,0,0.3)">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">' +
            '<h3 style="margin:0"><i class="fas fa-truck"></i> Confirmar Despacho ' + (ns.numero_ns || '') + '</h3>' +
            '<button onclick="document.getElementById(\'modal-despachar-ns\').remove()" style="background:none;border:none;font-size:24px;cursor:pointer">&times;</button>' +
            '</div>' +
            '<div style="background:#e3f2fd;padding:12px;border-radius:8px;margin-bottom:16px">' +
            '<strong>NS:</strong> ' + (ns.numero_ns || '') + ' | ' +
            '<strong>OA:</strong> ' + (ns.numero_oa || '') +
            '</div>' +
            warningBlock +
            '<h4 style="margin:8px 0"><i class="fas fa-boxes"></i> Verificacion de Stock</h4>' +
            itemsHtml +
            '<div style="display:flex;gap:12px;justify-content:flex-end;margin-top:20px">' +
            '<button onclick="document.getElementById(\'modal-despachar-ns\').remove()" class="btn-action" style="background:#e0e0e0;color:#333;padding:10px 24px;border:none;border-radius:6px;cursor:pointer">Cancelar</button>' +
            btnDespachar +
            '</div>' +
            '</div></div>';

        document.body.insertAdjacentHTML('beforeend', modalHtml);
    } catch (error) {
        alert('Error al preparar despacho: ' + error.message);
    }
}

async function confirmarDespachoNS(id) {
    var ns = await _confDatos('/api/notas-salida/' + id);
    var conf = await confirmarProceso({
        doc: 'NS', titulo: 'Despachar Nota de Salida', numero: ns && ns.numero_ns,
        datos: ns ? [['Orden', ns.numero_oa], ['Nota', ns.numero_ns]] : [],
        tabla: ns && ns.items ? { cab: ['Producto', 'Sale', 'Unidad'], filas: ns.items.map(function (it) { return [it.producto_nombre, _confNum(it.cantidad_despachada || it.cantidad), it.unidad || '']; }) } : null,
        efecto: 'Al confirmar, los productos se descuentan del inventario.',
        boton: 'Despachar'
    });
    if (!conf) return;
    try {
        var modal = document.getElementById('modal-despachar-ns');
        var response = await fetch('/api/notas-salida/' + id + '/despachar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
        });
        var result = await response.json();
        if (modal) modal.remove();
        if (response.ok && result.success) {
            alert('Nota despachada exitosamente! Los productos han sido descontados del inventario.');
            var mainContent = document.getElementById('app-content');
            if (mainContent) mainContent.innerHTML = await generateNSListaView();
        } else {
            alert('Error al despachar: ' + (result.error || 'Error desconocido'));
        }
    } catch (error) {
        alert('Error al despachar: ' + error.message);
    }
}

async function entregarNS(id) {
    var ns = await _confDatos('/api/notas-salida/' + id);
    var conf = await confirmarProceso({
        doc: 'NS', titulo: 'Registrar entrega de productos', numero: ns && ns.numero_ns,
        texto: 'Los productos quedan en manos de quien ejecuta la orden; a partir de aquí puede registrar el descargo.',
        datos: ns ? [['Orden', ns.numero_oa], ['Nota', ns.numero_ns]] : [],
        tabla: ns && ns.items ? { cab: ['Producto', 'Entregado', 'Unidad'], filas: ns.items.map(function (it) { return [it.producto_nombre, _confNum(it.cantidad_despachada || it.cantidad), it.unidad || '']; }) } : null,
        efecto: 'Se avisa al ejecutor que ya tiene los productos.',
        boton: 'Registrar entrega'
    });
    if (!conf) return;
    try {
        var response = await fetch('/api/notas-salida/' + id + '/entregar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
        });
        var result = await response.json();
        if (response.ok && result.success) {
            await avisoProceso({
                doc: 'NS', titulo: 'Entrega registrada', numero: ns && ns.numero_ns,
                texto: 'Quien ejecuta la orden ya puede hacer su descargo.',
                datos: ns ? [['Orden', ns.numero_oa]] : []
            });
            if (currentView === 'ns-lista') {
                var mainContent = document.getElementById('app-content');
                if (mainContent) mainContent.innerHTML = await generateNSListaView();
            } else {
                navigateTo(currentView);   // Pendientes o Aplicaciones: se recarga la misma vista
            }
        } else {
            alert('Error al registrar entrega: ' + (result.error || 'Error desconocido'));
        }
    } catch (error) {
        alert('Error al registrar entrega: ' + error.message);
    }
}

async function cancelarNS(id) {
    var ns = await _confDatos('/api/notas-salida/' + id);
    var conf = await confirmarProceso({
        doc: 'NS', titulo: 'Cancelar Nota de Salida', numero: ns && ns.numero_ns, peligro: true,
        datos: ns ? [['Orden', ns.numero_oa], ['Nota', ns.numero_ns], ['Estado', ns.estado]] : [],
        tabla: ns && ns.items ? { cab: ['Producto', 'Vuelve a bodega', 'Unidad'], filas: ns.items.map(function (it) { return [it.producto_nombre, _confNum(it.cantidad_despachada || it.cantidad), it.unidad || '']; }) } : null,
        efecto: 'La nota queda cancelada y lo despachado vuelve al inventario. No se puede reactivar: habría que emitir otra.',
        motivo: { min: 10, etiqueta: 'Motivo de la cancelación', placeholder: 'Ej: se despachó a la orden equivocada' },
        boton: 'Cancelar la nota'
    });
    if (!conf) return;
    var motivo = conf.motivo;
    try {
        var response = await fetch('/api/notas-salida/' + id + '/cancelar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ motivo: motivo })
        });
        var result = await response.json();
        if (response.ok && result.success) {
            alert('Nota cancelada');
            var mainContent = document.getElementById('app-content');
            if (mainContent) mainContent.innerHTML = await generateNSListaView();
        } else {
            alert('Error al cancelar: ' + (result.error || 'Error desconocido'));
        }
    } catch (error) {
        alert('Error al cancelar: ' + error.message);
    }
}

async function crearDevolucion(nsId) {
    try {
        var response = await fetch('/api/notas-salida/' + nsId);
        if (!response.ok) throw new Error('No se pudo cargar la NS');
        var data = await response.json();
        var ns = data.data || data;

        // Fetch motivos
        var motivos = { "SOBRANTE": "Sobrante de aplicacion", "DANADO": "Producto dañado" };
        try {
            var mResp = await fetch('/api/devoluciones/motivos');
            if (mResp.ok) {
                var mData = await mResp.json();
                motivos = mData.data || motivos;
            }
        } catch(e) {}

        var items = ns.items || [];
        var productosHtml = '';
        if (items.length > 0) {
            productosHtml = '<table class="data-table" style="margin-top:10px" id="tabla-dev-productos"><thead><tr>' +
                '<th>Producto</th><th>Cant. Recibida</th><th>Cant. a Devolver</th><th>Unidad</th>' +
                '</tr></thead><tbody>' +
                items.map((it, i) => '<tr>' +
                    '<td>' + (it.producto_nombre || '') + '</td>' +
                    '<td>' + _nsNum(it.cantidad_despachada) + '</td>' +
                    '<td><input type="number" class="dev-cant-devolver" data-index="' + i + '" value="0" min="0" max="' + it.cantidad_despachada + '" step="0.01" style="width:100px;padding:4px;border:1px solid #ddd;border-radius:4px"></td>' +
                    '<td>' + (it.unidad || 'L') + '</td>' +
                    '<input type="hidden" class="dev-producto-id" value="' + (it.producto_id || '') + '">' +
                    '<input type="hidden" class="dev-producto-nombre" value="' + (it.producto_nombre || '') + '">' +
                    '</tr>').join('') +
                '</tbody></table>';
        }

        window._devNsTemp = ns;

        var modalHtml = '<div id="modal-crear-dev" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center">' +
            '<div style="background:white;border-radius:12px;padding:24px;max-width:800px;width:95%;max-height:85vh;overflow-y:auto;box-shadow:0 8px 32px rgba(0,0,0,0.3)">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">' +
            '<h3 style="margin:0"><i class="fas fa-undo"></i> Reportar Devolución (Sobrantes)</h3>' +
            '<button onclick="cerrarModalCrearDev()" style="background:none;border:none;font-size:24px;cursor:pointer">&times;</button>' +
            '</div>' +
            '<div style="margin-bottom:16px;display:flex;gap:16px">' +
            '<div style="flex:1"><label style="font-weight:600">Motivo:</label>' +
            '<select id="dev-motivo" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:6px;">' +
            Object.keys(motivos).map(k => '<option value="' + k + '">' + motivos[k] + '</option>').join('') +
            '</select></div>' +
            '<div style="flex:2"><label style="font-weight:600">Observaciones:</label>' +
            '<input type="text" id="dev-obs" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:6px;"></div>' +
            '</div>' +
            productosHtml +
            '<div style="display:flex;gap:12px;justify-content:flex-end;margin-top:20px">' +
            '<button onclick="cerrarModalCrearDev()" class="btn-action">Cancelar</button>' +
            '<button onclick="confirmarCrearDev(' + nsId + ')" class="btn-action success">Enviar Devolución</button>' +
            '</div></div></div>';

        document.body.insertAdjacentHTML('beforeend', modalHtml);
    } catch (error) {
        alert('Error: ' + error.message);
    }
}

async function confirmarCrearDev(nsId) {
    try {
        var rows = document.querySelectorAll('#tabla-dev-productos tbody tr');
        var items = Array.from(rows).map(row => ({
            producto_id: parseInt(row.querySelector('.dev-producto-id').value),
            producto_nombre: row.querySelector('.dev-producto-nombre').value,
            cantidad_devuelta: parseFloat(row.querySelector('.dev-cant-devolver').value) || 0,
            unidad: row.cells[3].textContent
        })).filter(it => it.cantidad_devuelta > 0);

        if (items.length === 0) {
            alert('Debe devolver al menos un producto');
            return;
        }

        var body = {
            motivo_general: document.getElementById('dev-motivo').value,
            observaciones: document.getElementById('dev-obs').value,
            items: items
        };

        var response = await fetch('/api/devoluciones/desde-ns/' + nsId, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });

        if (response.ok) {
            cerrarModalCrearDev();
            alert('Devolución registrada exitosamente');
            navigateTo('dev-nueva');
        } else {
            alert('Error al registrar devolución');
        }
    } catch (e) {
        alert('Error: ' + e.message);
    }
}

function cerrarModalCrearDev() {
    var modal = document.getElementById('modal-crear-dev');
    if (modal) modal.remove();
}

async function generateInventarioView(soloConsulta = false) {
    let productos = [];
    try {
        const response = await fetch('/api/inventario/productos');
        const data = await response.json();
        productos = data.data || [];
    } catch (e) {
        console.error('Error:', e);
    }

    const titulo = soloConsulta ? 'Consultar Inventario' : 'Gestión de Inventario';

    // Cálculos de KPIs (solo para consulta)
    let totalValuation = 0;
    let totalLiters = 0;
    let lowStockCount = 0;

    productos.forEach(p => {
        const stockActual = parseFloat(p.stock_actual || 0);
        const precioUnitario = parseFloat(p.precio_unitario || 0);
        totalValuation += stockActual * precioUnitario;
        totalLiters += stockActual;
        if (p.stockBajo) {
            lowStockCount++;
        }
    });

    let tableHtml = '';

    if (productos.length > 0) {
        if (soloConsulta) {
            // Helpers locales de formateo
            const getCategoryBadge = (cat) => {
                if (!cat) return '-';
                const cleanCat = cat.trim();
                const normal = cleanCat.toLowerCase();
                let badgeClass = 'badge-otro';
                if (normal.includes('herbicida')) badgeClass = 'badge-herbicida';
                else if (normal.includes('insecticida')) badgeClass = 'badge-insecticida';
                else if (normal.includes('fungicida')) badgeClass = 'badge-fungicida';
                else if (normal.includes('fertilizante')) badgeClass = 'badge-fertilizante';
                else if (normal.includes('semilla')) badgeClass = 'badge-semilla';
                else if (normal.includes('coadyuvante')) badgeClass = 'badge-coadyuvante';
                return `<span class="badge-premium ${badgeClass}">${cleanCat}</span>`;
            };

            const getChips = (str, isVencimiento = false) => {
                if (!str || str === '-') return '-';
                const items = str.split(', ');
                return `
                    <div class="chip-container">
                        ${items.map(item => `<span class="chip-premium ${isVencimiento ? 'chip-vencimiento' : ''}">${item}</span>`).join('')}
                    </div>
                `;
            };

            tableHtml = `
                <style>
                    .premium-table-wrapper {
                        overflow-x: auto;
                        border-radius: 8px;
                        border: 1px solid #e2e8f0;
                    }
                    .premium-table {
                        width: 100%;
                        border-collapse: separate;
                        border-spacing: 0;
                        margin: 0;
                        font-size: 0.85rem;
                        font-family: inherit;
                    }
                    .premium-table th {
                        background: #f8fafc;
                        color: #475569;
                        font-weight: 600;
                        text-transform: uppercase;
                        font-size: 0.75rem;
                        letter-spacing: 0.05em;
                        padding: 14px 16px;
                        border-bottom: 2px solid #e2e8f0;
                        white-space: nowrap;
                    }
                    .premium-table td {
                        padding: 12px 16px;
                        border-bottom: 1px solid #e2e8f0;
                        color: #334155;
                        vertical-align: middle;
                        white-space: nowrap;
                    }
                    .premium-table tbody tr {
                        transition: background-color 0.15s ease;
                    }
                    .premium-table tbody tr:nth-child(even) {
                        background-color: #f8fafc;
                    }
                    .premium-table tbody tr:hover {
                        background-color: #f0fdf4 !important; /* Soft green highlight */
                    }
                    .badge-premium {
                        display: inline-flex;
                        align-items: center;
                        padding: 4px 10px;
                        border-radius: 20px;
                        font-size: 0.72rem;
                        font-weight: 600;
                        line-height: 1;
                        text-transform: uppercase;
                        letter-spacing: 0.3px;
                    }
                    .badge-herbicida { background-color: #dcfce7; color: #166534; border: 1px solid #bbf7d0; }
                    .badge-insecticida { background-color: #fee2e2; color: #991b1b; border: 1px solid #fecaca; }
                    .badge-fungicida { background-color: #dbeafe; color: #1e40af; border: 1px solid #bfdbfe; }
                    .badge-fertilizante { background-color: #fef9c3; color: #854d0e; border: 1px solid #fef08a; }
                    .badge-semilla { background-color: #f3e8ff; color: #6b21a8; border: 1px solid #e9d5ff; }
                    .badge-coadyuvante { background-color: #e0f2fe; color: #075985; border: 1px solid #bae6fd; }
                    .badge-otro { background-color: #f1f5f9; color: #334155; border: 1px solid #e2e8f0; }

                    .chip-container {
                        display: flex;
                        gap: 4px;
                        flex-wrap: wrap;
                    }
                    .chip-premium {
                        background-color: #f1f5f9;
                        color: #334155;
                        padding: 2px 6px;
                        border-radius: 4px;
                        font-family: Consolas, Monaco, monospace;
                        font-size: 0.75rem;
                        font-weight: 600;
                        border: 1px solid #e2e8f0;
                    }
                    .chip-vencimiento {
                        background-color: #fffbeb;
                        color: #b45309;
                        border: 1px solid #fde68a;
                    }
                    .metrics-grid {
                        display: grid;
                        grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
                        gap: 20px;
                        margin-bottom: 24px;
                    }
                    .metric-card {
                        background: white;
                        border-radius: 12px;
                        padding: 20px;
                        border: 1px solid var(--border-color);
                        box-shadow: 0 1px 3px rgba(0,0,0,0.05);
                        display: flex;
                        align-items: center;
                        gap: 16px;
                        transition: transform 0.2s, box-shadow 0.2s;
                    }
                    .metric-card:hover {
                        transform: translateY(-2px);
                        box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
                    }
                    .metric-icon-box {
                        width: 48px;
                        height: 48px;
                        border-radius: 50%;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-size: 1.3rem;
                    }
                </style>
                <div class="premium-table-wrapper">
                    <table class="premium-table" id="tabla-productos">
                        <thead>
                            <tr>
                                <th>Nombre Comercial</th>
                                <th>Ingrediente Activo</th>
                                <th>Concentración Gr i.a/Lt o Kg</th>
                                <th style="text-align: center;">Med.</th>
                                <th>Formulación</th>
                                <th>Segmentos (Categoría)</th>
                                <th>Casa Comercial</th>
                                <th>Origen</th>
                                <th style="text-align: right;">Stock</th>
                                <th style="text-align: right;">Precio Kg/Lt</th>
                                <th style="text-align: right;">Precio Total</th>
                                <th>Envase (Lt o Kg)</th>
                                <th>Cantidad del envase</th>
                                <th>Fecha de Vencimiento</th>
                                <th>Dosis Recomendada</th>
                                <th>Área</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${productos.map(p => {
                                const envasesStr = p.lotes_envases ? p.lotes_envases.split(', ').map(v => parseFloat(v)).join(', ') : '-';
                                const cantidadesStr = p.lotes_cantidades ? p.lotes_cantidades.split(', ').map(v => parseFloat(v)).join(', ') : '-';
                                const vencimientosStr = p.lotes_vencimientos || '-';
                                const precioUnitario = parseFloat(p.precio_unitario || 0);
                                const stockActual = parseFloat(p.stock_actual || 0);
                                const precioTotal = stockActual * precioUnitario;

                                return `
                                    <tr>
                                        <td><strong>${p.nombre_comercial}</strong></td>
                                        <td>${p.ingrediente_activo || '-'}</td>
                                        <td>${p.concentracion || '-'}</td>
                                        <td style="text-align: center;"><span style="font-weight:600; color: #475569;">${p.unidad || '-'}</span></td>
                                        <td>${p.formulacion || '-'}</td>
                                        <td>${getCategoryBadge(p.categoria)}</td>
                                        <td>${p.casa_comercial || '-'}</td>
                                        <td>${p.origen || '-'}</td>
                                        <td style="text-align: right; font-weight: 700; color: ${p.stockBajo ? '#ef4444' : '#0f172a'};">
                                            ${p.stockBajo ? `<i class="fas fa-exclamation-triangle" style="margin-right: 4px;"></i>` : ''}${stockActual}
                                        </td>
                                        <td style="text-align: right; font-family: monospace; font-weight: 600;">$ ${precioUnitario.toFixed(2)}</td>
                                        <td style="text-align: right; font-family: monospace; font-weight: 700; color: #166534;">$ ${precioTotal.toFixed(2)}</td>
                                        <td>${getChips(envasesStr)}</td>
                                        <td>${getChips(cantidadesStr)}</td>
                                        <td>${getChips(vencimientosStr, true)}</td>
                                        <td>${p.dosis_recomendada || '-'}</td>
                                        <td>${p.area_aplicacion || '-'}</td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        } else {
            tableHtml = `
                <div style="overflow-x: auto;">
                    <table class="data-table" id="tabla-productos">
                        <thead>
                            <tr>
                                <th>Código</th>
                                <th>Nombre</th>
                                <th>Categoría</th>
                                <th>Stock</th>
                                <th>Unidad</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${productos.map(p => `
                                <tr>
                                    <td>${p.codigo || '-'}</td>
                                    <td><strong>${p.nombre}</strong></td>
                                    <td>${p.categoria}</td>
                                    <td class="${p.stockBajo ? 'text-danger' : ''}">${p.stockActual || p.stock_actual || 0}</td>
                                    <td>${p.unidad}</td>
                                    <td>
                                        <button class="btn-action info" onclick="editarProducto(${p.id})"><i class="fas fa-edit"></i></button>
                                        <button class="btn-action success" onclick="ingresarStock(${p.id})"><i class="fas fa-plus"></i></button>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        }
    } else {
        tableHtml = `
            <div class="empty-state">
                <i class="fas fa-box-open"></i>
                <h3>Sin productos</h3>
                <p>No hay productos registrados en el inventario.</p>
            </div>
        `;
    }

    const metricsHtml = soloConsulta && productos.length > 0 ? `
        <div class="metrics-grid">
            <div class="metric-card">
                <div class="metric-icon-box" style="background: #ecfdf5; color: #059669;">
                    <i class="fas fa-wallet"></i>
                </div>
                <div>
                    <span style="font-size: 0.75rem; color: #64748b; font-weight: 600; display: block; text-transform: uppercase; letter-spacing: 0.5px;">Valorización Inventario</span>
                    <span style="font-size: 1.35rem; font-weight: 700; color: #0f172a; font-family: monospace;">$ ${totalValuation.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
            </div>
            <div class="metric-card">
                <div class="metric-icon-box" style="background: #eff6ff; color: #3b82f6;">
                    <i class="fas fa-cubes"></i>
                </div>
                <div>
                    <span style="font-size: 0.75rem; color: #64748b; font-weight: 600; display: block; text-transform: uppercase; letter-spacing: 0.5px;">Volumen Físico Total</span>
                    <span style="font-size: 1.35rem; font-weight: 700; color: #0f172a;">${totalLiters.toLocaleString('en-US', { maximumFractionDigits: 2 })} <span style="font-size: 0.85rem; font-weight: 500; color: #64748b;">Unidades</span></span>
                </div>
            </div>
            <div class="metric-card">
                <div class="metric-icon-box" style="background: #fef2f2; color: #ef4444;">
                    <i class="fas fa-exclamation-triangle"></i>
                </div>
                <div>
                    <span style="font-size: 0.75rem; color: #64748b; font-weight: 600; display: block; text-transform: uppercase; letter-spacing: 0.5px;">Productos Stock Bajo</span>
                    <span style="font-size: 1.35rem; font-weight: 700; color: #ef4444;">${lowStockCount} <span style="font-size: 0.85rem; font-weight: 500; color: #ef4444;">Alertas</span></span>
                </div>
            </div>
        </div>
    ` : '';

    return `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <h2>${titulo}</h2>
            </div>
            <div class="header-actions" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                <label style="display:flex;align-items:center;gap:6px;font-size:0.85rem;color:#475569;cursor:pointer;">
                    <input type="checkbox" id="inv-pdf-solo-stock"> Solo con stock
                </label>
                <button class="btn-action primary" onclick="descargarInventarioPdf()" title="Foto del inventario actual en PDF">
                    <i class="fas fa-file-pdf"></i> Descargar PDF
                </button>
                ${!soloConsulta ? `<button class="btn-action success" onclick="nuevoProducto()"><i class="fas fa-plus"></i> Nuevo Producto</button>` : ''}
            </div>
        </div>
        <div class="app-content">
            ${metricsHtml}
            <div class="data-table-container">
                <div class="data-table-header">
                    <span class="data-table-title"><i class="fas fa-boxes"></i> Productos (${productos.length})</span>
                    <input type="text" placeholder="Buscar producto..." style="padding: 8px 15px; border: 1px solid #ddd; border-radius: 6px; width: 250px;" onkeyup="filtrarProductos(this.value)">
                </div>
                ${tableHtml}
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════════════════════
// ACCIONES
// ═══════════════════════════════════════════════════════════════════════════════

async function aprobarOA(id) {
    const oa = await _confDatos('/api/ordenes/' + id);
    const conf = await confirmarProceso({
        doc: 'OA', titulo: 'Aprobar orden de aplicación', numero: oa && oa.numero_orden,
        datos: oa ? [['Técnico', oa.tecnico], ['Cultivo', oa.cultivo], ['Área', (oa.area_total || 0) + ' ha'], ['Ejecuta', oa.auxiliar_nombre || oa.tecnico]] : [],
        tabla: oa && oa.productos ? { cab: ['Producto', 'Dosis', 'Cantidad'], filas: oa.productos.map(p => [p.nombre, _confNum(p.dosis), _confNum(p.cantidad_total) + ' ' + (p.unidad || '')]) } : null,
        efecto: 'Al aprobarla queda lista para que bodega emita la Nota de Salida.',
        boton: 'Aprobar orden'
    });
    if (!conf) return;

    try {
        const response = await fetch(`/api/ordenes/${id}/aprobar`, { method: 'POST' });
        const data = await response.json();

        if (data.success) {
            alert('Orden aprobada exitosamente');
            loadBadges();
            navigateTo('aprobar-oa');
        } else {
            alert('Error: ' + (data.error || 'No se pudo aprobar'));
        }
    } catch (error) {
        alert('Error al aprobar: ' + error.message);
    }
}

async function rechazarOA(id) {
    // Modal de rechazo con textarea para observaciones detalladas
    var modalHtml = '<div id="modal-rechazo-oa" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center">' +
        '<div style="background:white;border-radius:12px;padding:24px;max-width:500px;width:95%;box-shadow:0 8px 32px rgba(0,0,0,0.3)">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">' +
        '<h3 style="margin:0;color:#c62828"><i class="fas fa-times-circle"></i> Rechazar Orden</h3>' +
        '<button onclick="document.getElementById(\'modal-rechazo-oa\').remove()" style="background:none;border:none;font-size:24px;cursor:pointer">&times;</button>' +
        '</div>' +
        '<p style="color:#666;margin-bottom:12px">Estas observaciones seran visibles para el tecnico para que pueda corregir y reenviar la orden.</p>' +
        '<label style="display:block;font-weight:600;margin-bottom:6px">Observaciones del rechazo *</label>' +
        '<textarea id="motivo-rechazo-texto" rows="5" style="width:100%;padding:12px;border:1px solid #ddd;border-radius:8px;font-size:14px;resize:vertical;box-sizing:border-box" placeholder="Detalle el motivo del rechazo: productos incorrectos, cantidades excesivas, lotes no autorizados, etc."></textarea>' +
        '<p id="motivo-rechazo-contador" style="text-align:right;font-size:12px;color:#999;margin:4px 0 16px">0 / 10 caracteres minimo</p>' +
        '<div style="display:flex;gap:10px;justify-content:flex-end">' +
        '<button onclick="document.getElementById(\'modal-rechazo-oa\').remove()" style="padding:10px 20px;border:1px solid #ddd;background:#f5f5f5;border-radius:6px;cursor:pointer">Cancelar</button>' +
        '<button id="btn-confirmar-rechazo" onclick="confirmarRechazoOA(' + id + ')" style="padding:10px 20px;border:none;background:#c62828;color:white;border-radius:6px;cursor:pointer;opacity:0.5" disabled><i class="fas fa-times"></i> Confirmar Rechazo</button>' +
        '</div>' +
        '</div></div>';

    document.body.insertAdjacentHTML('beforeend', modalHtml);

    var textarea = document.getElementById('motivo-rechazo-texto');
    var contador = document.getElementById('motivo-rechazo-contador');
    var btnConfirmar = document.getElementById('btn-confirmar-rechazo');
    textarea.focus();
    textarea.addEventListener('input', function () {
        var len = textarea.value.trim().length;
        contador.textContent = len + ' / 10 caracteres minimo';
        if (len >= 10) {
            contador.style.color = '#2e7d32';
            btnConfirmar.disabled = false;
            btnConfirmar.style.opacity = '1';
        } else {
            contador.style.color = '#999';
            btnConfirmar.disabled = true;
            btnConfirmar.style.opacity = '0.5';
        }
    });
}

async function confirmarRechazoOA(id) {
    var motivo = document.getElementById('motivo-rechazo-texto').value.trim();
    if (motivo.length < 10) return;

    var btn = document.getElementById('btn-confirmar-rechazo');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Rechazando...';

    try {
        const response = await fetch('/api/ordenes/' + id + '/rechazar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ motivo: motivo })
        });
        const data = await response.json();

        document.getElementById('modal-rechazo-oa').remove();

        if (data.success) {
            alert('Orden rechazada. Las observaciones fueron registradas.');
            loadBadges();
            navigateTo('aprobar-oa');
        } else {
            alert('Error: ' + (data.error || 'No se pudo rechazar'));
        }
    } catch (error) {
        alert('Error al rechazar: ' + error.message);
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-times"></i> Confirmar Rechazo';
    }
}

async function verDetalleOA(id) {
    try {
        const response = await fetch('/api/ordenes/' + id);
        if (!response.ok) throw new Error('No se pudo cargar la orden');
        const orden = await response.json();
        var o = orden.data || orden;

        var productosHtml = '';
        if (o.productos && o.productos.length > 0) {
            productosHtml = '<table class="data-table" style="margin-top:10px"><thead><tr>' +
                '<th>Producto</th><th>Ingrediente Activo</th><th>Dosis</th><th>Unidad</th><th>Cantidad Total</th>' +
                '</tr></thead><tbody>';
            for (var i = 0; i < o.productos.length; i++) {
                var p = o.productos[i];
                productosHtml += '<tr>' +
                    '<td>' + (p.nombre || '') + '</td>' +
                    '<td>' + (p.ingrediente_activo || p.ingredienteActivo || '') + '</td>' +
                    '<td>' + (p.dosis || 0) + '</td>' +
                    '<td>' + (p.unidad || 'L') + '</td>' +
                    '<td>' + (p.cantidad_total || p.cantidadTotal || 0) + '</td>' +
                    '</tr>';
            }
            productosHtml += '</tbody></table>';
        } else {
            productosHtml = '<p style="color:#888">Sin productos registrados</p>';
        }

        var lotesHtml = '';
        if (o.lotes && o.lotes.length > 0) {
            lotesHtml = o.lotes.map(function (l) {
                return '<span class="badge" style="background:#e3f2fd;color:#1565c0;margin:2px;padding:4px 8px;border-radius:4px">' +
                    (l.lote || l.nombre || l) + ' (' + (l.hectareas || l.area || '?') + ' ha)</span>';
            }).join(' ');
        } else {
            lotesHtml = '<span style="color:#888">Sin lotes</span>';
        }

        // Bloque de observaciones de rechazo (visible solo si fue rechazada)
        var rechazoHtml = '';
        if (o.estado === 'rechazada' && (o.motivo_rechazo || o.motivoRechazo)) {
            rechazoHtml = '<div style="background:#ffebee;border:1px solid #ef9a9a;border-left:4px solid #c62828;border-radius:8px;padding:14px;margin-bottom:16px">' +
                '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">' +
                '<i class="fas fa-exclamation-triangle" style="color:#c62828"></i>' +
                '<strong style="color:#c62828">Observaciones de Ricardo (Rechazo)</strong>' +
                '</div>' +
                '<p style="margin:0;color:#333;white-space:pre-wrap">' + (o.motivo_rechazo || o.motivoRechazo) + '</p>' +
                '</div>';
        }

        // Boton de reenviar (visible solo para tecnico con orden rechazada)
        var accionesHtml = '';
        if (o.estado === 'rechazada' && currentUser && ['tecnico_agronomo','tecnico','encargado_agronomo'].includes(currentUser.rol)) {
            accionesHtml = '<div style="border-top:1px solid #eee;padding-top:16px;margin-top:16px;display:flex;gap:10px;justify-content:flex-end">' +
                '<button onclick="cerrarModalDetalleOA(); window.location.href=\'/orden/nueva?editar=' + o.id + '\'" class="btn-action" style="padding:10px 20px;border:1px solid #1a472a;background:white;color:#1a472a;border-radius:6px;cursor:pointer"><i class="fas fa-edit"></i> Editar y Corregir</button>' +
                '<button onclick="cerrarModalDetalleOA(); reenviarOA(' + o.id + ')" class="btn-action" style="padding:10px 20px;border:none;background:#1a472a;color:white;border-radius:6px;cursor:pointer"><i class="fas fa-paper-plane"></i> Reenviar sin cambios</button>' +
                '</div>';
        }

        var modalHtml = '<div id="modal-detalle-oa" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center">' +
            '<div style="background:white;border-radius:12px;padding:24px;max-width:700px;width:95%;max-height:85vh;overflow-y:auto;box-shadow:0 8px 32px rgba(0,0,0,0.3)">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">' +
            '<h3 style="margin:0"><i class="fas fa-clipboard-list"></i> Orden ' + (o.numero_orden || o.numeroOrden) + '</h3>' +
            '<button onclick="cerrarModalDetalleOA()" style="background:none;border:none;font-size:24px;cursor:pointer">&times;</button>' +
            '</div>' +
            rechazoHtml +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px">' +
            '<div><strong>Estado:</strong> <span class="badge badge-' + (o.estado || 'pendiente') + '">' + (o.estado || '').toUpperCase() + '</span></div>' +
            '<div><strong>Fecha:</strong> ' + (o.fecha_orden || o.fechaOrden || 'N/A') + '</div>' +
            '<div><strong>Tecnico:</strong> ' + (o.tecnico || 'N/A') + '</div>' +
            '<div><strong>Cultivo:</strong> ' + (o.cultivo || 'N/A') + ' - ' + (o.variedad || '') + '</div>' +
            '<div><strong>Campania:</strong> ' + (o.campania || 'N/A') + '</div>' +
            '<div><strong>Area Total:</strong> ' + (o.area_total || o.areaTotal || 0) + ' ha</div>' +
            '<div><strong>Turno:</strong> ' + (o.turno_recomendado || o.turnoRecomendado || 'N/A') + '</div>' +
            '<div><strong>Propiedad:</strong> ' + (o.propiedad || 'N/A') + '</div>' +
            '</div>' +
            '<div style="margin-bottom:12px"><strong>Lotes:</strong> ' + lotesHtml + '</div>' +
            '<h4 style="margin:12px 0 8px"><i class="fas fa-flask"></i> Productos</h4>' +
            productosHtml +
            accionesHtml +
            '</div></div>';

        document.body.insertAdjacentHTML('beforeend', modalHtml);
    } catch (error) {
        alert('Error al cargar detalle: ' + error.message);
    }
}

function cerrarModalDetalleOA() {
    var modal = document.getElementById('modal-detalle-oa');
    if (modal) modal.remove();
}

async function reenviarOA(id) {
    const oa = await _confDatos('/api/ordenes/' + id);
    const conf = await confirmarProceso({
        doc: 'OA', titulo: 'Reemitir orden de aplicación', numero: oa && oa.numero_orden,
        datos: oa ? [['Técnico', oa.tecnico], ['Área', (oa.area_total || 0) + ' ha']] : [],
        efecto: 'La orden vuelve a quedar aprobada y lista para despacho.',
        boton: 'Reemitir'
    });
    if (!conf) return;
    try {
        const response = await fetch('/api/ordenes/' + id + '/enviar', { method: 'POST' });
        const data = await response.json();
        if (data.success) {
            alert('Orden emitida.');
            loadBadges();
            navigateTo('orden-lista');
        } else {
            alert('Error: ' + (data.error || 'No se pudo reenviar'));
        }
    } catch (error) {
        alert('Error al reenviar: ' + error.message);
    }
}

/**
 * "Despachar": abre la Nota de Salida de la orden en su propia vista (ns-nueva),
 * con espacio para la tabla de stock y el cambio de casa comercial.
 */
function crearNS(ordenId) {
    try {
        sessionStorage.setItem('nsOrdenId', String(ordenId));
        if (currentView && currentView !== 'ns-nueva') sessionStorage.setItem('nsVolverA', currentView);
    } catch (_) { /* sin sessionStorage: se elige la orden en la vista */ }
    navigateTo('ns-nueva');
}

function _nsVolver() {
    var destino = 'pendientes-mayerly';
    try {
        destino = sessionStorage.getItem('nsVolverA') || destino;
        sessionStorage.removeItem('nsVolverA');
        sessionStorage.removeItem('nsOrdenId');
    } catch (_) { }
    navigateTo(destino);
}

function _nsMensajeVista(container, icono, titulo, texto) {
    container.innerHTML = '<div class="app-header"><div class="header-title">' +
        '<button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>' +
        '<h2><i class="fas fa-truck"></i> Nota de Salida</h2></div></div>' +
        '<div class="app-content"><div class="empty-state"><i class="fas ' + icono + '"></i><h3>' + titulo + '</h3><p>' + texto + '</p>' +
        '<button class="btn-secondary" onclick="_nsVolver()" style="margin-top:12px"><i class="fas fa-arrow-left"></i> Volver</button></div></div>';
}

async function _nsRenderDespacho(ordenId, container) {
    try {
        // Cargar datos de la OA
        var response = await fetch('/api/ordenes/' + ordenId);
        if (!response.ok) throw new Error('No se pudo cargar la orden');
        var orden = await response.json();
        var o = orden.data || orden;

        if (o.estado !== 'aprobada') {
            _nsMensajeVista(container, 'fa-ban', 'Esta orden no se puede despachar', 'Solo se despachan órdenes aprobadas. Estado actual: ' + _nsEsc(o.estado) + '.');
            return;
        }

        // Verificar si ya existe una NS para esta orden
        var nsCheck = await fetch('/api/notas-salida/por-orden/' + ordenId);
        if (nsCheck.ok) {
            var nsData = await nsCheck.json();
            if (nsData.data && nsData.data.length > 0) {
                _nsMensajeVista(container, 'fa-check-circle', 'Ya tiene Nota de Salida',
                    'La orden ' + _nsEsc(o.numero_orden) + ' ya se despachó con la ' + _nsEsc(nsData.data[0].numero_ns || nsData.data[0].numeroNS) + '.');
                return;
            }
        }

        // Verificar stock disponible en inventario
        var stockInfo = null;
        try {
            var stockResp = await fetch('/api/notas-salida/verificar-stock/' + ordenId);
            if (stockResp.ok) {
                var stockData = await stockResp.json();
                if (stockData.success) stockInfo = stockData.data;
            }
        } catch (e) {
            console.warn('No se pudo verificar stock:', e);
        }

        // Generar tabla de productos con info de stock
        var productosHtml = '';
        var items = [];
        var warningsHtml = '';

        if (stockInfo && stockInfo.productos && stockInfo.productos.length > 0) {
            // Cada producto con su stock; si no alcanza, se puede completar o
            // reemplazar con otro de otra casa comercial (ver _nsRenderTabla)
            for (var i = 0; i < stockInfo.productos.length; i++) {
                var p = stockInfo.productos[i];
                var cantSolicitada = parseFloat(p.cantidad_solicitada || 0);
                var stockDisp = parseFloat(p.stock_disponible || 0);
                var maxDespachar = p.no_encontrado ? 0 : Math.min(cantSolicitada, stockDisp);
                items.push({
                    key: 'i' + i,
                    producto_nombre: p.producto_nombre || '',
                    producto_id: p.producto_id || null,
                    cantidad_solicitada: cantSolicitada,
                    cantidad_despachada: Math.round(maxDespachar * 1000) / 1000,
                    unidad: p.unidad || 'L',
                    observaciones: '',
                    dosis: p.dosis || 0,
                    stock: stockDisp,
                    noEncontrado: !!p.no_encontrado,
                    concentracion: p.concentracion || '',
                    casa: p.casa_comercial || '',
                    ingrediente: p.ingrediente_activo_inventario || p.ingrediente_activo || ''
                });
            }
            productosHtml = '<div id="ns-tabla-cont"></div>';

            if (stockInfo.warnings && stockInfo.warnings.length > 0) {
                warningsHtml = '<div style="background:#fff3e0;border:1px solid #ffb74d;border-left:4px solid #e65100;border-radius:8px;padding:12px;margin-bottom:16px">' +
                    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">' +
                    '<i class="fas fa-exclamation-triangle" style="color:#e65100"></i>' +
                    '<strong style="color:#e65100">Advertencias de Stock</strong>' +
                    '</div>' +
                    '<ul style="margin:0;padding-left:20px;color:#333">';
                for (var w = 0; w < stockInfo.warnings.length; w++) {
                    warningsHtml += '<li>' + stockInfo.warnings[w] + '</li>';
                }
                warningsHtml += '</ul></div>';
            }
        } else if (o.productos && o.productos.length > 0) {
            // Fallback: sin info de stock
            productosHtml = '<table class="data-table" style="margin-top:10px" id="tabla-ns-productos"><thead><tr>' +
                '<th>Producto</th><th>Dosis</th><th>Cant. Solicitada</th><th>Cant. a Despachar</th><th>Unidad</th><th>Nota de Despacho</th>' +
                '</tr></thead><tbody>';
            for (var i = 0; i < o.productos.length; i++) {
                var p = o.productos[i];
                var cantTotal = p.cantidad_total || p.cantidadTotal || 0;
                productosHtml += '<tr>' +
                    '<td>' + (p.nombre || '') + '</td>' +
                    '<td>' + (p.dosis || 0) + '</td>' +
                    '<td>' + cantTotal + '</td>' +
                    '<td><input type="number" class="ns-cant-despachar" data-index="' + i + '" value="' + cantTotal + '" min="0" step="0.01" style="width:100px;padding:4px 8px;border:1px solid #ddd;border-radius:4px"></td>' +
                    '<td>' + (p.unidad || 'L') + '</td>' +
                    '<td><input type="text" class="ns-nota-item" data-index="' + i + '" placeholder="Ej: Se despachó de lote B..." style="width:180px;padding:4px 8px;border:1px solid #ddd;border-radius:4px;font-size:0.85rem"></td>' +
                    '</tr>';
                items.push({
                    producto_nombre: p.nombre || '',
                    producto_id: p.producto_id || null,
                    cantidad_solicitada: cantTotal,
                    cantidad_despachada: cantTotal,
                    unidad: p.unidad || 'L',
                    observaciones: ''
                });
            }
            productosHtml += '</tbody></table>';
        } else {
            productosHtml = '<p style="color:#e53935">Esta orden no tiene productos registrados.</p>';
        }

        // Guardar items en variable global temporal
        window._nsItemsTemp = items;
        window._nsOrdenTemp = o;

        var paginaHtml = '<div class="app-header"><div class="header-title">' +
            '<button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>' +
            '<h2><i class="fas fa-truck"></i> Despachar · Nota de Salida</h2></div>' +
            '<div class="header-actions"><button class="btn-secondary" onclick="cerrarModalCrearNS()"><i class="fas fa-arrow-left"></i> Volver</button></div>' +
            '</div>' +
            '<div class="app-content"><div id="vista-crear-ns" style="background:white;border-radius:12px;padding:24px;box-shadow:0 1px 3px rgba(15,23,42,.08)">' +
            '<div style="background:#e3f2fd;padding:12px;border-radius:8px;margin-bottom:16px">' +
            '<strong>OA:</strong> ' + (o.numero_orden || o.numeroOrden) + ' | ' +
            '<strong>Tecnico:</strong> ' + (o.tecnico || 'N/A') + ' | ' +
            '<strong>Cultivo:</strong> ' + (o.cultivo || 'N/A') + ' | ' +
            '<strong>Area:</strong> ' + (o.area_total || o.areaTotal || 0) + ' ha' +
            '</div>' +
            warningsHtml +
            '<div style="margin-bottom:16px">' +
            '<label style="display:block;margin-bottom:4px;font-weight:600">Observaciones:</label>' +
            '<textarea id="ns-observaciones" rows="2" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:6px;resize:vertical" placeholder="Observaciones opcionales..."></textarea>' +
            '</div>' +
            '<h4 style="margin:8px 0"><i class="fas fa-boxes"></i> Productos a Despachar</h4>' +
            productosHtml +
            '<div style="display:flex;gap:12px;justify-content:flex-end;margin-top:20px;flex-wrap:wrap">' +
            '<button onclick="cerrarModalCrearNS()" class="btn-action" style="background:#e0e0e0;color:#333;padding:10px 24px;border:none;border-radius:6px;cursor:pointer">Cancelar</button>' +
            '<button id="btn-confirmar-ns" onclick="confirmarCrearNS(' + ordenId + ')" class="btn-action success" style="padding:10px 24px;border:none;border-radius:6px;cursor:pointer;background:#2e7d32;color:white"><i class="fas fa-check"></i> Confirmar Nota de Salida</button>' +
            '</div>' +
            '</div></div>';

        container.innerHTML = paginaHtml;
        if (document.getElementById('ns-tabla-cont')) _nsRenderTabla();
    } catch (error) {
        _nsMensajeVista(container, 'fa-exclamation-triangle', 'No se pudo preparar la Nota de Salida', _nsEsc(error.message));
    }
}

// ─── Nota de Salida: tabla con stock y reemplazo por otra casa comercial ─────
// Si un producto no alcanza, se elige otro con el mismo ingrediente activo:
//   Completar: sale lo que hay del original y el faltante del otro producto
//   Reemplazar: sale todo del otro producto
// El cambio queda escrito en la nota de despacho de cada renglón.

var _nsPanelAbierto = null;   // key del renglón con alternativas a la vista

function _nsEsc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}
function _nsNum(n) { return String(Math.round((parseFloat(n) || 0) * 10) / 10); }
function _nsItem(key) { return (window._nsItemsTemp || []).find(function (x) { return x.key === key; }); }
function _nsNormConc(c) { var t = String(c || '').toLowerCase().trim(); return /^(no especificad[ao]|n\/?a|)$/.test(t) ? '' : t.replace(/\s+/g, ''); }

function _nsRenderTabla() {
    var cont = document.getElementById('ns-tabla-cont');
    if (!cont) return;
    var items = window._nsItemsTemp || [];
    var html = '<div style="overflow-x:auto"><table class="data-table" style="margin-top:10px;width:100%" id="tabla-ns-stock"><thead><tr>' +
        '<th>Producto</th><th>Dosis</th><th>Solicitado</th><th>Stock</th><th>A despachar</th><th>Unidad</th><th>Nota de despacho</th>' +
        '</tr></thead><tbody>';
    items.forEach(function (it) {
        var falta = it.noEncontrado || it.stock < it.cantidad_solicitada - 0.0005;
        var cambiado = !!(it.original || it.completa);
        var stockTxt = it.noEncontrado
            ? '<span style="color:#e65100"><i class="fas fa-question-circle"></i> No encontrado</span>'
            : '<span style="color:' + (falta ? '#c62828' : '#2e7d32') + '"><i class="fas ' + (falta ? 'fa-exclamation-triangle' : 'fa-check-circle') + '"></i> ' + _nsNum(it.stock) + '</span>';
        var detalle = [it.casa, it.concentracion && _nsNormConc(it.concentracion) ? 'conc. ' + it.concentracion : ''].filter(Boolean).join(' · ');
        var marca = it.completa ? '<span class="ns-marca">completa a ' + _nsEsc(it.reemplaza) + '</span>'
            : (it.completadoCon ? '<span class="ns-marca">se completa con ' + _nsEsc(it.completadoCon) + '</span>'
            : (it.original ? '<span class="ns-marca">reemplaza a ' + _nsEsc(it.reemplaza) + '</span>' : ''));
        var avisoConc = it.concDistinta ? '<div class="ns-aviso-conc"><i class="fas fa-exclamation-circle"></i> Concentración distinta a ' + _nsEsc(it.reemplaza) + ': revise la cantidad con el técnico</div>' : '';
        var acciones = '';
        if (it.completa) {
            acciones = '';
        } else if (cambiado) {
            acciones = '<button type="button" class="ns-btn" onclick="nsDeshacerCambio(\'' + it.key + '\')"><i class="fas fa-undo"></i> Deshacer</button>';
        } else {
            acciones = '<button type="button" class="ns-btn ' + (falta ? 'ns-btn-alerta' : '') + '" onclick="nsVerAlternativas(\'' + it.key + '\')" title="Mismo ingrediente activo de otra casa comercial">' +
                '<i class="fas fa-exchange-alt"></i> Otra casa comercial</button>';
        }
        html += '<tr style="' + (falta && !cambiado ? 'background:#fff3e0' : (cambiado ? 'background:#f0fdf4' : '')) + '">' +
            '<td><strong>' + _nsEsc(it.producto_nombre) + '</strong>' + marca +
                (detalle ? '<div style="font-size:.75rem;color:#64748b">' + _nsEsc(detalle) + '</div>' : '') + avisoConc +
                (acciones ? '<div style="margin-top:5px">' + acciones + '</div>' : '') + '</td>' +
            '<td>' + _nsNum(it.dosis) + '</td>' +
            '<td>' + _nsNum(it.cantidad_solicitada) + '</td>' +
            '<td>' + stockTxt + '</td>' +
            '<td><input type="number" class="ns-cant-despachar" data-key="' + it.key + '" value="' + _nsNum(it.cantidad_despachada) + '" min="0" step="0.01" ' +
                'oninput="nsCampoItem(\'' + it.key + '\', \'cantidad_despachada\', this.value)" style="width:95px;padding:4px 8px;border:1px solid #ddd;border-radius:4px"></td>' +
            '<td>' + _nsEsc(it.unidad) + '</td>' +
            '<td><input type="text" class="ns-nota-item" data-key="' + it.key + '" value="' + _nsEsc(it.observaciones) + '" placeholder="Ej: Se despachó de lote B..." ' +
                'oninput="nsCampoItem(\'' + it.key + '\', \'observaciones\', this.value)" style="width:100%;min-width:150px;padding:4px 8px;border:1px solid #ddd;border-radius:4px;font-size:0.85rem"></td>' +
            '</tr>';
        if (_nsPanelAbierto === it.key) {
            html += '<tr class="ns-panel-fila"><td colspan="7"><div id="ns-panel-alternativas" class="ns-panel">Buscando productos con el mismo ingrediente activo…</div></td></tr>';
        }
    });
    html += '</tbody></table></div>' +
        '<style>' +
        '.ns-btn{border:1px solid #cbd5e1;background:#fff;border-radius:6px;padding:5px 10px;cursor:pointer;font-size:.8rem;color:#334155}' +
        '.ns-btn-alerta{border-color:#fb923c;color:#c2410c;background:#fff7ed;font-weight:600}' +
        '.ns-marca{display:inline-block;margin-left:6px;font-size:.72rem;background:#dcfce7;color:#166534;padding:1px 8px;border-radius:99px}' +
        '.ns-aviso-conc{font-size:.75rem;color:#92400e;background:#fef3c7;padding:2px 6px;border-radius:4px;margin-top:3px}' +
        '.ns-panel{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px 12px}' +
        '.ns-alt{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:7px 0;border-bottom:1px dashed #e2e8f0;font-size:.85rem}' +
        '.ns-alt:last-child{border-bottom:none}.ns-alt-info{flex:1;min-width:240px}.ns-alt-info small{color:#64748b}' +
        '.ns-sub{font-size:.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#64748b;margin:8px 0 2px}' +
        '</style>';
    cont.innerHTML = html;
    if (_nsPanelAbierto) _nsCargarAlternativas(_nsPanelAbierto, '');
}

function nsCampoItem(key, campo, valor) {
    var it = _nsItem(key);
    if (it) it[campo] = campo === 'cantidad_despachada' ? (parseFloat(valor) || 0) : valor;
}

function nsVerAlternativas(key) {
    _nsPanelAbierto = _nsPanelAbierto === key ? null : key;
    _nsRenderTabla();
}

async function _nsCargarAlternativas(key, q) {
    var it = _nsItem(key);
    var panel = document.getElementById('ns-panel-alternativas');
    if (!it || !panel) return;
    var data = { mismoIngrediente: [], comparte: [], resultados: [] };
    try {
        var res = await fetch('/api/notas-salida/alternativas?producto_id=' + encodeURIComponent(it.producto_id || '') + '&q=' + encodeURIComponent(q || ''));
        var json = await res.json();
        if (json.success) data = json.data;
    } catch (e) { /* sin conexión: se muestra vacío */ }
    if (_nsPanelAbierto !== key) return;
    var faltante = Math.max(0, it.cantidad_solicitada - Math.min(it.stock, it.cantidad_solicitada));
    var puedeCompletar = !it.noEncontrado && it.stock > 0 && faltante > 0.0005;
    var linea = function (a) {
        return '<div class="ns-alt"><div class="ns-alt-info"><strong>' + _nsEsc(a.nombre) + '</strong> · ' + _nsEsc(a.casa_comercial || 'sin casa comercial') +
            '<br><small>' + _nsEsc(a.ingrediente_activo || '—') + (a.concentracion && _nsNormConc(a.concentracion) ? ' · conc. ' + _nsEsc(a.concentracion) : '') +
            (a.segmento ? ' · ' + _nsEsc(a.segmento) : '') + '</small></div>' +
            '<span style="font-family:monospace;color:#166534">stock ' + _nsNum(a.stock) + ' ' + _nsEsc(a.unidad || '') + '</span>' +
            (puedeCompletar ? '<button type="button" class="ns-btn" onclick="nsUsarAlternativa(\'' + key + '\', ' + a.id + ', \'completar\')">Completar faltante (' + _nsNum(Math.min(faltante, a.stock)) + ')</button>' : '') +
            '<button type="button" class="ns-btn ns-btn-alerta" onclick="nsUsarAlternativa(\'' + key + '\', ' + a.id + ', \'reemplazar\')">Reemplazar' + (puedeCompletar ? ' todo' : '') + '</button></div>';
    };
    window._nsAlternativas = [].concat(data.mismoIngrediente || [], data.comparte || [], data.resultados || []);
    var html = '<div style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap">' +
        '<strong>Otra casa comercial para ' + _nsEsc(it.producto_nombre) + '</strong>' +
        '<span style="font-size:.8rem;color:#64748b">Se pide ' + _nsNum(it.cantidad_solicitada) + ', hay ' + _nsNum(it.stock) + (faltante > 0 ? ' — faltan ' + _nsNum(faltante) : '') + '</span></div>';
    html += '<div class="ns-sub">Mismo ingrediente activo' + (it.ingrediente ? ' (' + _nsEsc(it.ingrediente) + ')' : '') + '</div>' +
        ((data.mismoIngrediente || []).length ? data.mismoIngrediente.map(linea).join('') : '<div style="font-size:.82rem;color:#94a3b8">Ninguno con stock.</div>');
    if ((data.comparte || []).length) {
        html += '<div class="ns-sub">Comparten algún ingrediente — consultar con el técnico</div>' + data.comparte.map(linea).join('');
    }
    html += '<div class="ns-sub">Buscar otro producto</div>' +
        '<input type="text" id="ns-buscar-alt" value="' + _nsEsc(q || '') + '" placeholder="Nombre, casa comercial o ingrediente…" ' +
        'onkeydown="if(event.key===\'Enter\'){event.preventDefault();_nsCargarAlternativas(\'' + key + '\', this.value)}" ' +
        'style="width:100%;max-width:360px;padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px">' +
        ' <button type="button" class="ns-btn" onclick="_nsCargarAlternativas(\'' + key + '\', document.getElementById(\'ns-buscar-alt\').value)"><i class="fas fa-search"></i> Buscar</button>' +
        ((data.resultados || []).length ? data.resultados.map(linea).join('') : (q ? '<div style="font-size:.82rem;color:#94a3b8;margin-top:6px">Sin resultados con stock.</div>' : ''));
    panel.innerHTML = html;
    if (q) { var b = document.getElementById('ns-buscar-alt'); if (b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); } }
}

function nsUsarAlternativa(key, altId, modo) {
    var items = window._nsItemsTemp || [];
    var it = _nsItem(key);
    var alt = (window._nsAlternativas || []).find(function (a) { return a.id === altId; });
    if (!it || !alt) return;
    var concDistinta = !!(_nsNormConc(it.concentracion) && _nsNormConc(alt.concentracion) && _nsNormConc(it.concentracion) !== _nsNormConc(alt.concentracion));
    it.original = JSON.parse(JSON.stringify(it));
    var nombreOriginal = it.producto_nombre;
    if (modo === 'completar') {
        var cubre = Math.min(it.stock, it.cantidad_solicitada);
        var faltante = Math.round((it.cantidad_solicitada - cubre) * 1000) / 1000;
        it.cantidad_solicitada = Math.round(cubre * 1000) / 1000;
        it.cantidad_despachada = it.cantidad_solicitada;
        it.reemplaza = alt.nombre;
        it.observaciones = ('Se completa con ' + alt.nombre + ' (' + (alt.casa_comercial || 'otra casa comercial') + ') por stock insuficiente. ' + (it.observaciones || '')).trim();
        var idx = items.indexOf(it);
        items.splice(idx + 1, 0, {
            key: it.key + 'c', completa: it.key, reemplaza: nombreOriginal,
            producto_nombre: alt.nombre, producto_id: alt.id,
            cantidad_solicitada: faltante, cantidad_despachada: Math.min(faltante, alt.stock),
            unidad: alt.unidad || it.unidad, dosis: it.dosis, stock: alt.stock,
            concentracion: alt.concentracion || '', casa: alt.casa_comercial || '', ingrediente: alt.ingrediente_activo || '',
            concDistinta: concDistinta,
            observaciones: 'Completa a ' + nombreOriginal + ' (sin stock suficiente).'
        });
        it.reemplaza = '';   // el original no cambia de producto
        it.completadoCon = alt.nombre;
    } else {
        it.producto_nombre = alt.nombre;
        it.producto_id = alt.id;
        it.unidad = alt.unidad || it.unidad;
        it.stock = alt.stock;
        it.noEncontrado = false;
        it.concentracion = alt.concentracion || '';
        it.casa = alt.casa_comercial || '';
        it.ingrediente = alt.ingrediente_activo || '';
        it.cantidad_despachada = Math.min(it.cantidad_solicitada, alt.stock);
        it.reemplaza = nombreOriginal;
        it.concDistinta = concDistinta;
        it.observaciones = ('Reemplaza a ' + nombreOriginal + ' (sin stock suficiente). ' + (it.original.observaciones || '')).trim();
    }
    _nsPanelAbierto = null;
    _nsRenderTabla();
}

function nsDeshacerCambio(key) {
    var items = window._nsItemsTemp || [];
    var it = _nsItem(key);
    if (!it || !it.original) return;
    var original = it.original;
    window._nsItemsTemp = items.filter(function (x) { return x.completa !== key; })
        .map(function (x) { return x.key === key ? original : x; });
    _nsRenderTabla();
}

/** Sale de la vista de despacho (Volver / Cancelar) */
function cerrarModalCrearNS(sinNavegar) {
    _nsPanelAbierto = null;
    window._nsItemsTemp = null;
    window._nsOrdenTemp = null;
    if (!sinNavegar) _nsVolver();
}

async function confirmarCrearNS(ordenId) {
    try {
        var items = window._nsItemsTemp || [];
        var orden = window._nsOrdenTemp || {};

        // Tabla con stock: los items ya se actualizaron al escribir; solo se
        // mandan los campos de la nota (sin los datos de pantalla)
        if (items.length && items[0].key) {
            items = items.map(function (it) {
                return {
                    producto_nombre: it.producto_nombre, producto_id: it.producto_id,
                    cantidad_solicitada: it.cantidad_solicitada,
                    cantidad_despachada: parseFloat(it.cantidad_despachada) || 0,
                    unidad: it.unidad, observaciones: it.observaciones || ''
                };
            });
        }

        // Leer cantidades editadas del formulario (tabla sin datos de stock)
        var inputs = document.querySelectorAll('#tabla-ns-productos .ns-cant-despachar');
        inputs.forEach(function (input) {
            var idx = parseInt(input.getAttribute('data-index'));
            if (items[idx]) {
                items[idx].cantidad_despachada = parseFloat(input.value) || 0;
            }
        });

        // Leer notas de despacho por item
        var notaInputs = document.querySelectorAll('#tabla-ns-productos .ns-nota-item');
        notaInputs.forEach(function (input) {
            var idx = parseInt(input.getAttribute('data-index'));
            if (items[idx]) {
                items[idx].observaciones = input.value.trim();
            }
        });

        // Validar que haya al menos un producto con cantidad > 0
        var tieneProductos = items.some(function (item) { return item.cantidad_despachada > 0; });
        if (!tieneProductos) {
            alert('Debe despachar al menos un producto con cantidad mayor a 0');
            return;
        }

        var observaciones = '';
        var obsInput = document.getElementById('ns-observaciones');
        if (obsInput) observaciones = obsInput.value;

        // Confirmación: qué sale de bodega (se descuenta del inventario)
        var noSalen = items.filter(function (it) { return !(it.cantidad_despachada > 0); });
        var cambiados = items.filter(function (it) { return /Reemplaza a|Completa a/.test(it.observaciones || ''); });
        var conf = await confirmarProceso({
            doc: 'NS', titulo: 'Emitir Nota de Salida', numero: orden.numero_orden || orden.numeroOrden,
            texto: 'Se emite la Nota de Salida de esta orden y los productos salen de bodega.',
            datos: [['Orden', orden.numero_orden || orden.numeroOrden], ['Técnico', orden.tecnico], ['Ejecuta', orden.auxiliar_nombre || orden.tecnico],
                    ['Área', (orden.area_total || orden.areaTotal || 0) + ' ha']],
            tabla: { cab: ['Producto', 'Solicitado', 'Sale', 'Unidad'], filas: items.map(function (it) {
                var f = [it.producto_nombre, _confNum(it.cantidad_solicitada), _confNum(it.cantidad_despachada), it.unidad || ''];
                f.cero = !(it.cantidad_despachada > 0); return f;
            }) },
            avisos: [
                noSalen.length ? noSalen.length + ' producto(s) no salen (en 0): ' + noSalen.map(function (x) { return x.producto_nombre; }).join(', ') + '.' : '',
                cambiados.length ? 'Hay productos de otra casa comercial (' + cambiados.map(function (x) { return x.producto_nombre; }).join(', ') + '): la dosis la ajusta el técnico.' : ''
            ].filter(Boolean),
            efecto: 'Al confirmar, lo que sale se descuenta del inventario. Solo se revierte cancelando la Nota de Salida.',
            boton: 'Emitir Nota de Salida'
        });
        if (!conf) return;

        var body = {
            numero_oa: orden.numero_orden || orden.numeroOrden || '',
            fecha_emision: new Date().toISOString().split('T')[0],
            observaciones: observaciones,
            items: items
        };

        var response = await fetch('/api/notas-salida/desde-orden/' + ordenId, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });

        var result = await response.json();

        if (response.ok && result.success) {
            var nsNumero = (result.data && result.data.numero_ns) ? result.data.numero_ns : 'nueva';
            await avisoProceso({
                doc: 'NS', titulo: 'Nota de Salida emitida', numero: nsNumero,
                texto: 'Los productos ya se descontaron del inventario.',
                datos: [['Orden', body.numero_oa], ['Productos', String(items.length)]],
                siguiente: 'Cuando entregues los productos a quien ejecuta la orden, registra la entrega.'
            });
            cerrarModalCrearNS();   // vuelve a donde estaba (Pendientes, Aplicaciones…)
        } else {
            var errorMsg = result.error || '';
            if (result.errores && Array.isArray(result.errores)) {
                errorMsg = result.errores.join('\n- ');
            }
            alert('Error al crear NS:\n- ' + (errorMsg || 'Error desconocido'));
        }
    } catch (error) {
        alert('Error al crear NS: ' + error.message);
    }
}

function nuevoProducto() {
    alert('Nuevo producto - Funcionalidad en desarrollo');
}

function editarProducto(id) {
    if (id) localStorage.setItem('pending_edit_product_id', id);
    navigateTo('inventario-producto-nuevo');
}

function ingresarStock(id) {
    if (id) localStorage.setItem('pending_stock_product_id', id);
    navigateTo('inventario-stock-ingreso');
}

function filtrarProductos(texto) {
    const tabla = document.getElementById('tabla-productos');
    if (!tabla) return;

    const filas = tabla.querySelectorAll('tbody tr');
    filas.forEach(fila => {
        const contenido = fila.textContent.toLowerCase();
        fila.style.display = contenido.includes(texto.toLowerCase()) ? '' : 'none';
    });
}

// ═══════════════════════════════════════════════════════════════════════════════
// SEGUIMIENTO DE FLUJO OA (Ricardo - Gerente)
// ═══════════════════════════════════════════════════════════════════════════════

async function loadSeguimientoFlujo(container) {
    container.innerHTML = await generateSeguimientoFlujoView();
}

// Abre el descargo con la orden ya elegida (sin volver a buscarla en la lista)
function abrirDescargoDeOrden(ordenId) {
    try { sessionStorage.setItem('descargoOrdenId', String(ordenId)); } catch (_) { /* sin storage: elegirá en la lista */ }
    navigateTo('descargo-nuevo');
}

function getFlujoStepState(estado, tipo) {
    if (!estado) return { cls: 'pending', icon: 'far fa-circle', text: 'Sin crear' };

    const mapas = {
        oa: {
            borrador: { cls: 'active', icon: 'fas fa-edit', text: 'Borrador' },
            pendiente: { cls: 'active', icon: 'fas fa-clock', text: 'Pendiente' },
            aprobada: { cls: 'completed', icon: 'fas fa-check', text: 'Aprobada' },
            rechazada: { cls: 'rejected', icon: 'fas fa-times', text: 'Rechazada' },
            ejecutada: { cls: 'completed', icon: 'fas fa-check-double', text: 'Ejecutada' },
            cancelada: { cls: 'rejected', icon: 'fas fa-ban', text: 'Cancelada' }
        },
        ns: {
            pendiente: { cls: 'active', icon: 'fas fa-clock', text: 'Pendiente' },
            despachada: { cls: 'active', icon: 'fas fa-truck', text: 'Despachada' },
            entregada: { cls: 'completed', icon: 'fas fa-check', text: 'Entregada' },
            cancelada: { cls: 'rejected', icon: 'fas fa-ban', text: 'Cancelada' }
        },
        dev: {
            pendiente: { cls: 'active', icon: 'fas fa-clock', text: 'Pendiente' },
            aprobada: { cls: 'completed', icon: 'fas fa-check', text: 'Aprobada' },
            rechazada: { cls: 'rejected', icon: 'fas fa-times', text: 'Rechazada' },
            procesada: { cls: 'completed', icon: 'fas fa-check-double', text: 'Procesada' }
        },
        da: {
            borrador: { cls: 'active', icon: 'fas fa-edit', text: 'Borrador' },
            registrado: { cls: 'active', icon: 'fas fa-clipboard-check', text: 'Registrado' },
            pendiente_aprobacion: { cls: 'active', icon: 'fas fa-hourglass-half', text: 'Pend. Aprobación' },
            validado: { cls: 'completed', icon: 'fas fa-check-double', text: 'Validado' }
        }
    };

    return (mapas[tipo] && mapas[tipo][estado]) || { cls: 'pending', icon: 'far fa-question-circle', text: estado };
}

function renderPipeline(item) {
    const oaStep = getFlujoStepState(item.oa_estado, 'oa');
    const nsStep = getFlujoStepState(item.ns_estado, 'ns');
    const devStep = getFlujoStepState(item.dev_estado, 'dev');
    const daStep = getFlujoStepState(item.da_estado, 'da');

    const connOaNs = (oaStep.cls === 'completed') ? 'active' : '';
    const connNsDev = (nsStep.cls === 'completed') ? 'active' : '';
    const connDevDa = (devStep.cls === 'completed') ? 'active' : '';

    return `
        <div class="pipeline-container">
            <div class="pipeline-step ${oaStep.cls}">
                <div class="pipeline-step-icon"><i class="${oaStep.icon}"></i></div>
                <div class="pipeline-step-label">OA</div>
                <div class="pipeline-step-status">${oaStep.text}</div>
            </div>
            <div class="pipeline-connector ${connOaNs}"></div>
            <div class="pipeline-step ${nsStep.cls}">
                <div class="pipeline-step-icon"><i class="${nsStep.icon}"></i></div>
                <div class="pipeline-step-label">Nota Salida</div>
                <div class="pipeline-step-status">${nsStep.text}</div>
            </div>
            <div class="pipeline-connector ${connNsDev}"></div>
            <div class="pipeline-step ${devStep.cls}">
                <div class="pipeline-step-icon"><i class="${devStep.icon}"></i></div>
                <div class="pipeline-step-label">Devolucion</div>
                <div class="pipeline-step-status">${devStep.text}</div>
            </div>
            <div class="pipeline-connector ${connDevDa}"></div>
            <div class="pipeline-step ${daStep.cls}">
                <div class="pipeline-step-icon"><i class="${daStep.icon}"></i></div>
                <div class="pipeline-step-label">Descargo</div>
                <div class="pipeline-step-status">${daStep.text}</div>
            </div>
        </div>
    `;
}

function formatFechaCorta(fecha) {
    if (!fecha) return '-';
    try {
        const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
        const soloFecha = String(fecha).match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (soloFecha) return `${Number(soloFecha[3])} ${meses[Number(soloFecha[2]) - 1]} ${soloFecha[1]}`;
        const d = new Date(fecha);
        if (Number.isNaN(d.getTime())) return String(fecha);
        return `${d.getDate()} ${meses[d.getMonth()]} ${d.getFullYear()}`;
    } catch { return fecha; }
}

async function generateSeguimientoFlujoView(filtros = {}) {
    try {
        let url = '/api/ordenes/flujo?';
        const params = [];
        if (filtros.estado) params.push(`estado=${filtros.estado}`);
        if (filtros.fechaDesde) params.push(`fechaDesde=${filtros.fechaDesde}`);
        if (filtros.fechaHasta) params.push(`fechaHasta=${filtros.fechaHasta}`);
        if (filtros.campania) params.push(`campania=${filtros.campania}`);
        url += params.join('&');

        const resp = await fetch(url, { credentials: 'include' });
        const result = await resp.json();

        if (!result.success) throw new Error(result.error || 'Error al cargar flujo');

        const datos = result.data || [];

        // Lo que le toca al usuario: la NS ya se entregó y falta su descargo
        // (o se lo devolvieron para corregir). Ejecuta el asignado o, si no hay, quien creó la orden.
        const uid = currentUser?.id;
        const meTocaDescargo = (item) => item.ns_estado === 'entregada'
            && (!item.da_id || item.da_estado === 'borrador')
            && (item.auxiliar_id ? item.auxiliar_id === uid : item.tecnico_id === uid);
        const pendientes = datos.filter(meTocaDescargo);

        // Una sola etiqueta de ejecutor por orden, sin repetir lo que ya dice la fila
        const chipEjecutor = (item) => {
            if (!item.auxiliar_id) return '';
            if (item.auxiliar_id === uid) return '<span class="flujo-chip flujo-chip-mia"><i class="fas fa-hand-point-right"></i> Te toca ejecutar</span>';
            return `<span class="flujo-chip"><i class="fas fa-user-check"></i> Ejecuta: ${_esc(item.auxiliar_nombre || '—')}</span>`;
        };

        const franjaPendientes = pendientes.length ? `
            <div class="flujo-pendientes">
                <div class="flujo-pendientes-titulo">
                    <i class="fas fa-spray-can"></i> Te toca registrar el descargo
                    <span class="flujo-pendientes-n">${pendientes.length}</span>
                </div>
                <div class="flujo-pendientes-lista">
                    ${pendientes.map(p => `
                        <div class="flujo-pendiente">
                            <div class="flujo-pendiente-info">
                                <strong>${_esc(p.numero_orden)}</strong>
                                <span>${_esc(p.numero_ns || '')} · ${_esc(p.cultivo || '—')} · ${parseFloat(p.area_total || 0).toFixed(1)} ha</span>
                                ${p.da_id ? '<span class="flujo-pendiente-devuelto"><i class="fas fa-undo"></i> Mayerly lo devolvió para corregir</span>' : ''}
                            </div>
                            <button class="btn-action primary" onclick="abrirDescargoDeOrden(${p.id})">
                                <i class="fas fa-pen"></i> ${p.da_id ? 'Corregir descargo' : 'Registrar descargo'}
                            </button>
                        </div>`).join('')}
                </div>
            </div>` : '';

        // Stats
        const totalOA = datos.length;
        const conNS = datos.filter(d => d.ns_id).length;
        const conDev = datos.filter(d => d.dev_id).length;
        const cicloCompleto = datos.filter(d => d.da_estado === 'validado' || d.da_estado === 'registrado').length;

        // Build rows with expandable detail
        const filasHTML = datos.length > 0 ? datos.map((item, idx) => `
            <div class="flujo-row-wrapper">
                <div class="flujo-row" onclick="toggleDetalleFlujo(${idx})" style="cursor:pointer;">
                    <div class="flujo-row-header">
                        <span class="flujo-row-title">
                            <i class="fas fa-chevron-right flujo-chevron" id="flujo-chevron-${idx}" style="margin-right:6px;transition:transform 0.2s;font-size:0.8em;"></i>
                            <i class="fas fa-file-alt" style="margin-right: 6px;"></i>
                            ${item.numero_orden || 'Sin numero'}
                        </span>
                        <div class="flujo-row-meta">
                            ${chipEjecutor(item)}
                            <span><i class="fas fa-user"></i> ${item.tecnico || '-'}</span>
                            <span><i class="fas fa-calendar"></i> ${formatFechaCorta(item.fecha_orden)}</span>
                            <span><i class="fas fa-seedling"></i> ${item.cultivo || '-'}</span>
                            <span><i class="fas fa-ruler-combined"></i> ${parseFloat(item.area_total || 0).toFixed(2)} ha</span>
                        </div>
                    </div>
                    ${renderPipeline(item)}
                </div>
                <div class="flujo-row-detail" id="flujo-detail-${idx}" style="display:none;overflow:hidden;">
                    ${renderFlujoDetalle(item)}
                </div>
            </div>
        `).join('') : `
            <div class="empty-state">
                <i class="fas fa-route"></i>
                <h3>No hay ordenes de aplicacion</h3>
                <p>Cuando se creen ordenes, aparecera su flujo completo aqui.</p>
            </div>
        `;

        return `
            <div class="page-header" style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px;">
                <div>
                    <h2><i class="fas fa-spray-can"></i> Aplicaciones Fitosanitarias</h2>
                    <p style="color: #666; margin-top: 4px;">
                        Ciclo completo de cada orden: Orden de Aplicacion &rarr; Nota de Salida &rarr; Devolucion &rarr; Descargo
                    </p>
                </div>
                <button class="btn-action primary" onclick="descargarInformeFlujo()">
                    <i class="fas fa-file-pdf"></i> Descargar informe
                </button>
            </div>
            <style>
                .flujo-chip { display:inline-flex; align-items:center; gap:5px; padding:2px 9px; border-radius:99px;
                              background:#eef2f7; color:#334155; font-size:0.78rem; font-weight:600; }
                .flujo-chip-mia { background:#fff4e5; color:#b45309; }
                .flujo-pendientes { border:1px solid #fcd9a8; background:#fffaf2; border-radius:10px; padding:14px 16px; margin-bottom:18px; }
                .flujo-pendientes-titulo { display:flex; align-items:center; gap:8px; font-weight:700; color:#92400e; margin-bottom:10px; }
                .flujo-pendientes-n { background:#d97706; color:#fff; border-radius:99px; padding:0 8px; font-size:0.8rem; }
                .flujo-pendientes-lista { display:flex; flex-direction:column; gap:8px; }
                .flujo-pendiente { display:flex; flex-wrap:wrap; gap:10px; align-items:center; justify-content:space-between;
                                   background:#fff; border:1px solid #f1e3cc; border-radius:8px; padding:10px 12px; }
                .flujo-pendiente-info { display:flex; flex-direction:column; gap:2px; min-width:0; }
                .flujo-pendiente-info span { color:#64748b; font-size:0.85rem; }
                .flujo-pendiente-devuelto { color:#b91c1c !important; font-weight:600; }
            </style>
            ${franjaPendientes}

            <div class="stats-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 20px;">
                <div class="stat-card">
                    <div class="stat-icon" style="background: #e8f5e9; color: #2e7d32;">
                        <i class="fas fa-clipboard-list"></i>
                    </div>
                    <div class="stat-info">
                        <div class="stat-number">${totalOA}</div>
                        <div class="stat-label">Total OA</div>
                    </div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon" style="background: #e3f2fd; color: #1565c0;">
                        <i class="fas fa-truck-loading"></i>
                    </div>
                    <div class="stat-info">
                        <div class="stat-number">${conNS}</div>
                        <div class="stat-label">Con Nota Salida</div>
                    </div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon" style="background: #fff3e0; color: #e65100;">
                        <i class="fas fa-undo-alt"></i>
                    </div>
                    <div class="stat-info">
                        <div class="stat-number">${conDev}</div>
                        <div class="stat-label">Con Devolucion</div>
                    </div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon" style="background: #f3e5f5; color: #7b1fa2;">
                        <i class="fas fa-check-circle"></i>
                    </div>
                    <div class="stat-info">
                        <div class="stat-number">${cicloCompleto}</div>
                        <div class="stat-label">Ciclo Completo</div>
                    </div>
                </div>
            </div>

            <div class="flujo-filters">
                <div class="filter-group">
                    <label>Estado OA</label>
                    <select id="filtro-flujo-estado">
                        <option value="">Todos</option>
                        <option value="borrador" ${filtros.estado === 'borrador' ? 'selected' : ''}>Borrador</option>
                        <option value="pendiente" ${filtros.estado === 'pendiente' ? 'selected' : ''}>Pendiente</option>
                        <option value="aprobada" ${filtros.estado === 'aprobada' ? 'selected' : ''}>Aprobada</option>
                        <option value="rechazada" ${filtros.estado === 'rechazada' ? 'selected' : ''}>Rechazada</option>
                        <option value="ejecutada" ${filtros.estado === 'ejecutada' ? 'selected' : ''}>Ejecutada</option>
                    </select>
                </div>
                <div class="filter-group">
                    <label>Desde</label>
                    <input type="date" id="filtro-flujo-desde" value="${filtros.fechaDesde || ''}">
                </div>
                <div class="filter-group">
                    <label>Hasta</label>
                    <input type="date" id="filtro-flujo-hasta" value="${filtros.fechaHasta || ''}">
                </div>
                <div class="filter-actions">
                    <button class="btn-action primary" onclick="filtrarFlujo()">
                        <i class="fas fa-search"></i> Buscar
                    </button>
                    <button class="btn-action" onclick="limpiarFiltrosFlujo()" style="background: #eee; color: #333;">
                        <i class="fas fa-eraser"></i> Limpiar
                    </button>
                </div>
            </div>

            <div class="flujo-list">
                ${filasHTML}
            </div>
        `;

    } catch (error) {
        console.error('Error en seguimiento flujo:', error);
        return `
            <div class="empty-state">
                <i class="fas fa-exclamation-triangle" style="color: #f57c00;"></i>
                <h3>Error al cargar seguimiento</h3>
                <p>${error.message}</p>
            </div>
        `;
    }
}

async function filtrarFlujo() {
    const estado = document.getElementById('filtro-flujo-estado')?.value || '';
    const fechaDesde = document.getElementById('filtro-flujo-desde')?.value || '';
    const fechaHasta = document.getElementById('filtro-flujo-hasta')?.value || '';

    const container = document.getElementById('app-content');
    if (container) {
        container.innerHTML = '<div class="empty-state"><i class="fas fa-spinner fa-spin"></i><p>Cargando...</p></div>';
        container.innerHTML = await generateSeguimientoFlujoView({ estado, fechaDesde, fechaHasta });
    }
}

function limpiarFiltrosFlujo() {
    navigateTo('seguimiento-flujo');
}

/** Descarga el PDF del flujo con los mismos filtros que se ven en pantalla */
function descargarInformeFlujo() {
    const estado = document.getElementById('filtro-flujo-estado')?.value || '';
    const fechaDesde = document.getElementById('filtro-flujo-desde')?.value || '';
    const fechaHasta = document.getElementById('filtro-flujo-hasta')?.value || '';
    const params = [];
    if (estado) params.push(`estado=${estado}`);
    if (fechaDesde) params.push(`fechaDesde=${fechaDesde}`);
    if (fechaHasta) params.push(`fechaHasta=${fechaHasta}`);
    window.open('/api/ordenes/flujo/reporte.pdf' + (params.length ? '?' + params.join('&') : ''), '_blank');
}

function renderFlujoDetalle(item) {
    const eventos = [];

    // OA
    eventos.push({
        titulo: 'Orden de Aplicacion',
        tipo: 'oa',
        numero: item.numero_orden,
        estado: item.oa_estado,
        cls: getFlujoStepState(item.oa_estado, 'oa').cls,
        detalles: [
            `Tecnico: ${item.tecnico || '-'}`,
            `Cultivo: ${item.cultivo || '-'} | Area ordenada: ${parseFloat(item.area_total || 0).toFixed(2)} ha`,
            `Campania: ${item.campania || '-'}`,
            item.autoriza ? `Autoriza: ${item.autoriza}` : null,
            item.oa_motivo_rechazo ? `Motivo rechazo: ${item.oa_motivo_rechazo}` : null
        ].filter(Boolean),
        fecha: item.oa_created_at
    });

    // NS
    if (item.ns_id) {
        eventos.push({
            titulo: 'Nota de Salida',
            tipo: 'ns',
            numero: item.numero_ns,
            estado: item.ns_estado,
            cls: getFlujoStepState(item.ns_estado, 'ns').cls,
            detalles: [
                `Emision: ${formatFechaCorta(item.ns_fecha_emision)}`,
                item.ns_despachado_por ? `Despachado por: ${item.ns_despachado_por}` : null,
                item.ns_fecha_despacho ? `Fecha despacho: ${formatFechaCorta(item.ns_fecha_despacho)}` : null,
                item.ns_recibido_por ? `Recibido por: ${item.ns_recibido_por}` : null,
                item.ns_fecha_entrega ? `Fecha entrega: ${formatFechaCorta(item.ns_fecha_entrega)}` : null
            ].filter(Boolean),
            fecha: item.ns_fecha_emision
        });
    } else {
        eventos.push({ titulo: 'Nota de Salida', numero: null, estado: null, cls: 'pending', detalles: ['Sin crear aun'], fecha: null });
    }

    // DEV
    if (item.dev_id) {
        eventos.push({
            titulo: 'Devolucion',
            tipo: 'dev',
            numero: item.numero_dev,
            estado: item.dev_estado,
            cls: getFlujoStepState(item.dev_estado, 'dev').cls,
            detalles: [
                item.dev_devuelto_por ? `Devuelto por: ${item.dev_devuelto_por}` : null,
                item.dev_fecha_devolucion ? `Fecha: ${formatFechaCorta(item.dev_fecha_devolucion)}` : null
            ].filter(Boolean),
            fecha: item.dev_fecha_devolucion
        });
    } else {
        eventos.push({ titulo: 'Devolucion', numero: null, estado: null, cls: 'pending', detalles: ['Sin crear aun'], fecha: null });
    }

    // DA
    if (item.da_id) {
        eventos.push({
            titulo: 'Descargo Agroquimico',
            tipo: 'da',
            numero: item.numero_da,
            estado: item.da_estado,
            cls: getFlujoStepState(item.da_estado, 'da').cls,
            detalles: [
                // El área real es la del descargo (lo que se aplicó), no la de los lotes de la orden
                item.da_area_aplicada != null ? `Area aplicada: ${parseFloat(item.da_area_aplicada || 0).toFixed(2)} ha (ordenada: ${parseFloat(item.area_total || 0).toFixed(2)} ha)` : null,
                item.da_lotes_aplicados ? `Lotes aplicados: ${item.da_lotes_aplicados}` : null,
                item.da_ejecutado_por ? `Ejecutado por: ${item.da_ejecutado_por}` : null,
                item.da_fecha_aplicacion ? `Fecha: ${formatFechaCorta(item.da_fecha_aplicacion)}` : null
            ].filter(Boolean),
            fecha: item.da_fecha_aplicacion
        });
    } else {
        eventos.push({ titulo: 'Descargo Agroquimico', numero: null, estado: null, cls: 'pending', detalles: ['Sin crear aun'], fecha: null });
    }

    // Botones de acción del flujo — cada uno lleva directo al siguiente paso pendiente
    var botonesAccion = '';
    botonesAccion += '<button onclick="generarInformeFlujo(' + (item.id || item.oa_id) + ')" style="padding:8px 16px;border:none;border-radius:6px;background:#1565c0;color:white;cursor:pointer;font-size:0.85rem;margin-right:8px"><i class="fas fa-file-alt"></i> Generar Informe</button>';

    // Mayerly: la orden ya está aprobada pero todavía no tiene Nota de Salida
    if (!item.ns_id && item.oa_estado === 'aprobada' && currentUser && ['administrador', 'sysadmin'].includes(currentUser.rol)) {
        botonesAccion += '<button onclick="crearNS(' + (item.id || item.oa_id) + ')" style="padding:8px 16px;border:none;border-radius:6px;background:#2e7d32;color:white;cursor:pointer;font-size:0.85rem;margin-right:8px"><i class="fas fa-truck-loading"></i> Despachar (Nota de Salida)</button>';
    }

    // Mayerly: la Nota de Salida ya salió de bodega y falta registrar la entrega al ejecutor
    if (item.ns_id && item.ns_estado === 'despachada' && currentUser && ['administrador', 'sysadmin'].includes(currentUser.rol)) {
        botonesAccion += '<button onclick="entregarNS(' + item.ns_id + ')" style="padding:8px 16px;border:none;border-radius:6px;background:#2e7d32;color:white;cursor:pointer;font-size:0.85rem;margin-right:8px"><i class="fas fa-handshake"></i> Entregar productos al ejecutor</button>';
    }

    // Quien ejecuta la orden (el asignado o, si no hay, quien la creó): ya se
    // entregaron los productos y falta su descargo (o hay que corregirlo)
    const uidActual = currentUser && currentUser.id;
    const leToca = item.auxiliar_id ? item.auxiliar_id === uidActual : item.tecnico_id === uidActual;
    if (item.ns_estado === 'entregada' && (!item.da_id || item.da_estado === 'borrador') && leToca) {
        botonesAccion += '<button onclick="abrirDescargoDeOrden(' + item.id + ')" style="padding:8px 16px;border:none;border-radius:6px;background:#d97706;color:white;cursor:pointer;font-size:0.85rem;margin-right:8px"><i class="fas fa-spray-can"></i> ' + (item.da_id ? 'Corregir descargo' : 'Registrar descargo') + '</button>';
    }

    return `
        <div style="background:#f8f9fa;border-top:2px solid #e0e0e0;padding:16px 20px;">
            <div class="flujo-timeline" style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:12px;">
                ${eventos.map(ev => `
                    <div style="background:white;border-radius:8px;padding:12px;border-left:4px solid ${ev.cls === 'completed' ? '#2e7d32' : ev.cls === 'active' ? '#1565c0' : ev.cls === 'rejected' ? '#c62828' : '#bdbdbd'};">
                        <div style="font-weight:600;font-size:0.85rem;margin-bottom:6px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                            ${ev.titulo}
                            ${ev.numero ? '<span style="font-weight:400;color:#888;font-size:0.8rem;">(' + ev.numero + ')</span>' : ''}
                            ${ev.estado ? '<span class="status-badge ' + ev.estado + '" style="font-size:0.65rem;padding:2px 6px;">' + ev.estado.toUpperCase() + '</span>' : ''}
                        </div>
                        <div style="font-size:0.8rem;color:#555;line-height:1.5;">
                            ${ev.detalles.map(d => '<div>' + d + '</div>').join('')}
                        </div>
                        ${ev.fecha ? '<div style="font-size:0.75rem;color:#999;margin-top:4px;"><i class="far fa-clock"></i> ' + formatFechaCorta(ev.fecha) + '</div>' : ''}
                        ${ev.tipo ? '<button class="btn-action info" onclick="imprimirProcesoFlujo(' + item.id + ', \'' + ev.tipo + '\')" style="margin-top:8px;margin-right:0;"><i class="fas fa-file-pdf"></i> Imprimir</button>' : ''}
                    </div>
                `).join('')}
            </div>
            <div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end;">
                ${botonesAccion}
            </div>
        </div>
    `;
}

function toggleDetalleFlujo(idx) {
    var detail = document.getElementById('flujo-detail-' + idx);
    var chevron = document.getElementById('flujo-chevron-' + idx);
    if (!detail) return;

    var isOpen = detail.style.display !== 'none';

    // Cerrar todos los demas
    var allDetails = document.querySelectorAll('.flujo-row-detail');
    var allChevrons = document.querySelectorAll('.flujo-chevron');
    for (var i = 0; i < allDetails.length; i++) {
        allDetails[i].style.display = 'none';
    }
    for (var i = 0; i < allChevrons.length; i++) {
        allChevrons[i].style.transform = 'rotate(0deg)';
    }

    // Toggle el clickeado
    if (!isOpen) {
        detail.style.display = 'block';
        if (chevron) chevron.style.transform = 'rotate(90deg)';
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// GENERAR INFORME DE FLUJO COMPLETO (Component 2)
// ═══════════════════════════════════════════════════════════════════════════════

/** Trae y arma todo lo que necesita el informe (completo o de un solo proceso) de una orden */
async function _cargarDatosProceso(ordenId) {
        var ns = null, dev = null, da = null;
        // Cargar datos completos
        var oaResp = await fetch('/api/ordenes/' + ordenId);
        var oaData = await oaResp.json();
        var oa = oaData.data || oaData;

        // Cargar NS
        var nsHtml = '<p style="color:#888">Sin Nota de Salida</p>';
        var nsItemsHtml = '';
        try {
            var nsResp = await fetch('/api/notas-salida/por-orden/' + ordenId);
            var nsData = await nsResp.json();
            if (nsData.data && nsData.data.length > 0) {
                ns = nsData.data[0];
                nsHtml = '<table style="width:100%;border-collapse:collapse;margin-top:8px"><tr style="background:#e3f2fd"><td style="padding:8px;border:1px solid #ddd"><strong>N° NS:</strong> ' + (ns.numero_ns || '') + '</td><td style="padding:8px;border:1px solid #ddd"><strong>Estado:</strong> ' + (ns.estado || '').toUpperCase() + '</td><td style="padding:8px;border:1px solid #ddd"><strong>Despachado por:</strong> ' + (ns.despachado_por || '-') + '</td><td style="padding:8px;border:1px solid #ddd"><strong>Recibido por:</strong> ' + (ns.recibido_por || '-') + '</td></tr></table>';
                if (ns.items && ns.items.length > 0) {
                    nsItemsHtml = '<table style="width:100%;border-collapse:collapse;margin-top:8px"><thead><tr style="background:#f5f5f5"><th style="padding:6px;border:1px solid #ddd;text-align:left">Producto</th><th style="padding:6px;border:1px solid #ddd">Solicitada</th><th style="padding:6px;border:1px solid #ddd">Despachada</th><th style="padding:6px;border:1px solid #ddd">Unidad</th><th style="padding:6px;border:1px solid #ddd;text-align:left">Nota Despacho</th></tr></thead><tbody>';
                    for (var i = 0; i < ns.items.length; i++) {
                        var it = ns.items[i];
                        nsItemsHtml += '<tr><td style="padding:6px;border:1px solid #ddd">' + (it.producto_nombre || '') + '</td><td style="padding:6px;border:1px solid #ddd;text-align:center">' + _nsNum(it.cantidad_solicitada || 0) + '</td><td style="padding:6px;border:1px solid #ddd;text-align:center">' + _nsNum(it.cantidad_despachada || 0) + '</td><td style="padding:6px;border:1px solid #ddd;text-align:center">' + (it.unidad || 'L') + '</td><td style="padding:6px;border:1px solid #ddd;font-style:italic;color:#555">' + (it.observaciones || '-') + '</td></tr>';
                    }
                    nsItemsHtml += '</tbody></table>';
                }
            }
        } catch (e) { console.warn('No se pudo cargar NS:', e); }

        // Cargar DEV
        var devHtml = '<p style="color:#888">Sin Devolución registrada</p>';
        try {
            var devResp = await fetch('/api/devoluciones?orden_id=' + ordenId);
            var devData = await devResp.json();
            if (devData.data && devData.data.length > 0) {
                dev = devData.data[0];
                devHtml = '<table style="width:100%;border-collapse:collapse;margin-top:8px"><tr style="background:#fff3e0"><td style="padding:8px;border:1px solid #ddd"><strong>N° DEV:</strong> ' + (dev.numero_dev || '') + '</td><td style="padding:8px;border:1px solid #ddd"><strong>Estado:</strong> ' + (dev.estado || '').toUpperCase() + '</td><td style="padding:8px;border:1px solid #ddd"><strong>Devuelto por:</strong> ' + (dev.devuelto_por || '-') + '</td></tr></table>';
                if (dev.comentario_tecnico) {
                    devHtml += '<div style="background:#fff8e1;border-left:4px solid #f57c00;padding:10px;margin-top:8px;border-radius:4px"><strong>Comentario del Técnico:</strong> ' + dev.comentario_tecnico + '</div>';
                }
            }
        } catch (e) { console.warn('No se pudo cargar DEV:', e); }

        // Cargar DA. Las hectáreas del informe son las del descargo (donde realmente se
        // aplicó), no las de los lotes elegidos en la orden.
        var daHtml = '<p style="color:#888">Sin Descargo registrado</p>';
        var areaAplicada = null;
        try {
            var daResp = await fetch('/api/descargos?orden_id=' + ordenId);
            var daData = await daResp.json();
            if (daData.data && daData.data.length > 0) {
                da = daData.data[0];
                // Detalle con productos y mapa de aplicación
                try {
                    var daDet = await (await fetch('/api/descargos/' + da.id)).json();
                    if (daDet && daDet.data) da = daDet.data;
                } catch (e) { console.warn('No se pudo cargar el detalle del DA:', e); }
                areaAplicada = parseFloat(da.area_aplicada) || 0;
                daHtml = '<table style="width:100%;border-collapse:collapse;margin-top:8px"><tr style="background:#f3e5f5"><td style="padding:8px;border:1px solid #ddd"><strong>N° DA:</strong> ' + (da.numero_da || '') + '</td><td style="padding:8px;border:1px solid #ddd"><strong>Estado:</strong> ' + (da.estado || '').toUpperCase() + '</td><td style="padding:8px;border:1px solid #ddd"><strong>Ejecutado por:</strong> ' + (da.ejecutado_por || '-') + '</td><td style="padding:8px;border:1px solid #ddd"><strong>Área aplicada:</strong> ' + areaAplicada.toFixed(1) + ' ha</td></tr></table>';

                // Hectáreas por lote según el mapa del descargo; sin mapa, los lotes escritos
                var inf = null;
                try { if (window.ReportePDF && da.mapa_aplicacion) inf = await window.ReportePDF._informeDelMapa(da); } catch (e) { console.warn('No se pudo leer el mapa del DA:', e); }
                var porLote = inf && inf.descargo && inf.descargo.porLote ? inf.descargo.porLote.filter(function (l) { return l.haEfectiva > 0.0001; }) : [];
                if (porLote.length) {
                    daHtml += '<strong style="display:block;margin-top:12px">Lotes donde se aplicó</strong><table><thead><tr><th>Lote</th><th style="text-align:right">Ha del lote</th><th style="text-align:right">Ha aplicadas</th><th style="text-align:right">% del lote</th></tr></thead><tbody>';
                    porLote.forEach(function (l) {
                        var pct = l.haLote > 0 ? Math.round(l.haEfectiva / l.haLote * 100) : null;
                        daHtml += '<tr><td>' + (l.nombre || '-') + '</td><td style="text-align:right">' + (l.haLote ? Number(l.haLote).toFixed(2) : '-') + '</td><td style="text-align:right"><strong>' + Number(l.haEfectiva).toFixed(2) + '</strong></td><td style="text-align:right">' + (pct != null ? pct + ' %' : '-') + '</td></tr>';
                    });
                    daHtml += '<tr><td><strong>Total</strong></td><td></td><td style="text-align:right"><strong>' + porLote.reduce(function (s, l) { return s + l.haEfectiva; }, 0).toFixed(2) + '</strong></td><td></td></tr></tbody></table>';
                } else {
                    daHtml += '<p style="margin-top:10px"><strong>Lotes aplicados:</strong> ' + (da.lotes_aplicados || '-') + ' · <strong>' + areaAplicada.toFixed(2) + ' ha</strong></p>';
                }

                // Productos: lo que salió, lo que volvió y lo realmente aplicado
                var prodsDA = da.productos_aplicados || [];
                if (prodsDA.length) {
                    daHtml += '<strong style="display:block;margin-top:12px">Productos aplicados</strong><table><thead><tr><th>Producto</th><th style="text-align:right">Despachado</th><th style="text-align:right">Devuelto</th><th style="text-align:right">Aplicado</th><th style="text-align:right">Área (ha)</th><th style="text-align:right">Dosis real</th></tr></thead><tbody>';
                    prodsDA.forEach(function (p) {
                        var areaP = parseFloat(p.area_pintada_ha) || areaAplicada;
                        var aplicado = parseFloat(p.cantidad_aplicada) || 0;
                        var dosis = p.dosis_real != null ? Number(p.dosis_real) : (areaP > 0 ? aplicado / areaP : null);
                        daHtml += '<tr><td>' + (p.producto_nombre || p.nombre || '') + '</td><td style="text-align:right">' + _nsNum(p.cantidad_despachada) + '</td><td style="text-align:right">' + _nsNum(p.cantidad_devuelta) + '</td><td style="text-align:right"><strong>' + _nsNum(aplicado) + ' ' + (p.unidad || '') + '</strong></td><td style="text-align:right">' + (areaP ? areaP.toFixed(1) : '-') + '</td><td style="text-align:right">' + (dosis != null ? dosis.toFixed(1) : '-') + '</td></tr>';
                    });
                    daHtml += '</tbody></table>';
                }
                if (da.comentario_gerente) {
                    daHtml += '<div style="background:#e8f5e9;border-left:4px solid #2e7d32;padding:10px;margin-top:8px;border-radius:4px"><strong>Comentario de Ricardo:</strong> ' + da.comentario_gerente + '</div>';
                }
            }
        } catch (e) { console.warn('No se pudo cargar DA:', e); }

        // Productos de la OA
        var prodHtml = '';
        if (oa.productos && oa.productos.length > 0) {
            prodHtml = '<table style="width:100%;border-collapse:collapse;margin-top:8px"><thead><tr style="background:#f5f5f5"><th style="padding:6px;border:1px solid #ddd;text-align:left">Producto</th><th style="padding:6px;border:1px solid #ddd">Ingrediente Activo</th><th style="padding:6px;border:1px solid #ddd">Dosis</th><th style="padding:6px;border:1px solid #ddd">Cantidad Total</th><th style="padding:6px;border:1px solid #ddd">Unidad</th></tr></thead><tbody>';
            for (var i = 0; i < oa.productos.length; i++) {
                var p = oa.productos[i];
                prodHtml += '<tr><td style="padding:6px;border:1px solid #ddd">' + (p.nombre || '') + '</td><td style="padding:6px;border:1px solid #ddd">' + (p.ingrediente_activo || p.ingredienteActivo || '') + '</td><td style="padding:6px;border:1px solid #ddd;text-align:center">' + (p.dosis || 0) + '</td><td style="padding:6px;border:1px solid #ddd;text-align:center">' + (p.cantidad_total || p.cantidadTotal || 0) + '</td><td style="padding:6px;border:1px solid #ddd;text-align:center">' + (p.unidad || 'L') + '</td></tr>';
            }
            prodHtml += '</tbody></table>';
        }

        // Datos comunes a cualquier ventana imprimible (completa o de un solo proceso)
        var numeroOA  = oa.numero_orden || oa.numeroOrden || '';
        var fechaGen  = new Date().toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
        var horaGen   = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

        return { oa, ns, dev, da, nsHtml, nsItemsHtml, devHtml, daHtml, prodHtml, areaAplicada, numeroOA, fechaGen, horaGen };
}

/** Informe completo (las 4 etapas en un solo documento) */
async function generarInformeFlujo(ordenId) {
    try {
        var d = await _cargarDatosProceso(ordenId);
        var oa = d.oa, nsHtml = d.nsHtml, nsItemsHtml = d.nsItemsHtml, devHtml = d.devHtml, daHtml = d.daHtml,
            prodHtml = d.prodHtml, areaAplicada = d.areaAplicada, numeroOA = d.numeroOA, fechaGen = d.fechaGen, horaGen = d.horaGen;

        var printWindow = window.open('', '_blank');
        printWindow.document.write('<!DOCTYPE html><html lang="es"><head>');
        printWindow.document.write('<meta charset="UTF-8">');
        printWindow.document.write('<title>Informe de Seguimiento — ' + numeroOA + '</title>');
        printWindow.document.write('<style>' +
            'body { font-family: Arial, Helvetica, sans-serif; font-size: 11pt; color: #111; max-width: 920px; margin: 0 auto; padding: 32px; }' +
            'h1 { font-size: 16pt; font-weight: bold; color: #1a472a; border-bottom: 2px solid #1a472a; padding-bottom: 8px; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.5px; }' +
            '.doc-subtitle { font-size: 10pt; color: #555; margin-bottom: 20px; }' +
            '.header-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0; border: 1px solid #ccc; margin-bottom: 24px; }' +
            '.header-cell { padding: 7px 12px; border-bottom: 1px solid #e0e0e0; border-right: 1px solid #e0e0e0; font-size: 10pt; }' +
            '.header-cell:nth-child(even) { border-right: none; }' +
            '.header-cell .lbl { font-weight: 700; color: #333; display: block; font-size: 9pt; text-transform: uppercase; letter-spacing: 0.3px; }' +
            '.seccion-titulo { font-size: 11pt; font-weight: 700; color: #ffffff; background: #1a472a; padding: 6px 12px; margin-top: 22px; margin-bottom: 0; text-transform: uppercase; letter-spacing: 0.4px; }' +
            '.seccion-num { font-size: 9pt; font-weight: 400; opacity: 0.85; }' +
            '.seccion-body { border: 1px solid #c8e6c9; border-top: none; padding: 12px; margin-bottom: 6px; }' +
            'table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 9.5pt; }' +
            'th { background: #e8f4ea; color: #1a472a; font-weight: 700; padding: 7px 8px; border: 1px solid #b2dfdb; text-align: left; text-transform: uppercase; font-size: 8.5pt; letter-spacing: 0.2px; }' +
            'td { padding: 6px 8px; border: 1px solid #ddd; vertical-align: top; }' +
            'tr:nth-child(even) td { background: #f8fdf8; }' +
            '.sin-datos { color: #888; font-style: italic; font-size: 10pt; padding: 8px 0; }' +
            '.firmas { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 40px; margin-top: 60px; text-align: center; }' +
            '.firma-bloque { border-top: 1px solid #333; padding-top: 8px; font-size: 9.5pt; color: #333; }' +
            '.pie-pagina { margin-top: 32px; border-top: 1px solid #ddd; padding-top: 8px; font-size: 8.5pt; color: #999; display: flex; justify-content: space-between; }' +
            '.btn-imprimir { display: block; margin: 24px auto 0; padding: 10px 32px; background: #1a472a; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 11pt; font-family: Arial, sans-serif; }' +
            '@media print { .no-print { display: none !important; } body { padding: 10px; } }' +
        '</style>');
        printWindow.document.write(estilosMarcaDocumento());
        printWindow.document.write('</head><body>');

        // Encabezado: recuadro de control con el logo de Río Verde
        printWindow.document.write(cabeceraDocumentoHtml('SEGUIMIENTO_OA', 'Seguimiento de Orden de Aplicación', 'N° ' + numeroOA));

        // Datos de cabecera
        printWindow.document.write('<div class="header-grid">');
        printWindow.document.write('<div class="header-cell"><span class="lbl">N° Orden</span>' + numeroOA + '</div>');
        printWindow.document.write('<div class="header-cell"><span class="lbl">Estado</span>' + (oa.estado || '').toUpperCase() + '</div>');
        printWindow.document.write('<div class="header-cell"><span class="lbl">Encargado Agronomo</span>' + (oa.tecnico || '-') + '</div>');
        printWindow.document.write('<div class="header-cell"><span class="lbl">Fecha de Orden</span>' + (oa.fecha_orden || oa.fechaOrden || '-') + '</div>');
        printWindow.document.write('<div class="header-cell"><span class="lbl">Cultivo</span>' + (oa.cultivo || '-') + (oa.variedad ? ' — ' + oa.variedad : '') + '</div>');
        var areaOrdenada = parseFloat(oa.area_total || oa.areaTotal) || 0;
        printWindow.document.write('<div class="header-cell"><span class="lbl">Área aplicada (según descargo)</span><strong>' + (areaAplicada != null ? areaAplicada.toFixed(2) + ' ha' : 'Pendiente de descargo') + '</strong></div>');
        printWindow.document.write('<div class="header-cell"><span class="lbl">Área ordenada (lotes de la OA)</span>' + areaOrdenada.toFixed(2) + ' ha</div>');
        printWindow.document.write('<div class="header-cell"><span class="lbl">Diferencia</span>' + (areaAplicada != null ? (areaAplicada - areaOrdenada >= 0 ? '+' : '') + (areaAplicada - areaOrdenada).toFixed(2) + ' ha' + (areaOrdenada > 0 ? ' (' + Math.round(areaAplicada / areaOrdenada * 100) + ' % de lo ordenado)' : '') : '-') + '</div>');
        printWindow.document.write('<div class="header-cell"><span class="lbl">Campana</span>' + (oa.campania || '-') + '</div>');
        printWindow.document.write('<div class="header-cell"><span class="lbl">Autoriza</span>' + (oa.autoriza || '-') + '</div>');
        printWindow.document.write('</div>');

        // Seccion 1 — OA
        printWindow.document.write('<div class="seccion-titulo">1. Orden de Aplicacion <span class="seccion-num">— ' + numeroOA + '</span></div>');
        printWindow.document.write('<div class="seccion-body">');
        printWindow.document.write('<strong>Productos solicitados y autorizados</strong>');
        printWindow.document.write(prodHtml || '<p class="sin-datos">Sin productos registrados</p>');
        printWindow.document.write('</div>');

        // Seccion 2 — NS
        printWindow.document.write('<div class="seccion-titulo">2. Nota de Salida</div>');
        printWindow.document.write('<div class="seccion-body">' + nsHtml + nsItemsHtml + '</div>');

        // Seccion 3 — DEV
        printWindow.document.write('<div class="seccion-titulo">3. Devolucion de Productos</div>');
        printWindow.document.write('<div class="seccion-body">' + devHtml + '</div>');

        // Seccion 4 — DA
        printWindow.document.write('<div class="seccion-titulo">4. Descargo de Agroquimicos</div>');
        printWindow.document.write('<div class="seccion-body">' + daHtml + '</div>');

        // Firmas
        printWindow.document.write('<div class="firmas">');
        printWindow.document.write('<div class="firma-bloque">Encargado Agronomo</div>');
        printWindow.document.write('<div class="firma-bloque">Administrativa</div>');
        printWindow.document.write('<div class="firma-bloque">Gerente</div>');
        printWindow.document.write('</div>');

        // Pie de pagina
        printWindow.document.write('<div class="pie-pagina">');
        printWindow.document.write(pieDocumentoHtml('Hacienda Río Verde · ' + fechaGen + ' ' + horaGen));
        printWindow.document.write('<span>Documento: ' + numeroOA + '</span>');
        printWindow.document.write('</div>');

        // Boton imprimir (no aparece al imprimir)
        printWindow.document.write('<div class="no-print" style="text-align:center">');
        printWindow.document.write('<button class="btn-imprimir" onclick="window.print()">Imprimir</button>');
        printWindow.document.write('</div>');

        printWindow.document.write('</body></html>');
        printWindow.document.close();
    } catch (error) {
        alert('Error al generar informe: ' + error.message);
    }
}

/** Imprime un solo proceso de la orden (OA, NS, Devolucion o Descargo) por separado */
async function imprimirProcesoFlujo(ordenId, tipo) {
    try {
        var d = await _cargarDatosProceso(ordenId);
        var PROCESO = {
            oa: {
                formato: 'OA', titulo: 'Orden de Aplicación', numero: d.numeroOA,
                cabecera: [
                    ['N° Orden', d.numeroOA], ['Estado', (d.oa.estado || '').toUpperCase()],
                    ['Encargado Agronomo', d.oa.tecnico || '-'], ['Fecha de Orden', d.oa.fecha_orden || d.oa.fechaOrden || '-'],
                    ['Cultivo', (d.oa.cultivo || '-') + (d.oa.variedad ? ' — ' + d.oa.variedad : '')], ['Campana', d.oa.campania || '-'],
                    ['Area ordenada', (parseFloat(d.oa.area_total || d.oa.areaTotal) || 0).toFixed(2) + ' ha'], ['Autoriza', d.oa.autoriza || '-']
                ],
                cuerpo: '<strong>Productos solicitados y autorizados</strong>' + (d.prodHtml || '<p class="sin-datos">Sin productos registrados</p>'),
                firmas: ['Encargado Agronomo', 'Gerente']
            },
            ns: {
                formato: 'NS', titulo: 'Nota de Salida de Bodega', numero: d.ns ? d.ns.numero_ns : '-',
                cabecera: d.ns ? [
                    ['N° NS', d.ns.numero_ns || '-'], ['Estado', (d.ns.estado || '').toUpperCase()],
                    ['Orden relacionada', d.numeroOA], ['Despachado por', d.ns.despachado_por || '-'],
                    ['Recibido por', d.ns.recibido_por || '-']
                ] : [['Orden relacionada', d.numeroOA]],
                cuerpo: d.nsHtml + d.nsItemsHtml,
                firmas: ['Despachado por', 'Recibido por']
            },
            dev: {
                formato: 'DEV', titulo: 'Devolución a Bodega', numero: d.dev ? d.dev.numero_dev : '-',
                cabecera: d.dev ? [
                    ['N° DEV', d.dev.numero_dev || '-'], ['Estado', (d.dev.estado || '').toUpperCase()],
                    ['Orden relacionada', d.numeroOA], ['Devuelto por', d.dev.devuelto_por || '-']
                ] : [['Orden relacionada', d.numeroOA]],
                cuerpo: d.devHtml,
                firmas: ['Devuelto por', 'Recibido en bodega']
            },
            da: {
                formato: 'DA', titulo: 'Descargo de Aplicación', numero: d.da ? d.da.numero_da : '-',
                cabecera: d.da ? [
                    ['N° DA', d.da.numero_da || '-'], ['Estado', (d.da.estado || '').toUpperCase()],
                    ['Orden relacionada', d.numeroOA], ['Ejecutado por', d.da.ejecutado_por || '-'],
                    ['Área aplicada', d.areaAplicada != null ? d.areaAplicada.toFixed(2) + ' ha' : '-']
                ] : [['Orden relacionada', d.numeroOA]],
                cuerpo: d.daHtml,
                firmas: ['Ejecutado por', 'Aprobado por']
            }
        }[tipo];
        if (!PROCESO) throw new Error('Proceso no reconocido: ' + tipo);

        var printWindow = window.open('', '_blank');
        printWindow.document.write('<!DOCTYPE html><html lang="es"><head>');
        printWindow.document.write('<meta charset="UTF-8">');
        printWindow.document.write('<title>' + PROCESO.titulo + ' — ' + PROCESO.numero + '</title>');
        printWindow.document.write('<style>' +
            'body { font-family: Arial, Helvetica, sans-serif; font-size: 11pt; color: #111; max-width: 920px; margin: 0 auto; padding: 32px; }' +
            '.header-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0; border: 1px solid #ccc; margin-bottom: 24px; }' +
            '.header-cell { padding: 7px 12px; border-bottom: 1px solid #e0e0e0; border-right: 1px solid #e0e0e0; font-size: 10pt; }' +
            '.header-cell:nth-child(even) { border-right: none; }' +
            '.header-cell .lbl { font-weight: 700; color: #333; display: block; font-size: 9pt; text-transform: uppercase; letter-spacing: 0.3px; }' +
            '.seccion-body { border: 1px solid #c8e6c9; padding: 12px; margin-bottom: 6px; }' +
            'table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 9.5pt; }' +
            'th { background: #e8f4ea; color: #1a472a; font-weight: 700; padding: 7px 8px; border: 1px solid #b2dfdb; text-align: left; text-transform: uppercase; font-size: 8.5pt; letter-spacing: 0.2px; }' +
            'td { padding: 6px 8px; border: 1px solid #ddd; vertical-align: top; }' +
            'tr:nth-child(even) td { background: #f8fdf8; }' +
            '.sin-datos { color: #888; font-style: italic; font-size: 10pt; padding: 8px 0; }' +
            '.firmas { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 60px; text-align: center; }' +
            '.firma-bloque { border-top: 1px solid #333; padding-top: 8px; font-size: 9.5pt; color: #333; }' +
            '.pie-pagina { margin-top: 32px; border-top: 1px solid #ddd; padding-top: 8px; font-size: 8.5pt; color: #999; display: flex; justify-content: space-between; }' +
            '.btn-imprimir { display: block; margin: 24px auto 0; padding: 10px 32px; background: #1a472a; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 11pt; font-family: Arial, sans-serif; }' +
            '@media print { .no-print { display: none !important; } body { padding: 10px; } }' +
        '</style>');
        printWindow.document.write(estilosMarcaDocumento());
        printWindow.document.write('</head><body>');

        printWindow.document.write(cabeceraDocumentoHtml(PROCESO.formato, PROCESO.titulo, 'N° ' + PROCESO.numero));

        printWindow.document.write('<div class="header-grid">');
        PROCESO.cabecera.forEach(function (c) {
            printWindow.document.write('<div class="header-cell"><span class="lbl">' + c[0] + '</span>' + c[1] + '</div>');
        });
        printWindow.document.write('</div>');

        printWindow.document.write('<div class="seccion-body">' + PROCESO.cuerpo + '</div>');

        printWindow.document.write('<div class="firmas">');
        PROCESO.firmas.forEach(function (f) { printWindow.document.write('<div class="firma-bloque">' + f + '</div>'); });
        printWindow.document.write('</div>');

        printWindow.document.write('<div class="pie-pagina">');
        printWindow.document.write(pieDocumentoHtml('Hacienda Río Verde · ' + new Date().toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })));
        printWindow.document.write('<span>Documento: ' + PROCESO.numero + '</span>');
        printWindow.document.write('</div>');

        printWindow.document.write('<div class="no-print" style="text-align:center">');
        printWindow.document.write('<button class="btn-imprimir" onclick="window.print()">Imprimir</button>');
        printWindow.document.write('</div>');

        printWindow.document.write('</body></html>');
        printWindow.document.close();
    } catch (error) {
        alert('Error al generar el documento: ' + error.message);
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// APROBAR DESCARGO POR GERENTE - Ricardo (Component 5)
// ═══════════════════════════════════════════════════════════════════════════════

async function aprobarDescargoGerente(descargoId) {
    var modalHtml = '<div id="modal-aprobar-da" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center">' +
        '<div style="background:white;border-radius:12px;padding:24px;max-width:550px;width:95%;box-shadow:0 8px 32px rgba(0,0,0,0.3)">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">' +
        '<h3 style="margin:0;color:#2e7d32"><i class="fas fa-check-circle"></i> Aprobar Descargo</h3>' +
        '<button onclick="document.getElementById(\'modal-aprobar-da\').remove()" style="background:none;border:none;font-size:24px;cursor:pointer">&times;</button>' +
        '</div>' +
        '<p style="color:#666;margin-bottom:12px">Al aprobar este descargo, se cierra el flujo completo. Franklin y Mayerly serán notificados.</p>' +
        '<label style="display:block;font-weight:600;margin-bottom:6px">Comentario de revisión (opcional)</label>' +
        '<textarea id="da-comentario-gerente" rows="4" style="width:100%;padding:12px;border:1px solid #ddd;border-radius:8px;font-size:14px;resize:vertical;box-sizing:border-box" placeholder="Observaciones sobre el flujo, productos, ejecución..."></textarea>' +
        '<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px">' +
        '<button onclick="document.getElementById(\'modal-aprobar-da\').remove()" style="padding:10px 20px;border:1px solid #ddd;background:#f5f5f5;border-radius:6px;cursor:pointer">Cancelar</button>' +
        '<button id="btn-confirmar-aprobar-da" onclick="confirmarAprobarDA(' + descargoId + ')" style="padding:10px 20px;border:none;background:#2e7d32;color:white;border-radius:6px;cursor:pointer"><i class="fas fa-check"></i> Aprobar y Cerrar Flujo</button>' +
        '</div>' +
        '</div></div>';

    document.body.insertAdjacentHTML('beforeend', modalHtml);
}

async function confirmarAprobarDA(descargoId) {
    var btn = document.getElementById('btn-confirmar-aprobar-da');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Aprobando...';

    try {
        var comentario = document.getElementById('da-comentario-gerente').value.trim();
        var response = await fetch('/api/descargos/' + descargoId + '/aprobar-gerente', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ comentario_gerente: comentario })
        });
        var data = await response.json();

        document.getElementById('modal-aprobar-da').remove();

        if (data.success) {
            alert('✅ Descargo aprobado. Flujo completado exitosamente. Se notificó a Mayerly y Franklin.');
            navigateTo('seguimiento-flujo');
        } else {
            alert('Error: ' + (data.error || 'No se pudo aprobar'));
        }
    } catch (error) {
        alert('Error al aprobar: ' + error.message);
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-check"></i> Aprobar y Cerrar Flujo';
    }
}

// Refleja en el botón "Mi firma" del sidebar si ya hay una guardada, sin
// necesidad de re-renderizar todo el sidebar.
document.addEventListener('firma-actualizada', (e) => {
    const btn = document.getElementById('btn-mi-firma');
    if (!btn) return;
    const tieneFirma = !!(e.detail && e.detail.firmaUrl);
    btn.title = tieneFirma ? 'Ver/actualizar mi firma' : 'Firmar (aún no tienes una firma guardada)';
    const icono = btn.querySelector('i');
    if (icono) icono.style.opacity = tieneFirma ? '' : '.6';
});

// Exportar funciones globales
window.navigateTo = navigateTo;
window.toggleSidebar = toggleSidebar;
window.toggleDropdown = toggleDropdown;
window.toggleSeccion = toggleSeccion;
window.toggleMobileMenu = toggleMobileMenu;
window.logout = logout;
window.aprobarOA = aprobarOA;
window.rechazarOA = rechazarOA;
window.verDetalleOA = verDetalleOA;
window.crearNS = crearNS;
window.confirmarCrearNS = confirmarCrearNS;
window.cerrarModalCrearNS = cerrarModalCrearNS;
window.cerrarModalDetalleOA = cerrarModalDetalleOA;
window.cerrarModalDetalleNS = cerrarModalDetalleNS;
window.verDetalleNS = verDetalleNS;
window.despacharNS = despacharNS;
window.confirmarDespachoNS = confirmarDespachoNS;
window.entregarNS = entregarNS;
window.cancelarNS = cancelarNS;
window.nuevoProducto = nuevoProducto;
window.editarProducto = editarProducto;
window.ingresarStock = ingresarStock;
window.filtrarProductos = filtrarProductos;
window.mostrarModalNuevoUsuario = mostrarModalNuevoUsuario;
window.cerrarModalUsuario = cerrarModalUsuario;
window.guardarNuevoUsuario = guardarNuevoUsuario;
window.guardarEdicionUsuario = guardarEdicionUsuario;
window.editarUsuario = editarUsuario;
window.desactivarUsuario = desactivarUsuario;
window.activarUsuario = activarUsuario;
window.eliminarUsuario = eliminarUsuario;
window.cerrarSesion = cerrarSesion;
window.filtrarLogs = filtrarLogs;
window.formatearFecha = formatearFecha;
window.filtrarFlujo = filtrarFlujo;
window.limpiarFiltrosFlujo = limpiarFiltrosFlujo;
window.toggleDetalleFlujo = toggleDetalleFlujo;
window.refreshNotifications = refreshNotifications;
window.showToast = showToast;
window.generarInformeFlujo = generarInformeFlujo;
window.aprobarDescargoGerente = aprobarDescargoGerente;
window.confirmarAprobarDA = confirmarAprobarDA;
window._cambiarTabPendientes = _cambiarTabPendientes;
window.loadPendientesMayerly = loadPendientesMayerly;

// ═══════════════════════════════════════════════════════════════════════════════
// CAMPAÑAS Y SIEMBRAS — fase 6: el eje de la rentabilidad por hectárea
// ═══════════════════════════════════════════════════════════════════════════════

let _cySCampanias = [];
let _cySLotes = [];

function _esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function _cySAviso(msg, tipo) { if (window.showToast) window.showToast(msg, tipo || 'info'); else alert(msg); }

async function loadCampaniasSiembras(container) {
    container.innerHTML = `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <h1><i class="fas fa-seedling"></i> Campañas y Siembras</h1>
            </div>
        </div>
        <div class="app-content">
            <div class="pendientes-tabs" style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap;">
                <button class="btn-pendientes-tab activo" data-tab="campanias" onclick="_cySCambiarTab('campanias')">
                    <i class="fas fa-flag"></i> Campañas
                </button>
                <button class="btn-pendientes-tab" data-tab="siembras" onclick="_cySCambiarTab('siembras')">
                    <i class="fas fa-seedling"></i> Siembras
                </button>
            </div>
            <div id="cys-panel-campanias" class="pendientes-panel"></div>
            <div id="cys-panel-siembras" class="pendientes-panel" style="display:none;"></div>
        </div>
        <style>
            .cys-card { background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:18px 20px;margin-bottom:18px; }
            .cys-form-grid { display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:12px; }
            .cys-form-grid label { display:block;font-size:.78rem;font-weight:600;color:#475569;margin-bottom:4px; }
            .cys-form-grid input, .cys-form-grid select { width:100%;padding:9px 10px;border:1px solid #cbd5e1;border-radius:8px;font:inherit; }
        </style>
    `;
    await _cySCargarCampanias();
    _cySRenderCampanias();
    await _cySCargarLotes();
    _cySRenderFormSiembra();
    await _cySRenderTablaSiembras();
}

function _cySCambiarTab(tab) {
    document.querySelectorAll('#cys-panel-campanias, #cys-panel-siembras').forEach((_, i) => {});
    document.querySelectorAll('.pendientes-tabs .btn-pendientes-tab').forEach((b) => b.classList.toggle('activo', b.dataset.tab === tab));
    document.getElementById('cys-panel-campanias').style.display = tab === 'campanias' ? 'block' : 'none';
    document.getElementById('cys-panel-siembras').style.display = tab === 'siembras' ? 'block' : 'none';
}

async function _cySCargarCampanias() {
    try {
        const res = await fetch('/api/campanias');
        const data = await res.json();
        _cySCampanias = data.success ? data.data : [];
    } catch (e) { _cySCampanias = []; console.error(e); }
}

async function _cySCargarLotes() {
    try {
        const res = await fetch('/api/mapas/lotes/todos');
        const data = await res.json();
        _cySLotes = (data.data || []).map((l) => ({ id: l.id, nombre: l.nombre }));
    } catch (e) { _cySLotes = []; console.error(e); }
}

function _cySRenderCampanias() {
    const cont = document.getElementById('cys-panel-campanias');
    if (!cont) return;
    cont.innerHTML = `
        <div class="cys-card">
            <h3 style="margin:0 0 12px;font-size:1rem;"><i class="fas fa-plus-circle"></i> Nueva campaña</h3>
            <div class="cys-form-grid">
                <div><label>Código</label><input id="cys-camp-codigo" placeholder="Ej: INV-27"></div>
                <div><label>Nombre</label><input id="cys-camp-nombre" placeholder="Ej: Invierno 2027"></div>
                <div><label>Tipo</label><select id="cys-camp-tipo"><option value="INVIERNO">Invierno</option><option value="VERANO">Verano</option></select></div>
                <div><label>Año</label><input id="cys-camp-anio" type="number" value="${new Date().getFullYear()}"></div>
                <div><label>Inicio</label><input id="cys-camp-inicio" type="date"></div>
                <div><label>Fin</label><input id="cys-camp-fin" type="date"></div>
            </div>
            <button class="btn-action success" onclick="_cySCrearCampania()"><i class="fas fa-save"></i> Crear campaña</button>
        </div>
        <div class="cys-card">
            <h3 style="margin:0 0 12px;font-size:1rem;">Campañas registradas</h3>
            <div style="overflow-x:auto;"><table class="data-table">
                <thead><tr><th>Código</th><th>Nombre</th><th>Tipo</th><th>Año</th><th>Estado</th><th>Acción</th></tr></thead>
                <tbody>${_cySCampanias.length ? _cySCampanias.map((c) => `
                    <tr>
                        <td><strong>${_esc(c.codigo)}</strong></td>
                        <td>${_esc(c.nombre)}</td>
                        <td>${_esc(c.tipo)}</td>
                        <td>${c.anio}</td>
                        <td>${c.activa ? '<span class="badge-estado badge-activo">Activa</span>' : '<span class="badge-estado badge-inactivo">Cerrada</span>'}</td>
                        <td>${c.activa ? '' : `<button class="btn-action info" onclick="_cySActivarCampania(${c.id})"><i class="fas fa-check"></i> Activar</button>`}</td>
                    </tr>
                `).join('') : '<tr><td colspan="6" style="text-align:center;padding:24px;color:#94a3b8;">Sin campañas aún</td></tr>'}</tbody>
            </table></div>
        </div>
    `;
}

async function _cySCrearCampania() {
    try {
        const body = {
            codigo: document.getElementById('cys-camp-codigo').value.trim(),
            nombre: document.getElementById('cys-camp-nombre').value.trim(),
            tipo: document.getElementById('cys-camp-tipo').value,
            anio: document.getElementById('cys-camp-anio').value,
            fecha_inicio: document.getElementById('cys-camp-inicio').value || null,
            fecha_fin: document.getElementById('cys-camp-fin').value || null
        };
        const res = await fetch('/api/campanias', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || 'No se pudo crear la campaña');
        _cySAviso('Campaña creada', 'success');
        await _cySCargarCampanias();
        _cySRenderCampanias();
        _cySRenderFormSiembra();
    } catch (e) { _cySAviso(e.message, 'error'); }
}

async function _cySActivarCampania(id) {
    try {
        const res = await fetch(`/api/campanias/${id}/activar`, { method: 'PATCH' });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || 'No se pudo activar');
        _cySAviso('Campaña activada', 'success');
        await _cySCargarCampanias();
        _cySRenderCampanias();
        _cySRenderFormSiembra();
    } catch (e) { _cySAviso(e.message, 'error'); }
}

function _cySRenderFormSiembra() {
    const cont = document.getElementById('cys-panel-siembras');
    if (!cont) return;
    const opcionesLotes = _cySLotes.map((l) => `<option value="${l.id}">${_esc(l.nombre)}</option>`).join('');
    const opcionesCampanias = _cySCampanias.map((c) => `<option value="${c.id}" ${c.activa ? 'selected' : ''}>${_esc(c.codigo)} — ${_esc(c.nombre)}</option>`).join('');
    cont.innerHTML = `
        <div class="cys-card" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
            <div style="flex:1;min-width:240px"><h3 style="margin:0 0 4px;font-size:1rem;"><i class="fas fa-seedling"></i> Las siembras se registran en "Avance de Siembra y DDS"</h3>
                <small style="color:#64748b">Ahí están el lote liberado, las variedades con su ciclo, el avance diario, los DDS y la fecha estimada de cosecha (RV.FPRO.03.1).</small></div>
            <button class="btn-action success" onclick="navigateTo('siembra-avance')"><i class="fas fa-arrow-right"></i> Ir a Avance de Siembra</button>
        </div>
        <div class="cys-card">
            <h3 style="margin:0 0 12px;font-size:1rem;">Siembras registradas</h3>
            <div id="cys-tabla-siembras" style="overflow-x:auto;"><div class="loading-state"><i class="fas fa-spinner fa-spin"></i> Cargando…</div></div>
        </div>
    `;
}

async function _cySCrearSiembra() {
    try {
        const body = {
            lote_id: document.getElementById('cys-siem-lote').value,
            campania_id: document.getElementById('cys-siem-campania').value,
            cultivo: document.getElementById('cys-siem-cultivo').value.trim(),
            variedad: document.getElementById('cys-siem-variedad').value.trim(),
            area_ha: document.getElementById('cys-siem-area').value || null,
            fecha_siembra: document.getElementById('cys-siem-fecha').value || null
        };
        const res = await fetch('/api/siembras', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || 'No se pudo registrar la siembra');
        _cySAviso('Siembra registrada', 'success');
        await _cySRenderTablaSiembras();
    } catch (e) { _cySAviso(e.message, 'error'); }
}

async function _cySRenderTablaSiembras() {
    const cont = document.getElementById('cys-tabla-siembras');
    if (!cont) return;
    try {
        const res = await fetch('/api/siembras');
        const data = await res.json();
        const siembras = data.success ? data.data : [];
        cont.innerHTML = `
            <table class="data-table">
                <thead><tr><th>Lote</th><th>Campaña</th><th>Cultivo</th><th>Variedad</th><th>Área (ha)</th><th>Estado</th><th>Cosecha</th></tr></thead>
                <tbody>${siembras.length ? siembras.map((s) => `
                    <tr>
                        <td><strong>${_esc(s.lote_nombre)}</strong></td>
                        <td>${_esc(s.campania_codigo)}</td>
                        <td>${_esc(s.cultivo)}</td>
                        <td>${_esc(s.variedad || '—')}</td>
                        <td>${s.area_ha != null ? Number(s.area_ha).toFixed(2) : '—'}</td>
                        <td>${_esc(s.estado)}</td>
                        <td>${s.rendimiento_tn != null ? Number(s.rendimiento_tn).toFixed(2) + ' tn' : (s.estado === 'sembrado' ? `<button class="btn-action info" onclick="_cySCosechar(${s.id})"><i class="fas fa-wheat-awn"></i> Marcar cosechado</button>` : '—')}</td>
                    </tr>
                `).join('') : '<tr><td colspan="7" style="text-align:center;padding:24px;color:#94a3b8;">Sin siembras aún</td></tr>'}</tbody>
            </table>
        `;
    } catch (e) {
        cont.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><p>${e.message}</p></div>`;
    }
}

async function _cySCosechar(id) {
    const rendimiento = prompt('Rendimiento (toneladas):');
    if (rendimiento === null) return;
    try {
        const res = await fetch(`/api/siembras/${id}`, {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estado: 'cosechado', fecha_cosecha: new Date().toISOString().slice(0, 10), rendimiento_tn: rendimiento || null })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || 'No se pudo actualizar');
        _cySAviso('Siembra marcada como cosechada', 'success');
        await _cySRenderTablaSiembras();
    } catch (e) { _cySAviso(e.message, 'error'); }
}

// ─── Rentabilidad: margen por hectárea, ya calculado por la base de datos ─────

async function loadRentabilidad(container) {
    container.innerHTML = `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <h1><i class="fas fa-chart-line"></i> Rentabilidad por Campaña</h1>
            </div>
        </div>
        <div class="app-content">
            <div id="rent-resumen" class="stats-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:20px;"></div>
            <div id="rent-tabla" style="overflow-x:auto;"><div class="loading-state"><i class="fas fa-spinner fa-spin"></i> Calculando…</div></div>

            <h3 style="margin:28px 0 12px;font-size:1rem;color:#1e293b;"><i class="fas fa-user-check" style="color:#2e7d32;"></i> Equipo de Monitoreo — últimos 30 días</h3>
            <div id="rent-auxiliares" style="overflow-x:auto;"><div class="loading-state"><i class="fas fa-spinner fa-spin"></i> Cargando…</div></div>
        </div>
    `;
    await _rentCargar();
    await _rentCargarAuxiliares();
}

// KPIs de auxiliares de Monitoreo (evaluaciones, lotes cubiertos, % de
// hallazgos nivel Alto y última evaluación) — para que Ricardo vea de un
// vistazo quién está activo en el campo y quién detecta más problemas.
async function _rentCargarAuxiliares() {
    const cont = document.getElementById('rent-auxiliares');
    try {
        const res = await fetch('/api/monitoreo/evaluaciones/resumen-auxiliares');
        const data = await res.json();
        if (!data.success && data.success !== undefined) throw new Error(data.message || 'Error al obtener el resumen');
        const filas = data.data || [];

        cont.innerHTML = `
            <table class="data-table">
                <thead><tr><th>Nombre</th><th>Rol</th><th>Evaluaciones (30d)</th><th>Lotes cubiertos (30d)</th><th>% Hallazgos nivel Alto</th><th>Última evaluación</th></tr></thead>
                <tbody>${filas.length ? filas.map((f) => `
                    <tr>
                        <td><strong>${_esc(f.tecnico_nombre)}</strong></td>
                        <td>${_esc(f.rol_etiqueta)}</td>
                        <td>${f.evaluaciones_30d}</td>
                        <td>${f.lotes_cubiertos_30d}</td>
                        <td>${f.pct_hallazgos_alto_30d != null ? f.pct_hallazgos_alto_30d + '%' : '—'}</td>
                        <td>${f.ultima_evaluacion ? new Date(f.ultima_evaluacion).toLocaleDateString('es-BO') : 'Sin evaluaciones'}</td>
                    </tr>
                `).join('') : '<tr><td colspan="6" style="text-align:center;padding:24px;color:#94a3b8;">No hay personal de Monitoreo registrado</td></tr>'}</tbody>
            </table>
        `;
    } catch (e) {
        cont.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><h3>Error</h3><p>${e.message}</p></div>`;
    }
}

async function _rentCargar() {
    const resumen = document.getElementById('rent-resumen');
    const tabla = document.getElementById('rent-tabla');
    try {
        const res = await fetch('/api/rentabilidad');
        const data = await res.json();
        if (!data.success) throw new Error(data.message || 'Error al calcular la rentabilidad');
        const filas = data.data || [];

        const suma = (campo) => filas.reduce((acc, f) => acc + (parseFloat(f[campo]) || 0), 0);
        const totalIngreso = suma('ingreso'), totalCosto = suma('costo_total'), totalMargen = suma('margen'), totalHa = suma('area_ha');

        resumen.innerHTML = `
            <div class="stat-card"><div class="stat-icon" style="background:#e3f2fd;color:#1565c0;"><i class="fas fa-hand-holding-dollar"></i></div>
                <div class="stat-info"><div class="stat-number">$${totalIngreso.toLocaleString('es-BO', { maximumFractionDigits: 0 })}</div><div class="stat-label">Ingreso total</div></div></div>
            <div class="stat-card"><div class="stat-icon" style="background:#fff3e0;color:#e65100;"><i class="fas fa-coins"></i></div>
                <div class="stat-info"><div class="stat-number">$${totalCosto.toLocaleString('es-BO', { maximumFractionDigits: 0 })}</div><div class="stat-label">Costo total</div></div></div>
            <div class="stat-card"><div class="stat-icon" style="background:${totalMargen >= 0 ? '#e8f5e9' : '#fbeaea'};color:${totalMargen >= 0 ? '#2e7d32' : '#a51c1c'};"><i class="fas fa-chart-line"></i></div>
                <div class="stat-info"><div class="stat-number">$${totalMargen.toLocaleString('es-BO', { maximumFractionDigits: 0 })}</div><div class="stat-label">Margen total</div></div></div>
            <div class="stat-card"><div class="stat-icon" style="background:#f3e5f5;color:#7b1fa2;"><i class="fas fa-ruler-combined"></i></div>
                <div class="stat-info"><div class="stat-number">${totalHa > 0 ? '$' + (totalMargen / totalHa).toLocaleString('es-BO', { maximumFractionDigits: 0 }) : '—'}</div><div class="stat-label">Margen promedio / ha</div></div></div>
        `;

        tabla.innerHTML = `
            <table class="data-table">
                <thead><tr><th>Campaña</th><th>Lote</th><th>Cultivo</th><th>Área (ha)</th><th>Rinde (tn/ha)</th><th>Ingreso</th><th>Costo</th><th>Margen</th><th>Margen/ha</th></tr></thead>
                <tbody>${filas.length ? filas.map((f) => `
                    <tr>
                        <td>${_esc(f.campania)}</td>
                        <td><strong>${_esc(f.lote)}</strong></td>
                        <td>${_esc(f.cultivo)}</td>
                        <td>${f.area_ha != null ? Number(f.area_ha).toFixed(2) : '—'}</td>
                        <td>${f.rendimiento_tn_ha != null ? Number(f.rendimiento_tn_ha).toFixed(2) : '—'}</td>
                        <td>$${Number(f.ingreso || 0).toLocaleString('es-BO', { maximumFractionDigits: 0 })}</td>
                        <td>$${Number(f.costo_total || 0).toLocaleString('es-BO', { maximumFractionDigits: 0 })}</td>
                        <td style="color:${f.margen >= 0 ? '#2e7d32' : '#c62828'};font-weight:700;">$${Number(f.margen || 0).toLocaleString('es-BO', { maximumFractionDigits: 0 })}</td>
                        <td>${f.margen_por_ha != null ? '$' + Number(f.margen_por_ha).toLocaleString('es-BO', { maximumFractionDigits: 0 }) : '—'}</td>
                    </tr>
                `).join('') : '<tr><td colspan="9" style="text-align:center;padding:24px;color:#94a3b8;">Sin siembras con datos aún — necesitan cosecha registrada para calcular margen</td></tr>'}</tbody>
            </table>
        `;
    } catch (e) {
        tabla.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><h3>Error</h3><p>${e.message}</p></div>`;
    }
}

// ─── Costos de la Siembra (Contador) ──────────────────────────────────────────

async function loadCostosSiembra(container) {
    container.innerHTML = `
        <div class="app-header">
            <div class="header-title">
                <button class="mobile-menu-btn" onclick="toggleMobileMenu()"><i class="fas fa-bars"></i></button>
                <h1><i class="fas fa-coins"></i> Costos de la Siembra</h1>
            </div>
        </div>
        <div class="app-content">
            <div class="cys-card">
                <label style="display:block;font-size:.78rem;font-weight:600;color:#475569;margin-bottom:4px;">Siembra</label>
                <select id="costo-siembra-select" style="width:100%;max-width:420px;padding:9px 10px;border:1px solid #cbd5e1;border-radius:8px;" onchange="_costoCargar()">
                    <option value="">Seleccione una siembra...</option>
                </select>
            </div>
            <div id="costo-form-panel" style="display:none;">
                <div class="cys-card">
                    <h3 style="margin:0 0 12px;font-size:1rem;"><i class="fas fa-plus-circle"></i> Nuevo costo</h3>
                    <div class="cys-form-grid">
                        <div><label>Fecha</label><input id="costo-fecha" type="date"></div>
                        <div><label>Tipo</label><select id="costo-tipo">
                            <option value="maquinaria">Maquinaria</option><option value="mano_obra">Mano de obra</option>
                            <option value="servicio">Servicio</option><option value="flete">Flete</option><option value="otro">Otro</option>
                        </select></div>
                        <div><label>Descripción</label><input id="costo-descripcion" placeholder="Ej: Rastreado"></div>
                        <div><label>Proveedor</label><input id="costo-proveedor"></div>
                        <div><label>Hectáreas</label><input id="costo-ha" type="number" step="0.01"></div>
                        <div><label>Monto</label><input id="costo-monto" type="number" step="0.01"></div>
                    </div>
                    <button class="btn-action success" onclick="_costoCrear()"><i class="fas fa-save"></i> Registrar costo</button>
                </div>
                <div class="cys-card">
                    <h3 style="margin:0 0 12px;font-size:1rem;">Costos registrados</h3>
                    <div id="costo-tabla" style="overflow-x:auto;"></div>
                </div>
            </div>
        </div>
    `;
    try {
        const res = await fetch('/api/siembras');
        const data = await res.json();
        const select = document.getElementById('costo-siembra-select');
        (data.data || []).forEach((s) => {
            select.innerHTML += `<option value="${s.id}">${_esc(s.lote_nombre)} · ${_esc(s.campania_codigo)} · ${_esc(s.cultivo)}</option>`;
        });
    } catch (e) { console.error(e); }
}

async function _costoCargar() {
    const siembraId = document.getElementById('costo-siembra-select').value;
    const panel = document.getElementById('costo-form-panel');
    if (!siembraId) { panel.style.display = 'none'; return; }
    panel.style.display = 'block';
    await _costoRenderTabla(siembraId);
}

async function _costoRenderTabla(siembraId) {
    const cont = document.getElementById('costo-tabla');
    try {
        const res = await fetch(`/api/siembras/${siembraId}/costos`);
        const data = await res.json();
        const costos = data.success ? data.data : [];
        const total = costos.reduce((acc, c) => acc + (parseFloat(c.monto) || 0), 0);
        cont.innerHTML = `
            <table class="data-table">
                <thead><tr><th>Fecha</th><th>Tipo</th><th>Descripción</th><th>Proveedor</th><th>Ha</th><th>Monto</th></tr></thead>
                <tbody>${costos.length ? costos.map((c) => `
                    <tr>
                        <td>${new Date(c.fecha).toLocaleDateString()}</td>
                        <td>${_esc(c.tipo)}</td>
                        <td>${_esc(c.descripcion || '—')}</td>
                        <td>${_esc(c.proveedor || '—')}</td>
                        <td>${c.ha != null ? c.ha : '—'}</td>
                        <td>$${Number(c.monto).toLocaleString('es-BO', { minimumFractionDigits: 2 })}</td>
                    </tr>
                `).join('') : '<tr><td colspan="6" style="text-align:center;padding:24px;color:#94a3b8;">Sin costos registrados</td></tr>'}</tbody>
                ${costos.length ? `<tfoot><tr><td colspan="5" style="text-align:right;font-weight:700;">Total</td><td style="font-weight:700;">$${total.toLocaleString('es-BO', { minimumFractionDigits: 2 })}</td></tr></tfoot>` : ''}
            </table>
        `;
    } catch (e) {
        cont.innerHTML = `<div class="empty-state"><p>${e.message}</p></div>`;
    }
}

async function _costoCrear() {
    const siembraId = document.getElementById('costo-siembra-select').value;
    try {
        const body = {
            fecha: document.getElementById('costo-fecha').value,
            tipo: document.getElementById('costo-tipo').value,
            descripcion: document.getElementById('costo-descripcion').value.trim(),
            proveedor: document.getElementById('costo-proveedor').value.trim(),
            ha: document.getElementById('costo-ha').value || null,
            monto: document.getElementById('costo-monto').value
        };
        const res = await fetch(`/api/siembras/${siembraId}/costos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || 'No se pudo registrar el costo');
        _cySAviso('Costo registrado', 'success');
        document.getElementById('costo-descripcion').value = '';
        document.getElementById('costo-monto').value = '';
        await _costoRenderTabla(siembraId);
    } catch (e) { _cySAviso(e.message, 'error'); }
}

window.loadCampaniasSiembras = loadCampaniasSiembras;
window._cySCambiarTab = _cySCambiarTab;
window._cySCrearCampania = _cySCrearCampania;
window._cySActivarCampania = _cySActivarCampania;
window._cySCrearSiembra = _cySCrearSiembra;
window._cySCosechar = _cySCosechar;
window.loadRentabilidad = loadRentabilidad;
window.loadCostosSiembra = loadCostosSiembra;
window._costoCargar = _costoCargar;
window._costoCrear = _costoCrear;

// ═══════════════════════════════════════════════════════════════════════════════
// MODO OSCURO (DARK MODE TOGGLE)
// ═══════════════════════════════════════════════════════════════════════════════

function initTheme() {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
        document.documentElement.classList.add('dark-mode');
        const toggleBtn = document.getElementById('theme-toggle');
        if (toggleBtn) {
            toggleBtn.innerHTML = '<i class="fas fa-sun"></i>';
        }
    }
}

function toggleTheme() {
    document.documentElement.classList.toggle('dark-mode');
    const toggleBtn = document.getElementById('theme-toggle');
    const isDark = document.documentElement.classList.contains('dark-mode');

    if (isDark) {
        localStorage.setItem('theme', 'dark');
        if (toggleBtn) toggleBtn.innerHTML = '<i class="fas fa-sun"></i>';
    } else {
        localStorage.setItem('theme', 'light');
        if (toggleBtn) toggleBtn.innerHTML = '<i class="fas fa-moon"></i>';
    }
}

// Inicializar al cargar el script o la pagina
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTheme);
} else {
    initTheme();
}
window.toggleTheme = toggleTheme;

// ═══════════════════════════════════════════════════════════════════════════════
// LOADERS DE MAPAS (SPA NATIVO) - LA SIERRA 360
// ═══════════════════════════════════════════════════════════════════════════════

async function loadMapas(container) {
    const loaded = await loadPartialView('mapas/mapas.html', container);
    console.log('[SPA] loadMapas HTML Loaded:', loaded, 'MapasModuleExists:', !!window.MapasModule);
    if (loaded && window.MapasModule) {
        window.MapasModule.inicializarVisorMapa();
    } else if (loaded && !window.MapasModule) {
        console.error('[SPA] Error: El HTML cargó pero window.MapasModule no está en memoria. ¿Olvidaste incluir mapas.js en erp.html o hacer F5?');
    }
}

async function loadMapasEditor(container) {
    const loaded = await loadPartialView('mapas/mapas-editor.html', container);
    console.log('[SPA] loadMapasEditor HTML Loaded:', loaded, 'MapasModuleExists:', !!window.MapasModule);
    if (loaded && window.MapasModule) {
        window.MapasModule.inicializarEditorMapas();
    } else if (loaded && !window.MapasModule) {
        console.error('[SPA] Error: El HTML cargó pero window.MapasModule no está en memoria.');
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// CALENDARIO AGRÍCOLA
// ═══════════════════════════════════════════════════════════════════════════════

async function loadCalendario(container) {
    const loaded = await loadPartialView('calendario.html', container);
    console.log('[SPA] loadCalendario HTML Loaded:', loaded, 'CalendarioModuleExists:', !!window.CalendarioModule);
    if (loaded && window.CalendarioModule) {
        window.CalendarioModule.inicializar();
    } else if (loaded && !window.CalendarioModule) {
        console.error('[SPA] Error: El HTML cargó pero window.CalendarioModule no está en memoria. ¿Falta calendario.js en erp.html?');
    }
}

async function loadInventarioStockIngreso(container) {
    const loaded = await loadPartialView('inventario/stock-ingreso.html', container);
    if (loaded && window.InventarioModule) {
        window.InventarioModule.initStockIngreso();
    }
}

async function loadInventarioValorizar(container) {
    const loaded = await loadPartialView('inventario/valorizar-lotes.html', container);
    if (loaded && window.InventarioModule) {
        window.InventarioModule.initValorizarLotes();
    }
}

// ═══════════════════════════════════════════════════════════════════════════════
// COSECHA — ÓRDENES DE CARGA
// ═══════════════════════════════════════════════════════════════════════════════

async function loadCosechaOcLista(container) {
    await loadPartialView('cosecha/ordenes-carga-lista.html', container);
}

async function loadCosechaOcForm(container) {
    await loadPartialView('cosecha/ordenes-carga-form.html', container);
}

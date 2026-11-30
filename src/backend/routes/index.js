/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * ÍNDICE DE RUTAS - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Centraliza y configura todas las rutas de la API.
 *
 * Rutas disponibles:
 * - /api/auth/*          - Autenticación (login, logout, sesión)
 * - /api/usuarios/*      - Gestión de usuarios
 * - /api/ordenes/*       - Órdenes de Aplicación (OA)
 * - /api/inventario/*    - Inventario de productos
 * - /api/notas-salida/*  - Notas de Salida (NS)
 * - /api/devoluciones/*  - Devoluciones (DEV)
 * - /api/descargos/*     - Descargos de Agroquímicos (DA)
 *
 * @version 2.0.0
 * @date 2026-01-29
 */

const createAuthRoutes = require('./authRoutes');
const createUsuarioRoutes = require('./usuarioRoutes');
const createOrdenRoutes = require('./ordenRoutes');
const createInventarioRoutes = require('./inventarioRoutes');
const createNotaSalidaRoutes = require('./notaSalidaRoutes');
const createDevolucionRoutes = require('./devolucionRoutes');
const createDescargoRoutes = require('./descargoRoutes');
const createSistemaRoutes = require('./sistemaRoutes');
const createReporteTractorRoutes = require('./reporteTractorRoutes');
const createTractorGestionRoutes = require('./tractorGestionRoutes');
const createFallasRoutes = require('./fallasRoutes');
const createNotificacionPushRoutes = require('./notificacionPushRoutes');
const createSentinelRoutes = require('./sentinelRoutes');
const createCalendarioRoutes = require('./calendarioRoutes');
const mapasRoutes = require('./mapasRoutes');
const fitosanitarioRoutes = require('./fitosanitarioRoutes');
const createPdfRoutes = require('./pdfRoutes');
const createPrecipitacionesRoutes = require('./precipitacionesRoutes');
const transcripcionRoutes = require('./transcripcionRoutes');
const cosechaRoutes = require('./cosechaRoutes');
const perfilRoutes = require('./perfilRoutes');
const campaniasRoutes = require('./campaniasRoutes');
const inventarioGeneralRoutes = require('./inventarioGeneralRoutes');

/**
 * Configura todas las rutas de la aplicación
 * @param {Express} app - Instancia de Express
 * @param {Object} controllers - Controladores del sistema
 */
function setupRoutes(app, controllers) {
    console.log('\n  Configurando rutas API...\n');

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE AUTENTICACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    if (controllers.authController) {
        const authRoutes = createAuthRoutes(controllers.authController);
        app.use('/api/auth', authRoutes);
        console.log('        ✓ /api/auth/*');
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE USUARIOS
    // ═══════════════════════════════════════════════════════════════════════════

    if (controllers.usuarioController) {
        const usuarioRoutes = createUsuarioRoutes(controllers.usuarioController);
        app.use('/api/usuarios', usuarioRoutes);
        console.log('        ✓ /api/usuarios/*');
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE ÓRDENES DE APLICACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    if (controllers.ordenController) {
        const ordenRoutes = createOrdenRoutes(controllers.ordenController);
        app.use('/api/ordenes', ordenRoutes);
        console.log('        ✓ /api/ordenes/*');
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE INVENTARIO
    // ═══════════════════════════════════════════════════════════════════════════

    if (controllers.productoController) {
        const inventarioRoutes = createInventarioRoutes(controllers.productoController);
        app.use('/api/inventario', inventarioRoutes);
        console.log('        ✓ /api/inventario/*');
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE NOTAS DE SALIDA (NS)
    // ═══════════════════════════════════════════════════════════════════════════

    if (controllers.nsController) {
        const nsRoutes = createNotaSalidaRoutes(controllers.nsController);
        app.use('/api/notas-salida', nsRoutes);
        console.log('        ✓ /api/notas-salida/*');
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE DEVOLUCIONES (DEV)
    // ═══════════════════════════════════════════════════════════════════════════

    if (controllers.devController) {
        const devRoutes = createDevolucionRoutes(controllers.devController);
        app.use('/api/devoluciones', devRoutes);
        console.log('        ✓ /api/devoluciones/*');
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE DESCARGOS DE AGROQUÍMICOS (DA)
    // ═══════════════════════════════════════════════════════════════════════════

    if (controllers.daController) {
        const daRoutes = createDescargoRoutes(controllers.daController);
        app.use('/api/descargos', daRoutes);
        console.log('        ✓ /api/descargos/*');
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE TRACTORES
    // ═══════════════════════════════════════════════════════════════════════════

    if (controllers.reporteTractorController) {
        const tractorRoutes = createReporteTractorRoutes(controllers.reporteTractorController);
        app.use('/api/tractores', tractorRoutes);
        console.log('        ✓ /api/tractores/*');
    }

    if (controllers.tractorController) {
        const gestionTractorRoutes = createTractorGestionRoutes(controllers.tractorController);
        app.use('/api/tractores-gestion', gestionTractorRoutes);
        console.log('        ✓ /api/tractores-gestion/*');
    }

    if (controllers.fallaRecurrenteController) {
        const fallasRoutes = createFallasRoutes(controllers.fallaRecurrenteController);
        app.use('/api/fallas', fallasRoutes);
        console.log('        ✓ /api/fallas/*');
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE ADMINISTRACIÓN DEL SISTEMA (SYSADMIN)
    // ═══════════════════════════════════════════════════════════════════════════

    const sistemaRoutes = createSistemaRoutes();
    app.use('/api/sistema', sistemaRoutes);
    console.log('        ✓ /api/sistema/*');

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE NOTIFICACIONES PUSH
    // ═══════════════════════════════════════════════════════════════════════════

    if (controllers.notificacionPushController) {
        const notificacionPushRoutes = createNotificacionPushRoutes(controllers.notificacionPushController);
        app.use('/api/notificaciones', notificacionPushRoutes);
        console.log('        ✓ /api/notificaciones/*');
    }

    if (controllers.sentinelController) {
        const sentinelRoutes = createSentinelRoutes(controllers.sentinelController);
        app.use('/api/sentinel', sentinelRoutes);
        console.log('        ✓ /api/sentinel/*');
    }

    if (controllers.calendarioController) {
        const calendarioRoutes = createCalendarioRoutes(controllers.calendarioController);
        app.use('/api/calendario', calendarioRoutes);
        console.log('        ✓ /api/calendario/*');
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE MAPAS DE LOTES
    // ═══════════════════════════════════════════════════════════════════════════
    app.use('/api/mapas', mapasRoutes);
    console.log('        ✓ /api/mapas/*');

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE MONITOREO (app móvil) — internamente el módulo sigue llamándose
    // "fitosanitario" (tablas, archivo de rutas), pero la URL pública usa
    // /api/monitoreo para no confundirlo con Aplicaciones Fitosanitarias.
    // ═══════════════════════════════════════════════════════════════════════════
    app.use('/api/monitoreo', fitosanitarioRoutes);
    console.log('        ✓ /api/monitoreo/*');

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE GENERACIÓN DE PDF
    // ═══════════════════════════════════════════════════════════════════════════

    if (controllers.pdfController) {
        const pdfRoutes = createPdfRoutes(controllers.pdfController);
        app.use('/api/pdf', pdfRoutes);
        console.log('        ✓ /api/pdf/*');

        // Vista de trazabilidad (para el QR de los PDFs)
        app.get('/api/trazabilidad/:numero', (req, res) =>
            controllers.pdfController.trazabilidad(req, res)
        );
        console.log('        ✓ /api/trazabilidad/:numero');
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE PRECIPITACIONES (ANÁLISIS DE CLIMA)
    // ═══════════════════════════════════════════════════════════════════════════

    if (controllers.precipitacionController) {
        const precipitacionesRoutes = createPrecipitacionesRoutes(controllers.precipitacionController);
        app.use('/api/precipitaciones', precipitacionesRoutes);
        console.log('        ✓ /api/precipitaciones/*');
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE TRANSCRIPCIÓN DE VOZ (hsware-whisper)
    // ═══════════════════════════════════════════════════════════════════════════
    app.use('/api/transcripcion', transcripcionRoutes);
    console.log('        ✓ /api/transcripcion/*');

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE COSECHA — ÓRDENES DE CARGA
    // ═══════════════════════════════════════════════════════════════════════════
    app.use('/api/cosecha', cosechaRoutes());
    console.log('        ✓ /api/cosecha/*');

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE PERFIL DE USUARIO + BUZÓN DE SUGERENCIAS (app móvil y web)
    // ═══════════════════════════════════════════════════════════════════════════
    app.use('/api/perfil', perfilRoutes);
    console.log('        ✓ /api/perfil/*');

    // ═══════════════════════════════════════════════════════════════════════════
    // INVENTARIO GENERAL (equipos, herramientas y bienes, con fotos)
    // ═══════════════════════════════════════════════════════════════════════════
    app.use('/api/inventario-general', inventarioGeneralRoutes);
    console.log('        ✓ /api/inventario-general/*');

    // ═══════════════════════════════════════════════════════════════════════════
    // TRANSPORTE AUTORIZADO DE LA COSECHA (carnets con QR; /t/:token es público)
    // ═══════════════════════════════════════════════════════════════════════════
    const transporte = require('./transporteRoutes');
    app.use('/api/transporte', transporte.router);
    app.use('/t', transporte.publico);
    console.log('        ✓ /api/transporte/*, /t/:token');

    // Combustible: ingresos al tanque, vales de salida y saldo (migración 035)
    // Catálogo de formatos (código, revisión) para los PDF que arma el navegador
    app.get('/api/documentos/formatos', require('../middlewares/auth').requireAuth, (req, res) => {
        const { EMPRESA, FORMATOS } = require('../config/documentos');
        res.json({ success: true, data: { empresa: EMPRESA, formatos: FORMATOS } });
    });

    app.use('/api/combustible', require('./combustibleRoutes'));
    console.log('        ✓ /api/combustible/*');

    // Casas comerciales: catálogo de proveedores de agroquímicos (migración 052)
    app.use('/api/casas-comerciales', require('./casaComercialRoutes'));
    console.log('        ✓ /api/casas-comerciales/*');

    // Personal y Comedor: raciones servidas y víveres (migración 036)
    app.use('/api/comedor', require('./comedorRoutes'));
    console.log('        ✓ /api/comedor/*');

    // Producción: planificación, preparación del área y siembra (migración 038)
    app.use('/api/produccion', require('./produccionRoutes'));
    console.log('        ✓ /api/produccion/*');

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE CAMPAÑAS, SIEMBRAS, COSTOS Y RENTABILIDAD
    // ═══════════════════════════════════════════════════════════════════════════
    app.use('/api', campaniasRoutes);
    console.log('        ✓ /api/campanias, /api/siembras, /api/rentabilidad');

    console.log('\n  ✓ Rutas configuradas correctamente\n');
}

module.exports = {
    setupRoutes,
    createAuthRoutes,
    createUsuarioRoutes,
    createOrdenRoutes,
    createInventarioRoutes,
    createNotaSalidaRoutes,
    createDevolucionRoutes,
    createDescargoRoutes,
    createReporteTractorRoutes,
    createTractorGestionRoutes,
    createFallasRoutes,
    createNotificacionPushRoutes,
    createSentinelRoutes
};

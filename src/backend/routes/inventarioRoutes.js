/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: INVENTARIO (PRODUCTOS) - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Endpoints REST para gestión de Inventario:
 *
 * CONSULTA:
 * GET    /api/inventario/productos              - Listar productos
 * GET    /api/inventario/productos/buscar       - Buscar productos
 * GET    /api/inventario/productos/stock-bajo   - Productos con stock bajo
 * GET    /api/inventario/productos/proximos-vencer - Próximos a vencer
 * GET    /api/inventario/productos/categoria/:cat - Por categoría
 * GET    /api/inventario/productos/:id          - Obtener por ID
 * GET    /api/inventario/estadisticas           - Estadísticas
 * GET    /api/inventario/categorias             - Listar categorías
 * GET    /api/inventario/unidades               - Listar unidades
 * GET    /api/inventario/movimientos            - Movimientos recientes
 * GET    /api/inventario/productos/:id/movimientos - Movimientos de producto
 *
 * CREACIÓN/EDICIÓN (gerente y administrativa):
 * POST   /api/inventario/productos              - Crear producto
 * PUT    /api/inventario/productos/:id          - Actualizar producto
 * DELETE /api/inventario/productos/:id          - Desactivar producto
 * POST   /api/inventario/productos/:id/reactivar - Reactivar producto
 * POST   /api/inventario/carga-masiva           - Carga masiva básica
 * POST   /api/inventario/carga-excel            - Carga masiva desde Excel
 * POST   /api/inventario/producto-individual    - Crear producto individual
 *
 * HISTORIAL (gerente ve todo, administrativa solo lo suyo):
 * GET    /api/inventario/historial-cargas       - Historial de cargas
 * GET    /api/inventario/historial-cargas/:id   - Detalle de una carga
 * GET    /api/inventario/productos-usuario/:id  - Productos por usuario
 *
 * ANÁLISIS (gerente y administrativa):
 * GET    /api/inventario/analisis               - Análisis de stock
 *
 * STOCK (solo gerente):
 * POST   /api/inventario/productos/:id/ingreso  - Ingresar stock
 * POST   /api/inventario/productos/:id/salida   - Retirar stock
 * POST   /api/inventario/productos/:id/ajuste   - Ajustar stock
 *
 * @version 2.0.0
 * @date 2026-02-04
 */

const express = require('express');
const {
    requireAuth,
    requirePermiso,
    requireGerente,
    PERMISOS
} = require('../middlewares/auth');
const InventarioPdfService = require('../services/InventarioPdfService');
const TrazabilidadInventarioService = require('../services/TrazabilidadInventarioService');

/**
 * Crea el router de inventario
 * @param {ProductoController} productoController - Controlador de productos
 * @returns {express.Router}
 */
function createInventarioRoutes(productoController) {
    const router = express.Router();

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE CONSULTA (todos los usuarios autenticados)
    // ═══════════════════════════════════════════════════════════════════════════

    // Listar categorías
    router.get(
        '/categorias',
        requireAuth,
        (req, res) => productoController.listarCategorias(req, res)
    );

    // Listar unidades
    router.get(
        '/unidades',
        requireAuth,
        (req, res) => productoController.listarUnidades(req, res)
    );

    // Listar monedas
    router.get(
        '/monedas',
        requireAuth,
        (req, res) => productoController.listarMonedas(req, res)
    );

    // Estadísticas del inventario
    router.get(
        '/estadisticas',
        requireAuth,
        (req, res) => productoController.estadisticas(req, res)
    );

    // Movimientos recientes
    router.get(
        '/movimientos',
        requireAuth,
        (req, res) => productoController.listarMovimientos(req, res)
    );

    // Buscar productos
    router.get(
        '/productos/buscar',
        requireAuth,
        (req, res) => productoController.buscar(req, res)
    );

    // Productos con stock bajo
    router.get(
        '/productos/stock-bajo',
        requireAuth,
        (req, res) => productoController.listarStockBajo(req, res)
    );

    // Productos próximos a vencer
    router.get(
        '/productos/proximos-vencer',
        requireAuth,
        (req, res) => productoController.listarProximosVencer(req, res)
    );

    // Productos por categoría
    router.get(
        '/productos/categoria/:categoria',
        requireAuth,
        (req, res) => productoController.listarPorCategoria(req, res)
    );

    // Listar todos los productos
    router.get(
        '/productos',
        requireAuth,
        (req, res) => productoController.listar(req, res)
    );

    // Obtener producto por ID
    router.get(
        '/productos/:id',
        requireAuth,
        (req, res) => productoController.obtenerPorId(req, res)
    );

    // Movimientos de un producto
    router.get(
        '/productos/:id/movimientos',
        requireAuth,
        (req, res) => productoController.listarMovimientosProducto(req, res)
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE CREACIÓN/EDICIÓN (solo gerente)
    // ═══════════════════════════════════════════════════════════════════════════

    // Crear producto
    router.post(
        '/productos',
        requireAuth,
        requirePermiso(PERMISOS.INV_CARGAR),
        (req, res) => productoController.crear(req, res)
    );

    // Actualizar producto
    router.put(
        '/productos/:id',
        requireAuth,
        requirePermiso(PERMISOS.INV_MODIFICAR),
        (req, res) => productoController.actualizar(req, res)
    );

    // Desactivar producto
    router.delete(
        '/productos/:id',
        requireAuth,
        requirePermiso(PERMISOS.INV_MODIFICAR),
        (req, res) => productoController.desactivar(req, res)
    );

    // Reactivar producto
    router.post(
        '/productos/:id/reactivar',
        requireAuth,
        requirePermiso(PERMISOS.INV_MODIFICAR),
        (req, res) => productoController.reactivar(req, res)
    );

    // Carga masiva básica
    router.post(
        '/carga-masiva',
        requireAuth,
        requirePermiso(PERMISOS.INV_CARGAR),
        (req, res) => productoController.cargaMasiva(req, res)
    );

    // Carga masiva desde Excel (con historial)
    router.post(
        '/carga-excel',
        requireAuth,
        requirePermiso(PERMISOS.INV_CARGA_MASIVA),
        (req, res) => productoController.cargaDesdeExcel(req, res)
    );

    // Crear producto individual (con historial)
    router.post(
        '/producto-individual',
        requireAuth,
        requirePermiso(PERMISOS.INV_CARGAR),
        (req, res) => productoController.crearProductoIndividual(req, res)
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE HISTORIAL
    // ═══════════════════════════════════════════════════════════════════════════

    // Historial de cargas
    router.get(
        '/historial-cargas',
        requireAuth,
        requirePermiso(PERMISOS.INV_CARGAR),
        (req, res) => productoController.obtenerHistorialCargas(req, res)
    );

    // Detalle de una carga
    router.get(
        '/historial-cargas/:id',
        requireAuth,
        requirePermiso(PERMISOS.INV_CARGAR),
        (req, res) => productoController.obtenerDetalleCarga(req, res)
    );

    // Productos agregados por un usuario
    router.get(
        '/productos-usuario/:usuarioId',
        requireAuth,
        requirePermiso(PERMISOS.INV_HISTORIAL),
        (req, res) => productoController.obtenerProductosPorUsuario(req, res)
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE ANÁLISIS
    // ═══════════════════════════════════════════════════════════════════════════

    // Análisis de stock
    router.get(
        '/analisis',
        requireAuth,
        requirePermiso(PERMISOS.INV_ANALISIS),
        (req, res) => productoController.obtenerAnalisisStock(req, res)
    );

    // Trazabilidad: qué producto salió y en qué orden de aplicación se usó (solo lectura)
    // ?desde=YYYY-MM-DD&hasta=YYYY-MM-DD&campania=INVIERNO&producto_id=12
    const filtrosTrazabilidad = (q) => ({
        desde: /^\d{4}-\d{2}-\d{2}$/.test(q.desde || '') ? q.desde : null,
        hasta: /^\d{4}-\d{2}-\d{2}$/.test(q.hasta || '') ? q.hasta : null,
        campania: q.campania ? String(q.campania).slice(0, 20) : null,
        producto_id: parseInt(q.producto_id, 10) || null
    });
    router.get(
        '/trazabilidad',
        requireAuth,
        requirePermiso(PERMISOS.INV_VER),
        async (req, res) => {
            try {
                res.json({ success: true, data: await TrazabilidadInventarioService.consultar(filtrosTrazabilidad(req.query)) });
            } catch (error) {
                console.error('Error en trazabilidad de inventario:', error.message);
                res.status(500).json({ success: false, error: 'No se pudo armar la trazabilidad' });
            }
        }
    );
    router.get(
        '/trazabilidad/excel',
        requireAuth,
        requirePermiso(PERMISOS.INV_VER),
        async (req, res) => {
            try {
                const buf = await TrazabilidadInventarioService.excel(filtrosTrazabilidad(req.query), req.session.nombreCompleto || req.session.username || '');
                const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
                res.set({
                    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    'Content-Disposition': `attachment; filename="trazabilidad_insumos_${hoy}.xlsx"`,
                    'Content-Length': buf.length
                });
                res.send(buf);
            } catch (error) {
                console.error('Error en Excel de trazabilidad:', error.message);
                res.status(500).json({ success: false, error: 'No se pudo generar el Excel' });
            }
        }
    );

    // PDF del inventario actual (?solo_con_stock=1 para omitir los que están en 0)
    router.get(
        '/reporte-pdf',
        requireAuth,
        requirePermiso(PERMISOS.INV_VER),
        async (req, res) => {
            try {
                const pdf = await InventarioPdfService.generar({
                    soloConStock: req.query.solo_con_stock === '1',
                    usuario: req.session.nombreCompleto || req.session.username || ''
                });
                const sello = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
                res.set({
                    'Content-Type': 'application/pdf',
                    'Content-Disposition': `attachment; filename="inventario_${sello}.pdf"`,
                    'Content-Length': pdf.length
                });
                res.send(pdf);
            } catch (error) {
                console.error('Error al generar PDF de inventario:', error.message);
                res.status(500).json({ success: false, error: 'No se pudo generar el PDF del inventario' });
            }
        }
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // RUTAS DE STOCK (solo gerente)
    // ═══════════════════════════════════════════════════════════════════════════

    // Ingresar stock
    router.post(
        '/productos/:id/ingreso',
        requireAuth,
        requirePermiso(PERMISOS.INV_CARGAR),
        (req, res) => productoController.ingresarStock(req, res)
    );

    // Retirar stock
    router.post(
        '/productos/:id/salida',
        requireAuth,
        requirePermiso(PERMISOS.INV_MODIFICAR),
        (req, res) => productoController.retirarStock(req, res)
    );

    // Ajustar stock
    router.post(
        '/productos/:id/ajuste',
        requireAuth,
        requirePermiso(PERMISOS.INV_MODIFICAR),
        (req, res) => productoController.ajustarStock(req, res)
    );

    // Obtener lotes pendientes de valorización
    router.get(
        '/lotes/pendientes',
        requireAuth,
        requirePermiso(PERMISOS.INV_CARGAR),
        (req, res) => productoController.listarLotesPendientes(req, res)
    );

    // Valorizar un lote pendiente
    router.post(
        '/lotes/:id/valorizar',
        requireAuth,
        requirePermiso(PERMISOS.INV_MODIFICAR),
        (req, res) => productoController.valorizarLote(req, res)
    );

    return router;
}

module.exports = createInventarioRoutes;

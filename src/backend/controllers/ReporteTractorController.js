/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONTROLADOR: REPORTE TRACTOR - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Maneja peticiones HTTP para reportes de tractores.
 *
 * @version 1.0.0
 * @date 2026-03-06
 */

class ReporteTractorController {
    /**
     * Constructor
     * @param {ReporteTractorService} reporteTractorService
     */
    constructor(reporteTractorService) {
        this.reporteTractorService = reporteTractorService;
    }

    /**
     * GET /api/tractores/reportes
     * Obtiene todos los reportes (o filtra por usuario si no es gerente/admin)
     */
    async listar(req, res) {
        try {
            const { rol, userId } = req.session;
            let reportes = [];

            // Si es gerente o administrador (Mayerly), ven todos
            if (rol === 'gerente' || rol === 'administrador') {
                reportes = await this.reporteTractorService.obtenerTodos();
            } else {
                // Si es técnico (Franklin), solo ve los suyos
                reportes = await this.reporteTractorService.obtenerPorUsuario(userId);
            }

            return res.json({
                success: true,
                data: reportes.map(r => typeof r.toJSON === 'function' ? r.toJSON() : r)
            });

        } catch (error) {
            console.error('Error al listar reportes de tractores:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error al obtener reportes de tractores'
            });
        }
    }

    /**
     * POST /api/tractores/reporte
     * Crea un nuevo reporte
     */
    async crear(req, res) {
        try {
            const usuarioId = req.session.userId;
            const datos = req.body;

            // Si hay un archivo (multer), guardamos la ruta
            if (req.file) {
                // Generamos una ruta web accesible: /public/uploads/tractores/nombre-archivo.ext
                datos.foto_url = `/public/uploads/tractores/${req.file.filename}`;
            }

            const resultado = await this.reporteTractorService.crearReporte(datos, usuarioId);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    errores: resultado.errores
                });
            }

            return res.status(201).json({
                success: true,
                message: 'Reporte de tractor creado exitosamente',
                data: typeof resultado.reporte.toJSON === 'function' ? resultado.reporte.toJSON() : resultado.reporte
            });

        } catch (error) {
            console.error('Error al crear reporte de tractor:', error.message);
            return res.status(500).json({
                success: false,
                error: 'Error interno al crear el reporte'
            });
        }
    }
}

module.exports = ReporteTractorController;

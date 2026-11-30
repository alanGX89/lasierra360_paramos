/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONTROLADOR: FALLAS RECURRENTES - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Maneja peticiones HTTP para el catálogo de fallas.
 *
 * @version 1.0.0
 * @date 2026-03-07
 */

class FallaRecurrenteController {
    constructor(fallaService) {
        this.fallaService = fallaService;
    }

    async obtenerTodas(req, res) {
        try {
            const fallas = await this.fallaService.obtenerTodas();
            return res.json({
                success: true,
                data: fallas.map(f => f.toJSON())
            });
        } catch (error) {
            console.error('Error al obtener fallas:', error);
            return res.status(500).json({ success: false, error: 'Error del servidor' });
        }
    }

    async crear(req, res) {
        try {
            const resultado = await this.fallaService.crearFalla(req.body);

            if (!resultado.success) {
                return res.status(400).json({ success: false, errores: resultado.errores });
            }

            return res.status(201).json({
                success: true,
                message: 'Falla recurrente catalogada exitosamente',
                data: resultado.falla.toJSON()
            });

        } catch (error) {
            console.error('Error al crear falla:', error);
            return res.status(500).json({ success: false, error: 'Error interno' });
        }
    }

    async eliminar(req, res) {
        try {
            const id = parseInt(req.params.id);
            const resultado = await this.fallaService.eliminarFalla(id);

            if (!resultado.success) {
                return res.status(400).json({ success: false, errores: resultado.errores });
            }

            return res.json({ success: true, message: 'Falla eliminada exitosamente' });

        } catch (error) {
            console.error('Error al eliminar falla:', error);
            return res.status(500).json({ success: false, error: 'Error interno' });
        }
    }
}

module.exports = FallaRecurrenteController;

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONTROLADOR: TRACTOR - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Maneja peticiones HTTP para el catálogo de tractores.
 *
 * @version 1.0.0
 * @date 2026-03-07
 */

class TractorController {
    constructor(tractorService) {
        this.tractorService = tractorService;
    }

    async obtenerTodos(req, res) {
        try {
            const tractores = await this.tractorService.obtenerTodos();
            return res.json({
                success: true,
                data: tractores.map(t => t.toJSON())
            });
        } catch (error) {
            console.error('Error al obtener tractores:', error);
            return res.status(500).json({ success: false, error: 'Error del servidor' });
        }
    }

    async crear(req, res) {
        try {
            const datos = req.body;

            // Si hay un archivo (multer), guardamos la ruta
            if (req.file) {
                datos.foto_url = `/public/uploads/tractores/${req.file.filename}`;
            }

            const resultado = await this.tractorService.crearTractor(datos);

            if (!resultado.success) {
                return res.status(400).json({
                    success: false,
                    errores: resultado.errores
                });
            }

            return res.status(201).json({
                success: true,
                message: 'Tractor registrado exitosamente',
                data: resultado.tractor.toJSON()
            });

        } catch (error) {
            console.error('Error al crear tractor:', error);
            return res.status(500).json({ success: false, error: 'Error interno del servidor' });
        }
    }

    async actualizar(req, res) {
        try {
            const id = parseInt(req.params.id);
            const datos = req.body;

            // Si subió nueva foto, se actualiza
            if (req.file) {
                datos.foto_url = `/public/uploads/tractores/${req.file.filename}`;
            }

            const resultado = await this.tractorService.actualizarTractor(id, datos);

            if (!resultado.success) {
                return res.status(400).json({ success: false, errores: resultado.errores });
            }

            return res.json({
                success: true,
                message: 'Tractor actualizado exitosamente',
                data: resultado.tractor.toJSON()
            });

        } catch (error) {
            console.error('Error al actualizar tractor:', error);
            return res.status(500).json({ success: false, error: 'Error interno' });
        }
    }

    async agregarChofer(req, res) {
        try {
            const resultado = await this.tractorService.agregarChofer(parseInt(req.params.id), req.body && req.body.nombre);
            if (!resultado.success) return res.status(400).json({ success: false, errores: resultado.errores });
            return res.json({ success: true, data: resultado.tractor.toJSON() });
        } catch (error) {
            console.error('Error al agregar chofer:', error);
            return res.status(500).json({ success: false, error: 'Error interno' });
        }
    }

    async eliminar(req, res) {
        try {
            const id = parseInt(req.params.id);
            const resultado = await this.tractorService.eliminarTractor(id);

            if (!resultado.success) {
                return res.status(400).json({ success: false, errores: resultado.errores });
            }

            return res.json({
                success: true,
                message: 'Tractor eliminado exitosamente'
            });
        } catch (error) {
            console.error('Error al eliminar tractor:', error);
            return res.status(500).json({ success: false, error: 'Error interno' });
        }
    }
}

module.exports = TractorController;

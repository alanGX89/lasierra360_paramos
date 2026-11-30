/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SERVICIO: FALLA RECURRENTE - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Lógica de negocio para las fallas recurrentes.
 *
 * @version 1.0.0
 * @date 2026-03-07
 */

const { FallaRecurrente } = require('../models/FallaRecurrente');

class FallaRecurrenteService {
    constructor(fallaRecurrenteRepository) {
        this.fallaRecurrenteRepository = fallaRecurrenteRepository;
    }

    async obtenerTodas() {
        return await this.fallaRecurrenteRepository.obtenerTodas();
    }

    async crearFalla(datos) {
        try {
            const falla = new FallaRecurrente(datos);
            const validacion = falla.validar();

            if (!validacion.valido) {
                return { success: false, errores: validacion.errores, falla: null };
            }

            const nuevaFalla = await this.fallaRecurrenteRepository.crear(falla);

            return {
                success: true,
                errores: [],
                falla: nuevaFalla
            };
        } catch (error) {
            console.error('Error al crear falla concurrente:', error.message);
            return { success: false, errores: ['Error interno al crear la falla.'], falla: null };
        }
    }

    async actualizarFalla(id, datos) {
        try {
            const existente = await this.fallaRecurrenteRepository.obtenerPorId(id);
            if (!existente) {
                return { success: false, errores: ['Falla no encontrada'], falla: null };
            }

            const falla_actualizada = new FallaRecurrente({ ...existente, ...datos });
            const validacion = falla_actualizada.validar();

            if (!validacion.valido) {
                return { success: false, errores: validacion.errores, falla: null };
            }

            const actualizada = await this.fallaRecurrenteRepository.actualizar(id, falla_actualizada);

            return {
                success: true,
                errores: [],
                falla: actualizada
            };
        } catch (error) {
            console.error('Error al actualizar falla:', error.message);
            return { success: false, errores: ['Error interno al actualizar la falla.'], falla: null };
        }
    }

    async eliminarFalla(id) {
        try {
            const eliminado = await this.fallaRecurrenteRepository.eliminar(id);
            return { success: eliminado, errores: eliminado ? [] : ['Falla no encontrada o no se pudo eliminar.'] };
        } catch (error) {
            console.error('Error al eliminar falla:', error.message);
            return { success: false, errores: ['No se puede eliminar la falla (probablemente está en uso por un reporte).'] };
        }
    }
}

module.exports = FallaRecurrenteService;

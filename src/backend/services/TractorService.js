/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SERVICIO: TRACTOR - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Lógica de negocio para el catálogo de tractores.
 *
 * @version 1.0.0
 * @date 2026-03-07
 */

const { Tractor } = require('../models/Tractor');

class TractorService {
    constructor(tractorRepository) {
        this.tractorRepository = tractorRepository;
    }

    async obtenerTodos() {
        return await this.tractorRepository.obtenerTodos();
    }

    async obtenerActivos() {
        return await this.tractorRepository.obtenerActivos();
    }

    /** Suma un chofer a una máquina (desde el descargo, sin pasar por el catálogo) */
    async agregarChofer(id, nombre) {
        const limpio = String(nombre || '').trim();
        if (!limpio) return { success: false, errores: ['Escribe el nombre del chofer'] };
        const tractor = await this.tractorRepository.agregarChofer(id, limpio);
        if (!tractor) return { success: false, errores: ['Máquina no encontrada'] };
        return { success: true, tractor };
    }

    async crearTractor(datos) {
        try {
            const tractor = new Tractor(datos);
            const validacion = tractor.validar();

            if (!validacion.valido) {
                return { success: false, errores: validacion.errores, tractor: null };
            }

            const nuevoTractor = await this.tractorRepository.crear(tractor);

            return {
                success: true,
                errores: [],
                tractor: nuevoTractor
            };
        } catch (error) {
            console.error('Error al crear tractor:', error.message);
            // Manejar error de uk
            if (error.code === '23505') {
                return { success: false, errores: ['El identificador del tractor ya existe.'], tractor: null };
            }
            return { success: false, errores: ['Error interno al crear el tractor.'], tractor: null };
        }
    }

    async actualizarTractor(id, datos) {
        try {
            const existente = await this.tractorRepository.obtenerPorId(id);
            if (!existente) {
                return { success: false, errores: ['Tractor no encontrado'], tractor: null };
            }

            const tractor_actualizado = new Tractor({ ...existente, ...datos });
            const validacion = tractor_actualizado.validar();

            if (!validacion.valido) {
                return { success: false, errores: validacion.errores, tractor: null };
            }

            const actualizado = await this.tractorRepository.actualizar(id, tractor_actualizado);

            return {
                success: true,
                errores: [],
                tractor: actualizado
            };
        } catch (error) {
            console.error('Error al actualizar tractor:', error.message);
            if (error.code === '23505') {
                return { success: false, errores: ['El identificador del tractor ya existe.'], tractor: null };
            }
            return { success: false, errores: ['Error interno al actualizar el tractor.'], tractor: null };
        }
    }

    async eliminarTractor(id) {
        try {
            const existente = await this.tractorRepository.obtenerPorId(id);
            if (!existente) {
                return { success: false, errores: ['Tractor no encontrado'] };
            }

            const eliminado = await this.tractorRepository.delete(id);
            if (!eliminado) {
                return { success: false, errores: ['No se pudo eliminar el tractor'] };
            }

            return { success: true, errores: [] };
        } catch (error) {
            console.error('Error al eliminar tractor:', error.message);
            // Si hay foreign keys que impiden borrar
            if (error.code === '23503') {
                return { success: false, errores: ['No se puede eliminar el tractor porque tiene reportes o historial asociado. Cambie su estado a inactivo en su lugar.'] };
            }
            return { success: false, errores: ['Error interno al eliminar el tractor.'] };
        }
    }
}

module.exports = TractorService;

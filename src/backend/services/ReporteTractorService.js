/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SERVICIO: REPORTE TRACTOR - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Capa de lógica de negocio para los reportes de tractores.
 *
 * @version 1.0.0
 * @date 2026-03-06
 */

const { ReporteTractor } = require('../models/ReporteTractor');

class ReporteTractorService {
    /**
     * Constructor del servicio
     * @param {ReporteTractorRepository} reporteTractorRepository - Repositorio de reportes
     */
    constructor(reporteTractorRepository, tractorRepository) {
        this.reporteTractorRepository = reporteTractorRepository;
        this.tractorRepository = tractorRepository;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene todos los reportes de tractores
     * @returns {Promise<ReporteTractor[]>}
     */
    async obtenerTodos() {
        return await this.reporteTractorRepository.obtenerTodos();
    }

    /**
     * Obtiene los reportes de un usuario específico (ej. los que hizo Franklin)
     * @param {number} usuarioId - ID del usuario
     * @returns {Promise<ReporteTractor[]>}
     */
    async obtenerPorUsuario(usuarioId) {
        if (!usuarioId) return [];
        return await this.reporteTractorRepository.obtenerPorUsuario(usuarioId);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE CREACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Crea un nuevo reporte de tractor
     * @param {Object} datos - Datos del reporte, incluyendo archivo adjunto url
     * @param {number} usuarioId - ID del usuario que crea el reporte (Franklin)
     * @returns {Promise<Object>} { success: boolean, reporte: ReporteTractor|null, errores: string[] }
     */
    async crearReporte(datos, usuarioId) {
        try {
            // Lookup tractor ID and Identificador
            let tractorId = datos.tractor_id;
            let tractorIdentificador = datos.tractor_identificador;

            if (!tractorId && tractorIdentificador) {
                const tractor = await this.tractorRepository.obtenerPorIdentificador(tractorIdentificador);
                if (tractor) {
                    tractorId = tractor.id;
                } else {
                    return {
                        success: false,
                        reporte: null,
                        errores: ['Tractor especificado no encontrado en el sistema']
                    };
                }
            } else if (tractorId && !tractorIdentificador) {
                const tractor = await this.tractorRepository.obtenerPorId(tractorId);
                if (tractor) {
                    tractorIdentificador = tractor.identificador;
                } else {
                    return {
                        success: false,
                        reporte: null,
                        errores: ['Tractor con el ID especificado no encontrado en el sistema']
                    };
                }
            } else if (!tractorId && !tractorIdentificador) {
                return {
                    success: false,
                    reporte: null,
                    errores: ['Debe especificar un tractor (ID o identificador)']
                };
            }

            const reporteData = {
                ...datos,
                tractor_id: tractorId,
                tractor_identificador: tractorIdentificador,
                usuario_id: usuarioId
            };

            const reporte = new ReporteTractor(reporteData);

            // Validar
            const validacion = reporte.validar();
            if (!validacion.valido) {
                return {
                    success: false,
                    reporte: null,
                    errores: validacion.errores
                };
            }

            // Guardar en BD
            const reporteCreado = await this.reporteTractorRepository.crear(reporte);

            if (!reporteCreado) {
                return {
                    success: false,
                    reporte: null,
                    errores: ['Error al guardar el reporte en la base de datos']
                };
            }

            console.log(`✓ Reporte de tractor creado (Usuario: ${usuarioId}, Tractor: ${reporteCreado.tractor_identificador})`);

            return {
                success: true,
                reporte: reporteCreado,
                errores: []
            };
        } catch (error) {
            console.error('Error en servicio al crear reporte de tractor:', error.message);
            return {
                success: false,
                reporte: null,
                errores: ['Error interno al crear el reporte']
            };
        }
    }
}

module.exports = ReporteTractorService;

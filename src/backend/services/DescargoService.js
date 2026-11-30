/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SERVICIO: DESCARGO DE AGROQUÍMICOS - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Lógica de negocio para Descargos de Agroquímicos (DA).
 *
 * Flujo:
 * 1. Franklin ejecuta la aplicación en campo
 * 2. Franklin crea el DA registrando productos utilizados
 * 3. Se calcula: Neto = Despachado - Devuelto
 * 4. Se actualiza inventario (-)
 * 5. Se cierra la OA
 *
 * @version 2.0.0 - PostgreSQL (async/await)
 * @date 2026-01-29
 */

const { DescargoAgroquimicos, ESTADOS_DA } = require('../models/DescargoAgroquimicos');
const { Devolucion, MOTIVOS_DEVOLUCION } = require('../models/Devolucion');

class DescargoService {
    /**
     * Constructor
     * @param {DescargoRepository} daRepository - Repositorio de descargos
     * @param {OrdenAplicacionRepository} ordenRepository - Repositorio de OA (opcional)
     * @param {NotaSalidaRepository} nsRepository - Repositorio de NS (opcional)
     * @param {DevolucionRepository} devRepository - Repositorio de DEV (opcional)
     * @param {ProductoRepository} productoRepository - Repositorio de productos (opcional)
     */
    constructor(daRepository, ordenRepository = null, nsRepository = null, devRepository = null, productoRepository = null) {
        this.daRepository = daRepository;
        this.ordenRepository = ordenRepository;
        this.nsRepository = nsRepository;
        this.devRepository = devRepository;
        this.productoRepository = productoRepository;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene todos los descargos
     * @param {Object} filtros - Filtros opcionales
     * @returns {Promise<DescargoAgroquimicos[]>}
     */
    async obtenerTodos(filtros = {}) {
        return await this.daRepository.obtenerTodos(filtros);
    }

    /**
     * Obtiene un descargo por ID
     * @param {number} id - ID del descargo
     * @returns {Promise<DescargoAgroquimicos|null>}
     */
    async obtenerPorId(id) {
        return await this.daRepository.obtenerPorId(id);
    }

    /**
     * Obtiene un descargo por número
     * @param {string} numeroDA - Número de DA
     * @returns {Promise<DescargoAgroquimicos|null>}
     */
    async obtenerPorNumero(numeroDA) {
        return await this.daRepository.obtenerPorNumero(numeroDA);
    }

    /**
     * Obtiene descargos en borrador
     * @returns {Promise<DescargoAgroquimicos[]>}
     */
    async obtenerBorradores() {
        return await this.daRepository.obtenerBorradores();
    }

    /**
     * Obtiene descargo por orden de aplicación
     * @param {number} ordenId - ID de la orden
     * @returns {Promise<DescargoAgroquimicos|null>}
     */
    async obtenerPorOrden(ordenId) {
        return await this.daRepository.obtenerPorOrden(ordenId);
    }

    /**
     * Obtiene descargos por técnico
     * @param {number} tecnicoId - ID del técnico
     * @returns {Promise<DescargoAgroquimicos[]>}
     */
    async obtenerPorTecnico(tecnicoId) {
        return await this.daRepository.obtenerTodos({ ejecutado_por_id: tecnicoId });
    }

    /**
     * Obtiene el próximo número de DA
     * @returns {Promise<Object>}
     */
    async obtenerProximoNumero() {
        return await this.daRepository.obtenerProximoNumero();
    }

    /**
     * Obtiene estadísticas de descargos
     * @returns {Promise<Object>}
     */
    async obtenerEstadisticas() {
        return await this.daRepository.obtenerEstadisticas();
    }

    /**
     * Obtiene órdenes listas para crear descargo
     * @returns {Promise<Array>}
     */
    async obtenerOrdenesParaDA(usuario = null) {
        if (!this.ordenRepository || !this.nsRepository) {
            return [];
        }

        // Obtener órdenes aprobadas o en ejecución; cada técnico/auxiliar ve
        // solo las que le toca ejecutar
        const ordenes = (await this.ordenRepository.obtenerTodas({ estado: 'aprobada' }))
            .filter(oa => !usuario || this._leTocaEjecutar(oa, usuario));
        const descargosExistentes = await this.daRepository.obtenerTodos();
        const descargoPorOrden = new Map(descargosExistentes.map(da => [da.orden_aplicacion_id, da]));

        // Órdenes con NS entregada y sin descargo, o con el descargo todavía en
        // borrador (guardado a medias o devuelto por Mayerly para corregir)
        const resultado = [];
        for (const oa of ordenes) {
            const da = descargoPorOrden.get(oa.id);
            if (da && !da.esBorrador) continue;

            const notasSalida = await this.nsRepository.obtenerPorOrden(oa.id);
            if (notasSalida.some(ns => ns.estaEntregada)) {
                if (da && da.motivo_rechazo) {
                    oa.descargo_rechazado = {
                        numero_da: da.numero_da,
                        motivo: da.motivo_rechazo,
                        rechazado_por: da.rechazado_por
                    };
                }
                resultado.push(oa);
            }
        }

        return resultado;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE CREACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Crea un descargo desde una OA
     * @param {number} ordenId - ID de la orden de aplicación
     * @param {Object} datos - Datos del descargo
     * @param {Object} usuario - Usuario que crea (Franklin)
     * @returns {Promise<Object>} { success, descargo, error }
     */
    /**
     * El descargo lo hace quien ejecuta la orden: el asignado (auxiliar o
     * técnico como Edwin/Leonardo) o, si no hay asignado, quien la creó.
     * Quien la creó también puede hacerlo por el asignado.
     */
    _leTocaEjecutar(orden, usuario) {
        if (!usuario) return true;
        if (orden.auxiliar_id) return orden.auxiliar_id === usuario.id || orden.tecnico_id === usuario.id;
        return orden.tecnico_id === usuario.id;
    }

    async crearDesdeOrden(ordenId, datos, usuario) {
        try {
            if (this.ordenRepository && usuario) {
                const orden = await this.ordenRepository.obtenerPorId(ordenId);
                if (!orden) return { success: false, error: 'Orden de aplicación no encontrada' };
                if (!this._leTocaEjecutar(orden, usuario)) {
                    return {
                        success: false,
                        error: `La orden ${orden.numero_orden} está asignada a ${orden.auxiliar_nombre || 'otro técnico'}: el descargo lo registra quien la ejecuta`
                    };
                }
            }

            // Una OA tiene un solo descargo. Si ya existe en borrador (guardado a
            // medias o rechazado por Mayerly), se reemplaza con los datos nuevos
            // conservando su número; si ya fue registrado, no se puede rehacer.
            const daExistente = await this.daRepository.obtenerPorOrden(ordenId);
            if (daExistente && !daExistente.esBorrador) {
                return { success: false, error: 'Ya existe un descargo para esta orden' };
            }

            // Obtener datos de NS si existe
            let nsInfo = {};
            if (this.nsRepository) {
                const notasSalida = await this.nsRepository.obtenerPorOrden(ordenId);
                if (notasSalida.length > 0) {
                    const ns = notasSalida[0];
                    nsInfo = {
                        nota_salida_id: ns.id,
                        numero_ns: ns.numero_ns
                    };
                }
            }

            // El número del descargo hereda el de la OA (DES-VER-25/26-035)
            let numeroOA = datos.numero_oa || '';
            if (!numeroOA && this.ordenRepository) {
                const orden = await this.ordenRepository.obtenerPorId(ordenId);
                if (orden) numeroOA = orden.numero_orden;
            }

            // Calcular productos netos si hay devolución
            let productosNetos = datos.productos_aplicados || [];
            let devInfo = {};
            if (this.devRepository && nsInfo.nota_salida_id) {
                const devoluciones = await this.devRepository.obtenerPorNotaSalida(nsInfo.nota_salida_id);
                if (devoluciones.length > 0) {
                    const dev = devoluciones[0];
                    devInfo = {
                        devolucion_id: dev.id,
                        numero_dev: dev.numero_dev
                    };
                    productosNetos = this._calcularProductosNetos(productosNetos, devoluciones);
                }
            }

            const descargo = new DescargoAgroquimicos({
                orden_aplicacion_id: ordenId,
                numero_oa: numeroOA,
                ...nsInfo,
                ...devInfo,
                fecha_aplicacion: datos.fecha_aplicacion || new Date().toISOString().split('T')[0],
                hora_inicio: datos.hora_inicio,
                hora_fin: datos.hora_fin,
                lotes_aplicados: datos.lotes_aplicados || '',
                area_aplicada: datos.area_aplicada || 0,
                condiciones_climaticas: datos.condiciones_climaticas || '',
                temperatura: datos.temperatura,
                humedad: datos.humedad,
                velocidad_viento: datos.velocidad_viento,
                boquilla: datos.boquilla || '',
                caudal_lt_ha: datos.caudal_lt_ha || null,
                tiempo_humedad: datos.tiempo_humedad || '',
                ejecutado_por: usuario.nombre_completo || usuario.username,
                ejecutado_por_id: usuario.id,
                operadores_campo: datos.operadores_campo || '',
                maquinaria_utilizada: datos.maquinaria_utilizada || '',
                observaciones: datos.observaciones || '',
                incidencias: datos.incidencias || '',
                firma_tecnico: datos.firma_tecnico,
                productos_aplicados: productosNetos
            });

            let guardado;
            if (daExistente) {
                descargo.id = daExistente.id;
                descargo.numero_da = daExistente.numero_da;
                guardado = await this.daRepository.actualizar(descargo);
            } else {
                guardado = await this.daRepository.crear(descargo);
            }

            // Mapa de aplicación (recetas, áreas y ha por lote) en su propia columna
            if (datos.mapa_aplicacion !== undefined) {
                await this.daRepository.db.query(
                    'UPDATE descargos_agroquimicos SET mapa_aplicacion = $1 WHERE id = $2',
                    [datos.mapa_aplicacion ? JSON.stringify(datos.mapa_aplicacion) : null, guardado.id]
                );
                guardado = await this.daRepository.obtenerPorId(guardado.id);
            }

            return { success: true, descargo: guardado };

        } catch (error) {
            console.error('Error al crear descargo:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Crea un descargo directamente
     * @param {Object} datos - Datos del descargo
     * @param {Object} usuario - Usuario que crea
     * @returns {Promise<Object>} { success, descargo, error }
     */
    async crear(datos, usuario) {
        try {
            const descargo = new DescargoAgroquimicos({
                ...datos,
                ejecutado_por: usuario.nombre_completo || usuario.username,
                ejecutado_por_id: usuario.id
            });

            const descargoCreado = await this.daRepository.crear(descargo);

            return { success: true, descargo: descargoCreado };

        } catch (error) {
            console.error('Error al crear descargo:', error.message);
            return { success: false, error: error.message };
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE FLUJO DE TRABAJO
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Actualiza un descargo en borrador
     * @param {number} id - ID del descargo
     * @param {Object} datos - Datos a actualizar
     * @param {Object} usuario - Usuario que actualiza
     * @returns {Promise<Object>} { success, descargo, error }
     */
    async actualizar(id, datos, usuario) {
        try {
            const descargo = await this.daRepository.obtenerPorId(id);
            if (!descargo) {
                return { success: false, error: 'Descargo no encontrado' };
            }

            if (!descargo.puedeSerEditado) {
                return { success: false, error: 'Solo se pueden editar descargos en borrador' };
            }

            Object.assign(descargo, datos);
            descargo.updated_at = new Date().toISOString();

            const descargoActualizado = await this.daRepository.actualizar(descargo);

            return { success: true, descargo: descargoActualizado };

        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    /**
     * Registra un descargo (cierra edición)
     * @param {number} id - ID del descargo
     * @param {Object} datos - Datos finales (firma)
     * @param {Object} usuario - Usuario que registra
     * @returns {Promise<Object>} { success, descargo, error }
     */
    async registrar(id, datos, usuario) {
        try {
            const descargo = await this.daRepository.obtenerPorId(id);
            if (!descargo) {
                return { success: false, error: 'Descargo no encontrado' };
            }

            if (!descargo.puedeSerRegistrado) {
                return { success: false, error: 'El descargo no puede ser registrado en su estado actual' };
            }

            // Validar datos
            const validacion = descargo.validar_datos();
            if (!validacion.valido) {
                return { success: false, errores: validacion.errores };
            }

            // Firma del técnico (TÉCNICO EN CAMPO en el PDF): si no viene explícita,
            // se usa la firma que el técnico ya tiene guardada en su perfil (módulo
            // "Mi firma") - así no hay que volver a firmar cada descargo.
            let firmaTecnico = datos.firma_tecnico;
            if (!firmaTecnico && descargo.ejecutado_por_id) {
                const fila = await this.daRepository.db.query(
                    'SELECT firma_url FROM usuarios WHERE id = $1', [descargo.ejecutado_por_id]
                );
                firmaTecnico = fila.rows[0] && fila.rows[0].firma_url;
            }
            if (firmaTecnico) {
                descargo.firma_tecnico = firmaTecnico;
                await this.daRepository.actualizar(descargo);
            }

            // Actualizar inventario (descontar productos aplicados)
            if (this.productoRepository && descargo.productos_aplicados.length > 0) {
                // El inventario ya fue descontado en la NS, aquí solo registramos
                // Si hay diferencias, se manejan por devolución
            }

            // Si quedó producto sin aplicar (lo pintado en el mapa no cubrió toda
            // el área/dosis de lo despachado), se genera sola la devolución —
            // así lo pidió el negocio: "si sobra ya entra en devolución de agroquímicos"
            if (!descargo.devolucion_id) {
                await this._generarDevolucionSiHaySobrante(descargo, usuario);
            }

            const descargoActualizado = await this.daRepository.actualizarEstado(id, ESTADOS_DA.REGISTRADO);

            return { success: true, descargo: descargoActualizado };

        } catch (error) {
            console.error('Error al registrar descargo:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Valida un descargo (OK de Mayerly): confirma que lo despachado se consumió
     * según lo declarado por el técnico y cierra la OA.
     *
     * No mueve inventario: el producto ya salió con la NS, y el sobrante vuelve
     * a bodega únicamente cuando Mayerly aprueba la Devolución. Antes el sobrante
     * se reingresaba aquí Y en la devolución, y el stock quedaba contado dos veces.
     * @param {number} id - ID del descargo
     * @param {Object} usuario - Usuario que valida
     * @returns {Promise<Object>} { success, descargo, error }
     */
    async validar(id, usuario) {
        try {
            const descargo = await this.daRepository.obtenerPorId(id);
            if (!descargo) {
                return { success: false, error: 'Descargo no encontrado' };
            }

            if (descargo.estado !== ESTADOS_DA.REGISTRADO) {
                return { success: false, error: 'Solo se pueden validar descargos registrados' };
            }

            // Firma de quien valida (FIRMA AUTORIZADA en el PDF): la que ya tiene
            // guardada en su perfil, igual que con el técnico.
            const filaFirma = await this.daRepository.db.query(
                'SELECT firma_url FROM usuarios WHERE id = $1', [usuario.id]
            );
            const firmaValidacion = filaFirma.rows[0] && filaFirma.rows[0].firma_url;

            await this.daRepository.db.query(`
                UPDATE descargos_agroquimicos SET
                    validado_por = $1, validado_por_id = $2, fecha_validacion = CURRENT_TIMESTAMP,
                    firma_validacion = $3, motivo_rechazo = NULL
                WHERE id = $4
            `, [usuario.nombre_completo || usuario.username, usuario.id, firmaValidacion || null, id]);

            const descargoActualizado = await this.daRepository.actualizarEstado(id, ESTADOS_DA.VALIDADO);

            // Cerrar la OA si existe repositorio
            if (this.ordenRepository && descargo.orden_aplicacion_id) {
                await this.ordenRepository.actualizarEstado(descargo.orden_aplicacion_id, 'ejecutada');
            }

            return { success: true, descargo: descargoActualizado };

        } catch (error) {
            console.error('Error al validar descargo:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Rechaza un descargo registrado y lo devuelve al técnico como borrador
     * para que lo corrija y lo vuelva a registrar.
     *
     * Si al registrarlo se generó sola una Devolución por el sobrante y Mayerly
     * todavía no la recibió, se anula: al volver a registrar el descargo
     * corregido se genera otra con las cantidades nuevas. Si la devolución ya
     * fue recibida (el stock ya volvió), el rechazo no procede.
     * @param {number} id - ID del descargo
     * @param {string} motivo - Qué debe corregir el técnico
     * @param {Object} usuario - Usuario que rechaza
     * @returns {Promise<Object>} { success, descargo, error }
     */
    async rechazar(id, motivo, usuario) {
        try {
            const motivoLimpio = (motivo || '').trim();
            if (motivoLimpio.length < 10) {
                return { success: false, error: 'Indique el motivo del rechazo (mínimo 10 caracteres)' };
            }

            const descargo = await this.daRepository.obtenerPorId(id);
            if (!descargo) {
                return { success: false, error: 'Descargo no encontrado' };
            }

            if (descargo.estado !== ESTADOS_DA.REGISTRADO) {
                return { success: false, error: 'Solo se pueden rechazar descargos registrados' };
            }

            let devAnular = null;
            if (descargo.devolucion_id && this.devRepository) {
                devAnular = await this.devRepository.obtenerPorId(descargo.devolucion_id);
                if (devAnular && !devAnular.estaPendiente) {
                    return {
                        success: false,
                        error: `La devolución ${devAnular.numero_dev} ya fue ${devAnular.estado}. Para corregir este descargo, registre un ajuste de inventario.`
                    };
                }
            }

            // Primero se suelta el vínculo del descargo y luego se borra la
            // devolución (la FK descargos → devoluciones no deja hacerlo al revés)
            await this.daRepository.transaction(async (client) => {
                await client.query(`
                    UPDATE descargos_agroquimicos SET
                        estado = $1, devolucion_id = NULL, numero_dev = NULL,
                        motivo_rechazo = $2, rechazado_por = $3, rechazado_por_id = $4,
                        fecha_rechazo = CURRENT_TIMESTAMP
                    WHERE id = $5
                `, [ESTADOS_DA.BORRADOR, motivoLimpio, usuario.nombre_completo || usuario.username, usuario.id, id]);

                if (devAnular) {
                    await client.query('DELETE FROM devoluciones_items WHERE devolucion_id = $1', [devAnular.id]);
                    await client.query('DELETE FROM devoluciones WHERE id = $1', [devAnular.id]);
                }
            });

            const descargoActualizado = await this.daRepository.obtenerPorId(id);
            return { success: true, descargo: descargoActualizado };

        } catch (error) {
            console.error('Error al rechazar descargo:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Registra y valida en un solo paso
     * @param {number} id - ID del descargo
     * @param {Object} datos - Datos finales
     * @param {Object} usuario - Usuario
     * @returns {Promise<Object>} { success, descargo, error }
     */
    async registrarYValidar(id, datos, usuario) {
        const resultadoRegistro = await this.registrar(id, datos, usuario);
        if (!resultadoRegistro.success) {
            return resultadoRegistro;
        }

        return await this.validar(id, usuario);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS PRIVADOS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Calcula los productos netos (despachados - devueltos)
     * @private
     */
    _calcularProductosNetos(productosAplicados, devoluciones) {
        // Crear mapa de productos devueltos
        const devueltosPorProducto = new Map();

        for (const dev of devoluciones) {
            if (dev.estaProcesada || dev.estaAprobada) {
                for (const item of dev.items) {
                    const key = item.producto_id || item.producto_nombre;
                    const actual = devueltosPorProducto.get(key) || 0;
                    devueltosPorProducto.set(key, actual + (item.cantidad_devuelta || 0));
                }
            }
        }

        // Ajustar productos aplicados
        return productosAplicados.map(prod => {
            const key = prod.producto_id || prod.producto_nombre;
            const devuelto = devueltosPorProducto.get(key) || 0;

            return {
                ...prod,
                cantidad_devuelta: devuelto,
                cantidad_neta: (prod.cantidad_despachada || prod.cantidad_aplicada || 0) - devuelto
            };
        });
    }

    /**
     * Compara despachado vs aplicado por producto y, si algo quedó sin usar,
     * crea la Devolución sola (mismo cálculo que el papel: Salida - Descargo)
     * y la deja enlazada al descargo (devolucion_id / numero_dev).
     * @private
     */
    async _generarDevolucionSiHaySobrante(descargo, usuario) {
        if (!this.devRepository) return;

        const EPSILON = 0.01;
        const itemsSobrantes = (descargo.productos_aplicados || [])
            .map(prod => {
                const despachado = parseFloat(prod.cantidad_despachada) || 0;
                const aplicado = parseFloat(prod.cantidad_aplicada) || 0;
                const sobra = Math.round((despachado - aplicado) * 100) / 100;
                return {
                    producto_id: prod.producto_id || null,
                    producto_nombre: prod.producto_nombre || prod.nombre,
                    unidad: prod.unidad,
                    cantidad: sobra,
                    cantidad_devuelta: sobra
                };
            })
            .filter(item => item.cantidad > EPSILON);

        if (itemsSobrantes.length === 0) return;

        try {
            const devolucion = new Devolucion({
                nota_salida_id: descargo.nota_salida_id,
                numero_ns: descargo.numero_ns,
                orden_aplicacion_id: descargo.orden_aplicacion_id,
                numero_oa: descargo.numero_oa,
                fecha_devolucion: descargo.fecha_aplicacion,
                motivo_general: MOTIVOS_DEVOLUCION.SOBRANTE,
                observaciones: `Generada automáticamente desde el descargo ${descargo.numero_da}`,
                devuelto_por: usuario.nombre_completo || usuario.username,
                devuelto_por_id: usuario.id,
                items: itemsSobrantes
            });

            const devolucionCreada = await this.devRepository.crear(devolucion);

            await this.daRepository.db.query(
                'UPDATE descargos_agroquimicos SET devolucion_id = $1, numero_dev = $2 WHERE id = $3',
                [devolucionCreada.id, devolucionCreada.numero_dev, descargo.id]
            );
        } catch (error) {
            // No debe tumbar el registro del descargo si la devolución falla
            console.error('Error al generar devolución automática:', error.message);
        }
    }

    /**
     * Elimina un descargo (solo borradores)
     * @param {number} id - ID del descargo
     * @param {Object} usuario - Usuario que elimina
     * @returns {Promise<Object>} { success, error }
     */
    async eliminar(id, usuario) {
        try {
            const descargo = await this.daRepository.obtenerPorId(id);
            if (!descargo) {
                return { success: false, error: 'Descargo no encontrado' };
            }

            if (!descargo.esBorrador) {
                return { success: false, error: 'Solo se pueden eliminar descargos en borrador' };
            }

            await this.daRepository.eliminar(id);

            return { success: true };

        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    /**
     * Obtiene resumen de productos para un descargo
     * @param {number} ordenId - ID de la orden
     * @returns {Promise<Object>} { productos, devueltos, netos }
     */
    async obtenerResumenProductos(ordenId) {
        const resumen = {
            productos: [],
            devueltos: [],
            netos: [],
            orden: null
        };

        // Datos de la orden (campaña, técnico, cultivo, variedad): ya se
        // llenaron al crearla, el auxiliar no debería volver a escribirlos.
        if (this.ordenRepository) {
            const orden = await this.ordenRepository.obtenerPorId(ordenId);
            if (orden) {
                resumen.orden = {
                    numero_orden: orden.numero_orden,
                    campania: orden.campania,
                    tecnico: orden.tecnico,
                    cultivo: orden.otro_cultivo || orden.cultivo,
                    variedad: orden.variedad,
                    area_total: orden.area_total,
                    // Dosis de la OA por producto: arman la receta 1 del mapa
                    productos: (orden.productos || []).map(p => ({
                        nombre: p.nombre, dosis: parseFloat(p.dosis) || null, unidad: p.unidad || null
                    })),
                    // Lotes de la orden, para resaltarlos en el mapa del descargo
                    lotes: (orden.lotes || []).map(l => ({
                        nombre: l.lote, hectareas: parseFloat(l.hectareas) || 0,
                        lote_mapa_id: l.lote_mapa_id || null
                    }))
                };
            }
        }

        // Descargo a medias o devuelto por Mayerly: se reabre con su mapa y lo
        // que se había escrito de devolución por producto
        const previo = await this.daRepository.obtenerPorOrden(ordenId);
        if (previo && previo.esBorrador) {
            resumen.descargo_previo = {
                mapa_aplicacion: previo.mapa_aplicacion || null,
                productos: (previo.productos_aplicados || []).map(p => ({
                    producto_id: p.producto_id, nombre: p.producto_nombre || p.nombre,
                    cantidad_devuelta: parseFloat(p.cantidad_devuelta) || 0
                }))
            };
        }

        if (!this.nsRepository) return resumen;

        const notasSalida = await this.nsRepository.obtenerPorOrden(ordenId);
        if (notasSalida.length === 0) return resumen;

        const ns = notasSalida[0];
        resumen.productos = ns.items.map(item => ({
            ...item,
            cantidad: item.cantidad_despachada || item.cantidad
        }));

        if (this.devRepository) {
            const devoluciones = await this.devRepository.obtenerPorNotaSalida(ns.id);
            for (const dev of devoluciones) {
                if (dev.estaProcesada || dev.estaAprobada) {
                    resumen.devueltos.push(...dev.items);
                }
            }
        }

        // Calcular netos
        const devolucionesParaCalculo = this.devRepository
            ? await this.devRepository.obtenerPorNotaSalida(ns.id)
            : [];
        resumen.netos = this._calcularProductosNetos(resumen.productos, devolucionesParaCalculo);

        return resumen;
    }
    /**
     * Aprobación del descargo por el gerente (Ricardo)
     * Cierra el flujo completo y notifica a Mayerly y Franklin
     * @param {number} id - ID del descargo
     * @param {Object} datos - { comentario_gerente }
     * @param {Object} usuario - Usuario gerente que aprueba
     * @returns {Promise<Object>} { success, descargo, error }
     */
    async aprobarPorGerente(id, datos, usuario) {
        try {
            const descargo = await this.daRepository.obtenerPorId(id);
            if (!descargo) {
                return { success: false, error: 'Descargo no encontrado' };
            }

            // Aceptar tanto 'registrado' como 'pendiente_aprobacion'
            if (descargo.estado !== ESTADOS_DA.REGISTRADO && descargo.estado !== 'pendiente_aprobacion') {
                return { success: false, error: 'Solo se pueden aprobar descargos registrados o pendientes de aprobación. Estado actual: ' + descargo.estado };
            }

            // Actualizar el descargo con datos del gerente
            await this.daRepository.db.query(`
                UPDATE descargos_agroquimicos SET 
                    estado = 'validado',
                    comentario_gerente = $1,
                    aprobado_por_gerente = $2,
                    aprobado_por_gerente_id = $3,
                    fecha_aprobacion_gerente = CURRENT_TIMESTAMP
                WHERE id = $4
            `, [
                datos.comentario_gerente || '',
                usuario.nombre || usuario.usuario,
                usuario.id,
                id
            ]);

            // Cerrar la OA
            if (this.ordenRepository && descargo.orden_aplicacion_id) {
                await this.ordenRepository.actualizarEstado(descargo.orden_aplicacion_id, 'ejecutada');
            }

            // Enviar notificaciones push a Franklin y Mayerly
            try {
                const NotificacionPushService = require('./NotificacionPushService');
                const mensaje = `Flujo completado: ${descargo.numero_da || 'DA'} ha sido aprobado por gerencia.`;
                
                // Notificar al técnico agrónomo y a administración (Mayerly)
                await NotificacionPushService.enviarARol('tecnico_agronomo', {
                    titulo: '✅ Flujo Completado',
                    mensaje: mensaje,
                    url: '/erp'
                });
                await NotificacionPushService.enviarARol('administrador', {
                    titulo: '✅ Flujo Completado',
                    mensaje: mensaje,
                    url: '/erp'
                });
            } catch (notifError) {
                console.warn('No se pudieron enviar notificaciones push:', notifError.message);
            }

            const descargoActualizado = await this.daRepository.obtenerPorId(id);
            return { success: true, descargo: descargoActualizado };

        } catch (error) {
            console.error('Error al aprobar descargo por gerente:', error.message);
            return { success: false, error: error.message };
        }
    }
}

module.exports = DescargoService;

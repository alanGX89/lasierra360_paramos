/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPOSITORIO: DEVOLUCION - PostgreSQL
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Acceso a datos para Devoluciones (DEV).
 *
 * @version 2.0.0
 * @date 2026-01-29
 */

const BaseRepository = require('./BaseRepository');
const { numeroDerivado, numeroLibre } = require('../utils/numeracion');
const { Devolucion, ESTADOS_DEV } = require('../models/Devolucion');

class DevolucionRepository extends BaseRepository {
    constructor() {
        super('devoluciones', Devolucion);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene todas las devoluciones
     * @param {Object} filtros - Filtros opcionales
     * @returns {Promise<Devolucion[]>}
     */
    async obtenerTodas(filtros = {}) {
        let query = 'SELECT * FROM devoluciones WHERE 1=1';
        const params = [];
        let paramIndex = 1;

        if (filtros.estado) {
            query += ` AND estado = $${paramIndex++}`;
            params.push(filtros.estado);
        }

        if (filtros.orden_aplicacion_id) {
            query += ` AND orden_aplicacion_id = $${paramIndex++}`;
            params.push(filtros.orden_aplicacion_id);
        }

        if (filtros.nota_salida_id) {
            query += ` AND nota_salida_id = $${paramIndex++}`;
            params.push(filtros.nota_salida_id);
        }

        if (filtros.devuelto_por_id) {
            query += ` AND devuelto_por_id = $${paramIndex++}`;
            params.push(filtros.devuelto_por_id);
        }

        query += ' ORDER BY created_at DESC';

        const result = await this.db.query(query, params);

        const devoluciones = [];
        for (const row of result.rows) {
            row.items = await this._obtenerItems(row.id);
            devoluciones.push(Devolucion.fromDatabase(row));
        }

        return devoluciones;
    }

    /**
     * Obtiene una devolucion por ID
     * @param {number} id - ID de la devolucion
     * @returns {Promise<Devolucion|null>}
     */
    async obtenerPorId(id) {
        const result = await this.db.query(
            'SELECT * FROM devoluciones WHERE id = $1',
            [id]
        );

        if (result.rows.length === 0) return null;

        const devolucion = result.rows[0];
        devolucion.items = await this._obtenerItems(id);

        return Devolucion.fromDatabase(devolucion);
    }

    /**
     * Obtiene una devolucion por numero
     * @param {string} numeroDEV - Numero de la devolucion
     * @returns {Promise<Devolucion|null>}
     */
    async obtenerPorNumero(numeroDEV) {
        const result = await this.db.query(
            'SELECT * FROM devoluciones WHERE numero_dev = $1',
            [numeroDEV]
        );

        if (result.rows.length === 0) return null;

        const devolucion = result.rows[0];
        devolucion.items = await this._obtenerItems(devolucion.id);

        return Devolucion.fromDatabase(devolucion);
    }

    /**
     * Obtiene devoluciones pendientes de aprobacion
     * @returns {Promise<Devolucion[]>}
     */
    async obtenerPendientes() {
        return this.obtenerTodas({ estado: ESTADOS_DEV.PENDIENTE });
    }

    /**
     * Obtiene devoluciones por nota de salida
     * @param {number} nsId - ID de la nota de salida
     * @returns {Promise<Devolucion[]>}
     */
    async obtenerPorNotaSalida(nsId) {
        return this.obtenerTodas({ nota_salida_id: nsId });
    }

    /**
     * Obtiene items de una devolucion
     * @private
     */
    async _obtenerItems(devolucionId) {
        const result = await this.db.query(
            'SELECT * FROM devoluciones_items WHERE devolucion_id = $1',
            [devolucionId]
        );
        return result.rows;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS DE ESCRITURA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Crea una nueva devolucion
     * @param {Devolucion} devolucion - Devolucion a crear
     * @returns {Promise<Devolucion>}
     */
    async crear(devolucion) {
        return this.transaction(async (client) => {
            // Generar numero si no tiene
            // Número del papel: hereda el de la OA (DEV-VER-25/26-035)
            if (!devolucion.numero_dev) {
                const derivado = numeroDerivado('DEV', devolucion.numero_oa);
                if (derivado) {
                    devolucion.numero_dev = await numeroLibre(client, 'devoluciones', 'numero_dev', derivado);
                } else {
                    const anio = new Date().getFullYear();
                    const contador = await this._incrementarContador(client, anio);
                    devolucion.numero_dev = Devolucion.generarNumeroDEV(contador);
                }
            }

            const data = devolucion.toDatabase();

            const result = await client.query(`
                INSERT INTO devoluciones (
                    numero_dev, nota_salida_id, numero_ns, orden_aplicacion_id, numero_oa,
                    fecha_devolucion, motivo_general, observaciones, devuelto_por, devuelto_por_id,
                    recibido_por, recibido_por_id, fecha_recepcion, aprobado_por, aprobado_por_id,
                    fecha_aprobacion, motivo_rechazo, firma_devolucion, firma_recepcion, estado
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
                RETURNING id
            `, [
                data.numero_dev, data.nota_salida_id, data.numero_ns, data.orden_aplicacion_id, data.numero_oa,
                data.fecha_devolucion, data.motivo_general, data.observaciones, data.devuelto_por, data.devuelto_por_id,
                data.recibido_por, data.recibido_por_id, data.fecha_recepcion, data.aprobado_por, data.aprobado_por_id,
                data.fecha_aprobacion, data.motivo_rechazo, data.firma_devolucion, data.firma_recepcion, data.estado
            ]);

            const devolucionId = result.rows[0].id;

            // Guardar items
            if (devolucion.items && devolucion.items.length > 0) {
                await this._guardarItems(client, devolucionId, devolucion.items);
            }

            return devolucionId;
        }).then(id => this.obtenerPorId(id));
    }

    /**
     * Actualiza una devolucion
     * @param {Devolucion} devolucion - Devolucion a actualizar
     * @returns {Promise<Devolucion>}
     */
    async actualizar(devolucion) {
        return this.transaction(async (client) => {
            const data = devolucion.toDatabase();

            await client.query(`
                UPDATE devoluciones SET
                    numero_ns = $1, numero_oa = $2, fecha_devolucion = $3, motivo_general = $4,
                    observaciones = $5, devuelto_por = $6, devuelto_por_id = $7,
                    recibido_por = $8, recibido_por_id = $9, fecha_recepcion = $10,
                    aprobado_por = $11, aprobado_por_id = $12, fecha_aprobacion = $13,
                    motivo_rechazo = $14, firma_devolucion = $15, firma_recepcion = $16,
                    estado = $17
                WHERE id = $18
            `, [
                data.numero_ns, data.numero_oa, data.fecha_devolucion, data.motivo_general,
                data.observaciones, data.devuelto_por, data.devuelto_por_id,
                data.recibido_por, data.recibido_por_id, data.fecha_recepcion,
                data.aprobado_por, data.aprobado_por_id, data.fecha_aprobacion,
                data.motivo_rechazo, data.firma_devolucion, data.firma_recepcion,
                data.estado, data.id
            ]);

            // Actualizar items
            if (devolucion.items) {
                await client.query('DELETE FROM devoluciones_items WHERE devolucion_id = $1', [data.id]);
                if (devolucion.items.length > 0) {
                    await this._guardarItems(client, data.id, devolucion.items);
                }
            }

            return data.id;
        }).then(id => this.obtenerPorId(id));
    }

    /**
     * Actualiza el estado de una devolucion
     * @param {number} id - ID de la devolucion
     * @param {string} estado - Nuevo estado
     * @param {Object} datos - Datos adicionales
     * @returns {Promise<Devolucion>}
     */
    async actualizarEstado(id, estado, datos = {}) {
        let query = 'UPDATE devoluciones SET estado = $1';
        const params = [estado];
        let paramIndex = 2;

        if (datos.aprobado_por) {
            query += `, aprobado_por = $${paramIndex++}, aprobado_por_id = $${paramIndex++}, fecha_aprobacion = CURRENT_TIMESTAMP`;
            params.push(datos.aprobado_por, datos.aprobado_por_id);
        }

        if (datos.recibido_por) {
            query += `, recibido_por = $${paramIndex++}, recibido_por_id = $${paramIndex++}, fecha_recepcion = CURRENT_TIMESTAMP`;
            params.push(datos.recibido_por, datos.recibido_por_id);
        }

        if (datos.motivo_rechazo) {
            query += `, motivo_rechazo = $${paramIndex++}`;
            params.push(datos.motivo_rechazo);
        }

        if (datos.firma_recepcion) {
            query += `, firma_recepcion = $${paramIndex++}`;
            params.push(datos.firma_recepcion);
        }

        query += ` WHERE id = $${paramIndex}`;
        params.push(id);

        await this.db.query(query, params);

        return this.obtenerPorId(id);
    }

    /**
     * Guarda los items de una devolucion
     * @private
     */
    async _guardarItems(client, devolucionId, items) {
        for (const item of items) {
            await client.query(`
                INSERT INTO devoluciones_items (
                    devolucion_id, producto_id, producto_nombre, cantidad_original,
                    cantidad_devuelta, unidad, motivo, estado_producto, observaciones
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            `, [
                devolucionId, item.producto_id, item.producto_nombre || item.nombre,
                item.cantidad_original || 0, item.cantidad_devuelta || item.cantidad,
                item.unidad, item.motivo || 'sobrante', item.estado_producto || 'bueno',
                item.observaciones
            ]);
        }
    }

    /**
     * Incrementa el contador de DEV
     * @private
     */
    async _incrementarContador(client, anio) {
        const result = await client.query(
            'SELECT ultimo_numero FROM contadores WHERE tipo = $1 AND clave = $2',
            ['DEV', String(anio)]
        );

        let contador = 1;
        if (result.rows.length > 0) {
            contador = result.rows[0].ultimo_numero + 1;
            await client.query(
                'UPDATE contadores SET ultimo_numero = $1 WHERE tipo = $2 AND clave = $3',
                [contador, 'DEV', String(anio)]
            );
        } else {
            await client.query(
                'INSERT INTO contadores (tipo, clave, ultimo_numero) VALUES ($1, $2, $3)',
                ['DEV', String(anio), 1]
            );
        }

        return contador;
    }

    /**
     * Obtiene el proximo numero de DEV
     * @returns {Promise<Object>}
     */
    async obtenerProximoNumero() {
        const anio = new Date().getFullYear();
        const result = await this.db.query(
            'SELECT ultimo_numero FROM contadores WHERE tipo = $1 AND clave = $2',
            ['DEV', String(anio)]
        );

        const contador = result.rows.length > 0 ? result.rows[0].ultimo_numero + 1 : 1;

        return {
            contador,
            numeroDEV: Devolucion.generarNumeroDEV(contador)
        };
    }

    /**
     * Obtiene estadisticas de devoluciones
     * @returns {Promise<Object>}
     */
    async obtenerEstadisticas() {
        const result = await this.db.query(`
            SELECT estado, COUNT(*) as cantidad FROM devoluciones GROUP BY estado
        `);

        const stats = {
            total: 0,
            pendientes: 0,
            aprobadas: 0,
            procesadas: 0,
            rechazadas: 0
        };

        result.rows.forEach(row => {
            const cantidad = parseInt(row.cantidad);
            stats.total += cantidad;
            switch (row.estado) {
                case ESTADOS_DEV.PENDIENTE:
                    stats.pendientes = cantidad;
                    break;
                case ESTADOS_DEV.APROBADA:
                    stats.aprobadas = cantidad;
                    break;
                case ESTADOS_DEV.PROCESADA:
                    stats.procesadas = cantidad;
                    break;
                case ESTADOS_DEV.RECHAZADA:
                    stats.rechazadas = cantidad;
                    break;
            }
        });

        return stats;
    }

    /**
     * Elimina una devolucion (solo pendientes)
     * @param {number} id - ID de la devolucion
     * @returns {Promise<boolean>}
     */
    async eliminar(id) {
        return this.transaction(async (client) => {
            await client.query('DELETE FROM devoluciones_items WHERE devolucion_id = $1', [id]);
            await client.query('DELETE FROM devoluciones WHERE id = $1', [id]);
            return true;
        });
    }
}

module.exports = DevolucionRepository;

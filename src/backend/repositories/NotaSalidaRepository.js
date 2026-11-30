/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPOSITORIO: NOTA DE SALIDA - PostgreSQL
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Acceso a datos para Notas de Salida (NS).
 *
 * @version 2.0.0
 * @date 2026-01-29
 */

const BaseRepository = require('./BaseRepository');
const { numeroDerivado, numeroLibre } = require('../utils/numeracion');
const { NotaSalida, ESTADOS_NS } = require('../models/NotaSalida');

class NotaSalidaRepository extends BaseRepository {
    constructor() {
        super('notas_salida', NotaSalida);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene todas las notas de salida
     * @param {Object} filtros - Filtros opcionales
     * @returns {Promise<NotaSalida[]>}
     */
    async obtenerTodas(filtros = {}) {
        let query = 'SELECT * FROM notas_salida WHERE 1=1';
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

        if (filtros.fecha_desde) {
            query += ` AND fecha_emision >= $${paramIndex++}`;
            params.push(filtros.fecha_desde);
        }

        if (filtros.fecha_hasta) {
            query += ` AND fecha_emision <= $${paramIndex++}`;
            params.push(filtros.fecha_hasta);
        }

        if (filtros.auxiliar_id) {
            query += ` AND EXISTS (
                SELECT 1 FROM ordenes o
                WHERE o.id = notas_salida.orden_aplicacion_id
                AND o.auxiliar_id = $${paramIndex++}
            )`;
            params.push(filtros.auxiliar_id);
        }

        if (filtros.tecnico_id) {
            query += ` AND EXISTS (
                SELECT 1 FROM ordenes o
                WHERE o.id = notas_salida.orden_aplicacion_id
                AND o.tecnico_id = $${paramIndex++}
            )`;
            params.push(filtros.tecnico_id);
        }

        query += ' ORDER BY created_at DESC';

        const result = await this.db.query(query, params);

        const notas = [];
        for (const row of result.rows) {
            row.items = await this._obtenerItems(row.id);
            notas.push(NotaSalida.fromDatabase(row));
        }

        return notas;
    }

    /**
     * Obtiene una nota por ID
     * @param {number} id - ID de la nota
     * @returns {Promise<NotaSalida|null>}
     */
    async obtenerPorId(id) {
        const result = await this.db.query(
            'SELECT * FROM notas_salida WHERE id = $1',
            [id]
        );

        if (result.rows.length === 0) return null;

        const nota = result.rows[0];
        nota.items = await this._obtenerItems(id);

        return NotaSalida.fromDatabase(nota);
    }

    /**
     * Obtiene una nota por numero
     * @param {string} numeroNS - Numero de la nota
     * @returns {Promise<NotaSalida|null>}
     */
    async obtenerPorNumero(numeroNS) {
        const result = await this.db.query(
            'SELECT * FROM notas_salida WHERE numero_ns = $1',
            [numeroNS]
        );

        if (result.rows.length === 0) return null;

        const nota = result.rows[0];
        nota.items = await this._obtenerItems(nota.id);

        return NotaSalida.fromDatabase(nota);
    }

    /**
     * Obtiene notas pendientes de despacho
     * @returns {Promise<NotaSalida[]>}
     */
    async obtenerPendientes() {
        return this.obtenerTodas({ estado: ESTADOS_NS.PENDIENTE });
    }

    /**
     * Obtiene notas por orden de aplicacion
     * @param {number} ordenId - ID de la orden
     * @returns {Promise<NotaSalida[]>}
     */
    async obtenerPorOrden(ordenId) {
        return this.obtenerTodas({ orden_aplicacion_id: ordenId });
    }

    /**
     * Obtiene items de una nota
     * @private
     */
    async _obtenerItems(notaId) {
        const result = await this.db.query(
            'SELECT * FROM notas_salida_items WHERE nota_salida_id = $1',
            [notaId]
        );
        return result.rows;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS DE ESCRITURA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Crea una nueva nota de salida
     * @param {NotaSalida} nota - Nota a crear
     * @returns {Promise<NotaSalida>}
     */
    async crear(nota) {
        return this.transaction(async (client) => {
            // Generar numero si no tiene
            // Número del papel: hereda el de la OA (SP-V-25/26-035); si la OA
            // tiene un número antiguo o no hay OA, se usa el contador anual
            if (!nota.numero_ns) {
                const derivado = numeroDerivado('NS', nota.numero_oa);
                if (derivado) {
                    nota.numero_ns = await numeroLibre(client, 'notas_salida', 'numero_ns', derivado);
                } else {
                    const clave = String(new Date().getFullYear());
                    const contador = await this._incrementarContador(client, clave);
                    nota.numero_ns = NotaSalida.generarNumeroNS(contador);
                }
            }

            const data = nota.toDatabase();

            const result = await client.query(`
                INSERT INTO notas_salida (
                    numero_ns, orden_aplicacion_id, numero_oa, fecha_emision,
                    fecha_despacho, fecha_entrega, despachado_por, despachado_por_id,
                    recibido_por, recibido_por_id, observaciones, firma_despacho,
                    firma_recepcion, estado
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
                RETURNING id
            `, [
                data.numero_ns, data.orden_aplicacion_id, data.numero_oa, data.fecha_emision,
                data.fecha_despacho, data.fecha_entrega, data.despachado_por, data.despachado_por_id,
                data.recibido_por, data.recibido_por_id, data.observaciones, data.firma_despacho,
                data.firma_recepcion, data.estado
            ]);

            const notaId = result.rows[0].id;

            // Guardar items
            if (nota.items && nota.items.length > 0) {
                await this._guardarItems(client, notaId, nota.items);
            }

            return notaId;
        }).then(id => this.obtenerPorId(id));
    }

    /**
     * Actualiza una nota de salida
     * @param {NotaSalida} nota - Nota a actualizar
     * @returns {Promise<NotaSalida>}
     */
    async actualizar(nota) {
        return this.transaction(async (client) => {
            const data = nota.toDatabase();

            await client.query(`
                UPDATE notas_salida SET
                    numero_oa = $1, fecha_emision = $2, fecha_despacho = $3,
                    fecha_entrega = $4, despachado_por = $5, despachado_por_id = $6,
                    recibido_por = $7, recibido_por_id = $8, observaciones = $9,
                    firma_despacho = $10, firma_recepcion = $11, estado = $12
                WHERE id = $13
            `, [
                data.numero_oa, data.fecha_emision, data.fecha_despacho,
                data.fecha_entrega, data.despachado_por, data.despachado_por_id,
                data.recibido_por, data.recibido_por_id, data.observaciones,
                data.firma_despacho, data.firma_recepcion, data.estado,
                data.id
            ]);

            // Actualizar items
            if (nota.items) {
                await client.query('DELETE FROM notas_salida_items WHERE nota_salida_id = $1', [data.id]);
                if (nota.items.length > 0) {
                    await this._guardarItems(client, data.id, nota.items);
                }
            }

            return data.id;
        }).then(id => this.obtenerPorId(id));
    }

    /**
     * Actualiza el estado de una nota
     * @param {number} id - ID de la nota
     * @param {string} estado - Nuevo estado
     * @param {Object} datos - Datos adicionales
     * @returns {Promise<NotaSalida>}
     */
    async actualizarEstado(id, estado, datos = {}) {
        let query = 'UPDATE notas_salida SET estado = $1';
        const params = [estado];
        let paramIndex = 2;

        if (datos.despachado_por) {
            query += `, despachado_por = $${paramIndex++}, despachado_por_id = $${paramIndex++}, fecha_despacho = CURRENT_TIMESTAMP`;
            params.push(datos.despachado_por, datos.despachado_por_id);
        }

        if (datos.recibido_por) {
            query += `, recibido_por = $${paramIndex++}, recibido_por_id = $${paramIndex++}, fecha_entrega = CURRENT_TIMESTAMP`;
            params.push(datos.recibido_por, datos.recibido_por_id);
        }

        if (datos.firma_despacho) {
            query += `, firma_despacho = $${paramIndex++}`;
            params.push(datos.firma_despacho);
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
     * Guarda los items de una nota
     * @private
     */
    async _guardarItems(client, notaId, items) {
        for (const item of items) {
            await client.query(`
                INSERT INTO notas_salida_items (
                    nota_salida_id, producto_id, producto_nombre, cantidad_solicitada,
                    cantidad_despachada, unidad, lote, fecha_vencimiento, observaciones
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            `, [
                notaId, item.producto_id, item.producto_nombre || item.nombre,
                item.cantidad_solicitada || 0, item.cantidad_despachada ?? item.cantidad ?? 0,
                item.unidad, item.lote, item.fecha_vencimiento, item.observaciones
            ]);
        }
    }

    /**
     * Incrementa el contador de NS
     * @private
     */
    async _incrementarContador(client, clave) {
        const result = await client.query(
            'SELECT ultimo_numero FROM contadores WHERE tipo = $1 AND clave = $2',
            ['NS', clave]
        );

        let contador = 1;
        if (result.rows.length > 0) {
            contador = result.rows[0].ultimo_numero + 1;
            await client.query(
                'UPDATE contadores SET ultimo_numero = $1 WHERE tipo = $2 AND clave = $3',
                [contador, 'NS', clave]
            );
        } else {
            await client.query(
                'INSERT INTO contadores (tipo, clave, ultimo_numero) VALUES ($1, $2, $3)',
                ['NS', clave, 1]
            );
        }

        return contador;
    }

    /**
     * Obtiene el proximo numero de NS
     * @returns {Promise<Object>}
     */
    async obtenerProximoNumero() {
        const clave = String(new Date().getFullYear());
        const result = await this.db.query(
            'SELECT ultimo_numero FROM contadores WHERE tipo = $1 AND clave = $2',
            ['NS', clave]
        );

        const contador = result.rows.length > 0 ? result.rows[0].ultimo_numero + 1 : 1;

        return {
            contador,
            numeroNS: NotaSalida.generarNumeroNS(contador)
        };
    }

    /**
     * Obtiene estadisticas de notas
     * @returns {Promise<Object>}
     */
    async obtenerEstadisticas() {
        const result = await this.db.query(`
            SELECT estado, COUNT(*) as cantidad FROM notas_salida GROUP BY estado
        `);

        const stats = {
            total: 0,
            pendientes: 0,
            despachadas: 0,
            entregadas: 0
        };

        result.rows.forEach(row => {
            const cantidad = parseInt(row.cantidad);
            stats.total += cantidad;
            switch (row.estado) {
                case ESTADOS_NS.PENDIENTE:
                    stats.pendientes = cantidad;
                    break;
                case ESTADOS_NS.DESPACHADA:
                    stats.despachadas = cantidad;
                    break;
                case ESTADOS_NS.ENTREGADA:
                    stats.entregadas = cantidad;
                    break;
            }
        });

        return stats;
    }

    /**
     * Elimina una nota (solo pendientes)
     * @param {number} id - ID de la nota
     * @returns {Promise<boolean>}
     */
    async eliminar(id) {
        return this.transaction(async (client) => {
            await client.query('DELETE FROM notas_salida_items WHERE nota_salida_id = $1', [id]);
            await client.query('DELETE FROM notas_salida WHERE id = $1', [id]);
            return true;
        });
    }
}

module.exports = NotaSalidaRepository;

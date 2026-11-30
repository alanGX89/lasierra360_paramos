/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPOSITORIO: DESCARGO DE AGROQUIMICOS - PostgreSQL
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Acceso a datos para Descargos de Agroquimicos (DA).
 *
 * @version 2.0.0
 * @date 2026-01-29
 */

const BaseRepository = require('./BaseRepository');
const { numeroDerivado, numeroLibre } = require('../utils/numeracion');
const { DescargoAgroquimicos, ESTADOS_DA } = require('../models/DescargoAgroquimicos');

class DescargoRepository extends BaseRepository {
    constructor() {
        super('descargos_agroquimicos', DescargoAgroquimicos);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene todos los descargos
     * @param {Object} filtros - Filtros opcionales
     * @returns {Promise<DescargoAgroquimicos[]>}
     */
    async obtenerTodos(filtros = {}) {
        let query = 'SELECT * FROM descargos_agroquimicos WHERE 1=1';
        const params = [];
        let paramIndex = 1;

        if (filtros.estado) {
            query += ` AND estado = $${paramIndex++}`;
            params.push(filtros.estado.toLowerCase());
        }

        if (filtros.orden_aplicacion_id) {
            query += ` AND orden_aplicacion_id = $${paramIndex++}`;
            params.push(filtros.orden_aplicacion_id);
        }

        if (filtros.ejecutado_por_id) {
            query += ` AND ejecutado_por_id = $${paramIndex++}`;
            params.push(filtros.ejecutado_por_id);
        }

        if (filtros.fecha_desde) {
            query += ` AND fecha_aplicacion >= $${paramIndex++}`;
            params.push(filtros.fecha_desde);
        }

        if (filtros.fecha_hasta) {
            query += ` AND fecha_aplicacion <= $${paramIndex++}`;
            params.push(filtros.fecha_hasta);
        }

        query += ' ORDER BY created_at DESC';

        const result = await this.db.query(query, params);

        const descargos = [];
        for (const row of result.rows) {
            row.productos_aplicados = await this._obtenerProductos(row.id);
            descargos.push(DescargoAgroquimicos.fromDatabase(row));
        }

        return descargos;
    }

    /**
     * Obtiene un descargo por ID
     * @param {number} id - ID del descargo
     * @returns {Promise<DescargoAgroquimicos|null>}
     */
    async obtenerPorId(id) {
        const result = await this.db.query(
            'SELECT * FROM descargos_agroquimicos WHERE id = $1',
            [id]
        );

        if (result.rows.length === 0) return null;

        const descargo = result.rows[0];
        descargo.productos_aplicados = await this._obtenerProductos(id);

        return DescargoAgroquimicos.fromDatabase(descargo);
    }

    /**
     * Obtiene un descargo por numero
     * @param {string} numeroDA - Numero del descargo
     * @returns {Promise<DescargoAgroquimicos|null>}
     */
    async obtenerPorNumero(numeroDA) {
        const result = await this.db.query(
            'SELECT * FROM descargos_agroquimicos WHERE numero_da = $1',
            [numeroDA]
        );

        if (result.rows.length === 0) return null;

        const descargo = result.rows[0];
        descargo.productos_aplicados = await this._obtenerProductos(descargo.id);

        return DescargoAgroquimicos.fromDatabase(descargo);
    }

    /**
     * Obtiene descargos en borrador
     * @returns {Promise<DescargoAgroquimicos[]>}
     */
    async obtenerBorradores() {
        return this.obtenerTodos({ estado: ESTADOS_DA.BORRADOR });
    }

    /**
     * Obtiene descargo por orden de aplicacion
     * @param {number} ordenId - ID de la orden
     * @returns {Promise<DescargoAgroquimicos|null>}
     */
    async obtenerPorOrden(ordenId) {
        const descargos = await this.obtenerTodos({ orden_aplicacion_id: ordenId });
        return descargos.length > 0 ? descargos[0] : null;
    }

    /**
     * Obtiene productos de un descargo
     * @private
     */
    async _obtenerProductos(descargoId) {
        const result = await this.db.query(
            'SELECT * FROM descargos_productos WHERE descargo_id = $1',
            [descargoId]
        );
        return result.rows;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS DE ESCRITURA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Crea un nuevo descargo
     * @param {DescargoAgroquimicos} descargo - Descargo a crear
     * @returns {Promise<DescargoAgroquimicos>}
     */
    async crear(descargo) {
        return this.transaction(async (client) => {
            // Generar numero si no tiene
            // Número del papel: hereda el de la OA (DES-VER-25/26-035)
            if (!descargo.numero_da) {
                const derivado = numeroDerivado('DA', descargo.numero_oa);
                if (derivado) {
                    descargo.numero_da = await numeroLibre(client, 'descargos_agroquimicos', 'numero_da', derivado);
                } else {
                    const anio = new Date().getFullYear();
                    const contador = await this._incrementarContador(client, anio);
                    descargo.numero_da = DescargoAgroquimicos.generarNumeroDA(contador);
                }
            }

            const data = descargo.toDatabase();

            const result = await client.query(`
                INSERT INTO descargos_agroquimicos (
                    numero_da, orden_aplicacion_id, numero_oa, nota_salida_id, numero_ns,
                    devolucion_id, numero_dev,
                    fecha_aplicacion, hora_inicio, hora_fin, lotes_aplicados, area_aplicada,
                    condiciones_climaticas, temperatura, humedad, velocidad_viento,
                    boquilla, caudal_lt_ha, tiempo_humedad,
                    ejecutado_por, ejecutado_por_id, operadores_campo, maquinaria_utilizada,
                    observaciones, incidencias, firma_tecnico, estado
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27)
                RETURNING id
            `, [
                data.numero_da, data.orden_aplicacion_id, data.numero_oa, data.nota_salida_id, data.numero_ns,
                data.devolucion_id, data.numero_dev,
                data.fecha_aplicacion, data.hora_inicio, data.hora_fin, data.lotes_aplicados, data.area_aplicada,
                data.condiciones_climaticas, data.temperatura, data.humedad, data.velocidad_viento,
                data.boquilla, data.caudal_lt_ha, data.tiempo_humedad,
                data.ejecutado_por, data.ejecutado_por_id, data.operadores_campo, data.maquinaria_utilizada,
                data.observaciones, data.incidencias, data.firma_tecnico, data.estado
            ]);

            const descargoId = result.rows[0].id;

            // Guardar productos
            if (descargo.productos_aplicados && descargo.productos_aplicados.length > 0) {
                await this._guardarProductos(client, descargoId, descargo.productos_aplicados);
            }

            return descargoId;
        }).then(id => this.obtenerPorId(id));
    }

    /**
     * Actualiza un descargo
     * @param {DescargoAgroquimicos} descargo - Descargo a actualizar
     * @returns {Promise<DescargoAgroquimicos>}
     */
    async actualizar(descargo) {
        return this.transaction(async (client) => {
            const data = descargo.toDatabase();

            await client.query(`
                UPDATE descargos_agroquimicos SET
                    numero_oa = $1, numero_ns = $2, devolucion_id = $3, numero_dev = $4,
                    fecha_aplicacion = $5, hora_inicio = $6,
                    hora_fin = $7, lotes_aplicados = $8, area_aplicada = $9,
                    condiciones_climaticas = $10, temperatura = $11, humedad = $12, velocidad_viento = $13,
                    boquilla = $14, caudal_lt_ha = $15, tiempo_humedad = $16,
                    ejecutado_por = $17, ejecutado_por_id = $18, operadores_campo = $19,
                    maquinaria_utilizada = $20, observaciones = $21, incidencias = $22,
                    firma_tecnico = $23, estado = $24
                WHERE id = $25
            `, [
                data.numero_oa, data.numero_ns, data.devolucion_id, data.numero_dev, data.fecha_aplicacion, data.hora_inicio,
                data.hora_fin, data.lotes_aplicados, data.area_aplicada,
                data.condiciones_climaticas, data.temperatura, data.humedad, data.velocidad_viento,
                data.boquilla, data.caudal_lt_ha, data.tiempo_humedad,
                data.ejecutado_por, data.ejecutado_por_id, data.operadores_campo,
                data.maquinaria_utilizada, data.observaciones, data.incidencias,
                data.firma_tecnico, data.estado, data.id
            ]);

            // Actualizar productos
            if (descargo.productos_aplicados) {
                await client.query('DELETE FROM descargos_productos WHERE descargo_id = $1', [data.id]);
                if (descargo.productos_aplicados.length > 0) {
                    await this._guardarProductos(client, data.id, descargo.productos_aplicados);
                }
            }

            return data.id;
        }).then(id => this.obtenerPorId(id));
    }

    /**
     * Actualiza el estado de un descargo
     * @param {number} id - ID del descargo
     * @param {string} estado - Nuevo estado
     * @returns {Promise<DescargoAgroquimicos>}
     */
    async actualizarEstado(id, estado) {
        await this.db.query(
            'UPDATE descargos_agroquimicos SET estado = $1 WHERE id = $2',
            [estado, id]
        );

        return this.obtenerPorId(id);
    }

    /**
     * Guarda los productos de un descargo
     * @private
     */
    async _guardarProductos(client, descargoId, productos) {
        for (const prod of productos) {
            // producto_id puede venir vacío o como el nombre del producto (fallback del
            // pincel de pintado cuando la NS no trajo el id real) — solo se inserta si
            // es un entero válido, para no romper el FK a productos(id).
            const productoIdNum = /^\d+$/.test(String(prod.producto_id)) ? parseInt(prod.producto_id, 10) : null;
            await client.query(`
                INSERT INTO descargos_productos (
                    descargo_id, producto_id, producto_nombre, cantidad_despachada,
                    cantidad_aplicada, cantidad_devuelta, unidad, dosis_real, observaciones,
                    area_pintada_ha, pintado_geojson
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            `, [
                descargoId, productoIdNum, prod.producto_nombre || prod.nombre,
                prod.cantidad_despachada || 0, prod.cantidad_aplicada ?? prod.cantidad ?? 0,
                prod.cantidad_devuelta || 0, prod.unidad, prod.dosis_real,
                prod.observaciones,
                prod.area_pintada_ha || null,
                prod.pintado_geojson ? JSON.stringify(prod.pintado_geojson) : null
            ]);
        }
    }

    /**
     * Incrementa el contador de DA
     * @private
     */
    async _incrementarContador(client, anio) {
        const claveAnio = anio.toString();
        const result = await client.query(
            'SELECT ultimo_numero FROM contadores WHERE tipo = $1 AND clave = $2',
            ['DA', claveAnio]
        );

        let contador = 1;
        if (result.rows.length > 0) {
            contador = result.rows[0].ultimo_numero + 1;
            await client.query(
                'UPDATE contadores SET ultimo_numero = $1 WHERE tipo = $2 AND clave = $3',
                [contador, 'DA', claveAnio]
            );
        } else {
            await client.query(
                'INSERT INTO contadores (tipo, clave, ultimo_numero) VALUES ($1, $2, $3)',
                ['DA', claveAnio, 1]
            );
        }

        return contador;
    }

    /**
     * Obtiene el proximo numero de DA
     * @returns {Promise<Object>}
     */
    async obtenerProximoNumero() {
        const anio = new Date().getFullYear();
        const claveAnio = anio.toString();
        const result = await this.db.query(
            'SELECT ultimo_numero FROM contadores WHERE tipo = $1 AND clave = $2',
            ['DA', claveAnio]
        );

        const contador = result.rows.length > 0 ? result.rows[0].ultimo_numero + 1 : 1;

        return {
            contador,
            numeroDA: DescargoAgroquimicos.generarNumeroDA(contador)
        };
    }

    /**
     * Obtiene estadisticas de descargos
     * @returns {Promise<Object>}
     */
    async obtenerEstadisticas() {
        const result = await this.db.query(`
            SELECT estado, COUNT(*) as cantidad, COALESCE(SUM(area_aplicada), 0) as area
            FROM descargos_agroquimicos GROUP BY estado
        `);

        const stats = {
            total: 0,
            borradores: 0,
            registrados: 0,
            validados: 0,
            areaTotal: 0
        };

        result.rows.forEach(row => {
            const cantidad = parseInt(row.cantidad);
            stats.total += cantidad;
            stats.areaTotal += parseFloat(row.area) || 0;
            switch (row.estado) {
                case ESTADOS_DA.BORRADOR:
                    stats.borradores = cantidad;
                    break;
                case ESTADOS_DA.REGISTRADO:
                    stats.registrados = cantidad;
                    break;
                case ESTADOS_DA.VALIDADO:
                    stats.validados = cantidad;
                    break;
            }
        });

        return stats;
    }

    /**
     * Elimina un descargo (solo borradores)
     * @param {number} id - ID del descargo
     * @returns {Promise<boolean>}
     */
    async eliminar(id) {
        return this.transaction(async (client) => {
            await client.query('DELETE FROM descargos_productos WHERE descargo_id = $1', [id]);
            await client.query('DELETE FROM descargos_agroquimicos WHERE id = $1', [id]);
            return true;
        });
    }
}

module.exports = DescargoRepository;

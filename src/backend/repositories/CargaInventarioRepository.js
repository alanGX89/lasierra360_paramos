/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPOSITORIO DE CARGAS DE INVENTARIO - PostgreSQL
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Maneja el historial de cargas de inventario (masivas e individuales).
 *
 * @version 1.0.0
 * @date 2026-02-04
 */

const BaseRepository = require('./BaseRepository');

class CargaInventarioRepository extends BaseRepository {
    constructor() {
        super('cargas_inventario', null);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // CREAR CARGA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Crea un nuevo registro de carga
     * @param {Object} datos - Datos de la carga
     * @returns {Promise<Object>}
     */
    async crearCarga(datos) {
        const query = `
            INSERT INTO cargas_inventario (
                tipo_carga,
                usuario_id,
                archivo_origen,
                total_productos,
                productos_nuevos,
                productos_actualizados,
                errores,
                observaciones
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING *
        `;

        const values = [
            datos.tipo_carga,
            datos.usuario_id,
            datos.archivo_origen || null,
            datos.total_productos || 0,
            datos.productos_nuevos || 0,
            datos.productos_actualizados || 0,
            datos.errores || 0,
            datos.observaciones || null
        ];

        const result = await this.db.query(query, values);
        return result.rows[0];
    }

    /**
     * Actualiza contadores de una carga
     * @param {number} cargaId - ID de la carga
     * @param {Object} contadores - Contadores a actualizar
     * @returns {Promise<Object>}
     */
    async actualizarContadores(cargaId, contadores) {
        const query = `
            UPDATE cargas_inventario
            SET
                total_productos = $2,
                productos_nuevos = $3,
                productos_actualizados = $4,
                errores = $5
            WHERE id = $1
            RETURNING *
        `;

        const values = [
            cargaId,
            contadores.total_productos || 0,
            contadores.productos_nuevos || 0,
            contadores.productos_actualizados || 0,
            contadores.errores || 0
        ];

        const result = await this.db.query(query, values);
        return result.rows[0];
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ITEMS DE CARGA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Agrega un item a la carga
     * @param {Object} item - Datos del item
     * @returns {Promise<Object>}
     */
    async agregarItem(item) {
        const query = `
            INSERT INTO cargas_inventario_items (
                carga_id,
                producto_id,
                fila_excel,
                accion,
                datos_originales,
                cantidad_anterior,
                cantidad_nueva,
                mensaje_error
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING *
        `;

        const values = [
            item.carga_id,
            item.producto_id || null,
            item.fila_excel || null,
            item.accion,
            JSON.stringify(item.datos_originales || {}),
            item.cantidad_anterior || null,
            item.cantidad_nueva || null,
            item.mensaje_error || null
        ];

        const result = await this.db.query(query, values);
        return result.rows[0];
    }

    /**
     * Obtiene los items de una carga
     * @param {number} cargaId - ID de la carga
     * @returns {Promise<Array>}
     */
    async obtenerItems(cargaId) {
        const query = `
            SELECT
                ci.*,
                p.nombre AS producto_nombre,
                p.codigo AS producto_codigo
            FROM cargas_inventario_items ci
            LEFT JOIN productos p ON ci.producto_id = p.id
            WHERE ci.carga_id = $1
            ORDER BY ci.fila_excel ASC, ci.id ASC
        `;

        const result = await this.db.query(query, [cargaId]);
        return result.rows;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // CONSULTAS DE HISTORIAL
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene el historial de cargas con información del usuario
     * @param {Object} filtros - Filtros de búsqueda
     * @returns {Promise<Object>}
     */
    async obtenerHistorial(filtros = {}) {
        let query = `
            SELECT
                c.*,
                u.username,
                u.nombre_completo AS usuario_nombre,
                u.rol AS usuario_rol
            FROM cargas_inventario c
            JOIN usuarios u ON c.usuario_id = u.id
            WHERE 1=1
        `;

        const values = [];
        let paramIndex = 1;

        // Filtro por usuario
        if (filtros.usuario_id) {
            query += ` AND c.usuario_id = $${paramIndex++}`;
            values.push(filtros.usuario_id);
        }

        // Filtro por tipo de carga
        if (filtros.tipo_carga) {
            query += ` AND c.tipo_carga = $${paramIndex++}`;
            values.push(filtros.tipo_carga);
        }

        // Filtro por fecha desde
        if (filtros.fecha_desde) {
            query += ` AND c.fecha_carga >= $${paramIndex++}`;
            values.push(filtros.fecha_desde);
        }

        // Filtro por fecha hasta
        if (filtros.fecha_hasta) {
            query += ` AND c.fecha_carga <= $${paramIndex++}`;
            values.push(filtros.fecha_hasta);
        }

        // Ordenar
        query += ' ORDER BY c.fecha_carga DESC';

        // Paginación
        const limite = filtros.limite || 50;
        const offset = filtros.offset || 0;

        query += ` LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
        values.push(limite, offset);

        const result = await this.db.query(query, values);

        // Obtener total
        let countQuery = `
            SELECT COUNT(*) FROM cargas_inventario c WHERE 1=1
        `;
        const countValues = [];
        let countIndex = 1;

        if (filtros.usuario_id) {
            countQuery += ` AND c.usuario_id = $${countIndex++}`;
            countValues.push(filtros.usuario_id);
        }
        if (filtros.tipo_carga) {
            countQuery += ` AND c.tipo_carga = $${countIndex++}`;
            countValues.push(filtros.tipo_carga);
        }
        if (filtros.fecha_desde) {
            countQuery += ` AND c.fecha_carga >= $${countIndex++}`;
            countValues.push(filtros.fecha_desde);
        }
        if (filtros.fecha_hasta) {
            countQuery += ` AND c.fecha_carga <= $${countIndex++}`;
            countValues.push(filtros.fecha_hasta);
        }

        const countResult = await this.db.query(countQuery, countValues);

        return {
            cargas: result.rows,
            total: parseInt(countResult.rows[0].count),
            limite,
            offset
        };
    }

    /**
     * Obtiene una carga por ID con sus items
     * @param {number} id - ID de la carga
     * @returns {Promise<Object|null>}
     */
    async obtenerPorIdConItems(id) {
        // Obtener carga
        const cargaQuery = `
            SELECT
                c.*,
                u.username,
                u.nombre_completo AS usuario_nombre,
                u.rol AS usuario_rol
            FROM cargas_inventario c
            JOIN usuarios u ON c.usuario_id = u.id
            WHERE c.id = $1
        `;

        const cargaResult = await this.db.query(cargaQuery, [id]);

        if (cargaResult.rows.length === 0) {
            return null;
        }

        const carga = cargaResult.rows[0];

        // Obtener items
        carga.items = await this.obtenerItems(id);

        return carga;
    }

    /**
     * Obtiene productos agregados por un usuario específico
     * @param {number} usuarioId - ID del usuario
     * @param {Object} filtros - Filtros adicionales
     * @returns {Promise<Array>}
     */
    async obtenerProductosPorUsuario(usuarioId, filtros = {}) {
        let query = `
            SELECT
                p.*,
                c.fecha_carga,
                c.tipo_carga,
                c.archivo_origen
            FROM productos p
            JOIN cargas_inventario c ON p.carga_id = c.id
            WHERE p.creado_por_id = $1
        `;

        const values = [usuarioId];
        let paramIndex = 2;

        if (filtros.fecha_desde) {
            query += ` AND c.fecha_carga >= $${paramIndex++}`;
            values.push(filtros.fecha_desde);
        }

        if (filtros.fecha_hasta) {
            query += ` AND c.fecha_carga <= $${paramIndex++}`;
            values.push(filtros.fecha_hasta);
        }

        query += ' ORDER BY c.fecha_carga DESC, p.nombre ASC';

        if (filtros.limite) {
            query += ` LIMIT $${paramIndex++}`;
            values.push(filtros.limite);
        }

        const result = await this.db.query(query, values);
        return result.rows;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ESTADÍSTICAS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene estadísticas de cargas por usuario
     * @param {number} usuarioId - ID del usuario (opcional)
     * @returns {Promise<Object>}
     */
    async obtenerEstadisticas(usuarioId = null) {
        let query = `
            SELECT
                COUNT(*) AS total_cargas,
                SUM(total_productos) AS total_productos,
                SUM(productos_nuevos) AS total_nuevos,
                SUM(productos_actualizados) AS total_actualizados,
                SUM(errores) AS total_errores,
                COUNT(CASE WHEN tipo_carga = 'masiva' THEN 1 END) AS cargas_masivas,
                COUNT(CASE WHEN tipo_carga = 'individual' THEN 1 END) AS cargas_individuales
            FROM cargas_inventario
        `;

        const values = [];

        if (usuarioId) {
            query += ' WHERE usuario_id = $1';
            values.push(usuarioId);
        }

        const result = await this.db.query(query, values);
        return result.rows[0];
    }
}

module.exports = CargaInventarioRepository;

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPOSITORIO: PRODUCTO (INVENTARIO) - PostgreSQL
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Acceso a datos para Productos del inventario.
 * Incluye manejo de stock y movimientos.
 *
 * @version 3.0.0
 * @date 2026-06-22
 */

const BaseRepository = require('./BaseRepository');
const { Producto } = require('../models/Producto');

const PRODUCTO_SELECT = `
    SELECT 
        p.*,
        COALESCE(ist.stock_total, 0.00) AS stock_total,
        COALESCE(ist.stock_total, 0.00) AS stock_actual,
        c.nombre AS categoria_nombre,
        c.nombre AS categoria,
        u.codigo AS unidad_codigo,
        u.codigo AS unidad,
        (
            SELECT MIN(li.fecha_vencimiento) 
            FROM lotes_ingreso li 
            WHERE li.producto_id = p.id
        ) AS fecha_vencimiento,
        COALESCE(
            (
                SELECT pcl.precio_unidad_medida 
                FROM lotes_ingreso li
                JOIN precios_costos_log pcl ON pcl.lote_ingreso_id = li.id
                WHERE li.producto_id = p.id AND li.estado_contable = 'PROCESADO'
                ORDER BY li.fecha_ingreso DESC, pcl.fecha_asignacion DESC
                LIMIT 1
            ), 0.00
        ) AS precio_unitario,
        (
            SELECT string_agg(li.capacidad_envase::text, ', ' ORDER BY li.fecha_ingreso DESC)
            FROM lotes_ingreso li
            WHERE li.producto_id = p.id
        ) AS lotes_envases,
        (
            SELECT string_agg(li.cantidad_unidades::text, ', ' ORDER BY li.fecha_ingreso DESC)
            FROM lotes_ingreso li
            WHERE li.producto_id = p.id
        ) AS lotes_cantidades,
        (
            SELECT string_agg(to_char(li.fecha_vencimiento, 'DD/MM/YYYY'), ', ' ORDER BY li.fecha_ingreso DESC)
            FROM lotes_ingreso li
            WHERE li.producto_id = p.id
        ) AS lotes_vencimientos
    FROM productos p
    LEFT JOIN inventario_stock ist ON ist.producto_id = p.id
    LEFT JOIN categorias_producto c ON p.categoria_id = c.id
    LEFT JOIN unidades_medida u ON p.unidad_medida_id = u.id
`;

class ProductoRepository extends BaseRepository {
    constructor() {
        super('productos', Producto);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene todos los productos
     * @param {boolean} incluirInactivos - Incluir productos inactivos
     * @returns {Promise<Producto[]>}
     */
    async obtenerTodos(incluirInactivos = false) {
        const whereClause = incluirInactivos ? '' : 'WHERE p.activo = TRUE';
        const result = await this.db.query(`
            ${PRODUCTO_SELECT}
            ${whereClause}
            ORDER BY p.nombre_comercial ASC
        `);
        return result.rows.map(row => Producto.fromDatabase(row));
    }

    /**
     * Obtiene un producto por ID
     * @param {number} id - ID del producto
     * @returns {Promise<Producto|null>}
     */
    async obtenerPorId(id) {
        const result = await this.db.query(`
            ${PRODUCTO_SELECT}
            WHERE p.id = $1
        `, [id]);
        if (result.rows.length === 0) return null;
        return Producto.fromDatabase(result.rows[0]);
    }

    /**
     * Obtiene un producto por codigo
     * @param {string} codigo - Codigo del producto
     * @returns {Promise<Producto|null>}
     */
    async obtenerPorCodigo(codigo) {
        const result = await this.db.query(`
            ${PRODUCTO_SELECT}
            WHERE p.codigo = $1
        `, [codigo]);
        if (result.rows.length === 0) return null;
        return Producto.fromDatabase(result.rows[0]);
    }

    /**
     * Obtiene productos por categoria
     * @param {string} categoria - Nombre de la categoría
     * @returns {Promise<Producto[]>}
     */
    async obtenerPorCategoria(categoria) {
        const result = await this.db.query(`
            ${PRODUCTO_SELECT}
            WHERE p.activo = TRUE AND LOWER(c.nombre) = $1
            ORDER BY p.nombre_comercial ASC
        `, [categoria.toLowerCase().trim()]);
        return result.rows.map(row => Producto.fromDatabase(row));
    }

    /**
     * Busca productos por nombre o ingrediente activo
     * @param {string} termino - Termino de busqueda
     * @returns {Promise<Producto[]>}
     */
    async buscar(termino) {
        const result = await this.db.query(`
            ${PRODUCTO_SELECT}
            WHERE p.activo = TRUE
            AND (p.nombre_comercial ILIKE $1 OR p.ingrediente_activo ILIKE $1 OR p.codigo ILIKE $1)
            ORDER BY p.nombre_comercial ASC
        `, [`%${termino}%`]);

        return result.rows.map(row => Producto.fromDatabase(row));
    }

    /**
     * Busca un producto por nombre exacto (normalizado)
     * @param {string} nombreNormalizado - Nombre en minúsculas y sin espacios extras
     * @returns {Promise<Producto|null>}
     */
    async buscarPorNombreExacto(nombreNormalizado) {
        const result = await this.db.query(`
            ${PRODUCTO_SELECT}
            WHERE LOWER(TRIM(p.nombre_comercial)) = $1 OR LOWER(TRIM(p.nombre)) = $1
            LIMIT 1
        `, [nombreNormalizado]);

        if (result.rows.length === 0) return null;
        return Producto.fromDatabase(result.rows[0]);
    }

    /**
     * Obtiene productos con stock bajo
     * @returns {Promise<Producto[]>}
     */
    async obtenerStockBajo() {
        const result = await this.db.query(`
            ${PRODUCTO_SELECT}
            WHERE p.activo = TRUE AND COALESCE(ist.stock_total, 0.00) <= p.stock_minimo
            ORDER BY (COALESCE(ist.stock_total, 0.00) / NULLIF(p.stock_minimo, 0)) ASC
        `);

        return result.rows.map(row => Producto.fromDatabase(row));
    }

    /**
     * Obtiene productos proximos a vencer basados en sus lotes
     * @param {number} diasLimite - Dias limite para considerar proximo a vencer
     * @returns {Promise<Producto[]>}
     */
    async obtenerProximosAVencer(diasLimite = 90) {
        const result = await this.db.query(`
            SELECT DISTINCT p.id
            FROM productos p
            JOIN lotes_ingreso li ON li.producto_id = p.id
            WHERE p.activo = TRUE
            AND li.fecha_vencimiento IS NOT NULL
            AND li.fecha_vencimiento >= CURRENT_DATE
            AND li.fecha_vencimiento <= CURRENT_DATE + INTERVAL '${diasLimite} days'
        `);
        const ids = result.rows.map(r => r.id);
        if (ids.length === 0) return [];

        const prodResult = await this.db.query(`
            ${PRODUCTO_SELECT}
            WHERE p.id = ANY($1)
        `, [ids]);

        return prodResult.rows.map(row => Producto.fromDatabase(row));
    }

    /**
     * Obtiene productos con algún lote ya vencido (fecha_vencimiento < hoy)
     * @returns {Promise<Producto[]>}
     */
    async obtenerVencidos() {
        const result = await this.db.query(`
            SELECT DISTINCT p.id
            FROM productos p
            JOIN lotes_ingreso li ON li.producto_id = p.id
            WHERE p.activo = TRUE
            AND li.fecha_vencimiento IS NOT NULL
            AND li.fecha_vencimiento < CURRENT_DATE
        `);
        const ids = result.rows.map(r => r.id);
        if (ids.length === 0) return [];

        const prodResult = await this.db.query(`
            ${PRODUCTO_SELECT}
            WHERE p.id = ANY($1)
        `, [ids]);

        return prodResult.rows.map(row => Producto.fromDatabase(row));
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS DE ESCRITURA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Crea un nuevo producto
     * @param {Producto} producto - Producto a crear
     * @returns {Promise<Producto>}
     */
    async crear(producto) {
        const data = producto.toDatabase ? producto.toDatabase() : producto;

        // Generar codigo si no tiene
        if (!data.codigo) {
            data.codigo = await this._generarCodigo(data.categoria_id);
        }

        return this.transaction(async (client) => {
            const result = await client.query(`
                INSERT INTO productos (
                    codigo, nombre, nombre_comercial, ingrediente_activo,
                    concentracion, formulacion, casa_comercial, proveedor,
                    origen, dosis_recomendada, area_aplicacion,
                    unidad_medida_id, categoria_id, stock_minimo, stock_maximo,
                    activo
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
                RETURNING id
            `, [
                data.codigo, data.nombre_comercial, data.nombre_comercial, data.ingrediente_activo,
                data.concentracion, data.formulacion, data.casa_comercial, data.casa_comercial,
                data.origen, data.dosis_recomendada, data.area_aplicacion,
                data.unidad_medida_id, data.categoria_id, data.stock_minimo || 10.00, data.stock_maximo,
                true
            ]);

            const newId = result.rows[0].id;

            // Inicializar en inventario_stock
            await client.query(`
                INSERT INTO inventario_stock (producto_id, stock_total)
                VALUES ($1, 0.00)
            `, [newId]);

            return newId;
        }).then(newId => this.obtenerPorId(newId));
    }

    /**
     * Actualiza un producto
     * @param {Producto} producto - Producto con cambios
     * @returns {Promise<Producto>}
     */
    async actualizar(producto) {
        const data = producto.toDatabase();

        await this.db.query(`
            UPDATE productos SET
                nombre_comercial = $1, nombre = $1, ingrediente_activo = $2,
                concentracion = $3, formulacion = $4, casa_comercial = $5, proveedor = $5,
                origen = $6, dosis_recomendada = $7, area_aplicacion = $8,
                unidad_medida_id = $9, categoria_id = $10, stock_minimo = $11,
                stock_maximo = $12, activo = $13
            WHERE id = $14
            RETURNING id
        `, [
            data.nombre_comercial, data.ingrediente_activo,
            data.concentracion, data.formulacion, data.casa_comercial,
            data.origen, data.dosis_recomendada, data.area_aplicacion,
            data.unidad_medida_id, data.categoria_id, data.stock_minimo,
            data.stock_maximo, data.activo === 1 || data.activo === true, data.id
        ]);

        return this.obtenerPorId(data.id);
    }

    /**
     * Actualiza el stock de un producto en la tabla consolidada inventario_stock
     * @param {number} id - ID del producto
     * @param {number} cantidad - Cantidad a modificar
     * @param {string} tipo - Tipo de movimiento: 'ingreso', 'salida', 'ajuste'
     * @param {Object} info - Informacion adicional del movimiento
     * @returns {Promise<Producto>}
     */
    async actualizarStock(id, cantidad, tipo, info = {}) {
        // pg devuelve NUMERIC como texto: sin esto "1000" + "7.5" concatena en vez de sumar
        cantidad = parseFloat(cantidad);
        if (!Number.isFinite(cantidad) || cantidad < 0) {
            throw new Error(`Cantidad inválida para movimiento de stock: ${cantidad}`);
        }

        return this.transaction(async (client) => {
            // Obtener stock actual de inventario_stock
            const stockResult = await client.query(
                'SELECT stock_total FROM inventario_stock WHERE producto_id = $1 FOR UPDATE',
                [id]
            );

            let stockAnterior = 0.00;
            if (stockResult.rows.length > 0) {
                stockAnterior = parseFloat(stockResult.rows[0].stock_total);
            } else {
                await client.query(
                    'INSERT INTO inventario_stock (producto_id, stock_total) VALUES ($1, 0.00)',
                    [id]
                );
            }

            let stockResultante;

            switch (tipo) {
                case 'ingreso':
                    stockResultante = stockAnterior + cantidad;
                    break;
                case 'salida':
                    if (cantidad > stockAnterior) {
                        throw new Error(`Stock insuficiente. Disponible: ${stockAnterior}`);
                    }
                    stockResultante = stockAnterior - cantidad;
                    break;
                case 'ajuste':
                    stockResultante = cantidad;
                    break;
                default:
                    throw new Error('Tipo de movimiento invalido');
            }

            // Actualizar stock total consolidado
            await client.query(
                'UPDATE inventario_stock SET stock_total = $1, ultima_actualizacion = CURRENT_TIMESTAMP WHERE producto_id = $2',
                [stockResultante, id]
            );

            // Registrar movimiento en el historial movimientos_inventario
            await client.query(`
                INSERT INTO movimientos_inventario (
                    producto_id, tipo, cantidad, stock_anterior, stock_resultante,
                    motivo, documento_tipo, documento_id, usuario_id
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            `, [
                id, tipo, tipo === 'ajuste' ? stockResultante - stockAnterior : cantidad,
                stockAnterior, stockResultante, info.motivo || null,
                info.documentoTipo || null, info.documentoId || null,
                info.usuarioId || null
            ]);

            return id;
        }).then(id => this.obtenerPorId(id));
    }

    /**
     * Desactiva un producto (soft delete)
     * @param {number} id - ID del producto
     * @returns {Promise<boolean>}
     */
    async desactivar(id) {
        const result = await this.db.query(
            'UPDATE productos SET activo = FALSE WHERE id = $1',
            [id]
        );
        return result.rowCount > 0;
    }

    /**
     * Reactiva un producto
     * @param {number} id - ID del producto
     * @returns {Promise<boolean>}
     */
    async reactivar(id) {
        const result = await this.db.query(
            'UPDATE productos SET activo = TRUE WHERE id = $1',
            [id]
        );
        return result.rowCount > 0;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MOVIMIENTOS DE INVENTARIO
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene los movimientos de un producto
     * @param {number} productoId - ID del producto
     * @param {number} limite - Cantidad de registros
     * @returns {Promise<Object[]>}
     */
    async obtenerMovimientos(productoId, limite = 50) {
        const result = await this.db.query(`
            SELECT m.*, p.nombre_comercial as producto_nombre
            FROM movimientos_inventario m
            LEFT JOIN productos p ON m.producto_id = p.id
            WHERE m.producto_id = $1
            ORDER BY m.created_at DESC
            LIMIT $2
        `, [productoId, limite]);

        return result.rows;
    }

    /**
     * Obtiene todos los movimientos recientes
     * @param {number} limite - Cantidad de registros
     * @returns {Promise<Object[]>}
     */
    async obtenerMovimientosRecientes(limite = 100) {
        const result = await this.db.query(`
            SELECT m.*, p.nombre_comercial as producto_nombre
            FROM movimientos_inventario m
            LEFT JOIN productos p ON m.producto_id = p.id
            ORDER BY m.created_at DESC
            LIMIT $1
        `, [limite]);

        return result.rows;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ESTADISTICAS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene estadisticas del inventario con valorizacion dinamica
     * @returns {Promise<Object>}
     */
    async obtenerEstadisticas() {
        const totalResult = await this.db.query(`
            SELECT
                COUNT(p.id) as total_productos,
                SUM(CASE WHEN COALESCE(ist.stock_total, 0) <= p.stock_minimo THEN 1 ELSE 0 END) as stock_bajo,
                SUM(CASE WHEN COALESCE(ist.stock_total, 0) = 0 THEN 1 ELSE 0 END) as sin_stock
            FROM productos p
            LEFT JOIN inventario_stock ist ON ist.producto_id = p.id
            WHERE p.activo = TRUE
        `);

        // Obtener valor total dinámico
        const valorResult = await this.db.query(`
            SELECT 
                p.id,
                COALESCE(ist.stock_total, 0.00) as stock,
                COALESCE(
                    (
                        SELECT pcl.precio_unidad_medida 
                        FROM lotes_ingreso li
                        JOIN precios_costos_log pcl ON pcl.lote_ingreso_id = li.id
                        WHERE li.producto_id = p.id AND li.estado_contable = 'PROCESADO'
                        ORDER BY li.fecha_ingreso DESC, pcl.fecha_asignacion DESC
                        LIMIT 1
                    ), 0.00
                ) AS precio
            FROM productos p
            LEFT JOIN inventario_stock ist ON ist.producto_id = p.id
            WHERE p.activo = TRUE
        `);

        let valorTotal = 0;
        valorResult.rows.forEach(row => {
            valorTotal += parseFloat(row.stock) * parseFloat(row.precio);
        });

        const porCategoria = await this.db.query(`
            SELECT 
                c.nombre as categoria, 
                COUNT(p.id) as total, 
                COALESCE(SUM(ist.stock_total), 0) as stock_total
            FROM productos p
            LEFT JOIN inventario_stock ist ON ist.producto_id = p.id
            LEFT JOIN categorias_producto c ON p.categoria_id = c.id
            WHERE p.activo = TRUE
            GROUP BY c.nombre
        `);

        const stats = {
            totalProductos: parseInt(totalResult.rows[0].total_productos) || 0,
            valorTotal: valorTotal,
            stockBajo: parseInt(totalResult.rows[0].stock_bajo) || 0,
            sinStock: parseInt(totalResult.rows[0].sin_stock) || 0,
            porCategoria: {}
        };

        porCategoria.rows.forEach(row => {
            if (row.categoria) {
                stats.porCategoria[row.categoria] = {
                    total: parseInt(row.total),
                    stockTotal: parseFloat(row.stock_total)
                };
            }
        });

        return stats;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS PRIVADOS
    // ═══════════════════════════════════════════════════════════════════════════

    async _generarCodigo(categoriaId) {
        const catResult = await this.db.query('SELECT nombre FROM categorias_producto WHERE id = $1', [categoriaId]);
        const catName = catResult.rows.length > 0 ? catResult.rows[0].nombre.toLowerCase().trim() : 'otro';

        const prefijos = {
            herbicida: 'HER',
            insecticida: 'INS',
            fungicida: 'FUN',
            fertilizante: 'FER',
            semilla: 'SEM',
            coadyuvante: 'COA',
            otro: 'OTR'
        };

        const prefijo = prefijos[catName] || 'PRO';
        const result = await this.db.query(
            'SELECT COUNT(*) FROM productos WHERE codigo LIKE $1',
            [`${prefijo}%`]
        );
        const count = parseInt(result.rows[0].count) + 1;

        return `${prefijo}-${String(count).padStart(4, '0')}`;
    }
}

module.exports = ProductoRepository;

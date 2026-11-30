/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPOSITORIO BASE - PostgreSQL
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Clase base para todos los repositorios con funcionalidades comunes.
 *
 * @version 2.0.0
 * @date 2026-01-29
 */

const db = require('../config/database');

class BaseRepository {
    /**
     * Constructor
     * @param {string} tableName - Nombre de la tabla principal
     * @param {Function} ModelClass - Clase del modelo (opcional)
     */
    constructor(tableName, ModelClass = null) {
        this.tableName = tableName;
        this.ModelClass = ModelClass;
        this.db = db;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS CRUD BASICOS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene todos los registros
     * @param {Object} options - Opciones de consulta
     * @returns {Promise<Array>}
     */
    async findAll(options = {}) {
        const { where = {}, orderBy = 'id DESC', limit, offset } = options;

        let query = `SELECT * FROM ${this.tableName}`;
        const values = [];
        let paramIndex = 1;

        // WHERE
        const whereKeys = Object.keys(where);
        if (whereKeys.length > 0) {
            const conditions = whereKeys.map(key => {
                values.push(where[key]);
                return `${key} = $${paramIndex++}`;
            });
            query += ` WHERE ${conditions.join(' AND ')}`;
        }

        // ORDER BY
        if (orderBy) {
            query += ` ORDER BY ${orderBy}`;
        }

        // LIMIT y OFFSET
        if (limit) {
            query += ` LIMIT $${paramIndex++}`;
            values.push(limit);
        }
        if (offset) {
            query += ` OFFSET $${paramIndex++}`;
            values.push(offset);
        }

        const result = await db.query(query, values);
        return this.ModelClass
            ? result.rows.map(row => this.ModelClass.fromDatabase(row))
            : result.rows;
    }

    /**
     * Obtiene un registro por ID
     * @param {number} id - ID del registro
     * @returns {Promise<Object|null>}
     */
    async findById(id) {
        const query = `SELECT * FROM ${this.tableName} WHERE id = $1`;
        const result = await db.query(query, [id]);

        if (result.rows.length === 0) return null;

        return this.ModelClass
            ? this.ModelClass.fromDatabase(result.rows[0])
            : result.rows[0];
    }

    /**
     * Obtiene un registro por condicion
     * @param {Object} where - Condiciones
     * @returns {Promise<Object|null>}
     */
    async findOne(where) {
        const keys = Object.keys(where);
        const conditions = keys.map((key, i) => `${key} = $${i + 1}`).join(' AND ');
        const values = keys.map(k => where[k]);

        const query = `SELECT * FROM ${this.tableName} WHERE ${conditions} LIMIT 1`;
        const result = await db.query(query, values);

        if (result.rows.length === 0) return null;

        return this.ModelClass
            ? this.ModelClass.fromDatabase(result.rows[0])
            : result.rows[0];
    }

    /**
     * Crea un nuevo registro
     * @param {Object} data - Datos a insertar
     * @returns {Promise<Object>}
     */
    async create(data) {
        const { columns, placeholders, values } = db.buildInsertClause(data);

        const query = `
            INSERT INTO ${this.tableName} (${columns})
            VALUES (${placeholders})
            RETURNING *
        `;

        const result = await db.query(query, values);

        return this.ModelClass
            ? this.ModelClass.fromDatabase(result.rows[0])
            : result.rows[0];
    }

    /**
     * Actualiza un registro
     * @param {number} id - ID del registro
     * @param {Object} data - Datos a actualizar
     * @returns {Promise<Object>}
     */
    async update(id, data) {
        const { clause, values, nextIndex } = db.buildSetClause(data);
        values.push(id);

        const query = `
            UPDATE ${this.tableName}
            SET ${clause}
            WHERE id = $${nextIndex}
            RETURNING *
        `;

        const result = await db.query(query, values);

        if (result.rows.length === 0) return null;

        return this.ModelClass
            ? this.ModelClass.fromDatabase(result.rows[0])
            : result.rows[0];
    }

    /**
     * Elimina un registro
     * @param {number} id - ID del registro
     * @returns {Promise<boolean>}
     */
    async delete(id) {
        const query = `DELETE FROM ${this.tableName} WHERE id = $1`;
        const result = await db.query(query, [id]);
        return result.rowCount > 0;
    }

    /**
     * Cuenta registros
     * @param {Object} where - Condiciones
     * @returns {Promise<number>}
     */
    async count(where = {}) {
        let query = `SELECT COUNT(*) FROM ${this.tableName}`;
        const values = [];

        const keys = Object.keys(where);
        if (keys.length > 0) {
            const conditions = keys.map((key, i) => {
                values.push(where[key]);
                return `${key} = $${i + 1}`;
            });
            query += ` WHERE ${conditions.join(' AND ')}`;
        }

        const result = await db.query(query, values);
        return parseInt(result.rows[0].count);
    }

    /**
     * Verifica si existe un registro
     * @param {Object} where - Condiciones
     * @returns {Promise<boolean>}
     */
    async exists(where) {
        const count = await this.count(where);
        return count > 0;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS DE UTILIDAD
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Ejecuta una query personalizada
     * @param {string} text - Query SQL
     * @param {Array} params - Parametros
     * @returns {Promise<Object>}
     */
    async query(text, params = []) {
        return db.query(text, params);
    }

    /**
     * Ejecuta dentro de una transaccion
     * @param {Function} callback - Funcion que recibe el cliente
     * @returns {Promise<any>}
     */
    async transaction(callback) {
        return db.transaction(callback);
    }
}

module.exports = BaseRepository;

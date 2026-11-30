/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPOSITORIO: TRACTOR - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Maneja el acceso a datos de tractores (CRUD).
 *
 * @version 1.0.0
 * @date 2026-03-07
 */

const BaseRepository = require('./BaseRepository');
const { Tractor } = require('../models/Tractor');

class TractorRepository extends BaseRepository {
    constructor() {
        super('tractores');
    }

    /**
     * Obtiene todos los tractores catalogados
     */
    async obtenerTodos() {
        const query = `
            SELECT * FROM tractores
            ORDER BY id ASC
        `;
        const result = await this.db.query(query);
        return result.rows.map(row => Tractor.fromDatabase(row));
    }

    /**
     * Obtiene tractores activos únicamente
     */
    async obtenerActivos() {
        const query = `
            SELECT * FROM tractores
            WHERE estado_general = 'ACTIVO'
            ORDER BY id ASC
        `;
        const result = await this.db.query(query);
        return result.rows.map(row => Tractor.fromDatabase(row));
    }

    /**
     * Obtiene por Id
     */
    async obtenerPorId(id) {
        const query = `
            SELECT * FROM tractores WHERE id = $1
        `;
        const result = await this.db.query(query, [id]);
        return result.rows[0] ? Tractor.fromDatabase(result.rows[0]) : null;
    }

    /**
     * Obtiene por Identificador
     */
    async obtenerPorIdentificador(identificador) {
        const query = `
            SELECT * FROM tractores WHERE identificador = $1
        `;
        const result = await this.db.query(query, [identificador]);
        return result.rows[0] ? Tractor.fromDatabase(result.rows[0]) : null;
    }

    /**
     * Crea un tractor
     */
    async crear(tractor) {
        const query = `
            INSERT INTO tractores 
            (identificador, marca, modelo, tipo_propiedad, proveedor, foto_url, estado_general, choferes)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING *
        `;
        const values = [
            tractor.identificador,
            tractor.marca,
            tractor.modelo,
            tractor.tipo_propiedad,
            tractor.proveedor,
            tractor.foto_url,
            tractor.estado_general,
            JSON.stringify(tractor.choferes || [])
        ];

        const result = await this.db.query(query, values);
        return Tractor.fromDatabase(result.rows[0]);
    }

    /**
     * Actualiza un tractor
     */
    async actualizar(id, tractor) {
        const query = `
            UPDATE tractores
            SET identificador = $1, marca = $2, modelo = $3, tipo_propiedad = $4, proveedor = $5, foto_url = COALESCE($6, foto_url), estado_general = $7, choferes = $9, updated_at = CURRENT_TIMESTAMP
            WHERE id = $8
            RETURNING *
        `;
        const values = [
            tractor.identificador,
            tractor.marca,
            tractor.modelo,
            tractor.tipo_propiedad,
            tractor.proveedor,
            tractor.foto_url,
            tractor.estado_general,
            id,
            JSON.stringify(tractor.choferes || [])
        ];

        const result = await this.db.query(query, values);
        return Tractor.fromDatabase(result.rows[0]);
    }

    /**
     * Suma un chofer a la máquina (si ya estaba, no se repite)
     */
    async agregarChofer(id, nombre) {
        const tractor = await this.obtenerPorId(id);
        if (!tractor) return null;
        const choferes = Tractor.normalizarChoferes([...tractor.choferes, nombre]);
        const result = await this.db.query(
            'UPDATE tractores SET choferes = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
            [JSON.stringify(choferes), id]
        );
        return Tractor.fromDatabase(result.rows[0]);
    }
}

module.exports = TractorRepository;

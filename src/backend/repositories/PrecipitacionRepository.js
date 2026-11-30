const db = require('../config/database');

class PrecipitacionRepository {
    async create(data) {
        const query = `
            INSERT INTO registro_precipitaciones 
            (fecha, pluviometro, precipitacion, creado_por_id) 
            VALUES ($1, $2, $3, $4) 
            RETURNING *
        `;
        const values = [data.fecha, data.pluviometro, data.precipitacion, data.creado_por_id];
        const result = await db.query(query, values);
        return result.rows[0];
    }

    async findAll(filters = {}) {
        let query = `
            SELECT p.*, 
                   u1.nombre_completo as creador_nombre, 
                   u2.nombre_completo as eliminador_nombre 
            FROM registro_precipitaciones p
            LEFT JOIN usuarios u1 ON p.creado_por_id = u1.id
            LEFT JOIN usuarios u2 ON p.eliminado_por_id = u2.id
            WHERE p.eliminado = FALSE
        `;
        const values = [];
        let count = 1;

        if (filters.mes) {
            // filters.mes format: 'YYYY-MM'
            const parts = filters.mes.split('-');
            query += ` AND EXTRACT(YEAR FROM p.fecha) = $${count} AND EXTRACT(MONTH FROM p.fecha) = $${count+1}`;
            values.push(parts[0], parts[1]);
            count += 2;
        }

        if (filters.anio) {
            query += ` AND EXTRACT(YEAR FROM p.fecha) = $${count}`;
            values.push(filters.anio);
            count++;
        }

        if (filters.pluviometro) {
            query += ` AND p.pluviometro = $${count}`;
            values.push(filters.pluviometro);
            count++;
        }

        query += ` ORDER BY p.fecha DESC`;

        const result = await db.query(query, values);
        return result.rows;
    }

    async findUniquePluviometros() {
        const query = `
            SELECT DISTINCT pluviometro 
            FROM registro_precipitaciones 
            WHERE eliminado = FALSE 
            ORDER BY pluviometro ASC
        `;
        const result = await db.query(query);
        return result.rows.map(row => row.pluviometro);
    }

    async saveGridData(anio, pluviometro, dataRecords, usuarioId) {
        const client = await db.pool.connect();
        try {
            await client.query('BEGIN');

            // 1. Obtener todos los registros existentes (tanto activos como eliminados) de este año y pluviómetro
            const existingQuery = `
                SELECT id, fecha, eliminado, precipitacion 
                FROM registro_precipitaciones 
                WHERE pluviometro = $1 
                  AND EXTRACT(YEAR FROM fecha) = $2
            `;
            const existingResult = await client.query(existingQuery, [pluviometro, anio]);
            
            const existingMap = {};
            existingResult.rows.forEach(row => {
                const dateStr = new Date(row.fecha).toISOString().split('T')[0];
                existingMap[dateStr] = row;
            });

            const inputMap = {};
            dataRecords.forEach(r => {
                inputMap[r.fecha] = r.precipitacion;
            });

            // Procesar los registros ingresados:
            for (const r of dataRecords) {
                const dateStr = r.fecha;
                const value = r.precipitacion;
                const existing = existingMap[dateStr];

                if (existing) {
                    if (existing.eliminado || parseFloat(existing.precipitacion) !== parseFloat(value)) {
                        // Actualizar y restaurar si estaba eliminado
                        const updateQuery = `
                            UPDATE registro_precipitaciones 
                            SET precipitacion = $1, 
                                eliminado = FALSE, 
                                creado_por_id = $2, 
                                creado_at = CURRENT_TIMESTAMP,
                                eliminado_por_id = NULL, 
                                eliminado_at = NULL 
                            WHERE id = $3
                        `;
                        await client.query(updateQuery, [value, usuarioId, existing.id]);
                    }
                } else {
                    // Crear nuevo
                    const insertQuery = `
                        INSERT INTO registro_precipitaciones 
                        (fecha, pluviometro, precipitacion, creado_por_id) 
                        VALUES ($1, $2, $3, $4)
                    `;
                    await client.query(insertQuery, [dateStr, pluviometro, value, usuarioId]);
                }
            }

            // Desactivar (soft delete) los registros existentes que no vinieron en la cuadrícula
            for (const dateStr in existingMap) {
                const existing = existingMap[dateStr];
                if (!existing.eliminado && inputMap[dateStr] === undefined) {
                    const deleteQuery = `
                        UPDATE registro_precipitaciones 
                        SET eliminado = TRUE, 
                            eliminado_por_id = $1, 
                            eliminado_at = CURRENT_TIMESTAMP 
                        WHERE id = $2
                    `;
                    await client.query(deleteQuery, [usuarioId, existing.id]);
                }
            }

            await client.query('COMMIT');
            return { success: true };
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async findById(id) {
        const result = await db.query('SELECT * FROM registro_precipitaciones WHERE id = $1', [id]);
        return result.rows[0];
    }

    async deleteLogic(id, usuario_id) {
        const query = `
            UPDATE registro_precipitaciones 
            SET eliminado = TRUE, eliminado_por_id = $1, eliminado_at = CURRENT_TIMESTAMP 
            WHERE id = $2 
            RETURNING *
        `;
        const result = await db.query(query, [usuario_id, id]);
        return result.rows[0];
    }

    async restore(id) {
        const query = `
            UPDATE registro_precipitaciones 
            SET eliminado = FALSE, eliminado_por_id = NULL, eliminado_at = NULL 
            WHERE id = $1 
            RETURNING *
        `;
        const result = await db.query(query, [id]);
        return result.rows[0];
    }

    // Para la importación masiva en una transacción
    async createMany(records, usuario_id) {
        const client = await db.pool.connect();
        try {
            await client.query('BEGIN');
            
            const results = [];
            for (const r of records) {
                const query = `
                    INSERT INTO registro_precipitaciones 
                    (fecha, pluviometro, precipitacion, creado_por_id) 
                    VALUES ($1, $2, $3, $4) 
                    RETURNING *
                `;
                const values = [r.fecha, r.pluviometro, r.precipitacion, usuario_id];
                const res = await client.query(query, values);
                results.push(res.rows[0]);
            }
            
            await client.query('COMMIT');
            return results;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }
}

module.exports = PrecipitacionRepository;

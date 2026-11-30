/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CASAS COMERCIALES (proveedores de agroquímicos) — ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Catálogo de contacto de cada casa comercial (proveedor). No toca la tabla
 * `productos`: el emparejamiento con los productos del inventario es solo de
 * lectura, por nombre/alias, para mostrar qué productos vende cada casa.
 * Tabla de la migración 052.
 */
'use strict';

const db = require('../config/database');

class ErrorCasaComercial extends Error {
    constructor(status, message) { super(message); this.status = status; }
}

const texto = (v, max = 255) => (v === undefined || v === null ? null : String(v).trim().slice(0, max) || null);

function normalizar(nombre) {
    return String(nombre || '').trim().replace(/\s+/g, ' ');
}

class CasaComercialService {
    /** Lista casas comerciales. activo: true|false|undefined (todas) */
    static async listar(activo) {
        const where = activo === undefined ? '' : 'WHERE activo = $1';
        const params = activo === undefined ? [] : [activo === 'true' || activo === true];
        const { rows } = await db.query(
            `SELECT c.*,
                    (SELECT COUNT(*) FROM productos p
                      WHERE p.activo = true
                        AND LOWER(p.casa_comercial) = ANY (
                            SELECT LOWER(x) FROM unnest(array_append(c.alias, c.nombre)) AS x
                        )
                    ) AS productos_count
               FROM casas_comerciales c
               ${where}
              ORDER BY c.nombre ASC`,
            params);
        return rows;
    }

    static async obtener(id) {
        const { rows } = await db.query('SELECT * FROM casas_comerciales WHERE id = $1', [id]);
        if (!rows[0]) throw new ErrorCasaComercial(404, 'Casa comercial no encontrada');
        return rows[0];
    }

    /** Productos del inventario que pertenecen a esta casa (solo lectura, nunca escribe en productos) */
    static async productosDe(id) {
        const casa = await this.obtener(id);
        const nombres = [casa.nombre, ...(casa.alias || [])].map((n) => n.toLowerCase());
        const { rows } = await db.query(
            `SELECT id, nombre, nombre_comercial, categoria, segmento, unidad, stock_actual, activo
               FROM productos
              WHERE LOWER(casa_comercial) = ANY ($1::text[])
              ORDER BY activo DESC, nombre_comercial NULLS LAST, nombre`,
            [nombres]);
        return rows;
    }

    static async crear(datos) {
        const nombre = normalizar(datos.nombre);
        if (!nombre) throw new ErrorCasaComercial(400, 'El nombre de la casa comercial es obligatorio');

        const alias = Array.isArray(datos.alias) ? datos.alias.map(normalizar).filter(Boolean) : [];

        try {
            const { rows } = await db.query(
                `INSERT INTO casas_comerciales (nombre, alias, contacto, telefono, email, direccion, observaciones, origen)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                 RETURNING *`,
                [nombre, alias, texto(datos.contacto, 150), texto(datos.telefono, 50),
                 texto(datos.email, 150), texto(datos.direccion, 255), texto(datos.observaciones, 2000),
                 datos.origen === 'excel' ? 'excel' : 'manual']);
            return rows[0];
        } catch (e) {
            if (e.code === '23505') throw new ErrorCasaComercial(409, `Ya existe una casa comercial llamada "${nombre}"`);
            throw e;
        }
    }

    static async editar(id, datos) {
        await this.obtener(id);
        const nombre = normalizar(datos.nombre);
        if (!nombre) throw new ErrorCasaComercial(400, 'El nombre de la casa comercial es obligatorio');
        const alias = Array.isArray(datos.alias) ? datos.alias.map(normalizar).filter(Boolean) : [];

        try {
            const { rows } = await db.query(
                `UPDATE casas_comerciales SET
                    nombre = $1, alias = $2, contacto = $3, telefono = $4, email = $5,
                    direccion = $6, observaciones = $7, activo = $8, updated_at = NOW()
                 WHERE id = $9
                 RETURNING *`,
                [nombre, alias, texto(datos.contacto, 150), texto(datos.telefono, 50),
                 texto(datos.email, 150), texto(datos.direccion, 255), texto(datos.observaciones, 2000),
                 datos.activo !== false, id]);
            return rows[0];
        } catch (e) {
            if (e.code === '23505') throw new ErrorCasaComercial(409, `Ya existe una casa comercial llamada "${nombre}"`);
            throw e;
        }
    }

    /** No se borra: se desactiva (queda en el historial, se puede reactivar) */
    static async desactivar(id) {
        await this.obtener(id);
        const { rows } = await db.query(
            `UPDATE casas_comerciales SET activo = false, updated_at = NOW() WHERE id = $1 RETURNING *`,
            [id]);
        return rows[0];
    }

    static async reactivar(id) {
        await this.obtener(id);
        const { rows } = await db.query(
            `UPDATE casas_comerciales SET activo = true, updated_at = NOW() WHERE id = $1 RETURNING *`,
            [id]);
        return rows[0];
    }

    /**
     * Si el nombre (tal cual se escribió al crear un producto) no corresponde a
     * ninguna casa comercial ya registrada (por nombre o alias, sin importar
     * mayúsculas), la crea automáticamente. Nunca debe hacer fallar la creación
     * del producto: quien la llama debe envolverla en try/catch.
     */
    static async registrarSiNoExiste(nombreCrudo, origen = 'sistema') {
        const nombre = normalizar(nombreCrudo);
        if (!nombre) return null;

        const existente = await db.query(
            `SELECT id FROM casas_comerciales
              WHERE LOWER(nombre) = LOWER($1)
                 OR LOWER($1) = ANY (SELECT LOWER(x) FROM unnest(alias) AS x)
              LIMIT 1`,
            [nombre]);
        if (existente.rows[0]) return existente.rows[0];

        const { rows } = await db.query(
            `INSERT INTO casas_comerciales (nombre, origen) VALUES ($1, $2)
             ON CONFLICT (nombre) DO NOTHING RETURNING *`,
            [nombre, origen]);
        return rows[0] || null;
    }
}

CasaComercialService.ErrorCasaComercial = ErrorCasaComercial;
module.exports = CasaComercialService;

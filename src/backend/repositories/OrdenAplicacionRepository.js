/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPOSITORIO: ORDEN DE APLICACION - PostgreSQL
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Acceso a datos para Ordenes de Aplicacion (OA).
 * Incluye manejo de relaciones con lotes, operadores y productos.
 *
 * @version 2.0.0
 * @date 2026-01-29
 */

const BaseRepository = require('./BaseRepository');
const { OrdenAplicacion, ESTADOS_OA } = require('../models/OrdenAplicacion');
const { serieCampania, siguienteNumeroOA } = require('../utils/numeracion');

class OrdenAplicacionRepository extends BaseRepository {
    constructor() {
        super('ordenes', OrdenAplicacion);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene todas las ordenes
     * @param {Object} filtros - Filtros opcionales
     * @returns {Promise<OrdenAplicacion[]>}
     */
    async obtenerTodas(filtros = {}) {
        let query = 'SELECT * FROM ordenes WHERE 1=1';
        const params = [];
        let paramIndex = 1;

        if (filtros.estado) {
            query += ` AND estado = $${paramIndex++}`;
            params.push(filtros.estado);
        }

        if (filtros.campania) {
            query += ` AND campania = $${paramIndex++}`;
            params.push(filtros.campania);
        }

        if (filtros.tecnico_id) {
            query += ` AND tecnico_id = $${paramIndex++}`;
            params.push(filtros.tecnico_id);
        }

        if (filtros.fechaDesde) {
            query += ` AND fecha_orden >= $${paramIndex++}`;
            params.push(filtros.fechaDesde);
        }

        if (filtros.fechaHasta) {
            query += ` AND fecha_orden <= $${paramIndex++}`;
            params.push(filtros.fechaHasta);
        }

        if (filtros.auxiliar_id) {
            query += ` AND auxiliar_id = $${paramIndex++}`;
            params.push(filtros.auxiliar_id);
        }

        query += ' ORDER BY created_at DESC';

        const result = await this.db.query(query, params);

        const ordenes = [];
        for (const row of result.rows) {
            row.lotes = await this._obtenerLotes(row.id);
            row.operadores = await this._obtenerOperadores(row.id);
            row.productos = await this._obtenerProductos(row.id);
            ordenes.push(OrdenAplicacion.fromDatabase(row));
        }

        return ordenes;
    }

    /**
     * Obtiene una orden por ID
     * @param {number} id - ID de la orden
     * @returns {Promise<OrdenAplicacion|null>}
     */
    async obtenerPorId(id) {
        const result = await this.db.query(
            'SELECT * FROM ordenes WHERE id = $1',
            [id]
        );

        if (result.rows.length === 0) return null;

        const orden = result.rows[0];
        orden.lotes = await this._obtenerLotes(id);
        orden.operadores = await this._obtenerOperadores(id);
        orden.productos = await this._obtenerProductos(id);

        return OrdenAplicacion.fromDatabase(orden);
    }

    /**
     * Obtiene una orden por numero
     * @param {string} numeroOrden - Numero de orden
     * @returns {Promise<OrdenAplicacion|null>}
     */
    async obtenerPorNumero(numeroOrden) {
        const result = await this.db.query(
            'SELECT * FROM ordenes WHERE numero_orden = $1',
            [numeroOrden]
        );

        if (result.rows.length === 0) return null;

        const orden = result.rows[0];
        orden.lotes = await this._obtenerLotes(orden.id);
        orden.operadores = await this._obtenerOperadores(orden.id);
        orden.productos = await this._obtenerProductos(orden.id);

        return OrdenAplicacion.fromDatabase(orden);
    }

    /**
     * Obtiene ordenes por estado
     * @param {string} estado - Estado de la orden
     * @returns {Promise<OrdenAplicacion[]>}
     */
    async obtenerPorEstado(estado) {
        return this.obtenerTodas({ estado });
    }

    /**
     * Obtiene ordenes pendientes de aprobacion
     * @returns {Promise<OrdenAplicacion[]>}
     */
    async obtenerPendientesAprobacion() {
        return this.obtenerPorEstado(ESTADOS_OA.PENDIENTE);
    }

    /**
     * Obtiene ordenes aprobadas (listas para NS)
     * @returns {Promise<OrdenAplicacion[]>}
     */
    async obtenerAprobadas() {
        return this.obtenerPorEstado(ESTADOS_OA.APROBADA);
    }

    /**
     * Obtiene el proximo numero de orden
     * @param {string} campania - 'VERANO' o 'INVIERNO'
     * @param {number} anio - Anio
     * @returns {Promise<Object>} { numeroOrden, contador }
     */
    /**
     * Próximo número de OA con el formato del papel (OA-V-25/26-036, OA-INV-26-091).
     * @param {string} campania 'VERANO' | 'INVIERNO'
     * @param {number} [anio] se ignora si viene fecha; se mantiene por compatibilidad
     * @param {string|Date} [fecha] fecha de la orden (define la campaña); por defecto hoy
     */
    async obtenerProximoNumero(campania, anio, fecha) {
        const ref = fecha || (anio && anio !== new Date().getFullYear() ? `${anio}-07-01` : new Date());
        const { numeroOrden, contador, serie } = await siguienteNumeroOA(this.db, campania, ref);
        return { numeroOrden, contador, claveCampania: serie };
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS DE ESCRITURA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Crea una nueva orden
     * @param {OrdenAplicacion} orden - Orden a crear
     * @returns {Promise<OrdenAplicacion>}
     */
    async crear(orden) {
        return this.transaction(async (client) => {
            const data = orden.toDatabase();

            const result = await client.query(`
                INSERT INTO ordenes (
                    numero_orden, fecha_orden, hora_orden, fecha_ejecucion, dias_estimados,
                    fecha_culminacion, propiedad, campania, turno_recomendado, horario_especifico,
                    tecnico, tecnico_id, cultivo, otro_cultivo, variedad, ciclo_variedad,
                    autoriza, autoriza_id, numero_operadores, comentarios_supervisor,
                    area_total, tipo_proceso, datos_proceso, firma_recepcion, firma_operador, estado, motivo_rechazo,
                    fecha_aprobacion, auxiliar_id, auxiliar_nombre
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30)
                RETURNING id
            `, [
                data.numero_orden, data.fecha_orden, data.hora_orden, data.fecha_ejecucion,
                data.dias_estimados, data.fecha_culminacion, data.propiedad, data.campania,
                data.turno_recomendado, data.horario_especifico, data.tecnico, data.tecnico_id,
                data.cultivo, data.otro_cultivo, data.variedad, data.ciclo_variedad,
                data.autoriza, data.autoriza_id, data.numero_operadores, data.comentarios_supervisor,
                data.area_total, data.tipo_proceso, data.datos_proceso, data.firma_recepcion, data.firma_operador,
                data.estado, data.motivo_rechazo, data.fecha_aprobacion,
                data.auxiliar_id, data.auxiliar_nombre
            ]);

            const ordenId = result.rows[0].id;

            // Insertar lotes
            await this._insertarLotes(client, ordenId, orden.lotes);

            // Insertar operadores
            await this._insertarOperadores(client, ordenId, orden.operadores);

            // Insertar productos
            await this._insertarProductos(client, ordenId, orden.productos);

            // Actualizar contador
            await this._actualizarContador(client, data.campania, data.fecha_orden);

            return ordenId;
        }).then(ordenId => this.obtenerPorId(ordenId));
    }

    /**
     * Actualiza una orden existente
     * @param {OrdenAplicacion} orden - Orden con cambios
     * @returns {Promise<OrdenAplicacion>}
     */
    async actualizar(orden) {
        return this.transaction(async (client) => {
            const data = orden.toDatabase();

            await client.query(`
                UPDATE ordenes SET
                    fecha_orden = $1, hora_orden = $2, fecha_ejecucion = $3, dias_estimados = $4,
                    fecha_culminacion = $5, propiedad = $6, campania = $7, turno_recomendado = $8,
                    horario_especifico = $9, tecnico = $10, tecnico_id = $11, cultivo = $12,
                    otro_cultivo = $13, variedad = $14, ciclo_variedad = $15, autoriza = $16,
                    autoriza_id = $17, numero_operadores = $18, comentarios_supervisor = $19,
                    area_total = $20, tipo_proceso = $21, datos_proceso = $22, firma_recepcion = $23,
                    firma_operador = $24, estado = $25, motivo_rechazo = $26, fecha_aprobacion = $27,
                    auxiliar_id = $28, auxiliar_nombre = $29
                WHERE id = $30
            `, [
                data.fecha_orden, data.hora_orden, data.fecha_ejecucion, data.dias_estimados,
                data.fecha_culminacion, data.propiedad, data.campania, data.turno_recomendado,
                data.horario_especifico, data.tecnico, data.tecnico_id, data.cultivo,
                data.otro_cultivo, data.variedad, data.ciclo_variedad, data.autoriza,
                data.autoriza_id, data.numero_operadores, data.comentarios_supervisor,
                data.area_total, data.tipo_proceso, data.datos_proceso, data.firma_recepcion,
                data.firma_operador, data.estado, data.motivo_rechazo, data.fecha_aprobacion,
                data.auxiliar_id, data.auxiliar_nombre, data.id
            ]);

            // Actualizar relaciones
            await client.query('DELETE FROM orden_lotes WHERE orden_id = $1', [data.id]);
            await client.query('DELETE FROM orden_operadores WHERE orden_id = $1', [data.id]);
            await client.query('DELETE FROM orden_productos WHERE orden_id = $1', [data.id]);

            await this._insertarLotes(client, data.id, orden.lotes);
            await this._insertarOperadores(client, data.id, orden.operadores);
            await this._insertarProductos(client, data.id, orden.productos);

            return data.id;
        }).then(id => this.obtenerPorId(id));
    }

    /**
     * Actualiza solo el estado de una orden
     * @param {number} id - ID de la orden
     * @param {string} estado - Nuevo estado
     * @param {Object} datosExtra - Datos adicionales
     * @returns {Promise<OrdenAplicacion>}
     */
    async actualizarEstado(id, estado, datosExtra = {}) {
        let query = 'UPDATE ordenes SET estado = $1';
        const params = [estado];
        let paramIndex = 2;

        if (datosExtra.motivo_rechazo !== undefined) {
            query += `, motivo_rechazo = $${paramIndex++}`;
            params.push(datosExtra.motivo_rechazo);
        }

        if (datosExtra.autoriza !== undefined) {
            query += `, autoriza = $${paramIndex++}`;
            params.push(datosExtra.autoriza);
        }

        if (datosExtra.autoriza_id !== undefined) {
            query += `, autoriza_id = $${paramIndex++}`;
            params.push(datosExtra.autoriza_id);
        }

        if (estado === ESTADOS_OA.APROBADA) {
            query += `, fecha_aprobacion = CURRENT_TIMESTAMP`;
        }

        if (estado === ESTADOS_OA.EJECUTADA) {
            query += `, fecha_culminacion = CURRENT_TIMESTAMP`;
        }

        query += ` WHERE id = $${paramIndex}`;
        params.push(id);

        await this.db.query(query, params);

        return this.obtenerPorId(id);
    }

    /**
     * Da el número oficial a un borrador al emitirlo (y la fecha de la orden)
     * @param {number} id - ID de la orden
     * @param {string} numero - Número oficial (OA-INV-26-007)
     * @param {string} fechaOrden - YYYY-MM-DD
     */
    async asignarNumero(id, numero, fechaOrden) {
        return this.transaction(async (client) => {
            const { rows } = await client.query(
                `UPDATE ordenes SET numero_orden = $2, fecha_orden = $3
                 WHERE id = $1 AND estado IN ('borrador', 'rechazada') RETURNING campania`,
                [id, numero, fechaOrden]);
            if (!rows.length) throw new Error('La orden ya no está en borrador');
            await this._actualizarContador(client, rows[0].campania, fechaOrden);
        });
    }

    /**
     * Elimina una orden
     * @param {number} id - ID de la orden
     * @returns {Promise<boolean>}
     */
    async eliminar(id) {
        return this.transaction(async (client) => {
            await client.query('DELETE FROM orden_lotes WHERE orden_id = $1', [id]);
            await client.query('DELETE FROM orden_operadores WHERE orden_id = $1', [id]);
            await client.query('DELETE FROM orden_productos WHERE orden_id = $1', [id]);
            await client.query('DELETE FROM ordenes WHERE id = $1', [id]);
            return true;
        });
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS DE ESTADISTICAS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Cuenta ordenes por estado
     * @returns {Promise<Object>}
     */
    async contarPorEstado() {
        const result = await this.db.query(`
            SELECT estado, COUNT(*) as total
            FROM ordenes
            GROUP BY estado
        `);

        const conteo = {};
        Object.values(ESTADOS_OA).forEach(e => conteo[e] = 0);

        result.rows.forEach(row => {
            conteo[row.estado] = parseInt(row.total);
        });

        return conteo;
    }

    /**
     * Obtiene estadisticas generales
     * @returns {Promise<Object>}
     */
    async obtenerEstadisticas() {
        const porEstado = await this.contarPorEstado();

        const areaResult = await this.db.query(`
            SELECT COALESCE(SUM(area_total), 0) as area_total,
                   COUNT(*) as total_ordenes
            FROM ordenes
            WHERE estado != 'cancelada'
        `);

        const area = parseFloat(areaResult.rows[0].area_total) || 0;
        const total = parseInt(areaResult.rows[0].total_ordenes) || 0;

        return {
            total,
            porEstado,
            areaTotal: area,
            pendientesAprobacion: porEstado[ESTADOS_OA.PENDIENTE] || 0,
            aprobadas: porEstado[ESTADOS_OA.APROBADA] || 0,
            ejecutadas: porEstado[ESTADOS_OA.EJECUTADA] || 0
        };
    }

    /**
     * Obtiene el flujo completo de OA con NS, DEV y DA asociados
     * @param {Object} filtros - Filtros opcionales
     * @returns {Promise<Object[]>}
     */
    async obtenerFlujoCompleto(filtros = {}) {
        let query = `
            SELECT
                o.id, o.numero_orden, o.fecha_orden, o.campania, o.tecnico,
                o.tecnico_id, o.auxiliar_id, o.auxiliar_nombre,
                o.cultivo, o.area_total, o.estado AS oa_estado,
                o.motivo_rechazo AS oa_motivo_rechazo, o.autoriza,
                o.fecha_aprobacion AS oa_fecha_aprobacion, o.created_at AS oa_created_at,
                ns.id AS ns_id, ns.numero_ns, ns.estado AS ns_estado,
                ns.fecha_emision AS ns_fecha_emision, ns.fecha_despacho AS ns_fecha_despacho,
                ns.fecha_entrega AS ns_fecha_entrega, ns.despachado_por AS ns_despachado_por,
                ns.recibido_por AS ns_recibido_por,
                dev.id AS dev_id, dev.numero_dev, dev.estado AS dev_estado,
                dev.fecha_devolucion AS dev_fecha_devolucion, dev.devuelto_por AS dev_devuelto_por,
                dev.fecha_aprobacion AS dev_fecha_aprobacion,
                da.id AS da_id, da.numero_da, da.estado AS da_estado,
                da.fecha_aplicacion AS da_fecha_aplicacion, da.ejecutado_por AS da_ejecutado_por,
                da.area_aplicada AS da_area_aplicada, da.lotes_aplicados AS da_lotes_aplicados
            FROM ordenes o
            LEFT JOIN LATERAL (
                SELECT * FROM notas_salida WHERE orden_aplicacion_id = o.id ORDER BY created_at DESC LIMIT 1
            ) ns ON true
            LEFT JOIN LATERAL (
                SELECT * FROM devoluciones WHERE orden_aplicacion_id = o.id ORDER BY created_at DESC LIMIT 1
            ) dev ON true
            LEFT JOIN LATERAL (
                SELECT * FROM descargos_agroquimicos WHERE orden_aplicacion_id = o.id ORDER BY created_at DESC LIMIT 1
            ) da ON true
            WHERE 1=1
        `;
        const params = [];
        let paramIndex = 1;

        if (filtros.estado) {
            query += ` AND o.estado = $${paramIndex++}`;
            params.push(filtros.estado);
        }
        if (filtros.fechaDesde) {
            query += ` AND o.fecha_orden >= $${paramIndex++}`;
            params.push(filtros.fechaDesde);
        }
        if (filtros.fechaHasta) {
            query += ` AND o.fecha_orden <= $${paramIndex++}`;
            params.push(filtros.fechaHasta);
        }
        if (filtros.campania) {
            query += ` AND o.campania = $${paramIndex++}`;
            params.push(filtros.campania);
        }
        if (filtros.tecnicoId) {
            query += ` AND o.tecnico_id = $${paramIndex++}`;
            params.push(filtros.tecnicoId);
        }
        if (filtros.auxiliarId) {
            query += ` AND o.auxiliar_id = $${paramIndex++}`;
            params.push(filtros.auxiliarId);
        }
        if (filtros.misOrdenesUsuarioId) {
            // Técnico: las órdenes que creó y las que le asignaron para ejecutar
            query += ` AND (o.tecnico_id = $${paramIndex} OR o.auxiliar_id = $${paramIndex})`;
            paramIndex++;
            params.push(filtros.misOrdenesUsuarioId);
        }
        if (filtros.soloConDescargoPendiente) {
            // Para "Mis Aplicaciones" del auxiliar: solo lo que ya puede/debe descargar
            // (nota de salida entregada) y que todavía no tiene descargo hecho.
            query += ` AND ns.estado = 'entregada' AND da.id IS NULL`;
        }

        query += ' ORDER BY o.created_at DESC';

        const result = await this.db.query(query, params);
        return result.rows;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS PRIVADOS
    // ═══════════════════════════════════════════════════════════════════════════

    async _obtenerLotes(ordenId) {
        const result = await this.db.query(
            'SELECT * FROM orden_lotes WHERE orden_id = $1',
            [ordenId]
        );
        return result.rows;
    }

    async _obtenerOperadores(ordenId) {
        const result = await this.db.query(
            'SELECT * FROM orden_operadores WHERE orden_id = $1',
            [ordenId]
        );
        return result.rows.map(row => ({
            ...row,
            id: row.numero_operador,
            nombre: row.nombre_operador
        }));
    }

    async _obtenerProductos(ordenId) {
        const result = await this.db.query(
            'SELECT * FROM orden_productos WHERE orden_id = $1',
            [ordenId]
        );
        return result.rows.map(row => ({
            ...row,
            nombre: row.nombre_producto,
            ingredienteActivo: row.ingrediente_activo,
            cantidadTotal: row.cantidad_total,
            esExcepcion: row.es_excepcion,
            excepcionLotes: row.excepcion_lotes
        }));
    }

    async _insertarLotes(client, ordenId, lotes) {
        if (!lotes || lotes.length === 0) return;
        for (const lote of lotes) {
            await client.query(`
                INSERT INTO orden_lotes (orden_id, lote, hectareas, operador_asignado, lote_mapa_id)
                VALUES ($1, $2, $3, $4, $5)
            `, [
                ordenId,
                lote.lote || lote.nombre,
                lote.hectareas,
                lote.operador_asignado || lote.operadorAsignado || null,
                lote.lote_mapa_id || lote.loteMapaId || null
            ]);
        }
    }

    async _insertarOperadores(client, ordenId, operadores) {
        if (!operadores || operadores.length === 0) return;
        for (const op of operadores) {
            await client.query(`
                INSERT INTO orden_operadores (orden_id, numero_operador, nombre_operador, maquina)
                VALUES ($1, $2, $3, $4)
            `, [ordenId, op.numero || op.id, op.nombre || op.nombre_operador, op.maquina]);
        }
    }

    async _insertarProductos(client, ordenId, productos) {
        if (!productos || productos.length === 0) return;
        for (const prod of productos) {
            await client.query(`
                INSERT INTO orden_productos (orden_id, nombre_producto, ingrediente_activo, segmento, dosis, unidad, cantidad_total, es_excepcion, excepcion_lotes)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            `, [
                ordenId,
                prod.nombre || prod.nombre_producto,
                prod.ingrediente_activo || prod.ingredienteActivo,
                prod.segmento,
                prod.dosis,
                prod.unidad,
                prod.cantidad_total || prod.cantidadTotal,
                prod.es_excepcion || prod.esExcepcion || false,
                prod.excepcion_lotes || prod.excepcionLotes
            ]);
        }
    }

    // El próximo número sale del mayor existente (siguienteNumeroOA); el contador
    // queda solo como registro del último número usado por campaña.
    async _actualizarContador(client, campania, fechaOrden) {
        const clave = serieCampania(campania, fechaOrden).oa;
        const { rows } = await client.query(
            `SELECT COALESCE(MAX(substring(numero_orden FROM '(\\d+)$')::int), 0) AS ultimo
             FROM ordenes WHERE numero_orden LIKE $1`, [`OA-${clave}-%`]);
        const ultimo = rows[0].ultimo;
        const existe = await client.query('SELECT 1 FROM contadores WHERE tipo = $1 AND clave = $2', ['OA', clave]);
        if (existe.rows.length) {
            await client.query('UPDATE contadores SET ultimo_numero = GREATEST(ultimo_numero, $3) WHERE tipo = $1 AND clave = $2', ['OA', clave, ultimo]);
        } else {
            await client.query('INSERT INTO contadores (tipo, clave, ultimo_numero) VALUES ($1, $2, $3)', ['OA', clave, ultimo]);
        }
    }
}

module.exports = OrdenAplicacionRepository;

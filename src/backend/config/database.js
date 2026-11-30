/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONFIGURACION DE BASE DE DATOS - PostgreSQL
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Pool de conexiones a PostgreSQL con configuracion optimizada.
 *
 * @version 2.0.0
 * @date 2026-01-29
 */

const { Pool } = require('pg');
const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && !process.env.DB_PASSWORD) {
    throw new Error('DB_PASSWORD es obligatorio en produccion');
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIGURACION
// ═══════════════════════════════════════════════════════════════════════════════

const config = {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME || 'LaSierra360',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'admin1234.',

    // Configuracion del pool
    max: 20,                        // Maximo de conexiones en el pool
    idleTimeoutMillis: 30000,       // Tiempo antes de cerrar conexion inactiva
    connectionTimeoutMillis: 2000,  // Tiempo maximo para obtener conexion
};

// ═══════════════════════════════════════════════════════════════════════════════
// POOL DE CONEXIONES
// ═══════════════════════════════════════════════════════════════════════════════

const pool = new Pool(config);

// Manejo de errores del pool
pool.on('error', (err) => {
    console.error('❌ Error inesperado en cliente del pool:', err);
});

// ═══════════════════════════════════════════════════════════════════════════════
// FUNCIONES DE UTILIDAD
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Ejecuta una consulta SQL
 * @param {string} text - Query SQL con placeholders ($1, $2, etc.)
 * @param {Array} params - Parametros de la query
 * @returns {Promise<Object>} Resultado de la query
 */
async function query(text, params = []) {
    const start = Date.now();
    try {
        const result = await pool.query(text, params);
        const duration = Date.now() - start;

        // Log para queries lentas (> 100ms)
        if (duration > 100) {
            console.log('⚠️  Query lenta:', { text, duration: `${duration}ms`, rows: result.rowCount });
        }

        return result;
    } catch (error) {
        console.error('❌ Error en query:', { text, error: error.message });
        throw error;
    }
}

/**
 * Obtiene un cliente del pool para transacciones
 * @returns {Promise<Object>} Cliente de PostgreSQL
 */
async function getClient() {
    const client = await pool.connect();
    const originalQuery = client.query.bind(client);
    const originalRelease = client.release.bind(client);

    // Timeout de seguridad
    const timeout = setTimeout(() => {
        console.error('⚠️  Cliente no liberado despues de 5 segundos');
    }, 5000);

    // Override de release para limpiar timeout
    client.release = () => {
        clearTimeout(timeout);
        return originalRelease();
    };

    return client;
}

/**
 * Ejecuta una transaccion
 * @param {Function} callback - Funcion que recibe el cliente
 * @returns {Promise<any>} Resultado del callback
 */
async function transaction(callback) {
    const client = await getClient();
    try {
        await client.query('BEGIN');
        const result = await callback(client);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Verifica la conexion a la base de datos
 * @returns {Promise<boolean>}
 */
async function testConnection(retries = 5, delay = 2000) {
    let currentDelay = delay;
    for (let i = 1; i <= retries; i++) {
        try {
            const result = await query('SELECT NOW() as time, current_database() as db');
            console.log('✓ Conexion a PostgreSQL exitosa');
            console.log(`  Base de datos: ${result.rows[0].db}`);
            console.log(`  Hora del servidor: ${result.rows[0].time}`);
            return true;
        } catch (error) {
            console.error(`❌ Intento ${i}/${retries} - Error conectando a PostgreSQL:`, error.message);
            if (i < retries) {
                console.log(`Reintentando en ${currentDelay / 1000}s...`);
                await new Promise(res => setTimeout(res, currentDelay));
                currentDelay *= 2; // Retroceso exponencial
            }
        }
    }
    return false;
}

/**
 * Cierra todas las conexiones del pool
 */
async function closePool() {
    await pool.end();
    console.log('✓ Pool de conexiones cerrado');
}

/**
 * Obtiene estadisticas del pool
 * @returns {Object}
 */
function getPoolStats() {
    return {
        total: pool.totalCount,
        idle: pool.idleCount,
        waiting: pool.waitingCount
    };
}

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS PARA QUERIES
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Construye clausula SET para UPDATE
 * @param {Object} data - Objeto con campos a actualizar
 * @param {number} startIndex - Indice inicial para placeholders
 * @returns {{ clause: string, values: Array }}
 */
function buildSetClause(data, startIndex = 1) {
    const keys = Object.keys(data).filter(k => data[k] !== undefined);
    const clause = keys.map((key, i) => `${key} = $${startIndex + i}`).join(', ');
    const values = keys.map(k => data[k]);
    return { clause, values, nextIndex: startIndex + keys.length };
}

/**
 * Construye clausula INSERT
 * @param {Object} data - Objeto con campos a insertar
 * @returns {{ columns: string, placeholders: string, values: Array }}
 */
function buildInsertClause(data) {
    const keys = Object.keys(data).filter(k => data[k] !== undefined);
    const columns = keys.join(', ');
    const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
    const values = keys.map(k => data[k]);
    return { columns, placeholders, values };
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTACIONES
// ═══════════════════════════════════════════════════════════════════════════════

module.exports = {
    pool,
    query,
    getClient,
    transaction,
    testConnection,
    closePool,
    getPoolStats,
    buildSetClause,
    buildInsertClause
};

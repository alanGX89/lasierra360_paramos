/**
 * globalSetup.js — Jest global setup
 *
 * Se ejecuta UNA VEZ antes de todos los tests, en un proceso separado.
 *
 * Responsabilidades:
 * 1. Verificar que PostgreSQL está disponible (aborta la suite si no lo está)
 * 2. Garantizar que los usuarios de prueba existen y tienen las contraseñas
 *    conocidas (las definidas en USUARIOS_DEFAULT). Esto es necesario porque
 *    en el entorno de desarrollo las contraseñas pueden haberse cambiado.
 *
 * IMPORTANTE: No podemos pasar objetos entre globalSetup y los tests
 * (corren en procesos distintos), por eso createTestApp usa un singleton
 * dentro del mismo proceso worker.
 */

const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

// Usuarios de prueba con contraseñas conocidas
// Deben coincidir con src/backend/config/roles.js → USUARIOS_DEFAULT
const TEST_USERS = [
    { username: 'admin',    password: 'admin123',    rol: 'sysadmin'       },
    { username: 'ricardo',  password: 'ricardo123',  rol: 'gerente'        },
    { username: 'franklin', password: 'franklin123', rol: 'tecnico'        },
    { username: 'mayerly',  password: 'mayerly123',  rol: 'administrativa' },
    { username: 'daniel',   password: 'daniel123',   rol: 'contador'       },
];


module.exports = async function globalSetup() {
    // Los tests escriben en la base (contraseñas de usuarios, órdenes, stock): nunca en producción.
    // En el contenedor de producción NODE_ENV=production y la base está en el host "db".
    if (process.env.NODE_ENV === 'production' || process.env.DB_HOST === 'db') {
        throw new Error('Tests cancelados: esto parece PRODUCCIÓN (NODE_ENV=production o DB_HOST=db). ' +
            'Los tests modifican datos; córralos solo en una base local o de pruebas.');
    }
    const pool = new Pool({
        host:     process.env.DB_HOST     || 'localhost',
        port:     parseInt(process.env.DB_PORT) || 5432,
        database: process.env.DB_NAME     || 'LaSierra360',
        user:     process.env.DB_USER     || 'postgres',
        password: process.env.DB_PASSWORD || 'admin1234.',
        connectionTimeoutMillis: 5000,
    });

    // ─── 1. Verificar PostgreSQL ───────────────────────────────────────────────
    let client;
    try {
        client = await pool.connect();
        await client.query('SELECT 1');
        console.log('\n✅ [globalSetup] PostgreSQL disponible\n');
    } catch (err) {
        await pool.end().catch(() => {});
        throw new Error(
            `\n❌ [globalSetup] No se puede conectar a PostgreSQL:\n` +
            `   ${err.message}\n\n` +
            `   Asegúrate de que:\n` +
            `   1. PostgreSQL esté corriendo\n` +
            `   2. Las variables DB_* en .env sean correctas\n` +
            `   3. La base de datos "${process.env.DB_NAME || 'LaSierra360'}" exista\n`
        );
    }

    // ─── 2. Garantizar contraseñas conocidas para usuarios de prueba ───────────
    // Los tests necesitan credenciales predecibles. Si alguien cambió la
    // contraseña de franklin en el ERP, los tests fallarían. Este paso la restablece.
    try {
        for (const user of TEST_USERS) {
            const hash = await bcrypt.hash(user.password, 10);

            // Upsert: actualizar contraseña si el usuario existe
            // La tabla usa la columna "password" (ya hasheada)
            const updateRes = await client.query(
                `UPDATE usuarios
                 SET password = $1, activo = true
                 WHERE username = $2`,
                [hash, user.username]
            );

            // Si no existe todavía, crearlo con campos mínimos
            if (updateRes.rowCount === 0) {
                await client.query(
                    `INSERT INTO usuarios (username, password, nombre_completo, email, rol, activo, created_at)
                     VALUES ($1, $2, $3, $4, $5, true, NOW())`,
                    [
                        user.username,
                        hash,
                        user.username.charAt(0).toUpperCase() + user.username.slice(1),
                        `${user.username}@lasierra360.com`,
                        user.rol
                    ]
                );
                console.log(`  ✚ Usuario "${user.username}" creado para tests`);
            }
        }
        console.log('✅ [globalSetup] Contraseñas de test restablecidas — iniciando suite\n');
    } catch (err) {
        // Si falla el reset de contraseñas, advertir pero continuar
        // (puede que la tabla se llame diferente o haya una migración pendiente)
        console.warn(`⚠️  [globalSetup] No se pudieron restablecer contraseñas: ${err.message}`);
        console.warn('   Los tests de autenticación pueden fallar si las contraseñas fueron cambiadas.\n');
    } finally {
        client.release();
        await pool.end();
    }
};

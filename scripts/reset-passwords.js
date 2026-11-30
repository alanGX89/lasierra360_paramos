/**
 * ═══════════════════════════════════════════════════════════════════════
 * SCRIPT: Reset de contraseñas de usuarios default
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Restablece las contraseñas de todos los usuarios default del sistema
 * a los valores definidos en USUARIOS_DEFAULT (roles.js).
 *
 * USO EN DESARROLLO:
 *   node --env-file=.env scripts/reset-passwords.js
 *
 * USO EN PRODUCCIÓN (VPS con Docker):
 *   docker exec -it lasierra360-app node scripts/reset-passwords.js
 *
 * ═══════════════════════════════════════════════════════════════════════
 */

const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const USUARIOS_DEFAULT = [
    { username: 'admin',    password: 'admin123'    },
    { username: 'ricardo',  password: 'ricardo123'  },
    { username: 'franklin', password: 'franklin123' },
    { username: 'mayerly',  password: 'mayerly123'  },
    { username: 'comercial',password: 'comercial123'},
    { username: 'daniel',   password: 'daniel123'   },
];


const pool = new Pool({
    host:     process.env.DB_HOST     || 'localhost',
    port:     parseInt(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME     || 'LaSierra360',
    user:     process.env.DB_USER     || 'postgres',
    password: process.env.DB_PASSWORD || 'admin1234.',
});

async function resetPasswords() {
    console.log('\n═══════════════════════════════════════════════');
    console.log('  RESET DE CONTRASEÑAS — LaSierra360');
    console.log('═══════════════════════════════════════════════\n');

    let client;
    try {
        client = await pool.connect();

        for (const user of USUARIOS_DEFAULT) {
            const hash = await bcrypt.hash(user.password, 10);
            const res = await client.query(
                'UPDATE usuarios SET password = $1 WHERE username = $2',
                [hash, user.username]
            );

            if (res.rowCount > 0) {
                console.log(`  ✅ ${user.username.padEnd(12)} → ${user.password}`);
            } else {
                console.log(`  ⚠️  ${user.username.padEnd(12)} → no existe en la DB (ignorado)`);
            }
        }

        console.log('\n═══════════════════════════════════════════════');
        console.log('  Contraseñas restablecidas correctamente.');
        console.log('  Recuerda cambiarlas después del primer login.');
        console.log('═══════════════════════════════════════════════\n');

    } catch (err) {
        console.error('\n❌ Error:', err.message);
        process.exit(1);
    } finally {
        if (client) client.release();
        await pool.end();
    }
}

resetPasswords();

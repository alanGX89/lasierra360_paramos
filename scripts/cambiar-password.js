/**
 * Script para cambiar la contraseña de un usuario
 *
 * Uso:
 *   node scripts/cambiar-password.js <username> <nueva_contraseña>
 *
 * Ejemplos:
 *   node scripts/cambiar-password.js admin MiNuevaClave123
 *   node scripts/cambiar-password.js ricardo clave_segura
 *   node scripts/cambiar-password.js franklin nuevapass456
 *   node scripts/cambiar-password.js mayerly otraClave789
 */

const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'LaSierra360',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'admin1234.'
});

async function cambiarPassword(username, nuevaPassword) {
    try {
        // Verificar que el usuario existe
        const resultado = await pool.query(
            'SELECT id, username, nombre_completo FROM usuarios WHERE username = $1',
            [username]
        );

        if (resultado.rows.length === 0) {
            console.error(`Error: El usuario "${username}" no existe.`);
            // Mostrar usuarios disponibles
            const usuarios = await pool.query('SELECT username, nombre_completo, rol FROM usuarios ORDER BY id');
            console.log('\nUsuarios disponibles:');
            usuarios.rows.forEach(u => {
                console.log(`  - ${u.username} (${u.nombre_completo}) [${u.rol}]`);
            });
            process.exit(1);
        }

        const usuario = resultado.rows[0];

        // Generar hash
        const hash = await bcrypt.hash(nuevaPassword, 10);

        // Actualizar contraseña
        await pool.query(
            'UPDATE usuarios SET password = $1 WHERE id = $2',
            [hash, usuario.id]
        );

        console.log(`Contraseña actualizada exitosamente.`);
        console.log(`  Usuario:  ${usuario.username}`);
        console.log(`  Nombre:   ${usuario.nombre_completo}`);
        console.log(`  Password: ${nuevaPassword}`);

    } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

// Validar argumentos
const args = process.argv.slice(2);

if (args.length < 2) {
    console.log('Uso: node scripts/cambiar-password.js <username> <nueva_contraseña>');
    console.log('');
    console.log('Ejemplo: node scripts/cambiar-password.js admin MiNuevaClave123');
    process.exit(1);
}

const [username, nuevaPassword] = args;

if (nuevaPassword.length < 4) {
    console.error('Error: La contraseña debe tener al menos 4 caracteres.');
    process.exit(1);
}

cambiarPassword(username, nuevaPassword);

/**
 * Renombra el único usuario administrador de este despliegue (creado por
 * bootstrapMapAdmin) a username/contraseña fijos, manteniendo el rol sysadmin.
 *
 * Uso:
 *   node --env-file=.env.agroparamo scripts/renombrar-admin-agroparamo.js
 * En Docker:
 *   docker compose --env-file .env.agroparamo -p agroparamo -f docker-compose.agroparamo.yml exec app \
 *     node scripts/renombrar-admin-agroparamo.js
 */
'use strict';

const UsuarioRepository = require('../src/backend/repositories/UsuarioRepository');
const UsuarioService = require('../src/backend/services/UsuarioService');

const NUEVO_USERNAME = 'Agroparamo';
const NUEVA_PASSWORD = 'Agroparamo2026.*';

async function main() {
    const usuarioRepository = new UsuarioRepository();
    const usuarioService = new UsuarioService(usuarioRepository);

    const usuarios = await usuarioRepository.obtenerTodos(true);
    if (usuarios.length !== 1) {
        throw new Error(`Se esperaba un único usuario y hay ${usuarios.length}. Revisa antes de continuar.`);
    }
    const admin = usuarios[0];

    const resultado = await usuarioService.actualizar(admin.id, {
        username: NUEVO_USERNAME,
        password: NUEVA_PASSWORD,
        rol: 'sysadmin',
        activo: true
    });

    if (!resultado.success) {
        throw new Error('No se pudo actualizar: ' + resultado.errores.join(', '));
    }
    console.log(`✓ Usuario actualizado. Username para iniciar sesión: "${resultado.usuario.username}" (rol: ${resultado.usuario.rol})`);
}

main().then(() => process.exit(0)).catch(e => { console.error('✗', e.message); process.exit(1); });

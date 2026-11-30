// Runs only for the maps deployment. Existing credentials are never reset.
module.exports = async function bootstrapMapAdmin(usuarioService) {
    const username = process.env.BOOTSTRAP_ADMIN_USERNAME || 'admin';
    if (await usuarioService.usuarioRepository.obtenerPorUsername(username)) return;
    const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || '';
    if (password.length < 16) throw new Error('BOOTSTRAP_ADMIN_PASSWORD debe tener al menos 16 caracteres');
    const result = await usuarioService.crear({
        username, password, nombre_completo: 'Administrador AgroParamo',
        email: 'admin@agroparamo.hswaretecnologia.com', rol: 'sysadmin', activo: true
    });
    if (!result.success) throw new Error('No se pudo crear el administrador: ' + (result.errores || []).join(', '));
};

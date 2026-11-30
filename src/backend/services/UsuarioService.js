/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SERVICIO: USUARIO - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Capa de lógica de negocio para la gestión de usuarios.
 * Maneja autenticación, validaciones y reglas de negocio.
 *
 * @version 2.0.0 - PostgreSQL (async/await)
 * @date 2026-01-29
 */

const bcrypt = require('bcryptjs');
const Usuario = require('../models/Usuario');
const { ROLES, USUARIOS_DEFAULT, esRolValido } = require('../config/roles');

class UsuarioService {
    /**
     * Constructor del servicio
     * @param {UsuarioRepository} usuarioRepository - Repositorio de usuarios
     */
    constructor(usuarioRepository) {
        this.usuarioRepository = usuarioRepository;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // AUTENTICACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Autentica un usuario
     * @param {string} username - Nombre de usuario
     * @param {string} password - Contraseña en texto plano
     * @returns {Promise<Object>} { success: boolean, usuario: Usuario|null, error: string|null }
     */
    async autenticar(username, password) {
        try {
            // Validar entrada
            if (!username || !password) {
                return {
                    success: false,
                    usuario: null,
                    error: 'Usuario y contraseña son requeridos'
                };
            }

            // Buscar usuario (AWAIT agregado para PostgreSQL async)
            const usuario = await this.usuarioRepository.obtenerPorUsername(username);

            if (!usuario) {
                return {
                    success: false,
                    usuario: null,
                    error: 'Usuario no encontrado'
                };
            }

            // Verificar si está activo
            if (!usuario.activo) {
                return {
                    success: false,
                    usuario: null,
                    error: 'Usuario desactivado. Contacte al administrador.'
                };
            }

            // Verificar contraseña
            const passwordValido = await bcrypt.compare(password, usuario.password);

            if (!passwordValido) {
                return {
                    success: false,
                    usuario: null,
                    error: 'Contraseña incorrecta'
                };
            }

            // Actualizar último acceso
            await this.usuarioRepository.actualizarUltimoAcceso(usuario.id);

            return {
                success: true,
                usuario: usuario,
                error: null
            };
        } catch (error) {
            console.error('Error en autenticación:', error.message);
            return {
                success: false,
                usuario: null,
                error: 'Error interno de autenticación'
            };
        }
    }

    /**
     * Cambia la contraseña de un usuario
     * @param {number} usuarioId - ID del usuario
     * @param {string} passwordActual - Contraseña actual
     * @param {string} passwordNuevo - Nueva contraseña
     * @returns {Promise<Object>} { success: boolean, error: string|null }
     */
    async cambiarPassword(usuarioId, passwordActual, passwordNuevo) {
        try {
            const usuario = await this.usuarioRepository.obtenerPorId(usuarioId);

            if (!usuario) {
                return { success: false, error: 'Usuario no encontrado' };
            }

            // Verificar contraseña actual
            const passwordCorrecto = await bcrypt.compare(passwordActual, usuario.password);
            if (!passwordCorrecto) {
                return { success: false, error: 'La contraseña actual es incorrecta' };
            }

            // Validar nueva contraseña
            if (!passwordNuevo || passwordNuevo.length < 6) {
                return { success: false, error: 'La nueva contraseña debe tener al menos 6 caracteres' };
            }

            // Encriptar y actualizar
            const passwordHash = await bcrypt.hash(passwordNuevo, 10);
            const actualizado = await this.usuarioRepository.actualizarPassword(usuarioId, passwordHash);

            return {
                success: actualizado,
                error: actualizado ? null : 'Error al actualizar contraseña'
            };
        } catch (error) {
            console.error('Error al cambiar contraseña:', error.message);
            return { success: false, error: 'Error interno' };
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // GESTIÓN DE USUARIOS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene todos los usuarios
     * @param {boolean} incluirInactivos - Incluir usuarios inactivos
     * @returns {Promise<Usuario[]>}
     */
    async obtenerTodos(incluirInactivos = false) {
        return await this.usuarioRepository.obtenerTodos(incluirInactivos);
    }

    /**
     * Obtiene un usuario por ID
     * @param {number} id - ID del usuario
     * @returns {Promise<Usuario|null>}
     */
    async obtenerPorId(id) {
        return await this.usuarioRepository.obtenerPorId(id);
    }

    /**
     * Obtiene usuarios por rol
     * @param {string} rol - Rol a filtrar
     * @returns {Promise<Usuario[]>}
     */
    async obtenerPorRol(rol) {
        if (!esRolValido(rol)) return [];
        return await this.usuarioRepository.obtenerPorRol(rol);
    }

    /**
     * Crea un nuevo usuario
     * @param {Object} datos - Datos del usuario
     * @returns {Promise<Object>} { success: boolean, usuario: Usuario|null, errores: string[] }
     */
    async crear(datos) {
        try {
            // Crear instancia de usuario
            const usuario = new Usuario({
                username: datos.username?.trim().toLowerCase(),
                nombre_completo: datos.nombre_completo?.trim(),
                email: datos.email?.trim().toLowerCase(),
                rol: datos.rol,
                ci: datos.ci?.trim(),
                fecha_nacimiento: datos.fecha_nacimiento,
                activo: datos.activo !== undefined ? datos.activo : true
            });

            // Validar datos
            const validacion = usuario.validar();
            if (!validacion.valido) {
                return {
                    success: false,
                    usuario: null,
                    errores: validacion.errores
                };
            }

            // Verificar username único
            const existeUsername = await this.usuarioRepository.existeUsername(usuario.username);
            if (existeUsername) {
                return {
                    success: false,
                    usuario: null,
                    errores: ['El nombre de usuario ya existe']
                };
            }

            // Validar y encriptar contraseña
            if (!datos.password || datos.password.length < 6) {
                return {
                    success: false,
                    usuario: null,
                    errores: ['La contraseña debe tener al menos 6 caracteres']
                };
            }
            usuario.password = await bcrypt.hash(datos.password, 10);

            // Crear en base de datos
            const usuarioCreado = await this.usuarioRepository.crear(usuario);

            if (!usuarioCreado) {
                return {
                    success: false,
                    usuario: null,
                    errores: ['Error al crear usuario en base de datos']
                };
            }

            console.log(`✓ Usuario creado: ${usuarioCreado.username} (${usuarioCreado.rol})`);

            return {
                success: true,
                usuario: usuarioCreado,
                errores: []
            };
        } catch (error) {
            console.error('Error al crear usuario:', error.message);
            return {
                success: false,
                usuario: null,
                errores: ['Error interno al crear usuario']
            };
        }
    }

    /**
     * Actualiza un usuario existente
     * @param {number} id - ID del usuario
     * @param {Object} datos - Datos a actualizar
     * @returns {Promise<Object>} { success: boolean, usuario: Usuario|null, errores: string[] }
     */
    async actualizar(id, datos) {
        try {
            // Obtener usuario existente
            const usuarioExistente = await this.usuarioRepository.obtenerPorId(id);
            if (!usuarioExistente) {
                return {
                    success: false,
                    usuario: null,
                    errores: ['Usuario no encontrado']
                };
            }

            // Actualizar propiedades
            if (datos.username) usuarioExistente.username = datos.username.trim().toLowerCase();
            if (datos.nombre_completo) usuarioExistente.nombre_completo = datos.nombre_completo.trim();
            if (datos.email) usuarioExistente.email = datos.email.trim().toLowerCase();
            if (datos.rol && esRolValido(datos.rol)) usuarioExistente.rol = datos.rol;
            if (datos.ci !== undefined) usuarioExistente.ci = datos.ci ? datos.ci.trim() : null;
            if (datos.fecha_nacimiento !== undefined) usuarioExistente.fecha_nacimiento = datos.fecha_nacimiento || null;
            if (datos.activo !== undefined) usuarioExistente.activo = datos.activo;
            if (datos.password) {
                if (datos.password.length < 6) {
                    return {
                        success: false,
                        usuario: null,
                        errores: ['La contraseña debe tener al menos 6 caracteres']
                    };
                }
                usuarioExistente.password = await bcrypt.hash(datos.password, 10);
                await this.usuarioRepository.actualizarPassword(id, usuarioExistente.password);
            }

            // Validar
            const validacion = usuarioExistente.validar();
            if (!validacion.valido) {
                return {
                    success: false,
                    usuario: null,
                    errores: validacion.errores
                };
            }

            // Verificar username único (excluyendo el actual)
            const existeUsername = await this.usuarioRepository.existeUsername(usuarioExistente.username, id);
            if (existeUsername) {
                return {
                    success: false,
                    usuario: null,
                    errores: ['El nombre de usuario ya existe']
                };
            }

            // Actualizar en base de datos
            const actualizado = await this.usuarioRepository.actualizar(usuarioExistente);

            if (!actualizado) {
                return {
                    success: false,
                    usuario: null,
                    errores: ['Error al actualizar usuario']
                };
            }

            return {
                success: true,
                usuario: usuarioExistente,
                errores: []
            };
        } catch (error) {
            console.error('Error al actualizar usuario:', error.message);
            return {
                success: false,
                usuario: null,
                errores: ['Error interno al actualizar usuario']
            };
        }
    }

    /**
     * Desactiva un usuario
     * @param {number} id - ID del usuario
     * @returns {Promise<Object>} { success: boolean, error: string|null }
     */
    async desactivar(id) {
        const usuario = await this.usuarioRepository.obtenerPorId(id);
        if (!usuario) {
            return { success: false, error: 'Usuario no encontrado' };
        }

        const desactivado = await this.usuarioRepository.desactivar(id);
        return {
            success: desactivado,
            error: desactivado ? null : 'Error al desactivar usuario'
        };
    }

    /**
     * Reactiva un usuario
     * @param {number} id - ID del usuario
     * @returns {Promise<Object>} { success: boolean, error: string|null }
     */
    async reactivar(id) {
        const usuario = await this.usuarioRepository.obtenerPorId(id);
        if (!usuario) {
            return { success: false, error: 'Usuario no encontrado' };
        }

        const reactivado = await this.usuarioRepository.reactivar(id);
        return {
            success: reactivado,
            error: reactivado ? null : 'Error al reactivar usuario'
        };
    }

    /**
     * Elimina permanentemente un usuario
     * @param {number} id - ID del usuario
     * @returns {Promise<Object>} { success: boolean, error: string|null }
     */
    async eliminarPermanente(id) {
        try {
            const usuario = await this.usuarioRepository.obtenerPorId(id);
            if (!usuario) {
                return { success: false, error: 'Usuario no encontrado' };
            }

            // No permitir eliminar usuarios protegidos (ej. sysadmin inicial)
            if (usuario.username === 'sysadmin') {
                return { success: false, error: 'No se puede eliminar el administrador del sistema' };
            }

            // Iniciar sesión ya deja filas en logs y sesiones que bloquean el borrado.
            // Los logs se conservan sin vínculo (guardan el nombre aparte) y las
            // sesiones del usuario no tienen valor sin él.
            const db = this.usuarioRepository.db;
            await db.query('UPDATE sistema_logs SET usuario_id = NULL WHERE usuario_id = $1', [id]);
            await db.query('DELETE FROM sesiones_usuario WHERE usuario_id = $1', [id]);

            const eliminado = await this.usuarioRepository.eliminar(id);
            return {
                success: eliminado,
                error: eliminado ? null : 'Error al eliminar usuario de la base de datos'
            };
        } catch (error) {
            console.error('Error al eliminar usuario:', error.message);
            if (error.code === '23503' || /foreign key/i.test(error.message)) {
                return {
                    success: false,
                    error: 'Este usuario figura en órdenes, notas, descargos u otros registros y no se puede eliminar. Desactívalo para bloquear su acceso.'
                };
            }
            return { success: false, error: 'Error al eliminar usuario: ' + error.message };
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // INICIALIZACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Inicializa los usuarios por defecto del sistema
     * @returns {Promise<Object>} { creados: number, existentes: number, actualizados: number }
     */
    async inicializarUsuariosDefault() {
        let creados = 0;
        let existentes = 0;
        let actualizados = 0;

        console.log('\n═══════════════════════════════════════════════');
        console.log('  INICIALIZANDO USUARIOS DEL SISTEMA');
        console.log('═══════════════════════════════════════════════\n');

        for (const userData of USUARIOS_DEFAULT) {
            const existe = await this.usuarioRepository.obtenerPorUsername(userData.username);

            if (existe) {
                // Verificar si necesita actualización de rol
                if (existe.rol !== userData.rol) {
                    try {
                        existe.rol = userData.rol;
                        existe.nombre_completo = userData.nombre_completo;
                        const actualizado = await this.usuarioRepository.actualizar(existe);
                        if (actualizado) {
                            console.log(`  🔄 Usuario "${userData.username}" actualizado`);
                            console.log(`     Rol cambiado a: ${userData.rol}`);
                            actualizados++;
                        }
                    } catch (updateErr) {
                        // El ENUM puede no existir aún si la migración no corrió todavía.
                        // No fatal — el rol se actualizará en el próximo reinicio.
                        console.log(`  ⚠️  No se pudo actualizar rol de "${userData.username}": ${updateErr.message}`);
                        existentes++;
                    }
                } else {
                    console.log(`  ⚠️  Usuario "${userData.username}" ya existe (${existe.rol})`);
                    existentes++;
                }
            } else {
                try {
                    const resultado = await this.crear(userData);
                    if (resultado.success) {
                        console.log(`  ✅ Usuario "${userData.username}" creado`);
                        console.log(`     Rol: ${userData.rol}`);
                        console.log(`     ${userData.descripcion}`);
                        console.log('');
                        creados++;
                    } else {
                        console.log(`  ❌ Error creando "${userData.username}": ${resultado.errores.join(', ')}`);
                    }
                } catch (createErr) {
                    console.log(`  ❌ Error creando "${userData.username}": ${createErr.message}`);
                }
            }
        }

        console.log('═══════════════════════════════════════════════');
        console.log(`  Usuarios creados: ${creados}`);
        console.log(`  Usuarios actualizados: ${actualizados}`);
        console.log(`  Usuarios existentes: ${existentes}`);
        console.log('═══════════════════════════════════════════════\n');

        return { creados, existentes, actualizados };
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ESTADÍSTICAS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene estadísticas de usuarios
     * @returns {Promise<Object>}
     */
    async obtenerEstadisticas() {
        return {
            total: await this.usuarioRepository.contarActivos(),
            porRol: await this.usuarioRepository.contarPorRol()
        };
    }
}

module.exports = UsuarioService;

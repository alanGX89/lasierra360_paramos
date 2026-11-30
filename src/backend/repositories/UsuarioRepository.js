/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * REPOSITORIO: USUARIO - PostgreSQL
 * ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Capa de acceso a datos para la entidad Usuario.
 *
 * @version 2.0.0
 * @date 2026-01-29
 */

const BaseRepository = require('./BaseRepository');
const Usuario = require('../models/Usuario');

class UsuarioRepository extends BaseRepository {
    constructor() {
        super('usuarios', Usuario);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS DE CONSULTA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene todos los usuarios
     * @param {boolean} incluirInactivos - Incluir usuarios inactivos
     * @returns {Promise<Usuario[]>}
     */
    async obtenerTodos(incluirInactivos = false) {
        const where = incluirInactivos ? {} : { activo: true };
        return this.findAll({ where, orderBy: 'nombre_completo ASC' });
    }

    /**
     * Obtiene un usuario por ID
     * @param {number} id - ID del usuario
     * @returns {Promise<Usuario|null>}
     */
    async obtenerPorId(id) {
        return this.findById(id);
    }

    /**
     * Obtiene un usuario por nombre de usuario
     * @param {string} username - Nombre de usuario
     * @returns {Promise<Usuario|null>}
     */
    async obtenerPorUsername(username) {
        return this.findOne({ username });
    }

    /**
     * Obtiene usuarios por rol
     * @param {string} rol - Rol a filtrar
     * @returns {Promise<Usuario[]>}
     */
    async obtenerPorRol(rol) {
        return this.findAll({
            where: { rol, activo: true },
            orderBy: 'nombre_completo ASC'
        });
    }

    /**
     * Verifica si existe un usuario con el username dado
     * @param {string} username - Username a verificar
     * @param {number|null} excludeId - ID a excluir de la busqueda
     * @returns {Promise<boolean>}
     */
    async existeUsername(username, excludeId = null) {
        let query = 'SELECT COUNT(*) FROM usuarios WHERE username = $1';
        const params = [username];

        if (excludeId) {
            query += ' AND id != $2';
            params.push(excludeId);
        }

        const result = await this.db.query(query, params);
        return parseInt(result.rows[0].count) > 0;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS DE ESCRITURA
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Crea un nuevo usuario
     * @param {Usuario} usuario - Usuario a crear
     * @returns {Promise<Usuario|null>}
     */
    async crear(usuario) {
        try {
            const data = {
                username: usuario.username,
                password: usuario.password,
                nombre_completo: usuario.nombre_completo,
                email: usuario.email,
                rol: usuario.rol,
                ci: usuario.ci,
                fecha_nacimiento: usuario.fecha_nacimiento,
                activo: usuario.activo
            };

            return await this.create(data);
        } catch (error) {
            console.error('Error al crear usuario:', error.message);
            return null;
        }
    }

    /**
     * Actualiza un usuario existente
     * @param {Usuario} usuario - Usuario a actualizar
     * @returns {Promise<Usuario|null>}
     */
    async actualizar(usuario) {
        try {
            const data = {
                username: usuario.username,
                nombre_completo: usuario.nombre_completo,
                email: usuario.email,
                rol: usuario.rol,
                ci: usuario.ci,
                fecha_nacimiento: usuario.fecha_nacimiento,
                activo: usuario.activo
            };

            return await this.update(usuario.id, data);
        } catch (error) {
            console.error('Error al actualizar usuario:', error.message);
            return null;
        }
    }

    /**
     * Actualiza la contrasena de un usuario
     * @param {number} id - ID del usuario
     * @param {string} passwordHash - Hash de la nueva contrasena
     * @returns {Promise<boolean>}
     */
    async actualizarPassword(id, passwordHash) {
        try {
            await this.db.query(
                'UPDATE usuarios SET password = $1 WHERE id = $2',
                [passwordHash, id]
            );
            return true;
        } catch (error) {
            console.error('Error al actualizar contrasena:', error.message);
            return false;
        }
    }

    /**
     * Actualiza el ultimo acceso del usuario
     * @param {number} id - ID del usuario
     * @returns {Promise<boolean>}
     */
    async actualizarUltimoAcceso(id) {
        try {
            await this.db.query(
                'UPDATE usuarios SET ultimo_acceso = CURRENT_TIMESTAMP WHERE id = $1',
                [id]
            );
            return true;
        } catch (error) {
            console.error('Error al actualizar ultimo acceso:', error.message);
            return false;
        }
    }

    /**
     * Desactiva un usuario (soft delete)
     * @param {number} id - ID del usuario
     * @returns {Promise<boolean>}
     */
    async desactivar(id) {
        try {
            await this.db.query(
                'UPDATE usuarios SET activo = FALSE WHERE id = $1',
                [id]
            );
            return true;
        } catch (error) {
            console.error('Error al desactivar usuario:', error.message);
            return false;
        }
    }

    /**
     * Reactiva un usuario
     * @param {number} id - ID del usuario
     * @returns {Promise<boolean>}
     */
    async reactivar(id) {
        try {
            await this.db.query(
                'UPDATE usuarios SET activo = TRUE WHERE id = $1',
                [id]
            );
            return true;
        } catch (error) {
            console.error('Error al reactivar usuario:', error.message);
            return false;
        }
    }

    /**
     * Elimina un usuario permanentemente
     * @param {number} id - ID del usuario
     * @returns {Promise<boolean>}
     */
    async eliminar(id) {
        return this.delete(id);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // METODOS DE ESTADISTICAS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Cuenta usuarios por rol
     * @returns {Promise<Object>}
     */
    async contarPorRol() {
        try {
            const result = await this.db.query(
                'SELECT rol, COUNT(*) as count FROM usuarios WHERE activo = TRUE GROUP BY rol'
            );

            const conteo = {
                gerente: 0,
                tecnico: 0,
                administrativa: 0,
                editor_mapa: 0
            };

            result.rows.forEach(row => {
                conteo[row.rol] = parseInt(row.count);
            });

            return conteo;
        } catch (error) {
            console.error('Error al contar usuarios por rol:', error.message);
            return { gerente: 0, tecnico: 0, administrativa: 0, editor_mapa: 0 };
        }
    }

    /**
     * Cuenta total de usuarios activos
     * @returns {Promise<number>}
     */
    async contarActivos() {
        return this.count({ activo: true });
    }
}

module.exports = UsuarioRepository;

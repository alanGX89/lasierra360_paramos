/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MODELO: USUARIO - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Representa un usuario del sistema con sus propiedades y métodos.
 *
 * Roles disponibles:
 * - gerente (Ricardo): Aprueba OA, gestiona inventario
 * - tecnico (Franklin): Crea OA, DEV, DA
 * - administrativa (Mayerly): Crea NS, aprueba DEV
 *
 * @version 1.0.0
 * @date 2026-01-28
 */

const { ROLES, tienePermiso, obtenerPermisos, esRolValido } = require('../config/roles');

class Usuario {
    /**
     * Constructor del usuario
     * @param {Object} data - Datos del usuario
     */
    constructor(data = {}) {
        this.id = data.id || null;
        this.username = data.username || '';
        this.password = data.password || ''; // Hash bcrypt
        this.nombre_completo = data.nombre_completo || '';
        this.email = data.email || '';
        this.rol = data.rol || ROLES.TECNICO;
        this.ci = data.ci || '';
        this.fecha_nacimiento = data.fecha_nacimiento || null;
        this.nombres = data.nombres || '';
        this.apellidos = data.apellidos || '';
        this.tipo_sangre = data.tipo_sangre || '';
        this.profesion = data.profesion || '';
        this.especialidad = data.especialidad || '';
        this.foto_url = data.foto_url || '';
        this.firma_url = data.firma_url || '';
        this.activo = data.activo !== undefined ? data.activo : true;
        this.ultimo_acceso = data.ultimo_acceso || null;
        this.created_at = data.created_at || new Date().toISOString();
        this.updated_at = data.updated_at || new Date().toISOString();
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // GETTERS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Obtiene el nombre para mostrar
     * @returns {string}
     */
    get nombreDisplay() {
        return this.nombre_completo || this.username;
    }

    /**
     * Verifica si el usuario es gerente
     * @returns {boolean}
     */
    get esGerente() {
        return this.rol === ROLES.GERENTE;
    }

    /**
     * Verifica si el usuario es técnico
     * @returns {boolean}
     */
    get esTecnico() {
        return this.rol === ROLES.TECNICO;
    }

    /**
     * Verifica si el usuario es administrativa
     * @returns {boolean}
     */
    get esAdministrativa() {
        return this.rol === ROLES.ADMINISTRATIVA;
    }

    /**
     * Verifica si el usuario es contador
     * @returns {boolean}
     */
    get esContador() {
        return this.rol === ROLES.CONTADOR;
    }


    /**
     * Obtiene todos los permisos del usuario
     * @returns {string[]}
     */
    get permisos() {
        return obtenerPermisos(this.rol);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE PERMISOS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Verifica si el usuario tiene un permiso específico
     * @param {string} permiso - Permiso a verificar
     * @returns {boolean}
     */
    tienePermiso(permiso) {
        if (!this.activo) return false;
        return tienePermiso(this.rol, permiso);
    }

    /**
     * Verifica si el usuario tiene alguno de los permisos
     * @param {string[]} permisos - Lista de permisos
     * @returns {boolean}
     */
    tieneAlgunPermiso(permisos) {
        return permisos.some(permiso => this.tienePermiso(permiso));
    }

    /**
     * Verifica si el usuario tiene todos los permisos
     * @param {string[]} permisos - Lista de permisos
     * @returns {boolean}
     */
    tieneTodosLosPermisos(permisos) {
        return permisos.every(permiso => this.tienePermiso(permiso));
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE VALIDACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Valida los datos del usuario
     * @returns {Object} { valido: boolean, errores: string[] }
     */
    validar() {
        const errores = [];

        if (!this.username || this.username.trim().length < 3) {
            errores.push('El nombre de usuario debe tener al menos 3 caracteres');
        }

        if (!this.nombre_completo || this.nombre_completo.trim().length < 2) {
            errores.push('El nombre completo es requerido');
        }

        if (!esRolValido(this.rol)) {
            errores.push(`Rol inválido: ${this.rol}. Roles válidos: ${Object.values(ROLES).join(', ')}`);
        }

        if (this.email && !this._validarEmail(this.email)) {
            errores.push('El formato del email no es válido');
        }

        return {
            valido: errores.length === 0,
            errores
        };
    }

    /**
     * Valida formato de email
     * @param {string} email
     * @returns {boolean}
     * @private
     */
    _validarEmail(email) {
        const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return regex.test(email);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE SERIALIZACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Convierte a objeto plano (sin password)
     * @returns {Object}
     */
    toJSON() {
        return {
            id: this.id,
            username: this.username,
            nombre_completo: this.nombre_completo,
            email: this.email,
            rol: this.rol,
            ci: this.ci,
            fecha_nacimiento: this.fecha_nacimiento,
            nombres: this.nombres,
            apellidos: this.apellidos,
            tipo_sangre: this.tipo_sangre,
            profesion: this.profesion,
            especialidad: this.especialidad,
            foto_url: this.foto_url,
            firma_url: this.firma_url,
            activo: this.activo,
            ultimo_acceso: this.ultimo_acceso,
            created_at: this.created_at,
            updated_at: this.updated_at,
            // Propiedades computadas
            nombreDisplay: this.nombreDisplay,
            esGerente: this.esGerente,
            esTecnico: this.esTecnico,
            esAdministrativa: this.esAdministrativa,
            esContador: this.esContador,
            permisos: this.permisos

        };
    }

    /**
     * Convierte a objeto para sesión (datos mínimos)
     * @returns {Object}
     */
    toSession() {
        return {
            id: this.id,
            username: this.username,
            nombre_completo: this.nombre_completo,
            rol: this.rol,
            permisos: this.permisos
        };
    }

    /**
     * Convierte a objeto para base de datos
     * @returns {Object}
     */
    toDatabase() {
        return {
            id: this.id,
            username: this.username,
            password: this.password,
            nombre_completo: this.nombre_completo,
            email: this.email,
            rol: this.rol,
            ci: this.ci,
            fecha_nacimiento: this.fecha_nacimiento,
            activo: this.activo ? 1 : 0,
            ultimo_acceso: this.ultimo_acceso,
            created_at: this.created_at,
            updated_at: this.updated_at
        };
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS ESTÁTICOS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Crea una instancia desde un registro de base de datos
     * @param {Object} row - Fila de la base de datos
     * @returns {Usuario}
     */
    static fromDatabase(row) {
        if (!row) return null;

        return new Usuario({
            id: row.id,
            username: row.username,
            password: row.password,
            nombre_completo: row.nombre_completo,
            email: row.email,
            rol: row.rol,
            ci: row.ci,
            fecha_nacimiento: row.fecha_nacimiento,
            nombres: row.nombres,
            apellidos: row.apellidos,
            tipo_sangre: row.tipo_sangre,
            profesion: row.profesion,
            especialidad: row.especialidad,
            foto_url: row.foto_url,
            firma_url: row.firma_url,
            // PostgreSQL puede devolver boolean, 't'/'f', o 1/0
            activo: row.activo === true || row.activo === 't' || row.activo === 1,
            ultimo_acceso: row.ultimo_acceso,
            created_at: row.created_at,
            updated_at: row.updated_at
        });
    }

    /**
     * Obtiene los roles disponibles
     * @returns {Object}
     */
    static getRoles() {
        return ROLES;
    }
}

module.exports = Usuario;

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MIDDLEWARES DE AUTENTICACIÓN Y AUTORIZACIÓN - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Middlewares para control de acceso basado en:
 * - Sesiones (express-session)
 * - Roles (gerente, tecnico, administrativa)
 * - Permisos específicos
 *
 * @version 1.0.0
 * @date 2026-01-28
 */

const { ROLES, PERMISOS, tienePermiso } = require('../config/roles');
const db = require('../config/database');

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARE: AUTENTICACIÓN
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Verifica que el usuario tenga una sesión activa
 * Uso: app.get('/ruta', requireAuth, handler)
 */
function requireAuth(req, res, next) {
    if (req.session && req.session.userId) {
        // Agregar información del usuario al request
        req.usuario = {
            id: req.session.userId,
            username: req.session.username,
            nombre_completo: req.session.nombreCompleto,
            rol: req.session.rol,
            permisos: req.session.permisos || []
        };

        // ---------------------------------------------------------------------
        // LATIDO DE ACTIVIDAD (Heartbeat)
        // Actualiza ultimo_acceso como máximo 1 vez por minuto para no saturar DB
        // ---------------------------------------------------------------------
        const now = Date.now();
        const umbralActualizacion = 60 * 1000; // 1 minuto
        if (!req.session.lastActivityUpdate || (now - req.session.lastActivityUpdate > umbralActualizacion)) {
            req.session.lastActivityUpdate = now;

            // Ejecutar en background (sin await) para no frenar la request actual
            db.query(
                'UPDATE usuarios SET ultimo_acceso = CURRENT_TIMESTAMP WHERE id = $1',
                [req.session.userId]
            ).catch(err => console.error('Error actualizando latido de actividad:', err.message));
        }

        next();
    } else {
        // Para peticiones API, responder con JSON
        // Usamos req.originalUrl (URL completa) en lugar de req.path
        // porque req.path es relativo al mount point del router (p.ej. /pendientes)
        // y no incluye el prefijo /api/ cuando la ruta está montada con app.use('/api/ordenes', router)
        if (req.originalUrl.startsWith('/api/')) {
            return res.status(401).json({
                success: false,
                error: 'No autorizado. Por favor inicie sesión.',
                code: 'UNAUTHORIZED'
            });
        }
        // Para páginas, redirigir al login
        res.redirect('/login');
    }
}

/**
 * Verifica autenticación pero no redirige (para APIs que pueden ser públicas)
 */
function checkAuth(req, res, next) {
    if (req.session && req.session.userId) {
        req.usuario = {
            id: req.session.userId,
            username: req.session.username,
            nombre_completo: req.session.nombreCompleto,
            rol: req.session.rol,
            permisos: req.session.permisos || []
        };
        req.isAuthenticated = true;
    } else {
        req.isAuthenticated = false;
    }
    next();
}

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARE: AUTORIZACIÓN POR ROL
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Verifica que el usuario tenga uno de los roles especificados
 * Uso: app.get('/ruta', requireAuth, requireRol(ROLES.GERENTE), handler)
 * Uso: app.get('/ruta', requireAuth, requireRol([ROLES.GERENTE, ROLES.TECNICO]), handler)
 *
 * @param {string|string[]} rolesPermitidos - Rol o lista de roles permitidos
 */
function requireRol(rolesPermitidos) {
    // Convertir a array si es string
    const roles = Array.isArray(rolesPermitidos) ? rolesPermitidos : [rolesPermitidos];

    return (req, res, next) => {
        // Verificar autenticación
        if (!req.session || !req.session.userId) {
            return res.status(401).json({
                success: false,
                error: 'No autorizado. Por favor inicie sesión.',
                code: 'UNAUTHORIZED'
            });
        }

        // Verificar rol
        const rolUsuario = req.session.rol;
        if (!roles.includes(rolUsuario)) {
            return res.status(403).json({
                success: false,
                error: `Acceso denegado. Se requiere rol: ${roles.join(' o ')}`,
                code: 'FORBIDDEN',
                rolRequerido: roles,
                rolActual: rolUsuario
            });
        }

        next();
    };
}

/**
 * Verifica que el usuario sea Sysadmin (Administrador)
 */
function requireSysadmin(req, res, next) {
    return requireRol(ROLES.SYSADMIN)(req, res, next);
}

/**
 * Verifica que el usuario sea Gerente (Ricardo)
 */
function requireGerente(req, res, next) {
    return requireRol(ROLES.GERENTE)(req, res, next);
}

/**
 * Verifica que el usuario sea Técnico (Franklin)
 */
function requireTecnico(req, res, next) {
    return requirePermiso(PERMISOS.OA_CREAR)(req, res, next);
}

/**
 * Verifica que el usuario sea Administrador (Mayerly)
 */
function requireAdministrativa(req, res, next) {
    return requirePermiso(PERMISOS.NS_CREAR)(req, res, next);
}

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARE: AUTORIZACIÓN POR PERMISO
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Verifica que el usuario tenga un permiso específico
 * Uso: app.post('/api/ordenes', requireAuth, requirePermiso(PERMISOS.OA_CREAR), handler)
 *
 * @param {string} permiso - Permiso requerido
 */
function requirePermiso(permiso) {
    return (req, res, next) => {
        // Verificar autenticación
        if (!req.session || !req.session.userId) {
            return res.status(401).json({
                success: false,
                error: 'No autorizado. Por favor inicie sesión.',
                code: 'UNAUTHORIZED'
            });
        }

        // Verificar permiso
        const rolUsuario = req.session.rol;
        if (!tienePermiso(rolUsuario, permiso)) {
            return res.status(403).json({
                success: false,
                error: `No tiene permiso para esta acción: ${permiso}`,
                code: 'FORBIDDEN',
                permisoRequerido: permiso,
                rol: rolUsuario
            });
        }

        next();
    };
}

/**
 * Verifica que el usuario tenga al menos uno de los permisos
 * Uso: app.get('/ruta', requireAuth, requireAlgunPermiso([PERMISOS.OA_VER, PERMISOS.OA_VER_TODAS]), handler)
 *
 * @param {string[]} permisos - Lista de permisos (con que tenga uno es suficiente)
 */
function requireAlgunPermiso(permisos) {
    return (req, res, next) => {
        // Verificar autenticación
        if (!req.session || !req.session.userId) {
            return res.status(401).json({
                success: false,
                error: 'No autorizado. Por favor inicie sesión.',
                code: 'UNAUTHORIZED'
            });
        }

        // Verificar al menos un permiso
        const rolUsuario = req.session.rol;
        const tieneAlguno = permisos.some(permiso => tienePermiso(rolUsuario, permiso));

        if (!tieneAlguno) {
            return res.status(403).json({
                success: false,
                error: 'No tiene los permisos necesarios para esta acción',
                code: 'FORBIDDEN',
                permisosRequeridos: permisos,
                rol: rolUsuario
            });
        }

        next();
    };
}

/**
 * Verifica que el usuario tenga todos los permisos especificados
 * Uso: app.post('/ruta', requireAuth, requireTodosLosPermisos([PERMISOS.OA_CREAR, PERMISOS.OA_EDITAR]), handler)
 *
 * @param {string[]} permisos - Lista de permisos (debe tener todos)
 */
function requireTodosLosPermisos(permisos) {
    return (req, res, next) => {
        // Verificar autenticación
        if (!req.session || !req.session.userId) {
            return res.status(401).json({
                success: false,
                error: 'No autorizado. Por favor inicie sesión.',
                code: 'UNAUTHORIZED'
            });
        }

        // Verificar todos los permisos
        const rolUsuario = req.session.rol;
        const tieneTodos = permisos.every(permiso => tienePermiso(rolUsuario, permiso));

        if (!tieneTodos) {
            return res.status(403).json({
                success: false,
                error: 'No tiene todos los permisos necesarios',
                code: 'FORBIDDEN',
                permisosRequeridos: permisos,
                rol: rolUsuario
            });
        }

        next();
    };
}

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARES ESPECÍFICOS POR MÓDULO
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Middleware para aprobación de OA (solo Gerente)
 */
function puedeAprobarOA(req, res, next) {
    return requirePermiso(PERMISOS.OA_APROBAR)(req, res, next);
}

/**
 * Middleware para crear OA (solo Técnico)
 */
function puedeCrearOA(req, res, next) {
    return requirePermiso(PERMISOS.OA_CREAR)(req, res, next);
}

/**
 * Middleware para crear NS (solo Administrativa)
 */
function puedeCrearNS(req, res, next) {
    return requirePermiso(PERMISOS.NS_CREAR)(req, res, next);
}

/**
 * Middleware para crear DEV (solo Técnico)
 */
function puedeCrearDEV(req, res, next) {
    return requirePermiso(PERMISOS.DEV_CREAR)(req, res, next);
}

/**
 * Middleware para aprobar DEV (solo Administrativa)
 */
function puedeAprobarDEV(req, res, next) {
    return requirePermiso(PERMISOS.DEV_APROBAR)(req, res, next);
}

/**
 * Middleware para crear DA (solo Técnico)
 */
function puedeCrearDA(req, res, next) {
    return requirePermiso(PERMISOS.DA_CREAR)(req, res, next);
}

/**
 * Middleware para gestionar inventario (solo Gerente)
 */
function puedeGestionarInventario(req, res, next) {
    return requireAlgunPermiso([PERMISOS.INV_CARGAR, PERMISOS.INV_MODIFICAR])(req, res, next);
}

/**
 * Middleware para editar mapas
 */
function puedeEditarMapas(req, res, next) {
    return requirePermiso(PERMISOS.MAPAS_EDITAR)(req, res, next);
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTACIONES
// ═══════════════════════════════════════════════════════════════════════════════

module.exports = {
    // Autenticación
    requireAuth,
    checkAuth,

    // Autorización por rol
    requireRol,
    requireSysadmin,
    requireGerente,
    requireTecnico,
    requireAdministrativa,

    // Autorización por permiso
    requirePermiso,
    requireAlgunPermiso,
    requireTodosLosPermisos,

    // Específicos por módulo
    puedeAprobarOA,
    puedeCrearOA,
    puedeCrearNS,
    puedeCrearDEV,
    puedeAprobarDEV,
    puedeCrearDA,
    puedeGestionarInventario,
    puedeEditarMapas,

    // Constantes re-exportadas para conveniencia
    ROLES,
    PERMISOS
};

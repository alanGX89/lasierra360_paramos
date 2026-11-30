/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONFIGURACIÓN DE ROLES Y PERMISOS - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Roles activos del sistema:
 * - SYSADMIN:         Administrador del sistema
 * - GERENTE:          Ricardo — aprueba OA y DA, gestiona inventario
 * - TECNICO_AGRONOMO: Franklin — crea OA, DEV, DA; ejecuta en campo
 * - ADMINISTRADOR:    Mayerly — crea NS, aprueba DEV, gestiona inventario
 *
 * @version 2.0.0
 */

// ═══════════════════════════════════════════════════════════════════════════════
// DEFINICIÓN DE ROLES
// ═══════════════════════════════════════════════════════════════════════════════

const ROLES = {
    SYSADMIN:          'sysadmin',
    GERENTE:           'gerente',
    TECNICO_AGRONOMO:  'tecnico_agronomo',
    ADMINISTRADOR:     'administrador',
    CONTADOR:          'contador',
    AUXILIAR_AGRONOMO: 'auxiliar_agronomo'
};

// ═══════════════════════════════════════════════════════════════════════════════
// DEFINICIÓN DE PERMISOS
// ═══════════════════════════════════════════════════════════════════════════════

const PERMISOS = {
    // Órdenes de Aplicación (OA)
    OA_CREAR:    'oa:crear',
    OA_VER:      'oa:ver',
    OA_VER_TODAS:'oa:ver_todas',
    OA_EDITAR:   'oa:editar',
    OA_ELIMINAR: 'oa:eliminar',
    OA_APROBAR:  'oa:aprobar',
    OA_RECHAZAR: 'oa:rechazar',
    OA_EXPORTAR: 'oa:exportar',
    OA_ASIGNAR:  'oa:asignar',

    // Notas de Salida (NS)
    NS_CREAR:     'ns:crear',
    NS_VER:       'ns:ver',
    NS_VER_TODAS: 'ns:ver_todas',
    NS_EDITAR:    'ns:editar',
    NS_ENTREGAR:  'ns:entregar',

    // Devoluciones (DEV)
    DEV_CREAR:     'dev:crear',
    DEV_VER:       'dev:ver',
    DEV_VER_TODAS: 'dev:ver_todas',
    DEV_APROBAR:   'dev:aprobar',
    DEV_RECHAZAR:  'dev:rechazar',

    // Descargos de Agroquímicos (DA)
    DA_CREAR:     'da:crear',
    DA_VER:       'da:ver',
    DA_VER_TODAS: 'da:ver_todas',
    DA_VALIDAR:   'da:validar',   // aprobar o rechazar el descargo del técnico (Mayerly)

    // Inventario
    INV_VER:         'inv:ver',
    INV_CARGAR:      'inv:cargar',
    INV_MODIFICAR:   'inv:modificar',
    INV_REPORTES:    'inv:reportes',
    INV_CARGA_MASIVA:'inv:carga_masiva',
    INV_HISTORIAL:   'inv:historial',
    INV_ANALISIS:    'inv:analisis',

    // Inventario general (equipos, herramientas y bienes; no se consumen)
    INV_GRAL_VER:    'invgral:ver',
    INV_GRAL_EDITAR: 'invgral:editar',

    // Casas comerciales (proveedores de agroquímicos): datos de contacto y catálogo
    CASA_COMERCIAL_VER:    'casacom:ver',
    CASA_COMERCIAL_EDITAR: 'casacom:editar',

    // Transporte autorizado de la cosecha (camiones, choferes, carnets)
    TRANSPORTE_VER:    'transporte:ver',
    TRANSPORTE_EDITAR: 'transporte:editar',

    // Combustible: ingresos al tanque, vales de salida y saldo de diésel y gasolina
    COMBUSTIBLE_VER:    'combustible:ver',
    COMBUSTIBLE_EDITAR: 'combustible:editar',

    // Personal y Comedor: raciones servidas y víveres
    COMEDOR_VER:    'comedor:ver',
    COMEDOR_EDITAR: 'comedor:editar',

    // Mapas
    MAPAS_VER:    'mapas:ver',
    MAPAS_EDITAR: 'mapas:editar',
    MAPAS_CREAR:  'mapas:crear',

    // Usuarios
    USUARIOS_VER:        'usuarios:ver',
    USUARIOS_CREAR:      'usuarios:crear',
    USUARIOS_EDITAR:     'usuarios:editar',
    USUARIOS_DESACTIVAR: 'usuarios:desactivar',

    // Sistema
    SISTEMA_CONFIG: 'sistema:config',
    SISTEMA_LOGS:   'sistema:logs',

    // Reportes
    REPORTES_VER:     'reportes:ver',
    REPORTES_GENERAL: 'reportes:general',

    // Precipitaciones (módulo de análisis de clima)
    PRECI_VER:      'preci:ver',
    PRECI_CREAR:    'preci:crear',
    PRECI_ELIMINAR: 'preci:eliminar',

    // Tareas fitosanitarias
    TAREAS_CREAR:      'tareas:crear',
    TAREAS_VER:        'tareas:ver',
    TAREAS_VER_TODAS:  'tareas:ver_todas',
    TAREAS_EDITAR:     'tareas:editar',
    TAREAS_EJECUTAR:   'tareas:ejecutar',
    TAREAS_CANCELAR:   'tareas:cancelar',

    // Campañas y Siembras — el eje de trazabilidad y rentabilidad por hectárea
    CAMPANIA_VER:     'campania:ver',
    CAMPANIA_CREAR:   'campania:crear',
    SIEMBRA_VER:      'siembra:ver',
    SIEMBRA_CREAR:    'siembra:crear',
    SIEMBRA_EDITAR:   'siembra:editar',
    COSTO_VER:        'costo:ver',
    COSTO_CREAR:      'costo:crear',
    RENTABILIDAD_VER: 'rentabilidad:ver',

    // Producción: Programa Maestro de Campaña (RV.FPRO.01.1) y Preparación del Área (RV.FPRO.02.1)
    PLAN_VER:      'plan:ver',
    PLAN_EDITAR:   'plan:editar',
    PLAN_APROBAR:  'plan:aprobar',
    PREP_VER:      'prep:ver',
    PREP_EDITAR:   'prep:editar',     // inspección, labores, enmiendas, desvíos
    PREP_LIBERAR:  'prep:liberar'     // V°B° del Coordinador de Campo
};

// ═══════════════════════════════════════════════════════════════════════════════
// PERMISOS POR ROL
// ═══════════════════════════════════════════════════════════════════════════════

const PERMISOS_POR_ROL = {

    /**
     * SYSADMIN — Administrador del Sistema
     */
    [ROLES.SYSADMIN]: [
        ...(require('./deployment').mapsOnly ? [PERMISOS.MAPAS_VER, PERMISOS.MAPAS_EDITAR, PERMISOS.MAPAS_CREAR] : []),
        PERMISOS.USUARIOS_VER,
        PERMISOS.USUARIOS_CREAR,
        PERMISOS.USUARIOS_EDITAR,
        PERMISOS.USUARIOS_DESACTIVAR,
        PERMISOS.SISTEMA_CONFIG,
        PERMISOS.SISTEMA_LOGS,
        PERMISOS.OA_VER,
        PERMISOS.OA_VER_TODAS,
        PERMISOS.NS_VER,
        PERMISOS.NS_VER_TODAS,
        PERMISOS.DEV_VER,
        PERMISOS.DEV_VER_TODAS,
        PERMISOS.DA_VER,
        PERMISOS.DA_VER_TODAS,
        PERMISOS.INV_VER,
        PERMISOS.INV_HISTORIAL,
        PERMISOS.INV_GRAL_VER,
        PERMISOS.CASA_COMERCIAL_VER,
        PERMISOS.TRANSPORTE_VER,
        PERMISOS.TRANSPORTE_EDITAR,
        PERMISOS.COMBUSTIBLE_VER,
        PERMISOS.COMBUSTIBLE_EDITAR,
        PERMISOS.COMEDOR_VER,
        PERMISOS.COMEDOR_EDITAR,
        PERMISOS.REPORTES_VER,
        PERMISOS.REPORTES_GENERAL,

        // Precipitaciones — acceso total
        PERMISOS.PRECI_VER,
        PERMISOS.PRECI_CREAR,
        PERMISOS.PRECI_ELIMINAR,

        // Campanias y Siembras — ve todo
        PERMISOS.CAMPANIA_VER,
        PERMISOS.SIEMBRA_VER,
        PERMISOS.COSTO_VER,
        PERMISOS.RENTABILIDAD_VER,

        // Producción — ve todo
        PERMISOS.PLAN_VER,
        PERMISOS.PREP_VER
    ],

    /**
     * GERENTE (Ricardo) — Aprueba OA y DA, gestiona inventario, ve todo
     */
    [ROLES.GERENTE]: [
        PERMISOS.OA_VER,
        PERMISOS.OA_VER_TODAS,
        PERMISOS.OA_APROBAR,
        PERMISOS.OA_RECHAZAR,
        PERMISOS.OA_EXPORTAR,
        PERMISOS.NS_VER,
        PERMISOS.NS_VER_TODAS,
        PERMISOS.DEV_VER,
        PERMISOS.DEV_VER_TODAS,
        PERMISOS.DA_VER,
        PERMISOS.DA_VER_TODAS,
        PERMISOS.INV_VER,
        PERMISOS.INV_CARGAR,
        PERMISOS.INV_MODIFICAR,
        PERMISOS.INV_REPORTES,
        PERMISOS.INV_CARGA_MASIVA,
        PERMISOS.INV_HISTORIAL,
        PERMISOS.INV_ANALISIS,
        PERMISOS.INV_GRAL_VER,
        PERMISOS.INV_GRAL_EDITAR,
        PERMISOS.CASA_COMERCIAL_VER,
        PERMISOS.CASA_COMERCIAL_EDITAR,
        PERMISOS.TRANSPORTE_VER,
        PERMISOS.TRANSPORTE_EDITAR,
        PERMISOS.COMBUSTIBLE_VER,
        PERMISOS.COMBUSTIBLE_EDITAR,
        PERMISOS.COMEDOR_VER,
        PERMISOS.COMEDOR_EDITAR,
        PERMISOS.MAPAS_VER,
        PERMISOS.USUARIOS_VER,
        PERMISOS.USUARIOS_CREAR,
        PERMISOS.USUARIOS_EDITAR,
        PERMISOS.REPORTES_VER,
        PERMISOS.REPORTES_GENERAL,

        // Precipitaciones - Solo visualización
        PERMISOS.PRECI_VER,

        // Trazabilidad de campo — solo lectura, ve todos los recorridos
        PERMISOS.TAREAS_VER_TODAS,

        // Rentabilidad por campana — solo lectura
        PERMISOS.CAMPANIA_VER,
        PERMISOS.SIEMBRA_VER,
        PERMISOS.RENTABILIDAD_VER,

        // Programa Maestro: lo elabora con producción y lo aprueba (RV.PPRO.01 §4.1)
        PERMISOS.PLAN_VER,
        PERMISOS.PLAN_EDITAR,
        PERMISOS.PLAN_APROBAR,
        PERMISOS.PREP_VER
    ],

    /**
     * TECNICO AGRONOMO (Franklin) — Crea OA, ejecuta en campo, crea DEV y DA
     */
    [ROLES.TECNICO_AGRONOMO]: [
        PERMISOS.OA_CREAR,
        PERMISOS.OA_VER,
        PERMISOS.OA_EDITAR,
        PERMISOS.OA_EXPORTAR,
        PERMISOS.NS_VER,
        PERMISOS.DEV_CREAR,
        PERMISOS.DEV_VER,
        PERMISOS.DA_CREAR,
        PERMISOS.DA_VER,
        PERMISOS.INV_VER,
        PERMISOS.INV_ANALISIS,
        PERMISOS.INV_GRAL_VER,
        PERMISOS.MAPAS_VER,
        PERMISOS.MAPAS_CREAR,
        PERMISOS.MAPAS_EDITAR,
        PERMISOS.REPORTES_VER,

        // Precipitaciones — ver y crear
        PERMISOS.PRECI_VER,
        PERMISOS.PRECI_CREAR,

        // Tareas fitosanitarias — crea, ve todas, edita, cancela
        PERMISOS.TAREAS_CREAR,
        PERMISOS.TAREAS_VER,
        PERMISOS.TAREAS_VER_TODAS,
        PERMISOS.TAREAS_EDITAR,
        PERMISOS.TAREAS_CANCELAR,

        // Campanias y Siembras — las registra al ejecutar en el lote
        PERMISOS.CAMPANIA_VER,
        PERMISOS.CAMPANIA_CREAR,
        PERMISOS.SIEMBRA_VER,
        PERMISOS.SIEMBRA_CREAR,
        PERMISOS.SIEMBRA_EDITAR,

        // Coordinador de Campo: arma el plan, programa la preparación y libera los lotes
        PERMISOS.PLAN_VER,
        PERMISOS.PLAN_EDITAR,
        PERMISOS.PREP_VER,
        PERMISOS.PREP_EDITAR,
        PERMISOS.PREP_LIBERAR
    ],

    /**
     * ADMINISTRADOR (Mayerly) — Crea NS, aprueba DEV, valida DA, gestiona inventario.
     * Es quien da el OK final al descargo y a la devolución del técnico; no los crea.
     */
    [ROLES.ADMINISTRADOR]: [
        PERMISOS.OA_VER,
        PERMISOS.OA_VER_TODAS,
        PERMISOS.NS_CREAR,
        PERMISOS.NS_VER,
        PERMISOS.NS_VER_TODAS,
        PERMISOS.NS_EDITAR,
        PERMISOS.NS_ENTREGAR,
        PERMISOS.DEV_VER,
        PERMISOS.DEV_VER_TODAS,
        PERMISOS.DEV_APROBAR,
        PERMISOS.DEV_RECHAZAR,
        PERMISOS.DA_VER,
        PERMISOS.DA_VER_TODAS,
        PERMISOS.DA_VALIDAR,
        PERMISOS.INV_VER,
        PERMISOS.INV_CARGAR,
        PERMISOS.INV_CARGA_MASIVA,
        PERMISOS.INV_ANALISIS,
        PERMISOS.INV_GRAL_VER,
        PERMISOS.INV_GRAL_EDITAR,
        PERMISOS.CASA_COMERCIAL_VER,
        PERMISOS.CASA_COMERCIAL_EDITAR,
        PERMISOS.TRANSPORTE_VER,
        PERMISOS.TRANSPORTE_EDITAR,
        PERMISOS.COMBUSTIBLE_VER,
        PERMISOS.COMBUSTIBLE_EDITAR,
        PERMISOS.COMEDOR_VER,
        PERMISOS.COMEDOR_EDITAR,
        PERMISOS.MAPAS_VER,
        PERMISOS.MAPAS_CREAR,
        PERMISOS.MAPAS_EDITAR,
        PERMISOS.REPORTES_VER,

        // Precipitaciones — acceso total
        PERMISOS.PRECI_VER,
        PERMISOS.PRECI_CREAR,
        PERMISOS.PRECI_ELIMINAR,

        // Trazabilidad de campo — solo lectura, ve todos los recorridos
        PERMISOS.TAREAS_VER_TODAS,

        // Administrador de Campo: responsable del Control de Siembra (RV.FPRO.03.1);
        // registra labores de preparación y ve el plan
        PERMISOS.CAMPANIA_VER,
        PERMISOS.SIEMBRA_VER,
        PERMISOS.SIEMBRA_CREAR,
        PERMISOS.SIEMBRA_EDITAR,
        PERMISOS.PLAN_VER,
        PERMISOS.PREP_VER,
        PERMISOS.PREP_EDITAR
    ],

    /**
     * AUXILIAR AGRONOMO — Ejecuta tareas asignadas por el técnico; crea evaluaciones ligadas.
     * También registra el Descargo de Agroquímicos de lo que aplicó en campo (pintado en
     * el mapa) y, si sobra producto, la Devolución correspondiente — mismo flujo que Franklin,
     * pero sin ver Órdenes de Aplicación ni Notas de Salida (esas las inicia el técnico).
     */
    [ROLES.AUXILIAR_AGRONOMO]: [
        PERMISOS.MAPAS_VER,
        PERMISOS.TAREAS_VER,
        PERMISOS.TAREAS_EJECUTAR,
        PERMISOS.OA_VER,
        PERMISOS.NS_VER,
        PERMISOS.DA_VER,
        PERMISOS.DA_CREAR,
        PERMISOS.DEV_VER,
        PERMISOS.DEV_CREAR,

        // Técnico de campo: registra labores de preparación y el avance diario de siembra
        PERMISOS.CAMPANIA_VER,
        PERMISOS.SIEMBRA_VER,
        PERMISOS.SIEMBRA_EDITAR,
        PERMISOS.PREP_VER,
        PERMISOS.PREP_EDITAR
    ],

    /**
     * CONTADOR — Gestión de precios y valorizaciones de inventario
     */
    [ROLES.CONTADOR]: [
        PERMISOS.INV_VER,
        PERMISOS.INV_CARGAR,
        PERMISOS.INV_MODIFICAR,
        PERMISOS.INV_ANALISIS,
        PERMISOS.INV_GRAL_VER,
        PERMISOS.INV_GRAL_EDITAR,   // agrega/edita bienes del inventario general; queda en el historial de cada ítem
        PERMISOS.REPORTES_VER,

        // Costos de la siembra y rentabilidad — su trabajo principal aqui
        PERMISOS.CAMPANIA_VER,
        PERMISOS.SIEMBRA_VER,
        PERMISOS.COSTO_VER,
        PERMISOS.COSTO_CREAR,
        PERMISOS.RENTABILIDAD_VER,
        PERMISOS.COMBUSTIBLE_VER,   // costo del combustible (solo consulta)
        PERMISOS.COMEDOR_VER,       // costo de la alimentación (solo consulta)
        PERMISOS.PLAN_VER,          // presupuesto de la campaña (solo consulta)
        PERMISOS.PREP_VER
    ]
};


// ═══════════════════════════════════════════════════════════════════════════════
// USUARIOS POR DEFECTO
// ═══════════════════════════════════════════════════════════════════════════════

const USUARIOS_DEFAULT = [
    {
        username:        'admin',
        password:        'admin123',
        nombre_completo: 'Administrador',
        email:           'admin@lasierra360.com',
        rol:             ROLES.SYSADMIN,
        descripcion:     'Administrador del Sistema'
    },
    {
        username:        'ricardo',
        password:        'ricardo123',
        nombre_completo: 'Ricardo',
        email:           'ricardo@lasierra360.com',
        rol:             ROLES.GERENTE,
        descripcion:     'Gerente General — Aprueba ordenes y gestiona inventario'
    },
    {
        username:        'franklin',
        password:        'franklin123',
        nombre_completo: 'Franklin',
        email:           'franklin@lasierra360.com',
        rol:             ROLES.TECNICO_AGRONOMO,
        descripcion:     'Tecnico Agronomo — Crea ordenes y ejecuta en campo'
    },
    {
        username:        'mayerly',
        password:        'mayerly123',
        nombre_completo: 'Mayerly',
        email:           'mayerly@lasierra360.com',
        rol:             ROLES.ADMINISTRADOR,
        descripcion:     'Administrador — Despacha productos y gestiona devoluciones'
    },
    {
        username:        'daniel',
        password:        'daniel123',
        nombre_completo: 'Daniel Miranda',
        email:           'daniel@lasierra360.com',
        rol:             ROLES.CONTADOR,
        descripcion:     'Contador'
    }
];

// ═══════════════════════════════════════════════════════════════════════════════
// FUNCIONES AUXILIARES
// ═══════════════════════════════════════════════════════════════════════════════

function tienePermiso(rol, permiso) {
    const permisosRol = PERMISOS_POR_ROL[rol];
    if (!permisosRol) return false;
    return permisosRol.includes(permiso);
}

function obtenerPermisos(rol) {
    return PERMISOS_POR_ROL[rol] || [];
}

function esRolValido(rol) {
    return Object.values(ROLES).includes(rol);
}

function obtenerDescripcionRol(rol) {
    const descripciones = {
        [ROLES.SYSADMIN]:         'Administrador — Gestion de usuarios y sistema',
        [ROLES.GERENTE]:          'Gerente General — Aprobacion y supervision',
        [ROLES.TECNICO_AGRONOMO]: 'Tecnico Agronomo — Operaciones de campo',
        [ROLES.ADMINISTRADOR]:    'Administrador — Despacho y recepcion',
        [ROLES.CONTADOR]:         'Contador — Gestión de precios y valorizaciones de inventario',
        [ROLES.AUXILIAR_AGRONOMO]: 'Auxiliar Agrónomo — Ejecuta tareas fitosanitarias de campo'
    };
    return descripciones[rol] || 'Rol desconocido';

}

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTACIONES
// ═══════════════════════════════════════════════════════════════════════════════

module.exports = {
    ROLES,
    PERMISOS,
    PERMISOS_POR_ROL,
    USUARIOS_DEFAULT,
    tienePermiso,
    obtenerPermisos,
    esRolValido,
    obtenerDescripcionRol
};

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * ÍNDICE DE MODELOS - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Exporta todos los modelos del sistema ERP.
 *
 * @version 1.0.0
 * @date 2026-01-28
 */

const Usuario = require('./Usuario');
const { OrdenAplicacion, ESTADOS_OA } = require('./OrdenAplicacion');
const { NotaSalida, ESTADOS_NS } = require('./NotaSalida');
const { Devolucion, ESTADOS_DEV, MOTIVOS_DEVOLUCION } = require('./Devolucion');
const { DescargoAgroquimicos, ESTADOS_DA } = require('./DescargoAgroquimicos');
const { Producto, CATEGORIAS_PRODUCTO, UNIDADES } = require('./Producto');
const { ReporteTractor, ESTADOS_TRACTOR } = require('./ReporteTractor');
const { Tractor, TIPO_PROPIEDAD, ESTADOS_GENERAL } = require('./Tractor');
const { FallaRecurrente, GRAVEDAD_FALLA } = require('./FallaRecurrente');

module.exports = {
    // Modelos
    Usuario,
    OrdenAplicacion,
    NotaSalida,
    Devolucion,
    DescargoAgroquimicos,
    Producto,
    ReporteTractor,
    Tractor,
    FallaRecurrente,

    // Constantes de estados
    ESTADOS_OA,
    ESTADOS_NS,
    ESTADOS_DEV,
    ESTADOS_DA,
    ESTADOS_TRACTOR,
    ESTADOS_GENERAL,
    TIPO_PROPIEDAD,
    GRAVEDAD_FALLA,

    // Constantes de productos
    CATEGORIAS_PRODUCTO,
    UNIDADES,
    MOTIVOS_DEVOLUCION
};

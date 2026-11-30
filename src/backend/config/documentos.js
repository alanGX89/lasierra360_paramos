/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CATÁLOGO DE FORMATOS (control de documentos, ISO 9001 §7.5)
 * ═══════════════════════════════════════════════════════════════════════════════
 * Cada documento o informe que sale del sistema con su código, revisión y fecha
 * de aprobación del formato. Aparecen en el encabezado de cada PDF.
 *
 * Los códigos los asigna el responsable de calidad. Mientras un documento no
 * tenga código (codigo: null), el encabezado muestra "Código: en trámite".
 * Al aprobar una nueva versión de un formato, subir la revisión aquí.
 */
'use strict';

const EMPRESA = {
    nombre: 'Río Verde',
    lema: 'Productora de semillas y granos',
    propiedad: 'Hacienda Río Verde'
};

const FORMATOS = {
    // Aplicaciones fitosanitarias
    OA: { titulo: 'Orden de Aplicación', codigo: null, revision: 0, fecha: null },
    NS: { titulo: 'Nota de Salida de Bodega', codigo: null, revision: 0, fecha: null },
    DEV: { titulo: 'Devolución a Bodega', codigo: null, revision: 0, fecha: null },
    DA: { titulo: 'Descargo de Aplicación', codigo: null, revision: 0, fecha: null },
    SEGUIMIENTO_OA: { titulo: 'Seguimiento de Orden de Aplicación', codigo: null, revision: 0, fecha: null },
    INFORME_CONSOLIDADO: { titulo: 'Informe General Consolidado', codigo: null, revision: 0, fecha: null },
    FLUJO_APLICACIONES: { titulo: 'Informe de Aplicaciones Fitosanitarias', codigo: null, revision: 0, fecha: null },
    // Inventarios
    INVENTARIO: { titulo: 'Inventario de Insumos Agrícolas', codigo: null, revision: 0, fecha: null },
    INVENTARIO_GENERAL: { titulo: 'Inventario General de Bienes', codigo: null, revision: 0, fecha: null },
    KARDEX_INV_GENERAL: { titulo: 'Kardex de Ítem — Inventario General', codigo: null, revision: 0, fecha: null },
    // Producción: planificación, preparación y siembra (Lista Maestra de Producción)
    PROGRAMA_MAESTRO: { titulo: 'Programa Maestro de Campaña Agrícola', codigo: 'RV.FPRO.01.1', revision: 0, fecha: '2026-10-19' },
    PREPARACION_AREA: { titulo: 'Preparación del Área', codigo: 'RV.FPRO.02.1', revision: 0, fecha: '2026-10-20' },
    CONTROL_SIEMBRA: { titulo: 'Control de Siembra y Cosecha', codigo: 'RV.FPRO.03.1', revision: 0, fecha: '2026-10-22' },
    // La Orden de Trabajo en papel lleva RV.FPRO.01.1, el mismo código del Programa Maestro: queda en trámite hasta que calidad lo aclare
    ORDEN_TRABAJO: { titulo: 'Orden de Trabajo — Orden de Siembra', codigo: null, revision: 0, fecha: null },
    // Cosecha y transporte
    COSECHA: { titulo: 'Reporte de Cosecha y Despachos', codigo: 'RV.FPRO.03.1', revision: 0, fecha: null },
    CARNET: { titulo: 'Carnet de Transporte Autorizado', codigo: null, revision: 0, fecha: null },
    // Administración
    COMBUSTIBLE: { titulo: 'Balance de Combustible y Lubricantes', codigo: 'RV.FADM.01.2', revision: 0, fecha: '2026-01-10' },
    COMEDOR: { titulo: 'Reporte de Comedor', codigo: null, revision: 0, fecha: null }
};

/** Datos de control de un formato (con valores seguros si no está en el catálogo) */
function formato(clave) {
    return FORMATOS[clave] || { titulo: '', codigo: null, revision: 0, fecha: null };
}

module.exports = { EMPRESA, FORMATOS, formato };

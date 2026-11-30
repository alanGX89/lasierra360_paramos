/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MODELO: PRODUCTO (INVENTARIO) - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Representa un producto del inventario de agroquímicos y semillas.
 *
 * @version 3.0.0
 * @date 2026-06-22
 */

// Mantener constantes estáticas para compatibilidad con código heredado que las importe
const CATEGORIAS_PRODUCTO = {
    HERBICIDA: 'herbicida',
    INSECTICIDA: 'insecticida',
    FUNGICIDA: 'fungicida',
    FERTILIZANTE: 'fertilizante',
    SEMILLA: 'semilla',
    COADYUVANTE: 'coadyuvante',
    OTRO: 'otro'
};

const UNIDADES = {
    LITROS: 'L',
    KILOGRAMOS: 'kg',
    GRAMOS: 'g',
    MILILITROS: 'ml',
    UNIDADES: 'und',
    SACOS: 'sacos'
};

class Producto {
    /**
     * Constructor del producto
     * @param {Object} data - Datos del producto
     */
    constructor(data = {}) {
        this.id = data.id || null;
        this.codigo = data.codigo || '';
        this.nombre_comercial = data.nombre_comercial || data.nombre || ''; // Fallback para compatibilidad
        this.ingrediente_activo = data.ingrediente_activo || '';
        this.concentracion = data.concentracion || '';
        this.formulacion = data.formulacion || '';
        this.casa_comercial = data.casa_comercial || data.proveedor || ''; // Fallback para compatibilidad
        this.origen = data.origen || null;
        this.dosis_recomendada = data.dosis_recomendada || null;
        this.area_aplicacion = data.area_aplicacion || null;
        this.unidad_medida_id = data.unidad_medida_id || null;
        this.categoria_id = data.categoria_id || null;
        this.fecha_vencimiento = data.fecha_vencimiento || null;
        
        // Atributos dinámicos del stock (vienen de inventario_stock y precios_costos_log en joins)
        this.stock_actual = data.stock_actual !== undefined ? parseFloat(data.stock_actual) : (data.stock_total !== undefined ? parseFloat(data.stock_total) : 0);
        this.stock_minimo = data.stock_minimo !== undefined ? parseFloat(data.stock_minimo) : 10.00;
        this.stock_maximo = data.stock_maximo || null;
        this.precio_unitario = data.precio_unitario !== undefined ? parseFloat(data.precio_unitario) : 0;
        this.activo = data.activo !== undefined ? (data.activo === 1 || data.activo === true || data.activo === '1') : true;
        this.created_at = data.created_at || new Date().toISOString();
        this.updated_at = data.updated_at || new Date().toISOString();

        // Nombres descriptivos cargados vía joins
        this.categoria_nombre = data.categoria_nombre || data.categoria || '';
        this.unidad_codigo = data.unidad_codigo || data.unidad || '';

        // Detalle de lotes agregados
        this.lotes_envases = data.lotes_envases || '';
        this.lotes_cantidades = data.lotes_cantidades || '';
        this.lotes_vencimientos = data.lotes_vencimientos || '';
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // GETTERS
    // ═══════════════════════════════════════════════════════════════════════════

    get nombre() {
        return this.nombre_comercial;
    }

    get proveedor() {
        return this.casa_comercial;
    }

    get categoria() {
        return this.categoria_nombre;
    }

    get unidad() {
        return this.unidad_codigo;
    }

    get stockBajo() {
        return this.stock_actual <= this.stock_minimo;
    }

    get stockCritico() {
        return this.stock_actual === 0;
    }

    get estaVencido() {
        // En el nuevo flujo, el vencimiento es por lote, no por producto maestro
        return false;
    }

    get proximoAVencer() {
        // En el nuevo flujo, el vencimiento es por lote, no por producto maestro
        return false;
    }

    get valorInventario() {
        return this.stock_actual * this.precio_unitario;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE STOCK
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Aumenta el stock (ingreso de productos)
     * @param {number} cantidad - Cantidad a ingresar
     * @param {string} motivo - Motivo del ingreso
     */
    ingresarStock(cantidad, motivo = '') {
        if (cantidad <= 0) {
            throw new Error('La cantidad debe ser mayor a 0');
        }
        this.stock_actual += cantidad;
        this.updated_at = new Date().toISOString();
        return {
            tipo: 'ingreso',
            cantidad,
            motivo,
            stock_resultante: this.stock_actual
        };
    }

    /**
     * Reduce el stock (salida de productos)
     * @param {number} cantidad - Cantidad a retirar
     * @param {string} motivo - Motivo de la salida
     */
    retirarStock(cantidad, motivo = '') {
        if (cantidad <= 0) {
            throw new Error('La cantidad debe ser mayor a 0');
        }
        if (cantidad > this.stock_actual) {
            throw new Error(`Stock insuficiente. Disponible: ${this.stock_actual}`);
        }
        this.stock_actual -= cantidad;
        this.updated_at = new Date().toISOString();
        return {
            tipo: 'salida',
            cantidad,
            motivo,
            stock_resultante: this.stock_actual
        };
    }

    /**
     * Ajusta el stock a una cantidad específica
     * @param {number} nuevaCantidad - Nueva cantidad de stock
     * @param {string} motivo - Motivo del ajuste
     */
    ajustarStock(nuevaCantidad, motivo = '') {
        if (nuevaCantidad < 0) {
            throw new Error('El stock no puede ser negativo');
        }
        const diferencia = nuevaCantidad - this.stock_actual;
        this.stock_actual = nuevaCantidad;
        this.updated_at = new Date().toISOString();
        return {
            tipo: 'ajuste',
            diferencia,
            motivo,
            stock_resultante: this.stock_actual
        };
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE VALIDACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    validar() {
        const errores = [];

        if (!this.nombre_comercial || this.nombre_comercial.trim().length < 2) {
            errores.push('El nombre comercial del producto es requerido');
        }

        if (!this.ingrediente_activo || this.ingrediente_activo.trim().length < 2) {
            errores.push('El ingrediente activo es requerido');
        }

        if (!this.unidad_medida_id) {
            errores.push('La unidad de medida es requerida');
        }

        if (!this.categoria_id) {
            errores.push('La categoría es requerida');
        }

        if (this.stock_minimo < 0) {
            errores.push('El stock mínimo no puede ser negativo');
        }

        return {
            valido: errores.length === 0,
            errores
        };
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // MÉTODOS DE SERIALIZACIÓN
    // ═══════════════════════════════════════════════════════════════════════════

    toJSON() {
        return {
            id: this.id,
            codigo: this.codigo,
            nombre: this.nombre_comercial,
            nombre_comercial: this.nombre_comercial,
            nombreComercial: this.nombre_comercial,
            ingrediente_activo: this.ingrediente_activo,
            ingredienteActivo: this.ingrediente_activo,
            concentracion: this.concentracion,
            formulacion: this.formulacion,
            casa_comercial: this.casa_comercial,
            casaComercial: this.casa_comercial,
            proveedor: this.casa_comercial,
            origen: this.origen,
            dosis_recomendada: this.dosis_recomendada,
            dosisRecomendada: this.dosis_recomendada,
            area_aplicacion: this.area_aplicacion,
            areaAplicacion: this.area_aplicacion,
            unidad_medida_id: this.unidad_medida_id,
            unidadMedidaId: this.unidad_medida_id,
            categoria_id: this.categoria_id,
            categoriaId: this.categoria_id,
            
            // Compatibilidad
            categoria: this.categoria_nombre,
            unidad: this.unidad_codigo,
            
            stock_actual: this.stock_actual,
            stockActual: this.stock_actual,
            stock_minimo: this.stock_minimo,
            stockMinimo: this.stock_minimo,
            stock_maximo: this.stock_maximo,
            precio_unitario: this.precio_unitario,
            precioUnitario: this.precio_unitario,
            activo: this.activo,
            created_at: this.created_at,
            updated_at: this.updated_at,
            
            // Computados
            stockBajo: this.stockBajo,
            stockCritico: this.stockCritico,
            estaVencido: this.estaVencido,
            proximoAVencer: this.proximoAVencer,
            valorInventario: this.valorInventario,

            // Detalle de lotes
            lotes_envases: this.lotes_envases,
            lotes_cantidades: this.lotes_cantidades,
            lotes_vencimientos: this.lotes_vencimientos
        };
    }

    toDatabase() {
        return {
            id: this.id,
            codigo: this.codigo,
            nombre: this.nombre_comercial, // para mantener compatibilidad con esquemas viejos que usaran nombre
            nombre_comercial: this.nombre_comercial,
            ingrediente_activo: this.ingrediente_activo,
            concentracion: this.concentracion,
            formulacion: this.formulacion,
            casa_comercial: this.casa_comercial,
            proveedor: this.casa_comercial, // compatibilidad
            origen: this.origen,
            dosis_recomendada: this.dosis_recomendada,
            area_aplicacion: this.area_aplicacion,
            unidad_medida_id: this.unidad_medida_id,
            categoria_id: this.categoria_id,
            stock_minimo: this.stock_minimo,
            stock_maximo: this.stock_maximo,
            activo: this.activo ? 1 : 0,
            created_at: this.created_at,
            updated_at: this.updated_at
        };
    }

    static fromDatabase(row) {
        if (!row) return null;
        return new Producto({
            ...row,
            activo: row.activo === 1 || row.activo === true
        });
    }

    static getCategorias() {
        return CATEGORIAS_PRODUCTO;
    }

    static getUnidades() {
        return UNIDADES;
    }
}

module.exports = { Producto, CATEGORIAS_PRODUCTO, UNIDADES };

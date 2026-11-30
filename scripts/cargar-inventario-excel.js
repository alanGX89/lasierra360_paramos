/**
 * Carga el inventario de Mayerly (Excel "INVENTARIO INV2026.xlsx") como
 * catálogo de productos con su saldo inicial.
 *
 * Por cada fila de la hoja INVENTARIO:
 *   - crea el producto (nombre, ingrediente activo, categoría, unidad, envase…)
 *   - si tiene stock, registra un lote de ingreso con su vencimiento y un
 *     movimiento "ingreso" con motivo "Saldo inicial", igual que "Cargar Stock".
 *
 * Es idempotente: si el producto ya existe (mismo nombre) no lo toca.
 * Sin --aplicar solo muestra lo que haría.
 *
 * Uso local (desde la raíz del proyecto):
 *   node --env-file=.env scripts/cargar-inventario-excel.js                 # simulación
 *   node --env-file=.env scripts/cargar-inventario-excel.js --aplicar       # escribe en la BD
 *   node --env-file=.env scripts/cargar-inventario-excel.js otro.xlsx --aplicar
 *
 * Uso en producción (Docker). El Excel no viaja en la imagen (_archivo/ está en
 * .dockerignore) y la imagen usa Node 18, que no tiene --env-file: las variables
 * de la BD ya vienen del contenedor.
 *   docker cp "INVENTARIO INV2026.xlsx" lasierra360-app:/tmp/inv2026.xlsx
 *   docker exec lasierra360-app node scripts/cargar-inventario-excel.js /tmp/inv2026.xlsx
 *   docker exec lasierra360-app node scripts/cargar-inventario-excel.js /tmp/inv2026.xlsx --aplicar
 */
'use strict';

const path = require('path');
const XLSX = require('xlsx');
const db = require('../src/backend/config/database');
const ProductoRepository = require('../src/backend/repositories/ProductoRepository');

const APLICAR = process.argv.includes('--aplicar');
const ARCHIVO = process.argv.slice(2).find(a => a.endsWith('.xlsx'))
    || path.resolve(__dirname, '../_archivo/04_datos_campo/Rio_Verde_2026/INVENTARIO INV2026.xlsx');

// Segmentos del Excel (escritos a mano, con variantes) → categoría del sistema
function categoriaDe(segmento) {
    const s = (segmento || '').toLowerCase();
    if (s.includes('herbicida')) return 'herbicida';
    if (s.includes('fungicida') || s.includes('multisitio') || s.includes('hongo')) return 'fungicida';
    if (s.includes('insecticida') || s.includes('acaricida')) return 'insecticida';
    if (s.includes('semilla') || s.includes('cobertura')) return 'semilla';
    if (s.includes('fert') || s.includes('abono') || s.includes('bioestimulante')) return 'fertilizante';
    if (s.includes('adjuvante') || s.includes('coadyu') || s.includes('limpia tanque')) return 'coadyuvante';
    return 'otro'; // inoculantes, bacterias, hormonas, sin segmento
}

function unidadDe(medida) {
    const m = (medida || '').trim().toLowerCase();
    if (m === 'kg') return 'kg';
    if (m === 'kit') return 'und';
    return 'L'; // "Lt", "lt" y vacío
}

const texto = v => (v === undefined || v === null) ? '' : String(v).replace(/\s+/g, ' ').trim();
const numero = v => (typeof v === 'number' && Number.isFinite(v)) ? v : null;
// Recorta al largo de la columna (hay concentraciones de mezclas muy largas)
const corto = (v, max) => texto(v).slice(0, max) || null;

/**
 * Crea un producto desde una fila del Excel (con su stock, lote y movimiento de
 * saldo inicial si tiene stock). Lo usa también volcar-inventario-excel.js.
 * celda(col) devuelve el valor crudo de esa columna en la fila.
 */
async function insertarProducto(client, { codigo, nombre, ingrediente, celda, envase, vence, stock, unidadId, categoriaId, usuarioId, motivo }) {
    const { rows } = await client.query(`
        INSERT INTO productos (
            codigo, nombre, nombre_comercial, ingrediente_activo, concentracion, formulacion,
            casa_comercial, proveedor, origen, segmento, dosis_recomendada, capacidad_envase,
            fecha_vencimiento, entrada_inicial, unidad_medida_id, categoria_id,
            stock_minimo, creado_por_id, activo
        ) VALUES ($1, $2, $2, $3, $4, $5, $6, $6, $7, $8, $9, $10, $11, $12, $13, $14, 0, $15, TRUE)
        RETURNING id
    `, [
        codigo, nombre.slice(0, 150), ingrediente.slice(0, 150),
        corto(celda('C'), 50) || 'No especificada',
        corto(celda('E'), 100) || 'No especificada',
        corto(celda('G'), 100) || 'No especificada',
        corto(celda('H'), 50), corto(celda('F'), 50),
        numero(celda('P')), envase, vence, stock,
        unidadId, categoriaId, usuarioId
    ]);
    const productoId = rows[0].id;

    await client.query(
        'INSERT INTO inventario_stock (producto_id, stock_total) VALUES ($1, $2)',
        [productoId, stock]
    );

    if (stock > 0) {
        await client.query(`
            INSERT INTO lotes_ingreso (producto_id, cantidad_unidades, capacidad_envase,
                                       fecha_vencimiento, ingresado_por_user, estado_contable)
            VALUES ($1, $2, $3, $4, $5, 'PENDIENTE')
        `, [productoId, stock / envase, envase, vence, usuarioId]);

        await client.query(`
            INSERT INTO movimientos_inventario (producto_id, tipo, cantidad, stock_anterior,
                stock_resultante, motivo, documento_tipo, usuario_id)
            VALUES ($1, 'ingreso', $2, 0, $2, $3, 'INICIAL', $4)
        `, [productoId, stock, motivo, usuarioId]);
    }
    return productoId;
}

async function main() {
    const wb = XLSX.readFile(ARCHIVO, { cellDates: true });
    const hoja = wb.Sheets.INVENTARIO;
    if (!hoja) throw new Error(`"${ARCHIVO}" no tiene la hoja INVENTARIO`);

    const corte = hoja.B3 && hoja.B3.v instanceof Date ? hoja.B3.v.toISOString().slice(0, 10) : 'sin fecha';
    const motivo = `Saldo inicial — ${path.basename(ARCHIVO)} (corte ${corte})`;

    const cat = Object.fromEntries((await db.query('SELECT id, nombre FROM categorias_producto')).rows.map(r => [r.nombre, r.id]));
    const uni = Object.fromEntries((await db.query('SELECT id, codigo FROM unidades_medida')).rows.map(r => [r.codigo, r.id]));
    const mayerly = (await db.query("SELECT id FROM usuarios WHERE rol = 'administrador' ORDER BY id LIMIT 1")).rows[0];
    const usuarioId = mayerly ? mayerly.id : null;

    const repo = new ProductoRepository();
    const resumen = { creados: 0, conStock: 0, existentes: [], sinVencimiento: [], fechaIlegible: [], sinIngrediente: 0 };

    const rango = XLSX.utils.decode_range(hoja['!ref']);
    for (let fila = 5; fila <= rango.e.r + 1; fila++) {
        const nombre = texto(hoja['A' + fila] && hoja['A' + fila].v);
        if (!nombre) continue;

        const celda = col => hoja[col + fila] ? hoja[col + fila].v : undefined;
        const stock = Math.max(numero(celda('L')) || 0, 0);
        const envase = numero(celda('M')) > 0 ? numero(celda('M')) : 1;
        const venceCelda = celda('O');
        const vence = venceCelda instanceof Date ? venceCelda.toISOString().slice(0, 10) : null;
        if (venceCelda !== undefined && !vence) resumen.fechaIlegible.push(`${nombre} ("${venceCelda}")`);
        if (stock > 0 && !vence) resumen.sinVencimiento.push(nombre);

        const existente = await repo.buscarPorNombreExacto(nombre.toLowerCase());
        if (existente) { resumen.existentes.push(nombre); continue; }

        let ingrediente = texto(celda('B'));
        if (ingrediente.length < 2) { ingrediente = 'No especificado'; resumen.sinIngrediente++; }

        resumen.creados++;
        if (stock > 0) resumen.conStock++;
        if (!APLICAR) continue;

        const categoriaId = cat[categoriaDe(celda('F'))];
        const codigo = await repo._generarCodigo(categoriaId);

        // Todo el producto en una transacción: queda completo o no queda
        await repo.transaction(client => insertarProducto(client, {
            codigo, nombre, ingrediente, celda, envase, vence, stock,
            unidadId: uni[unidadDe(celda('D'))], categoriaId, usuarioId, motivo
        }));
    }

    console.log(`\n${APLICAR ? 'CARGA APLICADA' : 'SIMULACIÓN (sin --aplicar no se escribe nada)'}`);
    console.log(`Archivo: ${ARCHIVO}`);
    console.log(`Corte de stock: ${corte}`);
    console.log(`Productos ${APLICAR ? 'creados' : 'a crear'}: ${resumen.creados} (${resumen.conStock} con stock)`);
    console.log(`Ya existían (sin cambios): ${resumen.existentes.length}`);
    console.log(`Sin ingrediente activo (quedan "No especificado"): ${resumen.sinIngrediente}`);
    console.log(`Con stock y sin fecha de vencimiento (${resumen.sinVencimiento.length}): ${resumen.sinVencimiento.join(', ') || '—'}`);
    console.log(`Fecha de vencimiento ilegible, quedan sin fecha (${resumen.fechaIlegible.length}): ${resumen.fechaIlegible.join(', ') || '—'}`);
}

module.exports = { categoriaDe, unidadDe, texto, numero, insertarProducto };

if (require.main === module) {
    main()
        .then(() => db.closePool())
        .catch(async (err) => {
            console.error('Error en la carga:', err.message);
            await db.closePool();
            process.exit(1);
        });
}

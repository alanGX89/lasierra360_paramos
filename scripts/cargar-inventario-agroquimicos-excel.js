/**
 * Carga el inventario de agroquímicos desde el Excel real "INVENTARIO INV2026_11_19.xlsx"
 * (hoja "INVENTARIO", filas desde la 5, encabezado en la fila 4).
 *
 * Por cada producto:
 *   - Si NO existe (por nombre comercial, igual que hace el alta manual): lo crea, con un
 *     lote de ingreso inicial (capacidad_envase, fecha_vencimiento reales del Excel) y el
 *     stock inicial = columna "Stock" del Excel.
 *   - Si YA existe: NO toca sus datos descriptivos, solo AJUSTA su stock consolidado al valor
 *     del Excel (recuento nuevo), con historial (motivo, usuario, de dónde vino).
 *
 * Categoría (Segmentos del Excel → categoría fija del sistema) y Unidad (Med. → Litros/
 * Kilogramos/Unidades) se mapean con las tablas MAPA_CATEGORIA / MAPA_UNIDAD de abajo.
 * Ingrediente activo vacío en el Excel → se carga como "Sin especificar".
 *
 * Uso:
 *   node --env-file=.env scripts/cargar-inventario-agroquimicos-excel.js                 # simulación
 *   node --env-file=.env scripts/cargar-inventario-agroquimicos-excel.js --aplicar
 *   ... --archivo="docs/data/INVENTARIO INV2026_11_19.xlsx"   (por defecto, ese mismo archivo)
 * En Docker: docker exec lasierra360-app node scripts/cargar-inventario-agroquimicos-excel.js --aplicar
 */
'use strict';

const path = require('path');
const XLSX = require('xlsx');
const db = require('../src/backend/config/database');
const ProductoRepository = require('../src/backend/repositories/ProductoRepository');
const CargaInventarioRepository = require('../src/backend/repositories/CargaInventarioRepository');
const { Producto } = require('../src/backend/models/Producto');

const args = process.argv.slice(2);
const APLICAR = args.includes('--aplicar');
const ARCHIVO = (args.find(a => a.startsWith('--archivo=')) || '').slice(10)
    || path.resolve(__dirname, '../docs/data/INVENTARIO INV2026_11_19.xlsx');

const MAPA_CATEGORIA = {
    '': 'otro',
    'abono': 'fertilizante', 'acaricida': 'insecticida', 'aceite vegetal': 'otro',
    'adjuvante': 'coadyuvante', 'ammonim': 'fertilizante', 'bacteria': 'otro',
    'bioestimulante': 'otro', 'coadyugante': 'coadyuvante', 'cobertura': 'otro',
    'coinculacion': 'otro', 'coinoculacion': 'otro', 'coninoculacion': 'otro',
    'fertilizacion': 'fertilizante', 'fertilizante': 'fertilizante',
    'fertilizante  base': 'fertilizante', 'fertilizante foliar': 'fertilizante',
    'fertlizante foliar': 'fertilizante', 'fungicida': 'fungicida',
    'fungicida biologico': 'fungicida', 'fungicida e insecticida tto semilla': 'otro',
    'herbicida': 'herbicida', 'hongo': 'otro', 'hormona': 'otro', 'inoculante': 'otro',
    'insecticida': 'insecticida', 'limpia tanque': 'otro', 'multisitio': 'fungicida',
    'multisitio-fungicida': 'fungicida', 'semillas': 'semilla',
    'tratamiento de semilla': 'otro', 'acondicionador de agua': 'otro'
};
const MAPA_UNIDAD = { '': 'und', 'kg': 'kg', 'lt': 'L', 'kit': 'und' };

const COL = {
    nombre: 0, ingrediente: 1, concentracion: 2, med: 3, formulacion: 4, segmento: 5,
    casaComercial: 6, origen: 7, stock: 11, envase: 12, cantidadEnvase: 13,
    vencimiento: 14, dosis: 15, area: 16
};

/** Serial de fecha de Excel → 'YYYY-MM-DD' (o null) */
function fechaExcel(serial) {
    const n = Number(serial);
    if (!n || !Number.isFinite(n)) return null;
    const ms = Date.UTC(1899, 11, 30) + n * 86400000;
    const d = new Date(ms);
    if (isNaN(d.getTime())) return null;
    return d.toISOString().slice(0, 10);
}

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
const texto = (v, max) => {
    const t = v === null || v === undefined ? '' : String(v).trim();
    return max ? t.slice(0, max) : t;
};
// Colapsa espacios de más (ej. "Terrano  Max" con doble espacio) para que no se confunda con
// un producto distinto al buscar si ya existe, ni quede así guardado en el sistema.
const nombreNormalizado = (v) => texto(v).replace(/\s+/g, ' ');

async function main() {
    const wb = XLSX.readFile(ARCHIVO, { cellStyles: true });
    const ws = wb.Sheets['INVENTARIO'];
    if (!ws) throw new Error(`No se encontró la hoja "INVENTARIO" en ${ARCHIVO}`);
    const filas = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    const ocultasSet = new Set((ws['!rows'] || []).map((r, i) => (r && r.hidden ? i + 1 : null)).filter(x => x !== null));
    const conIndice = filas.map((r, i) => ({ r, filaExcel: i + 1 }));
    const datos = conIndice.slice(4).filter(x => x.r[COL.nombre] && texto(x.r[COL.nombre]));
    const ocultas = datos.filter(x => ocultasSet.has(x.filaExcel));
    const visibles = datos.filter(x => !ocultasSet.has(x.filaExcel));
    if (ocultas.length) console.log(`(${ocultas.length} fila(s) oculta(s) en el Excel: se ignoran, no se cargan)`);

    const categorias = (await db.query('SELECT id, nombre FROM categorias_producto')).rows;
    const porCategoria = new Map(categorias.map(c => [c.nombre.toLowerCase(), c.id]));
    const unidades = (await db.query('SELECT id, codigo FROM unidades_medida')).rows;
    const porUnidad = new Map(unidades.map(u => [u.codigo.toLowerCase(), u.id]));
    const usuario = (await db.query(`SELECT id, nombre_completo FROM usuarios WHERE rol = 'administrador' AND activo ORDER BY id LIMIT 1`)).rows[0];
    if (!usuario) throw new Error('No hay un usuario "administrador" activo para atribuir la carga');

    const repo = new ProductoRepository();

    // Fechas de vencimiento que cada producto YA tiene en algún lote, para no duplicar el lote
    // informativo en una segunda corrida (MIN(fecha_vencimiento) del producto no sirve para esto:
    // agregar un lote no siempre cambia cuál es la más próxima)
    const lotesRows = (await db.query('SELECT producto_id, fecha_vencimiento FROM lotes_ingreso WHERE fecha_vencimiento IS NOT NULL')).rows;
    const fechasPorProducto = new Map();
    for (const l of lotesRows) {
        const fecha = new Date(l.fecha_vencimiento).toISOString().slice(0, 10);
        if (!fechasPorProducto.has(l.producto_id)) fechasPorProducto.set(l.producto_id, new Set());
        fechasPorProducto.get(l.producto_id).add(fecha);
    }

    const plan = { crear: [], actualizar: [], vencimientos: [], sinCambios: [], problemas: [] };
    for (const { r, filaExcel } of visibles) {
        const nombre = nombreNormalizado(r[COL.nombre]);
        const segmento = texto(r[COL.segmento]).toLowerCase();
        const med = texto(r[COL.med]).toLowerCase();
        const categoriaId = porCategoria.get(MAPA_CATEGORIA[segmento] ?? 'otro');
        const unidadId = porUnidad.get((MAPA_UNIDAD[med] ?? 'und').toLowerCase());
        if (!categoriaId) { plan.problemas.push(`Fila ${filaExcel} (${nombre}): categoría "${segmento}" sin mapeo`); continue; }
        if (!unidadId) { plan.problemas.push(`Fila ${filaExcel} (${nombre}): unidad "${med}" sin mapeo`); continue; }

        const stockExcel = num(r[COL.stock]) ?? 0;
        const datosFila = {
            nombre_comercial: nombre.slice(0, 150),
            ingrediente_activo: texto(r[COL.ingrediente], 150) || 'Sin especificar',
            concentracion: texto(r[COL.concentracion], 50),
            formulacion: texto(r[COL.formulacion], 100),
            casa_comercial: texto(r[COL.casaComercial], 100),
            origen: texto(r[COL.origen], 50) || null,
            dosis_recomendada: texto(r[COL.dosis]) || null,
            area_aplicacion: texto(r[COL.area], 100) || null,
            unidad_medida_id: unidadId,
            categoria_id: categoriaId,
            stock: stockExcel,
            envase: num(r[COL.envase]),
            vencimiento: fechaExcel(r[COL.vencimiento])
        };

        const existente = await repo.buscarPorNombreExacto(nombre.toLowerCase().trim());
        if (!existente) {
            plan.crear.push({ filaExcel, datos: datosFila });
            continue;
        }
        const huboCambioStock = Math.abs((existente.stock_actual || 0) - stockExcel) > 0.001;
        if (huboCambioStock) {
            plan.actualizar.push({ filaExcel, id: existente.id, nombre, stockAnterior: existente.stock_actual, stockNuevo: stockExcel });
        } else {
            plan.sinCambios.push(nombre);
        }
        // Vencimiento: aparte del stock, si el Excel trae una fecha que el producto no tiene en
        // NINGÚN lote todavía, se agrega un lote informativo (cantidad 0, no mueve el stock) para
        // que "Próximos a vencer" la refleje. No se repite si ya existe un lote con esa misma fecha
        // (se compara contra TODAS las fechas que ya tiene, no solo la más próxima).
        if (datosFila.vencimiento) {
            const fechasExistentes = fechasPorProducto.get(existente.id) || new Set();
            if (!fechasExistentes.has(datosFila.vencimiento)) {
                plan.vencimientos.push({ id: existente.id, nombre, fechaAnterior: existente.fecha_vencimiento ? new Date(existente.fecha_vencimiento).toISOString().slice(0, 10) : null, fechaNueva: datosFila.vencimiento, envase: datosFila.envase });
            }
        }
    }

    console.log(`\n${APLICAR ? 'CARGA' : 'SIMULACIÓN (sin --aplicar no se escribe nada)'} — inventario de agroquímicos desde Excel`);
    console.log(`Archivo: ${ARCHIVO}`);
    console.log(`${visibles.length} filas con datos (${ocultas.length} ocultas, ignoradas) · ${plan.crear.length} nuevas · ${plan.actualizar.length} con cambio de stock · ${plan.vencimientos.length} con vencimiento a registrar · ${plan.sinCambios.length} sin cambios`);
    if (plan.problemas.length) {
        console.log(`\n✗ Problemas (no se cargan estas filas):`);
        plan.problemas.forEach(p => console.log('   ' + p));
    }
    if (plan.crear.length) {
        console.log(`\nNuevos productos (primeros 10 de ${plan.crear.length}):`);
        plan.crear.slice(0, 10).forEach(p => console.log(`   Fila ${p.filaExcel}: ${p.datos.nombre_comercial} · stock ${p.datos.stock}`));
    }
    if (plan.actualizar.length) {
        console.log(`\nStock a ajustar (primeros 10 de ${plan.actualizar.length}):`);
        plan.actualizar.slice(0, 10).forEach(p => console.log(`   ${p.nombre}: ${p.stockAnterior} → ${p.stockNuevo}`));
    }
    if (plan.vencimientos.length) {
        console.log(`\nVencimiento a registrar, por "Próximos a vencer" (primeros 10 de ${plan.vencimientos.length}):`);
        plan.vencimientos.slice(0, 10).forEach(p => console.log(`   ${p.nombre}: ${p.fechaAnterior || 'sin dato'} → ${p.fechaNueva}`));
    }

    if (!APLICAR) { console.log('\n(Simulación: nada se guardó. Agregar --aplicar para cargar de verdad.)'); return; }

    let creados = 0, actualizados = 0;
    for (const { datos: d } of plan.crear) {
        const producto = new Producto({
            nombre_comercial: d.nombre_comercial, ingrediente_activo: d.ingrediente_activo,
            concentracion: d.concentracion, formulacion: d.formulacion, casa_comercial: d.casa_comercial,
            origen: d.origen, dosis_recomendada: d.dosis_recomendada, area_aplicacion: d.area_aplicacion,
            unidad_medida_id: d.unidad_medida_id, categoria_id: d.categoria_id
        });
        const creado = await repo.crear(producto);
        if (d.stock > 0) {
            await db.query(`
                INSERT INTO lotes_ingreso (producto_id, cantidad_unidades, capacidad_envase, fecha_vencimiento, ingresado_por_user, estado_contable)
                VALUES ($1, $2, $3, $4, $5, 'PENDIENTE')
            `, [creado.id, d.stock, d.envase || 1, d.vencimiento, usuario.id]);
            await repo.actualizarStock(creado.id, d.stock, 'ingreso', {
                motivo: `Carga inicial desde Excel (INVENTARIO INV2026_11_19.xlsx)`, usuarioId: usuario.id
            });
        }
        creados++;
    }
    for (const a of plan.actualizar) {
        await repo.actualizarStock(a.id, a.stockNuevo, 'ajuste', {
            motivo: `Recuento desde Excel (INVENTARIO INV2026_11_19.xlsx): ${a.stockAnterior} → ${a.stockNuevo}`,
            usuarioId: usuario.id
        });
        actualizados++;
    }
    let vencimientosRegistrados = 0;
    for (const v of plan.vencimientos) {
        // Lote informativo: cantidad 0 (no mueve el stock, que ya quedó correcto arriba), solo para
        // que "Próximos a vencer" tenga la fecha real del Excel. PROCESADO para que no aparezca
        // como pendiente de costeo (el producto ya existía y ya tiene su costo asignado).
        await db.query(`
            INSERT INTO lotes_ingreso (producto_id, cantidad_unidades, capacidad_envase, fecha_vencimiento, ingresado_por_user, estado_contable)
            VALUES ($1, 0, $2, $3, $4, 'PROCESADO')
        `, [v.id, v.envase || 1, v.fechaNueva, usuario.id]);
        vencimientosRegistrados++;
    }

    const cargaRepo = new CargaInventarioRepository();
    await cargaRepo.crearCarga({
        tipo_carga: 'masiva',
        usuario_id: usuario.id,
        archivo_origen: path.basename(ARCHIVO),
        total_productos: visibles.length,
        productos_nuevos: creados,
        productos_actualizados: actualizados,
        errores: plan.problemas.length,
        observaciones: `${vencimientosRegistrados} producto(s) con vencimiento actualizado · ${plan.sinCambios.length} sin cambios`
    });

    console.log(`\n✓ Listo: ${creados} productos creados, ${actualizados} con stock ajustado, ${vencimientosRegistrados} con vencimiento registrado.`);
}

main().then(() => process.exit(0)).catch(e => { console.error('✗', e.message); process.exit(1); });

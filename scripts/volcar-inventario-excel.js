/**
 * Vuelca un inventario físico de AGROQUÍMICOS (Excel de Mayerly, hoja INVENTARIO)
 * sobre productos que ya existen: el stock del sistema queda igual al del Excel.
 *
 *   - Producto que ya existe y su stock difiere → movimiento "ajuste" (queda en el
 *     kardex: stock anterior, nuevo y diferencia, con el archivo y la fecha de corte).
 *     Si el ajuste sube el stock, se registra un lote de ingreso por lo que sube
 *     (con el vencimiento del Excel) para que el contador lo pueda valorizar.
 *   - Producto que no existe → se crea igual que en cargar-inventario-excel.js.
 *   - Producto del sistema que no está en el Excel → no se toca (se lista).
 *   - El INVENTARIO GENERAL (equipos, tablas inv_gral_*) NO se toca: el script lo
 *     verifica y aborta si cambiara algo ahí.
 *
 * Todo en una sola transacción: o se aplica completo o no se aplica nada.
 * Es repetible: si se corre de nuevo con el mismo Excel no hay diferencias que ajustar.
 * Sin --aplicar solo muestra lo que haría.
 *
 * Uso local (desde la raíz del proyecto):
 *   node --env-file=.env scripts/volcar-inventario-excel.js                     # simulación
 *   node --env-file=.env scripts/volcar-inventario-excel.js --aplicar
 *   node --env-file=.env scripts/volcar-inventario-excel.js "otro.xlsx" --aplicar
 *
 * En producción (Docker; _archivo/ no viaja en la imagen y Node 18 no tiene --env-file):
 *   docker cp "INVENTARIO INV2026_OCTUBRE.xlsx" lasierra360-app:/tmp/inv_octubre.xlsx
 *   docker exec lasierra360-app node scripts/volcar-inventario-excel.js /tmp/inv_octubre.xlsx
 *   docker exec lasierra360-app node scripts/volcar-inventario-excel.js /tmp/inv_octubre.xlsx --aplicar
 */
'use strict';

const path = require('path');
const XLSX = require('xlsx');
const db = require('../src/backend/config/database');
const { categoriaDe, unidadDe, texto, numero, insertarProducto } = require('./cargar-inventario-excel');

const APLICAR = process.argv.includes('--aplicar');
const ARCHIVO = process.argv.slice(2).find(a => a.endsWith('.xlsx'))
    || path.resolve(__dirname, '../_archivo/04_datos_campo/Rio_Verde_2026/INVENTARIO INV2026_OCTUBRE.xlsx');

// Mismo nombre aunque cambien mayúsculas, tildes o espacios
const clave = s => texto(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
const r3 = x => Math.round(x * 1000) / 1000;

// Igual que ProductoRepository._generarCodigo, pero dentro de la transacción
// (así dos productos nuevos de la misma categoría no reciben el mismo código)
const PREFIJOS = { herbicida: 'HER', insecticida: 'INS', fungicida: 'FUN', fertilizante: 'FER', semilla: 'SEM', coadyuvante: 'COA', otro: 'OTR' };
async function codigoNuevo(client, categoriaNombre) {
    const prefijo = PREFIJOS[categoriaNombre] || 'PRO';
    const { rows: [r] } = await client.query('SELECT COUNT(*)::int AS n FROM productos WHERE codigo LIKE $1', [`${prefijo}%`]);
    return `${prefijo}-${String(r.n + 1).padStart(4, '0')}`;
}

/** Filas de la hoja INVENTARIO: busca la cabecera "Nombre Comercial" y la fecha de corte "Fecha Stock". */
function leerExcel() {
    const wb = XLSX.readFile(ARCHIVO, { cellDates: true });
    const hoja = wb.Sheets.INVENTARIO;
    if (!hoja) throw new Error(`"${ARCHIVO}" no tiene la hoja INVENTARIO`);
    const rango = XLSX.utils.decode_range(hoja['!ref']);
    const valor = (col, fila) => (hoja[col + fila] ? hoja[col + fila].v : undefined);

    let filaCab = null, corte = null;
    for (let f = 1; f <= Math.min(rango.e.r + 1, 15); f++) {
        if (/fe(c)?ha\s*stock/i.test(texto(valor('A', f))) && valor('B', f) instanceof Date) corte = valor('B', f);
        if (/nombre comercial/i.test(texto(valor('A', f)))) { filaCab = f; break; }
    }
    if (!filaCab) throw new Error('No encontré la fila de cabecera "Nombre Comercial"');
    if (texto(valor('L', filaCab)).toLowerCase() !== 'stock') throw new Error(`La columna L de la cabecera no es "Stock" (dice "${texto(valor('L', filaCab))}")`);

    const filas = [];
    for (let f = filaCab + 1; f <= rango.e.r + 1; f++) {
        const nombre = texto(valor('A', f));
        if (!nombre) continue;
        const stock = numero(valor('L', f));
        if (stock === null) throw new Error(`Fila ${f} (${nombre}): el stock no es un número ("${valor('L', f)}")`);
        filas.push({ fila: f, nombre, stock: Math.max(stock, 0), celda: col => valor(col, f) });
    }
    return { filas, corte: corte ? corte.toISOString().slice(0, 10) : null };
}

async function contarInventarioGeneral(client) {
    const { rows: [r] } = await client.query(`
        SELECT (SELECT count(*) FROM inv_gral_items) AS items,
               (SELECT count(*) FROM inv_gral_fotos) AS fotos,
               (SELECT count(*) FROM inv_gral_movimientos) AS movimientos,
               (SELECT max(updated_at) FROM inv_gral_items)::text AS ultima`);
    return JSON.stringify(r);
}

async function main() {
    const { filas, corte } = leerExcel();
    if (!corte) throw new Error('No encontré la fecha de corte ("Fecha Stock") en la hoja INVENTARIO');
    const corteTxt = corte.split('-').reverse().join('/');
    const motivo = `Inventario físico al ${corteTxt} — ${path.basename(ARCHIVO)}`;

    const repetidos = Object.entries(filas.reduce((m, f) => ((m[clave(f.nombre)] = (m[clave(f.nombre)] || 0) + 1), m), {})).filter(([, n]) => n > 1);
    if (repetidos.length) throw new Error('Productos repetidos en el Excel: ' + repetidos.map(([k]) => k).join(', '));

    const resumen = { iguales: 0, ajustes: [], nuevos: [], soloSistema: [] };

    await db.transaction(async (client) => {
        const antesGeneral = await contarInventarioGeneral(client);

        const productos = (await client.query(`
            SELECT p.id, p.nombre, p.nombre_comercial, p.activo, p.capacidad_envase::float AS envase,
                   COALESCE(s.stock_total, 0)::float AS stock, (s.producto_id IS NOT NULL) AS tiene_stock
            FROM productos p LEFT JOIN inventario_stock s ON s.producto_id = p.id`)).rows;
        const porClave = new Map();
        for (const p of productos) {
            for (const k of new Set([clave(p.nombre), clave(p.nombre_comercial)])) {
                if (!k) continue;
                if (!porClave.has(k)) porClave.set(k, []);
                if (!porClave.get(k).includes(p)) porClave.get(k).push(p);
            }
        }
        const cat = Object.fromEntries((await client.query('SELECT id, nombre FROM categorias_producto')).rows.map(r => [r.nombre, r.id]));
        const uni = Object.fromEntries((await client.query('SELECT id, codigo FROM unidades_medida')).rows.map(r => [r.codigo, r.id]));
        const { rows: [admin] } = await client.query("SELECT id FROM usuarios WHERE rol = 'administrador' AND activo ORDER BY id LIMIT 1");
        const usuarioId = admin ? admin.id : null;

        const vistos = new Set();
        for (const f of filas) {
            const encontrados = porClave.get(clave(f.nombre)) || [];
            if (encontrados.length > 1) throw new Error(`"${f.nombre}" coincide con ${encontrados.length} productos del sistema: hay que resolverlo a mano`);
            const venceCelda = f.celda('O');
            const vence = venceCelda instanceof Date ? venceCelda.toISOString().slice(0, 10) : null;

            if (!encontrados.length) {
                resumen.nuevos.push(`${f.nombre} (stock ${f.stock})`);
                if (APLICAR) {
                    const categoriaNombre = categoriaDe(f.celda('F'));
                    let ingrediente = texto(f.celda('B'));
                    if (ingrediente.length < 2) ingrediente = 'No especificado';
                    await insertarProducto(client, {
                        codigo: await codigoNuevo(client, categoriaNombre), nombre: f.nombre, ingrediente, celda: f.celda,
                        envase: numero(f.celda('M')) > 0 ? numero(f.celda('M')) : 1, vence, stock: f.stock,
                        unidadId: uni[unidadDe(f.celda('D'))], categoriaId: cat[categoriaNombre], usuarioId, motivo
                    });
                }
                continue;
            }

            const p = encontrados[0];
            vistos.add(p.id);
            const diferencia = r3(f.stock - p.stock);
            if (Math.abs(diferencia) < 0.0005) { resumen.iguales++; continue; }
            resumen.ajustes.push({ nombre: p.nombre, antes: p.stock, despues: f.stock, diferencia });
            if (!APLICAR) continue;

            if (!p.tiene_stock) await client.query('INSERT INTO inventario_stock (producto_id, stock_total) VALUES ($1, 0)', [p.id]);
            await client.query('UPDATE inventario_stock SET stock_total = $1, ultima_actualizacion = CURRENT_TIMESTAMP WHERE producto_id = $2', [f.stock, p.id]);
            await client.query(`
                INSERT INTO movimientos_inventario (producto_id, tipo, cantidad, stock_anterior, stock_resultante,
                                                   motivo, documento_tipo, usuario_id)
                VALUES ($1, 'ajuste', $2, $3, $4, $5, 'INVENTARIO', $6)`,
                [p.id, diferencia, p.stock, f.stock, motivo, usuarioId]);
            if (diferencia > 0) {
                const envase = numero(f.celda('M')) > 0 ? numero(f.celda('M')) : (p.envase > 0 ? p.envase : 1);
                await client.query(`
                    INSERT INTO lotes_ingreso (producto_id, cantidad_unidades, capacidad_envase,
                                               fecha_vencimiento, ingresado_por_user, estado_contable)
                    VALUES ($1, $2, $3, $4, $5, 'PENDIENTE')`,
                    [p.id, diferencia / envase, envase, vence, usuarioId]);
            }
        }
        resumen.soloSistema = productos.filter(p => p.activo && !vistos.has(p.id) && !filas.some(f => clave(f.nombre) === clave(p.nombre)))
            .map(p => `${p.nombre} (stock ${p.stock})`);

        // El inventario general (equipos) no se toca: si algo cambió ahí, se deshace todo
        const despuesGeneral = await contarInventarioGeneral(client);
        if (antesGeneral !== despuesGeneral) throw new Error('Cambió el inventario general (equipos): se cancela todo el volcado');
    });

    const sube = resumen.ajustes.filter(a => a.diferencia > 0).length;
    console.log(`\n${APLICAR ? 'VOLCADO APLICADO' : 'SIMULACIÓN (sin --aplicar no se escribe nada)'} — solo inventario de agroquímicos`);
    console.log(`Archivo: ${ARCHIVO}`);
    console.log(`Corte del inventario físico: ${corteTxt} · ${filas.length} productos en el Excel`);
    console.log(`Sin cambios: ${resumen.iguales}`);
    console.log(`Ajustes de stock: ${resumen.ajustes.length} (${sube} suben, ${resumen.ajustes.length - sube} bajan)`);
    resumen.ajustes.forEach(a => console.log(`   ${a.nombre.padEnd(34)} ${String(a.antes).padStart(10)} → ${String(a.despues).padEnd(10)} (${a.diferencia > 0 ? '+' : ''}${a.diferencia})`));
    console.log(`Productos nuevos ${APLICAR ? 'creados' : 'a crear'}: ${resumen.nuevos.length}${resumen.nuevos.length ? '\n   ' + resumen.nuevos.join('\n   ') : ''}`);
    console.log(`En el sistema pero no en el Excel (no se tocan): ${resumen.soloSistema.length}${resumen.soloSistema.length ? '\n   ' + resumen.soloSistema.join('\n   ') : ''}`);
    console.log('Inventario general (equipos): sin cambios ✓');
}

main()
    .then(() => db.closePool())
    .catch(async (err) => {
        console.error('✗ Volcado cancelado, no se escribió nada:', err.message);
        await db.closePool();
        process.exit(1);
    });

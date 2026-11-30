/**
 * Carga el inventario general (equipos, herramientas, bienes) con sus fotos.
 *
 * Lee una carpeta con:
 *   datos.json   { fuente, fecha_inventario, items: [{ numero_origen, categoria, articulo, descripcion,
 *                  marca, modelo, numero_serie, estado, condicion, cantidad, unidad, ubicacion,
 *                  observaciones, foto }] }
 *   fotos/       una foto por ítem (la indicada en "foto")
 *
 * Copia las fotos a public/uploads/inventario-general (volumen persistente en Docker)
 * y crea cada ítem con su código RV-XXX-NNN por categoría, en el orden del N° del papel.
 * No duplica: si un N° del papel ya está cargado, lo salta.
 *
 * Uso:
 *   node --env-file=.env scripts/cargar-inventario-general.js              # simulación
 *   node --env-file=.env scripts/cargar-inventario-general.js --aplicar
 *   ... --raiz=/tmp/carga_sistema        (en Docker: copiar la carpeta con docker cp)
 * En Docker (Node 18): docker exec lasierra360-app node scripts/cargar-inventario-general.js --raiz=/tmp/carga_sistema --aplicar
 */
'use strict';

const fs = require('fs');
const path = require('path');
const db = require('../src/backend/config/database');

const args = process.argv.slice(2);
const APLICAR = args.includes('--aplicar');
const RAIZ = (args.find(a => a.startsWith('--raiz=')) || '').slice(7)
    || path.resolve(__dirname, '../_archivo/04_datos_campo/Rio_Verde_2026/inventario/carga_sistema');
const DIR_FOTOS = path.resolve(__dirname, '../public/uploads/inventario-general');
const URL_FOTOS = '/public/uploads/inventario-general';

async function main() {
    const archivo = path.join(RAIZ, 'datos.json');
    if (!fs.existsSync(archivo)) throw new Error('No existe ' + archivo);
    const { fuente, fecha_inventario, items } = JSON.parse(fs.readFileSync(archivo, 'utf8'));

    const cats = (await db.query('SELECT id, codigo, nombre FROM inv_gral_categorias')).rows;
    const porNombre = new Map(cats.map(c => [c.nombre.toLowerCase(), c]));
    const yaCargados = new Set((await db.query('SELECT numero_origen FROM inv_gral_items WHERE numero_origen IS NOT NULL')).rows.map(r => r.numero_origen));
    const usuario = (await db.query(`SELECT id, nombre_completo FROM usuarios WHERE rol = 'administrador' AND activo ORDER BY id LIMIT 1`)).rows[0] || null;

    const problemas = [];
    const plan = [];
    for (const it of items.slice().sort((a, b) => a.numero_origen - b.numero_origen)) {
        const cat = porNombre.get(String(it.categoria || '').toLowerCase());
        if (!cat) { problemas.push(`N° ${it.numero_origen}: categoría desconocida "${it.categoria}"`); continue; }
        if (!it.articulo) { problemas.push(`N° ${it.numero_origen}: sin artículo`); continue; }
        const foto = it.foto ? path.join(RAIZ, it.foto) : null;
        if (foto && !fs.existsSync(foto)) problemas.push(`N° ${it.numero_origen}: no está la foto ${it.foto}`);
        if (yaCargados.has(it.numero_origen)) continue;
        plan.push({ it, cat, foto: foto && fs.existsSync(foto) ? foto : null });
    }

    console.log(`\n${APLICAR ? 'CARGA' : 'SIMULACIÓN (sin --aplicar no se escribe nada)'} — inventario general`);
    console.log(`Fuente: ${fuente} · ${items.length} ítems en el archivo · ${yaCargados.size} ya cargados · ${plan.length} por cargar`);
    const porCat = {};
    plan.forEach(p => { porCat[p.cat.nombre] = (porCat[p.cat.nombre] || 0) + 1; });
    Object.entries(porCat).forEach(([k, v]) => console.log(`   ${k.padEnd(32)} ${v}`));
    console.log(`   Con foto: ${plan.filter(p => p.foto).length} · cantidad a confirmar: ${plan.filter(p => p.it.cantidad == null).map(p => 'N° ' + p.it.numero_origen).join(', ') || 'ninguno'}`);
    problemas.forEach(p => console.log('   ✗ ' + p));
    if (!APLICAR) return;
    if (problemas.length) throw new Error('No se cargó nada: corrija los problemas marcados con ✗');

    fs.mkdirSync(DIR_FOTOS, { recursive: true });
    const cliente = await db.getClient();
    try {
        await cliente.query('BEGIN');
        const siguiente = {};
        for (const c of cats) {
            const { rows: [u] } = await cliente.query(
                `SELECT COALESCE(MAX(substring(codigo FROM '(\\d+)$')::int), 0) AS ultimo FROM inv_gral_items WHERE codigo LIKE $1`, [`RV-${c.codigo}-%`]);
            siguiente[c.codigo] = u.ultimo;
        }
        for (const { it, cat, foto } of plan) {
            const codigo = `RV-${cat.codigo}-${String(++siguiente[cat.codigo]).padStart(3, '0')}`;
            const { rows: [nuevo] } = await cliente.query(`
                INSERT INTO inv_gral_items (codigo, numero_origen, categoria_id, articulo, descripcion, marca, modelo, numero_serie,
                    estado, condicion, cantidad, unidad, ubicacion, fecha_inventario, observaciones, creado_por)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING id`,
                [codigo, it.numero_origen, cat.id, it.articulo, it.descripcion || null, it.marca || null, it.modelo || null, it.numero_serie || null,
                 ['Nuevo', 'Usado', 'Nuevo / Usado'].includes(it.estado) ? it.estado : 'Usado', it.condicion || null,
                 it.cantidad == null ? null : it.cantidad, it.unidad || 'unidad', it.ubicacion || null, fecha_inventario || null,
                 it.observaciones || null, usuario ? usuario.id : null]);
            if (foto) {
                const nombre = `inv-origen-${String(it.numero_origen).padStart(3, '0')}${path.extname(foto).toLowerCase() || '.jpg'}`;
                fs.copyFileSync(foto, path.join(DIR_FOTOS, nombre));
                await cliente.query('INSERT INTO inv_gral_fotos (item_id, url, es_principal, subido_por) VALUES ($1, $2, TRUE, $3)',
                    [nuevo.id, `${URL_FOTOS}/${nombre}`, usuario ? usuario.id : null]);
            }
            await cliente.query('INSERT INTO inv_gral_movimientos (item_id, tipo, detalle, usuario, usuario_id) VALUES ($1, $2, $3, $4, $5)',
                [nuevo.id, 'alta', `Carga inicial desde "${fuente}" (N° ${it.numero_origen})`, 'Carga inicial', usuario ? usuario.id : null]);
        }
        await cliente.query('COMMIT');
        console.log(`\n✓ ${plan.length} ítems cargados con sus fotos`);
    } catch (e) {
        await cliente.query('ROLLBACK');
        throw e;
    } finally { cliente.release(); }
}

main()
    .then(() => db.closePool())
    .catch(async (err) => { console.error('\nError:', err.message); await db.closePool(); process.exit(1); });

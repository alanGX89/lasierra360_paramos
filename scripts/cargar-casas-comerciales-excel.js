/**
 * Carga, en el catálogo nuevo "casas_comerciales", las casas comerciales que
 * ya aparecen en la columna "Casa comercial" de un Excel de inventario de
 * agroquímicos (p. ej. "inventario agroquimicos enero 2026.xlsx").
 *
 * NO toca la tabla `productos` ni el inventario actual: solo registra el
 * catálogo de proveedores (nombre + variantes de escritura detectadas en la
 * planilla, para poder emparejar sus productos por lectura).
 *
 * Varias filas del Excel escriben la misma casa comercial con mayúsculas o
 * tipeo distinto (ej. "Tecnomyl"/"tecnomyl", "Coperagro"/"Coper Agro"); este
 * script las agrupa bajo un solo nombre canónico y guarda las demás como
 * "alias", para no duplicar la casa comercial en el catálogo.
 *
 * Uso:
 *   node scripts/cargar-casas-comerciales-excel.js "inventario agroquimicos enero 2026.xlsx"
 *   node scripts/cargar-casas-comerciales-excel.js "archivo.xlsx" --aplicar
 *
 * Sin --aplicar solo simula (muestra qué se crearía/actualizaría).
 * Es idempotente: si la casa ya existe (por nombre), actualiza sus alias en
 * vez de duplicarla.
 */
'use strict';

const path = require('path');
const XLSX = require('xlsx');
const db = require('../src/backend/config/database');

const ALIAS_A_CANONICO = {
    'tecnomyl': 'Tecnomyl',
    'comiagro': 'Comiagro',
    'agripac': 'Agripac',
    'agripcac': 'Agripac',
    'agropartners': 'Agropartners',
    'agropatners': 'Agropartners',
    'coperagro': 'Coperagro',
    'coper agro': 'Coperagro',
    'zentta': 'Zentta',
    'zenta': 'Zentta',
    'zentta bio': 'Zentta',
    'greenfield': 'Greenfield',
    'greenfeild': 'Greenfield'
};

function tituloCase(s) {
    return s.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

function nombreCanonico(crudo) {
    const limpio = String(crudo || '').trim().replace(/\s+/g, ' ');
    const clave = limpio.toLowerCase();
    return ALIAS_A_CANONICO[clave] || tituloCase(limpio);
}

async function main() {
    const argFile = process.argv[2];
    const aplicar = process.argv.includes('--aplicar');
    if (!argFile) {
        console.error('Uso: node scripts/cargar-casas-comerciales-excel.js <archivo.xlsx> [--aplicar]');
        process.exitCode = 1;
        return;
    }

    const rutaExcel = path.resolve(argFile);
    const wb = XLSX.readFile(rutaExcel);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

    // Fila de encabezado: busca la que tenga "Casa comercial"
    const idxHeader = rows.findIndex((r) => r.some((c) => String(c).trim().toLowerCase() === 'casa comercial'));
    if (idxHeader === -1) {
        console.error('No se encontró la columna "Casa comercial" en el Excel.');
        process.exitCode = 1;
        return;
    }
    const header = rows[idxHeader];
    const colCasa = header.findIndex((c) => String(c).trim().toLowerCase() === 'casa comercial');
    const colDesc = header.findIndex((c) => String(c).trim().toLowerCase().startsWith('descripci'));
    const colSeg = header.findIndex((c) => String(c).trim().toLowerCase().startsWith('segmento'));

    const grupos = new Map(); // nombreCanonico -> { aliases:Set, productos:[], segmentos:Set }
    for (const r of rows.slice(idxHeader + 1)) {
        const desc = String(r[colDesc] || '').trim();
        const crudo = String(r[colCasa] || '').trim();
        if (!desc) continue; // fila vacía
        if (!crudo) continue; // producto sin casa comercial declarada: no se registra una casa "vacía"

        const canonico = nombreCanonico(crudo);
        if (!grupos.has(canonico)) grupos.set(canonico, { aliases: new Set([canonico]), productos: [], segmentos: new Set() });
        const g = grupos.get(canonico);
        g.aliases.add(crudo.replace(/\s+/g, ' ').trim());
        g.productos.push(desc);
        if (colSeg !== -1 && r[colSeg]) g.segmentos.add(String(r[colSeg]).trim());
    }

    console.log(`Encontradas ${grupos.size} casas comerciales distintas (tras normalizar variantes de escritura).\n`);

    let creadas = 0, actualizadas = 0;
    for (const [nombre, g] of grupos) {
        const aliasOtros = [...g.aliases].filter((a) => a !== nombre);
        const observaciones = `Detectada en "${path.basename(rutaExcel)}" con ${g.productos.length} producto(s)` +
            (g.segmentos.size ? ` (${[...g.segmentos].join(', ')})` : '') + '.';

        console.log(`- ${nombre}${aliasOtros.length ? '  [alias: ' + aliasOtros.join(' | ') + ']' : ''}  (${g.productos.length} productos)`);

        if (!aplicar) continue;

        const existente = await db.query('SELECT id, alias FROM casas_comerciales WHERE nombre = $1', [nombre]);
        if (existente.rows[0]) {
            const aliasFinal = Array.from(new Set([...(existente.rows[0].alias || []), ...g.aliases])).filter((a) => a !== nombre);
            await db.query(
                `UPDATE casas_comerciales SET alias = $1, updated_at = NOW() WHERE id = $2`,
                [aliasFinal, existente.rows[0].id]);
            actualizadas++;
        } else {
            await db.query(
                `INSERT INTO casas_comerciales (nombre, alias, observaciones, origen)
                 VALUES ($1, $2, $3, 'excel')`,
                [nombre, aliasOtros, observaciones]);
            creadas++;
        }
    }

    if (!aplicar) {
        console.log('\n(Simulación: no se escribió nada. Volvé a ejecutar con --aplicar para guardarlo.)');
    } else {
        console.log(`\nListo: ${creadas} casas comerciales creadas, ${actualizadas} actualizadas.`);
    }
}

main()
    .catch((e) => { console.error('Error:', e); process.exitCode = 1; })
    .finally(() => db.closePool());

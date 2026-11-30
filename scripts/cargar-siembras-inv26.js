/**
 * Carga inicial de las siembras de la campaña INV-26 (Control de Siembra, RV.FPRO.03.1).
 *
 *   node --env-file=.env scripts/cargar-siembras-inv26.js [--control archivo.xlsx] [--ha archivo.xlsx] [--aplicar]
 *
 * Fuentes:
 *   --control  Control de Siembra y Cosecha INV-26: lote + variedad por fila (las hectáreas vienen vacías)
 *              (por defecto: EN REV. ISO 9001/CAMPAÑAS/CAMPAÑA INV.2026/2. Cosecha/RV.FPRO.01.2 Control de Siembra y Cosecha Inv.26.xlsx)
 *   --ha       Hoja "Ha Siembra" del Excel de costos de contabilidad: hectáreas sembradas por lote
 *              (por defecto: solicitud_prioridad/lo que me paso danielel contador/costos_por_lote_Septiembre_actualizado.xlsx)
 *
 * Cómo arma cada siembra:
 *   · Lote del Excel = lote del mapa. Si en el mapa está partido en piezas ("A1N 1", "A1N 2") y el
 *     control repite el lote tantas veces como piezas, cada fila va a una pieza en orden.
 *     Si el lote tiene una sola variedad, va a todas sus piezas.
 *   · Hectáreas: las de contabilidad; en lotes partidos se reparten según el área de cada pieza en el mapa.
 *     Si un mismo lote del mapa tiene dos variedades, las ha quedan vacías ("falta repartir").
 *   · Sin fechas (el Excel no las trae) y con el motivo "carga inicial" porque se sembró antes de
 *     usar Preparación del Área en el sistema.
 *
 * Simula por defecto: muestra todo lo que haría y avisa lo dudoso. Con --aplicar escribe todo en una
 * sola transacción. No toca siembras que ya existan (mismo lote, cultivo y variedad).
 */
'use strict';

const path = require('path');
const XLSX = require('xlsx');
const db = require('../src/backend/config/database');

const RAIZ = path.join(__dirname, '..');
const arg = (n, def) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : def; };
const APLICAR = process.argv.includes('--aplicar');
const CONTROL = arg('--control', path.join(RAIZ, 'EN REV. ISO 9001/CAMPAÑAS/CAMPAÑA INV.2026/2. Cosecha/RV.FPRO.01.2 Control de Siembra y Cosecha Inv.26.xlsx'));
const HA = arg('--ha', path.join(RAIZ, 'solicitud_prioridad/lo que me paso danielel contador/costos_por_lote_Septiembre_actualizado.xlsx'));
const CAMPANIA = arg('--campania', 'INV-26');
const CULTIVO = 'Soya';
const MOTIVO = 'Carga inicial de la campaña INV-26: sembrada antes de registrar la preparación del área en el sistema.';

/** "RV A-01P" / "A01P" / "a1p" → "A1P" */
const clave = (s) => String(s || '').toUpperCase().replace(/^RV\s*/, '').replace(/[\s-]/g, '').replace(/^([A-Z]+)0+(\d)/, '$1$2');
const n2 = (v) => Math.round(Number(v || 0) * 100) / 100;

function leerControl() {
    const w = XLSX.readFile(CONTROL);
    const filas = XLSX.utils.sheet_to_json(w.Sheets[w.SheetNames[0]], { header: 1, defval: null });
    const cab = filas.findIndex(f => f && f.some(c => String(c || '').trim().toLowerCase() === 'lotes'));
    if (cab < 0) throw new Error('No se encontró la columna "Lotes" en el control');
    const iLote = filas[cab].findIndex(c => String(c || '').trim().toLowerCase() === 'lotes');
    const iVar = filas[cab].findIndex(c => String(c || '').trim().toLowerCase() === 'variedad');
    const out = [];
    for (const f of filas.slice(cab + 1)) {
        const lote = f && f[iLote] ? String(f[iLote]).trim() : '';
        const variedad = f && f[iVar] ? String(f[iVar]).trim().toUpperCase() : '';
        if (lote && variedad) out.push({ lote, variedad });
    }
    return out;
}

function leerHa() {
    const w = XLSX.readFile(HA);
    const hoja = w.Sheets['Ha Siembra'];
    if (!hoja) throw new Error('El Excel de hectáreas no tiene la hoja "Ha Siembra"');
    const ha = new Map();
    for (const f of XLSX.utils.sheet_to_json(hoja, { header: 1, defval: null }).slice(2)) {
        if (!f || !f[1] || f[2] === null || isNaN(Number(f[2])) || /total/i.test(String(f[0] || '') + String(f[1]))) continue;
        ha.set(clave(f[1]), (ha.get(clave(f[1])) || 0) + Number(f[2]));
    }
    return ha;
}

(async () => {
    console.log(`${APLICAR ? 'APLICANDO' : 'SIMULACIÓN (no escribe nada; agregue --aplicar)'} · campaña ${CAMPANIA}`);
    console.log('Control:', path.basename(CONTROL)); console.log('Hectáreas:', path.basename(HA));
    const control = leerControl(), haCont = leerHa();
    const camp = (await db.query('SELECT id FROM campanias WHERE codigo = $1', [CAMPANIA])).rows[0];
    if (!camp) throw new Error(`No existe la campaña ${CAMPANIA}`);
    const lotesMapa = (await db.query(`SELECT id, nombre, area_ha FROM lotes_mapa WHERE activo`)).rows;

    // Filas del control agrupadas por lote, en su orden
    const porLote = new Map();
    for (const r of control) { const k = clave(r.lote); if (!porLote.has(k)) porLote.set(k, { lote: r.lote, variedades: [] }); porLote.get(k).variedades.push(r.variedad); }

    const plan = [], avisos = [], sinMapa = [];
    for (const [k, g] of porLote) {
        const exacto = lotesMapa.find(l => clave(l.nombre) === k);
        const piezas = lotesMapa.filter(l => new RegExp(`^${k}\\d+$`).test(clave(l.nombre)) && /\s\d+$/.test(l.nombre))
            .sort((a, b) => parseInt(a.nombre.split(/\s+/).pop(), 10) - parseInt(b.nombre.split(/\s+/).pop(), 10));
        const destino = exacto ? [exacto] : piezas;
        if (!destino.length) { sinMapa.push(g.lote); continue; }
        const haLote = haCont.get(k);
        const areaMapa = destino.reduce((t, l) => t + Number(l.area_ha || 0), 0);
        const haDe = (pieza) => (haLote === undefined ? n2(pieza.area_ha) : n2(haLote * Number(pieza.area_ha || 0) / (areaMapa || 1)));
        const distintas = [...new Set(g.variedades)];
        if (destino.length === 1) {
            if (distintas.length === 1) plan.push({ lote: destino[0], variedad: distintas[0], ha: haLote === undefined ? n2(destino[0].area_ha) : n2(haLote), nota: haLote === undefined ? 'ha del mapa (no está en contabilidad)' : '' });
            else {
                // Ni las ha sembradas ni las habilitadas se reparten a ciegas: quedan vacías hasta que campo diga cuánto lleva cada variedad
                for (const v of distintas) plan.push({ lote: destino[0], variedad: v, ha: null, habilitada: null, nota: `falta repartir las ${n2(haLote ?? destino[0].area_ha)} ha del lote entre ${distintas.join(' y ')}` });
                avisos.push(`${g.lote}: ${distintas.join(' + ')} en un mismo lote del mapa → ha vacías, hay que repartirlas`);
            }
        } else if (distintas.length === 1) {
            for (const p of destino) plan.push({ lote: p, variedad: distintas[0], ha: haDe(p), nota: 'ha repartidas por el área del mapa' });
        } else if (g.variedades.length === destino.length) {
            destino.forEach((p, i) => plan.push({ lote: p, variedad: g.variedades[i], ha: haDe(p), nota: 'variedad asignada por el orden de las filas: verificar' }));
            avisos.push(`${g.lote}: ${destino.map((p, i) => `${p.nombre} → ${g.variedades[i]}`).join(', ')} (por el orden de las filas: verificar en campo)`);
        } else {
            avisos.push(`${g.lote}: ${g.variedades.length} filas (${g.variedades.join(', ')}) y ${destino.length} piezas en el mapa → NO se carga, revisar a mano`);
        }
    }
    // Una siembra por lote del mapa + variedad (si el control repite la fila, se junta)
    const unicas = new Map();
    for (const p of plan) {
        const k2 = p.lote.id + '|' + p.variedad;
        if (unicas.has(k2)) { const u = unicas.get(k2); if (u.ha !== null && p.ha !== null) u.ha = n2(u.ha + p.ha); continue; }
        unicas.set(k2, { ...p });
    }
    const siembras = [...unicas.values()].sort((a, b) => a.lote.nombre.localeCompare(b.lote.nombre, 'es', { numeric: true }));
    const enControl = new Set(porLote.keys());
    const soloContab = [...haCont.keys()].filter(k => !enControl.has(k));

    console.log(`\nFilas del control: ${control.length} · lotes: ${porLote.size} · siembras a crear: ${siembras.length}`);
    console.log('Lote del mapa'.padEnd(14), 'Variedad'.padEnd(10), 'Ha'.padStart(8), ' Nota');
    for (const s of siembras) console.log(s.lote.nombre.padEnd(14), s.variedad.padEnd(10), (s.ha === null ? '—' : s.ha.toFixed(2)).padStart(8), ' ' + (s.nota || ''));
    const total = n2(siembras.reduce((t, s) => t + (s.ha || 0), 0));
    const totalCont = n2([...haCont.values()].reduce((t, v) => t + v, 0));
    const porVar = {};
    for (const s of siembras) porVar[s.variedad] = n2((porVar[s.variedad] || 0) + (s.ha || 0));
    console.log(`\nHa con valor: ${total} · total de contabilidad: ${totalCont} · por variedad: ${Object.entries(porVar).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
    if (avisos.length) { console.log('\nREVISAR:'); avisos.forEach(a => console.log('  · ' + a)); }
    if (sinMapa.length) console.log('\nEn el control pero no en el mapa (no se cargan):', sinMapa.join(', '));
    if (soloContab.length) console.log('En contabilidad pero no en el control:', soloContab.join(', '));

    if (!APLICAR) { console.log('\nNada se escribió. Para cargar: agregue --aplicar'); return; }
    const client = await db.getClient();
    let creadas = 0, existian = 0, variedadesNuevas = 0;
    try {
        await client.query('BEGIN');
        for (const v of [...new Set(siembras.map(s => s.variedad))]) {
            const r = await client.query(`INSERT INTO variedades (cultivo, nombre, ciclo_dias) VALUES ($1, $2, 120) ON CONFLICT DO NOTHING`, [CULTIVO, v]);
            variedadesNuevas += r.rowCount;
        }
        for (const s of siembras) {
            const ya = (await client.query(`SELECT id FROM siembras WHERE lote_id = $1 AND campania_id = $2 AND upper(cultivo) = upper($3) AND upper(coalesce(variedad, '')) = upper($4)`,
                [s.lote.id, camp.id, CULTIVO, s.variedad])).rows[0];
            if (ya) { existian++; continue; }
            await client.query(
                `INSERT INTO siembras (lote_id, campania_id, cultivo, variedad, area_ha, area_habilitada, estado, sin_liberacion_motivo, origen, observaciones)
                 VALUES ($1, $2, $3, $4, $5, $6, 'sembrado', $7, 'carga INV-26', $8)`,
                [s.lote.id, camp.id, CULTIVO, s.variedad, s.ha, s.habilitada ?? s.ha, MOTIVO, s.nota || null]);
            creadas++;
        }
        await client.query('COMMIT');
        console.log(`\nListo: ${creadas} siembra(s) creada(s), ${existian} ya existían, ${variedadesNuevas} variedad(es) nueva(s) (ciclo 120 días: confirmar en "Variedades").`);
    } catch (e) {
        await client.query('ROLLBACK');
        throw e;
    } finally { client.release(); }
})().catch(e => { console.error('ERROR:', e.message); process.exitCode = 1; }).finally(() => db.closePool());

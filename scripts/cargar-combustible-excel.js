/**
 * Carga el historial del Excel "Balance de combustible y lubricantes" (hojas
 * "diesel" y "gasolina") al módulo Combustible: el saldo anterior, los ingresos,
 * cada vale de salida y las máquinas que aparecen en las observaciones.
 *
 * Cómo lee el Excel:
 *   - Bloque INGRESOS (encabezado con "HOJA DE RUTA") y bloque EGRESOS (con "VALE N°"),
 *     hasta la fila "TOTAL…". Los litros son la suma de las columnas de días (D1…).
 *   - "Saldo anterior" → un ajuste con ese saldo, el último día del mes anterior.
 *   - Las máquinas salen de las observaciones de cada vale: "Tractor valtra con rastra"
 *     → máquina "Tractor Valtra", labor "con rastra". Se corrigen errores conocidos
 *     (jhon → John, casse → Case). Lo que no es una máquina ("lavando pernos…")
 *     queda solo como observación.
 *
 *   - No duplica. Si ese mes ya se cargó, agrega solo lo nuevo: los vales cuyo número
 *     todavía no está en el sistema y los ingresos que no coinciden (fecha, litros y
 *     hoja de ruta). Lo que ya estaba no se toca; si un vale cambió de litros, lo avisa.
 *   - La placa que traiga un vale (columna PLACA) queda en sus observaciones.
 *   - Vales anulados: una fila de egreso que dice "ANULADO" y no tiene litros se registra
 *     como vale anulado (migración 039). Los números que no aparecen ni en el Excel ni
 *     en el sistema se avisan, para marcarlos como anulados en la pantalla.
 *   - Todo en una transacción. Sin --aplicar solo muestra lo que haría.
 *   - No toca ninguna otra tabla (ni inventario ni mapas).
 *
 * Uso local (desde la raíz):
 *   node --env-file=.env scripts/cargar-combustible-excel.js "balance y combustible mes de octubre (1).xlsx"
 *   ... --aplicar
 * En producción (Docker; el Excel no viaja en la imagen):
 *   docker cp balance.xlsx lasierra360-app:/tmp/balance.xlsx
 *   docker exec lasierra360-app node scripts/cargar-combustible-excel.js /tmp/balance.xlsx
 *   docker exec lasierra360-app node scripts/cargar-combustible-excel.js /tmp/balance.xlsx --aplicar
 */
'use strict';

const fs = require('fs');
const XLSX = require('xlsx');
const db = require('../src/backend/config/database');

const args = process.argv.slice(2);
const APLICAR = args.includes('--aplicar');
const ARCHIVO = args.find(a => /\.xlsx$/i.test(a) && !a.startsWith('--'));
const HOJAS = { diesel: /di[eé]sel/i, gasolina: /gasolina/i };
const USUARIO = 'carga desde Excel';
let TABLA_ANULADOS = false;   // migración 039 (vales anulados) aplicada

const texto = (v) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim());
// Mayúscula inicial en cada palabra, menos en las cortas ("Motobomba del Tanque de Agua")
const PALABRAS_CORTAS = /^\s?(de|del|la|el|los|las|y|para|con|en|a)$/;
const capital = (t) => texto(t).toLowerCase().replace(/(^|\s)\S+/g, (p, e, i) => (i > 0 && PALABRAS_CORTAS.test(p) ? p : p.replace(/\S/, l => l.toUpperCase())));
const sinAcento = (v) => texto(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const n2 = (v) => Math.round(Number(v || 0) * 100) / 100;
/** Fecha del Excel (Date local) → "AAAA-MM-DD" */
const iso = (d) => (d instanceof Date && !isNaN(d) ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null);

// Errores de escritura que se repiten en el Excel
const CORRECCIONES = [[/\bjhon\b/gi, 'John'], [/\bcasse\b/gi, 'Case'], [/\bdeere\b/gi, 'Deere'], [/\bxr\b/gi, 'XR'], [/\bstara\b/gi, 'Stara']];
const TIPOS = [['tractor', 'tractor'], ['fumigadora', 'fumigadora'], ['cosechadora', 'cosechadora'], ['skidder', 'skidder'],
    ['camioneta', 'camioneta'], ['camion', 'camion'], ['moto bomba', 'motobomba'], ['motobomba', 'motobomba'], ['moto', 'moto'], ['generador', 'generador']];
const MEDIDOR = { tractor: 'horometro', fumigadora: 'horometro', cosechadora: 'horometro', skidder: 'horometro', camioneta: 'odometro', camion: 'odometro', moto: 'odometro' };

/** "Tractor valtra con rastra" → { nombre: 'Tractor Valtra', labor: 'con rastra', tipo, placa, propietario } */
function equipoDe(obs) {
    let t = texto(obs);
    if (!t) return null;
    const plano = sinAcento(t);
    // Lo que describe una tarea y no una máquina
    if (/^(lavando|limpiando|limpieza|para |uso |prueba|(diesel|gasolina) (en|para) )/.test(plano)) return null;
    const tipo = (TIPOS.find(([p]) => plano.startsWith(p)) || [null, 'otro'])[1];
    if (tipo === 'otro' && t.split(' ').length > 4) return null;
    let labor = null, propietario = null, placa = null;
    const con = / con (.+)$/i.exec(t);
    if (con) { labor = 'con ' + con[1].trim(); t = t.slice(0, con.index); }
    const de = /^(cosechadora .+?) de (.+)$/i.exec(t);
    if (de) { t = de[1]; propietario = capital(de[2]); }
    const p = /\b(\d{3,4})\s*-?\s*([a-z]{3})\b/i.exec(t);
    if (p) placa = `${p[1]}-${p[2].toUpperCase()}`;
    let nombre = capital(t);
    for (const [re, bien] of CORRECCIONES) nombre = nombre.replace(re, bien);
    if (placa) nombre = nombre.replace(/\b(\d{3,4})\s*-?\s*([a-z]{3})\b/i, placa);
    return { nombre, labor, tipo, placa, propietario, medidor: MEDIDOR[tipo] || null };
}

/** Lee una hoja: saldo anterior, ingresos y egresos */
function leerHoja(hoja) {
    const filas = XLSX.utils.sheet_to_json(hoja, { header: 1, defval: null, raw: true });
    const res = { saldoAnterior: null, ingresos: [], egresos: [], anulados: [], avisos: [] };
    let bloque = null, colDias = null, ultimaFecha = null;
    for (let i = 0; i < filas.length; i++) {
        const f = filas[i];
        const a = sinAcento(f[0]);
        if (a === 'placa') {
            const tercera = sinAcento(f[2]);
            bloque = tercera.includes('hoja') ? 'ingresos' : tercera.includes('vale') ? 'egresos' : null;
            // Columnas de días: de la 6ª hasta la anterior a "LTS"
            const fin = f.findIndex(v => sinAcento(v) === 'lts');
            colDias = [5, fin > 5 ? fin : f.length - 1];
            continue;
        }
        if (!bloque) continue;
        if (a.startsWith('total')) { bloque = null; continue; }
        if (sinAcento(f[4]) === 'saldo anterior') {
            res.saldoAnterior = n2(f.slice(colDias[0], colDias[1]).reduce((s, v) => s + (typeof v === 'number' ? v : 0), 0));
            continue;
        }
        const litros = n2(f.slice(colDias[0], colDias[1]).reduce((s, v) => s + (typeof v === 'number' ? v : 0), 0)) ||
            (typeof f[colDias[1]] === 'number' ? n2(f[colDias[1]]) : 0);
        const fecha = iso(f[1]);
        // Vale anulado: la fila dice "ANULADO" y no tiene litros (sin fecha, toma la del vale anterior)
        if (bloque === 'egresos' && !(litros > 0) && /anulad/.test(sinAcento(f.slice(0, 5).join(' ')))) {
            const vale = parseInt(String(f[2]).replace(/[^\d]/g, ''), 10);
            if (vale > 0 && (fecha || ultimaFecha)) {
                res.anulados.push({ fila: i + 1, vale, fecha: fecha || ultimaFecha, motivo: texto(f[4]) || texto(f[3]) || 'Anulado según el Excel del balance' });
            } else {
                res.avisos.push(`fila ${i + 1}: vale anulado sin número o sin fecha, no se carga`);
            }
            continue;
        }
        if (fecha) ultimaFecha = fecha;
        if (!fecha && !litros) continue;   // fila vacía
        if (!fecha || !(litros > 0)) { res.avisos.push(`fila ${i + 1}: sin fecha o sin litros, no se carga (${texto(f.join(' '))})`); continue; }
        if (bloque === 'ingresos') {
            res.ingresos.push({ fila: i + 1, fecha, litros, documento: texto(f[2]) || null, proveedor: texto(f[3]) || 'Sin indicar', observaciones: texto(f[4]) || null, placa: texto(f[0]) || null });
        } else {
            const vale = parseInt(String(f[2]).replace(/[^\d]/g, ''), 10);
            if (!(vale > 0)) { res.avisos.push(`fila ${i + 1}: vale sin número, no se carga`); continue; }
            // "977 STS" → "977-STS"; si viene solo el número (5670) queda tal cual
            const placa = texto(f[0]).toUpperCase().replace(/^(\d{3,4})\s*-?\s*([A-Z]{3})$/, '$1-$2') || null;
            res.egresos.push({ fila: i + 1, fecha, litros, vale, entregado_a: capital(f[3]) || 'Sin indicar', obs: texto(f[4]), placa });
        }
    }
    return res;
}

async function main() {
    if (!ARCHIVO) throw new Error('Indique el Excel. Ej.: node scripts/cargar-combustible-excel.js "balance y combustible mes de octubre (1).xlsx"');
    if (!fs.existsSync(ARCHIVO)) throw new Error('No existe ' + ARCHIVO);
    const wb = XLSX.readFile(ARCHIVO, { cellDates: true });

    TABLA_ANULADOS = !!(await db.query(`SELECT to_regclass('public.combustible_vales_anulados') AS t`)).rows[0].t;
    const equiposExistentes = new Map((await db.query(`SELECT id, nombre, combustible FROM combustible_equipos`)).rows.map(e => [e.nombre.toUpperCase(), e]));
    const plan = [];
    for (const [c, re] of Object.entries(HOJAS)) {
        // La pestaña suele llamarse "diesel"/"gasolina"; si no (p.ej. "Hoja1"), se busca
        // por el título que trae escrito arriba de la hoja ("DIESEL", "GASOLINA").
        let nombreHoja = wb.SheetNames.find(n => re.test(n));
        if (!nombreHoja) {
            nombreHoja = wb.SheetNames.find(n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: false })
                .slice(0, 10).some(f => re.test(texto(f.join(' ')))));
        }
        if (!nombreHoja) continue;
        const h = leerHoja(wb.Sheets[nombreHoja]);
        const fechas = [...h.ingresos, ...h.egresos].map(m => m.fecha).sort();
        if (!fechas.length) continue;
        const mes = fechas[0].slice(0, 7);
        const ya = (await db.query(`SELECT count(*)::int AS n FROM combustible_movimientos WHERE combustible = $1 AND origen = 'excel' AND to_char(fecha, 'YYYY-MM') = $2`, [c, mes])).rows[0].n;
        // Vales repetidos dentro del Excel o ya cargados en el sistema
        const vistos = new Map();
        for (const e of h.egresos) {
            if (vistos.has(e.vale)) h.avisos.push(`vale ${e.vale} repetido (filas ${vistos.get(e.vale)} y ${e.fila}): se carga solo el primero`);
            else vistos.set(e.vale, e.fila);
        }
        h.egresos = h.egresos.filter((e, i, arr) => arr.findIndex(x => x.vale === e.vale) === i);
        const enSistema = (await db.query(`SELECT numero_vale FROM combustible_movimientos WHERE combustible = $1 AND tipo = 'egreso' AND NOT anulado AND numero_vale = ANY($2)`,
            [c, h.egresos.map(e => e.vale)])).rows.map(r => r.numero_vale);
        if (enSistema.length && !ya) throw new Error(`${c}: los vales ${enSistema.join(', ')} ya están registrados en el sistema. Revise antes de cargar.`);
        // Vales con un dígito de más (10124 entre 1023 y 1025 → 1024): se corrigen; otros muy lejos de sus vecinos solo se avisan
        h.egresos.forEach((e, i) => {
            const ant = h.egresos[i - 1], sig = h.egresos[i + 1];
            if (!ant || !sig || Math.abs(ant.vale - e.vale) <= 500 || Math.abs(sig.vale - e.vale) <= 500) return;
            const esperado = ant.vale + 1;
            const s = String(e.vale);
            const sinUnDigito = [...s].map((_, k) => Number(s.slice(0, k) + s.slice(k + 1)));
            if (sig.vale === esperado + 1 && sinUnDigito.includes(esperado)) {
                h.avisos.push(`vale ${e.vale} (fila ${e.fila}) tenía un dígito de más: se carga como ${esperado}`);
                e.vale = esperado;
            } else {
                h.avisos.push(`vale ${e.vale} (fila ${e.fila}) parece mal escrito: los vecinos son ${ant.vale} y ${sig.vale}`);
            }
        });
        for (const e of h.egresos) e.equipo = equipoDe(e.obs);

        // Vales anulados: los del Excel que el sistema aún no tiene, y aviso de los números que no aparecen en ningún lado
        const anuladosSistema = TABLA_ANULADOS
            ? new Set((await db.query(`SELECT numero_vale FROM combustible_vales_anulados WHERE combustible = $1 AND NOT quitado`, [c])).rows.map(r => Number(r.numero_vale)))
            : new Set();
        const conLitros = new Set(h.egresos.map(e => e.vale));
        h.anulados = h.anulados.filter(a => {
            if (conLitros.has(a.vale)) { h.avisos.push(`vale ${a.vale} figura anulado (fila ${a.fila}) y también con litros: no se marca como anulado`); return false; }
            return !anuladosSistema.has(a.vale);
        });
        if (h.anulados.length && !TABLA_ANULADOS) h.avisos.push('el Excel trae vales anulados, pero la base todavía no tiene la migración 039: despliegue la versión nueva antes de cargar');
        const valesSistemaTodos = new Set((await db.query(
            `SELECT numero_vale FROM combustible_movimientos WHERE combustible = $1 AND tipo = 'egreso' AND NOT anulado`, [c])).rows.map(r => Number(r.numero_vale)));
        const numeracion = [...new Set([...conLitros, ...h.anulados.map(a => a.vale)])].sort((a, b) => a - b);
        for (let k = 1; k < numeracion.length; k++) {
            const salto = numeracion[k] - numeracion[k - 1];
            if (salto <= 1 || salto > 20) continue;   // salto grande: talonario nuevo
            for (let v = numeracion[k - 1] + 1; v < numeracion[k]; v++) {
                if (anuladosSistema.has(v)) h.avisos.push(`vale ${v}: no está en el Excel, ya figura como anulado en el sistema`);
                else if (!valesSistemaTodos.has(v)) h.avisos.push(`vale ${v} no está en el Excel ni en el sistema. Si se anuló, márquelo en Combustible → "Vale anulado" (o escriba ANULADO en su fila del Excel)`);
            }
        }
        // Saldo según todo el Excel (antes de quitar lo que ya está cargado)
        const saldoExcel = n2((h.saldoAnterior || 0) + h.ingresos.reduce((s, m) => s + m.litros, 0) - h.egresos.reduce((s, m) => s + m.litros, 0));
        const totalExcel = { ingresos: h.ingresos.length, vales: h.egresos.length };
        if (ya) {
            // Mes ya cargado: quedan solo los movimientos que el sistema todavía no tiene
            const valesSistema = new Map((await db.query(
                `SELECT numero_vale, litros FROM combustible_movimientos WHERE combustible = $1 AND tipo = 'egreso' AND NOT anulado`, [c])).rows
                .map(r => [Number(r.numero_vale), n2(r.litros)]));
            const ingresosSistema = (await db.query(
                `SELECT to_char(fecha, 'YYYY-MM-DD') AS f, litros, COALESCE(documento, '') AS d, proveedor, origen FROM combustible_movimientos WHERE combustible = $1 AND tipo = 'ingreso' AND NOT anulado`, [c])).rows
                .map(r => ({ ...r, litros: n2(r.litros) }));
            // Un ingreso ya está si coincide fecha y litros, o si tiene la misma hoja de ruta y litros
            // aunque se haya registrado a mano con otra fecha (la HR 31 entró el 24/10 en el Excel y el 25/10 en el sistema)
            const ingresoEnSistema = (m) => ingresosSistema.find(r => r.litros === m.litros &&
                ((r.f === m.fecha && r.d === (m.documento || '')) ||
                 (m.documento && r.d.trim().toUpperCase() === m.documento.trim().toUpperCase() && Math.abs(Date.parse(r.f) - Date.parse(m.fecha)) <= 7 * 86400000)));
            for (const m of h.ingresos) {
                const r = ingresoEnSistema(m);
                if (r && r.f !== m.fecha) h.avisos.push(`ingreso HR ${m.documento} (${m.litros} L): ya está en el sistema con fecha ${r.f.split('-').reverse().join('/')} (${r.proveedor}); no se carga de nuevo`);
            }
            for (const e of h.egresos) {
                if (valesSistema.has(e.vale) && valesSistema.get(e.vale) !== e.litros) {
                    h.avisos.push(`vale ${e.vale}: en el sistema tiene ${valesSistema.get(e.vale)} L y en el Excel ${e.litros} L. No se cambia: corríjalo en el sistema si corresponde (anular y registrar de nuevo).`);
                }
            }
            h.egresos = h.egresos.filter(e => !valesSistema.has(e.vale));
            h.ingresos = h.ingresos.filter(m => !ingresoEnSistema(m));
            h.saldoAnterior = null;   // ya se cargó la primera vez
        }
        const saldoSistema = n2((await db.query(
            `SELECT COALESCE(SUM(CASE tipo WHEN 'egreso' THEN -litros ELSE litros END), 0) AS s FROM combustible_movimientos WHERE combustible = $1 AND NOT anulado`, [c])).rows[0].s);
        plan.push({ c, hoja: nombreHoja, mes, ya, saldoExcel, saldoSistema, totalExcel, ...h });
    }
    if (!plan.length) throw new Error('No encontré las hojas "diesel" ni "gasolina" con movimientos');

    // Máquinas nuevas (una por nombre y combustible)
    const nuevos = new Map();
    for (const p of plan) for (const e of p.egresos) {
        if (!e.equipo) continue;
        let clave = e.equipo.nombre.toUpperCase();
        const existente = equiposExistentes.get(clave);
        if (existente && existente.combustible !== p.c) { e.equipo.nombre += p.c === 'gasolina' ? ' (gasolina)' : ' (diésel)'; clave = e.equipo.nombre.toUpperCase(); }
        if (!equiposExistentes.has(clave) && !nuevos.has(clave)) nuevos.set(clave, { ...e.equipo, combustible: p.c });
        else if (nuevos.has(clave) && nuevos.get(clave).combustible !== p.c) { e.equipo.nombre += ' (' + p.c + ')'; nuevos.set(e.equipo.nombre.toUpperCase(), { ...e.equipo, combustible: p.c }); }
    }

    // ── Informe ──
    console.log(`\n${APLICAR ? 'CARGA DEL HISTORIAL DE COMBUSTIBLE' : 'SIMULACIÓN (sin --aplicar no se escribe nada)'} — ${ARCHIVO}`);
    for (const p of plan) {
        const ing = n2(p.ingresos.reduce((s, m) => s + m.litros, 0));
        const egr = n2(p.egresos.reduce((s, m) => s + m.litros, 0));
        if (p.ya) {
            const nada = !p.ingresos.length && !p.egresos.length && !p.anulados.length;
            console.log(`\n  ${p.c.toUpperCase()} (hoja "${p.hoja}", ${p.mes})  → ya cargado (${p.ya} movimientos): ${nada ? 'no hay nada nuevo' : 'se agrega solo lo nuevo'}`);
            console.log(`    En el Excel: ${p.totalExcel.ingresos} ingreso(s) y ${p.totalExcel.vales} vale(s) · saldo según el Excel ${p.saldoExcel} L`);
            if (!nada) console.log(`    Nuevos: ${p.ingresos.length} ingreso(s) (${ing} L) · ${p.egresos.length} vale(s) (${egr} L)`);
            p.ingresos.forEach(m => console.log(`      + ingreso ${m.fecha.split('-').reverse().join('/')} · ${m.litros} L · ${m.proveedor}${m.documento ? ' · HR ' + m.documento : ''}`));
            p.egresos.forEach(m => console.log(`      - vale ${m.vale} · ${m.fecha.split('-').reverse().join('/')} · ${m.litros} L · ${m.equipo ? m.equipo.nombre : m.obs} · ${m.entregado_a}${m.placa ? ' · placa ' + m.placa : ''}`));
        } else {
            console.log(`\n  ${p.c.toUpperCase()} (hoja "${p.hoja}", ${p.mes})`);
            console.log(`    Saldo anterior ${p.saldoAnterior ?? 0} L · ingresos ${p.ingresos.length} (${ing} L) · vales ${p.egresos.length} (${egr} L)`);
            console.log(`    Saldo al cierre según los movimientos: ${p.saldoExcel} L`);
        }
        const vales = p.egresos.map(e => e.vale);
        if (vales.length && !p.ya) console.log(`    Vales: del ${Math.min(...vales)} al ${Math.max(...vales)}`);
        const sinEquipo = p.egresos.filter(e => !e.equipo);
        if (sinEquipo.length) console.log(`    Sin máquina (quedan como observación): ${[...new Set(sinEquipo.map(e => e.obs || '—'))].join(' | ')}`);
        // Saldo que quedará en el sistema después de cargar, comparado con el del Excel
        const despues = n2(p.saldoSistema + (p.saldoAnterior || 0) + ing - egr);
        if (despues === p.saldoExcel) console.log(`    Saldo después de cargar: ${despues} L = saldo del Excel ✓`);
        else console.log(`    ⚠ Saldo después de cargar: ${despues} L, pero el Excel dice ${p.saldoExcel} L (diferencia ${n2(despues - p.saldoExcel)} L). Revise antes de aplicar: puede haber un ingreso o vale duplicado o registrado a mano.`);
        p.anulados.forEach(a => console.log(`      × vale ${a.vale} · ${a.fecha.split('-').reverse().join('/')} · ANULADO · ${a.motivo}`));
        p.avisos.forEach(a => console.log('    aviso: ' + a));
    }
    if (nuevos.size) {
        console.log(`\n  Máquinas y vehículos nuevos (${nuevos.size}):`);
        for (const e of nuevos.values()) console.log(`    · ${e.nombre} — ${e.tipo}, ${e.combustible}${e.placa ? ', placa ' + e.placa : ''}${e.propietario ? ', de ' + e.propietario : ''}`);
    }
    if (!APLICAR) { console.log('\nPara cargar: agregue --aplicar'); return; }

    // ── Carga ──
    const client = await db.getClient();
    const creados = { equipos: 0, movimientos: 0, anulados: 0 };
    try {
        await client.query('BEGIN');
        const idEquipo = new Map([...equiposExistentes].map(([k, e]) => [k, e.id]));
        for (const [clave, e] of nuevos) {
            const id = (await client.query(
                `INSERT INTO combustible_equipos (nombre, tipo, combustible, placa, propietario, medidor, observaciones) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
                [e.nombre, e.tipo, e.combustible, e.placa, e.propietario, e.medidor, 'Creada al cargar el Excel del balance de combustible'])).rows[0].id;
            idEquipo.set(clave, id);
            creados.equipos++;
        }
        for (const p of plan) {
            if (p.saldoAnterior) {
                const diaAntes = new Date(Date.UTC(Number(p.mes.slice(0, 4)), Number(p.mes.slice(5, 7)) - 1, 0)).toISOString().slice(0, 10);
                await client.query(
                    `INSERT INTO combustible_movimientos (combustible, tipo, fecha, litros, observaciones, creado_por, origen) VALUES ($1,'ajuste',$2,$3,$4,$5,'excel')`,
                    [p.c, diaAntes, p.saldoAnterior, `Saldo anterior según el Excel del balance (${p.hoja})`, USUARIO]);
                creados.movimientos++;
            }
            for (const m of p.ingresos) {
                await client.query(
                    `INSERT INTO combustible_movimientos (combustible, tipo, fecha, litros, proveedor, documento, observaciones, creado_por, origen) VALUES ($1,'ingreso',$2,$3,$4,$5,$6,$7,'excel')`,
                    [p.c, m.fecha, m.litros, m.proveedor, m.documento, m.observaciones, USUARIO]);
                creados.movimientos++;
            }
            for (const m of p.egresos) {
                const equipoId = m.equipo ? idEquipo.get(m.equipo.nombre.toUpperCase()) || null : null;
                await client.query(
                    `INSERT INTO combustible_movimientos (combustible, tipo, fecha, litros, numero_vale, equipo_id, entregado_a, labor, observaciones, creado_por, origen)
                     VALUES ($1,'egreso',$2,$3,$4,$5,$6,$7,$8,$9,'excel')`,
                    [p.c, m.fecha, m.litros, m.vale, equipoId, m.entregado_a, m.equipo ? m.equipo.labor : null,
                     [m.equipo ? null : m.obs, m.placa ? 'Placa ' + m.placa : null].filter(Boolean).join(' · ') || null, USUARIO]);
                creados.movimientos++;
            }
            if (p.anulados.length && !TABLA_ANULADOS) throw new Error('La base no tiene la migración 039 (vales anulados): despliegue la versión nueva antes de cargar');
            for (const a of p.anulados) {
                await client.query(
                    `INSERT INTO combustible_vales_anulados (combustible, numero_vale, fecha, motivo, registrado_por, origen) VALUES ($1,$2,$3,$4,$5,'excel')`,
                    [p.c, a.vale, a.fecha, a.motivo, USUARIO]);
                creados.anulados++;
            }
        }
        await client.query('COMMIT');
    } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        throw e;
    } finally {
        client.release();
    }
    console.log(`\n✓ Cargado: ${creados.equipos} máquina(s), ${creados.movimientos} movimiento(s)${creados.anulados ? ` y ${creados.anulados} vale(s) anulado(s)` : ''}`);
    for (const c of Object.keys(HOJAS)) {
        const s = (await db.query(`SELECT COALESCE(SUM(CASE tipo WHEN 'egreso' THEN -litros ELSE litros END), 0) AS s FROM combustible_movimientos WHERE combustible = $1 AND NOT anulado`, [c])).rows[0].s;
        console.log(`  Saldo de ${c} en el sistema: ${n2(s)} L`);
    }
}

main()
    .then(() => db.closePool())
    .catch(async (err) => {
        console.error('\n✗', err.message);
        await db.closePool();
        process.exit(1);
    });

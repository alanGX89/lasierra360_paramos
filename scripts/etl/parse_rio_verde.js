/**
 * ETL Rio_Verde_2026 — Excel → SQL (esquema etl)
 *
 * Uso (local, en la raíz del proyecto; lee _archivo/04_datos_campo/Rio_Verde_2026):
 *   node scripts/etl/parse_rio_verde.js > scripts/etl/carga_rio_verde_2026.sql
 *
 * Luego en el servidor (una sola vez la 017, después la carga las veces que haga falta):
 *   docker exec -i lasierra360-db psql -U postgres -d "LaSierra360" < database/postgresql/017_etl_rio_verde.sql
 *   docker exec -i lasierra360-db psql -U postgres -d "LaSierra360" < scripts/etl/carga_rio_verde_2026.sql
 */
'use strict';

const XLSX = require('xlsx');
const fs   = require('fs');
const path = require('path');

// Los Excel viven fuera del repo; se puede apuntar a otra carpeta con ETL_RAIZ=...
const RAIZ = process.env.ETL_RAIZ || path.resolve(__dirname, '../../_archivo/04_datos_campo/Rio_Verde_2026');
const out  = [];
const errores = [];
const stats = {};

// ─── Utilidades ──────────────────────────────────────────────────────────────
const TAG = '$etl$';
function q(v) {
    if (v === null || v === undefined || v === '') return 'NULL';
    if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
    if (v instanceof Date) return `'${v.toISOString().slice(0, 10)}'`;
    const s = String(v);
    return s.includes(TAG) ? `'${s.replace(/'/g, "''")}'` : `${TAG}${s}${TAG}`;
}
function txt(v) {
    if (v === null || v === undefined) return null;
    const s = String(v).replace(/\s+/g, ' ').trim();
    return s === '' ? null : s;
}
function num(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return v;
    const s = String(v).replace(/\./g, '').replace(',', '.').replace(/[^\d.\-]/g, '');
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : null;
}
function key(v) {
    const s = txt(v);
    if (!s) return null;
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '')
            .toUpperCase().replace(/\s*%/g, '%').replace(/\s+/g, ' ').trim();
}
function serialToDate(n) {
    if (typeof n !== 'number' || n < 20000 || n > 80000) return null;
    return new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000);
}
function parseFecha(v, archivo, campo) {
    if (v === null || v === undefined || v === '') return { fecha: null, texto: null };
    const d = serialToDate(v);
    if (d) return { fecha: d, texto: null };
    const s = txt(v);
    const m = s && s.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\s*$/);
    if (m) {
        const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
        const dt = new Date(Date.UTC(y, +m[2] - 1, +m[1]));
        if (!isNaN(dt)) return { fecha: dt, texto: s };
    }
    errores.push({ archivo, campo, valor: s, mensaje: 'Fecha no interpretable' });
    return { fecha: null, texto: s };
}
function parseHora(v) {
    if (typeof v === 'number' && v >= 0 && v < 1) {
        const mins = Math.round(v * 1440);
        return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    }
    const s = txt(v);
    const m = s && s.match(/(\d{1,2}):(\d{2})/);
    return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
}
// Códigos reales vistos: OA-INV-26-091, OAINV-26-089, OA-V-25/26-023, OA-V-25/26-O32 (letra O),
// SP-INV-26-81, SP-V-25/26-031, DEV-INV26-066, DEV-VER-25/26-088, DES-INV-/26-77, DES-VER-25/26-084
// También: DES-INVI/26-091 (typo), DES-INV-/26-49-50 (un documento que cubre dos correlativos)
const RE_CODIGO = /^(OA|SP|DEV|DES)[\s\-\/]*(INV[A-Z]*|VER[A-Z]*|VE|V)?[\s\-\/]*(\d{2}(?:\/\d{2})?)?[\s\-\/]*([O0-9]{1,4})(?:[\s\-\/]+[O0-9]{1,4})?\s*$/i;
function numeroDeCodigo(codigo) {
    const m = codigo && codigo.match(RE_CODIGO);
    if (!m) return null;
    const n = parseInt(m[4].replace(/O/gi, '0'), 10);
    return Number.isFinite(n) ? n : null;
}
function campaniaDeCodigo(codigo) {
    const m = codigo && codigo.match(RE_CODIGO);
    if (!m) return null;
    const camp = /^INV/i.test(m[2] || '') ? 'INV' : (m[2] ? 'VER' : null);
    if (!camp) return null;
    const anio = m[3] || (camp === 'INV' ? '26' : '25/26');
    return `${camp}-${anio}`;
}

// Expande "A14-A15-A16N-A17", "A3N HASTA A8N", "AC2-3", "AP1,AP6" → códigos individuales
function expandirLotes(texto) {
    const s = txt(texto);
    if (!s) return [];
    const res = [];
    const norm = s.toUpperCase().replace(/\s+(AL|HASTA|A)\s+/g, '..').replace(/\s*-\s*/g, '-');
    const tokens = norm.split(/[,;\/\s]+|-(?=[A-Z])/).filter(Boolean);
    for (const t of tokens) {
        let m;
        if ((m = t.match(/^([A-Z]+)(\d+)([A-Z]*)\.\.([A-Z]+)(\d+)([A-Z]*)$/)) && m[1] === m[4] && +m[2] <= +m[5] && +m[5] - +m[2] < 40) {
            for (let i = +m[2]; i <= +m[5]; i++) res.push({ codigo: `${m[1]}${i}${m[6] || m[3]}`, confianza: 'rango_expandido' });
        } else if ((m = t.match(/^([A-Z]+)(\d+)-(\d+)([A-Z]*)$/)) && +m[2] <= +m[3] && +m[3] - +m[2] < 40) {
            for (let i = +m[2]; i <= +m[3]; i++) res.push({ codigo: `${m[1]}${i}${m[4]}`, confianza: 'rango_expandido' });
        } else if (/^[A-Z]{1,3}\d{1,3}[A-Z]{0,2}$/.test(t)) {
            res.push({ codigo: t, confianza: 'alta' });
        } else if (t.includes('..') || t.includes('-')) {
            res.push({ codigo: t, confianza: 'dudoso' });
        } else if (t.length <= 8) {
            res.push({ codigo: t, confianza: 'dudoso' });
        }
    }
    return res;
}

// Una celda que es etiqueta y no valor: termina en ":" o es un rótulo conocido
const ES_ETIQUETA = /:\s*$|^(FECHA|HORA|PROPIEDAD|CAMPAÑA|CAMPANA|TIEMPO\/HUMEDAD|T[ÉE]CNICO|LOTES?|CULTIVO|VARIEDAD|BOQUILLA|CAUDAL(\s+LT\/HA)?|M[ÁA]QUINA|OBSERVACI[OÓ]N(ES)?)$/i;

// Busca el valor a la derecha de una etiqueta ("FECHA:", "LOTE:") en cualquier fila
function buscar(rows, etiqueta) {
    const re = new RegExp('^' + etiqueta.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*:?\\s*$', 'i');
    for (const r of rows) {
        for (let c = 0; c < r.length; c++) {
            if (typeof r[c] === 'string' && re.test(r[c].trim())) {
                for (let k = c + 1; k < r.length; k++) {
                    const v = r[k];
                    if (v === null || v === undefined || v === '') continue;
                    if (typeof v === 'string' && ES_ETIQUETA.test(v.trim())) return null;
                    return v;
                }
                return null;
            }
        }
    }
    return null;
}
// Código de documento: primera celda que matchee OA-|SP-|DEV-|DES-
function buscarCodigo(rows) {
    for (const r of rows) for (const v of r) {
        const s = txt(v);
        if (s && RE_CODIGO.test(s)) return s.toUpperCase().replace(/\s+/g, '');
    }
    return null;
}
// Items: desde la fila cuya celda es "PRODUCTOS" hasta la primera fila de firmas
function items(rows) {
    const res = [];
    let hdr = -1, cProd = -1;
    for (let i = 0; i < rows.length; i++) {
        const c = rows[i].findIndex(v => typeof v === 'string' && /^PRODUCTOS?$/i.test(v.trim()));
        if (c >= 0) { hdr = i; cProd = c; break; }
    }
    if (hdr < 0) return res;
    const h = rows[hdr].map(v => (typeof v === 'string' ? v.toUpperCase() : ''));
    const cArea = h.findIndex(v => v.startsWith('AREA'));
    const cDosis = h.findIndex(v => v.startsWith('DOSIS'));
    const cVol = h.findIndex(v => v.startsWith('VOLUMEN'));
    for (let i = hdr + 1; i < rows.length; i++) {
        const r = rows[i];
        const first = r.find(v => v !== null && v !== undefined && v !== '');
        if (typeof first === 'string' && /conforme|autoriza|entreg|observ|recep/i.test(first)) break;
        const producto = txt(r[cProd]);
        if (!producto) continue;
        const item = typeof r[cProd - 1] === 'number' ? r[cProd - 1] : (typeof r[cProd - 2] === 'number' ? r[cProd - 2] : null);
        res.push({
            item, producto, producto_key: key(producto),
            area_ha: cArea >= 0 ? num(r[cArea]) : null,
            dosis:   cDosis >= 0 ? num(r[cDosis]) : null,
            volumen: cVol >= 0 ? num(r[cVol]) : null,
        });
    }
    return res;
}
function observacion(rows) {
    const v = buscar(rows, 'OBSERVACIÓN') || buscar(rows, 'OBSERVACION') || buscar(rows, 'OBSERVCIONES') || buscar(rows, 'OBSERVACIONES');
    return txt(v);
}
function sheetRows(ws) {
    return XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false, raw: true, defval: null });
}
// Hoja con el código del documento; si ninguna lo tiene, la que más celdas contenga (evita hojas "Gráfico1")
function hojaPrincipal(wb, prefer) {
    let mejor = null, max = -1;
    for (const n of wb.SheetNames) {
        const rows = sheetRows(wb.Sheets[n]);
        if (buscarCodigo(rows)) return rows;
        if (prefer && prefer.test(n)) return rows;
        const c = rows.reduce((a, r) => a + r.filter(v => v !== null && v !== '').length, 0);
        if (c > max) { max = c; mejor = rows; }
    }
    return mejor || [];
}
function ins(tabla, obj) {
    const cols = Object.keys(obj);
    out.push(`INSERT INTO etl.${tabla} (${cols.join(', ')}) VALUES (${cols.map(c => q(obj[c])).join(', ')});`);
    stats[tabla] = (stats[tabla] || 0) + 1;
}

// ─── Parsers por tipo ────────────────────────────────────────────────────────
function cabeceraAplicacion(rows, archivo) {
    const f = parseFecha(buscar(rows, 'FECHA'), archivo, 'fecha');
    const codigo = buscarCodigo(rows);
    return {
        codigo, numero: numeroDeCodigo(codigo), campania_codigo: campaniaDeCodigo(codigo),
        fecha: f.fecha, fecha_texto: f.texto,
        hora: parseHora(buscar(rows, 'HORA')),
        propiedad: txt(buscar(rows, 'PROPIEDAD')),
        campania: txt(buscar(rows, 'CAMPAÑA') || buscar(rows, 'CAMPANA')),
        tiempo_humedad: txt(buscar(rows, 'TIEMPO/HUMEDAD')),
        tecnico: txt(buscar(rows, 'TÉCNICO') || buscar(rows, 'TECNICO')),
        lotes_texto: txt(buscar(rows, 'LOTE') || buscar(rows, 'LOTES')),
        cultivo: txt(buscar(rows, 'CULTIVO')),
        variedad: txt(buscar(rows, 'VARIEDAD')),
        boquilla: txt(buscar(rows, 'BOQUILLA')),
        caudal: txt(buscar(rows, 'CAUDAL Lt/Ha') || buscar(rows, 'CAUDAL')),
        maquina: txt(buscar(rows, 'MAQUINA') || buscar(rows, 'MÁQUINA')),
    };
}
function firmas(rows) {
    // Bloque "Autoriza | Ejecuta" seguido de "Nombre: X | Nombre: Y", luego "Recepciona | Operador"
    const r = { autoriza: null, ejecuta: null, recepciona: null, operador: null };
    for (let i = 0; i < rows.length - 1; i++) {
        const l = rows[i].map(v => (typeof v === 'string' ? v.trim().toUpperCase() : ''));
        const n = rows[i + 1];
        const nombres = [];
        for (let c = 0; c < n.length; c++) if (typeof n[c] === 'string' && /^NOMBRE\s*:?$/i.test(n[c].trim())) {
            for (let k = c + 1; k < n.length; k++) if (n[k]) { nombres.push(txt(n[k])); break; }
        }
        if (l.includes('AUTORIZA')) { r.autoriza = nombres[0] || null; r.ejecuta = nombres[1] || null; }
        if (l.includes('RECEPCIONA')) { r.recepciona = nombres[0] || null; r.operador = nombres[1] || null; }
    }
    return r;
}

function parseOA(wb, archivo) {
    const rows = hojaPrincipal(wb, /ORDEN/i);
    const cab = cabeceraAplicacion(rows, archivo);
    const obsWs = wb.Sheets[wb.SheetNames.find(n => /OBSERV/i.test(n))];
    const obs = obsWs ? observacion(sheetRows(obsWs)) : observacion(rows);
    ins('ordenes', { archivo, ...cab, ...firmas(rows), observaciones: obs });
    for (const it of items(rows)) ins('orden_productos', { orden_archivo: archivo, ...it });
    for (const l of expandirLotes(cab.lotes_texto)) ins('orden_lotes', { orden_archivo: archivo, ...l });
    return 'OA';
}
function parseSimple(wb, archivo, tabla, tablaItems, fk) {
    const rows = hojaPrincipal(wb);
    const codigo = buscarCodigo(rows);
    const f = parseFecha(buscar(rows, 'FECHA'), archivo, 'fecha');
    ins(tabla, { archivo, codigo, numero: numeroDeCodigo(codigo), campania_codigo: campaniaDeCodigo(codigo), fecha: f.fecha, fecha_texto: f.texto,
                 hora: parseHora(buscar(rows, 'HORA')), propiedad: txt(buscar(rows, 'PROPIEDAD')), observacion: observacion(rows) });
    for (const it of items(rows)) ins(tablaItems, { [fk]: archivo, item: it.item, producto: it.producto, producto_key: it.producto_key, volumen: it.volumen });
}
function parseDES(wb, archivo) {
    const rows = hojaPrincipal(wb, /DESCARGO/i);
    const cab = cabeceraAplicacion(rows, archivo);
    ins('descargos', { archivo, ...cab, observacion: observacion(rows) });
    for (const it of items(rows)) ins('descargos_productos', { descargo_archivo: archivo, ...it });
    for (const l of expandirLotes(cab.lotes_texto)) ins('descargo_lotes', { descargo_archivo: archivo, ...l });
    return 'DES';
}
function parseMAQ(wb, archivo) {
    let n = 0;
    for (const name of wb.SheetNames) {
        const rows = sheetRows(wb.Sheets[name]);
        const hi = rows.findIndex(r => r.some(v => typeof v === 'string' && /^FECHA$/i.test(v.trim())) && r.some(v => typeof v === 'string' && /^OPERADOR$/i.test(v.trim())));
        if (hi < 0) continue;
        const titulo = txt(rows.slice(0, hi).flat().find(v => typeof v === 'string' && v.trim()));
        const camp = titulo && (titulo.match(/CAMP\.?\s*([A-Z\-\d]+)/i) || [])[1];
        const h = rows[hi].map(v => (typeof v === 'string' ? v.trim().toUpperCase() : ''));
        const c = k => h.findIndex(v => v.startsWith(k));
        for (let i = hi + 1; i < rows.length; i++) {
            const r = rows[i];
            if (!r[c('OPERADOR')] && !r[c('LOTE')]) continue;
            const f = parseFecha(r[c('FECHA')], archivo, `${name}:fila${i + 1}`);
            n++;
            const id = `sm_${stats.servicios_maquinaria || 0}`;
            out.push(`WITH s AS (INSERT INTO etl.servicios_maquinaria (archivo, hoja, titulo, campania, fecha, fecha_texto, operador, maquina, actividad, lotes_texto, superficie, descargo_ref) VALUES (${[archivo, name, titulo, camp, f.fecha, f.texto, txt(r[c('OPERADOR')]), txt(r[c('MAQUINA')]), txt(r[c('ACTIVIDAD')]), txt(r[c('LOTE')]), num(r[c('SUPERFICIE')]), txt(r[c('DESC')])].map(q).join(', ')}) RETURNING id)` +
                     ` INSERT INTO etl.servicio_lotes (servicio_id, codigo, confianza) SELECT id, v.c, v.f FROM s, (VALUES ${expandirLotes(r[c('LOTE')]).map(l => `(${q(l.codigo)}, ${q(l.confianza)})`).join(', ') || "(NULL, NULL)"}) AS v(c, f) WHERE v.c IS NOT NULL;`);
            stats.servicios_maquinaria = (stats.servicios_maquinaria || 0) + 1;
        }
    }
    return n ? 'MAQ' : 'DESCONOCIDO';
}
function parseINV(wb, archivo) {
    const inv = wb.Sheets[wb.SheetNames.find(n => /INVENTARIO/i.test(n))];
    if (inv) {
        const rows = sheetRows(inv);
        const fs_ = parseFecha(buscar(rows, 'Feha Stock') || buscar(rows, 'Fecha Stock'), archivo, 'fecha_stock');
        const hi = rows.findIndex(r => typeof r[0] === 'string' && /nombre comercial/i.test(r[0]));
        for (let i = hi + 1; i < rows.length; i++) {
            const r = rows[i];
            if (!txt(r[0])) continue;
            const fv = r[14] !== null && r[14] !== undefined ? parseFecha(r[14], archivo, `vencimiento:${txt(r[0])}`) : { fecha: null, texto: null };
            ins('inventario_snapshot', {
                archivo, fecha_stock: fs_.fecha, nombre_comercial: txt(r[0]), producto_key: key(r[0]),
                ingrediente_activo: txt(r[1]), concentracion: txt(r[2]), unidad: txt(r[3]), formulacion: txt(r[4]),
                segmento: txt(r[5]), casa_comercial: txt(r[6]), origen: txt(r[7]),
                entrada: num(r[8]), salida: num(r[9]), devoluciones: num(r[10]), stock: num(r[11]),
                envase: num(r[12]), cantidad_envase: num(r[13]), fecha_vencimiento: fv.fecha, vencimiento_texto: fv.texto ?? (fv.fecha ? null : txt(r[14])),
                dosis_recomendada: txt(r[15]), area: num(r[16]),
            });
        }
    }
    const notas = wb.Sheets[wb.SheetNames.find(n => /NOTAS/i.test(n))];
    if (notas) {
        const rows = sheetRows(notas);
        // Bloques: [0..4] entradas, [6..9] salidas, [11..14] devoluciones
        const bloques = [{ b: 1, f: 0, n: 1, e: 2, a: 3, c: 4 }, { b: 2, f: 6, n: 7, a: 8, c: 9 }, { b: 3, f: 11, n: 12, a: 13, c: 14 }];
        for (let i = 1; i < rows.length; i++) {
            const r = rows[i];
            for (const B of bloques) {
                if (!txt(r[B.a])) continue;
                const f = parseFecha(r[B.f], archivo, `NOTAS:bloque${B.b}:fila${i + 1}`);
                ins('inventario_notas', { archivo, bloque: B.b, fecha: f.fecha, fecha_texto: f.texto, nota: txt(r[B.n]),
                                          empresa: B.e !== undefined ? txt(r[B.e]) : null, articulo: txt(r[B.a]), producto_key: key(r[B.a]), cantidad: num(r[B.c]) });
            }
        }
    }
    return 'INV';
}

// ─── Recorrido ───────────────────────────────────────────────────────────────
function walk(dir, acc = []) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p, acc);
        else if (/\.xlsx$/i.test(e.name) && !e.name.startsWith('~$')) acc.push(p);
    }
    return acc;
}

out.push('BEGIN;');
out.push('TRUNCATE etl.raw_documentos, etl.errores, etl.ordenes, etl.notas_salida, etl.devoluciones, etl.descargos, etl.inventario_snapshot, etl.inventario_notas, etl.servicios_maquinaria RESTART IDENTITY CASCADE;');

for (const abs of walk(RAIZ)) {
    const archivo = path.relative(RAIZ, abs).replace(/\\/g, '/');
    const carpeta = path.dirname(archivo);
    let tipo = 'DESCONOCIDO';
    let wb;
    try {
        wb = XLSX.readFile(abs, { cellDates: false });
        const hojas = {};
        for (const n of wb.SheetNames) hojas[n] = sheetRows(wb.Sheets[n]);
        const primeraHoja = hojas[wb.SheetNames[0]];
        const cod = buscarCodigo(primeraHoja) || buscarCodigo(Object.values(hojas).flat());

        if (/^INVENTARIO/i.test(path.basename(archivo)))                  tipo = parseINV(wb, archivo);
        else if (cod && cod.startsWith('OA'))                              tipo = parseOA(wb, archivo);
        else if (cod && cod.startsWith('SP'))                              { parseSimple(wb, archivo, 'notas_salida', 'notas_salida_items', 'nota_archivo'); tipo = 'NS'; }
        else if (cod && cod.startsWith('DEV'))                             { parseSimple(wb, archivo, 'devoluciones', 'devoluciones_items', 'devolucion_archivo'); tipo = 'DEV'; }
        else if (cod && cod.startsWith('DES'))                             tipo = parseDES(wb, archivo);
        else                                                               tipo = parseMAQ(wb, archivo);

        if (tipo === 'DESCONOCIDO') errores.push({ archivo, campo: null, valor: null, mensaje: 'No se reconoció el formato del documento' });
        ins('raw_documentos', { archivo, carpeta, tipo, hojas: JSON.stringify(hojas), modificado: fs.statSync(abs).mtime.toISOString() });
    } catch (e) {
        errores.push({ archivo, campo: null, valor: null, mensaje: 'Excepción al leer: ' + e.message });
    }
}
for (const e of errores) ins('errores', { archivo: e.archivo, tipo: null, campo: e.campo, valor: e.valor, mensaje: e.mensaje });

out.push('COMMIT;');
out.push('ANALYZE;');
out.push(`\\echo '--- Carga terminada ---'`);
out.push(`SELECT tipo, count(*) FROM etl.raw_documentos GROUP BY 1 ORDER BY 1;`);
out.push(`SELECT count(*) AS errores FROM etl.errores;`);

process.stdout.write(out.join('\n') + '\n');
process.stderr.write('Resumen: ' + JSON.stringify(stats) + '\nErrores: ' + errores.length + '\n');

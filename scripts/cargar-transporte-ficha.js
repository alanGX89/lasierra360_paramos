/**
 * Vuelca la "FICHA TECNICA RIO VERDE" (Excel) al módulo Transporte autorizado:
 * la empresa, cada camión y su chofer, con las fotos que vienen pegadas en el Excel.
 *
 * Lee cada hoja de ficha que tenga chofer (las fichas vacías de la plantilla se
 * saltan). Las filas cambian de una hoja a otra, así que cada dato se busca por
 * su etiqueta: "Empresa:", "Contacto:", "Telefono de Empresa:", "Nombre Chofer:",
 * "Cedula de Identidad", "Celular:" (valor a la derecha) y "Placa" / "Marca" /
 * "Color" (valor en la fila de abajo). La hoja "Transporte autorizado…" (la
 * lista) se usa para comparar el celular y tomar la marca y el color.
 *
 * Fotos: las imágenes que se repiten en casi todas las hojas son de la plantilla
 * y se ignoran. De las propias de cada ficha, la más liviana es la foto del chofer
 * (el recorte de su cédula) y las otras son del camión (la más grande, de frente).
 *
 *   - No duplica: empresa por nombre, camión por placa y chofer por C.I. que ya existan se dejan como están.
 *   - Todo en una transacción: si algo falla no queda nada a medias (ni fotos sueltas).
 *   - Sin --aplicar solo muestra lo que haría.
 *   - --autorizar --hasta=AAAA-MM-DD [--desde=AAAA-MM-DD] [--campania="INVIERNO 2026"]
 *     además crea la autorización (carnet) de cada chofer con su camión.
 *
 * Uso local (desde la raíz):
 *   node --env-file=.env scripts/cargar-transporte-ficha.js "FICHA TECNICA RIO VERDE 2026 (1).xlsx"
 *   ... --aplicar
 * En producción (Docker; el Excel no viaja en la imagen):
 *   docker cp "FICHA TECNICA RIO VERDE 2026 (1).xlsx" lasierra360-app:/tmp/ficha.xlsx
 *   docker exec lasierra360-app node scripts/cargar-transporte-ficha.js /tmp/ficha.xlsx
 *   docker exec lasierra360-app node scripts/cargar-transporte-ficha.js /tmp/ficha.xlsx --aplicar
 */
'use strict';

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const XLSX = require('xlsx');
const db = require('../src/backend/config/database');
const { normalizarPlaca } = require('../src/backend/routes/transporteRoutes');

const args = process.argv.slice(2);
const opcion = (n) => { const a = args.find(x => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : null; };
const APLICAR = args.includes('--aplicar');
const AUTORIZAR = args.includes('--autorizar');
const ARCHIVO = args.find(a => /\.xlsx$/i.test(a) && !a.startsWith('--'));
const HOY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
const DESDE = opcion('desde') || HOY;
const HASTA = opcion('hasta');
const CAMPANIA = opcion('campania');

const DIR_FOTOS = path.join(__dirname, '../public/uploads/transporte');
const URL_FOTOS = '/public/uploads/transporte';

const texto = (v) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim());
const soloDigitos = (v) => texto(v).replace(/\D/g, '');
/** Celular boliviano válido: 8 dígitos que empiezan con 6 o 7 */
const celularValido = (c) => /^[67]\d{7}$/.test(c);

const sinAcento = (v) => texto(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** "BLANCO " → "Blanco" */
const capital = (v) => texto(v).toLowerCase().replace(/(^|\s)\S/g, l => l.toUpperCase());

/** Celdas de una hoja con su fila y columna (para buscar por etiqueta) */
function celdas(hoja) {
    return Object.keys(hoja).filter(k => k[0] !== '!').map(k => ({ ...XLSX.utils.decode_cell(k), v: hoja[k].v }));
}
/** Valor junto a una etiqueta: a la derecha (misma fila) o abajo (misma columna) */
function porEtiqueta(lista, etiqueta, donde) {
    const e = lista.find(x => typeof x.v === 'string' && sinAcento(x.v).replace(/:$/, '').trim() === etiqueta);
    if (!e) return null;
    const v = donde === 'abajo'
        ? lista.find(x => x.c === e.c && x.r === e.r + 1)
        : lista.filter(x => x.r === e.r && x.c > e.c).sort((a, b) => a.c - b.c)[0];
    return v ? v.v : null;
}

/** 'Servicio de Logistica "TRANSHEKINAH SRL"' → 'TRANSHEKINAH SRL' */
function nombreEmpresa(v) {
    const t = texto(v);
    const m = /["“”]([^"“”]+)["“”]/.exec(t);
    return (m ? m[1] : t).trim();
}

// ── El Excel por dentro (zip): hojas, dibujos e imágenes ─────────────────────
function leerLibro(ruta) {
    const wb = XLSX.readFile(ruta, { bookFiles: true });
    const archivo = (n) => { const f = wb.files[n]; return f && f.content ? Buffer.from(f.content) : null; };
    const xml = (n) => { const b = archivo(n); return b ? b.toString('utf8') : ''; };
    const rels = (n) => {
        const m = {};
        for (const r of xml(n).match(/<Relationship [^>]+>/g) || []) {
            const id = /Id="([^"]+)"/.exec(r)[1], target = /Target="([^"]+)"/.exec(r)[1];
            m[id] = target;
        }
        return m;
    };
    // Nombre de hoja → archivo sheetN.xml
    const relWb = rels('xl/_rels/workbook.xml.rels');
    const hojaArchivo = {};
    for (const s of xml('xl/workbook.xml').match(/<sheet [^>]+>/g) || []) {
        const nombre = /name="([^"]+)"/.exec(s)[1].replace(/&amp;/g, '&');
        const rid = /r:id="([^"]+)"/.exec(s)[1];
        hojaArchivo[nombre] = 'xl/' + relWb[rid];
    }
    // Imágenes de cada hoja (rutas dentro del zip)
    const imagenesDe = (nombre) => {
        const hoja = hojaArchivo[nombre];
        if (!hoja) return [];
        const relHoja = rels(hoja.replace('worksheets/', 'worksheets/_rels/') + '.rels');
        const dibujo = Object.values(relHoja).find(t => /drawings\/drawing\d+\.xml$/.test(t));
        if (!dibujo) return [];
        const rutaDibujo = path.posix.normalize(path.posix.join(path.posix.dirname(hoja), dibujo));
        const relDib = rels(rutaDibujo.replace('drawings/', 'drawings/_rels/') + '.rels');
        return [...new Set((xml(rutaDibujo).match(/r:embed="([^"]+)"/g) || [])
            .map(e => /"([^"]+)"/.exec(e)[1])
            .map(id => path.posix.normalize(path.posix.join(path.posix.dirname(rutaDibujo), relDib[id]))))];
    };
    return { wb, archivo, imagenesDe };
}

async function main() {
    if (!ARCHIVO) throw new Error('Indique el Excel. Ej.: node scripts/cargar-transporte-ficha.js "FICHA TECNICA RIO VERDE 2026 (1).xlsx"');
    if (!fs.existsSync(ARCHIVO)) throw new Error('No existe ' + ARCHIVO);
    if (AUTORIZAR && !/^\d{4}-\d{2}-\d{2}$/.test(HASTA || '')) throw new Error('Con --autorizar indique --hasta=AAAA-MM-DD (fin de la vigencia del carnet)');

    const { wb, archivo, imagenesDe } = leerLibro(ARCHIVO);
    const avisos = [];

    // Lista de camiones (para comparar celulares)
    const hojaLista = wb.SheetNames.find(n => /transporte autorizado/i.test(n));
    const lista = [];
    if (hojaLista) {
        const filas = XLSX.utils.sheet_to_json(wb.Sheets[hojaLista], { header: 1, defval: null });
        const iCab = filas.findIndex(r => r.some(v => sinAcento(v) === 'placa'));
        if (iCab >= 0) {
            const col = (t) => filas[iCab].findIndex(v => sinAcento(v) === t);
            const [cN, cP, cM, cC, cT] = ['nombre', 'placa', 'marca', 'color', 'celular'].map(col);
            for (const r of filas.slice(iCab + 1)) {
                if (!r[cN] || !r[cP]) continue;
                lista.push({ nombre: texto(r[cN]), placa: normalizarPlaca(r[cP]), marca: texto(r[cM]), color: capital(r[cC]), celular: soloDigitos(r[cT]) });
            }
        }
    }

    // Imágenes de la plantilla: las que aparecen en la mitad o más de las hojas
    const conteo = {};
    wb.SheetNames.forEach(n => imagenesDe(n).forEach(i => { conteo[i] = (conteo[i] || 0) + 1; }));
    const plantilla = new Set(Object.keys(conteo).filter(i => conteo[i] >= Math.max(3, wb.SheetNames.length / 2)));

    // Fichas con chofer
    const fichas = [];
    for (const nombre of wb.SheetNames) {
        if (nombre === hojaLista) continue;
        const cs = celdas(wb.Sheets[nombre]);
        const dato = (etiqueta, donde) => porEtiqueta(cs, etiqueta, donde);
        const chofer = texto(dato('nombre chofer'));
        const placa = normalizarPlaca(dato('placa', 'abajo'));
        if (!chofer || !placa) continue;
        const enLista = lista.find(l => l.placa === placa);
        // Celular: si la ficha y la lista no coinciden, vale el que tiene 8 dígitos (6… o 7…)
        let celular = soloDigitos(dato('celular'));
        if (enLista && enLista.celular && enLista.celular !== celular) {
            const elegido = celularValido(enLista.celular) ? enLista.celular : celularValido(celular) ? celular : enLista.celular;
            avisos.push(`${placa}: celular distinto en la ficha (${celular || '—'}) y en la lista (${enLista.celular}); se usa ${elegido}`);
            celular = elegido;
        }
        const propias = imagenesDe(nombre).filter(i => !plantilla.has(i))
            .map(i => ({ ruta: i, buf: archivo(i) })).filter(i => i.buf).sort((a, b) => a.buf.length - b.buf.length);
        const fotoChofer = propias.length >= 2 ? propias[0] : null;          // la más liviana: el recorte de la cédula
        const camion = propias.slice(fotoChofer ? 1 : 0).sort((a, b) => b.buf.length - a.buf.length);
        fichas.push({
            hoja: nombre,
            empresa: { nombre: nombreEmpresa(dato('empresa')), contacto: texto(dato('contacto')), telefono: soloDigitos(dato('telefono de empresa')) },
            chofer: { nombre: chofer, ci: soloDigitos(dato('cedula de identidad')), celular },
            // La lista escribe la marca con mayúsculas normales ("Volvo FH 12"); la ficha, todo en mayúsculas
            camion: { placa, marca: (enLista && enLista.marca) || texto(dato('marca', 'abajo')), color: capital(dato('color', 'abajo')) || (enLista && enLista.color) || '' },
            fotos: { chofer: fotoChofer, frente: camion[0] || null, lateral: camion[1] || null }
        });
    }
    if (!fichas.length) throw new Error('No encontré fichas con chofer y placa en el Excel');

    // ── Qué hay ya en la base ──
    const existe = async (sql, p) => (await db.query(sql, p)).rows[0] || null;
    const plan = [];
    for (const f of fichas) {
        plan.push({
            f,
            empresa: await existe(`SELECT id FROM transporte_empresas WHERE upper(nombre) = upper($1)`, [f.empresa.nombre]),
            camion: await existe(`SELECT id FROM transporte_camiones WHERE placa = $1`, [f.camion.placa]),
            chofer: f.chofer.ci ? await existe(`SELECT id FROM transporte_choferes WHERE ci = $1`, [f.chofer.ci]) : null
        });
    }

    // ── Informe ──
    console.log(`\n${APLICAR ? 'CARGA DE TRANSPORTE AUTORIZADO' : 'SIMULACIÓN (sin --aplicar no se escribe nada)'} — ${ARCHIVO}`);
    const kb = (f) => (f ? `${Math.round(f.buf.length / 1024)} KB` : '—');
    const vistas = new Set();
    for (const { f, empresa, camion, chofer } of plan) {
        console.log(`\n  Hoja "${f.hoja}"`);
        console.log(`    Empresa  ${f.empresa.nombre} · ${f.empresa.contacto} · ${f.empresa.telefono}  ${empresa ? '(ya existe)' : vistas.has(f.empresa.nombre.toUpperCase()) ? '(la misma de arriba)' : '→ nueva'}`);
        vistas.add(f.empresa.nombre.toUpperCase());
        console.log(`    Camión   ${f.camion.placa} · ${f.camion.marca} · ${f.camion.color} · fotos: frente ${kb(f.fotos.frente)}, costado ${kb(f.fotos.lateral)}  ${camion ? '(ya existe: no se toca)' : '→ nuevo'}`);
        console.log(`    Chofer   ${f.chofer.nombre} · C.I. ${f.chofer.ci} · cel. ${f.chofer.celular} · foto ${kb(f.fotos.chofer)}  ${chofer ? '(ya existe: no se toca)' : '→ nuevo'}`);
        if (AUTORIZAR) console.log(`    Carnet   ${f.chofer.nombre} + ${f.camion.placa}, del ${DESDE} al ${HASTA}${CAMPANIA ? ' · ' + CAMPANIA : ''}`);
    }
    avisos.forEach(a => console.log('  aviso: ' + a));
    if (!APLICAR) { console.log('\nPara cargar: agregue --aplicar'); return; }

    // ── Carga (una transacción; las fotos se escriben y se borran si algo falla) ──
    fs.mkdirSync(DIR_FOTOS, { recursive: true });
    const escritas = [];
    const guardarFoto = (foto, prefijo) => {
        if (!foto) return null;
        const ext = /\.png$/i.test(foto.ruta) ? '.png' : '.jpg';
        const nombre = `tr-${prefijo}-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
        fs.writeFileSync(path.join(DIR_FOTOS, nombre), foto.buf);
        escritas.push(path.join(DIR_FOTOS, nombre));
        return `${URL_FOTOS}/${nombre}`;
    };
    const client = await db.getClient ? await db.getClient() : null;
    const q = client ? client.query.bind(client) : db.query.bind(db);
    const creados = { empresas: 0, camiones: 0, choferes: 0, carnets: [] };
    try {
        await q('BEGIN');
        const idEmpresa = {};
        for (const p of plan) {
            const f = p.f;
            let empresaId = p.empresa ? p.empresa.id : idEmpresa[f.empresa.nombre.toUpperCase()];
            if (!empresaId) {
                empresaId = (await q(`INSERT INTO transporte_empresas (nombre, contacto, telefono, observaciones) VALUES ($1,$2,$3,$4) RETURNING id`,
                    [f.empresa.nombre, f.empresa.contacto || null, f.empresa.telefono || null, 'Cargada desde la ficha técnica en Excel'])).rows[0].id;
                creados.empresas++;
            }
            idEmpresa[f.empresa.nombre.toUpperCase()] = empresaId;
            let camionId = p.camion && p.camion.id;
            if (!camionId) {
                camionId = (await q(`INSERT INTO transporte_camiones (empresa_id, placa, marca, color, foto_frente, foto_lateral, observaciones)
                                     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
                    [empresaId, f.camion.placa, f.camion.marca || null, f.camion.color || null,
                     guardarFoto(f.fotos.frente, 'camion'), guardarFoto(f.fotos.lateral, 'camion'), 'Cargado desde la ficha técnica en Excel'])).rows[0].id;
                creados.camiones++;
            }
            let choferId = p.chofer && p.chofer.id;
            if (!choferId) {
                choferId = (await q(`INSERT INTO transporte_choferes (empresa_id, nombre, ci, celular, foto, observaciones) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
                    [empresaId, f.chofer.nombre, f.chofer.ci || null, f.chofer.celular || null, guardarFoto(f.fotos.chofer, 'chofer'),
                     'Cargado desde la ficha técnica en Excel (foto: recorte de la cédula)'])).rows[0].id;
                creados.choferes++;
            }
            if (AUTORIZAR) {
                const cruce = (await q(`SELECT codigo FROM transporte_autorizaciones WHERE camion_id = $1 AND estado = 'vigente' AND desde <= $3 AND hasta >= $2`,
                    [camionId, DESDE, HASTA])).rows[0];
                if (cruce) { console.log(`  ${f.camion.placa}: ya tiene el carnet ${cruce.codigo} en esas fechas`); continue; }
                const yy = DESDE.slice(2, 4);
                const n = (await q(`SELECT COALESCE(MAX(substring(codigo FROM '(\\d+)$')::int), 0) AS n FROM transporte_autorizaciones WHERE codigo LIKE $1`, [`TR-${yy}-%`])).rows[0].n;
                const codigo = `TR-${yy}-${String(n + 1).padStart(3, '0')}`;
                await q(`INSERT INTO transporte_autorizaciones (codigo, token, chofer_id, camion_id, campania, desde, hasta, observaciones, creado_por)
                         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
                    [codigo, crypto.randomBytes(18).toString('base64url'), choferId, camionId, CAMPANIA, DESDE, HASTA, 'Creada al cargar la ficha técnica', 'script ficha técnica']);
                creados.carnets.push(`${codigo} (${f.camion.placa})`);
            }
        }
        await q('COMMIT');
    } catch (e) {
        await q('ROLLBACK').catch(() => {});
        escritas.forEach(f => { try { fs.unlinkSync(f); } catch (_) {} });
        throw e;
    } finally {
        if (client) client.release();
    }
    console.log(`\n✓ Cargado: ${creados.empresas} empresa(s), ${creados.camiones} camión(es), ${creados.choferes} chofer(es), ${escritas.length} foto(s)` +
        (creados.carnets.length ? `, carnets ${creados.carnets.join(', ')}` : ''));
    if (!AUTORIZAR) console.log('  Siguiente paso: en Transporte Autorizado › Nueva autorización, crear el carnet de cada chofer con su camión.');
}

main()
    .then(() => db.closePool())
    .catch(async (err) => {
        console.error('\n✗', err.message);
        await db.closePool();
        process.exit(1);
    });

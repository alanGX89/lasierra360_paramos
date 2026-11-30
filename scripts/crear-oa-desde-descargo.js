/**
 * Crea la ORDEN DE APLICACIÓN que corresponde a un descargo en papel (Excel
 * "DESCARGO DE AGROQUIMICOS-SEMILLAS"), para que el ciclo siga en el sistema:
 * con la OA emitida, Mayerly hace la Nota de Salida y el técnico su descargo.
 *
 * Del Excel toma: N° de descargo (F2), fecha (C6), campaña (F7), técnico (F8),
 * tiempo/humedad (C8), lotes (C9), tipo de aplicación (F9), variedad (C10),
 * boquilla (F10), caudal (C11), máquina (F11) y los productos de la fila 14 en
 * adelante: producto (C), área (E), volumen (G). La dosis es volumen ÷ área.
 *
 *   - La OA pide lo que dice el descargo: cada producto con su volumen.
 *   - Número: el correlativo que sigue en el sistema; el número del papel queda
 *     en los comentarios (y sirve para no crearla dos veces).
 *   - Lotes: se buscan en el mapa ("C1-C2-C5P", "E4" → "E4 1" y "E4 2"). El área
 *     del papel se reparte entre los lotes según su tamaño (no se siembra el lote entero).
 *   - Si hay una Nota de Salida en la misma carpeta, compara los volúmenes.
 *   - No mueve stock: eso lo hace la Nota de Salida.
 *
 * Sin --aplicar solo muestra lo que haría. Si un producto no está en el
 * catálogo, no crea nada: hay que darlo de alta en la web o usar --omitir.
 *
 * Uso local (desde la raíz):
 *   node --env-file=.env scripts/crear-oa-desde-descargo.js "ruta/00. DESCARGO DE AGROQUIMICOS-SEMILLAS.xlsx"
 *   ... --aplicar
 *   ... --omitir="SKUDO,TRACTOR"    crea la OA sin esos productos (queda anotado)
 *   ... --ejecutor=lparaba           quién ejecuta (si no, el técnico del papel)
 *   ... --cultivo=soya               (por defecto soya; F9 del papel es el tipo de aplicación)
 *   ... --ns="ruta/098. NOTA DE SALIDA.xlsx"   (si no, busca una en la misma carpeta)
 *
 * En producción (Docker, Node 18 sin --env-file; _archivo/ no viaja en la imagen):
 *   docker cp "00. DESCARGO….xlsx" lasierra360-app:/tmp/descargo.xlsx
 *   docker exec lasierra360-app node scripts/crear-oa-desde-descargo.js /tmp/descargo.xlsx
 *   docker exec lasierra360-app node scripts/crear-oa-desde-descargo.js /tmp/descargo.xlsx --aplicar
 */
'use strict';

const path = require('path');
const fs = require('fs');
const XLSX = require('xlsx');
const db = require('../src/backend/config/database');
const OrdenAplicacionRepository = require('../src/backend/repositories/OrdenAplicacionRepository');
const ProductoRepository = require('../src/backend/repositories/ProductoRepository');
const OrdenAplicacionService = require('../src/backend/services/OrdenAplicacionService');
const { siguienteNumeroOA } = require('../src/backend/utils/numeracion');
const { resolverLotes, resolverUsuario, cargarCatalogos, comoUsuario, texto, numero, fechaISO } = require('./cargar-flujo-excel');

const args = process.argv.slice(2);
const opcion = (n) => { const a = args.find(x => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : null; };
const APLICAR = args.includes('--aplicar');
const ARCHIVO = args.find(a => a.toLowerCase().endsWith('.xlsx') && !a.startsWith('--'));
const OMITIR = (opcion('omitir') || '').split(',').map(s => s.trim()).filter(Boolean);
const CULTIVO = (opcion('cultivo') || 'soya').toLowerCase();
const EJECUTOR = opcion('ejecutor');
const NS_ARCHIVO = opcion('ns');

const r3 = x => Math.round(x * 1000) / 1000;
// Para comparar nombres: sin tildes, espacios, guiones ni puntos ("SUPER K" = "Super-k 60")
const llave = s => texto(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9%]/g, '');

/** Producto del catálogo por nombre: igual, o el único que empieza igual */
function resolverProducto(nombre, productos) {
    const k = llave(nombre);
    const igual = productos.filter(p => llave(p.nombre) === k);
    if (igual.length === 1) return { prod: igual[0] };
    const empieza = productos.filter(p => llave(p.nombre).startsWith(k));
    if (empieza.length === 1) return { prod: empieza[0] };
    if (igual.length + empieza.length > 1) return { ambiguo: [...igual, ...empieza].map(p => p.nombre) };
    return {};
}

function leerDescargo(ruta) {
    const hoja = XLSX.readFile(ruta, { cellDates: true }).Sheets['DESCARGO DE AGROQUIMICOS'];
    if (!hoja) throw new Error('El Excel no tiene la hoja "DESCARGO DE AGROQUIMICOS"');
    const c = ref => (hoja[ref] ? hoja[ref].v : undefined);
    if (!/PRODUCTO/i.test(texto(c('C13'))) || !/VOLUMEN/i.test(texto(c('G13')))) {
        throw new Error('No reconozco el formato: en C13 debe decir PRODUCTOS y en G13 VOLUMEN');
    }
    const productos = [];
    for (let f = 14; f <= 40; f++) {
        const nombre = texto(c('C' + f));
        if (!nombre) continue;
        if (/ENTREGU|OBSERVACI/i.test(nombre + texto(c('B' + f)))) break;
        productos.push({ fila: f, nombre, area: numero(c('E' + f)), volumen: numero(c('G' + f)) });
    }
    return {
        numero: texto(c('F2')), fecha: fechaISO(c('C6')), propiedad: texto(c('C7')), campania: texto(c('F7')),
        tecnico: texto(c('F8')), tiempo: texto(c('C8')), lotes: texto(c('C9')), tipo: texto(c('F9')),
        variedad: texto(c('C10')), boquilla: texto(c('F10')), caudal: numero(c('C11')) || null, maquina: texto(c('F11')),
        productos
    };
}

/** Nota de Salida en papel: N° (H2/G2) y productos (B y E, debajo de la fila que dice PRODUCTOS) */
function leerNS(ruta) {
    const wb = XLSX.readFile(ruta, { cellDates: true });
    const hoja = wb.Sheets[wb.SheetNames[0]];
    const c = ref => (hoja[ref] ? hoja[ref].v : undefined);
    let desde = 1;
    while (desde < 40 && !/^PRODUCTOS?$/i.test(texto(c('B' + desde)))) desde++;
    const productos = [];
    for (let f = desde + 1; f <= desde + 40; f++) {
        const nombre = texto(c('B' + f));
        if (!nombre || /^\d+$/.test(nombre)) continue;
        if (/ENTREGU|OBSERVACI/i.test(texto(c('A' + f)) + nombre)) break;
        productos.push({ nombre, volumen: numero(c('E' + f)) });
    }
    return { numero: texto(c('H2') || c('G2')), productos };
}

function buscarNS(rutaDescargo) {
    if (NS_ARCHIVO) return NS_ARCHIVO;
    const dir = path.dirname(rutaDescargo);
    const f = fs.readdirSync(dir).find(n => /NOTA DE SALIDA.*\.xlsx$/i.test(n) && !n.startsWith('~$'));
    return f ? path.join(dir, f) : null;
}

async function main() {
    if (!ARCHIVO) throw new Error('Indique el Excel del descargo. Ej.: node scripts/crear-oa-desde-descargo.js "00. DESCARGO DE AGROQUIMICOS-SEMILLAS.xlsx"');
    if (!fs.existsSync(ARCHIVO)) throw new Error('No existe ' + ARCHIVO);
    const d = leerDescargo(ARCHIVO);
    const cat = await cargarCatalogos();
    const problemas = [];
    const avisos = [];

    // ¿Ya se creó una OA para este descargo?
    const ya = d.numero ? (await db.query(`SELECT numero_orden, estado FROM ordenes WHERE comentarios_supervisor ILIKE $1`, [`%${d.numero}%`])).rows : [];
    if (ya.length) problemas.push(`Ya existe la ${ya[0].numero_orden} (${ya[0].estado}) creada para el descargo ${d.numero}: no se crea otra`);

    // Técnico que emite y quién ejecuta
    const franklin = cat.usuarios.find(u => u.username === 'franklin');
    const tecnicoPapel = resolverUsuario(d.tecnico, cat.usuarios);
    const emite = tecnicoPapel && tecnicoPapel.rol === 'tecnico_agronomo' ? tecnicoPapel : franklin;
    if (!emite) problemas.push('No hay un técnico agrónomo para emitir la orden (no existe el usuario franklin)');
    let ejecutor = null;
    if (EJECUTOR) {
        ejecutor = cat.usuarios.find(u => u.username === EJECUTOR) || null;
        if (!ejecutor) problemas.push(`El ejecutor "${EJECUTOR}" no es un usuario activo`);
    } else if (tecnicoPapel && emite && tecnicoPapel.id !== emite.id) ejecutor = tecnicoPapel;
    if (!tecnicoPapel) avisos.push(`"${d.tecnico}" no es usuario del sistema: emite ${emite ? emite.nombre_completo : '—'}`);

    // Productos
    const lineas = [];
    const omitidos = [];
    for (const p of d.productos) {
        if (OMITIR.some(o => llave(o) === llave(p.nombre))) { omitidos.push(p.nombre); continue; }
        if (!(p.area > 0) || !(p.volumen > 0)) { problemas.push(`${p.nombre}: área o volumen vacío en la fila ${p.fila}`); continue; }
        const r = resolverProducto(p.nombre, cat.productos);
        if (r.ambiguo) { problemas.push(`"${p.nombre}" coincide con varios productos: ${r.ambiguo.join(', ')}`); continue; }
        if (!r.prod) { problemas.push(`"${p.nombre}" no está en el catálogo: darlo de alta en la web o usar --omitir="${p.nombre}"`); continue; }
        lineas.push({ papel: p.nombre, prod: r.prod, area: p.area, volumen: p.volumen, dosis: r3(p.volumen / p.area) });
        if (r.prod.stock < p.volumen) avisos.push(`${r.prod.nombre}: el descargo usa ${p.volumen} y hay ${r.prod.stock} en stock (Mayerly lo verá en la Nota de Salida)`);
    }
    if (!lineas.length) problemas.push('No quedó ningún producto para la orden');
    const areaPapel = Math.max(0, ...d.productos.map(p => p.area || 0));
    const areasDistintas = [...new Set(d.productos.filter(p => p.area > 0).map(p => p.area))];
    if (areasDistintas.length > 1) avisos.push(`Los productos tienen áreas distintas (${areasDistintas.join(', ')} ha): la orden usa ${areaPapel} ha y la dosis de cada producto con su propia área`);

    // Lotes: el área del papel se reparte según el tamaño de cada lote en el mapa
    const lotesRes = resolverLotes(d.lotes, cat.lotes);
    if (lotesRes.faltan.length) avisos.push(`Lotes que no están en el mapa: ${lotesRes.faltan.join(', ')}`);
    let lotes = lotesRes.lotes.map(l => ({ lote: l.nombre, hectareas: l.ha, lote_mapa_id: l.id }));
    const areaMapa = r3(lotes.reduce((s, l) => s + l.hectareas, 0));
    if (!lotes.length) {
        lotes = [{ lote: d.lotes || 'Sin lote', hectareas: areaPapel }];
        avisos.push(`Ningún lote está en el mapa: se usa "${d.lotes}" con ${areaPapel} ha del papel`);
    } else if (areaPapel > 0 && Math.abs(areaMapa - areaPapel) > 0.5) {
        const factor = areaPapel / areaMapa;
        lotes = lotes.map(l => ({ ...l, hectareas: Math.round(l.hectareas * factor * 100) / 100 }));
        const dif = r3(areaPapel - lotes.reduce((s, l) => s + l.hectareas, 0));
        lotes[lotes.length - 1].hectareas = r3(lotes[lotes.length - 1].hectareas + dif);   // cuadra el redondeo
        avisos.push(`Los lotes suman ${areaMapa} ha en el mapa y el papel dice ${areaPapel} ha: se reparten las ${areaPapel} ha según el tamaño de cada lote`);
    }

    // Comparar con la Nota de Salida en papel, si está
    const rutaNS = buscarNS(ARCHIVO);
    let ns = null;
    if (rutaNS && fs.existsSync(rutaNS)) {
        ns = leerNS(rutaNS);
        for (const p of d.productos) {
            const en = ns.productos.find(x => llave(x.nombre) === llave(p.nombre) || llave(x.nombre).startsWith(llave(p.nombre)) || llave(p.nombre).startsWith(llave(x.nombre)));
            if (!en) avisos.push(`${p.nombre}: está en el descargo pero no en la Nota de Salida ${ns.numero}`);
            else if (Math.abs(en.volumen - p.volumen) > 0.001) avisos.push(`${p.nombre}: descargo ${p.volumen} y Nota de Salida ${en.volumen}`);
        }
        for (const x of ns.productos) {
            if (!d.productos.some(p => llave(x.nombre) === llave(p.nombre) || llave(x.nombre).startsWith(llave(p.nombre)) || llave(p.nombre).startsWith(llave(x.nombre)))) {
                avisos.push(`${x.nombre}: salió en la Nota de Salida ${ns.numero} pero no está en el descargo`);
            }
        }
    }

    const campania = /INV/i.test(d.campania) ? 'INVIERNO' : 'VERANO';
    const fecha = d.fecha || new Date().toISOString().slice(0, 10);
    const sig = await siguienteNumeroOA(db, campania, fecha);

    // ── Informe ──
    console.log(`\n${APLICAR ? 'CREAR ORDEN DE APLICACIÓN' : 'SIMULACIÓN (sin --aplicar no se crea nada)'} desde el descargo en papel`);
    console.log(`Archivo: ${ARCHIVO}`);
    console.log(`Descargo ${d.numero} · ${fecha} · ${d.campania} · ${d.tipo} · ${CULTIVO} ${d.variedad} · técnico en papel: ${d.tecnico}`);
    console.log(`Orden en el sistema: ${sig.numeroOrden} · emite ${emite ? emite.nombre_completo : '—'}${ejecutor ? ' · ejecuta ' + ejecutor.nombre_completo : ''}`);
    console.log(`Máquina ${d.maquina || '—'} · boquilla ${d.boquilla || '—'} · caudal ${d.caudal || '—'} L/ha · ${d.tiempo || ''}`);
    console.log(`Lotes "${d.lotes}" → ${lotes.map(l => `${l.lote} (${l.hectareas} ha)`).join(', ')}`);
    if (ns) console.log(`Nota de Salida en papel: ${ns.numero} (${ns.productos.length} productos)`);
    console.log('   Producto (papel → catálogo)                Área     Dosis/ha   Volumen   Stock hoy');
    for (const l of lineas) {
        console.log(`   ${(l.papel + ' → ' + l.prod.nombre).padEnd(42)} ${String(l.area).padStart(6)} ${String(l.dosis).padStart(10)} ${String(l.volumen).padStart(9)} ${String(l.prod.stock).padStart(10)}`);
    }
    if (omitidos.length) console.log(`   Omitidos (--omitir): ${omitidos.join(', ')}`);
    avisos.forEach(a => console.log('   aviso: ' + a));
    problemas.forEach(p => console.log('   ✗ ' + p));

    if (!APLICAR) {
        console.log(`\n${problemas.length ? 'Hay problemas (✗): no se podría crear.' : 'Todo listo.'} Para crearla: agregue --aplicar.`);
        return;
    }
    if (problemas.length) throw new Error('No se creó la orden: corrija los problemas marcados con ✗');

    const svc = new OrdenAplicacionService(new OrdenAplicacionRepository(), new ProductoRepository());
    const ro = await svc.crear({
        // Sin número: el sistema da el correlativo que sigue
        fecha_orden: fecha, fecha_ejecucion: fecha, campania, cultivo: CULTIVO, variedad: d.variedad,
        tipo_proceso: 'fumigacion', estado: 'pendiente',
        auxiliar_id: ejecutor ? ejecutor.id : null, auxiliar_nombre: ejecutor ? ejecutor.nombre_completo : '',
        datos_proceso: { boquilla: d.boquilla || '', caudal: d.caudal, maquinaria: d.maquina || '' },
        comentarios_supervisor: `Creada desde el descargo en papel ${d.numero}${ns && ns.numero ? ' (Nota de Salida ' + ns.numero + ')' : ''}. ` +
            `${d.tipo ? 'Aplicación: ' + d.tipo + '. ' : ''}Lote(s) en papel: ${d.lotes}. Área del papel: ${areaPapel} ha. ` +
            `Máquina: ${d.maquina || '—'}. Boquilla: ${d.boquilla || '—'}. Caudal: ${d.caudal || '—'} L/ha. Tiempo: ${d.tiempo || '—'}. ` +
            `Técnico en papel: ${d.tecnico || '—'}.` + (omitidos.length ? ` Sin estos productos (no están en el catálogo): ${omitidos.join(', ')}.` : ''),
        lotes,
        productos: lineas.map(l => ({ nombre: l.prod.nombre, dosis: l.dosis, unidad: l.prod.unidad || 'L', cantidad_total: l.volumen }))
    }, comoUsuario(emite));
    if (!ro.success) throw new Error('OA: ' + (ro.error || (ro.errores || []).join('; ')));
    console.log(`\n✓ ${ro.orden.numero_orden} creada (${ro.orden.estado}), ${lineas.length} productos, ${areaPapel} ha. Lista para que Mayerly haga la Nota de Salida.`);
}

main()
    .then(() => db.closePool())
    .catch(async (err) => {
        console.error('\n✗', err.message);
        await db.closePool();
        process.exit(1);
    });

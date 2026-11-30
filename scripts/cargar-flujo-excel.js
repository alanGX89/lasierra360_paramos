/**
 * Carga ciclos completos del papel (Excel de Luis) pasando por el sistema:
 *   OA (Franklin) → NS (Mayerly, descuenta stock) → entrega →
 *   Descargo (técnico) → OK de Mayerly → Devolución (si sobró) aprobada (reingresa stock)
 *
 * Usa los mismos servicios que la web, así el inventario se mueve igual que
 * si lo hicieran los usuarios a mano. Sirve para probar el sistema con datos reales.
 *
 * Archivos por ciclo N (dentro de --raiz, por defecto luis_archivos):
 *   1. ORDEN DE APLICACION/N. ORDEN DE APLICACION - copia.xlsx
 *   2. NOTA DE SALIDA/N. NOTA DE SALIDA - copia - copia.xlsx
 *   4. DESCARGO/N. DESCARGO DE AGROQUIMICOS-SEMILLAS - copia.xlsx
 *   3. DEVOLUCION/N. DEVOLUCIÓN.xlsx
 *
 * Criterios:
 *   - Numeración del papel: la OA conserva su número (OA-V-25/26-035) y la NS,
 *     el descargo y la devolución lo heredan (SP-/DES-VER-/DEV-VER-25/26-035).
 *   - La OA pide lo que salió de bodega (NS); lo que decía la OA en papel queda en
 *     las observaciones.
 *
 * Uso:
 *   node --env-file=.env scripts/cargar-flujo-excel.js 35 36                    # simulación
 *   node --env-file=.env scripts/cargar-flujo-excel.js 35 36 --aplicar
 *   ... --ingresar-faltante   ingreso de prueba por lo que falte en stock + 20 % de margen
 *   ... --ejecutor=35:lparaba,36:emejia   quién ejecuta cada ciclo (usuario del sistema)
 *   ... --raiz=/tmp/flujos    carpeta con las 4 subcarpetas (en Docker: copiar con docker cp)
 *   ... --solo-oa             solo la Orden de Aplicación emitida por Franklin, con el
 *                             número correlativo del sistema y las dosis del papel; la Nota
 *                             de Salida la hace Mayerly desde la web (no mueve stock)
 *   ... --area-papel          el área es la del papel (el lote no se siembra entero:
 *                             barbecho, monturas), repartida entre los lotes por su tamaño
 * En Docker (Node 18, sin --env-file): docker exec lasierra360-app node scripts/cargar-flujo-excel.js ...
 */
'use strict';

const path = require('path');
const fs = require('fs');
const XLSX = require('xlsx');
const db = require('../src/backend/config/database');

const OrdenAplicacionRepository = require('../src/backend/repositories/OrdenAplicacionRepository');
const ProductoRepository = require('../src/backend/repositories/ProductoRepository');
const NotaSalidaRepository = require('../src/backend/repositories/NotaSalidaRepository');
const DevolucionRepository = require('../src/backend/repositories/DevolucionRepository');
const DescargoRepository = require('../src/backend/repositories/DescargoRepository');
const OrdenAplicacionService = require('../src/backend/services/OrdenAplicacionService');
const NotaSalidaService = require('../src/backend/services/NotaSalidaService');
const DevolucionService = require('../src/backend/services/DevolucionService');
const DescargoService = require('../src/backend/services/DescargoService');

const args = process.argv.slice(2);
const APLICAR = args.includes('--aplicar');
const INGRESAR_FALTANTE = args.includes('--ingresar-faltante');
const SOLO_OA = args.includes('--solo-oa');
const AREA_PAPEL = args.includes('--area-papel');
const RAIZ = (args.find(a => a.startsWith('--raiz=')) || '').slice(7)
    || path.resolve(__dirname, '../_archivo/04_datos_campo/Rio_Verde_2026/luis_archivos');
const CICLOS = args.filter(a => /^\d+$/.test(a));
// --ejecutor=35:lparaba,36:emejia
const EJECUTOR_POR_CICLO = Object.fromEntries(
    ((args.find(a => a.startsWith('--ejecutor=')) || '').slice(11)).split(',')
        .map(par => par.split(':').map(s => s.trim())).filter(([n, u]) => n && u)
);
const MARGEN_INGRESO = 0.20; // el ingreso de prueba deja un 20 % de lo despachado de sobra

// Nombres del papel que no coinciden con un único producto del inventario
const ALIAS_PRODUCTO = {
    'CITRO': 'Citro de 5 lt',
    'SMART FOIL': 'Smartfoil',
    'BACILUS SUBTILIS': 'Bionipetu subtilis',   // la NS 37 en papel dice BIONIPETU SUBTILIS
    'BACILLUS SUBTILIS': 'Bionipetu subtilis'
};
// Nombres del papel → usuario del sistema
const ALIAS_USUARIO = {
    'FRANKLIN': 'franklin', 'FRANKLIN SOLIZ': 'franklin',
    'EDWIN MEJIA': 'emejia', 'EDWIN MEJIA ARNEZ': 'emejia',
    'LEONARDO': 'lparaba', 'LEONARDO PARABA': 'lparaba', 'LEONARDO PARABA PEDRAZA': 'lparaba'
};

// ─── Lectura de Excel ─────────────────────────────────────────────────────────
const texto = v => (v === undefined || v === null) ? '' : String(v).replace(/\s+/g, ' ').trim();
const numero = v => (typeof v === 'number' && Number.isFinite(v)) ? v : (parseFloat(String(v || '').replace(',', '.')) || 0);
const fechaISO = v => (v instanceof Date && !isNaN(v)) ? v.toISOString().slice(0, 10) : null;

function abrir(rel) {
    const ruta = path.join(RAIZ, rel);
    if (!fs.existsSync(ruta)) throw new Error(`No existe el archivo: ${ruta}`);
    const wb = XLSX.readFile(ruta, { cellDates: true });
    return { ruta, wb };
}
const celda = (hoja, ref) => hoja[ref] ? hoja[ref].v : undefined;

function filas(hoja, desde, hasta, colProd, colCant, colArea, colDosis) {
    const out = [];
    for (let r = desde; r <= hasta; r++) {
        const nombre = texto(celda(hoja, colProd + r));
        if (!nombre || /^(PRODUCTOS?|ITEM)$/i.test(nombre)) continue;
        out.push({
            nombre, cantidad: numero(celda(hoja, colCant + r)),
            area: colArea ? numero(celda(hoja, colArea + r)) : null,
            dosis: colDosis ? numero(celda(hoja, colDosis + r)) || null : null
        });
    }
    return out;
}

function leerOA(hOA) {
    return {
        numero: texto(celda(hOA, 'E2')), fecha: fechaISO(celda(hOA, 'B6')),
        campania: texto(celda(hOA, 'E7')), tecnico: texto(celda(hOA, 'E8')),
        tiempo: texto(celda(hOA, 'B8')), lotes: texto(celda(hOA, 'B9')),
        cultivo: texto(celda(hOA, 'E9')), variedad: texto(celda(hOA, 'B10')),
        boquilla: texto(celda(hOA, 'E10')), caudal: numero(celda(hOA, 'B11')) || null,
        maquina: texto(celda(hOA, 'E11')), ejecuta: texto(celda(hOA, 'E30')),
        operador: texto(celda(hOA, 'E33')),
        // Productos desde la fila 16; las celdas de abajo (E30, E33) son firmas
        productos: filas(hOA, 16, 28, 'B', 'F', 'D', 'E')
    };
}

function leerCiclo(n) {
    const oa = abrir(`1. ORDEN DE APLICACION/${n}. ORDEN DE APLICACION - copia.xlsx`);
    if (SOLO_OA) return { n, oa: leerOA(oa.wb.Sheets['ORDEN DE APLICACION']), ns: { productos: [] }, da: { productos: [] }, dev: { productos: [] } };
    const ns = abrir(`2. NOTA DE SALIDA/${n}. NOTA DE SALIDA - copia - copia.xlsx`);
    const da = abrir(`4. DESCARGO/${n}. DESCARGO DE AGROQUIMICOS-SEMILLAS - copia.xlsx`);
    const dev = abrir(`3. DEVOLUCION/${n}. DEVOLUCIÓN.xlsx`);

    const hOA = oa.wb.Sheets['ORDEN DE APLICACION'];
    const hNS = ns.wb.Sheets[ns.wb.SheetNames[0]];
    const hDA = da.wb.Sheets[da.wb.SheetNames[0]];
    const hDEV = dev.wb.Sheets[dev.wb.SheetNames[0]];

    return {
        n,
        oa: leerOA(hOA),
        ns: {
            numero: texto(celda(hNS, 'G2') || celda(hNS, 'H2')), fecha: fechaISO(celda(hNS, 'B8')),
            productos: filas(hNS, 15, 25, 'B', 'E')
        },
        da: {
            numero: texto(celda(hDA, 'F2')), fecha: fechaISO(celda(hDA, 'C6')), lotes: texto(celda(hDA, 'C9')),
            productos: filas(hDA, 14, 23, 'C', 'G', 'E')
        },
        dev: {
            numero: texto(celda(hDEV, 'E2')), fecha: fechaISO(celda(hDEV, 'B6')),
            observacion: texto(celda(hDEV, 'C27')),
            productos: filas(hDEV, 13, 22, 'B', 'E')
        }
    };
}

// ─── Resolución contra la base ───────────────────────────────────────────────
const clave = s => texto(s).toUpperCase();

async function cargarCatalogos() {
    const productos = (await db.query(`
        SELECT p.id, p.nombre, u.codigo AS unidad, COALESCE(ist.stock_total, 0)::float AS stock
        FROM productos p LEFT JOIN inventario_stock ist ON ist.producto_id = p.id
        LEFT JOIN unidades_medida u ON u.id = p.unidad_medida_id WHERE p.activo`)).rows;
    const lotes = (await db.query(`
        SELECT id, nombre, COALESCE((metadatos->>'area_ha')::numeric, 0)::float AS ha
        FROM lotes_mapa WHERE activo`)).rows;
    const usuarios = (await db.query(`SELECT id, username, nombre_completo, rol FROM usuarios WHERE activo`)).rows;
    return { productos, lotes, usuarios };
}

function resolverProducto(nombre, productos) {
    const k = clave(ALIAS_PRODUCTO[clave(nombre)] || nombre);
    const exacto = productos.filter(p => clave(p.nombre) === k);
    if (exacto.length === 1) return exacto[0];
    const empieza = productos.filter(p => clave(p.nombre).startsWith(k));
    if (empieza.length === 1) return empieza[0];
    return null;
}

/** Mismo criterio que el formulario: "A3P-B3 AL B7", "Z1-2-6-7" */
function resolverLotes(textoLotes, lotes) {
    const porNombre = new Map(lotes.map(l => [clave(l.nombre), l]));
    const elegidos = new Map();
    const faltan = [];
    const agregar = (nombre) => {
        const k = clave(nombre);
        if (porNombre.has(k)) { elegidos.set(porNombre.get(k).id, porNombre.get(k)); return true; }
        const variantes = lotes.filter(l => clave(l.nombre).startsWith(k) && /^\D/.test(clave(l.nombre).slice(k.length)));
        variantes.forEach(l => elegidos.set(l.id, l));
        return variantes.length > 0;
    };
    let letra = '';
    for (const pieza of String(textoLotes || '').split(/[,;\n]+|-/).map(s => s.trim()).filter(Boolean)) {
        const r = pieza.match(/^([A-Za-z]*)\s*(\d+)\s*(?:al|a|\.\.)\s*([A-Za-z]*)\s*(\d+)$/i);
        if (r) {
            const L = (r[1] || r[3] || letra).toUpperCase();
            for (let i = Math.min(+r[2], +r[4]); i <= Math.max(+r[2], +r[4]); i++) if (!agregar(L + i)) faltan.push(L + i);
            letra = L;
            continue;
        }
        const nombre = /^\d+[A-Za-z]?$/.test(pieza) ? letra + pieza : pieza;
        if (!agregar(nombre)) faltan.push(nombre);
        const m = nombre.match(/^[A-Za-z]+/);
        if (m) letra = m[0].toUpperCase();
    }
    return { lotes: [...elegidos.values()], faltan };
}

function resolverUsuario(nombrePapel, usuarios) {
    const k = clave(nombrePapel);
    const username = ALIAS_USUARIO[k];
    if (username) return usuarios.find(u => u.username === username) || null;
    return usuarios.find(u => clave(u.nombre_completo) === k) || null;
}

const comoUsuario = u => ({ id: u.id, username: u.username, nombre_completo: u.nombre_completo, rol: u.rol });
const r2 = x => Math.round(x * 1000) / 1000;

// ─── Plan por ciclo ──────────────────────────────────────────────────────────
function planificar(c, cat) {
    const problemas = [];
    const avisos = [];

    const franklin = cat.usuarios.find(u => u.username === 'franklin');
    const mayerly = cat.usuarios.find(u => u.rol === 'administrador');
    if (!franklin) problemas.push('No existe el usuario franklin');
    if (!mayerly) problemas.push('No existe un usuario con rol administrador (Mayerly)');

    let ejecutor;
    if (EJECUTOR_POR_CICLO[c.n]) {
        ejecutor = cat.usuarios.find(u => u.username === EJECUTOR_POR_CICLO[c.n]) || null;
        if (!ejecutor) problemas.push(`El ejecutor indicado "${EJECUTOR_POR_CICLO[c.n]}" no es un usuario activo`);
        else if (c.oa.ejecuta && clave(c.oa.ejecuta) !== clave(ejecutor.nombre_completo)) {
            avisos.push(`Ejecuta ${ejecutor.nombre_completo} (en el papel: ${c.oa.ejecuta})`);
        }
    } else {
        ejecutor = resolverUsuario(c.oa.ejecuta, cat.usuarios);
        if (!ejecutor && c.oa.ejecuta) avisos.push(`"${c.oa.ejecuta}" (ejecuta) no es usuario del sistema: ejecuta Franklin`);
    }
    if (ejecutor && franklin && ejecutor.id === franklin.id) ejecutor = null;

    // Número del papel (corrige la letra O escrita en lugar de cero: "O32" → "032")
    const numeroOA = c.oa.numero.replace(/-O(\d)/, '-0$1');
    if (!/^OA-(V-\d{2}\/\d{2}|INV-\d{2})-\d+$/.test(numeroOA)) {
        avisos.push(`El número del papel "${c.oa.numero}" no tiene el formato esperado: el sistema asigna uno`);
    }

    const lotesRes = resolverLotes(c.oa.lotes, cat.lotes);
    if (lotesRes.faltan.length) avisos.push(`Lotes que no están en el mapa: ${lotesRes.faltan.join(', ')}`);
    const areaExcel = Math.max(...c.oa.productos.map(p => p.area || 0), 0);
    let lotes = lotesRes.lotes.map(l => ({ lote: l.nombre, hectareas: l.ha, lote_mapa_id: l.id }));
    if (!lotes.length) {
        lotes = [{ lote: c.oa.lotes || `Ciclo ${c.n}`, hectareas: areaExcel }];
        avisos.push(`Sin lotes del mapa: se usa "${c.oa.lotes}" con ${areaExcel} ha del papel`);
    }
    let areaMapa = r2(lotes.reduce((s, l) => s + l.hectareas, 0));
    if (Math.abs(areaMapa - areaExcel) > 0.5) avisos.push(`Área: ${areaMapa} ha según el mapa vs ${areaExcel} ha en el papel (se respeta el volumen del papel)`);

    // --area-papel: el lote no se siembra entero (barbecho, monturas); manda el área
    // del papel, repartida entre los lotes según su tamaño en el mapa
    if (AREA_PAPEL && areaExcel > 0 && areaMapa > 0 && Math.abs(areaMapa - areaExcel) > 0.5) {
        const factor = areaExcel / areaMapa;
        lotes = lotes.map(l => ({ ...l, hectareas: Math.round(l.hectareas * factor * 100) / 100 }));
        const dif = r2(areaExcel - lotes.reduce((s, l) => s + l.hectareas, 0));
        lotes[lotes.length - 1].hectareas = r2(lotes[lotes.length - 1].hectareas + dif);   // cuadra el redondeo
        avisos.push(`Se usan las ${areaExcel} ha del papel repartidas por tamaño de lote (los lotes suman ${areaMapa} ha en el mapa)`);
        c.areaLotesMapa = areaMapa;
        areaMapa = areaExcel;
    }

    if (SOLO_OA) return planificarSoloOA({ c, franklin, mayerly, ejecutor, numeroOA, lotes, areaMapa, areaExcel, problemas, avisos }, cat);

    // Productos: los de la NS mandan (es lo que salió de bodega)
    const lineas = [];
    const nombres = new Set([...c.oa.productos, ...c.ns.productos].map(p => clave(p.nombre)));
    for (const k of nombres) {
        const enOA = c.oa.productos.find(p => clave(p.nombre) === k);
        const enNS = c.ns.productos.find(p => clave(p.nombre) === k);
        const enDA = c.da.productos.find(p => clave(p.nombre) === k);
        const enDEV = c.dev.productos.find(p => clave(p.nombre) === k);
        const prod = resolverProducto(k, cat.productos);
        if (!prod) { problemas.push(`Producto "${k}" no está (o es ambiguo) en el inventario`); continue; }
        const linea = {
            papel: k, prod,
            pedidoPapel: enOA ? enOA.cantidad : 0,
            despachado: enNS ? enNS.cantidad : 0,
            aplicado: enDA ? enDA.cantidad : 0,
            devueltoPapel: enDEV ? enDEV.cantidad : 0
        };
        // La OA pide lo que realmente salió de bodega
        linea.pedido = enNS ? linea.despachado : linea.pedidoPapel;
        linea.sobra = r2(linea.despachado - linea.aplicado);
        if (!enOA) avisos.push(`${k}: salió en la NS pero no estaba en la OA`);
        if (!enNS) avisos.push(`${k}: estaba en la OA pero no salió en la NS`);
        if (enOA && enNS && Math.abs(linea.pedidoPapel - linea.despachado) > 0.001) {
            avisos.push(`${k}: la OA en papel pedía ${linea.pedidoPapel}; se usa lo que salió de bodega (${linea.despachado})`);
        }
        if (Math.abs(linea.sobra - linea.devueltoPapel) > 0.001) {
            avisos.push(`${k}: salida ${linea.despachado} − aplicado ${linea.aplicado} = ${linea.sobra}, pero la devolución en papel dice ${linea.devueltoPapel}`);
        }
        if (linea.aplicado > linea.despachado + 0.001) problemas.push(`${k}: se aplicó ${linea.aplicado}, más de lo que salió (${linea.despachado})`);
        linea.faltante = r2(Math.max(0, linea.despachado - prod.stock));
        // Ingreso de prueba: lo que falta + 20 % de lo despachado, redondeado hacia arriba
        linea.ingreso = linea.faltante > 0 ? Math.ceil(linea.faltante + linea.despachado * MARGEN_INGRESO) : 0;
        if (linea.faltante > 0 && !INGRESAR_FALTANTE) {
            problemas.push(`${k} (${prod.nombre}): la NS saca ${linea.despachado} y hay ${prod.stock} en stock — falta ${linea.faltante}`);
        }
        lineas.push(linea);
    }
    if (c.da.fecha && c.oa.fecha && c.da.fecha < c.oa.fecha) avisos.push(`Fecha del descargo (${c.da.fecha}) es anterior a la OA (${c.oa.fecha}); se usa la de la NS`);

    return { c, franklin, mayerly, ejecutor, numeroOA, lotes, areaMapa, lineas, problemas, avisos };
}

/**
 * Solo la OA: productos y dosis del papel. La cantidad pedida la calcula el
 * sistema (dosis × ha de los lotes), como cuando Franklin la carga a mano; si
 * el mapa no da las mismas ha que el papel, se avisa la diferencia.
 */
function planificarSoloOA(base, cat) {
    const { c, problemas, avisos, areaMapa } = base;
    const lineas = [];
    for (const p of c.oa.productos) {
        const prod = resolverProducto(p.nombre, cat.productos);
        if (!prod) { problemas.push(`Producto "${p.nombre}" no está (o es ambiguo) en el inventario`); continue; }
        const dosis = p.dosis || (p.area ? p.cantidad / p.area : null);
        if (!dosis) { problemas.push(`${p.nombre}: el papel no trae dosis`); continue; }
        const pedido = r2(dosis * areaMapa);
        if (Math.abs(pedido - p.cantidad) > 0.01) avisos.push(`${p.nombre}: papel ${p.cantidad} (${p.area} ha × ${dosis}); con ${areaMapa} ha del mapa pide ${pedido}`);
        if (prod.stock < pedido) avisos.push(`${prod.nombre}: pide ${pedido} y hay ${prod.stock} en stock — Mayerly lo verá al hacer la Nota de Salida`);
        lineas.push({ papel: clave(p.nombre), prod, dosis, pedido, pedidoPapel: p.cantidad, despachado: 0, aplicado: 0, sobra: 0, faltante: 0, ingreso: 0 });
    }
    return { ...base, lineas };
}

async function ejecutarSoloOA(plan, svc) {
    const { c, franklin, ejecutor, lotes, lineas } = plan;
    const ro = await svc.ordenService.crear({
        // Sin número: el sistema da el correlativo que sigue (OA-V-25/26-NNN)
        fecha_orden: c.oa.fecha, campania: /INV/i.test(c.oa.campania) ? 'INVIERNO' : 'VERANO',
        cultivo: c.oa.cultivo.toLowerCase(), variedad: c.oa.variedad, fecha_ejecucion: c.oa.fecha,
        tipo_proceso: 'fumigacion', estado: 'pendiente',
        auxiliar_id: ejecutor ? ejecutor.id : null, auxiliar_nombre: ejecutor ? ejecutor.nombre_completo : '',
        datos_proceso: { boquilla: c.oa.boquilla || '', caudal: c.oa.caudal || null, maquinaria: c.oa.maquina || '' },
        comentarios_supervisor: `Cargada desde el papel ${c.oa.numero}. Lote(s) en papel: ${c.oa.lotes}. ` +
            `Máquina: ${c.oa.maquina || '—'}. Boquilla: ${c.oa.boquilla || '—'}. Caudal: ${c.oa.caudal || '—'} L/ha. ` +
            `Ejecuta en papel: ${c.oa.ejecuta || '—'}. Operador: ${c.oa.operador || '—'}.` +
            (c.areaLotesMapa ? ` Área sembrada según el papel: ${plan.areaMapa} ha; los lotes suman ${c.areaLotesMapa} ha en el mapa (barbecho/monturas), por eso las ha por lote son proporcionales: las reales se escriben en el descargo.` : ''),
        lotes,
        productos: lineas.map(l => ({ nombre: l.prod.nombre, dosis: l.dosis, unidad: l.prod.unidad || 'L', cantidad_total: l.pedido }))
    }, comoUsuario(franklin));
    if (!ro.success) throw new Error('OA: ' + (ro.error || (ro.errores || []).join('; ')));
    const oa = ro.orden;
    return [`OA ${oa.numero_orden} (papel ${c.oa.numero}) emitida por Franklin — ${oa.estado}, ${oa.area_total} ha, ${lineas.length} productos. Lista para que Mayerly haga la Nota de Salida.`];
}

// ─── Ejecución ───────────────────────────────────────────────────────────────
async function ejecutar(plan, svc) {
    const { c, franklin, mayerly, ejecutor, numeroOA, lotes, areaMapa, lineas } = plan;
    const uFranklin = comoUsuario(franklin), uMayerly = comoUsuario(mayerly);
    const uEjecutor = ejecutor ? comoUsuario(ejecutor) : uFranklin;
    const pasos = [];
    const falla = (paso, r) => { throw new Error(`${paso}: ${r.error || (r.errores || []).join('; ') || 'error desconocido'}`); };

    // 0. Ingreso de prueba por lo que falte + margen (solo con --ingresar-faltante)
    for (const l of lineas.filter(x => x.ingreso > 0)) {
        await svc.productoRepository.actualizarStock(l.prod.id, l.ingreso, 'ingreso', {
            motivo: `Ingreso de prueba para ${c.ns.numero || 'NS ciclo ' + c.n} (faltaban ${l.faltante})`,
            documentoTipo: 'PRUEBA', usuarioId: mayerly.id
        });
        pasos.push(`Ingreso de prueba ${l.prod.nombre} +${l.ingreso} (faltaban ${l.faltante})`);
    }

    // 1. OA emitida por Franklin (queda aprobada) con el número del papel.
    //    Dosis = lo que salió de bodega / ha del mapa
    const pedidoPapel = lineas.filter(l => Math.abs(l.pedidoPapel - l.pedido) > 0.001)
        .map(l => `${l.prod.nombre} ${l.pedidoPapel}`).join(', ');
    const ro = await svc.ordenService.crear({
        numero_orden: /^OA-(V-\d{2}\/\d{2}|INV-\d{2})-\d+$/.test(numeroOA) ? numeroOA : undefined,
        fecha_orden: c.oa.fecha, campania: /INV/i.test(c.oa.campania) ? 'INVIERNO' : 'VERANO',
        cultivo: c.oa.cultivo.toLowerCase(), variedad: c.oa.variedad, fecha_ejecucion: c.oa.fecha,
        tipo_proceso: 'fumigacion', estado: 'pendiente',
        auxiliar_id: ejecutor ? ejecutor.id : null, auxiliar_nombre: ejecutor ? ejecutor.nombre_completo : '',
        comentarios_supervisor: `Carga de prueba desde papel ${c.oa.numero}. Lote(s) en papel: ${c.oa.lotes}. ` +
            `Máquina: ${c.oa.maquina || '—'}. Boquilla: ${c.oa.boquilla || '—'}. Ejecuta en papel: ${c.oa.ejecuta || '—'}. Operador: ${c.oa.operador || '—'}.` +
            (pedidoPapel ? ` La OA en papel pedía: ${pedidoPapel}.` : ''),
        lotes,
        productos: lineas.filter(l => l.pedido > 0).map(l => ({
            nombre: l.prod.nombre, dosis: l.pedido / areaMapa, unidad: l.prod.unidad || 'L', cantidad_total: l.pedido
        }))
    }, uFranklin);
    if (!ro.success) falla('OA', ro);
    const oa = ro.orden;
    pasos.push(`OA ${oa.numero_orden} (papel ${c.oa.numero}) emitida — ${oa.estado}`);

    // 2. NS emitida por Mayerly: descuenta stock
    const rn = await svc.nsService.crearDesdeOrden(oa.id, {
        fecha_emision: c.ns.fecha || c.oa.fecha,
        observaciones: `Carga de prueba desde papel ${c.ns.numero}`,
        items: lineas.filter(l => l.despachado > 0).map(l => ({
            producto_id: l.prod.id, producto_nombre: l.prod.nombre, unidad: l.prod.unidad || 'L',
            cantidad_solicitada: l.pedido, cantidad_despachada: l.despachado
        }))
    }, uMayerly);
    if (!rn.success) falla('NS', rn);
    const ns = rn.nota;
    pasos.push(`NS ${ns.numero_ns} (papel ${c.ns.numero}) despachada`);
    const re = await svc.nsService.registrarEntrega(ns.id, {}, uMayerly);
    if (!re.success) falla('Entrega NS', re);
    pasos.push(`NS ${ns.numero_ns} entregada`);

    // 3. Descargo del técnico → registrado (genera la devolución si sobró)
    const rd = await svc.daService.crearDesdeOrden(oa.id, {
        numero_oa: oa.numero_orden,
        fecha_aplicacion: (c.da.fecha && c.da.fecha >= (c.oa.fecha || '')) ? c.da.fecha : (c.ns.fecha || c.oa.fecha),
        lotes_aplicados: c.da.lotes || c.oa.lotes, area_aplicada: areaMapa,
        maquinaria_utilizada: c.oa.maquina, boquilla: c.oa.boquilla, caudal_lt_ha: c.oa.caudal,
        tiempo_humedad: c.oa.tiempo, operadores_campo: c.oa.operador,
        observaciones: `Carga de prueba desde papel ${c.da.numero}`,
        productos_aplicados: lineas.filter(l => l.despachado > 0).map(l => ({
            nombre: l.prod.nombre, producto_id: l.prod.id,
            cantidad_despachada: l.despachado, cantidad_aplicada: l.aplicado,
            cantidad_devuelta: Math.max(0, l.sobra), dosis_real: areaMapa ? l.aplicado / areaMapa : null
        }))
    }, uEjecutor);
    if (!rd.success) falla('Descargo', rd);
    const da = rd.descargo;
    const rr = await svc.daService.registrar(da.id, {}, uEjecutor);
    if (!rr.success) falla('Registrar descargo', rr);
    pasos.push(`Descargo ${da.numero_da} (papel ${c.da.numero}) enviado a Mayerly`);

    // 4. OK de Mayerly al descargo (cierra la OA, no mueve stock)
    const rv = await svc.daService.validar(da.id, uMayerly);
    if (!rv.success) falla('Validar descargo', rv);
    pasos.push(`Descargo ${da.numero_da} validado por Mayerly — OA ejecutada`);

    // 5. Devolución automática (si sobró) aprobada por Mayerly: reingresa stock
    const daFinal = await svc.daRepository.obtenerPorId(da.id);
    if (daFinal.devolucion_id) {
        const ra = await svc.devService.aprobarYProcesar(daFinal.devolucion_id, {}, uMayerly);
        if (!ra.success) falla('Aprobar devolución', ra);
        pasos.push(`Devolución ${daFinal.numero_dev} (papel ${c.dev.numero}) aprobada — sobrante de vuelta en stock`);
    } else {
        pasos.push(`Sin devolución (papel: ${c.dev.observacion || 'sin productos'})`);
    }
    return pasos;
}

// ─── Principal ───────────────────────────────────────────────────────────────
async function main() {
    if (!CICLOS.length) throw new Error('Indique los ciclos a cargar, p. ej.: 35 36');
    const cat = await cargarCatalogos();

    const svc = {};
    svc.ordenRepository = new OrdenAplicacionRepository();
    svc.productoRepository = new ProductoRepository();
    svc.nsRepository = new NotaSalidaRepository();
    svc.devRepository = new DevolucionRepository();
    svc.daRepository = new DescargoRepository();
    svc.ordenService = new OrdenAplicacionService(svc.ordenRepository, svc.productoRepository);
    svc.nsService = new NotaSalidaService(svc.nsRepository, svc.ordenRepository, svc.productoRepository);
    svc.devService = new DevolucionService(svc.devRepository, svc.nsRepository, svc.productoRepository);
    svc.daService = new DescargoService(svc.daRepository, svc.ordenRepository, svc.nsRepository, svc.devRepository, svc.productoRepository);

    if (SOLO_OA) {
        const { siguienteNumeroOA } = require('../src/backend/utils/numeracion');
        console.log(`\n${APLICAR ? 'CARGA DE ÓRDENES (solo OA)' : 'SIMULACIÓN solo OA (sin --aplicar no se escribe nada)'}`);
        const planes = CICLOS.map(n => planificar(leerCiclo(n), cat));
        let hay = false;
        for (const p of planes) {
            const sig = await siguienteNumeroOA(db, /INV/i.test(p.c.oa.campania) ? 'INVIERNO' : 'VERANO', p.c.oa.fecha);
            console.log(`\n══ Ciclo ${p.c.n}: papel ${p.c.oa.numero} → en el sistema ${sig.numeroOrden} · ${p.c.oa.fecha} · ${p.c.oa.cultivo} ${p.c.oa.variedad}`);
            console.log(`   Lotes "${p.c.oa.lotes}" → ${p.lotes.map(l => `${l.lote} (${l.hectareas})`).join(', ')} = ${p.areaMapa} ha (papel ${Math.max(...p.c.oa.productos.map(x => x.area || 0), 0)} ha)`);
            console.log(`   Ejecuta: ${p.ejecutor ? p.ejecutor.nombre_completo : 'Franklin'}`);
            console.log('   Producto (papel → inventario)            Dosis   Pide   Papel   Stock hoy');
            for (const l of p.lineas) console.log(`   ${(l.papel + ' → ' + l.prod.nombre).padEnd(40)} ${String(l.dosis).padStart(6)} ${String(l.pedido).padStart(7)} ${String(l.pedidoPapel).padStart(7)} ${String(l.prod.stock).padStart(10)}`);
            p.avisos.forEach(a => console.log(`   aviso: ${a}`));
            p.problemas.forEach(a => console.log(`   ✗ ${a}`));
            if (p.problemas.length) hay = true;
        }
        if (!APLICAR) { console.log(`\n${hay ? 'Hay problemas (ver ✗).' : 'Todo listo.'} Para cargar: agregue --aplicar.`); return; }
        if (hay) throw new Error('No se cargó nada: corrija los problemas marcados con ✗');
        for (const p of planes) (await ejecutarSoloOA(p, svc)).forEach(t => console.log(`   ✓ ${t}`));
        return;
    }

    console.log(`\n${APLICAR ? 'CARGA DE FLUJOS' : 'SIMULACIÓN (sin --aplicar no se escribe nada)'}${INGRESAR_FALTANTE ? ' · con ingreso de prueba por faltantes' : ''}`);
    console.log(`Carpeta: ${RAIZ}`);

    const planes = CICLOS.map(n => planificar(leerCiclo(n), cat));
    let hayProblemas = false;
    for (const p of planes) {
        console.log(`\n══ Ciclo ${p.c.n}: ${p.c.oa.numero} · ${p.c.oa.cultivo || '—'} · lotes "${p.c.oa.lotes}" → ${p.lotes.map(l => l.lote).join(', ')} (${p.areaMapa} ha)`);
        console.log(`   Ejecuta: ${p.ejecutor ? p.ejecutor.nombre_completo : 'Franklin'}`);
        console.log('   Producto (papel → inventario)        OA pide   NS saca   Aplicado   Sobra   Stock hoy');
        for (const l of p.lineas) {
            console.log(`   ${(l.papel + ' → ' + l.prod.nombre).padEnd(36)} ${String(l.pedido).padStart(8)} ${String(l.despachado).padStart(9)} ${String(l.aplicado).padStart(10)} ${String(l.sobra).padStart(7)} ${String(l.prod.stock).padStart(10)}${l.faltante > 0 ? '  ← falta ' + l.faltante + (INGRESAR_FALTANTE ? ', ingreso de prueba +' + l.ingreso : '') : ''}`);
        }
        p.avisos.forEach(a => console.log(`   aviso: ${a}`));
        p.problemas.forEach(a => console.log(`   ✗ ${a}`));
        if (p.problemas.length) hayProblemas = true;
    }

    if (!APLICAR) {
        console.log(`\n${hayProblemas ? 'Hay problemas que impiden cargar (ver ✗). ' : 'Todo listo. '}Para cargar: agregue --aplicar${hayProblemas ? ' (y --ingresar-faltante si falta stock)' : ''}.`);
        return;
    }
    if (hayProblemas) throw new Error('No se cargó nada: corrija los problemas marcados con ✗');

    const ids = [...new Set(planes.flatMap(p => p.lineas.map(l => l.prod.id)))];
    const stockDe = async () => Object.fromEntries((await db.query(
        'SELECT producto_id, stock_total::float s FROM inventario_stock WHERE producto_id = ANY($1)', [ids])).rows.map(r => [r.producto_id, r.s]));
    const antes = await stockDe();

    for (const p of planes) {
        console.log(`\n── Cargando ciclo ${p.c.n}`);
        const pasos = await ejecutar(p, svc);
        pasos.forEach(s => console.log(`   ✓ ${s}`));
    }

    const despues = await stockDe();
    console.log('\n══ Impacto en el inventario');
    console.log('   Producto                     Antes      Después    Cambio   Esperado (−aplicado + ingreso de prueba)');
    for (const id of ids) {
        const lineas = planes.flatMap(p => p.lineas.filter(l => l.prod.id === id));
        const esperado = r2(lineas.reduce((s, l) => s - l.aplicado + (INGRESAR_FALTANTE ? l.ingreso : 0), 0));
        const cambio = r2(despues[id] - antes[id]);
        console.log(`   ${lineas[0].prod.nombre.padEnd(24)} ${String(antes[id]).padStart(9)} ${String(despues[id]).padStart(10)} ${String(cambio).padStart(9)}   ${esperado} ${Math.abs(cambio - esperado) < 0.001 ? '✓' : '✗ NO CUADRA'}`);
    }
}

// Lo usa también crear-oa-desde-descargo.js
module.exports = { resolverLotes, resolverUsuario, cargarCatalogos, comoUsuario, texto, numero, fechaISO };

if (require.main === module) {
    main()
        .then(() => db.closePool())
        .catch(async (err) => {
            console.error('\nError:', err.message);
            await db.closePool();
            process.exit(1);
        });
}

/**
 * Numeración de documentos igual que en el papel de Río Verde.
 *
 *   Verano 25/26  →  OA-V-25/26-035 · SP-V-25/26-035 · DES-VER-25/26-035 · DEV-VER-25/26-035
 *   Invierno 26   →  OA-INV-26-090  · SP-INV-26-090  · DES-INV-26-090    · DEV-INV-26-090
 *
 * La OA lleva el correlativo de la campaña; la NS, el descargo y la devolución
 * de esa OA heredan su número (solo cambia el prefijo), como en las hojas.
 * La campaña de verano cruza el año: de julio a junio (enero 2026 = 25/26).
 */
'use strict';

const yy = (anio) => String(anio).slice(-2);

/**
 * Serie de la campaña para una fecha.
 * @param {string} campania 'VERANO' | 'INVIERNO'
 * @param {string|Date} [fecha] fecha de la orden (por defecto hoy)
 * @returns {{ oa: string, doc: string }} p. ej. { oa: 'V-25/26', doc: 'VER-25/26' }
 */
function serieCampania(campania, fecha) {
    const d = fecha ? new Date(fecha) : new Date();
    const anio = d.getUTCFullYear();
    if (String(campania).toUpperCase().startsWith('VER')) {
        const inicio = d.getUTCMonth() + 1 >= 7 ? anio : anio - 1;
        const s = `${yy(inicio)}/${yy(inicio + 1)}`;
        return { oa: `V-${s}`, doc: `VER-${s}` };
    }
    return { oa: `INV-${yy(anio)}`, doc: `INV-${yy(anio)}` };
}

const PATRON_OA = /^OA-(V-\d{2}\/\d{2}|INV-\d{2})-(\d+)$/;

/**
 * Número de la NS / descargo / devolución que corresponde a una OA.
 * Devuelve null si la OA tiene un número de formato antiguo.
 * @param {'NS'|'DA'|'DEV'} tipo
 */
function numeroDerivado(tipo, numeroOA) {
    const m = PATRON_OA.exec(String(numeroOA || '').trim());
    if (!m) return null;
    const serieOA = m[1];
    const serieDoc = serieOA.startsWith('V-') ? 'VER-' + serieOA.slice(2) : serieOA;
    const n = m[2];
    if (tipo === 'NS') return `SP-${serieOA}-${n}`;
    if (tipo === 'DA') return `DES-${serieDoc}-${n}`;
    if (tipo === 'DEV') return `DEV-${serieDoc}-${n}`;
    return null;
}

/**
 * Siguiente número de OA de la campaña: uno más que el mayor existente,
 * así no choca con órdenes del papel cargadas con su número original.
 * @param {{query: Function}} conexion db o client de pg
 */
async function siguienteNumeroOA(conexion, campania, fecha) {
    const serie = serieCampania(campania, fecha).oa;
    const { rows } = await conexion.query(
        `SELECT COALESCE(MAX(substring(numero_orden FROM '(\\d+)$')::int), 0) AS ultimo
         FROM ordenes WHERE numero_orden LIKE $1`,
        [`OA-${serie}-%`]
    );
    const contador = rows[0].ultimo + 1;
    return { numeroOrden: `OA-${serie}-${String(contador).padStart(3, '0')}`, contador, serie };
}

/**
 * Los borradores no ocupan el correlativo de la campaña: llevan un número
 * provisional (BORRADOR-1, BORRADOR-2…) y reciben el número oficial al emitirse.
 * Así una orden emitida mientras otra sigue en borrador no salta números, y el
 * borrador, al emitirse, toma el siguiente libre (nunca uno repetido).
 */
const PREFIJO_BORRADOR = 'BORRADOR-';

function esNumeroBorrador(numero) {
    return String(numero || '').startsWith(PREFIJO_BORRADOR);
}

async function numeroBorrador(conexion) {
    const { rows } = await conexion.query(
        `SELECT COALESCE(MAX(substring(numero_orden FROM '^BORRADOR-(\\d+)$')::int), 0) AS ultimo
         FROM ordenes WHERE numero_orden LIKE 'BORRADOR-%'`
    );
    return PREFIJO_BORRADOR + (rows[0].ultimo + 1);
}

/**
 * Devuelve `base` si no está usado en tabla.columna; si no, base-2, base-3…
 * (p. ej. una segunda devolución de la misma OA).
 */
async function numeroLibre(conexion, tabla, columna, base) {
    let candidato = base;
    for (let i = 2; i < 100; i++) {
        const { rows } = await conexion.query(`SELECT 1 FROM ${tabla} WHERE ${columna} = $1 LIMIT 1`, [candidato]);
        if (!rows.length) return candidato;
        candidato = `${base}-${i}`;
    }
    throw new Error(`No hay número libre para ${base}`);
}

module.exports = { serieCampania, numeroDerivado, siguienteNumeroOA, numeroLibre, esNumeroBorrador, numeroBorrador };

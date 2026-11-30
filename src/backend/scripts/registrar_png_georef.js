#!/usr/bin/env node
/**
 * registrar_png_georef.js
 *
 * Registra un PNG georreferenciado que ya está copiado a mano en el servidor
 * (por scp/sftp), sin pasar por el navegador ni por el límite de subida de
 * nginx. Calcula los bounds a partir del world file (.pgw/.wld) igual que lo
 * hace el módulo "PNG Georreferenciado" del editor de mapas en el navegador,
 * y deja el archivo listo en uploads/rasters/ para que aparezca en esa lista.
 *
 * Uso:
 *   node src/backend/scripts/registrar_png_georef.js <archivo.png> <archivo.pgw> [--utm]
 *
 * --utm  : el world file trae coordenadas UTM 20S en metros (caso normal en
 *          esta finca). Sin esa bandera, se asume que ya vienen en grados.
 */

const fs = require('fs');
const path = require('path');

const [, , pngArgPath, pgwArgPath, ...flags] = process.argv;
const esUtm = flags.includes('--utm');

if (!pngArgPath || !pgwArgPath) {
    console.error('Uso: node registrar_png_georef.js <archivo.png> <archivo.pgw> [--utm]');
    process.exit(1);
}

const rastersDir = path.join(__dirname, '../../../uploads/rasters');
fs.mkdirSync(rastersDir, { recursive: true });

// ─── Dimensiones del PNG, leídas de su cabecera IHDR (sin librerías) ─────────
function leerDimensionesPng(filePath) {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(24);
    fs.readSync(fd, buf, 0, 24, 0);
    fs.closeSync(fd);
    if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
        throw new Error('El archivo no es un PNG válido');
    }
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

// ─── World file: 6 números, uno por línea ────────────────────────────────────
function leerWorldFile(filePath) {
    const nums = fs.readFileSync(filePath, 'utf8').trim().split(/\s+/).map(Number);
    if (nums.length < 6 || nums.some(Number.isNaN)) throw new Error('World file inválido (se esperan 6 números)');
    const [A, D, B, E, C, F] = nums;
    return { A, D, B, E, C, F };
}

// ─── UTM 20S → WGS84 (misma fórmula que _utm32720ToWgs84 en mapas.js) ────────
function utm32720ToWgs84(easting, northing) {
    const a = 6378137.0, f = 1 / 298.257223563;
    const e2 = 2 * f - f * f, k0 = 0.9996, zone = 20;
    const x = easting - 500000;
    const n = northing - 10000000;
    const M = n / k0;
    const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
    const mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 * e2 * e2 / 256));
    const phi1 = mu
        + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu)
        + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
        + (151 * e1 ** 3 / 96) * Math.sin(6 * mu)
        + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
    const sin1 = Math.sin(phi1), cos1 = Math.cos(phi1), tan1 = Math.tan(phi1);
    const N1 = a / Math.sqrt(1 - e2 * sin1 * sin1);
    const T1 = tan1 * tan1, C1 = e2 / (1 - e2) * cos1 * cos1;
    const R1 = a * (1 - e2) / Math.pow(1 - e2 * sin1 * sin1, 1.5);
    const Dx = x / (N1 * k0);
    const lat = phi1 - (N1 * tan1 / R1) * (
        Dx * Dx / 2
        - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * e2 / (1 - e2)) * Dx ** 4 / 24
        + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * e2 / (1 - e2) - 3 * C1 * C1) * Dx ** 6 / 720
    );
    const lon = (Dx - (1 + 2 * T1 + C1) * Dx ** 3 / 6
        + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * e2 / (1 - e2) + 24 * T1 * T1) * Dx ** 5 / 120) / cos1;
    return [lon * 180 / Math.PI + (zone * 6 - 183), lat * 180 / Math.PI];
}

try {
    const pgw = leerWorldFile(pgwArgPath);
    if (pgw.D !== 0 || pgw.B !== 0) {
        console.warn('[aviso] El world file tiene rotación — se ignora (solo se soportan imágenes north-up).');
    }
    const { width, height } = leerDimensionesPng(pngArgPath);

    let west = pgw.C, north = pgw.F;
    let east = pgw.C + pgw.A * width;
    let south = pgw.F + pgw.E * height; // E es negativo

    if (esUtm) {
        const [lngO, latS] = utm32720ToWgs84(west, south);
        const [lngE, latN] = utm32720ToWgs84(east, north);
        west = lngO; south = latS; east = lngE; north = latN;
    }

    const nombre = path.basename(pngArgPath);
    const destinoPng  = path.join(rastersDir, nombre);
    const destinoJson = path.join(rastersDir, nombre.replace(/\.png$/i, '.json'));

    if (path.resolve(pngArgPath) !== path.resolve(destinoPng)) {
        console.log('Copiando PNG a uploads/rasters/ (puede tardar unos segundos si es grande)…');
        fs.copyFileSync(pngArgPath, destinoPng);
    }
    const bounds = { south, west, north, east };
    fs.writeFileSync(destinoJson, JSON.stringify({ bounds }, null, 2));

    console.log('✅ Registrado:', nombre);
    console.log('   Dimensiones:', width + 'x' + height, 'px');
    console.log('   Bounds (WGS84):', bounds);
    console.log('   Ya debería aparecer en Editor de Lotes → PNG Georreferenciado → Archivos ya subidos');
} catch (e) {
    console.error('❌ Error:', e.message);
    process.exit(1);
}

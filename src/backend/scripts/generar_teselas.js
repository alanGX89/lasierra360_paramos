#!/usr/bin/env node
/**
 * generar_teselas.js
 *
 * Convierte un PNG + world file (.pgw/.wld) en una pirámide de teselas
 * {z}/{x}/{y}.png (gdal2tiles) y la deja registrada como capa PERMANENTE
 * del mapa principal — se carga sola en cada visita, sin volver a
 * "activarla" desde ningún modal.
 *
 * Requiere GDAL instalado en el entorno donde se corre este script
 * (gdal_translate y gdal2tiles.py en el PATH). No lo instala ni lo verifica
 * automáticamente — si falta, el comando fallará con un mensaje claro.
 *
 * Uso:
 *   node src/backend/scripts/generar_teselas.js <archivo.png> <archivo.pgw> <nombre-capa> [--utm] [--minzoom N] [--maxzoom N]
 *
 * --utm       : el world file trae coordenadas UTM 20S en metros (caso normal
 *               en esta finca). Sin esa bandera, se asume WGS84 en grados.
 * --minzoom N : zoom mínimo de la pirámide (default 14 — nivel de finca completa)
 * --maxzoom N : zoom máximo, o sea el nivel de detalle completo (default 21)
 *
 * Ejemplo real:
 *   node src/backend/scripts/generar_teselas.js \
 *       uploads/rasters/tif1.png uploads/rasters/tif1.pgw tif1 --utm
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const args = process.argv.slice(2);
const [pngArgPath, pgwArgPath, nombreCapa] = args.filter(a => !a.startsWith('--'));
const flags = args.filter(a => a.startsWith('--'));
const esUtm = flags.includes('--utm');
const minZoom = parseInt((flags.find(f => f.startsWith('--minzoom=')) || '').split('=')[1], 10) || 14;
const maxZoom = parseInt((flags.find(f => f.startsWith('--maxzoom=')) || '').split('=')[1], 10) || 21;

if (!pngArgPath || !pgwArgPath || !nombreCapa) {
    console.error('Uso: node generar_teselas.js <archivo.png> <archivo.pgw> <nombre-capa> [--utm] [--minzoom=N] [--maxzoom=N]');
    process.exit(1);
}

const rastersDir = path.join(__dirname, '../../../uploads/rasters');
const tilesDir = path.join(__dirname, '../../../uploads/tiles');
const registroPath = path.join(tilesDir, 'registro.json');
fs.mkdirSync(rastersDir, { recursive: true });
fs.mkdirSync(tilesDir, { recursive: true });

// ─── Dimensiones del PNG desde su cabecera IHDR (sin librerías) ──────────────
function leerDimensionesPng(filePath) {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(24);
    fs.readSync(fd, buf, 0, 24, 0);
    fs.closeSync(fd);
    if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('El archivo no es un PNG válido');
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

function calcularBounds(pngPath, pgwPath) {
    const pgw = leerWorldFile(pgwPath);
    if (pgw.D !== 0 || pgw.B !== 0) {
        console.warn('[aviso] El world file tiene rotación — se ignora (solo se soportan imágenes north-up).');
    }
    const { width, height } = leerDimensionesPng(pngPath);
    let west = pgw.C, north = pgw.F;
    let east = pgw.C + pgw.A * width;
    let south = pgw.F + pgw.E * height; // E es negativo
    if (esUtm) {
        const [lngO, latS] = utm32720ToWgs84(west, south);
        const [lngE, latN] = utm32720ToWgs84(east, north);
        west = lngO; south = latS; east = lngE; north = latN;
    }
    return { south, west, north, east };
}

function actualizarRegistro(entrada) {
    let registro = [];
    try { registro = JSON.parse(fs.readFileSync(registroPath, 'utf8')); } catch (_) {}
    registro = registro.filter(c => c.nombre !== entrada.nombre);
    registro.push(entrada);
    fs.writeFileSync(registroPath, JSON.stringify(registro, null, 2));
}

try {
    console.log('1/3 — Calculando bounds a partir del world file...');
    const bounds = calcularBounds(pngArgPath, pgwArgPath);
    console.log('     Bounds (WGS84):', bounds);

    const tmpTif = path.join(os.tmpdir(), `teselas_${Date.now()}.tif`);
    const srs = esUtm ? 'EPSG:32720' : 'EPSG:4326';

    console.log('2/3 — Generando GeoTIFF intermedio con gdal_translate (' + srs + ')...');
    // TILED + BLOCKXSIZE/YSIZE de 256 (mismo tamaño que las teselas finales)
    // es crítico para la velocidad del paso 3: sin esto, gdal_translate deja
    // el archivo organizado en franjas y gdal2tiles tiene que releer franjas
    // completas del ancho de la imagen por cada tesela chica que necesita —
    // órdenes de magnitud más lento en imágenes grandes.
    execFileSync('gdal_translate', [
        '-of', 'GTiff', '-a_srs', srs,
        '-co', 'TILED=YES', '-co', 'BLOCKXSIZE=256', '-co', 'BLOCKYSIZE=256',
        '-co', 'COMPRESS=DEFLATE', '-co', 'BIGTIFF=IF_SAFER',
        pngArgPath, tmpTif,
    ], { stdio: 'inherit' });

    const destinoTiles = path.join(tilesDir, nombreCapa);
    if (fs.existsSync(destinoTiles)) fs.rmSync(destinoTiles, { recursive: true, force: true });

    console.log(`3/3 — Generando teselas (zoom ${minZoom}-${maxZoom}) con gdal2tiles.py — puede tardar varios minutos...`);
    // --xyz: gdal2tiles numera en esquema TMS (eje Y invertido) por defecto.
    // Leaflet espera esquema XYZ/Google (eje Y desde arriba) — sin esta
    // bandera, el mapa pide un número de Y que no existe → 404 en todo.
    execFileSync('gdal2tiles.py', ['-z', `${minZoom}-${maxZoom}`, '-w', 'none', '--xyz', '--processes=4', tmpTif, destinoTiles], { stdio: 'inherit' });

    fs.unlinkSync(tmpTif);

    actualizarRegistro({
        nombre: nombreCapa,
        url: `/tiles/${nombreCapa}/{z}/{x}/{y}.png`,
        bounds,
        minZoom,
        maxZoom,
        creado_en: new Date().toISOString(),
    });

    console.log('\n✅ Listo. La capa "' + nombreCapa + '" ya está registrada.');
    console.log('   Se va a cargar sola la próxima vez que se abra el mapa (Ver Mapas o Editor de Lotes) — no hace falta activarla a mano.');
} catch (e) {
    console.error('\n❌ Error:', e.message);
    if (e.code === 'ENOENT') {
        console.error('   Parece que "gdal_translate" o "gdal2tiles.py" no están instalados/en el PATH de este entorno.');
    }
    process.exit(1);
}

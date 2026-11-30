/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RIESGOS INRA (SINACAR) — LaSierra360 ERP
 * Descarga periódica de capas de amenaza climática (inundación, sequía, helada,
 * granizo) y CUMAT (aptitud de suelo) desde el GeoServer público del INRA, para
 * Bolivia completa.
 *
 * Por qué se descarga en vez de consumirse en vivo: el servidor del INRA no
 * tiene API documentada, tiene el certificado SSL mal configurado y se cortó
 * solo varias veces durante las pruebas — no tiene garantía de disponibilidad.
 * Si el mapa le pidiera datos a ese servidor cada vez que un usuario lo abre,
 * cualquier caída del lado de ellos rompería el módulo de Mapas. En cambio,
 * este servicio baja los datos una vez cada tanto y los deja como archivo
 * estático propio — si la descarga de un día falla, se queda con la última
 * versión buena y el mapa nunca se entera.
 *
 * Frecuencia recomendada: mensual. Estas capas son modelos climáticos/de
 * amenaza (no sensores en tiempo real), no cambian de un día para el otro —
 * ver diagrama actualizado/DIAGNOSTICO_SINACAR.html para el detalle completo
 * de tamaños y riesgos medidos en vivo antes de esta implementación.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

const https = require('https');
const fs = require('fs');
const path = require('path');
const cron = require('node-cron');
const { execFile } = require('child_process');

const SCRIPT_WORKER = path.join(__dirname, '../../../scripts/actualizar-riesgos-inra.js');

const GEOSERVER_BASE = 'https://geoserver.inra.gob.bo/geoserver/sinacar/ows';
const DIR_SALIDA = path.join(__dirname, '../../../uploads/riesgos_inra');
const ARCHIVO_META = path.join(DIR_SALIDA, 'meta.json');

// Las 5 capas verificadas como útiles y con cobertura real en el diagnóstico
// (se descartaron bosque/quemas por pesadas y áreas protegidas/imágenes por
// no tener datos o cobertura confiable en la zona de interés).
const CAPAS = [
    { slug: 'inundacion', typeName: 'layer_amenaza_de_inundacion_p5wxo', etiqueta: 'Amenaza de inundación' },
    { slug: 'sequia',     typeName: 'layer_amenaza_de_sequia_nsjdr',     etiqueta: 'Amenaza de sequía' },
    { slug: 'helada',     typeName: 'layer_amenaza_de_helada_5gi7s',     etiqueta: 'Amenaza de helada' },
    { slug: 'granizo',    typeName: 'layer_amenaza_de_granizo_a9imuh',   etiqueta: 'Amenaza de granizo' },
    { slug: 'cumat',      typeName: 'layer_cumat_2n6fg',                 etiqueta: 'CUMAT (aptitud de suelo)' },
];

/** Descarga directo a un archivo temporal, en streaming (nunca junta el
 * archivo completo en memoria). Se probó en vivo la alternativa de bajarlo
 * como texto para redondear la precisión de las coordenadas antes de
 * guardarlo (reducía el peso a la mitad), pero esa versión llegaba a ~384 MB
 * de RAM con la capa más pesada — muy cerca del límite de 512 MB del
 * contenedor de producción, y terminó tumbando el servidor entero por
 * out-of-memory. Se prefiere el archivo más pesado en disco (~25-38 MB cada
 * uno) antes que arriesgar la caída del ERP por ahorrar espacio. */
function descargarArchivo(url, destino, timeoutMs = 120000) {
    return new Promise((resolve, reject) => {
        const tmp = destino + '.tmp';
        const salida = fs.createWriteStream(tmp);
        const req = https.get(url, { rejectUnauthorized: false, timeout: timeoutMs }, (res) => {
            if (res.statusCode !== 200) {
                res.resume();
                salida.close();
                fs.unlink(tmp, () => {});
                return reject(new Error(`HTTP ${res.statusCode}`));
            }
            let bytes = 0;
            res.on('data', (c) => { bytes += c.length; });
            res.pipe(salida);
            salida.on('finish', () => {
                salida.close(() => {
                    fs.renameSync(tmp, destino); // atómico: nunca deja el .geojson a medio escribir
                    resolve(bytes);
                });
            });
        });
        req.on('timeout', () => req.destroy(new Error('timeout')));
        req.on('error', (err) => { salida.close(); fs.unlink(tmp, () => {}); reject(err); });
    });
}

async function descargarCapa({ slug, typeName }, intentos = 3) {
    const url = `${GEOSERVER_BASE}?service=WFS&version=2.0.0&request=GetFeature&typeName=sinacar:${typeName}&outputFormat=application/json`;
    const destino = path.join(DIR_SALIDA, `${slug}.geojson`);
    fs.mkdirSync(DIR_SALIDA, { recursive: true });
    let ultimoError;
    for (let intento = 1; intento <= intentos; intento++) {
        try {
            const bytes = await descargarArchivo(url, destino);
            return { ok: true, bytes };
        } catch (err) {
            ultimoError = err;
            if (intento < intentos) await new Promise((r) => setTimeout(r, 3000 * intento));
        }
    }
    return { ok: false, error: ultimoError?.message || 'error desconocido' };
}

async function actualizarTodas() {
    console.log('\n🌎 [RiesgosInra] Actualizando capas de amenaza climática (INRA/SINACAR)...');
    let meta = {};
    try { meta = JSON.parse(fs.readFileSync(ARCHIVO_META, 'utf8')); } catch (_) { /* primera vez */ }

    for (const capa of CAPAS) {
        const resultado = await descargarCapa(capa);
        if (resultado.ok) {
            meta[capa.slug] = {
                etiqueta: capa.etiqueta,
                actualizado: new Date().toISOString(),
                bytes: resultado.bytes,
            };
            console.log(`   ✓ ${capa.etiqueta}: ${(resultado.bytes / 1024 / 1024).toFixed(1)} MB`);
        } else {
            console.error(`   ✗ ${capa.etiqueta}: no se pudo actualizar (${resultado.error}) — se mantiene la versión anterior`);
            if (meta[capa.slug]) meta[capa.slug].ultimoIntentoFallido = new Date().toISOString();
        }
    }

    fs.mkdirSync(DIR_SALIDA, { recursive: true });
    fs.writeFileSync(ARCHIVO_META, JSON.stringify(meta, null, 2), 'utf8');
    console.log('🌎 [RiesgosInra] Actualización terminada.\n');
}

/** Corre la descarga en un proceso de Node aparte (no dentro del servidor
 * API). Procesar 4 capas de ~25-38 MB cada una de a poco satura la memoria
 * del contenedor de producción (límite de 512 MB) — se comprobó en vivo que
 * el intento anterior (corriendo esto en el mismo proceso que la API) hacía
 * que Docker matara el contenedor entero por out-of-memory, tumbando todo
 * el ERP, no solo esta actualización. Aislado en su propio proceso, si ESE
 * proceso se queda sin memoria, muere solo él — la API nunca se entera. */
function correrEnProcesoAparte() {
    execFile(process.execPath, [SCRIPT_WORKER], { timeout: 15 * 60 * 1000 }, (err, stdout, stderr) => {
        if (stdout) console.log(stdout.trim());
        if (stderr) console.error(stderr.trim());
        if (err) console.error('[RiesgosInra] El proceso de actualización terminó con error (puede ser falta de memoria) — se mantienen los archivos anteriores:', err.message);
    });
}

class RiesgosInraService {
    /** Corre la actualización mensual (día 1 de cada mes, 3 AM Bolivia) y,
     * si nunca se descargó nada (primer deploy), la corre una vez al arrancar
     * para no dejar el módulo de Mapas sin datos hasta el próximo mes. */
    iniciar() {
        cron.schedule('0 3 1 * *', correrEnProcesoAparte, { timezone: 'America/La_Paz' });
        console.log('   ✓ RiesgosInraService iniciado — actualiza capas de amenaza climática el día 1 de cada mes (en un proceso aparte)');

        if (!fs.existsSync(ARCHIVO_META)) {
            console.log('   → RiesgosInraService: primera vez, descargando capas iniciales en segundo plano...');
            correrEnProcesoAparte();
        }
    }

    /** Fuerza una actualización ahora, en el mismo proceso aparte (para un
     * botón admin más adelante, si hiciera falta). */
    actualizarAhora() {
        correrEnProcesoAparte();
    }
}

module.exports = RiesgosInraService;
module.exports.CAPAS = CAPAS;
// Usado directo por scripts/actualizar-riesgos-inra.js (el proceso hijo real
// que hace el trabajo pesado) — no pasa por actualizarAhora() para no volver
// a lanzarse a sí mismo como proceso aparte.
module.exports.actualizarTodas = actualizarTodas;

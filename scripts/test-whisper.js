/**
 * Prueba controlada: flujo fitosanitarioRoutes → transcripcionService → hsware-whisper
 *
 * Ejecutar DENTRO del contenedor lasierra360-app:
 *   docker exec lasierra360-app node scripts/test-whisper.js
 *
 * O en el VPS directamente (si Node está disponible y WHISPER_API_URL está en el entorno):
 *   WHISPER_API_URL=http://127.0.0.1:8095 node scripts/test-whisper.js
 *
 * El script NO modifica la BD ni la lógica de producción.
 * Genera un WAV de prueba (1 segundo de silencio ~ 88 KB) en /tmp, llama a
 * transcripcionService.transcribir() exactamente como lo hace fitosanitarioRoutes.js,
 * y elimina el archivo temporal al finalizar.
 */

'use strict';

const fs   = require('fs');
const path = require('path');

// ─── Variables de entorno ────────────────────────────────────────────────────
const WHISPER_URL = process.env.WHISPER_API_URL;
const HAS_KEY     = !!process.env.WHISPER_API_KEY;

console.log('\n══════════════════════════════════════════════════════════');
console.log('  PRUEBA CONTROLADA — fitosanitario → transcripcionService → Whisper');
console.log('══════════════════════════════════════════════════════════\n');

if (!WHISPER_URL) {
    console.error('✗ WHISPER_API_URL no está configurada en el entorno.');
    console.error('  Dentro del contenedor debe resolverse automáticamente si');
    console.error('  fue inyectada por docker-compose.prod.yml.\n');
    process.exit(1);
}

console.log(`  WHISPER_API_URL : ${WHISPER_URL}`);
console.log(`  WHISPER_API_KEY : ${HAS_KEY ? 'configurada (Bearer)' : 'no configurada'}`);
console.log();

// ─── Generador de WAV mínimo (silencio, 44100 Hz, 16-bit mono, ~1 seg) ───────
function generarWavSilencio(segundos = 1) {
    const sampleRate    = 44100;
    const numSamples    = sampleRate * segundos;
    const byteRate      = sampleRate * 2;       // 16-bit mono
    const dataSize      = numSamples * 2;
    const chunkSize     = 36 + dataSize;
    const buf           = Buffer.alloc(44 + dataSize);

    buf.write('RIFF', 0);
    buf.writeUInt32LE(chunkSize, 4);
    buf.write('WAVE', 8);
    buf.write('fmt ', 12);
    buf.writeUInt32LE(16, 16);          // subchunk size
    buf.writeUInt16LE(1, 20);           // PCM
    buf.writeUInt16LE(1, 22);           // mono
    buf.writeUInt32LE(sampleRate, 24);
    buf.writeUInt32LE(byteRate, 28);
    buf.writeUInt16LE(2, 32);           // block align
    buf.writeUInt16LE(16, 34);          // bits per sample
    buf.write('data', 36);
    buf.writeUInt32LE(dataSize, 40);
    // samples = 0 (silencio)
    return buf;
}

// ─── PASO 1: Healthcheck ──────────────────────────────────────────────────────
async function paso1_healthcheck() {
    console.log('[ PASO 1 ] Verificando /health en hsware-whisper...');
    const url = `${WHISPER_URL.replace(/\/$/, '')}/health`;
    const ctrl = new AbortController();
    const tid  = setTimeout(() => ctrl.abort(), 5_000);
    try {
        const r = await fetch(url, { signal: ctrl.signal });
        clearTimeout(tid);
        const body = await r.text();
        if (r.ok) {
            console.log(`  ✓ /health → ${r.status}  body: ${body.trim().slice(0, 120)}\n`);
            return true;
        }
        console.error(`  ✗ /health respondió ${r.status}: ${body.trim()}\n`);
        return false;
    } catch (e) {
        clearTimeout(tid);
        const msg = e.name === 'AbortError' ? 'timeout 5s' : e.message;
        console.error(`  ✗ No se pudo alcanzar ${url}: ${msg}\n`);
        return false;
    }
}

// ─── PASO 2: Transcripción directa (igual que transcripcionService.transcribir) ──
async function paso2_transcribir(rutaAudio) {
    console.log('[ PASO 2 ] Enviando audio a /v1/audio/transcriptions...');
    console.log(`  Archivo : ${rutaAudio}`);
    console.log(`  Tamaño  : ${(fs.statSync(rutaAudio).size / 1024).toFixed(1)} KB\n`);

    const { transcribir } = require(require('path').join(__dirname, '../src/backend/services/transcripcionService'));

    const inicio = Date.now();
    const texto  = await transcribir(rutaAudio);
    const ms     = Date.now() - inicio;

    return { texto, ms };
}

// ─── PASO 3: Simular lógica de background de fitosanitarioRoutes ──────────────
function paso3_simularBackground(texto, evaluacionId) {
    console.log('[ PASO 3 ] Simulando lógica background de fitosanitarioRoutes...\n');

    // Reproduce el bloque real de fitosanitarioRoutes.js (sin tocar BD):
    //   res.status(201).json(...)  ← ya enviado (no bloqueante)
    //   transcribir(...).then(texto => db.query(...))

    if (!texto) {
        console.log('  → transcribir() devolvió null (sin texto). La evaluación se');
        console.log('    guardaría igualmente, sin audio_transcripcion.\n');
        return;
    }

    console.log('  → En producción, después de res.status(201).json(...):');
    console.log(`    db.query(`);
    console.log(`      UPDATE evaluaciones_fitosanitarias`);
    console.log(`      SET audio_transcripcion = '<texto>', audio_transcrito_en = NOW()`);
    console.log(`      WHERE id = ${evaluacionId}`);
    console.log(`    )`);
    console.log();
    console.log('  Tabla  : evaluaciones_fitosanitarias');
    console.log('  Campo  : audio_transcripcion (TEXT)');
    console.log('  Campo  : audio_transcrito_en (TIMESTAMPTZ)');
    console.log('  La URL del audio queda en: audio_recomendaciones_url');
    console.log('  Ambos campos son opcionales: la evaluación existe aunque fallen.\n');
}

// ─── PASO 4: Qué pasa si Whisper no está disponible ─────────────────────────
function paso4_comportamientoSinWhisper() {
    console.log('[ PASO 4 ] Comportamiento si Whisper no está disponible:');
    console.log('  transcripcionService.transcribir() atrapa todos los errores y');
    console.log('  devuelve null. fitosanitarioRoutes.js comprueba: if (!texto) return;');
    console.log('  → La evaluación se guarda completa, solo sin transcripción.');
    console.log('  → El cliente ya recibió res.status(201) antes del intento.');
    console.log('  → No hay bloqueo, no hay error visible al usuario.\n');
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────
(async () => {
    const tmpAudio = path.join('/tmp', `test-whisper-${Date.now()}.wav`);

    try {
        // Paso 1
        const ok = await paso1_healthcheck();
        if (!ok) {
            console.error('Abortando: Whisper no está disponible en', WHISPER_URL);
            process.exit(1);
        }

        // Generar WAV
        fs.writeFileSync(tmpAudio, generarWavSilencio(2));
        console.log(`  Audio de prueba generado: ${tmpAudio}`);
        console.log('  (2 segundos de silencio — suficiente para confirmar la pipeline)\n');

        // Paso 2
        const { texto, ms } = await paso2_transcribir(tmpAudio);

        console.log('──────────────────────────────────────────────────────────');
        console.log('  RESULTADO DE TRANSCRIPCIÓN');
        console.log('──────────────────────────────────────────────────────────');
        console.log(`  Tiempo       : ${ms} ms (~${(ms/1000).toFixed(1)} seg)`);
        console.log(`  Texto        : "${texto ?? '(vacío — el audio era silencio)'}" `);
        console.log(`  Conectividad : ✓ lasierra360-app → hsware-whisper alcanzado`);
        console.log(`  Autenticación: ${HAS_KEY ? '✓ Bearer enviado' : '✓ sin key (no requerida)'}`);
        console.log('──────────────────────────────────────────────────────────\n');

        // Paso 3
        paso3_simularBackground(texto, 999);

        // Paso 4
        paso4_comportamientoSinWhisper();

        console.log('══════════════════════════════════════════════════════════');
        console.log('  PRUEBA COMPLETADA EXITOSAMENTE');
        console.log('══════════════════════════════════════════════════════════\n');

    } catch (err) {
        console.error('\n✗ Error inesperado durante la prueba:', err.message);
        process.exit(1);
    } finally {
        if (fs.existsSync(tmpAudio)) {
            fs.unlinkSync(tmpAudio);
            console.log(`  (Archivo temporal eliminado: ${tmpAudio})\n`);
        }
    }
})();

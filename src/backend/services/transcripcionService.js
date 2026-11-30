/**
 * Adaptador de transcripción de voz — usa el servicio `hsware-whisper`
 * (faster-whisper) que ya corre como contenedor independiente en el VPS.
 * No descarga ni instancia ningún modelo dentro de Lasierra360; solo hace
 * una llamada HTTP a un servicio externo.
 *
 * Configuración por variables de entorno (ver .env.example):
 *   WHISPER_API_URL — base URL del servicio (ej. http://hsware-whisper:8000)
 *   WHISPER_API_KEY — opcional, si el servicio exige Bearer token
 *
 * Sin WHISPER_API_URL configurada, `transcribir()` no falla — devuelve null
 * y la evaluación queda guardada igual, solo sin texto transcripto.
 */

const fs = require('fs');
const path = require('path');

// Whisper en CPU tarda más que la duración del audio (una nota de 40 s puede
// llevar 1–2 min). Corre en segundo plano, así que el margen es amplio.
const TIMEOUT_MS = 180_000;

async function transcribir(rutaArchivoAbsoluta, mimeType) {
    const baseUrl = process.env.WHISPER_API_URL;
    if (!baseUrl) {
        console.warn('[transcripcion] WHISPER_API_URL no configurada — se omite transcripción');
        return null;
    }

    if (!fs.existsSync(rutaArchivoAbsoluta)) {
        console.error('[transcripcion] Archivo de audio no encontrado en disco');
        return null;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
        const form = new FormData();
        const blobOpts = mimeType ? { type: mimeType } : {};
        form.append('file', new Blob([fs.readFileSync(rutaArchivoAbsoluta)], blobOpts), path.basename(rutaArchivoAbsoluta));
        // Forzar español y pedir timestamps por segmento
        form.append('language', 'es');
        form.append('response_format', 'verbose_json');

        const headers = {};
        // Nunca loguear esta variable — ni siquiera su presencia/longitud.
        if (process.env.WHISPER_API_KEY) {
            headers.Authorization = `Bearer ${process.env.WHISPER_API_KEY}`;
        }

        const response = await fetch(`${baseUrl.replace(/\/$/, '')}/v1/audio/transcriptions`, {
            method: 'POST',
            headers,
            body: form,
            signal: controller.signal,
        });

        if (!response.ok) {
            const cuerpo = await response.text().catch(() => '');
            console.error('[transcripcion] hsware-whisper respondió', response.status, response.statusText, cuerpo.slice(0, 300));
            return null;
        }

        const data = await response.json();
        if (!data.text) console.warn('[transcripcion] hsware-whisper devolvió 200 sin texto:', JSON.stringify(data).slice(0, 300));
        return data.text || null;
    } catch (err) {
        if (err.name === 'AbortError') {
            console.error(`[transcripcion] Timeout tras ${TIMEOUT_MS}ms esperando a hsware-whisper`);
        } else {
            console.error('[transcripcion] Error al transcribir:', err.message);
        }
        return null;
    } finally {
        clearTimeout(timeoutId);
    }
}

/// Ping simple contra GET /health — útil para diagnósticos manuales, no se
/// llama automáticamente en ningún flujo todavía.
async function verificarDisponibilidad() {
    const baseUrl = process.env.WHISPER_API_URL;
    if (!baseUrl) return false;

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5_000);
        const response = await fetch(`${baseUrl.replace(/\/$/, '')}/health`, { signal: controller.signal });
        clearTimeout(timeoutId);
        return response.ok;
    } catch {
        return false;
    }
}

module.exports = { transcribir, verificarDisponibilidad };

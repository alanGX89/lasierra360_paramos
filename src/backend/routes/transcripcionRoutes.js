/**
 * Rutas de transcripción de voz — proxy hacia hsware-whisper.
 *
 *   POST /api/transcripcion        — transcribe un archivo de audio
 *   GET  /api/transcripcion/health — verifica disponibilidad del servicio
 *
 * El audio llega como multipart/form-data (campo "audio").
 * Se mantiene en memoria (sin tocar disco) y se reenvía a Whisper.
 * Requiere sesión autenticada.
 */

const express = require('express');
const multer = require('multer');
const { requireAuth } = require('../middlewares/auth');
const { verificarDisponibilidad } = require('../services/transcripcionService');

const router = express.Router();
router.use(requireAuth);

const TIMEOUT_MS = 45_000;
const MAX_AUDIO_MB = 25;

const AUDIO_MIMETYPES = new Set([
    'audio/webm', 'audio/ogg', 'audio/wav', 'audio/mpeg',
    'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/flac',
    'audio/x-wav', 'audio/wave',
]);

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_AUDIO_MB * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        if (AUDIO_MIMETYPES.has(file.mimetype)) return cb(null, true);
        cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE', `tipo MIME no permitido: ${file.mimetype}`));
    },
});

// ─── POST /api/transcripcion ──────────────────────────────────────────────────
router.post('/', upload.single('audio'), async (req, res) => {
    const baseUrl = process.env.WHISPER_API_URL;
    if (!baseUrl) {
        return res.status(503).json({
            success: false,
            message: 'Servicio de transcripción no configurado (WHISPER_API_URL vacío)',
        });
    }

    if (!req.file) {
        return res.status(400).json({ success: false, message: 'Se requiere el campo "audio"' });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
        const form = new FormData();
        form.append(
            'file',
            new Blob([req.file.buffer], { type: req.file.mimetype }),
            req.file.originalname || 'audio.webm',
        );

        const headers = {};
        if (process.env.WHISPER_API_KEY) {
            headers.Authorization = `Bearer ${process.env.WHISPER_API_KEY}`;
        }

        const whisperRes = await fetch(
            `${baseUrl.replace(/\/$/, '')}/v1/audio/transcriptions`,
            { method: 'POST', headers, body: form, signal: controller.signal },
        );

        if (!whisperRes.ok) {
            console.error('[transcripcionRoutes] Whisper respondió', whisperRes.status, whisperRes.statusText);
            return res.status(502).json({
                success: false,
                message: `El servicio de transcripción respondió con error ${whisperRes.status}`,
            });
        }

        const data = await whisperRes.json();

        return res.json({
            success: true,
            text: data.text || '',
            language: data.language || null,
            language_probability: data.language_probability || null,
            segments: data.segments || [],
        });
    } catch (err) {
        if (err.name === 'AbortError') {
            console.error(`[transcripcionRoutes] Timeout tras ${TIMEOUT_MS}ms`);
            return res.status(504).json({ success: false, message: 'Timeout al contactar el servicio de transcripción' });
        }
        console.error('[transcripcionRoutes] Error:', err.message);
        return res.status(500).json({ success: false, message: 'Error al procesar la transcripción' });
    } finally {
        clearTimeout(timeoutId);
    }
});

// ─── GET /api/transcripcion/health ────────────────────────────────────────────
router.get('/health', async (_req, res) => {
    if (!process.env.WHISPER_API_URL) {
        return res.json({ available: false, reason: 'WHISPER_API_URL no configurada' });
    }
    const ok = await verificarDisponibilidad();
    return res.json({ available: ok });
});

// Manejo de errores de multer
router.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
        const msg = err.code === 'LIMIT_FILE_SIZE'
            ? `El archivo supera el límite de ${MAX_AUDIO_MB} MB`
            : err.message;
        return res.status(400).json({ success: false, message: msg });
    }
    console.error('[transcripcionRoutes] Error inesperado:', err.message);
    return res.status(500).json({ success: false, message: 'Error interno' });
});

module.exports = router;

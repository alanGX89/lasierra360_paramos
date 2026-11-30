/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: MÓDULO MONITOREO - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Montado en /api/monitoreo (ver routes/index.js). El nombre de archivo y las
 * tablas de base de datos siguen usando "fitosanitario" internamente — solo
 * la URL pública cambió, para no confundir este módulo (Monitoreo de plagas/
 * enfermedades/malezas) con el de Aplicaciones Fitosanitarias.
 *
 * Evaluaciones (app móvil):
 *   POST /api/monitoreo/evaluaciones     - Recibe evaluación offline (Flutter)
 *   GET  /api/monitoreo/evaluaciones     - Lista evaluaciones (vista web)
 *
 * Tareas (asignación técnico → auxiliar):
 *   POST   /api/monitoreo/tareas             - Crear tarea (técnico/sysadmin)
 *   GET    /api/monitoreo/tareas             - Listar todas con filtros (técnico)
 *   GET    /api/monitoreo/tareas/mias        - Mis tareas asignadas (auxiliar)
 *   GET    /api/monitoreo/tareas/resumen-dia - Resumen diario (técnico)
 *   GET    /api/monitoreo/tareas/:id         - Detalle de tarea
 *   PATCH  /api/monitoreo/tareas/:id/estado  - Cambiar estado (auxiliar ejecuta)
 *
 * Tracking en tiempo real:
 *   POST /api/monitoreo/posicion              - Flutter postea su posición (upsert)
 *   GET  /api/monitoreo/posiciones            - Última posición de auxiliares activos (<10min)
 *   GET  /api/monitoreo/recorridos/activo/:id - Recorrido activo (24h) de un auxiliar
 *
 * Estado "Retrasado" = calculado: pendiente + fecha_limite < CURRENT_DATE
 *
 * @version 2.1.0
 */

const express = require('express');
const fs = require('fs');
const path = require('path');
const { requireAuth } = require('../middlewares/auth');
const { ROLES, PERMISOS, tienePermiso } = require('../config/roles');
const db = require('../config/database');
const { transcribir } = require('../services/transcripcionService');

const router = express.Router();

router.use(requireAuth);

const uploadDir = path.join(__dirname, '../../../public/uploads/fitosanitario');
const audioUploadDir = path.join(uploadDir, 'audio');

function guardarFotoBase64(imagenBase64, hallazgoId) {
    const match = /^data:image\/(\w+);base64,(.+)$/.exec(imagenBase64 || '');
    if (!match) return null;

    const [, ext, data] = match;
    if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
    }

    const nombreArchivo = `hallazgo-${hallazgoId}-${Date.now()}.${ext}`;
    fs.writeFileSync(path.join(uploadDir, nombreArchivo), Buffer.from(data, 'base64'));
    return `/public/uploads/fitosanitario/${nombreArchivo}`;
}

// Igual que guardarFotoBase64 pero para la evidencia general de un grupo
// (Lepidópteros/Enfermedades/Otras Plagas/Malezas), no de un hallazgo puntual.
function guardarFotoGrupoBase64(imagenBase64, evaluacionId, grupo, indice) {
    const match = /^data:image\/(\w+);base64,(.+)$/.exec(imagenBase64 || '');
    if (!match) return null;

    const [, ext, data] = match;
    if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
    }

    const nombreArchivo = `grupo-${evaluacionId}-${grupo}-${indice}-${Date.now()}.${ext}`;
    fs.writeFileSync(path.join(uploadDir, nombreArchivo), Buffer.from(data, 'base64'));
    return `/public/uploads/fitosanitario/${nombreArchivo}`;
}

// Normaliza MIME type de audio a extensión de archivo estándar.
// Flutter/record envía 'audio/x-m4a' o 'audio/mp4' para archivos .m4a.
const MIME_A_EXT = {
    'x-m4a': 'm4a', 'mp4': 'm4a', 'm4a': 'm4a',
    'mpeg': 'mp3', 'mp3': 'mp3',
    'ogg': 'ogg', 'opus': 'ogg',
    'webm': 'webm',
    'wav': 'wav', 'wave': 'wav', 'x-wav': 'wav',
    'aac': 'aac', 'flac': 'flac',
};

// Devuelve { url, rutaAbsoluta, mimeType } o null si no viene audio válido.
function guardarAudioBase64(audioBase64, evaluacionId) {
    // Acepta guiones en el subtipo MIME (ej: audio/x-m4a)
    const match = /^data:audio\/([\w-]+);base64,(.+)$/.exec(audioBase64 || '');
    if (!match) return null;

    const [, mimeSubtype, data] = match;
    const ext = MIME_A_EXT[mimeSubtype] || mimeSubtype.replace(/^x-/, '');
    const mimeType = `audio/${mimeSubtype}`;

    if (!fs.existsSync(audioUploadDir)) {
        fs.mkdirSync(audioUploadDir, { recursive: true });
    }

    const nombreArchivo = `evaluacion-${evaluacionId}-${Date.now()}.${ext}`;
    const rutaAbsoluta = path.join(audioUploadDir, nombreArchivo);
    fs.writeFileSync(rutaAbsoluta, Buffer.from(data, 'base64'));
    return { url: `/public/uploads/fitosanitario/audio/${nombreArchivo}`, rutaAbsoluta, mimeType };
}

// La app móvil ya no manda Bajo/Medio/Alto, solo el %. Se deriva con los
// mismos umbrales de la app para que mapa, KPIs y filtros sigan funcionando.
function nivelDesdePorcentaje(p) {
    if (p === null || p === undefined) return null;
    const n = Number(p);
    if (n >= 66) return 'Alto';
    if (n >= 33) return 'Medio';
    return n > 0 ? 'Bajo' : null;
}

// Calcula el estado visual incluyendo "retrasado" (no almacenado en BD)
function calcularEstadoVisual(estado, fecha_limite) {
    if (estado === 'pendiente' && fecha_limite && new Date(fecha_limite) < new Date()) {
        return 'retrasado';
    }
    return estado;
}

function enrichTarea(t) {
    const nPuntos = Array.isArray(t.puntos_gps) ? t.puntos_gps.length : 0;
    return {
        ...t,
        estado_visual: calcularEstadoVisual(t.estado, t.fecha_limite),
        puntos_total: parseInt(t.puntos_total, 10) || Math.max(nPuntos, 1),
        puntos_hechos: parseInt(t.puntos_hechos, 10) || 0,
        puntos_evaluados: Array.isArray(t.puntos_evaluados) ? t.puntos_evaluados : [],
    };
}

/**
 * Decide a qué lote real pertenece una evaluación que llega del celular.
 * Devuelve { id, nombre, metodo: 'id'|'nombre'|'sin_lote', conflicto: string|null }.
 *  - id y nombre coinciden con un lote activo → 'id'
 *  - el id no existe o tiene otro nombre, pero el nombre identifica un único lote → 'nombre'
 *  - no se puede resolver → 'sin_lote' (se guarda igual, con aviso, para no trabar la cola de la app)
 */
async function resolverLoteEvaluacion(client, loteId, loteNombre) {
    const nombre = (loteNombre || '').trim();
    const porId = loteId
        ? (await client.query('SELECT id, nombre FROM lotes_mapa WHERE id = $1 AND activo', [loteId])).rows[0]
        : null;

    if (porId && (!nombre || porId.nombre.trim().toUpperCase() === nombre.toUpperCase())) {
        return { id: porId.id, nombre: porId.nombre, metodo: 'id', conflicto: null };
    }

    if (nombre) {
        const porNombre = (await client.query(
            'SELECT id, nombre FROM lotes_mapa WHERE upper(trim(nombre)) = upper($1) AND activo', [nombre]
        )).rows;
        if (porNombre.length === 1) {
            const motivo = porId
                ? `lote_id ${loteId} corresponde a "${porId.nombre}", no a "${nombre}"`
                : `lote_id ${loteId ?? 'nulo'} no existe`;
            return { id: porNombre[0].id, nombre: porNombre[0].nombre, metodo: 'nombre',
                     conflicto: `${motivo}; se asignó por nombre al lote ${porNombre[0].id}` };
        }
        if (porNombre.length > 1) {
            return { id: null, nombre, metodo: 'sin_lote',
                     conflicto: `"${nombre}" coincide con ${porNombre.length} lotes activos; requiere asignación manual` };
        }
    }

    return { id: null, nombre: nombre || null, metodo: 'sin_lote',
             conflicto: `no se encontró lote activo con id ${loteId ?? 'nulo'} ni nombre "${nombre || '—'}"; requiere asignación manual` };
}

/**
 * Una tarea con N puntos se completa cuando cada punto tiene su evaluación.
 * Evaluaciones sin punto_indice (app vieja) cuentan como el punto 0.
 */
async function actualizarProgresoTarea(client, tareaId, ultimaEvaluacionId) {
    const r = await client.query(
        `SELECT GREATEST(COALESCE(jsonb_array_length(t.puntos_gps), 0), 1) AS total,
                (SELECT COUNT(DISTINCT COALESCE(e.punto_indice, 0))
                   FROM evaluaciones_fitosanitarias e WHERE e.tarea_id = t.id) AS hechos,
                t.estado
           FROM tareas_fitosanitarias t WHERE t.id = $1`,
        [tareaId]
    );
    if (!r.rows.length) return null;
    const total = parseInt(r.rows[0].total, 10), hechos = parseInt(r.rows[0].hechos, 10);
    const estadoNuevo = hechos >= total ? 'completado' : 'en_proceso';
    if (r.rows[0].estado !== 'cancelado') {
        await client.query(
            `UPDATE tareas_fitosanitarias
                SET evaluacion_id = COALESCE($2, evaluacion_id), estado = $3, updated_at = NOW()
              WHERE id = $1`,
            [tareaId, ultimaEvaluacionId || null, estadoNuevo]
        );
    }
    return { total, hechos, estado: estadoNuevo };
}

// ─── POST /api/fitosanitario/evaluaciones ─────────────────────────────────────
// Acepta `tarea_id` y `punto_indice`: la tarea se completa cuando todos sus
// puntos tienen evaluación
router.post('/evaluaciones', async (req, res) => {
    const {
        local_uuid, lote_id, lote_nombre, evaluador, fecha, hora_recepcion,
        estadio, variedad, estado_cultivo, recomendaciones, firma_evaluador,
        hallazgos = [],
        multimedia_grupos = [],
        tarea_id,
        punto_indice,
        punto_etiqueta,
        audio_base64,
        recorrido_local_uuid,
        dispositivo_id,
        dispositivo_nombre,
    } = req.body;
    const puntoIndice = (punto_indice === null || punto_indice === undefined || punto_indice === '')
        ? null : (Number.isInteger(+punto_indice) ? +punto_indice : null);

    if (!local_uuid || (!lote_id && !lote_nombre)) {
        return res.status(400).json({ success: false, message: 'local_uuid y lote_id (o lote_nombre) son requeridos' });
    }

    try {
        let audioGuardado = null;
        let loteResuelto = null;

        const resultado = await db.transaction(async (client) => {
            // La app guarda offline el lote_id que tenía en ese momento. Si los lotes
            // se reimportaron, ese id puede apuntar a otro lote: se valida contra el
            // nombre y, si no coincide, se resuelve por nombre.
            loteResuelto = await resolverLoteEvaluacion(client, lote_id, lote_nombre);
            if (loteResuelto.conflicto) {
                console.warn(`[fitosanitarioRoutes] evaluación ${local_uuid}: ${loteResuelto.conflicto}`);
            }

            const evalResult = await client.query(
                `INSERT INTO evaluaciones_fitosanitarias
                    (local_uuid, lote_id, lote_nombre, evaluador, tecnico_id, fecha, hora_recepcion,
                     estadio, variedad, estado_cultivo, recomendaciones, firma_evaluador,
                     lote_id_original, lote_resolucion, lote_conflicto,
                     tarea_id, punto_indice, punto_etiqueta, punto_lat, punto_lng, recorrido_local_uuid,
                     dispositivo_id, dispositivo_nombre)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)
                 ON CONFLICT (local_uuid) DO UPDATE SET local_uuid = EXCLUDED.local_uuid
                 RETURNING id, (xmax = 0) AS insertada`,
                [
                    local_uuid, loteResuelto.id, loteResuelto.nombre || lote_nombre, evaluador, req.usuario.id, fecha, hora_recepcion,
                    estadio, variedad, estado_cultivo, recomendaciones, firma_evaluador,
                    lote_id || null, loteResuelto.metodo, loteResuelto.conflicto,
                    tarea_id || null, puntoIndice, punto_etiqueta || null,
                    req.body.punto_lat ?? null, req.body.punto_lng ?? null,
                    recorrido_local_uuid || null,
                    dispositivo_id || null, dispositivo_nombre || null,
                ]
            );
            const evaluacionId = evalResult.rows[0].id;

            // Reenvío del mismo local_uuid (la app no recibió el 201 y reintentó):
            // la evaluación ya existe con sus hallazgos y fotos, no se duplican.
            if (!evalResult.rows[0].insertada) {
                if (tarea_id) await actualizarProgresoTarea(client, tarea_id, evaluacionId);
                return evaluacionId;
            }

            if (audio_base64) {
                audioGuardado = guardarAudioBase64(audio_base64, evaluacionId);
                if (audioGuardado) {
                    await client.query(
                        `UPDATE evaluaciones_fitosanitarias SET audio_recomendaciones_url = $1 WHERE id = $2`,
                        [audioGuardado.url, evaluacionId]
                    );
                }
            }

            for (const h of hallazgos) {
                const hallazgoResult = await client.query(
                    `INSERT INTO hallazgos_fitosanitarios (evaluacion_id, tipo, nombre, nivel, porcentaje, observaciones)
                     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
                    [evaluacionId, h.tipo, h.nombre, h.nivel ?? nivelDesdePorcentaje(h.porcentaje), h.porcentaje ?? null, h.observaciones]
                );
                const hallazgoId = hallazgoResult.rows[0].id;

                // Acepta h.foto (objeto singular) o h.fotos (array) — compatibilidad con distintas versiones de la app
                const fotosArr = h.fotos
                    ? (Array.isArray(h.fotos) ? h.fotos : [h.fotos])
                    : (h.foto ? [h.foto] : []);

                for (const foto of fotosArr) {
                    if (!foto || !foto.imagen_base64) continue;
                    const url = guardarFotoBase64(foto.imagen_base64, hallazgoId);
                    if (!url) continue;
                    await client.query(
                        `INSERT INTO fotos_fitosanitarias (hallazgo_id, url, lat, lng, precision_gps, timestamp_gps)
                         VALUES ($1, $2, $3, $4, $5, $6)`,
                        [hallazgoId, url, foto.lat ?? null, foto.lng ?? null, foto.precision_gps ?? null, foto.timestamp_gps ?? null]
                    );
                }
            }

            for (const grupo of multimedia_grupos) {
                if (!grupo || !grupo.grupo) continue;
                const foto1Url = grupo.foto1?.imagen_base64
                    ? guardarFotoGrupoBase64(grupo.foto1.imagen_base64, evaluacionId, grupo.grupo, 1) : null;
                const foto2Url = grupo.foto2?.imagen_base64
                    ? guardarFotoGrupoBase64(grupo.foto2.imagen_base64, evaluacionId, grupo.grupo, 2) : null;
                const audioGrupo = grupo.audio_base64 ? guardarAudioBase64(grupo.audio_base64, evaluacionId) : null;

                if (!foto1Url && !foto2Url && !audioGrupo) continue;

                await client.query(
                    `INSERT INTO multimedia_grupo_fitosanitario
                        (evaluacion_id, grupo, foto1_url, foto1_lat, foto1_lng, foto2_url, foto2_lat, foto2_lng, audio_url)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
                    [
                        evaluacionId, grupo.grupo,
                        foto1Url, grupo.foto1?.lat ?? null, grupo.foto1?.lng ?? null,
                        foto2Url, grupo.foto2?.lat ?? null, grupo.foto2?.lng ?? null,
                        audioGrupo?.url ?? null,
                    ]
                );
            }

            // Vincular la tarea: se completa solo cuando todos sus puntos tienen evaluación
            if (tarea_id) await actualizarProgresoTarea(client, tarea_id, evaluacionId);

            return evaluacionId;
        });

        res.status(201).json({
            success: true, server_id: resultado, uuid: local_uuid,
            lote: { id: loteResuelto.id, nombre: loteResuelto.nombre, resolucion: loteResuelto.metodo },
            ...(loteResuelto.conflicto ? { advertencia: loteResuelto.conflicto } : {}),
        });

        // Transcripción en segundo plano: la respuesta ya se envió, no se
        // bloquea al cliente. Si falla o no hay API key, no afecta nada más
        // (transcripcionService.transcribir ya maneja ambos casos).
        if (audioGuardado) {
            transcribir(audioGuardado.rutaAbsoluta, audioGuardado.mimeType)
                .then((texto) => {
                    if (!texto) return;
                    return db.query(
                        `UPDATE evaluaciones_fitosanitarias
                         SET audio_transcripcion = $1, audio_transcrito_en = NOW()
                         WHERE id = $2`,
                        [texto, resultado]
                    );
                })
                .catch((err) => console.error('[fitosanitarioRoutes] transcripción error:', err.message));
        }
    } catch (err) {
        console.error('[fitosanitarioRoutes] POST /evaluaciones error:', err.message);
        res.status(500).json({ success: false, message: 'Error al guardar la evaluación' });
    }
});

// ─── Transcripción de notas de voz ────────────────────────────────────────────
// La transcripción se lanza al recibir la evaluación, pero si Whisper estaba
// caído o no configurado en ese momento, queda pendiente. Esto permite
// reintentarla: a mano desde la web y con un barrido periódico.
const MIME_POR_EXT = { m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', webm: 'audio/webm', wav: 'audio/wav', mp3: 'audio/mpeg' };

async function transcribirEvaluacion(evaluacionId) {
    const r = await db.query(
        'SELECT id, audio_recomendaciones_url, audio_transcripcion FROM evaluaciones_fitosanitarias WHERE id = $1',
        [evaluacionId]
    );
    const ev = r.rows[0];
    if (!ev) return { ok: false, codigo: 404, motivo: 'Evaluación no encontrada' };
    if (!ev.audio_recomendaciones_url) return { ok: false, codigo: 404, motivo: 'La evaluación no tiene nota de voz' };
    if (!process.env.WHISPER_API_URL) return { ok: false, codigo: 503, motivo: 'Servicio de transcripción no configurado (WHISPER_API_URL vacío en el servidor)' };

    const nombre = path.basename(ev.audio_recomendaciones_url);
    const ruta = path.join(audioUploadDir, nombre);
    if (!fs.existsSync(ruta)) return { ok: false, codigo: 404, motivo: `El archivo de audio ${nombre} no está en el servidor` };

    const mime = MIME_POR_EXT[path.extname(nombre).slice(1).toLowerCase()] || 'audio/mp4';
    const texto = await transcribir(ruta, mime);
    if (!texto) return { ok: false, codigo: 502, motivo: 'Whisper no devolvió texto (revisar logs de lasierra360-app)' };

    await db.query(
        `UPDATE evaluaciones_fitosanitarias SET audio_transcripcion = $1, audio_transcrito_en = NOW() WHERE id = $2`,
        [texto, evaluacionId]
    );
    return { ok: true, texto };
}

let _barridoEnCurso = false;
async function barridoTranscripcionesPendientes() {
    if (_barridoEnCurso || !process.env.WHISPER_API_URL) return;
    _barridoEnCurso = true;
    try {
        const pend = await db.query(
            `SELECT id FROM evaluaciones_fitosanitarias
              WHERE audio_recomendaciones_url IS NOT NULL AND audio_transcripcion IS NULL
              ORDER BY id DESC LIMIT 20`
        );
        if (pend.rows.length) console.log(`[transcripcion] barrido: ${pend.rows.length} nota(s) de voz pendientes`);
        for (const { id } of pend.rows) {
            const r = await transcribirEvaluacion(id);
            console.log(`[transcripcion] evaluación ${id}: ${r.ok ? 'transcrita' : 'pendiente — ' + r.motivo}`);
            if (!r.ok && r.codigo === 503) break;
        }
    } catch (err) {
        console.error('[transcripcion] barrido error:', err.message);
    } finally {
        _barridoEnCurso = false;
    }
}
setTimeout(barridoTranscripcionesPendientes, 45_000);
setInterval(barridoTranscripcionesPendientes, 30 * 60_000).unref();

// ─── POST /api/fitosanitario/evaluaciones/:id/transcribir ─────────────────────
router.post('/evaluaciones/:id/transcribir', async (req, res) => {
    try {
        const r = await transcribirEvaluacion(parseInt(req.params.id, 10));
        if (!r.ok) return res.status(r.codigo).json({ success: false, message: r.motivo });
        res.json({ success: true, texto: r.texto });
    } catch (err) {
        console.error('[fitosanitarioRoutes] POST /evaluaciones/:id/transcribir error:', err.message);
        res.status(500).json({ success: false, message: 'Error al transcribir' });
    }
});

// ─── GET /api/fitosanitario/evaluaciones ──────────────────────────────────────
router.get('/evaluaciones', async (req, res) => {
    try {
        const evaluaciones = await db.query(
            `SELECT e.*, l.nombre AS lote_nombre_actual
             FROM evaluaciones_fitosanitarias e
             LEFT JOIN lotes_mapa l ON l.id = e.lote_id
             ORDER BY e.created_at DESC`
        );

        const evaluacionIds = evaluaciones.rows.map((e) => e.id);
        let hallazgosPorEvaluacion = {};
        let multimediaGruposPorEvaluacion = {};

        if (evaluacionIds.length > 0) {
            const hallazgos = await db.query(
                `SELECT h.*, f.url AS foto_url, f.lat, f.lng, f.precision_gps, f.timestamp_gps
                 FROM hallazgos_fitosanitarios h
                 LEFT JOIN fotos_fitosanitarias f ON f.hallazgo_id = h.id
                 WHERE h.evaluacion_id = ANY($1::int[])`,
                [evaluacionIds]
            );
            hallazgosPorEvaluacion = hallazgos.rows.reduce((acc, h) => {
                (acc[h.evaluacion_id] ??= []).push(h);
                return acc;
            }, {});

            // Si la migración 020 (multimedia_grupo_fitosanitario) todavía no
            // se aplicó en este servidor, no tumbar toda la lista de
            // evaluaciones por eso — se muestran igual, solo sin esa evidencia.
            try {
                const multimediaGrupos = await db.query(
                    `SELECT * FROM multimedia_grupo_fitosanitario WHERE evaluacion_id = ANY($1::int[])`,
                    [evaluacionIds]
                );
                multimediaGruposPorEvaluacion = multimediaGrupos.rows.reduce((acc, g) => {
                    (acc[g.evaluacion_id] ??= []).push(g);
                    return acc;
                }, {});
            } catch (err) {
                console.error('[fitosanitarioRoutes] multimedia_grupo_fitosanitario no disponible (¿falta correr la migración 020?):', err.message);
            }
        }

        const data = evaluaciones.rows.map((e) => ({
            ...e,
            hallazgos: hallazgosPorEvaluacion[e.id] || [],
            multimedia_grupos: multimediaGruposPorEvaluacion[e.id] || [],
        }));

        res.json({ data, total: data.length });
    } catch (err) {
        console.error('[fitosanitarioRoutes] GET /evaluaciones error:', err.message);
        res.status(500).json({ success: false, message: 'Error al obtener evaluaciones' });
    }
});

// ─── GET /api/monitoreo/evaluaciones/resumen-auxiliares ───────────────────────
// KPIs por persona de Monitoreo (auxiliares Y técnicos agrónomos — ambos
// pueden terminar generando evaluaciones en campo) para el dashboard
// gerencial (Ricardo): evaluaciones (30 días), lotes cubiertos, % hallazgos
// nivel Alto, última evaluación. Se agrupa por tecnico_id (FK real a
// usuarios), no por el texto libre "evaluador", para no separar a una misma
// persona si escribió su nombre distinto entre evaluaciones.
router.get('/evaluaciones/resumen-auxiliares', async (req, res) => {
    try {
        const r = await db.query(
            `SELECT
                u.id                                            AS tecnico_id,
                u.nombre_completo                                AS tecnico_nombre,
                u.rol                                            AS rol,
                COUNT(DISTINCT e.id) FILTER (WHERE e.created_at >= NOW() - INTERVAL '30 days') AS evaluaciones_30d,
                COUNT(DISTINCT e.id)                             AS evaluaciones_total,
                COUNT(DISTINCT e.lote_id) FILTER (WHERE e.created_at >= NOW() - INTERVAL '30 days') AS lotes_cubiertos_30d,
                COUNT(DISTINCT h.id) FILTER (
                    WHERE e.created_at >= NOW() - INTERVAL '30 days'
                )                                                 AS hallazgos_30d,
                COUNT(DISTINCT h.id) FILTER (
                    WHERE e.created_at >= NOW() - INTERVAL '30 days'
                    AND (COALESCE(h.porcentaje, 0) >= 66 OR (h.porcentaje IS NULL AND h.nivel = 'Alto'))
                )                                                 AS hallazgos_alto_30d,
                MAX(e.created_at)                                AS ultima_evaluacion
             FROM usuarios u
             LEFT JOIN evaluaciones_fitosanitarias e ON e.tecnico_id = u.id
             LEFT JOIN hallazgos_fitosanitarios h ON h.evaluacion_id = e.id
             WHERE u.rol IN ('auxiliar_agronomo', 'tecnico_agronomo')
             GROUP BY u.id, u.nombre_completo, u.rol
             ORDER BY evaluaciones_30d DESC, tecnico_nombre ASC`
        );

        const ROL_ETIQUETA = { auxiliar_agronomo: 'Auxiliar Agrónomo', tecnico_agronomo: 'Técnico Agrónomo' };
        const data = r.rows.map((f) => ({
            tecnico_id: f.tecnico_id,
            tecnico_nombre: f.tecnico_nombre,
            rol_etiqueta: ROL_ETIQUETA[f.rol] || f.rol,
            evaluaciones_30d: Number(f.evaluaciones_30d),
            evaluaciones_total: Number(f.evaluaciones_total),
            lotes_cubiertos_30d: Number(f.lotes_cubiertos_30d),
            pct_hallazgos_alto_30d: Number(f.hallazgos_30d) > 0
                ? Math.round((Number(f.hallazgos_alto_30d) / Number(f.hallazgos_30d)) * 100)
                : null,
            ultima_evaluacion: f.ultima_evaluacion,
        }));

        res.json({ data });
    } catch (err) {
        console.error('[fitosanitarioRoutes] GET /evaluaciones/resumen-auxiliares error:', err.message);
        res.status(500).json({ success: false, message: 'Error al obtener el resumen de auxiliares' });
    }
});

// ═══════════════════════════════════════════════════════════════════════════════
// TAREAS FITOSANITARIAS
// ═══════════════════════════════════════════════════════════════════════════════

// ─── POST /api/fitosanitario/tareas ───────────────────────────────────────────
// Solo técnico agrónomo y sysadmin pueden crear tareas
router.post('/tareas', async (req, res) => {
    const rol = req.session.rol;
    if (!tienePermiso(rol, PERMISOS.TAREAS_CREAR)) {
        return res.status(403).json({ success: false, message: 'Sin permiso para crear tareas' });
    }

    const {
        lote_id, lote_nombre, titulo, descripcion, tipo, prioridad, fecha_limite, asignado_a_id,
        lat, lng,
        lotes_ids,   // array de ids: [1, 3, 7]
        puntos_gps,  // array de puntos: [{lat, lng, etiqueta?}, ...]
    } = req.body;

    if (!titulo || !tipo || !fecha_limite || !asignado_a_id) {
        return res.status(400).json({ success: false, message: 'titulo, tipo, fecha_limite y asignado_a_id son requeridos' });
    }

    // Normalizar: lote_id principal puede venir del primer elemento de lotes_ids
    const loteIdFinal    = lote_id || (Array.isArray(lotes_ids) && lotes_ids[0]) || null;
    const lotesIdsFinal  = Array.isArray(lotes_ids) && lotes_ids.length ? JSON.stringify(lotes_ids) : '[]';
    const puntosGpsFinal = Array.isArray(puntos_gps) && puntos_gps.length ? JSON.stringify(puntos_gps) : '[]';
    // lat/lng principal: primer punto del array o el enviado directamente
    const latFinal = lat ?? (puntos_gps?.[0]?.lat ?? null);
    const lngFinal = lng ?? (puntos_gps?.[0]?.lng ?? null);

    try {
        const result = await db.query(
            `INSERT INTO tareas_fitosanitarias
                (lote_id, lote_nombre, titulo, descripcion, tipo, prioridad, fecha_limite,
                 asignado_por_id, asignado_a_id, lat, lng, lotes_ids, puntos_gps)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
             RETURNING *`,
            [loteIdFinal, lote_nombre, titulo, descripcion, tipo, prioridad || 'media', fecha_limite,
             req.usuario.id, asignado_a_id, latFinal, lngFinal, lotesIdsFinal, puntosGpsFinal]
        );
        res.status(201).json({ success: true, data: enrichTarea(result.rows[0]) });
    } catch (err) {
        console.error('[fitosanitarioRoutes] POST /tareas error:', err.message);
        res.status(500).json({ success: false, message: 'Error al crear la tarea' });
    }
});

// ─── GET /api/fitosanitario/tareas/resumen-dia ────────────────────────────────
// Resumen de hoy: conteo por estado, incluyendo retrasadas
// IMPORTANTE: debe ir antes de /tareas/:id para que Express no lo interprete como :id='resumen-dia'
router.get('/tareas/resumen-dia', async (req, res) => {
    const rol = req.session.rol;
    if (!tienePermiso(rol, PERMISOS.TAREAS_VER_TODAS)) {
        return res.status(403).json({ success: false, message: 'Sin permiso' });
    }

    try {
        const result = await db.query(
            `SELECT
                COUNT(*) FILTER (WHERE estado = 'pendiente' AND fecha_limite >= CURRENT_DATE) AS pendientes,
                COUNT(*) FILTER (WHERE estado = 'en_proceso')                                  AS en_proceso,
                COUNT(*) FILTER (WHERE estado = 'completado' AND fecha_asignacion = CURRENT_DATE) AS completadas_hoy,
                COUNT(*) FILTER (WHERE estado = 'pendiente' AND fecha_limite < CURRENT_DATE)   AS retrasadas,
                COUNT(*) FILTER (WHERE estado = 'cancelado')                                   AS canceladas
             FROM tareas_fitosanitarias`
        );
        res.json({ success: true, data: result.rows[0] });
    } catch (err) {
        console.error('[fitosanitarioRoutes] GET /tareas/resumen-dia error:', err.message);
        res.status(500).json({ success: false, message: 'Error al obtener resumen' });
    }
});

// ─── GET /api/fitosanitario/tareas/mias ───────────────────────────────────────
// Mis tareas: auxiliar ve solo las suyas; técnico también las puede usar para debug
router.get('/tareas/mias', async (req, res) => {
    const rol = req.session.rol;
    if (!tienePermiso(rol, PERMISOS.TAREAS_VER)) {
        return res.status(403).json({ success: false, message: 'Sin permiso' });
    }

    try {
        const result = await db.query(
            `SELECT t.*,
                    u_por.nombre_completo AS asignado_por_nombre,
                    l.coordenadas         AS lote_coordenadas,
                    p.puntos_total, p.puntos_evaluados, p.puntos_hechos
             FROM tareas_fitosanitarias t
             LEFT JOIN v_tareas_progreso p ON p.tarea_id = t.id
             LEFT JOIN usuarios u_por ON u_por.id = t.asignado_por_id
             LEFT JOIN lotes_mapa l ON l.id = t.lote_id
             WHERE t.asignado_a_id = $1
             ORDER BY
                CASE t.prioridad WHEN 'alta' THEN 1 WHEN 'media' THEN 2 ELSE 3 END,
                t.fecha_limite ASC`,
            [req.usuario.id]
        );
        const data = result.rows.map(enrichTarea);
        res.json({ success: true, data, total: data.length });
    } catch (err) {
        console.error('[fitosanitarioRoutes] GET /tareas/mias error:', err.message);
        res.status(500).json({ success: false, message: 'Error al obtener tareas' });
    }
});

// ─── GET /api/fitosanitario/tareas ────────────────────────────────────────────
// Lista todas las tareas con filtros opcionales: estado, lote_id, asignado_a_id, fecha_desde, fecha_hasta
router.get('/tareas', async (req, res) => {
    const rol = req.session.rol;
    if (!tienePermiso(rol, PERMISOS.TAREAS_VER_TODAS)) {
        return res.status(403).json({ success: false, message: 'Sin permiso' });
    }

    const { estado, lote_id, asignado_a_id, fecha_desde, fecha_hasta } = req.query;
    const conditions = [];
    const params = [];

    if (estado && estado !== 'retrasado') {
        params.push(estado);
        conditions.push(`t.estado = $${params.length}`);
    }
    if (estado === 'retrasado') {
        conditions.push(`t.estado = 'pendiente' AND t.fecha_limite < CURRENT_DATE`);
    }
    if (lote_id) {
        params.push(lote_id);
        conditions.push(`t.lote_id = $${params.length}`);
    }
    if (asignado_a_id) {
        params.push(asignado_a_id);
        conditions.push(`t.asignado_a_id = $${params.length}`);
    }
    if (fecha_desde) {
        params.push(fecha_desde);
        conditions.push(`t.fecha_limite >= $${params.length}`);
    }
    if (fecha_hasta) {
        params.push(fecha_hasta);
        conditions.push(`t.fecha_limite <= $${params.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    try {
        const result = await db.query(
            `SELECT t.*,
                    u_a.nombre_completo   AS asignado_a_nombre,
                    u_por.nombre_completo AS asignado_por_nombre,
                    l.coordenadas         AS lote_coordenadas,
                    p.puntos_total, p.puntos_evaluados, p.puntos_hechos
             FROM tareas_fitosanitarias t
             LEFT JOIN v_tareas_progreso p ON p.tarea_id = t.id
             LEFT JOIN usuarios u_a   ON u_a.id   = t.asignado_a_id
             LEFT JOIN usuarios u_por ON u_por.id = t.asignado_por_id
             LEFT JOIN lotes_mapa l   ON l.id     = t.lote_id
             ${where}
             ORDER BY
                CASE t.prioridad WHEN 'alta' THEN 1 WHEN 'media' THEN 2 ELSE 3 END,
                t.fecha_limite ASC`,
            params
        );
        const data = result.rows.map(enrichTarea);
        res.json({ success: true, data, total: data.length });
    } catch (err) {
        console.error('[fitosanitarioRoutes] GET /tareas error:', err.message);
        res.status(500).json({ success: false, message: 'Error al obtener tareas' });
    }
});

// ─── GET /api/fitosanitario/tareas/:id ────────────────────────────────────────
router.get('/tareas/:id', async (req, res) => {
    const rol = req.session.rol;
    const puedeVerTodas = tienePermiso(rol, PERMISOS.TAREAS_VER_TODAS);
    const puedeVerPropias = tienePermiso(rol, PERMISOS.TAREAS_VER);

    if (!puedeVerTodas && !puedeVerPropias) {
        return res.status(403).json({ success: false, message: 'Sin permiso' });
    }

    try {
        const result = await db.query(
            `SELECT t.*,
                    u_a.nombre_completo   AS asignado_a_nombre,
                    u_por.nombre_completo AS asignado_por_nombre,
                    l.coordenadas         AS lote_coordenadas,
                    p.puntos_total, p.puntos_evaluados, p.puntos_hechos
             FROM tareas_fitosanitarias t
             LEFT JOIN v_tareas_progreso p ON p.tarea_id = t.id
             LEFT JOIN usuarios u_a   ON u_a.id   = t.asignado_a_id
             LEFT JOIN usuarios u_por ON u_por.id = t.asignado_por_id
             LEFT JOIN lotes_mapa l   ON l.id     = t.lote_id
             WHERE t.id = $1`,
            [req.params.id]
        );

        if (!result.rows.length) {
            return res.status(404).json({ success: false, message: 'Tarea no encontrada' });
        }

        const tarea = enrichTarea(result.rows[0]);

        // Auxiliar solo puede ver sus propias tareas
        if (!puedeVerTodas && tarea.asignado_a_id !== req.usuario.id) {
            return res.status(403).json({ success: false, message: 'No es tu tarea' });
        }

        // Adjuntar recorrido asociado (si existe y la tabla ya fue creada)
        try {
            const recorridoRes = await db.query(
                `SELECT id, puntos, waypoints, iniciado_en, finalizado_en,
                        u.nombre_completo AS usuario_nombre
                 FROM recorridos_fitosanitarios r
                 LEFT JOIN usuarios u ON u.id = r.usuario_id
                 WHERE r.tarea_id = $1
                 ORDER BY r.created_at DESC
                 LIMIT 1`,
                [tarea.id]
            );
            tarea.recorrido = recorridoRes.rows[0] || null;
        } catch (_) {
            tarea.recorrido = null;
        }

        res.json({ success: true, data: tarea });
    } catch (err) {
        console.error('[fitosanitarioRoutes] GET /tareas/:id error:', err.message);
        res.status(500).json({ success: false, message: 'Error al obtener la tarea' });
    }
});

// ─── PATCH /api/fitosanitario/tareas/:id/estado ───────────────────────────────
// Auxiliar: puede cambiar a 'en_proceso' o 'completado' (solo sus tareas)
// Técnico: puede cambiar a cualquier estado, incluyendo 'cancelado'
router.patch('/tareas/:id/estado', async (req, res) => {
    const rol = req.session.rol;
    const { estado, notas_cierre } = req.body;

    const estadosValidos = ['pendiente', 'en_proceso', 'completado', 'cancelado'];
    if (!estado || !estadosValidos.includes(estado)) {
        return res.status(400).json({ success: false, message: `estado debe ser uno de: ${estadosValidos.join(', ')}` });
    }

    // Verificar permisos según acción
    const puedeEjecutar = tienePermiso(rol, PERMISOS.TAREAS_EJECUTAR);
    const puedeCancelar = tienePermiso(rol, PERMISOS.TAREAS_CANCELAR);

    if (estado === 'cancelado' && !puedeCancelar) {
        return res.status(403).json({ success: false, message: 'Sin permiso para cancelar tareas' });
    }
    if (!puedeEjecutar && !puedeCancelar) {
        return res.status(403).json({ success: false, message: 'Sin permiso para cambiar estado' });
    }

    try {
        const tareaRes = await db.query(
            `SELECT id, asignado_a_id, estado FROM tareas_fitosanitarias WHERE id = $1`,
            [req.params.id]
        );

        if (!tareaRes.rows.length) {
            return res.status(404).json({ success: false, message: 'Tarea no encontrada' });
        }

        const tarea = tareaRes.rows[0];

        // Auxiliar solo puede operar sus propias tareas
        if (!puedeCancelar && tarea.asignado_a_id !== req.usuario.id) {
            return res.status(403).json({ success: false, message: 'No es tu tarea' });
        }

        const result = await db.query(
            `UPDATE tareas_fitosanitarias
             SET estado = $1, notas_cierre = COALESCE($2, notas_cierre), updated_at = NOW()
             WHERE id = $3
             RETURNING *`,
            [estado, notas_cierre || null, req.params.id]
        );

        res.json({ success: true, data: enrichTarea(result.rows[0]) });
    } catch (err) {
        console.error('[fitosanitarioRoutes] PATCH /tareas/:id/estado error:', err.message);
        res.status(500).json({ success: false, message: 'Error al actualizar estado' });
    }
});

// Distancia acumulada de un track [{lat,lng}] en metros (haversine)
function distanciaTrackMetros(puntos) {
    const R = 6371000;
    let d = 0;
    for (let i = 1; i < puntos.length; i++) {
        const a = puntos[i - 1], b = puntos[i];
        if (a?.lat == null || b?.lat == null) continue;
        const dLat = (b.lat - a.lat) * Math.PI / 180, dLng = (b.lng - a.lng) * Math.PI / 180;
        const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
        d += 2 * R * Math.asin(Math.sqrt(h));
    }
    return Math.round(d * 10) / 10;
}

// ─── POST /api/fitosanitario/recorridos ───────────────────────────────────────
// La app graba el track + waypoints offline y lo sube cuando hay señal.
// local_uuid hace idempotente el reenvío. tarea_id opcional (tipo 'libre').
router.post('/recorridos', async (req, res) => {
    const { local_uuid, tarea_id, evaluacion_id, puntos, waypoints, iniciado_en, finalizado_en, tipo, titulo } = req.body;

    if (!puntos || !Array.isArray(puntos) || !puntos.length) {
        return res.status(400).json({ success: false, message: 'puntos es requerido y debe ser un array no vacío' });
    }

    const distancia = distanciaTrackMetros(puntos);
    const duracion = (iniciado_en && finalizado_en)
        ? Math.max(0, Math.round((new Date(finalizado_en) - new Date(iniciado_en)) / 1000)) : null;

    try {
        const result = await db.query(
            `INSERT INTO recorridos_fitosanitarios
                (local_uuid, tarea_id, evaluacion_id, usuario_id, puntos, waypoints, iniciado_en, finalizado_en,
                 tipo, titulo, distancia_m, duracion_s, n_puntos)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
             ON CONFLICT (local_uuid) WHERE local_uuid IS NOT NULL DO UPDATE SET
                puntos = EXCLUDED.puntos, waypoints = EXCLUDED.waypoints,
                finalizado_en = EXCLUDED.finalizado_en, distancia_m = EXCLUDED.distancia_m,
                duracion_s = EXCLUDED.duracion_s, n_puntos = EXCLUDED.n_puntos,
                evaluacion_id = COALESCE(EXCLUDED.evaluacion_id, recorridos_fitosanitarios.evaluacion_id)
             RETURNING id, created_at, (xmax = 0) AS insertado`,
            [
                local_uuid || null,
                tarea_id || null,
                evaluacion_id || null,
                req.usuario.id,
                JSON.stringify(puntos),
                JSON.stringify(waypoints || []),
                iniciado_en || null,
                finalizado_en || null,
                tarea_id ? 'tarea' : (tipo === 'tarea' ? 'tarea' : 'libre'),
                titulo || null,
                distancia, duracion, puntos.length,
            ]
        );
        res.status(201).json({ success: true, data: result.rows[0], distancia_m: distancia });
    } catch (err) {
        console.error('[fitosanitarioRoutes] POST /recorridos error:', err.message);
        res.status(500).json({ success: false, message: 'Error al guardar el recorrido' });
    }
});

// ─── GET /api/fitosanitario/recorridos ────────────────────────────────────────
// Listado para el mapa de trazabilidad de la web. Filtros: usuario_id, desde,
// hasta (fecha), tarea_id. Devuelve puntos y waypoints (JSONB) listos para dibujar.
router.get('/recorridos', async (req, res) => {
    const rol = req.session.rol;
    if (!tienePermiso(rol, PERMISOS.TAREAS_VER_TODAS)) {
        return res.status(403).json({ success: false, message: 'Sin permiso' });
    }
    const { usuario_id, desde, hasta, tarea_id, evaluacion_id, limit } = req.query;
    const cond = [], params = [];
    if (usuario_id)     { params.push(usuario_id);     cond.push(`r.usuario_id = $${params.length}`); }
    if (tarea_id)       { params.push(tarea_id);       cond.push(`r.tarea_id = $${params.length}`); }
    if (evaluacion_id)  { params.push(evaluacion_id);  cond.push(`r.evaluacion_id = $${params.length}`); }
    if (desde)      { params.push(desde);      cond.push(`COALESCE(r.iniciado_en, r.created_at) >= $${params.length}::date`); }
    if (hasta)      { params.push(hasta);      cond.push(`COALESCE(r.iniciado_en, r.created_at) < ($${params.length}::date + INTERVAL '1 day')`); }
    params.push(Math.min(parseInt(limit, 10) || 100, 500));
    try {
        const result = await db.query(
            `SELECT r.id, r.local_uuid, r.tipo, r.titulo, r.tarea_id, r.evaluacion_id, r.usuario_id,
                    u.nombre_completo AS usuario_nombre, u.rol AS usuario_rol,
                    t.titulo AS tarea_titulo, t.lote_nombre,
                    r.puntos, r.waypoints, r.iniciado_en, r.finalizado_en, r.created_at,
                    r.distancia_m, r.duracion_s, r.n_puntos,
                    (SELECT COUNT(*) FROM evaluaciones_fitosanitarias e
                      WHERE (r.tarea_id IS NOT NULL AND e.tarea_id = r.tarea_id)
                         OR (r.local_uuid IS NOT NULL AND e.recorrido_local_uuid = r.local_uuid)) AS evaluaciones
             FROM recorridos_fitosanitarios r
             LEFT JOIN usuarios u ON u.id = r.usuario_id
             LEFT JOIN tareas_fitosanitarias t ON t.id = r.tarea_id
             ${cond.length ? 'WHERE ' + cond.join(' AND ') : ''}
             ORDER BY COALESCE(r.iniciado_en, r.created_at) DESC
             LIMIT $${params.length}`,
            params
        );
        res.json({ success: true, data: result.rows, total: result.rows.length });
    } catch (err) {
        console.error('[fitosanitarioRoutes] GET /recorridos error:', err.message);
        res.status(500).json({ success: false, message: 'Error al obtener recorridos' });
    }
});

// ─── Posición en tiempo real ─────────────────────────────────────────────────
// Flutter postea su posición periódicamente cuando tiene conexión.
// UPSERT por usuario_id — solo guardamos la última posición.

router.post('/posicion', async (req, res) => {
    const { usuario_id, lat, lng, precision, tarea_id } = req.body;
    if (!usuario_id || lat == null || lng == null) {
        return res.status(400).json({ success: false, message: 'usuario_id, lat y lng son requeridos' });
    }
    try {
        await db.query(`
            INSERT INTO posiciones_auxiliares (usuario_id, lat, lng, precision, tarea_id, updated_at)
            VALUES ($1, $2, $3, $4, $5, NOW())
            ON CONFLICT (usuario_id) DO UPDATE
                SET lat = EXCLUDED.lat,
                    lng = EXCLUDED.lng,
                    precision = EXCLUDED.precision,
                    tarea_id = EXCLUDED.tarea_id,
                    updated_at = NOW()
        `, [usuario_id, lat, lng, precision ?? null, tarea_id ?? null]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// Retorna las últimas posiciones de todos los auxiliares activos
// (actualizadas en los últimos 10 minutos)
router.get('/posiciones', requireAuth, async (req, res) => {
    try {
        const result = await db.query(`
            SELECT p.usuario_id, p.lat, p.lng, p.precision, p.tarea_id, p.updated_at,
                   u.nombre_completo, u.rol,
                   t.titulo AS tarea_titulo, t.estado AS tarea_estado
            FROM posiciones_auxiliares p
            JOIN usuarios u ON u.id = p.usuario_id
            LEFT JOIN tareas_fitosanitarias t ON t.id = p.tarea_id
            WHERE p.updated_at > NOW() - INTERVAL '10 minutes'
            ORDER BY p.updated_at DESC
        `);
        res.json({ success: true, data: result.rows });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// Retorna el recorrido activo (más reciente, último 24h) de un auxiliar
router.get('/recorridos/activo/:usuario_id', requireAuth, async (req, res) => {
    try {
        const result = await db.query(`
            SELECT r.id, r.puntos, r.waypoints, r.tarea_id, r.iniciado_en, r.finalizado_en,
                   t.titulo AS tarea_titulo
            FROM recorridos_fitosanitarios r
            LEFT JOIN tareas_fitosanitarias t ON t.id = r.tarea_id
            WHERE r.usuario_id = $1
              AND r.created_at > NOW() - INTERVAL '24 hours'
            ORDER BY r.created_at DESC
            LIMIT 1
        `, [req.params.usuario_id]);
        res.json({ success: true, data: result.rows[0] || null });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

module.exports = router;

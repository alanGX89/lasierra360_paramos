/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: PERFIL DE USUARIO + BUZÓN DE SUGERENCIAS - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Las consume la app móvil (módulo Configuración). Cada usuario accede solo a
 * lo suyo; la administración del buzón es de sysadmin y gerente.
 *
 *   GET   /api/perfil/me                        - Mi perfil
 *   PATCH /api/perfil/me                        - Actualizar mi perfil (y foto)
 *   GET   /api/perfil/sugerencias               - Mis sugerencias
 *   POST  /api/perfil/sugerencias               - Enviar sugerencia (idempotente por local_uuid)
 *   GET   /api/perfil/sugerencias/todas         - Todas (sysadmin / gerente)
 *   PATCH /api/perfil/sugerencias/:id/leida     - Marcar como leída (sysadmin / gerente)
 *   PATCH /api/perfil/sugerencias/:id/responder - Responder (sysadmin / gerente)
 *
 * Errores de validación: 400 { success:false, message, error }.
 */

const express = require('express');
const fs = require('fs');
const path = require('path');
const { requireAuth, requireRol, ROLES } = require('../middlewares/auth');
const db = require('../config/database');

const router = express.Router();
router.use(requireAuth);

const soloAdministracion = requireRol([ROLES.SYSADMIN, ROLES.GERENTE]);

const uploadDir = path.join(__dirname, '../../../public/uploads/perfiles');
const URL_BASE_FOTOS = '/public/uploads/perfiles/';

const uploadDirFirmas = path.join(__dirname, '../../../public/uploads/firmas');
const URL_BASE_FIRMAS = '/public/uploads/firmas/';

const TIPOS_SANGRE = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const TIPOS_SUGERENCIA = ['comentario', 'sugerencia', 'reclamo'];
const EXT_FOTO_VALIDAS = ['jpeg', 'jpg', 'png', 'webp'];
const MAX_FOTO_BYTES = 3 * 1024 * 1024;
const MAX_FIRMA_BYTES = 1024 * 1024;

const COLUMNAS_PERFIL = `
    id, username, rol, nombres, apellidos,
    to_char(fecha_nacimiento, 'YYYY-MM-DD') AS fecha_nacimiento,
    tipo_sangre, profesion, especialidad, foto_url, firma_url
`;

function fallo(res, status, message) {
    return res.status(status).json({ success: false, message, error: message });
}

function texto(valor) {
    return typeof valor === 'string' ? valor.trim() : '';
}

function aPerfil(row) {
    return {
        id: row.id,
        username: row.username,
        rol: row.rol,
        nombres: row.nombres || '',
        apellidos: row.apellidos || '',
        fecha_nacimiento: row.fecha_nacimiento || '',
        tipo_sangre: row.tipo_sangre || '',
        profesion: row.profesion || '',
        especialidad: row.especialidad || '',
        foto_url: row.foto_url || '',
        firma_url: row.firma_url || ''
    };
}

async function obtenerPerfil(usuarioId) {
    const result = await db.query(`SELECT ${COLUMNAS_PERFIL} FROM usuarios WHERE id = $1`, [usuarioId]);
    return result.rows[0] ? aPerfil(result.rows[0]) : null;
}

/** Fecha YYYY-MM-DD real (no 2026-02-31) y que no sea futura. */
function validarFechaNacimiento(valor) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor || '')) return 'La fecha de nacimiento debe tener formato AAAA-MM-DD';
    const [a, m, d] = valor.split('-').map(Number);
    const fecha = new Date(Date.UTC(a, m - 1, d));
    if (fecha.getUTCFullYear() !== a || fecha.getUTCMonth() !== m - 1 || fecha.getUTCDate() !== d) {
        return 'La fecha de nacimiento no existe';
    }
    if (valor > new Date().toISOString().slice(0, 10)) return 'La fecha de nacimiento no puede ser futura';
    if (a < 1900) return 'La fecha de nacimiento no es válida';
    return null;
}

/** Guarda la foto y devuelve la URL relativa, o { error }. */
function guardarFotoPerfil(fotoBase64, usuarioId) {
    const match = /^data:image\/(\w+);base64,(.+)$/.exec(fotoBase64 || '');
    if (!match) return { error: 'La foto debe venir como imagen en base64 (data:image/...)' };

    const [, ext, data] = match;
    if (!EXT_FOTO_VALIDAS.includes(ext.toLowerCase())) return { error: 'Formato de foto no permitido. Usa JPG, PNG o WEBP' };

    const buffer = Buffer.from(data, 'base64');
    if (buffer.length === 0) return { error: 'La foto está vacía' };
    if (buffer.length > MAX_FOTO_BYTES) return { error: 'La foto pesa más de 3 MB' };

    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    const nombreArchivo = `usuario-${usuarioId}-${Date.now()}.jpg`;
    fs.writeFileSync(path.join(uploadDir, nombreArchivo), buffer);
    return { url: URL_BASE_FOTOS + nombreArchivo };
}

/** Borra la foto anterior solo si está dentro de la carpeta de perfiles. */
function borrarFotoAnterior(fotoUrl) {
    if (!fotoUrl || !fotoUrl.startsWith(URL_BASE_FOTOS)) return;
    const archivo = path.join(uploadDir, path.basename(fotoUrl));
    fs.promises.unlink(archivo).catch(() => { /* ya no existía */ });
}

/** Guarda la firma (dibujada en el módulo "Mi firma") y devuelve la URL, o { error }. */
function guardarFirma(firmaBase64, usuarioId) {
    const match = /^data:image\/(\w+);base64,(.+)$/.exec(firmaBase64 || '');
    if (!match) return { error: 'La firma debe venir como imagen en base64 (data:image/...)' };

    const [, ext, data] = match;
    if (!EXT_FOTO_VALIDAS.includes(ext.toLowerCase())) return { error: 'Formato de firma no permitido' };

    const buffer = Buffer.from(data, 'base64');
    if (buffer.length === 0) return { error: 'La firma está vacía' };
    if (buffer.length > MAX_FIRMA_BYTES) return { error: 'La firma pesa más de 1 MB' };

    if (!fs.existsSync(uploadDirFirmas)) fs.mkdirSync(uploadDirFirmas, { recursive: true });
    const nombreArchivo = `usuario-${usuarioId}-${Date.now()}.png`;
    fs.writeFileSync(path.join(uploadDirFirmas, nombreArchivo), buffer);
    return { url: URL_BASE_FIRMAS + nombreArchivo };
}

/** Borra la firma anterior solo si está dentro de la carpeta de firmas. */
function borrarFirmaAnterior(firmaUrl) {
    if (!firmaUrl || !firmaUrl.startsWith(URL_BASE_FIRMAS)) return;
    const archivo = path.join(uploadDirFirmas, path.basename(firmaUrl));
    fs.promises.unlink(archivo).catch(() => { /* ya no existía */ });
}

// ═══════════════════════════════════════════════════════════════════════════════
// MI PERFIL
// ═══════════════════════════════════════════════════════════════════════════════

router.get('/me', async (req, res) => {
    try {
        const perfil = await obtenerPerfil(req.usuario.id);
        if (!perfil) return fallo(res, 404, 'Usuario no encontrado');
        res.json({ success: true, data: perfil });
    } catch (error) {
        console.error('[perfil] GET /me:', error.message);
        fallo(res, 500, 'Error al obtener el perfil');
    }
});

router.patch('/me', async (req, res) => {
    try {
        const body = req.body || {};
        const nombres = texto(body.nombres);
        const apellidos = texto(body.apellidos);
        const fechaNacimiento = texto(body.fecha_nacimiento);
        const tipoSangre = texto(body.tipo_sangre).toUpperCase();
        const profesion = texto(body.profesion);
        const especialidad = texto(body.especialidad);

        if (!nombres) return fallo(res, 400, 'Los nombres son obligatorios');
        if (!apellidos) return fallo(res, 400, 'Los apellidos son obligatorios');
        if (nombres.length > 100 || apellidos.length > 100) return fallo(res, 400, 'Nombres y apellidos admiten hasta 100 caracteres');
        if (!fechaNacimiento) return fallo(res, 400, 'La fecha de nacimiento es obligatoria');
        const errorFecha = validarFechaNacimiento(fechaNacimiento);
        if (errorFecha) return fallo(res, 400, errorFecha);
        if (!tipoSangre) return fallo(res, 400, 'El tipo de sangre es obligatorio');
        if (!TIPOS_SANGRE.includes(tipoSangre)) return fallo(res, 400, `Tipo de sangre inválido. Valores: ${TIPOS_SANGRE.join(', ')}`);
        if (profesion.length > 100 || especialidad.length > 100) return fallo(res, 400, 'Profesión y especialidad admiten hasta 100 caracteres');

        const usuarioId = req.usuario.id;
        const actual = await db.query('SELECT foto_url FROM usuarios WHERE id = $1', [usuarioId]);
        if (actual.rows.length === 0) return fallo(res, 404, 'Usuario no encontrado');
        const fotoAnterior = actual.rows[0].foto_url;

        let fotoUrl = fotoAnterior;
        if (body.foto_base64) {
            const foto = guardarFotoPerfil(body.foto_base64, usuarioId);
            if (foto.error) return fallo(res, 400, foto.error);
            fotoUrl = foto.url;
        }

        const nombreCompleto = `${nombres} ${apellidos}`;
        await db.query(
            `UPDATE usuarios SET
                nombres = $1, apellidos = $2, fecha_nacimiento = $3, tipo_sangre = $4,
                profesion = $5, especialidad = $6, foto_url = $7,
                nombre_completo = $8, updated_at = CURRENT_TIMESTAMP
             WHERE id = $9`,
            [nombres, apellidos, fechaNacimiento, tipoSangre,
             profesion || null, especialidad || null, fotoUrl, nombreCompleto, usuarioId]
        );

        if (fotoUrl !== fotoAnterior) borrarFotoAnterior(fotoAnterior);
        req.session.nombreCompleto = nombreCompleto;

        res.status(200).json({ success: true, data: await obtenerPerfil(usuarioId) });
    } catch (error) {
        console.error('[perfil] PATCH /me:', error.message);
        fallo(res, 500, 'Error al guardar el perfil');
    }
});

// ═══════════════════════════════════════════════════════════════════════════════
// MI FIRMA (se dibuja una vez y se reutiliza en los documentos: descargos, etc.)
// ═══════════════════════════════════════════════════════════════════════════════

router.put('/me/firma', async (req, res) => {
    try {
        const firmaBase64 = (req.body || {}).firma_base64;
        if (!firmaBase64) return fallo(res, 400, 'La firma es obligatoria');

        const usuarioId = req.usuario.id;
        const actual = await db.query('SELECT firma_url FROM usuarios WHERE id = $1', [usuarioId]);
        if (actual.rows.length === 0) return fallo(res, 404, 'Usuario no encontrado');
        const firmaAnterior = actual.rows[0].firma_url;

        const firma = guardarFirma(firmaBase64, usuarioId);
        if (firma.error) return fallo(res, 400, firma.error);

        await db.query('UPDATE usuarios SET firma_url = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [firma.url, usuarioId]);
        borrarFirmaAnterior(firmaAnterior);

        res.json({ success: true, data: { firma_url: firma.url } });
    } catch (error) {
        console.error('[perfil] PUT /me/firma:', error.message);
        fallo(res, 500, 'Error al guardar la firma');
    }
});

router.delete('/me/firma', async (req, res) => {
    try {
        const usuarioId = req.usuario.id;
        const actual = await db.query('SELECT firma_url FROM usuarios WHERE id = $1', [usuarioId]);
        if (actual.rows.length === 0) return fallo(res, 404, 'Usuario no encontrado');

        await db.query('UPDATE usuarios SET firma_url = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1', [usuarioId]);
        borrarFirmaAnterior(actual.rows[0].firma_url);

        res.json({ success: true });
    } catch (error) {
        console.error('[perfil] DELETE /me/firma:', error.message);
        fallo(res, 500, 'Error al borrar la firma');
    }
});

// ═══════════════════════════════════════════════════════════════════════════════
// SUGERENCIAS DEL USUARIO
// ═══════════════════════════════════════════════════════════════════════════════

const COLUMNAS_SUGERENCIA = 'id, local_uuid, tipo, asunto, mensaje, estado, respuesta, respondido_en, created_at';

router.get('/sugerencias', async (req, res) => {
    try {
        const result = await db.query(
            `SELECT ${COLUMNAS_SUGERENCIA} FROM sugerencias_usuarios
             WHERE usuario_id = $1 ORDER BY created_at DESC`,
            [req.usuario.id]
        );
        res.json({ success: true, data: result.rows });
    } catch (error) {
        console.error('[perfil] GET /sugerencias:', error.message);
        fallo(res, 500, 'Error al obtener las sugerencias');
    }
});

router.post('/sugerencias', async (req, res) => {
    try {
        const body = req.body || {};
        const localUuid = texto(body.local_uuid);
        const tipo = texto(body.tipo).toLowerCase();
        const asunto = texto(body.asunto);
        const mensaje = texto(body.mensaje);

        if (!localUuid || localUuid.length > 36) return fallo(res, 400, 'local_uuid es obligatorio (máximo 36 caracteres)');
        if (!TIPOS_SUGERENCIA.includes(tipo)) return fallo(res, 400, `Tipo inválido. Valores: ${TIPOS_SUGERENCIA.join(', ')}`);
        if (!asunto) return fallo(res, 400, 'El asunto es obligatorio');
        if (asunto.length > 120) return fallo(res, 400, 'El asunto admite hasta 120 caracteres');
        if (!mensaje) return fallo(res, 400, 'El mensaje es obligatorio');
        if (mensaje.length > 2000) return fallo(res, 400, 'El mensaje admite hasta 2000 caracteres');

        const insertado = await db.query(
            `INSERT INTO sugerencias_usuarios (local_uuid, usuario_id, tipo, asunto, mensaje)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (local_uuid) DO NOTHING
             RETURNING id`,
            [localUuid, req.usuario.id, tipo, asunto, mensaje]
        );
        if (insertado.rows.length > 0) {
            return res.status(201).json({ success: true, data: { id: insertado.rows[0].id } });
        }

        // El móvil reintentó: ya existía. Se responde igual sin duplicar.
        const existente = await db.query(
            'SELECT id FROM sugerencias_usuarios WHERE local_uuid = $1 AND usuario_id = $2',
            [localUuid, req.usuario.id]
        );
        if (existente.rows.length === 0) return fallo(res, 409, 'local_uuid ya está en uso');
        res.status(200).json({ success: true, data: { id: existente.rows[0].id } });
    } catch (error) {
        console.error('[perfil] POST /sugerencias:', error.message);
        fallo(res, 500, 'Error al enviar la sugerencia');
    }
});

// ═══════════════════════════════════════════════════════════════════════════════
// ADMINISTRACIÓN DEL BUZÓN (sysadmin / gerente)
// ═══════════════════════════════════════════════════════════════════════════════

router.get('/sugerencias/todas', soloAdministracion, async (req, res) => {
    try {
        const condiciones = [];
        const valores = [];
        const estado = texto(req.query.estado);
        const tipo = texto(req.query.tipo);
        if (estado) { valores.push(estado); condiciones.push(`s.estado = $${valores.length}`); }
        if (tipo) { valores.push(tipo); condiciones.push(`s.tipo = $${valores.length}`); }

        const result = await db.query(
            `SELECT s.id, s.local_uuid, s.tipo, s.asunto, s.mensaje, s.estado, s.respuesta,
                    s.respondido_en, s.created_at,
                    u.id AS autor_id, u.username AS autor_username, u.rol AS autor_rol,
                    COALESCE(u.nombre_completo, u.username) AS autor_nombre, u.foto_url AS autor_foto_url,
                    r.nombre_completo AS respondido_por_nombre
             FROM sugerencias_usuarios s
             JOIN usuarios u ON u.id = s.usuario_id
             LEFT JOIN usuarios r ON r.id = s.respondido_por
             ${condiciones.length ? 'WHERE ' + condiciones.join(' AND ') : ''}
             ORDER BY s.created_at DESC`,
            valores
        );
        res.json({ success: true, data: result.rows });
    } catch (error) {
        console.error('[perfil] GET /sugerencias/todas:', error.message);
        fallo(res, 500, 'Error al obtener el buzón');
    }
});

router.patch('/sugerencias/:id/leida', soloAdministracion, async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id)) return fallo(res, 400, 'Id inválido');
        // Solo pasa de enviado a leido; no pisa un respondido.
        await db.query("UPDATE sugerencias_usuarios SET estado = 'leido' WHERE id = $1 AND estado = 'enviado'", [id]);
        res.json({ success: true });
    } catch (error) {
        console.error('[perfil] PATCH /sugerencias/:id/leida:', error.message);
        fallo(res, 500, 'Error al marcar como leída');
    }
});

router.patch('/sugerencias/:id/responder', soloAdministracion, async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id)) return fallo(res, 400, 'Id inválido');
        const respuesta = texto((req.body || {}).respuesta);
        if (!respuesta) return fallo(res, 400, 'La respuesta es obligatoria');
        if (respuesta.length > 2000) return fallo(res, 400, 'La respuesta admite hasta 2000 caracteres');

        const result = await db.query(
            `UPDATE sugerencias_usuarios
             SET respuesta = $1, estado = 'respondido', respondido_por = $2, respondido_en = NOW()
             WHERE id = $3
             RETURNING ${COLUMNAS_SUGERENCIA}`,
            [respuesta, req.usuario.id, id]
        );
        if (result.rows.length === 0) return fallo(res, 404, 'Sugerencia no encontrada');
        res.json({ success: true, data: result.rows[0] });
    } catch (error) {
        console.error('[perfil] PATCH /sugerencias/:id/responder:', error.message);
        fallo(res, 500, 'Error al responder la sugerencia');
    }
});

module.exports = router;

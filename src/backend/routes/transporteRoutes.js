/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: TRANSPORTE AUTORIZADO DE LA COSECHA - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 * Empresas de transporte, camiones y choferes (con fotos y vencimientos) y la
 * AUTORIZACIÓN chofer + camión por campaña, que se imprime como carnet con QR.
 * Tablas de la migración 033.
 *
 *   GET  /api/transporte/resumen                      - todo para la pantalla
 *   GET  /api/transporte/para-oc                      - autorizaciones vigentes (Orden de Carga)
 *   POST|PUT /api/transporte/empresas[/:id]
 *   POST|PUT /api/transporte/choferes[/:id]           POST /choferes/:id/foto   (multipart "foto")
 *   POST|PUT /api/transporte/camiones[/:id]           POST /camiones/:id/foto?tipo=frente|lateral
 *   POST|PUT /api/transporte/autorizaciones[/:id]     POST /autorizaciones/:id/suspender | /reactivar
 *   GET  /api/transporte/autorizaciones/:id/carnet.pdf
 *   GET  /api/transporte/carnets.pdf?ids=1,2           - hoja A4 para imprimir (sin ids: las vigentes)
 *   GET|POST /api/transporte/enlace-todos              - enlace público de todos los carnets (POST {nuevo:true} lo cambia)
 *
 * Públicas (sin sesión; el token no se puede adivinar) — las abre el QR del carnet:
 *   GET  /t/:token               - verificación en garita o balanza
 *   GET  /t/:token/carnet.pdf    - el carnet, para mandarlo por WhatsApp al chofer o al cliente
 *   GET  /t/todos/:token         - PDF con todos los carnets vigentes (migración 034)
 */
'use strict';

const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const { requireAuth, requirePermiso, PERMISOS } = require('../middlewares/auth');
const db = require('../config/database');
const TransporteCarnetPdfService = require('../services/TransporteCarnetPdfService');

// Fotos en public/uploads (volumen persistente en Docker)
const DIR_FOTOS = path.join(__dirname, '../../../public/uploads/transporte');
const URL_FOTOS = '/public/uploads/transporte';
const subida = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => { fs.mkdirSync(DIR_FOTOS, { recursive: true }); cb(null, DIR_FOTOS); },
        filename: (req, file, cb) => {
            const ext = file.mimetype === 'image/png' ? '.png' : '.jpg';
            cb(null, `tr-${req.params.id}-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
        }
    }),
    // Solo JPG o PNG: el carnet en PDF no puede usar WebP
    fileFilter: (req, file, cb) => cb(null, ['image/jpeg', 'image/png'].includes(file.mimetype)),
    limits: { fileSize: 8 * 1024 * 1024, files: 1 }
});

const fallo = (res, status, message) => res.status(status).json({ success: false, error: message, message });
const texto = (v, max = 200) => (v === undefined || v === null ? null : String(v).trim().slice(0, max) || null);
const numero = (v) => (v === '' || v === null || v === undefined || isNaN(Number(v)) ? null : Number(v));
const fecha = (v) => (v && /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? String(v).slice(0, 10) : null);
const quien = (req) => (req.usuario && (req.usuario.nombre_completo || req.usuario.username)) || 'sistema';

/** "5668 - rca" → "5668-RCA" (así no se carga dos veces el mismo camión) */
function normalizarPlaca(p) {
    const s = String(p || '').toUpperCase().replace(/\s+/g, ' ').trim();
    const m = /^(\d{3,4})\s*-?\s*([A-Z]{3})$/.exec(s);
    return m ? `${m[1]}-${m[2]}` : s.replace(/\s+/g, '');
}

// Hoy en Bolivia (las vigencias y vencimientos son por día)
const HOY = `(now() AT TIME ZONE 'America/La_Paz')::date`;

const SELECT_AUT = `
    SELECT a.*, to_char(a.desde, 'YYYY-MM-DD') AS desde, to_char(a.hasta, 'YYYY-MM-DD') AS hasta,
           ch.nombre AS chofer_nombre, ch.ci AS chofer_ci, ch.celular AS chofer_celular, ch.foto AS chofer_foto,
           ch.licencia_numero, ch.licencia_categoria, to_char(ch.licencia_vence, 'YYYY-MM-DD') AS licencia_vence,
           ca.placa, ca.marca, ca.modelo, ca.color, ca.tipo_camion, ca.capacidad_tn, ca.tara_kg,
           ca.foto_frente, ca.foto_lateral,
           to_char(ca.soat_vence, 'YYYY-MM-DD') AS soat_vence, to_char(ca.inspeccion_vence, 'YYYY-MM-DD') AS inspeccion_vence,
           e.nombre AS empresa_nombre, e.contacto AS empresa_contacto, e.telefono AS empresa_telefono,
           CASE WHEN a.estado = 'suspendida' THEN 'suspendida'
                WHEN ${HOY} < a.desde THEN 'por_iniciar'
                WHEN ${HOY} > a.hasta THEN 'vencida'
                ELSE 'vigente' END AS situacion,
           (SELECT count(*)::int FROM ordenes_carga oc
             WHERE regexp_replace(upper(coalesce(oc.placa, '')), '[^A-Z0-9]', '', 'g') = regexp_replace(ca.placa, '[^A-Z0-9]', '', 'g')
               AND (oc.fecha_despacho IS NULL OR oc.fecha_despacho BETWEEN a.desde AND a.hasta)) AS viajes
    FROM transporte_autorizaciones a
    JOIN transporte_choferes ch ON ch.id = a.chofer_id
    JOIN transporte_camiones ca ON ca.id = a.camion_id
    LEFT JOIN transporte_empresas e ON e.id = coalesce(ca.empresa_id, ch.empresa_id)`;

/** Documentos vencidos o por vencer (30 días) del chofer y del camión */
function alertas(a, hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' })) {
    const en30 = new Date(Date.parse(hoy) + 30 * 86400000).toISOString().slice(0, 10);
    return [['Licencia de conducir', a.licencia_vence], ['SOAT', a.soat_vence], ['Inspección técnica', a.inspeccion_vence]]
        .filter(([, f]) => f && f <= en30)
        .map(([doc, f]) => ({ doc, vence: f, estado: f < hoy ? 'vencido' : 'por_vencer' }));
}

const conAlertas = (a) => ({ ...a, alertas: alertas(a) });

async function autorizacion(where, params) {
    const { rows } = await db.query(`${SELECT_AUT} WHERE ${where}`, params);
    return rows[0] ? conAlertas(rows[0]) : null;
}

/** URL pública del carnet (la que va en el QR y en el mensaje de WhatsApp) */
const urlPublica = (req) => (a) => `${req.protocol}://${req.get('host')}/t/${a.token}`;

/** TR-26-001: correlativo por año de inicio */
async function siguienteCodigo(desde) {
    const yy = String(desde).slice(2, 4);
    const { rows } = await db.query(
        `SELECT COALESCE(MAX(substring(codigo FROM '(\\d+)$')::int), 0) AS n FROM transporte_autorizaciones WHERE codigo LIKE $1`,
        [`TR-${yy}-%`]);
    return `TR-${yy}-${String(rows[0].n + 1).padStart(3, '0')}`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// API del ERP (con sesión)
// ═══════════════════════════════════════════════════════════════════════════════
const router = express.Router();
router.use(requireAuth);
// Express 4 no atrapa los errores de funciones async: cada ruta async responde 500 en vez de colgarse
['get', 'post', 'put'].forEach(metodo => {
    const original = router[metodo].bind(router);
    router[metodo] = (ruta, ...manejadores) => original(ruta, ...manejadores.map(h =>
        h.constructor.name === 'AsyncFunction'
            ? (req, res, next) => h(req, res, next).catch(e => {
                console.error(`Transporte ${metodo.toUpperCase()} ${ruta}:`, e.message);
                if (!res.headersSent) fallo(res, 500, 'No se pudo completar la operación');
            })
            : h));
});
const ver = requirePermiso(PERMISOS.TRANSPORTE_VER);
const editar = requirePermiso(PERMISOS.TRANSPORTE_EDITAR);

router.get('/resumen', ver, async (req, res) => {
    try {
        const [emp, cho, cam, aut] = await Promise.all([
            db.query(`SELECT * FROM transporte_empresas ORDER BY activo DESC, nombre`),
            db.query(`SELECT ch.*, to_char(ch.licencia_vence, 'YYYY-MM-DD') AS licencia_vence, e.nombre AS empresa_nombre
                      FROM transporte_choferes ch LEFT JOIN transporte_empresas e ON e.id = ch.empresa_id ORDER BY ch.activo DESC, ch.nombre`),
            db.query(`SELECT ca.*, to_char(ca.soat_vence, 'YYYY-MM-DD') AS soat_vence, to_char(ca.inspeccion_vence, 'YYYY-MM-DD') AS inspeccion_vence,
                             e.nombre AS empresa_nombre
                      FROM transporte_camiones ca LEFT JOIN transporte_empresas e ON e.id = ca.empresa_id ORDER BY ca.activo DESC, ca.placa`),
            db.query(`${SELECT_AUT} ORDER BY (a.estado = 'vigente' AND ${HOY} BETWEEN a.desde AND a.hasta) DESC, a.codigo DESC`)
        ]);
        res.json({
            success: true,
            data: { empresas: emp.rows, choferes: cho.rows, camiones: cam.rows, autorizaciones: aut.rows.map(conAlertas), url_base: `${req.protocol}://${req.get('host')}` }
        });
    } catch (e) {
        console.error('Transporte / resumen:', e.message);
        fallo(res, 500, 'No se pudo cargar el transporte autorizado');
    }
});

// Para la Orden de Carga: elegir el camión y completar chofer, empresa, etc.
router.get('/para-oc', async (req, res) => {
    try {
        const { rows } = await db.query(`${SELECT_AUT} WHERE a.estado = 'vigente' AND ${HOY} BETWEEN a.desde AND a.hasta ORDER BY ca.placa`);
        res.json({ success: true, data: rows.map(conAlertas).map(a => ({
            id: a.id, codigo: a.codigo, placa: a.placa, empresa: a.empresa_nombre, chofer: a.chofer_nombre, ci: a.chofer_ci,
            celular: a.chofer_celular, tipo_camion: a.tipo_camion, marca: a.marca, color: a.color, capacidad_tn: a.capacidad_tn,
            tara_kg: a.tara_kg, hasta: a.hasta, alertas: a.alertas
        })) });
    } catch (e) {
        fallo(res, 500, 'No se pudieron cargar los camiones autorizados');
    }
});

// ── Empresas ─────────────────────────────────────────────────────────────────
const datosEmpresa = (b) => ({ nombre: texto(b.nombre, 150), contacto: texto(b.contacto, 120), telefono: texto(b.telefono, 40), nit: texto(b.nit, 30), observaciones: texto(b.observaciones, 2000), activo: b.activo !== false });

router.post('/empresas', editar, async (req, res) => {
    const d = datosEmpresa(req.body);
    if (!d.nombre) return fallo(res, 400, 'Falta el nombre de la empresa');
    const { rows } = await db.query(
        `INSERT INTO transporte_empresas (nombre, contacto, telefono, nit, observaciones, activo) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [d.nombre, d.contacto, d.telefono, d.nit, d.observaciones, d.activo]);
    res.json({ success: true, data: rows[0] });
});
router.put('/empresas/:id', editar, async (req, res) => {
    const d = datosEmpresa(req.body);
    if (!d.nombre) return fallo(res, 400, 'Falta el nombre de la empresa');
    const { rows } = await db.query(
        `UPDATE transporte_empresas SET nombre=$1, contacto=$2, telefono=$3, nit=$4, observaciones=$5, activo=$6, updated_at=now() WHERE id=$7 RETURNING *`,
        [d.nombre, d.contacto, d.telefono, d.nit, d.observaciones, d.activo, req.params.id]);
    if (!rows.length) return fallo(res, 404, 'Empresa no encontrada');
    res.json({ success: true, data: rows[0] });
});

// ── Choferes ─────────────────────────────────────────────────────────────────
const datosChofer = (b) => ({
    empresa_id: numero(b.empresa_id), nombre: texto(b.nombre, 120), ci: texto(b.ci, 30), celular: texto(b.celular, 30),
    licencia_numero: texto(b.licencia_numero, 30), licencia_categoria: texto(b.licencia_categoria, 10), licencia_vence: fecha(b.licencia_vence),
    observaciones: texto(b.observaciones, 2000), activo: b.activo !== false
});
router.post('/choferes', editar, async (req, res) => {
    const d = datosChofer(req.body);
    if (!d.nombre) return fallo(res, 400, 'Falta el nombre del chofer');
    if (d.ci) {
        const dup = await db.query(`SELECT nombre FROM transporte_choferes WHERE ci = $1`, [d.ci]);
        if (dup.rows.length) return fallo(res, 409, `Ya existe un chofer con C.I. ${d.ci}: ${dup.rows[0].nombre}`);
    }
    const { rows } = await db.query(
        `INSERT INTO transporte_choferes (empresa_id, nombre, ci, celular, licencia_numero, licencia_categoria, licencia_vence, observaciones, activo)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [d.empresa_id, d.nombre, d.ci, d.celular, d.licencia_numero, d.licencia_categoria, d.licencia_vence, d.observaciones, d.activo]);
    res.json({ success: true, data: rows[0] });
});
router.put('/choferes/:id', editar, async (req, res) => {
    const d = datosChofer(req.body);
    if (!d.nombre) return fallo(res, 400, 'Falta el nombre del chofer');
    const { rows } = await db.query(
        `UPDATE transporte_choferes SET empresa_id=$1, nombre=$2, ci=$3, celular=$4, licencia_numero=$5, licencia_categoria=$6,
                licencia_vence=$7, observaciones=$8, activo=$9, updated_at=now() WHERE id=$10 RETURNING *`,
        [d.empresa_id, d.nombre, d.ci, d.celular, d.licencia_numero, d.licencia_categoria, d.licencia_vence, d.observaciones, d.activo, req.params.id]);
    if (!rows.length) return fallo(res, 404, 'Chofer no encontrado');
    res.json({ success: true, data: rows[0] });
});
router.post('/choferes/:id/foto', editar, subida.single('foto'), async (req, res) => {
    if (!req.file) return fallo(res, 400, 'La foto tiene que ser JPG o PNG (máx. 8 MB)');
    const url = `${URL_FOTOS}/${req.file.filename}`;
    const { rows } = await db.query(`UPDATE transporte_choferes SET foto=$1, updated_at=now() WHERE id=$2 RETURNING *`, [url, req.params.id]);
    if (!rows.length) return fallo(res, 404, 'Chofer no encontrado');
    res.json({ success: true, data: rows[0] });
});

// ── Camiones ─────────────────────────────────────────────────────────────────
const datosCamion = (b) => ({
    empresa_id: numero(b.empresa_id), placa: normalizarPlaca(b.placa), marca: texto(b.marca, 60), modelo: texto(b.modelo, 60),
    color: texto(b.color, 40), tipo_camion: texto(b.tipo_camion, 40), capacidad_tn: numero(b.capacidad_tn), tara_kg: numero(b.tara_kg),
    soat_vence: fecha(b.soat_vence), inspeccion_vence: fecha(b.inspeccion_vence), observaciones: texto(b.observaciones, 2000), activo: b.activo !== false
});
router.post('/camiones', editar, async (req, res) => {
    const d = datosCamion(req.body);
    if (!d.placa) return fallo(res, 400, 'Falta la placa');
    const dup = await db.query(`SELECT id FROM transporte_camiones WHERE placa = $1`, [d.placa]);
    if (dup.rows.length) return fallo(res, 409, `El camión ${d.placa} ya está cargado`);
    const { rows } = await db.query(
        `INSERT INTO transporte_camiones (empresa_id, placa, marca, modelo, color, tipo_camion, capacidad_tn, tara_kg, soat_vence, inspeccion_vence, observaciones, activo)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
        [d.empresa_id, d.placa, d.marca, d.modelo, d.color, d.tipo_camion, d.capacidad_tn, d.tara_kg, d.soat_vence, d.inspeccion_vence, d.observaciones, d.activo]);
    res.json({ success: true, data: rows[0] });
});
router.put('/camiones/:id', editar, async (req, res) => {
    const d = datosCamion(req.body);
    if (!d.placa) return fallo(res, 400, 'Falta la placa');
    const dup = await db.query(`SELECT id FROM transporte_camiones WHERE placa = $1 AND id <> $2`, [d.placa, req.params.id]);
    if (dup.rows.length) return fallo(res, 409, `Otra ficha ya tiene la placa ${d.placa}`);
    const { rows } = await db.query(
        `UPDATE transporte_camiones SET empresa_id=$1, placa=$2, marca=$3, modelo=$4, color=$5, tipo_camion=$6, capacidad_tn=$7, tara_kg=$8,
                soat_vence=$9, inspeccion_vence=$10, observaciones=$11, activo=$12, updated_at=now() WHERE id=$13 RETURNING *`,
        [d.empresa_id, d.placa, d.marca, d.modelo, d.color, d.tipo_camion, d.capacidad_tn, d.tara_kg, d.soat_vence, d.inspeccion_vence, d.observaciones, d.activo, req.params.id]);
    if (!rows.length) return fallo(res, 404, 'Camión no encontrado');
    res.json({ success: true, data: rows[0] });
});
router.post('/camiones/:id/foto', editar, subida.single('foto'), async (req, res) => {
    if (!req.file) return fallo(res, 400, 'La foto tiene que ser JPG o PNG (máx. 8 MB)');
    const campo = req.query.tipo === 'lateral' ? 'foto_lateral' : 'foto_frente';
    const url = `${URL_FOTOS}/${req.file.filename}`;
    const { rows } = await db.query(`UPDATE transporte_camiones SET ${campo}=$1, updated_at=now() WHERE id=$2 RETURNING *`, [url, req.params.id]);
    if (!rows.length) return fallo(res, 404, 'Camión no encontrado');
    res.json({ success: true, data: rows[0] });
});

// ── Autorizaciones (lo que se imprime como carnet) ───────────────────────────
const datosAut = (b) => ({
    chofer_id: numero(b.chofer_id), camion_id: numero(b.camion_id), campania: texto(b.campania, 40),
    propiedad: texto(b.propiedad, 60) || 'RIO VERDE', desde: fecha(b.desde), hasta: fecha(b.hasta), observaciones: texto(b.observaciones, 2000)
});
function validarAut(d) {
    if (!d.chofer_id) return 'Elige el chofer';
    if (!d.camion_id) return 'Elige el camión';
    if (!d.desde || !d.hasta) return 'Faltan las fechas de vigencia';
    if (d.hasta < d.desde) return 'La vigencia termina antes de empezar';
    return null;
}

router.post('/autorizaciones', editar, async (req, res) => {
    const d = datosAut(req.body);
    const error = validarAut(d);
    if (error) return fallo(res, 400, error);
    try {
        // El mismo camión no puede tener dos autorizaciones vigentes que se pisen
        const cruce = await db.query(
            `SELECT codigo FROM transporte_autorizaciones WHERE camion_id = $1 AND estado = 'vigente' AND desde <= $3 AND hasta >= $2`,
            [d.camion_id, d.desde, d.hasta]);
        if (cruce.rows.length) return fallo(res, 409, `Ese camión ya tiene la autorización ${cruce.rows[0].codigo} en esas fechas`);
        for (let intento = 1; ; intento++) {
            const codigo = await siguienteCodigo(d.desde);
            try {
                const { rows } = await db.query(
                    `INSERT INTO transporte_autorizaciones (codigo, token, chofer_id, camion_id, campania, propiedad, desde, hasta, observaciones, creado_por)
                     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
                    [codigo, crypto.randomBytes(18).toString('base64url'), d.chofer_id, d.camion_id, d.campania, d.propiedad, d.desde, d.hasta, d.observaciones, quien(req)]);
                return res.json({ success: true, data: await autorizacion('a.id = $1', [rows[0].id]) });
            } catch (e) {
                if (e.code !== '23505' || intento >= 3) throw e;   // dos al mismo tiempo: el siguiente código
            }
        }
    } catch (e) {
        console.error('Transporte / autorización:', e.message);
        fallo(res, 500, 'No se pudo crear la autorización');
    }
});
router.put('/autorizaciones/:id', editar, async (req, res) => {
    const d = datosAut(req.body);
    const error = validarAut(d);
    if (error) return fallo(res, 400, error);
    const cruce = await db.query(
        `SELECT codigo FROM transporte_autorizaciones WHERE camion_id = $1 AND estado = 'vigente' AND desde <= $3 AND hasta >= $2 AND id <> $4`,
        [d.camion_id, d.desde, d.hasta, req.params.id]);
    if (cruce.rows.length) return fallo(res, 409, `Ese camión ya tiene la autorización ${cruce.rows[0].codigo} en esas fechas`);
    const { rowCount } = await db.query(
        `UPDATE transporte_autorizaciones SET chofer_id=$1, camion_id=$2, campania=$3, propiedad=$4, desde=$5, hasta=$6, observaciones=$7, updated_at=now() WHERE id=$8`,
        [d.chofer_id, d.camion_id, d.campania, d.propiedad, d.desde, d.hasta, d.observaciones, req.params.id]);
    if (!rowCount) return fallo(res, 404, 'Autorización no encontrada');
    res.json({ success: true, data: await autorizacion('a.id = $1', [req.params.id]) });
});
router.post('/autorizaciones/:id/suspender', editar, async (req, res) => {
    const motivo = texto(req.body && req.body.motivo, 1000);
    if (!motivo) return fallo(res, 400, 'Escribe el motivo de la suspensión');
    await db.query(`UPDATE transporte_autorizaciones SET estado='suspendida', motivo_suspension=$1, updated_at=now() WHERE id=$2`, [motivo, req.params.id]);
    res.json({ success: true, data: await autorizacion('a.id = $1', [req.params.id]) });
});
router.post('/autorizaciones/:id/reactivar', editar, async (req, res) => {
    await db.query(`UPDATE transporte_autorizaciones SET estado='vigente', motivo_suspension=NULL, updated_at=now() WHERE id=$1`, [req.params.id]);
    res.json({ success: true, data: await autorizacion('a.id = $1', [req.params.id]) });
});

const enviarPdf = (res, buf, nombre) => {
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${nombre}"`, 'Content-Length': buf.length });
    res.send(buf);
};

router.get('/autorizaciones/:id/carnet.pdf', ver, async (req, res) => {
    try {
        const a = await autorizacion('a.id = $1', [req.params.id]);
        if (!a) return fallo(res, 404, 'Autorización no encontrada');
        enviarPdf(res, await TransporteCarnetPdfService.carnet(a, urlPublica(req)), `carnet_${a.codigo}_${a.placa}.pdf`);
    } catch (e) {
        console.error('Transporte / carnet:', e.message);
        fallo(res, 500, 'No se pudo generar el carnet');
    }
});
router.get('/carnets.pdf', ver, async (req, res) => {
    try {
        const ids = String(req.query.ids || '').split(',').map(n => parseInt(n, 10)).filter(Boolean);
        const { rows } = ids.length
            ? await db.query(`${SELECT_AUT} WHERE a.id = ANY($1) ORDER BY a.codigo`, [ids])
            : await db.query(`${SELECT_AUT} WHERE a.estado = 'vigente' AND ${HOY} <= a.hasta ORDER BY a.codigo`);
        if (!rows.length) return fallo(res, 404, 'No hay carnets para imprimir');
        const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
        enviarPdf(res, await TransporteCarnetPdfService.hoja(rows, urlPublica(req)), `carnets_transporte_${hoy}.pdf`);
    } catch (e) {
        console.error('Transporte / hoja de carnets:', e.message);
        fallo(res, 500, 'No se pudo generar la hoja de carnets');
    }
});

// Enlace público con todos los carnets vigentes: uno solo activo a la vez
const urlTodos = (req, token) => `${req.protocol}://${req.get('host')}/t/todos/${token}`;
router.get('/enlace-todos', ver, async (req, res) => {
    const e = (await db.query(`SELECT token, creado_por, created_at FROM transporte_enlaces WHERE activo ORDER BY id DESC LIMIT 1`)).rows[0];
    res.json({ success: true, data: e ? { url: urlTodos(req, e.token), creado_por: e.creado_por, creado: e.created_at } : null });
});
router.post('/enlace-todos', editar, async (req, res) => {
    const nuevo = !!(req.body && req.body.nuevo);
    const client = await db.getClient();
    try {
        await client.query('BEGIN');
        let e = nuevo ? null : (await client.query(`SELECT token, creado_por, created_at FROM transporte_enlaces WHERE activo ORDER BY id DESC LIMIT 1`)).rows[0];
        if (!e) {
            // Cambiar el enlace deja sin efecto el anterior (por si se compartió de más)
            await client.query(`UPDATE transporte_enlaces SET activo = FALSE, revocado_en = now() WHERE activo`);
            e = (await client.query(`INSERT INTO transporte_enlaces (token, creado_por) VALUES ($1, $2) RETURNING token, creado_por, created_at`,
                [crypto.randomBytes(18).toString('base64url'), quien(req)])).rows[0];
        }
        await client.query('COMMIT');
        res.json({ success: true, data: { url: urlTodos(req, e.token), creado_por: e.creado_por, creado: e.created_at } });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }
});

// ═══════════════════════════════════════════════════════════════════════════════
// Públicas: lo que abre el QR del carnet (garita, balanza, cliente, el chofer)
// ═══════════════════════════════════════════════════════════════════════════════
const publico = express.Router();
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tokenValido = (t) => /^[A-Za-z0-9_-]{16,64}$/.test(t || '');
// El C.I. completo no se muestra en la página pública
const ciParcial = (ci) => (ci ? String(ci).replace(/.(?=.{3})/g, '•') : '—');

// PDF con todos los carnets vigentes (el enlace que se comparte con el cliente o la garita)
publico.get('/todos/:token', async (req, res) => {
    const aviso = (status, titulo, texto) => res.status(status).set('Cache-Control', 'no-store').send(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(titulo)}</title></head>
<body style="margin:0;font-family:system-ui,sans-serif;background:#eef2ee;color:#0f172a;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px">
<div style="background:#fff;border-radius:14px;padding:24px;max-width:420px;text-align:center;box-shadow:0 4px 14px rgba(15,23,42,.08)">
<img src="/public/assets/images/rio-verde-logo.png" alt="Río Verde" style="height:48px;max-width:100%"><h1 style="font-size:20px;margin:12px 0 6px">${esc(titulo)}</h1>
<p style="color:#475569;margin:0">${esc(texto)}</p></div></body></html>`);
    try {
        if (!tokenValido(req.params.token)) return aviso(404, 'Enlace no válido', 'El enlace está incompleto o ya no funciona. Pida uno nuevo a la administración.');
        const e = (await db.query(`SELECT id FROM transporte_enlaces WHERE token = $1 AND activo`, [req.params.token])).rows[0];
        if (!e) return aviso(404, 'Enlace no válido', 'El enlace está incompleto o ya no funciona. Pida uno nuevo a la administración.');
        const { rows } = await db.query(`${SELECT_AUT} WHERE a.estado = 'vigente' AND ${HOY} BETWEEN a.desde AND a.hasta ORDER BY a.codigo`);
        if (!rows.length) return aviso(200, 'No hay carnets vigentes', 'Por ahora no hay camiones autorizados. Vuelva a abrir este enlace más tarde.');
        const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
        res.set('Cache-Control', 'no-store');
        enviarPdf(res, await TransporteCarnetPdfService.hoja(rows, urlPublica(req)), `carnets_transporte_${hoy}.pdf`);
    } catch (err) {
        console.error('Transporte / enlace de todos:', err.message);
        aviso(500, 'No se pudo generar el PDF', 'Intente de nuevo en un momento.');
    }
});

publico.get('/:token/carnet.pdf', async (req, res) => {
    try {
        if (!tokenValido(req.params.token)) return res.status(404).send('Carnet no encontrado');
        const a = await autorizacion('a.token = $1', [req.params.token]);
        if (!a) return res.status(404).send('Carnet no encontrado');
        enviarPdf(res, await TransporteCarnetPdfService.carnet(a, urlPublica(req)), `carnet_${a.codigo}_${a.placa}.pdf`);
    } catch (e) {
        res.status(500).send('No se pudo generar el carnet');
    }
});

publico.get('/:token', async (req, res) => {
    let a = null;
    try { if (tokenValido(req.params.token)) a = await autorizacion('a.token = $1', [req.params.token]); } catch (_) { /* se muestra como no encontrado */ }
    const fechaBO = (f) => (f ? f.split('-').reverse().join('/') : '—');
    const ok = a && a.situacion === 'vigente';
    const titulo = !a ? 'Carnet no encontrado' : { vigente: 'AUTORIZADO', vencida: 'AUTORIZACIÓN VENCIDA', suspendida: 'AUTORIZACIÓN SUSPENDIDA', por_iniciar: 'TODAVÍA NO VIGENTE' }[a.situacion];
    const color = ok ? '#15803d' : '#b91c1c';
    res.set('Cache-Control', 'no-store');
    res.send(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(a ? a.codigo : 'Carnet')} · Transporte autorizado</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#eef2ee;color:#0f172a}
.cab{background:#fff;color:#0f3a12;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:4px solid #0f3a12;border-bottom:3px solid #80c500}
.cab img{height:40px;width:auto}.cab small{display:block;color:#475569;font-size:12px;text-align:right}.cab b{font-size:13px}
main{max-width:520px;margin:0 auto;padding:16px}
.estado{border-radius:14px;padding:18px;text-align:center;color:#fff;background:${color};font-weight:800;font-size:22px;letter-spacing:.5px}
.estado small{display:block;font-weight:500;font-size:14px;margin-top:4px;opacity:.95}
.tarjeta{background:#fff;border-radius:14px;margin-top:14px;padding:14px;display:flex;gap:14px;align-items:flex-start;box-shadow:0 4px 14px rgba(15,23,42,.06)}
.tarjeta img{width:90px;height:110px;object-fit:cover;border-radius:10px;background:#e2e8f0;flex:none}
.camion img{width:100%;height:170px;border-radius:10px}
.dato{font-size:13px;color:#475569;margin:4px 0}.dato b{color:#0f172a}
h2{margin:0 0 6px;font-size:18px}.placa{display:inline-block;border:2px solid #0f172a;border-radius:6px;padding:2px 10px;font-weight:800;font-size:20px;letter-spacing:1px;margin:4px 0}
.alerta{background:#fef3c7;color:#92400e;border-radius:10px;padding:10px 12px;margin-top:10px;font-size:14px}
.alerta.mal{background:#fee2e2;color:#991b1b}
a.btn{display:block;text-align:center;margin-top:14px;padding:14px;border-radius:12px;background:#1b5e20;color:#fff;text-decoration:none;font-weight:700}
footer{text-align:center;color:#64748b;font-size:12px;margin:18px 0}
</style></head><body>
<div class="cab"><img src="/public/assets/images/rio-verde-logo.png" alt="Río Verde"><div><b>TRANSPORTE AUTORIZADO</b><small>${esc(a ? (a.propiedad || 'Río Verde') : 'Río Verde')}</small></div></div>
<main>
${!a ? `<div class="estado" style="background:#475569">Carnet no encontrado<small>El código no existe o el enlace está incompleto.</small></div>` : `
<div class="estado">${esc(titulo)}<small>${esc(a.codigo)} · vigencia ${fechaBO(a.desde)} al ${fechaBO(a.hasta)}</small></div>
${a.situacion === 'suspendida' && a.motivo_suspension ? `<div class="alerta mal">Motivo: ${esc(a.motivo_suspension)}</div>` : ''}
${a.alertas.map(x => `<div class="alerta ${x.estado === 'vencido' ? 'mal' : ''}">${esc(x.doc)} ${x.estado === 'vencido' ? 'vencida/o el' : 'vence el'} ${fechaBO(x.vence)}</div>`).join('')}
<div class="tarjeta">
  ${a.chofer_foto ? `<img src="${esc(a.chofer_foto)}" alt="Foto del chofer">` : ''}
  <div><h2>${esc(a.chofer_nombre)}</h2>
  <p class="dato">C.I. <b>${esc(ciParcial(a.chofer_ci))}</b></p>
  <p class="dato">Empresa <b>${esc(a.empresa_nombre || '—')}</b></p>
  ${a.campania ? `<p class="dato">Cosecha <b>${esc(a.campania)}</b></p>` : ''}</div>
</div>
<div class="tarjeta camion" style="display:block">
  ${a.foto_frente || a.foto_lateral ? `<img src="${esc(a.foto_frente || a.foto_lateral)}" alt="Foto del camión">` : ''}
  <div class="placa">${esc(a.placa)}</div>
  <p class="dato"><b>${esc([a.marca, a.modelo, a.color].filter(Boolean).join(' · ') || '—')}</b></p>
  ${a.tipo_camion || a.capacidad_tn ? `<p class="dato">${esc([a.tipo_camion, a.capacidad_tn ? Number(a.capacidad_tn) + ' t' : null].filter(Boolean).join(' · '))}</p>` : ''}
</div>
<a class="btn" href="/t/${esc(a.token)}/carnet.pdf">Descargar el carnet (PDF)</a>`}
<footer>Verificado el ${new Date().toLocaleString('es-BO', { timeZone: 'America/La_Paz', hour12: false })} · sistema LaSierra360</footer>
</main></body></html>`);
});

module.exports = { router, publico, normalizarPlaca, alertas };

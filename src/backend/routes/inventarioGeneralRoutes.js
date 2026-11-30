/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * RUTAS: INVENTARIO GENERAL - ERP LaSierra360
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Equipos, herramientas y bienes de la propiedad (no se consumen como los
 * agroquímicos). Tablas de la migración 031.
 *
 *   GET    /api/inventario-general/categorias
 *   GET    /api/inventario-general?q=&categoria=&estado=&condicion=&ubicacion=&bajas=1
 *   GET    /api/inventario-general/resumen
 *   GET    /api/inventario-general/exportar        - Excel (sin fotos), con los filtros de pantalla
 *   GET    /api/inventario-general/exportar-pdf    - PDF ordenado por categoría, con fotos
 *   GET    /api/inventario-general/:id             - ficha + fotos + historial
 *   POST   /api/inventario-general                 - alta (código RV-XXX-NNN automático)
 *   PUT    /api/inventario-general/:id             - edición (queda en el historial qué cambió)
 *   POST   /api/inventario-general/:id/baja        - { motivo }
 *   POST   /api/inventario-general/:id/reactivar
 *   POST   /api/inventario-general/:id/mantenimiento - { fecha, servicio, motivo, responsable, costo, moneda }
 *   POST   /api/inventario-general/:id/fotos       - multipart "fotos" (hasta 8)
 *   PATCH  /api/inventario-general/:id/fotos/:fotoId/principal
 *   DELETE /api/inventario-general/:id/fotos/:fotoId
 *
 *   GET    /api/inventario-general/propiedades            - catálogo de dueños (antes era el enum propio/tercero)
 *   POST   /api/inventario-general/propiedades             - { nombre }
 *   PUT    /api/inventario-general/propiedades/:id         - { nombre, activo }
 *   POST   /api/inventario-general/propiedades/:id/logo    - multipart "logo" (1 imagen)
 *   DELETE /api/inventario-general/propiedades/:id/logo
 */

const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const XLSX = require('xlsx');
const { requireAuth, requirePermiso, PERMISOS } = require('../middlewares/auth');
const db = require('../config/database');
const InventarioGeneralPdfService = require('../services/InventarioGeneralPdfService');

const router = express.Router();
router.use(requireAuth);

// Fotos en public/uploads (volumen persistente en Docker)
const DIR_FOTOS = path.join(__dirname, '../../../public/uploads/inventario-general');
const URL_FOTOS = '/public/uploads/inventario-general';
const DIR_PAPELERA = path.join(DIR_FOTOS, '_papelera');   // fotos quitadas de una ficha: quedan para poder recuperarlas
const subida = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => { fs.mkdirSync(DIR_FOTOS, { recursive: true }); cb(null, DIR_FOTOS); },
        filename: (req, file, cb) => {
            const ext = (path.extname(file.originalname) || '.jpg').toLowerCase().replace(/[^.a-z0-9]/g, '') || '.jpg';
            cb(null, `inv-${req.params.id}-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
        }
    }),
    fileFilter: (req, file, cb) => cb(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)),
    limits: { fileSize: 8 * 1024 * 1024, files: 8 }
});

// Logos de las propiedades (dueños de los bienes), mismo volumen persistente
const DIR_LOGOS = path.join(__dirname, '../../../public/uploads/inventario-general/propiedades');
const URL_LOGOS = '/public/uploads/inventario-general/propiedades';
const subidaLogo = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => { fs.mkdirSync(DIR_LOGOS, { recursive: true }); cb(null, DIR_LOGOS); },
        filename: (req, file, cb) => {
            const ext = (path.extname(file.originalname) || '.jpg').toLowerCase().replace(/[^.a-z0-9]/g, '') || '.jpg';
            cb(null, `prop-${req.params.id}-${Date.now()}${ext}`);
        }
    }),
    fileFilter: (req, file, cb) => cb(null, ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'].includes(file.mimetype)),
    limits: { fileSize: 4 * 1024 * 1024, files: 1 }
});

const ESTADOS = ['Nuevo', 'Usado', 'Nuevo / Usado'];
const CONDICIONES = ['bueno', 'regular', 'malo', 'en_reparacion', 'de_baja'];
const CAMPOS = {   // campo → etiqueta para el historial
    categoria_id: 'Categoría', articulo: 'Artículo', descripcion: 'Descripción', fabricante: 'Fabricante', marca: 'Marca', modelo: 'Modelo',
    numero_serie: 'N° de serie', estado: 'Estado', condicion: 'Condición', cantidad: 'Cantidad', unidad: 'Unidad',
    ubicacion: 'Ubicación', seccion: 'Sección', responsable: 'Responsable', propiedad_id: 'Propiedad',
    fecha_adquisicion: 'Fecha de adquisición', valor_estimado: 'Valor estimado', moneda: 'Moneda',
    fecha_inventario: 'Fecha de inventario', observaciones: 'Observaciones', numero_origen: 'N° en el inventario en papel',
    codigo_activo_fijo: 'Código de activo fijo', caracteristicas: 'Características', funcion: 'Función',
    peso: 'Peso', altura: 'Altura', ancho: 'Ancho', largo: 'Largo'
};

const fallo = (res, status, message) => res.status(status).json({ success: false, error: message, message });
const texto = (v, max = 500) => (v === undefined || v === null ? null : String(v).trim().slice(0, max) || null);
const numero = (v) => (v === '' || v === null || v === undefined || isNaN(Number(v)) ? null : Number(v));
const fecha = (v) => (v && /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? String(v).slice(0, 10) : null);
const quien = (req) => (req.usuario && (req.usuario.nombre_completo || req.usuario.username)) || 'sistema';

/** Datos del cuerpo, limpios y validados */
function leerDatos(b) {
    const d = {
        categoria_id: numero(b.categoria_id),
        articulo: texto(b.articulo, 120),
        descripcion: texto(b.descripcion, 2000),
        fabricante: texto(b.fabricante, 100),
        marca: texto(b.marca, 80),
        modelo: texto(b.modelo, 80),
        numero_serie: texto(b.numero_serie, 80),
        estado: ESTADOS.includes(b.estado) ? b.estado : 'Usado',
        condicion: CONDICIONES.includes(b.condicion) ? b.condicion : null,
        cantidad: numero(b.cantidad),
        unidad: texto(b.unidad, 20) || 'unidad',
        ubicacion: texto(b.ubicacion, 80),
        seccion: texto(b.seccion, 100),
        responsable: texto(b.responsable, 120),
        propiedad_id: numero(b.propiedad_id),
        fecha_adquisicion: fecha(b.fecha_adquisicion),
        valor_estimado: numero(b.valor_estimado),
        moneda: b.moneda === 'USD' ? 'USD' : 'Bs',
        fecha_inventario: fecha(b.fecha_inventario),
        observaciones: texto(b.observaciones, 2000),
        numero_origen: numero(b.numero_origen),
        codigo_activo_fijo: texto(b.codigo_activo_fijo, 40),
        caracteristicas: texto(b.caracteristicas, 2000),
        funcion: texto(b.funcion, 2000),
        peso: texto(b.peso, 30),
        altura: texto(b.altura, 30),
        ancho: texto(b.ancho, 30),
        largo: texto(b.largo, 30)
    };
    const errores = [];
    if (!d.categoria_id) errores.push('Elija la categoría');
    if (!d.articulo) errores.push('Escriba el nombre del artículo');
    if (d.cantidad !== null && d.cantidad < 0) errores.push('La cantidad no puede ser negativa');
    if (d.valor_estimado !== null && d.valor_estimado < 0) errores.push('El valor no puede ser negativo');
    return { d, errores };
}

/** Si no viene propiedad_id (o no existe), usa "Río Verde" para no dejar el bien sin dueño */
async function resolverPropiedad(cliente, propiedadId) {
    if (propiedadId) {
        const { rowCount } = await cliente.query('SELECT 1 FROM inv_gral_propiedades WHERE id = $1', [propiedadId]);
        if (rowCount) return propiedadId;
    }
    const { rows: [p] } = await cliente.query(`SELECT id FROM inv_gral_propiedades WHERE nombre = 'Río Verde'`);
    return p ? p.id : null;
}

/** Próximo código de la categoría: RV-TAL-027 */
async function siguienteCodigo(cliente, categoriaId) {
    const { rows: [cat] } = await cliente.query('SELECT codigo FROM inv_gral_categorias WHERE id = $1', [categoriaId]);
    if (!cat) throw new Error('Categoría inexistente');
    const { rows: [u] } = await cliente.query(
        `SELECT COALESCE(MAX(substring(codigo FROM '(\\d+)$')::int), 0) AS ultimo FROM inv_gral_items WHERE codigo LIKE $1`,
        [`RV-${cat.codigo}-%`]);
    return `RV-${cat.codigo}-${String(u.ultimo + 1).padStart(3, '0')}`;
}

/** Próximo N° en el inventario en papel: correlativo y sin huecos entre los ítems activos de esa propiedad (dueño) */
async function siguienteNumeroOrigen(cliente, propiedadId) {
    const { rows: [u] } = await cliente.query(
        'SELECT count(*)::int AS n FROM inv_gral_items WHERE propiedad_id = $1 AND activo', [propiedadId]);
    return (u.n || 0) + 1;
}

/** Un ítem deja de contar como activo en esa propiedad (baja, o cambia de dueño): corre hacia abajo a los que quedaban después */
async function cerrarHuecoNumeroOrigen(cliente, propiedadId, numeroLiberado) {
    if (!propiedadId || numeroLiberado == null) return;
    await cliente.query(
        'UPDATE inv_gral_items SET numero_origen = numero_origen - 1 WHERE propiedad_id = $1 AND activo AND numero_origen > $2',
        [propiedadId, numeroLiberado]);
}

const SELECT_ITEM = `
    SELECT i.*, c.nombre AS categoria, c.codigo AS categoria_codigo, c.color AS categoria_color, c.icono AS categoria_icono,
           p.nombre AS propiedad_nombre, p.logo_url AS propiedad_logo,
           (SELECT f.url FROM inv_gral_fotos f WHERE f.item_id = i.id ORDER BY f.es_principal DESC, f.id LIMIT 1) AS foto,
           (SELECT count(*)::int FROM inv_gral_fotos f WHERE f.item_id = i.id) AS fotos
    FROM inv_gral_items i JOIN inv_gral_categorias c ON c.id = i.categoria_id
         LEFT JOIN inv_gral_propiedades p ON p.id = i.propiedad_id`;

// ── Consultas ────────────────────────────────────────────────────────────────

router.get('/categorias', requirePermiso(PERMISOS.INV_GRAL_VER), async (req, res) => {
    try {
        const { rows } = await db.query(`
            SELECT c.*, count(i.id) FILTER (WHERE i.activo)::int AS items
            FROM inv_gral_categorias c LEFT JOIN inv_gral_items i ON i.categoria_id = c.id
            GROUP BY c.id ORDER BY c.orden`);
        res.json({ success: true, data: rows });
    } catch (e) { console.error('[inv-general] categorias:', e.message); fallo(res, 500, 'Error al leer las categorías'); }
});

router.get('/resumen', requirePermiso(PERMISOS.INV_GRAL_VER), async (req, res) => {
    try {
        const { rows: [r] } = await db.query(`
            SELECT count(*) FILTER (WHERE activo)::int AS items,
                   COALESCE(sum(cantidad) FILTER (WHERE activo), 0)::float AS unidades,
                   count(*) FILTER (WHERE activo AND (cantidad IS NULL OR condicion IS NULL OR ubicacion IS NULL))::int AS incompletos,
                   count(*) FILTER (WHERE activo AND cantidad IS NULL)::int AS cantidad_a_confirmar,
                   count(*) FILTER (WHERE activo AND condicion IN ('malo', 'en_reparacion'))::int AS a_reparar,
                   count(*) FILTER (WHERE NOT activo)::int AS bajas,
                   count(*) FILTER (WHERE activo AND NOT EXISTS (SELECT 1 FROM inv_gral_fotos f WHERE f.item_id = inv_gral_items.id))::int AS sin_foto,
                   COALESCE(sum(valor_estimado * COALESCE(cantidad, 1)) FILTER (WHERE activo AND moneda = 'Bs'), 0)::float AS valor_bs,
                   COALESCE(sum(valor_estimado * COALESCE(cantidad, 1)) FILTER (WHERE activo AND moneda = 'USD'), 0)::float AS valor_usd
            FROM inv_gral_items`);
        const { rows: ubic } = await db.query(`SELECT DISTINCT ubicacion FROM inv_gral_items WHERE ubicacion IS NOT NULL ORDER BY 1`);
        const { rows: resp } = await db.query(`SELECT DISTINCT responsable FROM inv_gral_items WHERE responsable IS NOT NULL ORDER BY 1`);
        res.json({ success: true, data: { ...r, ubicaciones: ubic.map(x => x.ubicacion), responsables: resp.map(x => x.responsable) } });
    } catch (e) { console.error('[inv-general] resumen:', e.message); fallo(res, 500, 'Error al calcular el resumen'); }
});

function filtrosLista(q) {
    const cond = [], val = [];
    const add = (sql, v) => { val.push(v); cond.push(sql.replace('$?', '$' + val.length)); };
    if (q.bajas === '1') cond.push('NOT i.activo'); else cond.push('i.activo');
    if (q.categoria) add('c.codigo = $?', String(q.categoria));
    if (ESTADOS.includes(q.estado)) add('i.estado = $?', q.estado);
    if (q.condicion === 'sin_evaluar') cond.push('i.condicion IS NULL');
    else if (CONDICIONES.includes(q.condicion)) add('i.condicion = $?', q.condicion);
    if (q.ubicacion === 'sin_ubicacion') cond.push('i.ubicacion IS NULL');
    else if (q.ubicacion) add('i.ubicacion = $?', String(q.ubicacion));
    if (q.propiedad && numero(q.propiedad) !== null) add('i.propiedad_id = $?', numero(q.propiedad));
    if (q.revisar === '1') cond.push('(i.cantidad IS NULL OR i.condicion IS NULL OR i.ubicacion IS NULL)');
    if (q.q) {
        add(`(i.codigo || ' ' || i.articulo || ' ' || COALESCE(i.descripcion,'') || ' ' || COALESCE(i.marca,'') || ' ' ||
              COALESCE(i.modelo,'') || ' ' || COALESCE(i.numero_serie,'') || ' ' || COALESCE(i.responsable,'') || ' ' ||
              COALESCE(i.numero_origen::text,'')) ILIKE $?`, '%' + String(q.q).trim() + '%');
    }
    return { where: cond.length ? 'WHERE ' + cond.join(' AND ') : '', val };
}

router.get('/', requirePermiso(PERMISOS.INV_GRAL_VER), async (req, res) => {
    try {
        const { where, val } = filtrosLista(req.query);
        const { rows } = await db.query(`${SELECT_ITEM} ${where} ORDER BY c.orden, i.codigo`, val);
        res.json({ success: true, data: rows });
    } catch (e) { console.error('[inv-general] listar:', e.message); fallo(res, 500, 'Error al leer el inventario'); }
});

router.get('/exportar', requirePermiso(PERMISOS.INV_GRAL_VER), async (req, res) => {
    try {
        const { where, val } = filtrosLista(req.query);
        const { rows } = await db.query(`${SELECT_ITEM} ${where} ORDER BY c.orden, i.codigo`, val);
        const cond = { bueno: 'Bueno', regular: 'Regular', malo: 'Malo', en_reparacion: 'En reparación', de_baja: 'De baja' };
        const filas = rows.map(r => ({
            'Código': r.codigo, 'N° papel': r.numero_origen, 'Categoría': r.categoria, 'Artículo': r.articulo,
            'Descripción': r.descripcion || '', 'Marca': r.marca || '', 'Modelo': r.modelo || '', 'N° serie': r.numero_serie || '',
            'Estado': r.estado, 'Condición': cond[r.condicion] || 'Sin evaluar',
            'Cantidad': r.cantidad == null ? '' : Number(r.cantidad), 'Unidad': r.unidad,
            'Ubicación': r.ubicacion || '', 'Responsable': r.responsable || '',
            'Propiedad': r.propiedad_nombre || 'Río Verde',
            'Fecha adquisición': r.fecha_adquisicion ? new Date(r.fecha_adquisicion).toISOString().slice(0, 10) : '',
            'Valor estimado': r.valor_estimado == null ? '' : Number(r.valor_estimado), 'Moneda': r.moneda,
            'Fecha inventario': r.fecha_inventario ? new Date(r.fecha_inventario).toISOString().slice(0, 10) : '',
            'Fotos': r.fotos, 'Observaciones': r.observaciones || '', 'Activo': r.activo ? 'Sí' : 'De baja',
            'Código activo fijo': r.codigo_activo_fijo || '',
            'Fabricante': r.fabricante || '', 'Sección': r.seccion || '',
            'Peso': r.peso || '', 'Altura': r.altura || '', 'Ancho': r.ancho || '', 'Largo': r.largo || '',
            'Características': r.caracteristicas || '', 'Función': r.funcion || ''
        }));
        const ws = XLSX.utils.json_to_sheet(filas);
        ws['!cols'] = [12, 8, 26, 30, 50, 16, 14, 16, 12, 13, 9, 9, 16, 18, 18, 12, 12, 7, 12, 6, 40, 8, 16, 24, 24, 16, 16, 16, 16, 50, 50].map(w => ({ wch: w }));
        ws['!autofilter'] = { ref: XLSX.utils.encode_range(XLSX.utils.decode_range(ws['!ref'])) };
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Inventario general');
        const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="Inventario_General_RioVerde_${new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' })}.xlsx"`);
        res.send(buf);
    } catch (e) { console.error('[inv-general] exportar:', e.message); fallo(res, 500, 'Error al exportar'); }
});

/** PDF ordenado de todo el inventario activo, con fotos, usuario y hora de descarga */
router.get('/exportar-pdf', requirePermiso(PERMISOS.INV_GRAL_VER), async (req, res) => {
    try {
        const pdf = await InventarioGeneralPdfService.generar(req.usuario);
        const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="Inventario_General_RioVerde_${hoy}.pdf"`);
        res.send(pdf);
    } catch (e) { console.error('[inv-general] exportar PDF:', e.message); fallo(res, 500, 'Error al generar el PDF'); }
});

/** Kardex de un ítem: ficha completa sin historial de movimientos */
router.get('/:id/kardex-pdf', requirePermiso(PERMISOS.INV_GRAL_VER), async (req, res) => {
    try {
        const { rows: [item] } = await db.query(`${SELECT_ITEM} WHERE i.id = $1`, [req.params.id]);
        if (!item) return fallo(res, 404, 'Ítem no encontrado');
        const { rows: fotos } = await db.query('SELECT url, es_principal FROM inv_gral_fotos WHERE item_id = $1 ORDER BY es_principal DESC, id', [item.id]);
        const pdf = await InventarioGeneralPdfService.generarKardex(item, fotos, [], req.usuario);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="Kardex_${item.codigo}.pdf"`);
        res.send(pdf);
    } catch (e) { console.error('[inv-general] kardex PDF:', e.message); fallo(res, 500, 'Error al generar el kardex'); }
});

// ── Propiedades (dueños de los bienes) ────────────────────────────────────────

router.get('/propiedades', requirePermiso(PERMISOS.INV_GRAL_VER), async (req, res) => {
    try {
        const { rows } = await db.query(`
            SELECT p.*, count(i.id) FILTER (WHERE i.activo)::int AS items
            FROM inv_gral_propiedades p LEFT JOIN inv_gral_items i ON i.propiedad_id = p.id
            GROUP BY p.id ORDER BY (p.nombre = 'Río Verde') DESC, p.nombre`);
        res.json({ success: true, data: rows });
    } catch (e) { console.error('[inv-general] propiedades:', e.message); fallo(res, 500, 'Error al leer las propiedades'); }
});

router.post('/propiedades', requirePermiso(PERMISOS.INV_GRAL_EDITAR), async (req, res) => {
    const nombre = texto(req.body && req.body.nombre, 120);
    if (!nombre) return fallo(res, 400, 'Escriba el nombre de la propiedad');
    try {
        const { rows: [p] } = await db.query(
            'INSERT INTO inv_gral_propiedades (nombre, creado_por) VALUES ($1, $2) RETURNING *',
            [nombre, req.usuario ? req.usuario.id : null]);
        res.status(201).json({ success: true, data: p });
    } catch (e) {
        if (e.code === '23505') return fallo(res, 400, 'Ya existe una propiedad con ese nombre');
        console.error('[inv-general] crear propiedad:', e.message); fallo(res, 500, 'Error al crear la propiedad');
    }
});

router.put('/propiedades/:id', requirePermiso(PERMISOS.INV_GRAL_EDITAR), async (req, res) => {
    const nombre = texto(req.body && req.body.nombre, 120);
    if (!nombre) return fallo(res, 400, 'Escriba el nombre de la propiedad');
    const activo = req.body && req.body.activo !== undefined ? !!req.body.activo : true;
    try {
        const { rows: [p] } = await db.query(
            'UPDATE inv_gral_propiedades SET nombre = $1, activo = $2, updated_at = NOW() WHERE id = $3 RETURNING *',
            [nombre, activo, req.params.id]);
        if (!p) return fallo(res, 404, 'Propiedad no encontrada');
        res.json({ success: true, data: p });
    } catch (e) {
        if (e.code === '23505') return fallo(res, 400, 'Ya existe una propiedad con ese nombre');
        console.error('[inv-general] editar propiedad:', e.message); fallo(res, 500, 'Error al guardar la propiedad');
    }
});

router.post('/propiedades/:id/logo', requirePermiso(PERMISOS.INV_GRAL_EDITAR), (req, res) => {
    subidaLogo.single('logo')(req, res, async (err) => {
        if (err) return fallo(res, 400, err.code === 'LIMIT_FILE_SIZE' ? 'El logo puede pesar hasta 4 MB' : 'No se pudo subir el logo');
        if (!req.file) return fallo(res, 400, 'No llegó ningún logo (JPG, PNG, WEBP o SVG)');
        try {
            const { rows: [p] } = await db.query(
                'UPDATE inv_gral_propiedades SET logo_url = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
                [`${URL_LOGOS}/${req.file.filename}`, req.params.id]);
            if (!p) { fs.unlink(req.file.path, () => {}); return fallo(res, 404, 'Propiedad no encontrada'); }
            res.json({ success: true, data: p });
        } catch (e) { console.error('[inv-general] logo propiedad:', e.message); fallo(res, 500, 'Error al guardar el logo'); }
    });
});

router.delete('/propiedades/:id/logo', requirePermiso(PERMISOS.INV_GRAL_EDITAR), async (req, res) => {
    try {
        const { rows: [p] } = await db.query(
            'UPDATE inv_gral_propiedades SET logo_url = NULL, updated_at = NOW() WHERE id = $1 RETURNING *', [req.params.id]);
        if (!p) return fallo(res, 404, 'Propiedad no encontrada');
        res.json({ success: true, data: p });
    } catch (e) { console.error('[inv-general] quitar logo:', e.message); fallo(res, 500, 'Error al quitar el logo'); }
});

router.get('/:id', requirePermiso(PERMISOS.INV_GRAL_VER), async (req, res) => {
    try {
        const { rows: [item] } = await db.query(`${SELECT_ITEM} WHERE i.id = $1`, [req.params.id]);
        if (!item) return fallo(res, 404, 'Ítem no encontrado');
        const { rows: fotos } = await db.query('SELECT id, url, es_principal, created_at FROM inv_gral_fotos WHERE item_id = $1 ORDER BY es_principal DESC, id', [item.id]);
        const { rows: historial } = await db.query('SELECT tipo, detalle, usuario, created_at FROM inv_gral_movimientos WHERE item_id = $1 ORDER BY created_at DESC, id DESC LIMIT 100', [item.id]);
        res.json({ success: true, data: { ...item, lista_fotos: fotos, historial } });
    } catch (e) { console.error('[inv-general] ficha:', e.message); fallo(res, 500, 'Error al leer el ítem'); }
});

// ── Alta, edición, baja ──────────────────────────────────────────────────────

router.post('/', requirePermiso(PERMISOS.INV_GRAL_EDITAR), async (req, res) => {
    const { d, errores } = leerDatos(req.body || {});
    if (errores.length) return fallo(res, 400, errores.join('. '));
    const cliente = await db.getClient();
    try {
        await cliente.query('BEGIN');
        const codigo = await siguienteCodigo(cliente, d.categoria_id);
        d.propiedad_id = await resolverPropiedad(cliente, d.propiedad_id);
        d.numero_origen = await siguienteNumeroOrigen(cliente, d.propiedad_id);
        const cols = Object.keys(d);
        const { rows: [nuevo] } = await cliente.query(
            `INSERT INTO inv_gral_items (codigo, ${cols.join(', ')}, creado_por)
             VALUES ($1, ${cols.map((_, i) => '$' + (i + 2)).join(', ')}, $${cols.length + 2}) RETURNING id, codigo`,
            [codigo, ...cols.map(c => d[c]), req.usuario ? req.usuario.id : null]);
        await cliente.query('INSERT INTO inv_gral_movimientos (item_id, tipo, detalle, usuario, usuario_id) VALUES ($1, $2, $3, $4, $5)',
            [nuevo.id, 'alta', `Alta de ${d.articulo} (${codigo})`, quien(req), req.usuario ? req.usuario.id : null]);
        await cliente.query('COMMIT');
        res.status(201).json({ success: true, data: nuevo });
    } catch (e) {
        await cliente.query('ROLLBACK');
        console.error('[inv-general] alta:', e.message); fallo(res, 500, 'Error al guardar el ítem');
    } finally { cliente.release(); }
});

const ETIQUETA_CONDICION = { bueno: 'Bueno', regular: 'Regular', malo: 'Malo', en_reparacion: 'En reparación', de_baja: 'De baja' };
const comoTexto = (v, campo, propiedades) => (v === null || v === undefined || v === '' ? '—'
    : campo === 'condicion' ? (ETIQUETA_CONDICION[v] || v)
    : campo === 'propiedad_id' ? ((propiedades && propiedades.get(Number(v))) || '—')
    : (v instanceof Date ? v.toISOString().slice(0, 10) : String(v)));

router.put('/:id', requirePermiso(PERMISOS.INV_GRAL_EDITAR), async (req, res) => {
    const { d, errores } = leerDatos(req.body || {});
    if (errores.length) return fallo(res, 400, errores.join('. '));
    const cliente = await db.getClient();
    try {
        await cliente.query('BEGIN');
        const { rows: [antes] } = await cliente.query('SELECT * FROM inv_gral_items WHERE id = $1 FOR UPDATE', [req.params.id]);
        if (!antes) { await cliente.query('ROLLBACK'); return fallo(res, 404, 'Ítem no encontrado'); }
        d.propiedad_id = await resolverPropiedad(cliente, d.propiedad_id);
        // El N° en el inventario en papel es inmutable a mano; solo cambia si el ítem pasa a otro dueño
        if (d.propiedad_id !== antes.propiedad_id) {
            await cerrarHuecoNumeroOrigen(cliente, antes.propiedad_id, antes.numero_origen);
            d.numero_origen = await siguienteNumeroOrigen(cliente, d.propiedad_id);
        } else {
            d.numero_origen = antes.numero_origen;
        }
        const { rows: propFilas } = await cliente.query('SELECT id, nombre FROM inv_gral_propiedades');
        const propiedadesMapa = new Map(propFilas.map(p => [p.id, p.nombre]));
        // Qué cambió, para el historial
        const cambios = [];
        for (const [c, etiqueta] of Object.entries(CAMPOS)) {
            let a = antes[c], n = d[c];
            if (a instanceof Date) a = a.toISOString().slice(0, 10);
            if (['cantidad', 'valor_estimado', 'categoria_id', 'numero_origen', 'propiedad_id'].includes(c)) { a = a == null ? null : Number(a); }
            if ((a ?? null) !== (n ?? null)) cambios.push(`${etiqueta}: ${comoTexto(a, c, propiedadesMapa)} → ${comoTexto(n, c, propiedadesMapa)}`);
        }
        // Cambio de categoría: nuevo código en la categoría nueva
        let codigo = antes.codigo;
        if (d.categoria_id !== antes.categoria_id) {
            codigo = await siguienteCodigo(cliente, d.categoria_id);
            cambios.push(`Código: ${antes.codigo} → ${codigo}`);
        }
        const cols = Object.keys(d);
        await cliente.query(
            `UPDATE inv_gral_items SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(', ')}, codigo = $${cols.length + 1}, updated_at = NOW()
             WHERE id = $${cols.length + 2}`, [...cols.map(c => d[c]), codigo, antes.id]);
        if (cambios.length) {
            await cliente.query('INSERT INTO inv_gral_movimientos (item_id, tipo, detalle, usuario, usuario_id) VALUES ($1, $2, $3, $4, $5)',
                [antes.id, 'edicion', cambios.join('\n'), quien(req), req.usuario ? req.usuario.id : null]);
        }
        await cliente.query('COMMIT');
        res.json({ success: true, data: { id: antes.id, codigo, cambios: cambios.length } });
    } catch (e) {
        await cliente.query('ROLLBACK');
        console.error('[inv-general] edición:', e.message); fallo(res, 500, 'Error al guardar los cambios');
    } finally { cliente.release(); }
});

router.post('/:id/baja', requirePermiso(PERMISOS.INV_GRAL_EDITAR), async (req, res) => {
    const motivo = texto(req.body && req.body.motivo, 500);
    if (!motivo) return fallo(res, 400, 'Indique el motivo de la baja');
    const cliente = await db.getClient();
    try {
        await cliente.query('BEGIN');
        const { rows: [item] } = await cliente.query(
            'SELECT id, propiedad_id, numero_origen FROM inv_gral_items WHERE id = $1 AND activo FOR UPDATE', [req.params.id]);
        if (!item) { await cliente.query('ROLLBACK'); return fallo(res, 404, 'Ítem no encontrado o ya dado de baja'); }
        await cliente.query(
            `UPDATE inv_gral_items SET activo = FALSE, condicion = 'de_baja', motivo_baja = $1, updated_at = NOW() WHERE id = $2`,
            [motivo, item.id]);
        // Deja de contar como activo de esa propiedad: corre hacia abajo a los que tenían un número mayor
        await cerrarHuecoNumeroOrigen(cliente, item.propiedad_id, item.numero_origen);
        const detalle = 'Baja: ' + motivo + (item.numero_origen != null ? ` (tenía N° ${item.numero_origen} del inventario en papel)` : '');
        await cliente.query('INSERT INTO inv_gral_movimientos (item_id, tipo, detalle, usuario, usuario_id) VALUES ($1, $2, $3, $4, $5)',
            [item.id, 'baja', detalle, quien(req), req.usuario ? req.usuario.id : null]);
        await cliente.query('COMMIT');
        res.json({ success: true });
    } catch (e) {
        await cliente.query('ROLLBACK');
        console.error('[inv-general] baja:', e.message); fallo(res, 500, 'Error al dar de baja');
    } finally { cliente.release(); }
});

router.post('/:id/reactivar', requirePermiso(PERMISOS.INV_GRAL_EDITAR), async (req, res) => {
    const cliente = await db.getClient();
    try {
        await cliente.query('BEGIN');
        const { rows: [item] } = await cliente.query(
            'SELECT id, propiedad_id FROM inv_gral_items WHERE id = $1 AND NOT activo FOR UPDATE', [req.params.id]);
        if (!item) { await cliente.query('ROLLBACK'); return fallo(res, 404, 'Ítem no encontrado o ya activo'); }
        // Vuelve al final de la fila activa de su propiedad: agarra el siguiente número que le toque
        const nuevoNumero = await siguienteNumeroOrigen(cliente, item.propiedad_id);
        await cliente.query(
            `UPDATE inv_gral_items SET activo = TRUE, condicion = NULL, motivo_baja = NULL, numero_origen = $1, updated_at = NOW() WHERE id = $2`,
            [nuevoNumero, item.id]);
        await cliente.query('INSERT INTO inv_gral_movimientos (item_id, tipo, detalle, usuario, usuario_id) VALUES ($1, $2, $3, $4, $5)',
            [item.id, 'reactivacion', `Vuelve al inventario con N° ${nuevoNumero} del inventario en papel (condición a evaluar)`, quien(req), req.usuario ? req.usuario.id : null]);
        await cliente.query('COMMIT');
        res.json({ success: true });
    } catch (e) {
        await cliente.query('ROLLBACK');
        console.error('[inv-general] reactivar:', e.message); fallo(res, 500, 'Error al reactivar');
    } finally { cliente.release(); }
});

/** Registra un mantenimiento: queda en el historial, no cambia el estado del ítem */
router.post('/:id/mantenimiento', requirePermiso(PERMISOS.INV_GRAL_EDITAR), async (req, res) => {
    const b = req.body || {};
    const servicio = texto(b.servicio, 500);
    if (!servicio) return fallo(res, 400, 'Describa el servicio realizado');
    const motivo = texto(b.motivo, 500);
    const responsable = texto(b.responsable, 120);
    const costo = numero(b.costo);
    const moneda = b.moneda === 'USD' ? 'USD' : 'Bs';
    const fechaServicio = fecha(b.fecha) || new Date().toISOString().slice(0, 10);
    try {
        const { rowCount } = await db.query('SELECT 1 FROM inv_gral_items WHERE id = $1', [req.params.id]);
        if (!rowCount) return fallo(res, 404, 'Ítem no encontrado');
        const partes = [`Mantenimiento (${fechaServicio}): ${servicio}`];
        if (motivo) partes.push(`Motivo: ${motivo}`);
        if (responsable) partes.push(`Responsable: ${responsable}`);
        if (costo !== null) partes.push(`Costo: ${costo} ${moneda}`);
        await db.query('INSERT INTO inv_gral_movimientos (item_id, tipo, detalle, usuario, usuario_id) VALUES ($1, $2, $3, $4, $5)',
            [req.params.id, 'mantenimiento', partes.join(' · '), quien(req), req.usuario ? req.usuario.id : null]);
        res.status(201).json({ success: true });
    } catch (e) { console.error('[inv-general] mantenimiento:', e.message); fallo(res, 500, 'Error al registrar el mantenimiento'); }
});

// ── Fotos ────────────────────────────────────────────────────────────────────

router.post('/:id/fotos', requirePermiso(PERMISOS.INV_GRAL_EDITAR), (req, res) => {
    subida.array('fotos', 8)(req, res, async (err) => {
        if (err) return fallo(res, 400, err.code === 'LIMIT_FILE_SIZE' ? 'Cada foto puede pesar hasta 8 MB' : 'No se pudieron subir las fotos');
        const archivos = req.files || [];
        if (!archivos.length) return fallo(res, 400, 'No llegó ninguna foto (JPG, PNG o WEBP)');
        try {
            const { rows: [item] } = await db.query('SELECT id, (SELECT count(*)::int FROM inv_gral_fotos WHERE item_id = $1) AS n FROM inv_gral_items WHERE id = $1', [req.params.id]);
            if (!item) { archivos.forEach(a => fs.unlink(a.path, () => {})); return fallo(res, 404, 'Ítem no encontrado'); }
            let principal = item.n === 0;
            for (const a of archivos) {
                await db.query('INSERT INTO inv_gral_fotos (item_id, url, es_principal, subido_por) VALUES ($1, $2, $3, $4)',
                    [item.id, `${URL_FOTOS}/${a.filename}`, principal, req.usuario ? req.usuario.id : null]);
                principal = false;
            }
            await db.query('INSERT INTO inv_gral_movimientos (item_id, tipo, detalle, usuario, usuario_id) VALUES ($1, $2, $3, $4, $5)',
                [item.id, 'foto', `${archivos.length} foto(s) agregada(s)`, quien(req), req.usuario ? req.usuario.id : null]);
            res.status(201).json({ success: true, data: { subidas: archivos.length } });
        } catch (e) { console.error('[inv-general] fotos:', e.message); fallo(res, 500, 'Error al guardar las fotos'); }
    });
});

router.patch('/:id/fotos/:fotoId/principal', requirePermiso(PERMISOS.INV_GRAL_EDITAR), async (req, res) => {
    try {
        const { rowCount } = await db.query('SELECT 1 FROM inv_gral_fotos WHERE id = $1 AND item_id = $2', [req.params.fotoId, req.params.id]);
        if (!rowCount) return fallo(res, 404, 'Foto no encontrada');
        await db.query('UPDATE inv_gral_fotos SET es_principal = (id = $1) WHERE item_id = $2', [req.params.fotoId, req.params.id]);
        res.json({ success: true });
    } catch (e) { console.error('[inv-general] principal:', e.message); fallo(res, 500, 'Error al cambiar la foto principal'); }
});

router.delete('/:id/fotos/:fotoId', requirePermiso(PERMISOS.INV_GRAL_EDITAR), async (req, res) => {
    try {
        const { rows: [f] } = await db.query('DELETE FROM inv_gral_fotos WHERE id = $1 AND item_id = $2 RETURNING url, es_principal', [req.params.fotoId, req.params.id]);
        if (!f) return fallo(res, 404, 'Foto no encontrada');
        // El archivo no se borra: pasa a la papelera (mismo volumen), por si hay que recuperarlo
        let enPapelera = null;
        if (f.url.startsWith(URL_FOTOS + '/')) {
            const nombre = path.basename(f.url);
            fs.mkdirSync(DIR_PAPELERA, { recursive: true });
            enPapelera = `${Date.now()}-${nombre}`;
            try { fs.renameSync(path.join(DIR_FOTOS, nombre), path.join(DIR_PAPELERA, enPapelera)); } catch (_) { enPapelera = null; }
        }
        if (f.es_principal) {   // la siguiente pasa a ser la principal
            await db.query('UPDATE inv_gral_fotos SET es_principal = TRUE WHERE id = (SELECT id FROM inv_gral_fotos WHERE item_id = $1 ORDER BY id LIMIT 1)', [req.params.id]);
        }
        await db.query('INSERT INTO inv_gral_movimientos (item_id, tipo, detalle, usuario, usuario_id) VALUES ($1, $2, $3, $4, $5)',
            [req.params.id, 'foto', `Foto eliminada${enPapelera ? ` (guardada en la papelera: ${enPapelera})` : ''}`, quien(req), req.usuario ? req.usuario.id : null]);
        res.json({ success: true });
    } catch (e) { console.error('[inv-general] borrar foto:', e.message); fallo(res, 500, 'Error al borrar la foto'); }
});

module.exports = router;

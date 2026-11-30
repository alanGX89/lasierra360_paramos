'use strict';

const db = require('../config/database');
const { ErrorProduccion } = require('./ProduccionComun');

const CULTIVOS = ['Arroz', 'Soya', 'Sorgo', 'Girasol'];
const texto = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const exigir = (condicion, mensaje) => { if (!condicion) throw new ErrorProduccion(400, mensaje); };

/** Valida y conserva solo datos del boceto; nunca acepta SQL ni cambios a lotes. */
function validar(b) {
    exigir(b && Number.isInteger(b.revision) && b.revision >= 0, 'Revisión de boceto inválida');
    const m = b.mapa;
    exigir(m && Array.isArray(m.recetas) && Array.isArray(m.formas), 'Boceto inválido');
    exigir(m.recetas.length > 0 && m.recetas.length <= 100 && m.formas.length <= 500, 'Use hasta 100 opciones de siembra y 500 áreas');
    exigir(Buffer.byteLength(JSON.stringify(b), 'utf8') <= 3 * 1024 * 1024, 'El boceto supera 3 MB');
    const ids = new Set();
    const recetas = m.recetas.map(r => {
        exigir(r && typeof r.id === 'string' && /^[a-z0-9][\w-]{0,79}$/i.test(r.id) && !Object.hasOwn(Object.prototype, r.id) && !ids.has(r.id), 'Opción de siembra inválida o repetida');
        ids.add(r.id);
        exigir(CULTIVOS.includes(r.cultivo), 'Cultivo no permitido en el boceto');
        exigir(/^#[0-9a-f]{6}$/i.test(r.color || ''), 'Color inválido');
        const variedad = texto(r.variedad, 100), tipo = texto(r.tipo_semilla, 100);
        return { id: r.id, cultivo: r.cultivo, variedad, tipo_semilla: tipo, color: r.color,
            nombre: [r.cultivo, variedad || 'Por definir', tipo].filter(Boolean).join(' · '), productos: [] };
    });
    let puntos = 0;
    const formasIds = new Set();
    const formas = m.formas.map(f => {
        exigir(f && typeof f.id === 'string' && /^[\w-]{1,100}$/.test(f.id) && !formasIds.has(f.id), 'Área inválida o repetida');
        formasIds.add(f.id);
        exigir(ids.has(f.receta), 'El área no tiene opción de siembra');
        const g = f.feature && f.feature.geometry;
        exigir(g && ['Polygon', 'MultiPolygon'].includes(g.type) && Array.isArray(g.coordinates), 'Geometría inválida');
        const poligonos = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
        exigir(poligonos.length > 0, 'Geometría vacía');
        for (const poligono of poligonos) {
            exigir(Array.isArray(poligono) && poligono.length > 0, 'Polígono vacío');
            for (const anillo of poligono) {
                exigir(Array.isArray(anillo) && anillo.length >= 4, 'Anillo incompleto');
                for (const p of anillo) {
                    exigir(Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90, 'Coordenada inválida');
                    exigir(++puntos <= 60000, 'El boceto tiene demasiados puntos');
                }
                exigir(anillo[0][0] === anillo[anillo.length - 1][0] && anillo[0][1] === anillo[anillo.length - 1][1], 'Polígono sin cerrar');
            }
        }
        return { id: f.id, receta: f.receta, tipo: ['poligono', 'rectangulo', 'franja', 'lote', 'pieza'].includes(f.tipo) ? f.tipo : 'poligono',
            feature: { type: 'Feature', properties: {}, geometry: { type: g.type, coordinates: g.coordinates } } };
    });
    return { version: 1, notas: texto(b.notas, 4000), mapa: { version: 3, recetas, formas, haDeclaradas: {} } };
}

class PlanBocetoService {
    static validar = validar;

    static async obtener(campaniaId) {
        return (await db.query('SELECT contenido, revision, actualizado_por, updated_at FROM plan_bocetos WHERE campania_id = $1', [campaniaId])).rows[0] || null;
    }

    static async guardar(campaniaId, b, quien) {
        const contenido = validar(b);
        const c = await db.query('SELECT id FROM campanias WHERE id = $1', [campaniaId]);
        if (!c.rows.length) throw new ErrorProduccion(404, 'Campaña no encontrada');
        // Comparación y escritura atómicas: una tablet no pisa el trabajo de otra.
        const r = b.revision === 0
            ? await db.query(`INSERT INTO plan_bocetos (campania_id, contenido, actualizado_por) VALUES ($1, $2, $3)
                ON CONFLICT (campania_id) DO NOTHING RETURNING contenido, revision, actualizado_por, updated_at`, [campaniaId, contenido, texto(quien, 150) || 'sistema'])
            : await db.query(`UPDATE plan_bocetos SET contenido = $2, revision = revision + 1, actualizado_por = $3, updated_at = NOW()
                WHERE campania_id = $1 AND revision = $4 RETURNING contenido, revision, actualizado_por, updated_at`, [campaniaId, contenido, texto(quien, 150) || 'sistema', b.revision]);
        if (!r.rows.length) throw new ErrorProduccion(409, 'Otra persona guardó un cambio. Descargue su boceto antes de recargar la pantalla para comparar las versiones.');
        return r.rows[0];
    }
}

module.exports = PlanBocetoService;

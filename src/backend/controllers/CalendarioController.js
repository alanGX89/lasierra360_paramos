/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONTROLADOR: CALENDARIO AGRÍCOLA — LaSierra360 ERP
 * ═══════════════════════════════════════════════════════════════════════════════
 */

const db = require('../config/database');

// Calcula el centroide de un polígono GeoJSON sin necesidad de PostGIS
function _centroideFromGeojson(geojson) {
    try {
        const geo = typeof geojson === 'string' ? JSON.parse(geojson) : geojson;
        if (!geo || !geo.coordinates || !geo.coordinates[0]) return null;
        const ring = geo.coordinates[0];
        const sumLng = ring.reduce((s, c) => s + c[0], 0);
        const sumLat = ring.reduce((s, c) => s + c[1], 0);
        return [sumLng / ring.length, sumLat / ring.length]; // [lng, lat]
    } catch { return null; }
}

// Ciclos completos por cultivo (días desde la siembra)
const CICLOS_CULTIVO = {
    soya:    { total: 120, color: '#16a34a', bgColor: '#dcfce7', icono: '🌿', nombre: 'Soya',
               fases: { germinacion: 10, vegetativo: 50, floracion: 80, cosecha: 120 } },
    maiz:    { total: 105, color: '#ca8a04', bgColor: '#fef9c3', icono: '🌽', nombre: 'Maíz',
               fases: { germinacion: 7,  vegetativo: 52, floracion: 72, cosecha: 105 } },
    girasol: { total: 115, color: '#d97706', bgColor: '#fef3c7', icono: '🌻', nombre: 'Girasol',
               fases: { germinacion: 10, vegetativo: 50, floracion: 75, cosecha: 115 } },
    sorgo:   { total: 100, color: '#dc2626', bgColor: '#fee2e2', icono: '🌾', nombre: 'Sorgo',
               fases: { germinacion: 7,  vegetativo: 52, floracion: 72, cosecha: 100 } },
    trigo:   { total: 140, color: '#92400e', bgColor: '#fef3c7', icono: '🌾', nombre: 'Trigo',
               fases: { germinacion: 14, vegetativo: 74, floracion: 94, cosecha: 140 } },
    arroz:   { total: 150, color: '#0891b2', bgColor: '#e0f2fe', icono: '🍚', nombre: 'Arroz',
               fases: { germinacion: 10, vegetativo: 70, floracion: 100, cosecha: 150 } },
    'caña':  { total: 365, color: '#7c3aed', bgColor: '#ede9fe', icono: '🎋', nombre: 'Caña de Azúcar',
               fases: { germinacion: 20, vegetativo: 220, floracion: 280, cosecha: 365 } },
    otro:    { total: 120, color: '#475569', bgColor: '#f1f5f9', icono: '🌱', nombre: 'Cultivo',
               fases: { germinacion: 10, vegetativo: 50, floracion: 80, cosecha: 120 } },
};

const FASES_CONFIG = {
    germinacion: { label: 'Germinación',  color: '#84cc16', textColor: '#365314' },
    vegetativo:  { label: 'Fase Vegetativa', color: '#22c55e', textColor: '#14532d' },
    floracion:   { label: 'Floración',    color: '#f59e0b', textColor: '#78350f' },
    cosecha:     { label: '✂ Cosecha Est.', color: '#ef4444', textColor: '#ffffff' },
};

class CalendarioController {

    /**
     * GET /api/calendario/eventos
     * Devuelve todos los eventos del calendario en formato FullCalendar
     */
    async getEventos(req, res) {
        try {
            const result = await db.query(`
                SELECT id, nombre, proyecto_id, metadatos, color, geometria
                FROM   lotes_mapa
                WHERE  metadatos->>'fecha_siembra' IS NOT NULL
                  AND  metadatos->>'cultivo'       IS NOT NULL
                ORDER  BY nombre
            `);

            const eventos = [];

            for (const row of result.rows) {
                const meta     = row.metadatos || {};
                const cultivo  = (meta.cultivo || 'otro').toLowerCase().replace(/\s+/g, '');
                const ciclo    = CICLOS_CULTIVO[cultivo] || CICLOS_CULTIVO.otro;
                const siembra  = new Date(meta.fecha_siembra);
                if (isNaN(siembra)) continue;

                // Calcular centroide desde GeoJSON JSONB (sin PostGIS)
                const coords = _centroideFromGeojson(row.geometria);

                // Evento de siembra
                eventos.push({
                    id:         `siembra-${row.id}`,
                    title:      `🌱 ${row.nombre}`,
                    start:      _isoDate(siembra),
                    color:      '#2e7d32',
                    textColor:  '#ffffff',
                    extendedProps: {
                        tipo:      'siembra',
                        loteId:    row.id,
                        loteNombre: row.nombre,
                        cultivo:   meta.cultivo,
                        variedad:  meta.variedad,
                        responsable: meta.responsable,
                        area_ha:   meta.area_ha,
                        coords,
                    }
                });

                // Eventos de cada fase
                for (const [fase, dias] of Object.entries(ciclo.fases)) {
                    if (fase === 'germinacion') continue; // siembra ya lo cubre
                    const fechaFase = _addDays(siembra, dias);
                    const cfg = FASES_CONFIG[fase];
                    eventos.push({
                        id:        `${fase}-${row.id}`,
                        title:     `${cfg.label} — ${row.nombre}`,
                        start:     _isoDate(fechaFase),
                        color:     fase === 'cosecha' ? '#dc2626' : cfg.color,
                        textColor: cfg.textColor,
                        extendedProps: {
                            tipo:       fase,
                            loteId:     row.id,
                            loteNombre: row.nombre,
                            cultivo:    meta.cultivo,
                            variedad:   meta.variedad,
                            responsable: meta.responsable,
                            area_ha:    meta.area_ha,
                            diasDesiembra: dias,
                            coords,
                        }
                    });
                }
            }

            return res.json({ ok: true, eventos, ciclos: CICLOS_CULTIVO });

        } catch (err) {
            console.error('[CalendarioController.getEventos]', err);
            return res.status(500).json({ error: 'Error al obtener eventos del calendario' });
        }
    }

    /**
     * GET /api/calendario/resumen
     * Devuelve un resumen de lotes: próximas cosechas en los siguientes 30 días
     */
    async getResumen(req, res) {
        try {
            const result = await db.query(`
                SELECT id, nombre, metadatos
                FROM   lotes_mapa
                WHERE  metadatos->>'fecha_siembra' IS NOT NULL
                  AND  metadatos->>'cultivo'       IS NOT NULL
            `);

            const hoy    = new Date(); hoy.setHours(0, 0, 0, 0);
            const en30   = new Date(hoy); en30.setDate(en30.getDate() + 30);
            const proximas = [];

            for (const row of result.rows) {
                const meta    = row.metadatos || {};
                const cultivo = (meta.cultivo || 'otro').toLowerCase();
                const ciclo   = CICLOS_CULTIVO[cultivo] || CICLOS_CULTIVO.otro;
                const siembra = new Date(meta.fecha_siembra);
                if (isNaN(siembra)) continue;

                const cosecha = _addDays(siembra, ciclo.fases.cosecha);
                if (cosecha >= hoy && cosecha <= en30) {
                    const diasRestantes = Math.round((cosecha - hoy) / 86400000);
                    proximas.push({
                        loteId:         row.id,
                        nombre:         row.nombre,
                        cultivo:        meta.cultivo,
                        area_ha:        meta.area_ha,
                        fechaCosecha:   _isoDate(cosecha),
                        diasRestantes,
                        urgente:        diasRestantes <= 3,
                    });
                }
            }

            proximas.sort((a, b) => a.diasRestantes - b.diasRestantes);
            return res.json({ ok: true, proximas, total: proximas.length });

        } catch (err) {
            console.error('[CalendarioController.getResumen]', err);
            return res.status(500).json({ error: 'Error al obtener resumen de cosechas' });
        }
    }

    /**
     * POST /api/calendario/notificar-ahora
     * Dispara la verificación de notificaciones manualmente (solo sysadmin/gerente)
     */
    async notificarAhora(req, res) {
        try {
            if (!this._notificador) {
                return res.status(503).json({ error: 'Servicio de notificaciones no disponible' });
            }
            const resultado = await this._notificador.ejecutarManual();
            return res.json({ ok: true, ...resultado });
        } catch (err) {
            console.error('[CalendarioController.notificarAhora]', err);
            return res.status(500).json({ error: 'Error al ejecutar notificaciones' });
        }
    }

    setNotificador(notificador) {
        this._notificador = notificador;
    }
}

// ── Utilidades ────────────────────────────────────────────────
function _addDays(date, days) {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
}
function _isoDate(date) {
    return date.toISOString().split('T')[0];
}

module.exports = CalendarioController;

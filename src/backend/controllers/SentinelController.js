const db = require('../config/database');

class SentinelController {
    constructor(sentinelService) {
        this.sentinelService = sentinelService;
    }

    async getAnalisisForLote(req, res) {
        try {
            const { proyectoId, loteNombre } = req.params;
            const tipoAnalisis = req.query.tipo || 'NDVI';

            // 1. Obtener coordenadas desde JSONB
            // Solo se lee coordenadas (JSONB [[lon,lat],...]) — ignoramos geometria porque
            // en la BD puede existir como columna PostGIS GEOMETRY heredada y pg la devuelve
            // como hex WKB ("0101..."), lo que hace fallar JSON.parse.
            const result = await db.query(
                'SELECT coordenadas FROM lotes_mapa WHERE proyecto_id = $1 AND nombre = $2',
                [proyectoId, loteNombre]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({ error: 'Lote no encontrado' });
            }

            const row = result.rows[0];

            // pg auto-parsea JSONB; si por algún motivo llega como string, lo parseamos
            let rawCoords = typeof row.coordenadas === 'string'
                ? JSON.parse(row.coordenadas)
                : row.coordenadas;

            if (!rawCoords || rawCoords.length === 0) {
                return res.status(400).json({ error: 'Lote sin coordenadas' });
            }

            // Calcular bbox — coordenadas en formato [lon, lat]
            let minLon = Infinity, maxLon = -Infinity;
            let minLat = Infinity, maxLat = -Infinity;
            rawCoords.forEach(p => {
                const lon = p[0];
                const lat = p[1];
                if (lon < minLon) minLon = lon;
                if (lon > maxLon) maxLon = lon;
                if (lat < minLat) minLat = lat;
                if (lat > maxLat) maxLat = lat;
            });

            // Pequeño padding (5%) para que el lote no quede cortado
            const padLon = (maxLon - minLon) * 0.05;
            const padLat = (maxLat - minLat) * 0.05;
            const bbox = [minLon - padLon, minLat - padLat, maxLon + padLon, maxLat + padLat];

            // 2. Pedir imagen a Sentinel Hub
            const imageBuffer = await this.sentinelService.obtenerAnalisis(bbox, tipoAnalisis);

            // 3. Devolver JSON con imagen en base64 + bounds exactos usados
            //    Así el frontend posiciona el overlay con las mismas coordenadas
            //    que usó Sentinel Hub → alineación perfecta garantizada
            const base64 = imageBuffer.toString('base64');
            res.json({
                image: `data:image/png;base64,${base64}`,
                bounds: {
                    south: bbox[1],
                    west:  bbox[0],
                    north: bbox[3],
                    east:  bbox[2]
                }
            });

        } catch (error) {
            console.error('[SentinelController] Error:', error.message);
            res.status(500).json({ error: error.message || 'Falló la generación del mapa satelital' });
        }
    }
}

module.exports = SentinelController;

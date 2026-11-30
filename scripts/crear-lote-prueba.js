const db = require('../src/backend/config/database');

async function crearLotePrueba() {
    try {
        console.log('Creando proyecto y lote de prueba geoespacial para Sentinel Hub...');
        
        // 1. Crear proyecto dummy
        const resProyecto = await db.query(`
            INSERT INTO proyectos_mapa (nombre, archivo_svg, ancho, alto) 
            VALUES ('Demo Satelital', 'demo.svg', 1000, 1000) 
            RETURNING id;
        `);
        const proyectoId = resProyecto.rows[0].id;

        // 2. Coordenadas reales (Aprox. zona agrícola de Santa Cruz, Bolivia)
        const coords = [
            [-17.7512, -63.1365],
            [-17.7512, -63.1265],
            [-17.7612, -63.1265],
            [-17.7612, -63.1365],
            [-17.7512, -63.1365]
        ];

        // 3. Crear Lote con geometría de PostGIS real
        const geoJSON = {
            type: "Polygon",
            coordinates: [[[ -63.1365, -17.7512 ], [ -63.1265, -17.7512 ], [ -63.1265, -17.7612 ], [ -63.1365, -17.7612 ], [ -63.1365, -17.7512 ]]]
        };

        await db.query(`
            INSERT INTO lotes_mapa (proyecto_id, nombre, coordenadas, geometria)
            VALUES ($1, 'NDVI-1', $2, ST_SetSRID(ST_GeomFromGeoJSON($3), 4326));
        `, [proyectoId, JSON.stringify(coords), JSON.stringify(geoJSON)]);

        console.log(`✅ ¡Lote Creado Exitosamente!`);
        console.log(`Puedes probarlo abriendo en tu navegador:`);
        console.log(`http://localhost:3000/api/sentinel/ndvi/${proyectoId}/NDVI-1`);

    } catch (err) {
        console.error('Error:', err);
    } finally {
        await db.closePool();
    }
}

crearLotePrueba();

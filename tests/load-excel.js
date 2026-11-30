const path = require('path');
const xlsx = require('xlsx');
const { pool } = require('../src/backend/config/database');

async function loadExcel() {
    try {
        console.log('Conectando a PostgreSQL y leyendo Excel...');
        const filePath = path.join(__dirname, '..', 'Inventario agroquimicos 2026 orig.xlsx');

        const workbook = xlsx.readFile(filePath);
        const sheet = workbook.Sheets[workbook.SheetNames[0]];

        const data = xlsx.utils.sheet_to_json(sheet, { range: 2 });

        console.log(`Encontradas ${data.length} filas. Iniciando inserción...`);
        let count = 0;

        for (let i = 2; i < data.length; i++) {
            const row = data[i];

            const nombre = row['__EMPTY'];
            if (!nombre || typeof nombre !== 'string' || nombre.includes('Descripción')) continue;

            // Limit to 20 chars max. PROD-123.
            const code = 'PROD-2026-' + i.toString().padStart(4, '0');

            const ia = row['__EMPTY_1'] || '';
            const rawUm = row['__EMPTY_6'] || 'L';
            const um = rawUm === 'Lt' ? 'L' : (rawUm === 'gr' ? 'g' : rawUm.toLowerCase());
            const validUm = ['L', 'kg', 'g', 'ml', 'und', 'sacos'].includes(um) ? um : 'L';
            const cant = parseFloat(row['__EMPTY_10'] || row['__EMPTY_7'] || 0) || 0;

            // Convertir Fecha excel a Date js
            let fec = new Date('2026-12-31');
            const xlDate = row['__EMPTY_13'];
            if (typeof xlDate === 'number') {
                fec = new Date((xlDate - (25567 + 1)) * 86400 * 1000);
            }

            let query = `
                INSERT INTO productos 
                (codigo, nombre, nombre_comercial, ingrediente_activo, unidad, stock_actual, stock_minimo, precio_unitario, fecha_vencimiento, activo) 
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) 
            `;
            let values = [
                code,
                nombre,
                nombre,
                ia,
                validUm,
                cant,
                10,
                0,
                fec,
                true
            ];

            await pool.query(query, values);
            count++;
        }

        console.log(`✅ Inventario Excel cargado exitosamente (${count} productos)`);

    } catch (e) {
        console.error('❌ Error cargando Excel:', e.message);
    } finally {
        await pool.end();
        process.exit(0);
    }
}

loadExcel();

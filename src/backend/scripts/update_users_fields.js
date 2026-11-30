const { Pool } = require('pg');
const pool = new Pool({
    host: 'localhost',
    database: 'LaSierra360',
    user: 'postgres',
    password: 'admin1234.',
    port: 5432
});

async function run() {
    try {
        console.log('Añadiendo columnas...');
        await pool.query('ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS fecha_nacimiento DATE');
        await pool.query('ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS ci VARCHAR(20)');
        console.log('Columnas añadidas.');

        const users = await pool.query('SELECT id FROM usuarios');
        console.log(`Actualizando ${users.rows.length} usuarios...`);
        
        for (const user of users.rows) {
            const ci = Math.floor(1000000 + Math.random() * 9000000).toString();
            const anio = 1970 + Math.floor(Math.random() * 30);
            const mes = 1 + Math.floor(Math.random() * 12);
            const dia = 1 + Math.floor(Math.random() * 28);
            const fecha = `${anio}-${mes.toString().padStart(2, '0')}-${dia.toString().padStart(2, '0')}`;
            
            await pool.query('UPDATE usuarios SET ci = $1, fecha_nacimiento = $2 WHERE id = $3', [ci, fecha, user.id]);
        }
        console.log('Datos ficticios insertados exitosamente.');
    } catch (e) {
        console.error('Error:', e);
    } finally {
        await pool.end();
    }
}

run();

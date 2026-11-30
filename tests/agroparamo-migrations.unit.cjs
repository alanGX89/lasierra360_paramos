// PostgreSQL real embebido. PostGIS se valida en el contenedor del despliegue.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');
const directory = path.join(__dirname, '../database/postgresql');
const prerequisite = '017_prerrequisitos_app.sql';
const files = fs.readdirSync(directory)
    .filter(name => /^\d{3}_.*\.sql$/.test(name) && !name.startsWith('008_') && !name.startsWith('042_'))
    .sort();
const sql = name => fs.readFileSync(path.join(directory, name), 'utf8');

test('la instalación nueva completa todas las migraciones SQL en orden', async () => {
    const db = new PGlite();
    try {
        for (const file of files) {
            try { await db.exec(sql(file)); }
            catch (error) { throw new Error(`${file}: ${error.message}`); }
        }
        const result = await db.query("SELECT column_name FROM information_schema.columns WHERE table_name='ordenes_carga'");
        const columns = new Set(result.rows.map(row => row.column_name));
        assert.ok(columns.has('siembra_id'));
        assert.ok(columns.has('uso_propio_destino'));
        assert.ok(columns.has('peso_liquido_industria'));
        assert.equal((await db.query('SELECT count(*) FROM v_tareas_progreso')).rows[0].count, 0);
    } finally { await db.close(); }
});

test('recupera la inicialización parcial de 018 sin perder lotes y admite reintentos', async () => {
    const db = new PGlite();
    try {
        for (const file of files.filter(name => name < '018_' && name !== prerequisite)) await db.exec(sql(file));
        const migration = sql('018_trazabilidad_siembras.sql');
        const split = migration.indexOf('\nALTER TABLE ordenes_carga');
        assert.ok(split > 0);
        // psql ya había confirmado estas instrucciones antes del fallo del servidor.
        await db.exec(migration.slice(0, split));
        await assert.rejects(() => db.exec(migration.slice(split)), /relation "ordenes_carga" does not exist/);
        await db.exec("INSERT INTO lotes_mapa(proyecto_id,nombre,coordenadas) VALUES (1,'LOTE CONSERVADO','[]')");
        const before = (await db.query("SELECT id,nombre,coordenadas FROM lotes_mapa WHERE nombre='LOTE CONSERVADO'")).rows;
        for (let attempt = 0; attempt < 2; attempt++) {
            await db.exec(sql(prerequisite));
            for (const file of files.filter(name => name >= '018_')) await db.exec(sql(file));
            const after = (await db.query("SELECT id,nombre,coordenadas FROM lotes_mapa WHERE nombre='LOTE CONSERVADO'")).rows;
            assert.deepEqual(after, before);
        }
    } finally { await db.close(); }
});

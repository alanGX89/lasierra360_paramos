// Pruebas aisladas: node --test tests/plan-boceto.unit.cjs
// No cargan .env, no crean pools y no acceden a ninguna base de datos.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

class ErrorProduccion extends Error { constructor(status, message) { super(message); this.status = status; } }
function servicio(db = { query: () => { throw new Error('Consulta inesperada'); } }) {
    const sandbox = { module: { exports: {} }, Buffer, require: name => {
        if (name === '../config/database') return db;
        if (name === './ProduccionComun') return { ErrorProduccion };
        throw new Error('Dependencia inesperada');
    } };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/backend/services/PlanBocetoService.js'), 'utf8'), sandbox);
    return sandbox.module.exports;
}
const payload = () => ({ revision: 0, notas: 'Idea inicial', mapa: {
    recetas: [{ id: 'soya-1', cultivo: 'Soya', variedad: 'Prueba', tipo_semilla: 'Certificada', color: '#16a34a', productos: [{ id: 'no-guardar' }] }],
    formas: [{ id: 'f1', receta: 'soya-1', tipo: 'lote', trabajo: { maquina: 'no-guardar' },
        feature: { type: 'Feature', properties: { dato: 'no-guardar' }, geometry: { type: 'Polygon', coordinates: [[[-63,-17],[-63.01,-17],[-63.01,-17.01],[-63,-17]]] } } }]
} });

test('preserva cultivo, variedad, semilla y geometría sin datos de descargo', () => {
    const p = payload(), r = servicio().validar(p);
    assert.equal(r.mapa.recetas[0].tipo_semilla, 'Certificada');
    assert.equal(r.mapa.recetas[0].nombre, 'Soya · Prueba · Certificada');
    assert.equal(r.mapa.recetas[0].productos.length, 0);
    assert.equal(r.mapa.formas[0].trabajo, undefined);
    assert.equal(Object.keys(r.mapa.formas[0].feature.properties).length, 0);
    assert.equal(JSON.stringify(r.mapa.formas[0].feature.geometry), JSON.stringify(p.mapa.formas[0].feature.geometry));
});
test('acepta un boceto vacío para poder borrar áreas y guardar', () => {
    const p = payload(); p.mapa.formas = [];
    assert.equal(servicio().validar(p).mapa.formas.length, 0);
});
test('rechaza referencias desconocidas, coordenadas inválidas y polígonos abiertos', () => {
    for (const alterar of [
        p => { p.mapa.formas[0].receta = 'inexistente'; },
        p => { p.mapa.formas[0].feature.geometry.coordinates[0][0] = [200, 91]; },
        p => { p.mapa.formas[0].feature.geometry.coordinates[0][3] = [-64,-18]; },
        p => { p.mapa.recetas.push(p.mapa.recetas[0]); },
        p => { p.revision = -1; },
        p => { p.mapa.recetas[0].cultivo = 'Otro'; },
        p => { p.mapa.recetas[0].color = 'red;'; }
    ]) {
        const p = payload(); alterar(p);
        assert.throws(() => servicio().validar(p), e => e.status === 400);
    }
});
test('creación escribe exclusivamente en plan_bocetos y conserva el JSON', async () => {
    const consultas = [];
    const S = servicio({ query: async (sql, params) => {
        consultas.push({ sql, params });
        return sql.startsWith('SELECT') ? { rows: [{ id: 1 }] } : { rows: [{ revision: 1, contenido: params[1] }] };
    } });
    const r = await S.guardar(1, payload(), 'Agrónomo');
    assert.equal(r.revision, 1);
    assert.equal(consultas.length, 2);
    assert.match(consultas[0].sql, /^SELECT id FROM campanias/);
    assert.match(consultas[1].sql, /^INSERT INTO plan_bocetos/);
    assert.match(consultas[1].sql, /ON CONFLICT.*DO NOTHING/s);
    assert.equal(consultas[1].params[1].mapa.formas.length, 1);
});
test('una revisión desactualizada no sobrescribe un boceto existente', async () => {
    let update;
    const S = servicio({ query: async (sql, params) => {
        if (sql.startsWith('SELECT')) return { rows: [{ id: 1 }] };
        update = { sql, params }; return { rows: [] };
    } });
    const p = payload(); p.revision = 3;
    await assert.rejects(S.guardar(1, p, 'Otro usuario'), e => e.status === 409);
    assert.match(update.sql, /^UPDATE plan_bocetos/);
    assert.match(update.sql, /AND revision = \$4/);
    assert.equal(update.params[3], 3);
});
test('campaña inexistente y carga inválida no producen escrituras', async () => {
    const consultas = [];
    const S = servicio({ query: async sql => { consultas.push(sql); return { rows: [] }; } });
    await assert.rejects(S.guardar(7, payload(), 'Usuario'), e => e.status === 404);
    assert.equal(consultas.length, 1);
    await assert.rejects(S.guardar(7, {}, 'Usuario'), e => e.status === 400);
    assert.equal(consultas.length, 1);
});

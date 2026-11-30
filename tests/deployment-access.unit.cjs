// node --test tests/deployment-access.unit.cjs (sin PostgreSQL ni .env)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const express = require('express');
const request = require('supertest');
process.env.APP_PROFILE = 'mapas';

function app(mapsOnly = true) {
    const sandbox = { module: { exports: {} }, require(name) {
        if (name === '../config/deployment') return { mapsOnly };
        if (name === '../config/roles') return require('../src/backend/config/roles');
        return require(name);
    } };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/backend/middlewares/deploymentAccess.js'), 'utf8'), sandbox);
    const application = express();
    application.use((req, res, next) => {
        if (req.headers['x-test-role']) req.session = { userId: 1, rol: req.headers['x-test-role'] };
        next();
    });
    application.use(sandbox.module.exports);
    application.use((req, res) => res.json({ reached: true }));
    return application;
}

test('bloquea módulos no habilitados incluso para sysadmin y todos los métodos', async () => {
    const application = app();
    for (const route of ['/api/inventario/productos', '/api/usuarios', '/api/produccion/planes',
        '/api/monitoreo/evaluaciones', '/api/ordenes', '/api/sistema', '/api/notificaciones', '/api/perfil']) {
        for (const method of ['get', 'post', 'put', 'delete']) {
            const response = await request(application)[method](route).set('x-test-role', 'sysadmin');
            assert.equal(response.status, 403, route);
            assert.equal(response.body.code, 'MODULE_DISABLED');
        }
    }
});
test('autenticación y salud siguen disponibles sin sesión', async () => {
    for (const route of ['/api/health', '/api/session', '/api/auth/check', '/api/auth/login', '/login', '/deployment.js']) {
        assert.equal((await request(app()).get(route)).status, 200, route);
    }
});
test('mapas, rásteres y teselas requieren sesión', async () => {
    for (const route of ['/api/mapas/proyectos', '/api/sentinel/analisis/1/A', '/rasters/a.tif', '/tiles/a/1.png', '/mapas/img/a.svg']) {
        assert.equal((await request(app()).get(route)).status, 401, route);
        assert.equal((await request(app()).get(route).set('x-test-role', 'sysadmin')).status, 200, route);
    }
});
test('el perfil de despliegue no concede permisos de mapas a otros roles', async () => {
    assert.equal((await request(app()).get('/api/mapas/proyectos').set('x-test-role', 'gerente')).status, 200);
    assert.equal((await request(app()).post('/api/mapas/proyectos').set('x-test-role', 'gerente')).status, 403);
    assert.equal((await request(app()).get('/tiles/a/1.png').set('x-test-role', 'contador')).status, 403);
    assert.equal((await request(app()).post('/api/mapas/proyectos').set('x-test-role', 'contador')).status, 403);
    assert.equal((await request(app()).post('/api/mapas/proyectos').set('x-test-role', 'sysadmin')).status, 200);
});
test('bloquea HTML y enlaces antiguos fuera de mapas, incluidos alias y rutas codificadas', async () => {
    for (const route of ['/ordenes', '/orden/nueva', '/t/123', '/frontend/views/index.html',
        '/erp/frontend/views/erp/inventario.html', '/frontend/%2e/views/erp/inventario.html',
        '/public/uploads/fitosanitario/audio/privado.mp3']) {
        assert.equal((await request(app()).get(route).set('x-test-role', 'sysadmin')).status, 403, route);
    }
    assert.equal((await request(app()).get('/frontend/views/erp/mapas/mapas.html')).status, 200);
});
test('el perfil completo conserva las rutas anteriores', async () => {
    for (const route of ['/api/ordenes', '/api/usuarios', '/orden/nueva', '/frontend/views/index.html']) {
        assert.equal((await request(app(false)).get(route)).status, 200);
    }
});

const bootstrap = require('../src/backend/services/bootstrapMapAdmin');
test('no crea administradores con contraseña vacía o corta', async () => {
    const previous = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    const service = { usuarioRepository: { obtenerPorUsername: async () => null },
        crear: () => { throw new Error('No debe guardar credenciales débiles'); } };
    try {
        process.env.BOOTSTRAP_ADMIN_PASSWORD = '';
        await assert.rejects(() => bootstrap(service), /al menos 16/);
        process.env.BOOTSTRAP_ADMIN_PASSWORD = 'corta';
        await assert.rejects(() => bootstrap(service), /al menos 16/);
    } finally {
        if (previous === undefined) delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
        else process.env.BOOTSTRAP_ADMIN_PASSWORD = previous;
    }
});
test('el primer inicio crea solo la cuenta configurada y los reinicios preservan su contraseña', async () => {
    const previous = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    process.env.BOOTSTRAP_ADMIN_PASSWORD = 'clave-larga-solo-para-pruebas';
    let created;
    const service = { usuarioRepository: { obtenerPorUsername: async () => created },
        crear: async data => { created = data; return { success: true }; } };
    try {
        await bootstrap(service);
        assert.equal(created.rol, 'sysadmin');
        const original = created;
        service.crear = () => { throw new Error('No debe restablecer cuentas existentes'); };
        await bootstrap(service);
        assert.equal(created, original);
    } finally {
        if (previous === undefined) delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
        else process.env.BOOTSTRAP_ADMIN_PASSWORD = previous;
    }
});

/**
 * ═══════════════════════════════════════════════════════════════════════
 * TEST: Autenticación — /api/auth/*
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Cubre el ciclo completo de autenticación del ERP:
 *
 *   LOGIN  (/api/auth/login)
 *     ✓ Credenciales válidas → 200 + { success:true, usuario }
 *     ✓ Contraseña incorrecta → 401 + { success:false }
 *     ✓ Usuario inexistente   → 401 + { success:false }
 *     ✓ Body vacío            → 400 (validación de campos obligatorios)
 *
 *   SESIÓN (/api/auth/check, /api/auth/me)
 *     ✓ Sin sesión → check devuelve authenticated:false
 *     ✓ Con sesión → check devuelve authenticated:true + datos de usuario
 *     ✓ GET /api/auth/me sin sesión → 401
 *     ✓ GET /api/auth/me con sesión → 200 + datos del usuario
 *
 *   LOGOUT (/api/auth/logout)
 *     ✓ Logout destruye la sesión → check vuelve a devolver authenticated:false
 *     ✓ Logout sin sesión activa  → 401 (ruta protegida)
 *
 *   ACCESO A RUTAS PROTEGIDAS sin sesión
 *     ✓ GET /api/ordenes → 401
 *     ✓ GET /api/inventario/productos → 401
 */

const request = require('supertest');
const { createTestApp } = require('./helpers/createTestApp');
const { loginAs } = require('./helpers/auth.helper');
const db = require('../src/backend/config/database');

let app;

beforeAll(async () => {
    ({ app } = await createTestApp());
});

afterAll(async () => {
    await db.closePool();
});

// ─── LOGIN ─────────────────────────────────────────────────────────────────────

describe('POST /api/auth/login', () => {
    test('admin puede iniciar sesión con credenciales correctas', async () => {
        const res = await request(app)
            .post('/api/auth/login')
            .send({ username: 'admin', password: 'admin123' });

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.usuario).toBeDefined();
        expect(res.body.usuario.username).toBe('admin');
        expect(res.body.usuario.rol).toBe('sysadmin');
    });

    test('técnico (franklin) puede iniciar sesión', async () => {
        const res = await request(app)
            .post('/api/auth/login')
            .send({ username: 'franklin', password: 'franklin123' });

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.usuario.rol).toBe('tecnico_agronomo');
    });

    test('contador (daniel) puede iniciar sesión', async () => {
        const res = await request(app)
            .post('/api/auth/login')
            .send({ username: 'daniel', password: 'daniel123' });

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.usuario.rol).toBe('contador');
    });


    test('contraseña incorrecta → 401', async () => {
        const res = await request(app)
            .post('/api/auth/login')
            .send({ username: 'admin', password: 'MALA_CLAVE' });

        expect(res.status).toBe(401);
        expect(res.body.success).toBe(false);
    });

    test('usuario que no existe → 401', async () => {
        const res = await request(app)
            .post('/api/auth/login')
            .send({ username: 'usuario_fantasma', password: 'clave' });

        expect(res.status).toBe(401);
        expect(res.body.success).toBe(false);
    });

    test('body vacío → 400 (campos requeridos)', async () => {
        const res = await request(app)
            .post('/api/auth/login')
            .send({});

        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
    });

    test('solo username sin password → 400', async () => {
        const res = await request(app)
            .post('/api/auth/login')
            .send({ username: 'admin' });

        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
    });

    test('la respuesta NO expone el hash de contraseña', async () => {
        const res = await request(app)
            .post('/api/auth/login')
            .send({ username: 'admin', password: 'admin123' });

        expect(res.body.usuario.password).toBeUndefined();
        expect(res.body.usuario.password_hash).toBeUndefined();
        expect(res.body.usuario.contrasena).toBeUndefined();
    });

    test('la cookie de sesión se establece al hacer login', async () => {
        const res = await request(app)
            .post('/api/auth/login')
            .send({ username: 'admin', password: 'admin123' });

        const cookies = res.headers['set-cookie'];
        expect(cookies).toBeDefined();
        expect(cookies.length).toBeGreaterThan(0);
        // La cookie debe ser httpOnly (no accesible desde JS)
        expect(cookies[0]).toMatch(/HttpOnly/i);
    });
});

// ─── CHECK DE SESIÓN ───────────────────────────────────────────────────────────

describe('GET /api/auth/check', () => {
    test('sin sesión → authenticated:false', async () => {
        const res = await request(app).get('/api/auth/check');

        expect(res.status).toBe(200);
        expect(res.body.authenticated).toBe(false);
        expect(res.body.usuario).toBeNull();
    });

    test('con sesión activa → authenticated:true con datos del usuario', async () => {
        const agent = await loginAs(app, 'ricardo');
        const res = await agent.get('/api/auth/check');

        expect(res.status).toBe(200);
        expect(res.body.authenticated).toBe(true);
        expect(res.body.usuario).toBeDefined();
        expect(res.body.usuario.username).toBe('ricardo');
        expect(res.body.usuario.rol).toBe('gerente');
    });
});

// ─── GET /api/auth/me ──────────────────────────────────────────────────────────

describe('GET /api/auth/me', () => {
    test('sin sesión → 401', async () => {
        const res = await request(app).get('/api/auth/me');

        expect(res.status).toBe(401);
    });

    test('con sesión → 200 + datos completos del usuario', async () => {
        const agent = await loginAs(app, 'franklin');
        const res = await agent.get('/api/auth/me');

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.usuario).toBeDefined();
        expect(res.body.usuario.username).toBe('franklin');
        expect(res.body.usuario.rol).toBe('tecnico_agronomo');
    });
});

// ─── LOGOUT ────────────────────────────────────────────────────────────────────

describe('POST /api/auth/logout', () => {
    test('logout destruye la sesión (check vuelve a false)', async () => {
        const agent = await loginAs(app, 'mayerly');

        // Verificamos que hay sesión activa
        const checkAntes = await agent.get('/api/auth/check');
        expect(checkAntes.body.authenticated).toBe(true);

        // Hacer logout
        const logoutRes = await agent.post('/api/auth/logout');
        expect(logoutRes.status).toBe(200);
        expect(logoutRes.body.success).toBe(true);

        // Verificar que la sesión ya no existe
        const checkDespues = await agent.get('/api/auth/check');
        expect(checkDespues.body.authenticated).toBe(false);
    });

    test('logout sin sesión activa → 401 (ruta protegida)', async () => {
        const res = await request(app).post('/api/auth/logout');

        expect(res.status).toBe(401);
    });
});

// ─── ACCESO A RUTAS PROTEGIDAS SIN SESIÓN ──────────────────────────────────────

describe('Rutas protegidas sin autenticación', () => {
    test('GET /api/ordenes → 401', async () => {
        const res = await request(app).get('/api/ordenes');
        expect(res.status).toBe(401);
    });

    test('GET /api/inventario/productos → 401', async () => {
        const res = await request(app).get('/api/inventario/productos');
        expect(res.status).toBe(401);
    });

    test('GET /api/devoluciones → 401', async () => {
        const res = await request(app).get('/api/devoluciones');
        expect(res.status).toBe(401);
    });

    test('POST /api/ordenes → 401 (sin sesión)', async () => {
        const res = await request(app)
            .post('/api/ordenes')
            .send({ descripcion: 'test' });
        expect(res.status).toBe(401);
    });
});

/**
 * ═══════════════════════════════════════════════════════════════════════
 * TEST: Órdenes de Aplicación — /api/ordenes/*
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Cubre el flujo completo de una Orden de Aplicación (OA):
 *
 *   1. CONSULTAS (todos los roles autenticados)
 *      ✓ GET /api/ordenes              → array
 *      ✓ GET /api/ordenes/estadisticas → objeto con conteos
 *      ✓ GET /api/ordenes/:id          → 404 para ID inexistente
 *      ✓ Sin sesión                    → 401
 *
 *   2. CREACIÓN (solo técnico — franklin)
 *      ✓ POST con datos válidos → 201 + { success:true, id }
 *      ✓ POST sin campos clave  → 400 + { errores }
 *      ✓ Gerente intenta crear  → 403 (no tiene permiso puedeCrearOA)
 *
 *   3. FLUJO DE TRABAJO
 *      ✓ Técnico envía OA borrador → pendiente
 *      ✓ Gerente aprueba OA pendiente → aprobada
 *      ✓ Técnico NO puede aprobar (403)
 *      ✓ Gerente rechaza con motivo → rechazada
 *
 *   NOTA: Estos tests crean datos reales en la DB de desarrollo.
 *   Los objetos se identifican con un prefijo TEST_ para poder limpiarlos
 *   manualmente si fuera necesario.
 */

const request = require('supertest');
const { createTestApp } = require('./helpers/createTestApp');
const { loginAs } = require('./helpers/auth.helper');
const db = require('../src/backend/config/database');

let app;

// IDs de órdenes creadas en este test (para rastreo)
let ordenBorradorId = null;

beforeAll(async () => {
    ({ app } = await createTestApp());
});

afterAll(async () => {
    await db.closePool();
});

// ─── Helpers ───────────────────────────────────────────────────────────────────

/** Payload mínimo válido para crear una OA */
function payloadOrdenValido() {
    return {
        campania: 'VERANO',
        fechaOrden: new Date().toISOString().split('T')[0],
        cultivo: 'MAÍZ',
        variedad: 'Variedad Test',
        turnoRecomendado: 'MAÑANA',
        autoriza: 'Ricardo Test',
        lotes: [
            { nombre: 'LOTE-A', hectareas: 5.5, tipo: 'Campo' }
        ],
        productos: [
            {
                nombre: 'Producto Test',
                ingredienteActivo: 'Ingrediente X',
                segmento: 'Fungicida',
                dosis: 2,
                unidad: 'L/ha',
                cantidadTotal: 11
            }
        ]
    };
}

// ─── CONSULTAS ─────────────────────────────────────────────────────────────────

describe('GET /api/ordenes — consultas básicas', () => {
    test('franklin (técnico) puede listar órdenes → array', async () => {
        const agent = await loginAs(app, 'franklin');
        const res = await agent.get('/api/ordenes');

        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
    });

    test('ricardo (gerente) puede listar órdenes', async () => {
        const agent = await loginAs(app, 'ricardo');
        const res = await agent.get('/api/ordenes');

        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
    });

    test('GET /api/ordenes/estadisticas → objeto con campos de conteo', async () => {
        const agent = await loginAs(app, 'franklin');
        const res = await agent.get('/api/ordenes/estadisticas');

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.data).toBeDefined();
    });

    test('GET /api/ordenes/9999999 → 404 para ID inexistente', async () => {
        const agent = await loginAs(app, 'franklin');
        const res = await agent.get('/api/ordenes/9999999');

        expect(res.status).toBe(404);
        expect(res.body.success).toBe(false);
    });

    test('sin sesión → 401', async () => {
        const res = await request(app).get('/api/ordenes');
        expect(res.status).toBe(401);
    });
});

// ─── CREACIÓN ──────────────────────────────────────────────────────────────────

describe('POST /api/ordenes — creación', () => {
    test('franklin (técnico) crea una OA válida → 201', async () => {
        const agent = await loginAs(app, 'franklin');
        const res = await agent
            .post('/api/ordenes')
            .send(payloadOrdenValido());

        expect(res.status).toBe(201);
        expect(res.body.success).toBe(true);
        expect(res.body.id).toBeDefined();
        expect(typeof res.body.id).toBe('number');

        // Guardar ID para tests de flujo
        ordenBorradorId = res.body.id;
    });

    test('la OA creada se puede recuperar por ID', async () => {
        // Depende del test anterior — necesita ordenBorradorId
        if (!ordenBorradorId) return;

        const agent = await loginAs(app, 'franklin');
        const res = await agent.get(`/api/ordenes/${ordenBorradorId}`);

        expect(res.status).toBe(200);
        expect(res.body.id).toBe(ordenBorradorId);
        expect(res.body.estado).toBe('borrador');
        expect(res.body.campania).toBe('VERANO');
    });

    test('POST sin campaña → 400 con array de errores', async () => {
        const agent = await loginAs(app, 'franklin');
        const payload = payloadOrdenValido();
        delete payload.campania;

        const res = await agent.post('/api/ordenes').send(payload);

        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
        expect(Array.isArray(res.body.errores)).toBe(true);
        expect(res.body.errores.length).toBeGreaterThan(0);
    });

    test('POST con body vacío → 400', async () => {
        const agent = await loginAs(app, 'franklin');
        const res = await agent.post('/api/ordenes').send({});

        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
    });

    test('ricardo (gerente) NO puede crear OA → 403', async () => {
        const agent = await loginAs(app, 'ricardo');
        const res = await agent
            .post('/api/ordenes')
            .send(payloadOrdenValido());

        expect(res.status).toBe(403);
    });

    test('sin sesión → 401', async () => {
        const res = await request(app)
            .post('/api/ordenes')
            .send(payloadOrdenValido());

        expect(res.status).toBe(401);
    });
});

// ─── FLUJO DE TRABAJO ──────────────────────────────────────────────────────────

describe('Flujo de trabajo OA: enviar → aprobar / rechazar', () => {
    let ordenId;

    // Crear una OA fresca antes de cada test de flujo
    beforeEach(async () => {
        const agent = await loginAs(app, 'franklin');
        const res = await agent
            .post('/api/ordenes')
            .send(payloadOrdenValido());

        expect(res.status).toBe(201);
        ordenId = res.body.id;
    });

    test('técnico envía OA borrador → estado cambia a pendiente', async () => {
        const agent = await loginAs(app, 'franklin');

        const enviarRes = await agent.post(`/api/ordenes/${ordenId}/enviar`);
        expect(enviarRes.status).toBe(200);
        expect(enviarRes.body.success).toBe(true);

        // Verificar estado
        const getRes = await agent.get(`/api/ordenes/${ordenId}`);
        expect(getRes.body.estado).toBe('pendiente');
    });

    test('gerente aprueba OA pendiente → estado cambia a aprobada', async () => {
        const techAgent = await loginAs(app, 'franklin');
        const gerentAgent = await loginAs(app, 'ricardo');

        // Enviar primero
        await techAgent.post(`/api/ordenes/${ordenId}/enviar`);

        // Aprobar
        const aprobarRes = await gerentAgent.post(`/api/ordenes/${ordenId}/aprobar`);
        expect(aprobarRes.status).toBe(200);
        expect(aprobarRes.body.success).toBe(true);

        // Verificar estado
        const getRes = await techAgent.get(`/api/ordenes/${ordenId}`);
        expect(getRes.body.estado).toBe('aprobada');
    });

    test('técnico NO puede aprobar una OA → 403', async () => {
        const techAgent = await loginAs(app, 'franklin');

        // Enviar
        await techAgent.post(`/api/ordenes/${ordenId}/enviar`);

        // Intentar aprobar como técnico
        const aprobarRes = await techAgent.post(`/api/ordenes/${ordenId}/aprobar`);
        expect(aprobarRes.status).toBe(403);
    });

    test('gerente rechaza OA pendiente con motivo → estado rechazada', async () => {
        const techAgent = await loginAs(app, 'franklin');
        const gerentAgent = await loginAs(app, 'ricardo');

        // Enviar
        await techAgent.post(`/api/ordenes/${ordenId}/enviar`);

        // Rechazar
        const rechazarRes = await gerentAgent
            .post(`/api/ordenes/${ordenId}/rechazar`)
            .send({ motivo: 'Falta información de lotes en el sector norte' });

        expect(rechazarRes.status).toBe(200);
        expect(rechazarRes.body.success).toBe(true);

        // Verificar estado y motivo
        const getRes = await techAgent.get(`/api/ordenes/${ordenId}`);
        expect(getRes.body.estado).toBe('rechazada');
        expect(getRes.body.motivo_rechazo).toBeTruthy();
    });

    test('no se puede enviar una OA ya aprobada', async () => {
        const techAgent = await loginAs(app, 'franklin');
        const gerentAgent = await loginAs(app, 'ricardo');

        // Enviar + Aprobar
        await techAgent.post(`/api/ordenes/${ordenId}/enviar`);
        await gerentAgent.post(`/api/ordenes/${ordenId}/aprobar`);

        // Intentar enviar de nuevo
        const segundoEnvio = await techAgent.post(`/api/ordenes/${ordenId}/enviar`);
        expect(segundoEnvio.status).toBe(400);
    });
});

// ─── PERMISOS POR ROL ──────────────────────────────────────────────────────────

describe('GET /api/ordenes/pendientes — control de acceso', () => {
    test('gerente puede ver pendientes', async () => {
        const agent = await loginAs(app, 'ricardo');
        const res = await agent.get('/api/ordenes/pendientes');

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(Array.isArray(res.body.data)).toBe(true);
    });

    test('técnico NO puede ver pendientes (requiere OA_VER_TODAS) → 403', async () => {
        const agent = await loginAs(app, 'franklin');
        const res = await agent.get('/api/ordenes/pendientes');

        expect(res.status).toBe(403);
    });
});

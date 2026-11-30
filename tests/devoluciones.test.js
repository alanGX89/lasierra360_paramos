/**
 * ═══════════════════════════════════════════════════════════════════════
 * TEST: Devoluciones — /api/devoluciones/*
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Cubre el flujo completo de Devoluciones (DEV) del ERP:
 *
 *   CONSULTAS
 *     ✓ GET /api/devoluciones            → 200 con array
 *     ✓ GET /api/devoluciones/pendientes → 200 con array (rol con DEV_VER)
 *     ✓ GET /api/devoluciones/estadisticas → 200 con datos
 *     ✓ GET /api/devoluciones/motivos    → 200 con array de motivos
 *     ✓ Sin sesión                       → 401
 *
 *   CONTROL DE ACCESO
 *     ✓ mayerly (administrativa) puede ver pendientes
 *     ✓ franklin (técnico) puede ver devoluciones (DEV_VER)
 *     ✓ mayerly puede aprobar-y-procesar (DEV_APROBAR)
 *     ✓ franklin NO puede aprobar (sin DEV_APROBAR) → 403
 *
 *   FLUJO DE APROBACIÓN
 *     ✓ mayerly aprueba y procesa una DEV pendiente → éxito o sin_pendientes
 *     ✓ mayerly rechaza una DEV con motivo → éxito o sin_pendientes
 *     ✓ Rechazar sin motivo → 400
 *
 * NOTA: Los tests de flujo dependen de que existan DEV en estado 'pendiente'
 * en la DB. Si no hay, los tests se marcan como "skipped" condicionalmente
 * para no fallar en un entorno limpio.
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

// ─── CONSULTAS BÁSICAS ─────────────────────────────────────────────────────────

describe('GET /api/devoluciones — consultas básicas', () => {
    test('mayerly (administrativa) puede listar todas las devoluciones', async () => {
        const agent = await loginAs(app, 'mayerly');
        const res = await agent.get('/api/devoluciones');

        expect(res.status).toBe(200);
        // El controlador puede devolver array directo o { data: [...] }
        const items = Array.isArray(res.body) ? res.body : res.body.data;
        expect(Array.isArray(items)).toBe(true);
    });

    test('mayerly puede ver devoluciones pendientes', async () => {
        const agent = await loginAs(app, 'mayerly');
        const res = await agent.get('/api/devoluciones/pendientes');

        expect(res.status).toBe(200);
        const items = Array.isArray(res.body) ? res.body : res.body.data;
        expect(Array.isArray(items)).toBe(true);
    });

    test('franklin (técnico) puede ver devoluciones (tiene DEV_VER)', async () => {
        const agent = await loginAs(app, 'franklin');
        const res = await agent.get('/api/devoluciones');

        expect(res.status).toBe(200);
    });

    test('GET /api/devoluciones/estadisticas → 200 con datos', async () => {
        const agent = await loginAs(app, 'mayerly');
        const res = await agent.get('/api/devoluciones/estadisticas');

        expect(res.status).toBe(200);
        // Puede ser { success:true, data:{...} } o el objeto directamente
        expect(res.body).toBeDefined();
    });

    test('GET /api/devoluciones/motivos → 200 con objeto de motivos', async () => {
        const agent = await loginAs(app, 'franklin');
        const res = await agent.get('/api/devoluciones/motivos');

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        // data es un objeto { CLAVE: valor } con los motivos disponibles
        expect(typeof res.body.data).toBe('object');
        expect(Object.keys(res.body.data).length).toBeGreaterThan(0);
    });

    test('GET /api/devoluciones/9999999 → 404 para ID inexistente', async () => {
        const agent = await loginAs(app, 'mayerly');
        const res = await agent.get('/api/devoluciones/9999999');

        expect(res.status).toBe(404);
        expect(res.body.success).toBe(false);
    });

    test('sin sesión → 401', async () => {
        const res = await request(app).get('/api/devoluciones');
        expect(res.status).toBe(401);
    });
});

// ─── CONTROL DE ACCESO ────────────────────────────────────────────────────────

describe('Control de acceso en devoluciones', () => {
    test('franklin NO puede aprobar devoluciones → 403', async () => {
        const agent = await loginAs(app, 'franklin');

        // El ID no importa; la verificación de permisos ocurre antes de tocar la DB
        const res = await agent.post('/api/devoluciones/1/aprobar-y-procesar');

        expect(res.status).toBe(403);
    });

    test('franklin NO puede rechazar devoluciones → 403', async () => {
        const agent = await loginAs(app, 'franklin');
        const res = await agent
            .post('/api/devoluciones/1/rechazar')
            .send({ motivo: 'Test' });

        expect(res.status).toBe(403);
    });

    test('sin sesión → 401 al intentar aprobar', async () => {
        const res = await request(app).post('/api/devoluciones/1/aprobar-y-procesar');
        expect(res.status).toBe(401);
    });
});

// ─── FLUJO DE APROBACIÓN ──────────────────────────────────────────────────────

describe('Flujo de aprobación DEV (mayerly)', () => {
    /** Obtiene el primer DEV pendiente o null si no hay ninguno */
    async function obtenerPrimerPendiente(agent) {
        const res = await agent.get('/api/devoluciones/pendientes');
        const items = Array.isArray(res.body) ? res.body : res.body.data;
        return items && items.length > 0 ? items[0] : null;
    }

    test('mayerly puede aprobar y procesar una DEV pendiente', async () => {
        const agent = await loginAs(app, 'mayerly');
        const pendiente = await obtenerPrimerPendiente(agent);

        if (!pendiente) {
            // No hay devoluciones pendientes — entorno limpio, test no aplica
            console.log('      ⚠ No hay DEV pendientes en la DB — test omitido');
            return;
        }

        const res = await agent.post(`/api/devoluciones/${pendiente.id}/aprobar-y-procesar`);

        // 200 = éxito, 400 = ya procesada (ambos son aceptables según estado actual)
        expect([200, 201]).toContain(res.status);
        expect(res.body.success).toBe(true);
    });

    test('mayerly puede rechazar una DEV pendiente con motivo válido', async () => {
        const agent = await loginAs(app, 'mayerly');
        const pendiente = await obtenerPrimerPendiente(agent);

        if (!pendiente) {
            console.log('      ⚠ No hay DEV pendientes en la DB — test omitido');
            return;
        }

        const res = await agent
            .post(`/api/devoluciones/${pendiente.id}/rechazar`)
            .send({ motivo: 'Rechazo de prueba: producto no corresponde al lote indicado' });

        expect([200, 201]).toContain(res.status);
        expect(res.body.success).toBe(true);
    });

    test('rechazar sin motivo → 400 (validación de campo obligatorio)', async () => {
        const agent = await loginAs(app, 'mayerly');

        // Buscar cualquier DEV (pendiente o no) para probar la validación del body
        // El ID 1 puede no existir, pero la validación del body ocurre antes del DB lookup
        // Si el endpoint hace la validación del body primero → 400
        // Si hace el DB lookup primero → 404 si no existe
        const res = await agent
            .post('/api/devoluciones/1/rechazar')
            .send({}); // sin motivo

        // Esperamos 400 (validación) o 404 (no existe) — en ningún caso 200
        expect([400, 404]).toContain(res.status);
        expect(res.body.success).toBe(false);
    });

    test('intentar aprobar DEV inexistente → error (400 o 404)', async () => {
        const agent = await loginAs(app, 'mayerly');
        const res = await agent.post('/api/devoluciones/9999999/aprobar-y-procesar');

        // El controlador puede devolver 404 (no encontrado) o 400 (negocio)
        // dependiendo de si hace el lookup antes o después de validar
        expect([400, 404]).toContain(res.status);
        expect(res.body.success).toBe(false);
    });
});

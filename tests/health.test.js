/**
 * ═══════════════════════════════════════════════════════════════════════
 * TEST: GET /api/health
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Verifica que el endpoint de salud del sistema funcione correctamente.
 * Este endpoint es el que usa Docker para healthchecks.
 *
 * Casos cubiertos:
 *   1. Responde 200 cuando PostgreSQL está disponible
 *   2. El cuerpo tiene la forma correcta { status, db, uptime, latency }
 *   3. Los valores de uptime y latency son números ≥ 0
 */

const request = require('supertest');
const { createTestApp } = require('./helpers/createTestApp');
const db = require('../src/backend/config/database');

let app;

beforeAll(async () => {
    ({ app } = await createTestApp());
});

afterAll(async () => {
    await db.closePool();
});

// ─── Suite principal ───────────────────────────────────────────────────────────

describe('GET /api/health', () => {
    test('devuelve 200 con db:ok cuando PostgreSQL está disponible', async () => {
        const res = await request(app).get('/api/health');

        expect(res.status).toBe(200);
        expect(res.body.status).toBe('ok');
        expect(res.body.db).toBe('ok');
    });

    test('el cuerpo contiene uptime y latency como números ≥ 0', async () => {
        const res = await request(app).get('/api/health');

        expect(typeof res.body.uptime).toBe('number');
        expect(typeof res.body.latency).toBe('number');
        expect(res.body.uptime).toBeGreaterThanOrEqual(0);
        expect(res.body.latency).toBeGreaterThanOrEqual(0);
    });

    test('la latencia es razonable (< 2000 ms)', async () => {
        const res = await request(app).get('/api/health');

        expect(res.body.latency).toBeLessThan(2000);
    });

    test('no requiere autenticación', async () => {
        // Sin ningún header de sesión — debe responder igual
        const res = await request(app)
            .get('/api/health')
            .set('Cookie', '');

        expect(res.status).toBe(200);
    });
});

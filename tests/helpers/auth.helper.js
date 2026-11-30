/**
 * ═══════════════════════════════════════════════════════════════════════
 * HELPER: Autenticación para tests
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Proporciona funciones para autenticar usuarios en tests de integración.
 *
 * USUARIOS DISPONIBLES (definidos en src/backend/config/roles.js):
 *   - admin     / admin123     → rol: sysadmin
 *   - ricardo   / ricardo123   → rol: gerente
 *   - franklin  / franklin123  → rol: tecnico
 *   - mayerly   / mayerly123   → rol: administrativa
 *
 * USO:
 *   const agent = await loginAs(app, 'franklin');
 *   const res = await agent.get('/api/ordenes');
 *   // El agent lleva la cookie de sesión automáticamente
 *
 *   // O para un solo request:
 *   const cookie = await getCookie(app, 'ricardo');
 *   await request(app).get('/api/ordenes/pendientes').set('Cookie', cookie);
 */

const request = require('supertest');

// Credenciales de los usuarios por defecto del sistema
const CREDENCIALES = {
    admin:    { username: 'admin',    password: 'admin123'    },
    ricardo:  { username: 'ricardo',  password: 'ricardo123'  },
    franklin: { username: 'franklin', password: 'franklin123' },
    mayerly:  { username: 'mayerly',  password: 'mayerly123'  },
    daniel:   { username: 'daniel',   password: 'daniel123'   },
};


/**
 * Crea un supertest Agent autenticado que mantiene cookies entre requests.
 *
 * Un Agent es lo equivalente a un "browser tab" en supertest.
 * Cada request que hace el agent lleva automáticamente la cookie de sesión.
 *
 * @param {Express} app - Instancia de Express (de createTestApp())
 * @param {string}  rol - 'admin' | 'ricardo' | 'franklin' | 'mayerly'
 * @returns {Promise<supertest.Agent>} Agent con sesión activa
 *
 * @example
 *   const agent = await loginAs(app, 'franklin');
 *   const res = await agent.get('/api/ordenes');
 *   expect(res.status).toBe(200);
 */
async function loginAs(app, rol) {
    const creds = CREDENCIALES[rol];
    if (!creds) throw new Error(`Rol desconocido: "${rol}". Opciones: ${Object.keys(CREDENCIALES).join(', ')}`);

    const agent = request.agent(app); // agent mantiene cookies entre requests

    const res = await agent
        .post('/api/auth/login')
        .send(creds)
        .set('Content-Type', 'application/json');

    if (res.status !== 200 || !res.body.success) {
        throw new Error(
            `loginAs("${rol}") falló → HTTP ${res.status}: ${JSON.stringify(res.body)}\n` +
            `¿Los usuarios default fueron inicializados? (initializeDefaultUsers)`
        );
    }

    return agent;
}

/**
 * Hace login y devuelve el header Cookie como string.
 * Útil cuando se necesita pasar la cookie manualmente a un request sin agent.
 *
 * @param {Express} app
 * @param {string}  rol
 * @returns {Promise<string>} Header Cookie listo para .set('Cookie', cookie)
 *
 * @example
 *   const cookie = await getCookie(app, 'gerente');
 *   const res = await request(app)
 *     .post('/api/ordenes/1/aprobar')
 *     .set('Cookie', cookie);
 */
async function getCookie(app, rol) {
    const creds = CREDENCIALES[rol];
    if (!creds) throw new Error(`Rol desconocido: "${rol}"`);

    const res = await request(app)
        .post('/api/auth/login')
        .send(creds);

    if (res.status !== 200) {
        throw new Error(`getCookie("${rol}") → HTTP ${res.status}: ${JSON.stringify(res.body)}`);
    }

    // supertest guarda las cookies en res.headers['set-cookie']
    const cookies = res.headers['set-cookie'];
    if (!cookies || cookies.length === 0) {
        throw new Error(`getCookie("${rol}") → no se recibió cookie de sesión`);
    }

    // Unir todas las cookies en un solo header (manejo estándar de Set-Cookie múltiple)
    return cookies.join('; ');
}

module.exports = { loginAs, getCookie, CREDENCIALES };

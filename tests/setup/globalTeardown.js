/**
 * globalTeardown.js — Jest global teardown
 *
 * Se ejecuta UNA VEZ después de todos los tests.
 * El pool de la app se cierra dentro de cada archivo de test (afterAll).
 * Aquí solo registramos el fin de la sesión.
 */

module.exports = async function globalTeardown() {
    console.log('\n✅ [globalTeardown] Suite de tests completada\n');
};

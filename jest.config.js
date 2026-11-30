/**
 * ═══════════════════════════════════════════════════════════════════════
 * JEST CONFIG — LaSierra360 ERP
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Suite de integración: Jest + Supertest contra la DB real de desarrollo.
 * NO mockeamos la base de datos — los tests validan el sistema completo.
 */

/** @type {import('jest').Config} */
module.exports = {
    // Tests corren en Node (no en jsdom/browser)
    testEnvironment: 'node',

    // Dónde viven los tests
    testMatch: ['**/tests/**/*.test.js'],

    // Un único archivo de setup global que arranca la app y cierra el pool al terminar
    globalSetup:    './tests/setup/globalSetup.js',
    globalTeardown: './tests/setup/globalTeardown.js',

    // Tiempo máximo por test (queries a DB pueden tardar)
    testTimeout: 20000,

    // Mostrar nombre de cada test mientras corre (verbose en CI, breve en local)
    verbose: true,

    // Correr los archivos de test en serie, no en paralelo.
    // Todos comparten la misma DB de desarrollo — paralelismo causaría
    // condiciones de carrera entre tests que crean/eliminan datos.
    maxWorkers: 1,

    // Variables de entorno para los tests
    testEnvironmentOptions: {},

    // No mostrar console.log de la app durante tests (reduce ruido)
    // Para ver logs en debug: npx jest --verbose 2>&1
    silent: false,

    // Cobertura de código (ejecutar con: npm run test:coverage)
    collectCoverageFrom: [
        'src/backend/services/**/*.js',
        'src/backend/repositories/**/*.js',
        'src/backend/controllers/**/*.js',
        '!src/backend/**/*.test.js',
    ],
    coverageDirectory: 'coverage',
    coverageReporters: ['text', 'lcov', 'html'],
    coverageThreshold: {
        global: {
            branches:   30,
            functions:  40,
            lines:      40,
            statements: 40,
        },
    },
};

// Pruebas de extremo a extremo del Sistema Electoral Escolar (usa Microsoft Edge instalado en Windows).
// Uso: npm test
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
    testDir: 'tests',
    timeout: 90000,
    workers: 3,
    reporter: 'list',
    use: {
        baseURL: 'http://localhost:8181',
        channel: process.env.PW_CHANNEL || 'msedge',
        acceptDownloads: true,
        viewport: { width: 1280, height: 900 },
        locale: 'es-PE'
    },
    webServer: {
        command: 'node tools/servidor.js 8181',
        url: 'http://localhost:8181/sistema-electoral/index.html',
        reuseExistingServer: true
    }
});

// Verifica los frenos del despliegue con Docker/ss simulados; no usa contenedores.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const bash = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : '/bin/bash';

function run({ busy = false, own = false, foreignVolume = false } = {}) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agroparamo-deploy-'));
    fs.mkdirSync(path.join(root, 'deploy/agroparamo'), { recursive: true });
    fs.copyFileSync(path.join(__dirname, '../deploy/agroparamo/desplegar.sh'), path.join(root, 'deploy/agroparamo/desplegar.sh'));
    fs.writeFileSync(path.join(root, '.env.agroparamo'), '# fixture sin credenciales\n');
    const result = spawnSync(bash, ['-c', `
docker() {
    if [[ "$1 $2" == 'compose version' ]]; then return 0; fi
    if [[ "$1 $2" == 'volume inspect' ]]; then
        if [[ "$MOCK_FOREIGN" == 1 ]]; then echo 'otro-proyecto'; return 0; fi
        return 1
    fi
    if [[ "$*" == *' ps --status running -q app' ]]; then
        if [[ "$MOCK_OWN" == 1 ]]; then echo 'nuestro-app'; fi
        return 0
    fi
    if [[ "$*" == *' up '* ]]; then printf '%s\\n' "$*" >> deployment-invocations.log; fi
    return 0
}
ss() { if [[ "$MOCK_BUSY" == 1 ]]; then echo 'LISTEN 127.0.0.1:3018'; fi; }
curl() { echo '{"status":"ok"}'; }
export -f docker ss curl
bash deploy/agroparamo/desplegar.sh
`], { cwd: root, encoding: 'utf8', env: { ...process.env,
        MOCK_BUSY: busy ? '1' : '0', MOCK_OWN: own ? '1' : '0', MOCK_FOREIGN: foreignVolume ? '1' : '0' } });
    const log = path.join(root, 'deployment-invocations.log');
    return { ...result, invoked: fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '' };
}

test('un puerto ocupado por otro servicio impide arrancar contenedores', () => {
    const result = run({ busy: true });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout, /puerto 3018 está ocupado/);
    assert.equal(result.invoked, '');
});
test('un volumen ajeno impide arrancar contenedores', () => {
    const result = run({ foreignVolume: true });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout, /no pertenece al proyecto/);
    assert.equal(result.invoked, '');
});
test('un puerto libre despliega exclusivamente el proyecto agroparamo', () => {
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.invoked, /-p agroparamo -f docker-compose.agroparamo.yml up -d --build --wait/);
});
test('permite actualizar la aplicación propia que ya ocupa el puerto', () => {
    const result = run({ busy: true, own: true });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.invoked, / up /);
});

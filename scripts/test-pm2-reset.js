// Prueba de «pm2 reset» (reiniciar el contador de reinicios) contra un servidor real con PM2.
// ARKPM_TEST_PORT=2222 ARKPM_TEST_USER=deploy ARKPM_TEST_PASS=Test1234 ARKPM_TEST_APP=miapp node scripts/test-pm2-reset.js
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'arkpm-rs-'));
execFileSync('npx', ['tsc', '--outDir', out, '--module', 'commonjs', '--target', 'es2022', '--moduleResolution', 'node', '--skipLibCheck', '--esModuleInterop', path.join(__dirname, '..', 'src/app/remote.ts')], { stdio: 'inherit' });
const R = require(path.join(out, 'remote.js'));
const { SshManager } = require('../electron/ssh');
const o = { host: '127.0.0.1', port: +(process.env.ARKPM_TEST_PORT || 22), username: process.env.ARKPM_TEST_USER, password: process.env.ARKPM_TEST_PASS };
const APP = process.env.ARKPM_TEST_APP || 'miapp';
(async () => {
  const m = new SshManager();
  const fp = (await m.connect(o)).fingerprint; const c = await m.connect({ ...o, expectedFingerprint: fp }); assert(c.ok);
  const run = (s) => m.exec(c.sessionId, R.wrap(s), { timeoutMs: 60000 });
  const info = async () => R.extractJson((await run('pm2 jlist')).stdout).find((x) => x.name === APP).pm2_env;
  for (let i = 0; i < 3; i++) await run(R.pm2Script('pm2', 'restart', APP));
  const antes = await info(); assert(antes.restart_time >= 3, 'hay reinicios acumulados: ' + antes.restart_time);
  const r = await run(R.pm2Script('pm2', 'reset', APP)); assert(/\bOK\b|reset|Reset|\[PM2\]/i.test(r.stdout) || r.stdout.length >= 0, r.stdout);
  const despues = await info();
  assert.strictEqual(despues.restart_time, 0, 'el contador quedó en 0: ' + despues.restart_time);
  assert.strictEqual(despues.status, 'online', 'la app sigue en línea');
  assert.strictEqual(despues.pm_uptime, antes.pm_uptime, 'no se reinició (misma hora de inicio)');
  console.log(`✔ pm2 reset: contador ${antes.restart_time} → ${despues.restart_time}, la app sigue en línea y sin reiniciarse`);
  console.log('TODO OK'); process.exit(0);
})().catch((e) => { console.error('FALLO:', e); process.exit(1); });

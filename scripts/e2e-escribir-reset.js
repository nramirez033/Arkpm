// Escritura con clic y teclado REALES en los formularios + botón para reiniciar el contador de reinicios.
// xvfb-run -a node_modules/.bin/electron --no-sandbox --disable-gpu scripts/e2e-escribir-reset.js
const { app, dialog, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
const OUT = process.env.ARKPM_E2E_OUT || '/tmp/arkpm-shots6';
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: ['/tmp'] });
if (process.env.ARKPM_START_HIDDEN) { fs.mkdirSync(path.join(__dirname, '..', 'data'), { recursive: true }); fs.writeFileSync(path.join(__dirname, '..', 'data', 'desktop.json'), JSON.stringify({ startHidden: true })); }
require('../electron/main.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
app.whenReady().then(async () => {
  await sleep(1200);
  const win = BrowserWindow.getAllWindows()[0];
  if (process.env.ARKPM_START_HIDDEN) {
    const ok = !win.isVisible();
    console.log(ok ? '✔ «iniciar en segundo plano»: la ventana no se muestra al abrir' : '✖ la ventana se mostró');
    app.exit(ok ? 0 : 1); return;
  }
  win.setMinimumSize(300, 300); win.setSize(1280, 800); await sleep(400);
  const safe = async (code) => { const r = await win.webContents.executeJavaScript(`(() => { try { return (${code}); } catch (e) { return 'ERR:' + e.message; } })()`); if (typeof r === 'string' && r.startsWith('ERR:')) throw new Error(r.slice(4)); return r; };
  const text = () => win.webContents.executeJavaScript('document.body.innerText');
  const click = (t, ctx = '') => safe(`(() => { const root = ${ctx ? `document.querySelector(${JSON.stringify(ctx)})` : 'document'}; const els = [...root.querySelectorAll('button, .item, .seg button, .tabs button, .bottom button, .row-e')].filter(e => e.offsetParent !== null && e.textContent.trim().includes(${JSON.stringify(t)})); if (!els.length) throw new Error('no se encontró: ' + ${JSON.stringify(t)}); els[0].click(); return true; })()`);
  const type = (sel, v) => safe(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('sin campo ' + ${JSON.stringify(sel)}); el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  const expect = async (frag, what) => { for (let i = 0; i < 60; i++) { if ((await text()).includes(frag)) { console.log('✔', what); return; } await sleep(250); } failures.push(what); console.log('✖', what, '— no apareció:', frag); };
  const check = (cond, what) => { if (cond) console.log('✔', what); else { failures.push(what); console.log('✖', what); } };
  const shot = async (n) => { await sleep(300); fs.writeFileSync(path.join(OUT, n + '.png'), (await win.webContents.capturePage()).toPNG()); };
  const step = async (name, fn) => { try { await fn(); } catch (e) { failures.push(name + ': ' + e.message); console.log('✖', name, e.message); await shot('error-' + name); } };
  const addServer = async (name, user) => {
    await safe(`document.querySelector('button[aria-label="Agregar servidor"]').click()`); await sleep(300);
    await type('.modal input[placeholder="Producción, VPS cliente…"]', name); await type('.modal input[placeholder="203.0.113.10"]', '127.0.0.1');
    await type('.modal input[type=number]', process.env.ARKPM_TEST_PORT || '2222'); await type('.modal input[placeholder="ubuntu"]', user);
    await safe(`(() => { const c = document.querySelector('.modal input[type=checkbox]'); if (c.checked) c.click(); })()`);
    await click('Guardar', '.modal'); await expect(name, 'servidor «' + name + '» guardado');
  };
  const connect = async (name) => {
    await click(name, '.srv, app-server-list');
    for (let i = 0; i < 80; i++) {   // primero puede aparecer la huella del servidor y después la contraseña
      const t = await text();
      if (t.includes('Verificar servidor')) { await click('Confiar y conectar'); await sleep(300); continue; }
      if (t.includes('Contraseña de')) break;
      await sleep(250);
    }
    await expect('Contraseña de', 'pide contraseña'); await type('.modal input[type=password]', process.env.ARKPM_TEST_PASS || 'Test1234'); await click('Conectar', '.modal');
    await expect('Sistema y hardware', 'conectado');
  };


  const realClick = async (sel) => { const r = await safe(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error('sin ' + ${JSON.stringify(sel)}); const b = e.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + Math.min(b.height / 2, 20)) }; })()`);
    for (const t of ['mouseMove', 'mouseDown', 'mouseUp']) win.webContents.sendInputEvent({ type: t, x: r.x, y: r.y, button: 'left', clickCount: 1 }); await sleep(150); return r; };
  const realType = async (txt) => { for (const ch of txt) { win.webContents.sendInputEvent({ type: 'keyDown', keyCode: ch }); win.webContents.sendInputEvent({ type: 'char', keyCode: ch }); win.webContents.sendInputEvent({ type: 'keyUp', keyCode: ch }); await sleep(15); } await sleep(150); };
  const val = (sel) => safe(`document.querySelector(${JSON.stringify(sel)}).value`);
  await step('preparar', async () => { await addServer('Servidor A', 'deploy'); await connect('Servidor A'); });

  await step('escribir-servicio-nuevo', async () => {
    await safe(`document.querySelector('button[aria-label="Agregar app"]').click()`); await expect('Crear servicio nuevo', 'modal de agregar app'); await click('Crear servicio nuevo', '.modal');
    for (const [sel, nombre] of [['.modal input[placeholder="mi-api"]', 'Nombre del servicio'], ['.modal input[placeholder="server.js"]', 'Archivo a ejecutar'], ['.modal input[placeholder="/home/usuario/mi-api"]', 'Carpeta de trabajo'], ['.modal input[placeholder="--port 3000"]', 'Argumentos']]) {
      await realClick(sel);
      const foco = await safe(`document.activeElement === document.querySelector(${JSON.stringify(sel)})`);
      await realType('abc'); const v = await val(sel);
      check(foco && v.endsWith('abc'), `se puede escribir en «${nombre}» con clic y teclado reales (foco ${foco}, valor ${JSON.stringify(v)})`);
    }
    await safe(`document.querySelector('.modal details summary').click()`); await sleep(300);
    await realClick('.modal textarea'); await realType('PORT=1'); check((await val('.modal textarea')).includes('PORT=1'), 'se puede escribir en las variables de entorno');
    await shot('01-servicio-nuevo');
    // el fondo sigue cerrando el modal si se hace clic FUERA
    win.webContents.sendInputEvent({ type: 'mouseDown', x: 1270, y: 780, button: 'left', clickCount: 1 }); win.webContents.sendInputEvent({ type: 'mouseUp', x: 1270, y: 780, button: 'left', clickCount: 1 }); await sleep(400);
    check(!(await text()).includes('Nombre del servicio'), 'un clic en el fondo cierra el modal');
  });

  await step('contador-de-reinicios', async () => {
    await safe(`document.querySelector('button[aria-label="Agregar app"]').click()`); await expect('Ya está en PM2', 'modal'); await click('Ya está en PM2', '.modal'); await expect('miapp', 'miapp en la lista'); await click('miapp', '.modal'); await expect('Tiempo activa', 'detalle de la app');
    const reinicios = () => safe(`(() => { const c = [...document.querySelectorAll('app-status-tab .metrics .card')].find(x => x.textContent.includes('Reinicios')); return parseInt(c.querySelector('.v').textContent, 10); })()`);
    const resetBtn = 'app-status-tab button[aria-label="Reiniciar el contador de reinicios"]';
    for (let i = 0; i < 2; i++) { await safe(`document.querySelector('app-status-tab button[aria-label="Reiniciar"]').click()`); await expect('Reiniciada: miapp', 'reinicio ' + (i + 1)); await sleep(500); await safe(`document.querySelectorAll('.toast').forEach(t => t.remove())`); }
    for (let i = 0; i < 20 && (await reinicios()) < 2; i++) await sleep(400);
    const antes = await reinicios(); check(antes >= 2, 'hay reinicios acumulados: ' + antes);
    check(!(await safe(`document.querySelector(${JSON.stringify(resetBtn)}).disabled`)), 'el botón de reiniciar el contador está activo cuando hay reinicios');
    const uptimeAntes = await safe(`[...document.querySelectorAll('app-status-tab .metrics .card')].find(x => x.textContent.includes('Tiempo activa')).querySelector('.v').textContent`);
    await shot('02-antes');
    await realClick(resetBtn); await expect('Contador de reinicios en 0', 'aviso de contador reiniciado');
    for (let i = 0; i < 25 && (await reinicios()) !== 0; i++) await sleep(300);
    check((await reinicios()) === 0, 'el contador queda en 0');
    check(await safe(`document.querySelector(${JSON.stringify(resetBtn)}).disabled`), 'con el contador en 0 el botón queda desactivado');
    check((await text()).includes('En línea'), 'la app sigue en línea (no se reinició)');
    await shot('03-despues');
    // desde el menú ⋮ también existe
    await safe(`document.querySelector('app-status-tab button[aria-label="Más acciones"]').click()`); await expect('Reiniciar el contador de reinicios', 'opción en el menú de más acciones'); await safe(`document.querySelector('app-dialog-host .modal header button').click()`);
  });
  console.log(failures.length ? '\nFALLOS:\n- ' + failures.join('\n- ') : '\nTODO OK');
  app.exit(failures.length ? 1 : 0);
});

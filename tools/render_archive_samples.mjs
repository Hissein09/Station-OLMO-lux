// Rend les deux séries d'essai de la direction Archive (juin 2026).
// Usage : node tools/render_archive_samples.mjs
// Le serveur local doit tourner sur http://127.0.0.1:8787.
// Les PNG sont déposés dans essais-layout/ : 2 coloris × 3 gabarits × 3 formats.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'essais-layout');
const URL_APP = process.argv[2] || 'http://127.0.0.1:8787/?direction=archive';
const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
fs.mkdirSync(OUT, { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  s.on('error', reject);
});

const PRODUCTS = [
  {
    name: 'city-hoodie-gris-chine-fil-noir',
    state: { collection: 'city', product: 'hoodie', color: 'heather-grey', thread: 'noir', view: 'editor_front' }
  },
  {
    name: 'signature-noir-fil-or',
    state: { collection: 'signature', product: 'tshirt', color: 'sols-noir-profond', thread: 'or', view: 'face' }
  }
];
const TEMPLATES = ['ouverture', 'detail', 'prix'];
const FORMATS = ['post', 'story', 'square'];

const port = await freePort();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'olmo-archive-samples-'));
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--window-size=1440,900', '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-gpu', '--hide-scrollbars', 'about:blank'
], { stdio: 'ignore' });

let wsUrl = null;
for (let i = 0; i < 80; i++) {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/json/version`);
    if (r.ok) { wsUrl = (await r.json()).webSocketDebuggerUrl; break; }
  } catch { /* pas prêt */ }
  await sleep(150);
}
if (!wsUrl) { chrome.kill(); throw new Error('Chrome n’a pas ouvert son port CDP.'); }

const ws = new WebSocket(wsUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let msgId = 0;
const pending = new Map();
ws.onmessage = ev => {
  const msg = JSON.parse(ev.data);
  if (msg.id) {
    const p = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result);
  }
};
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = ++msgId;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});

try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (method, params = {}) => send(method, params, sessionId);

  await S('Page.enable');
  await S('Runtime.enable');
  await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  const evalJs = async (expression, awaitPromise = false) => {
    const r = await S('Runtime.evaluate', { expression, awaitPromise, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) {
      const d = r.exceptionDetails.exception && r.exceptionDetails.exception.description;
      throw new Error('JS: ' + (d || r.exceptionDetails.text));
    }
    return r.result.value;
  };
  const waitFor = async (expr, timeout = 15000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      try { if (await evalJs(expr)) return true; } catch { /* contexte pas prêt */ }
      await sleep(100);
    }
    return false;
  };

  await S('Page.navigate', { url: URL_APP });
  await waitFor(`typeof state !== 'undefined' && !!CONTRACT && state.rendered === true`);
  await sleep(500);
  const mode = await evalJs(`({ archive: ARCHIVE_MODE, title: document.title })`);
  if (!mode.archive) throw new Error('La direction Archive n’est pas active : ' + URL_APP);

  const report = { url: URL_APP, mode, renders: [] };
  for (const product of PRODUCTS) {
    for (const template of TEMPLATES) {
      for (const format of FORMATS) {
        const partial = {
          ...product.state,
          template,
          format,
          copyMode: template === 'prix' ? 'custom' : 'auto',
          copy: ''
        };
        const info = await evalJs(`(async()=>{
          Object.assign(state, ${JSON.stringify(partial)});
          if (state.copyMode === 'auto') state.copy = '';
          updateUi();
          await new Promise((resolve, reject) => {
            const t0 = Date.now();
            const t = setInterval(() => {
              if (state.rendered || Date.now() - t0 > 7000) { clearInterval(t); resolve(); }
            }, 20);
          });
          await new Promise(r => setTimeout(r, 120));
          return {
            collection: state.collection, product: state.product, color: state.color, thread: state.thread,
            template: state.template, format: state.format, view: state.view,
            copy: state.copy, mention: resolveSource() ? resolveSource().mention : null,
            rendered: state.rendered, fails: state.fails, warns: state.warns,
            status: document.getElementById('pf-status').textContent,
            canvas: els.canvas.width + 'x' + els.canvas.height,
            stageError: els.stageError.hidden ? null : els.stageError.textContent
          };
        })()`, true);
        const dataUrl = await evalJs(`els.canvas.toDataURL('image/png')`);
        const filename = `${product.name}_${template}_${format}.png`;
        fs.writeFileSync(path.join(OUT, filename), Buffer.from(dataUrl.split(',')[1], 'base64'));
        report.renders.push({ file: filename, ...info });
        console.log(`${filename} · ${info.status} · fails=${info.fails} warns=${info.warns} · ${info.mention}`);
        await sleep(160);
      }
    }
  }
  fs.writeFileSync(path.join(OUT, 'sample-report.json'), JSON.stringify(report, null, 2));
  console.log('TERMINÉ', report.renders.length, 'rendus →', OUT);
} finally {
  try { ws.close(); } catch {}
  try { chrome.kill(); } catch {}
}

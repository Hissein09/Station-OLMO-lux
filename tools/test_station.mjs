// Test de la Station OLMO lux dans un Chrome headless, via CDP, sans dépendance npm.
// Usage : node tools/test_station.mjs [url]   (serveur attendu sur http://127.0.0.1:8787)

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL_APP = process.argv[2] || 'http://127.0.0.1:8787/';
const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT = path.join(ROOT, 'shots');
const DL_ROOT = path.join(OUT, 'downloads');
const DL = path.join(DL_ROOT, String(Date.now()));
fs.mkdirSync(DL, { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  s.on('error', reject);
});

const port = await freePort();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'olmo-station-chrome-'));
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
const events = [];
ws.onmessage = ev => {
  const msg = JSON.parse(ev.data);
  if (msg.id) {
    const p = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result);
  } else {
    events.push(msg);
  }
};
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = ++msgId;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});

try {
  // Nouvel onglet + session attachée
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (method, params = {}) => send(method, params, sessionId);

  await S('Page.enable');
  await S('Runtime.enable');
  await S('Log.enable');
  await S('Network.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  try { await S('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true }); }
  catch { await S('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL }); }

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
  const shot = async (name, full = false) => {
    let params = { format: 'png' };
    if (full) {
      const lm = await S('Page.getLayoutMetrics');
      const cs = lm.cssContentSize || lm.contentSize;
      params = { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: Math.ceil(cs.width), height: Math.ceil(cs.height), scale: 1 } };
    }
    const { data } = await S('Page.captureScreenshot', params);
    const file = path.join(OUT, name);
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    return file;
  };
  const saveCanvas = async (name) => {
    const dataUrl = await evalJs(`els.canvas.toDataURL('image/png')`);
    const file = path.join(OUT, name);
    fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
    return file;
  };
  const setState = async (partial, wait = 550) => {
    const r = await evalJs(`(async()=>{ Object.assign(state, ${JSON.stringify(partial)}); updateUi(); await new Promise(r=>setTimeout(r, ${wait})); return {
      rendered: state.rendered, fails: state.fails, warns: state.warns,
      status: document.getElementById('pf-status').textContent,
      title: document.getElementById('preview-title').textContent,
      meta: document.getElementById('preview-meta').textContent,
      theme: document.body.dataset.theme,
      exportDisabled: document.getElementById('export-btn').disabled,
      canvas: els.canvas.width + 'x' + els.canvas.height
    }; })()`, true);
    return r;
  };

  await S('Page.navigate', { url: URL_APP });
  await waitFor(`typeof state !== 'undefined' && !!CONTRACT && state.rendered === true`);
  await sleep(500);
  const result = { initial: await evalJs(`({ title: document.title, status: document.getElementById('pf-status').textContent, exportDisabled: document.getElementById('export-btn').disabled, canvas: els.canvas.width+'x'+els.canvas.height, theme: document.body.dataset.theme, rules: document.querySelectorAll('#rules li').length, palette: document.querySelectorAll('#palette li').length, bans: document.querySelectorAll('#bans li').length, note: document.getElementById('inventory-note').textContent })`) };
  await shot('01-desktop-initial-full.png', true);
  await shot('01-desktop-initial.png', false);
  await saveCanvas('canvas-01-city-ouverture.png');

  // Couverture : toutes les combinaisons valides × 3 gabarits en post, + story/square sur des cas clés
  result.coverage = await evalJs(`(async()=>{
    const wait = () => new Promise(res => { const t0 = Date.now(); const t = setInterval(() => { if (state.rendered || Date.now()-t0 > 5000) { clearInterval(t); res(); } }, 15); });
    const combos = {};
    for (const e of INVENTORY) combos[[e.product,e.collection,e.color,e.thread].join('|')] = 1;
    let count = 0; const fails = [];
    for (const k of Object.keys(combos)) {
      const [product,collection,color,thread] = k.split('|');
      Object.assign(state, { product, collection, color, thread, view: undefined, format: 'post' });
      for (const tpl of ['ouverture','detail','prix']) {
        state.template = tpl;
        state.copyMode = tpl === 'prix' ? 'custom' : 'auto';
        if (tpl === 'prix') state.copy = '';
        updateUi();
        await wait();
        count++;
        const err = els.stageError.hidden ? null : els.stageError.textContent;
        if (!state.rendered || state.fails > 0 || els.exportBtn.disabled || err) {
          fails.push({ combo: k, tpl, rendered: state.rendered, fails: state.fails, disabled: els.exportBtn.disabled, status: els.pfStatus.textContent, err });
        }
      }
    }
    // formats sur un cas city et un cas nsc
    for (const [collection,color,thread] of [['city','charcoal','or'],['nsc','charcoal','or']]) {
      for (const format of ['story','square']) {
        for (const tpl of ['ouverture','detail','prix']) {
          Object.assign(state, { product: 'hoodie', collection, color, thread, template: tpl, format, view: 'editor_front', copyMode: tpl === 'prix' ? 'custom' : 'auto' });
          updateUi();
          await wait();
          count++;
          const err = els.stageError.hidden ? null : els.stageError.textContent;
          if (!state.rendered || state.fails > 0 || els.exportBtn.disabled || err) fails.push({ collection, color, thread, tpl, format, rendered: state.rendered, fails: state.fails, status: els.pfStatus.textContent, err });
        }
      }
    }
    // Toutes les vues de l’inventaire, une par une, via le vrai bouton de l’interface.
    // Chaque fichier source valide doit être atteignable ; aucune vue ne doit être silencieusement remplacée.
    const viewFails = [];
    for (const entry of INVENTORY) {
      Object.assign(state, { product: entry.product, collection: entry.collection, color: entry.color, thread: entry.thread, view: 'editor_front', template: 'ouverture', format: 'post', copyMode: 'auto' });
      updateUi(); await wait();
      const btn = document.querySelector('#opt-view button[data-value="' + entry.view + '"]');
      if (!btn) { viewFails.push({ entry: entry.id, missingButton: true, rendered: state.rendered }); continue; }
      btn.click();
      await wait();
      count++;
      const resolved = resolveSource();
      if (state.view !== entry.view || !resolved || !resolved.entry || resolved.entry.id !== entry.id || !state.rendered || state.fails > 0 || els.exportBtn.disabled) {
        viewFails.push({ entry: entry.id, expected: entry.view, got: state.view, resolvedId: resolved && resolved.entry ? resolved.entry.id : null, rendered: state.rendered, fails: state.fails, disabled: els.exportBtn.disabled });
      }
    }
    // Visuels Signature en situation (opaques) et détail col : les 3 formats,
    // avec vérification de la mention et de l'avertissement produit par le préflight.
    const sceneFails = [];
    for (const entry of INVENTORY.filter(e => e.collection === 'signature' && (e.scene || e.view === 'editor_neck-inner'))) {
      for (const format of ['post','story','square']) {
        Object.assign(state, { product: entry.product, collection: entry.collection, color: entry.color, thread: entry.thread, view: entry.view, template: 'ouverture', format, copyMode: 'auto' });
        updateUi(); await wait();
        count++;
        const resolved = resolveSource();
        const warnIds = resolved ? computePreflight(resolved).filter(c => c.status !== 'pass').map(c => c.id) : [];
        const mention = resolved ? resolved.mention : '';
        let ok = !!resolved && resolved.entry && resolved.entry.id === entry.id && state.rendered && state.fails === 0 && !els.exportBtn.disabled;
        if (entry.scene) ok = ok && resolved.sourceType === 'scene' && mention.startsWith('Visuel en situation ·') && warnIds.includes('scene') && !warnIds.includes('modele');
        else ok = ok && resolved.sourceType === 'product' && mention.startsWith('Détail du col ·') && !warnIds.includes('scene');
        if (!ok) sceneFails.push({ entry: entry.id, format, sourceType: resolved && resolved.sourceType, mention, warnIds, rendered: state.rendered, fails: state.fails, status: els.pfStatus.textContent });
      }
    }
    return { count, fails, viewFails, sceneFails };
  })()`, true);

  // Captures de states clés
  const states = [
    ['02-nsc-ouverture', { product: 'hoodie', collection: 'nsc', color: 'charcoal', thread: 'or', view: 'editor_front', template: 'ouverture', format: 'post', copyMode: 'auto' }],
    ['03-nsc-detail', { product: 'hoodie', collection: 'nsc', color: 'charcoal', thread: 'or', template: 'detail', format: 'post', copyMode: 'auto' }],
    ['04-nsc-prix', { product: 'hoodie', collection: 'nsc', color: 'charcoal', thread: 'or', template: 'prix', format: 'post', copyMode: 'custom' }],
    ['05-city-detail-or', { product: 'hoodie', collection: 'city', color: 'charcoal', thread: 'or', template: 'detail', format: 'post', copyMode: 'auto' }],
    ['05b-city-detail-noir', { product: 'hoodie', collection: 'city', color: 'heather-grey', thread: 'noir', template: 'detail', format: 'post', copyMode: 'auto' }],
    ['06-city-prix-blanc', { product: 'hoodie', collection: 'city', color: 'arctic-white', thread: 'noir', template: 'prix', format: 'post', copyMode: 'custom' }],
    ['07-city-ouverture-story', { product: 'hoodie', collection: 'city', color: 'heather-grey', thread: 'noir', view: 'editor_front', template: 'ouverture', format: 'story', copyMode: 'auto' }],
    ['08-nsc-detail-square', { product: 'hoodie', collection: 'nsc', color: 'charcoal', thread: 'or', template: 'detail', format: 'square', copyMode: 'auto' }],
    ['09-nsc-porte', { product: 'hoodie', collection: 'nsc', color: 'charcoal', thread: 'or', view: 'premium_model_female_woman1_front', template: 'ouverture', format: 'post', copyMode: 'auto' }],
    ['10-city-copie-longue', { product: 'hoodie', collection: 'city', color: 'heather-grey', thread: 'noir', view: 'editor_front', template: 'ouverture', format: 'post', copyMode: 'custom', copy: 'Un titre beaucoup trop long pour le contrat' }],
    ['14-signature-gildan-editorial', { product: 'tshirt', collection: 'signature', color: 'gildan-blanc', thread: 'noir', view: 'editor1_front', template: 'ouverture', format: 'post', copyMode: 'auto' }],
    ['15-signature-gildan-flatlay', { product: 'tshirt', collection: 'signature', color: 'gildan-blanc', thread: 'noir', view: 'new_flatlay_front', template: 'ouverture', format: 'post', copyMode: 'auto' }],
    ['16-signature-sols-noir-face', { product: 'tshirt', collection: 'signature', color: 'sols-noir-profond', thread: 'or', view: 'face', template: 'ouverture', format: 'post', copyMode: 'auto' }],
    ['17-signature-detail-or', { product: 'tshirt', collection: 'signature', color: 'sols-noir-profond', thread: 'or', template: 'detail', format: 'post', copyMode: 'auto' }],
    ['18-signature-detail-noir', { product: 'tshirt', collection: 'signature', color: 'sols-off-white', thread: 'noir', template: 'detail', format: 'post', copyMode: 'auto' }],
    ['19-signature-prix', { product: 'tshirt', collection: 'signature', color: 'gildan-blanc', thread: 'noir', template: 'prix', format: 'post', copyMode: 'custom' }],
    ['20-signature-scene-story', { product: 'tshirt', collection: 'signature', color: 'gildan-blanc', thread: 'noir', view: 'person2_male_front', template: 'ouverture', format: 'story', copyMode: 'auto' }],
    ['21-signature-scene-square', { product: 'tshirt', collection: 'signature', color: 'gildan-blanc', thread: 'noir', view: 'person2_female_front', template: 'ouverture', format: 'square', copyMode: 'auto' }],
    ['22-signature-sols-porte', { product: 'tshirt', collection: 'signature', color: 'sols-bleu-marine', thread: 'or', view: 'person1_front', template: 'ouverture', format: 'post', copyMode: 'auto' }],
    ['23-signature-prix-story', { product: 'tshirt', collection: 'signature', color: 'sols-vert-printemps', thread: 'noir', template: 'prix', format: 'story', copyMode: 'custom' }],
    ['25-signature-beige-col', { product: 'tshirt', collection: 'signature', color: 'sols-beige-fonce', thread: 'noir', view: 'editor_neck-inner', template: 'ouverture', format: 'post', copyMode: 'auto' }],
    ['26-signature-vert-empire', { product: 'tshirt', collection: 'signature', color: 'sols-vert-empire', thread: 'or', view: 'face', template: 'ouverture', format: 'post', copyMode: 'auto' }],
    ['27-signature-scene-square-female-1', { product: 'tshirt', collection: 'signature', color: 'gildan-blanc', thread: 'noir', view: 'person1_female_front', template: 'ouverture', format: 'square', copyMode: 'auto' }],
    ['28-signature-scene-square-female-2', { product: 'tshirt', collection: 'signature', color: 'gildan-blanc', thread: 'noir', view: 'person2_female_front', template: 'ouverture', format: 'square', copyMode: 'auto' }],
    ['29-signature-scene-square-male', { product: 'tshirt', collection: 'signature', color: 'gildan-blanc', thread: 'noir', view: 'person2_male_front', template: 'ouverture', format: 'square', copyMode: 'auto' }],
    ['30-signature-scene-square-editor', { product: 'tshirt', collection: 'signature', color: 'gildan-blanc', thread: 'noir', view: 'editor1_front', template: 'ouverture', format: 'square', copyMode: 'auto' }],
    ['31-signature-col-square', { product: 'tshirt', collection: 'signature', color: 'sols-beige-fonce', thread: 'noir', view: 'editor_neck-inner', template: 'ouverture', format: 'square', copyMode: 'auto' }]
  ];
  result.states = {};
  for (const [name, partial] of states) {
    const r = await setState(partial);
    result.states[name] = r;
    await shot(name + '-page.png', false);
    if (!['10-city-copie-longue'].includes(name)) await saveCanvas('canvas-' + name + '.png');
  }
  // Copie : termes interdits, ancien slogan, photo, délai, emoji, jeton trop long
  result.copyChecks = await evalJs(`(async()=>{
    const wait = () => new Promise(res => { const t0 = Date.now(); const t = setInterval(() => { if (state.rendered || Date.now() - t0 > 4000) { clearInterval(t); res(); } }, 20); });
    const cases = [
      ["L'art de se vêtir.", 'legacy-slogan'],
      ['L’art de se vêtir.', 'legacy-slogan-curly'],
      ['Une photo du produit.', 'photo'],
      ['Expédié sous 4 à 8 jours.', 'delay'],
      ['Brodé 💛 pour vous.', 'emoji'],
      ['Streetwear brodé.', 'streetwear'],
      ['x'.repeat(80), 'long-token']
    ];
    const out = [];
    Object.assign(state, { product: 'hoodie', collection: 'city', color: 'heather-grey', thread: 'noir', view: 'editor_front', template: 'ouverture', format: 'post' });
    for (const [text, name] of cases) {
      Object.assign(state, { copyMode: 'custom', copy: text });
      updateUi(); await wait();
      out.push({ name, fails: state.fails, status: els.pfStatus.textContent, detail: (document.querySelector('.check--fail .check-detail') || {}).textContent || '', exportDisabled: els.exportBtn.disabled });
    }
    Object.assign(state, { copyMode: 'auto' }); updateUi(); await wait();
    return out;
  })()`, true);

  // Entrée dans le champ Titre : la page ne doit ni se soumettre ni se recharger.
  await setState({ product: 'hoodie', collection: 'city', color: 'heather-grey', thread: 'noir', view: 'editor_front', template: 'ouverture', format: 'post', copyMode: 'custom', copy: 'Titre test entrée' });
  await evalJs(`els.copyInput.focus(); els.copyInput.setSelectionRange(els.copyInput.value.length, els.copyInput.value.length);`);
  await S('Input.insertText', { text: ' bis' });
  await sleep(200);
  await S('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
  await S('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
  await sleep(500);
  result.enterKey = await evalJs(`({ href: location.href, copy: state.copy, input: els.copyInput.value, fails: state.fails })`);

  // Parcours réel Signature : clics sur les vrais boutons de l'interface.
  result.signatureJourney = await evalJs(`(async()=>{
    const wait = () => new Promise(res => { const t0 = Date.now(); const t = setInterval(() => { if (state.rendered || Date.now() - t0 > 5000) { clearInterval(t); res(); } }, 20); });
    const click = async (sel) => { const el = document.querySelector(sel); if (!el) return false; el.click(); await wait(); await new Promise(r => setTimeout(r, 80)); return true; };
    const out = {};
    out.collectionClick = await click('#opt-collection button[data-value="signature"]');
    out.afterCollection = { product: state.product, color: state.color, thread: state.thread, theme: document.body.dataset.theme, productButtons: [...document.querySelectorAll('#opt-product button')].map(b => b.textContent.trim()), productOptions: [...document.querySelectorAll('#opt-product button[data-value]')].map(b => b.dataset.value) };
    out.colorClick = await click('#opt-color button[data-value="sols-noir-profond|or"]');
    out.afterColor = { color: state.color, thread: state.thread, views: [...document.querySelectorAll('#opt-view button')].map(b => b.dataset.value) };
    out.viewClick = await click('#opt-view button[data-value="person1_profile-right"]');
    out.afterView = { view: state.view, title: document.getElementById('preview-title').textContent, status: document.getElementById('pf-status').textContent, warns: state.warns };
    out.templateClick = await click('#opt-template button[data-value="detail"]');
    out.afterDetail = { template: state.template, copy: els.copyInput.value, status: document.getElementById('pf-status').textContent, warns: state.warns };
    out.prixClick = await click('#opt-template button[data-value="prix"]');
    out.afterPrix = { template: state.template, copyNote: els.copyPrix.textContent, status: document.getElementById('pf-status').textContent, canvas: els.canvas.width + 'x' + els.canvas.height };
    out.backToCity = await click('#opt-collection button[data-value="city"]');
    out.afterBack = { product: state.product, color: state.color, thread: state.thread, theme: document.body.dataset.theme, productOptions: [...document.querySelectorAll('#opt-product button[data-value]')].map(b => b.dataset.value) };
    return out;
  })()`, true);
  await setState({ product: 'tshirt', collection: 'signature', color: 'gildan-blanc', thread: 'noir', view: 'new_flatlay_front', template: 'ouverture', format: 'post', copyMode: 'auto' });
  await saveCanvas('canvas-24-signature-gildan-ouverture.png');

  // Focus : activation réelle au clavier (Entrée) d'un coloris puis d'une vue.
  // Le bouton reconstruit par updateUi doit retrouver le focus, sinon le
  // clavier repart en haut de page après chaque choix.
  const pressEnter = async () => {
    await S('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
    await S('Input.dispatchKeyEvent', { type: 'char', key: 'Enter', code: 'Enter', text: '\r', unmodifiedText: '\r', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
    await S('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
    await sleep(450);
  };
  await evalJs(`document.querySelector('#opt-color button[data-value="sols-vert-empire|or"]').focus()`);
  await pressEnter();
  result.focusAfterColor = await evalJs(`({ active: document.activeElement && (document.activeElement.dataset.value || document.activeElement.id || document.activeElement.tagName), color: state.color, thread: state.thread, hasView: !!document.querySelector('#opt-view button[data-value="person2_front"]') })`);
  await evalJs(`document.querySelector('#opt-view button[data-value="person2_front"]').focus()`);
  await pressEnter();
  result.focusAfterView = await evalJs(`({ active: document.activeElement && (document.activeElement.dataset.value || document.activeElement.id || document.activeElement.tagName), view: state.view, rendered: state.rendered })`);

  // état final propre pour l'export
  result.exportState = await setState({ product: 'hoodie', collection: 'city', color: 'heather-grey', thread: 'noir', view: 'editor_front', template: 'ouverture', format: 'post', copyMode: 'auto', copy: '' });
  // Vérifie que les suggestions 2 et 3 s'appliquent bien
  result.suggestions = await evalJs(`(async()=>{
    const out = [];
    for (const i of [1,2]) {
      const btn = document.querySelector('.suggest-btn[data-index="' + i + '"]');
      if (!btn) { out.push({ i, missing: true }); continue; }
      btn.click();
      await new Promise(r=>setTimeout(r, 150));
      out.push({ i, copy: state.copy, input: els.copyInput.value, mode: state.copyMode, fails: state.fails });
    }
    // retour à la suggestion par défaut
    Object.assign(state, { copyMode: 'auto' }); updateUi();
    await new Promise(r=>setTimeout(r, 250));
    return out;
  })()`, true);
  await sleep(400);
  const beforeFiles = new Set(fs.readdirSync(DL));
  await evalJs(`exportPng()`);
  let newFiles = [];
  for (let k = 0; k < 40; k++) {
    await sleep(250);
    newFiles = fs.readdirSync(DL).filter(f => !beforeFiles.has(f) && !f.endsWith('.crdownload'));
    if (newFiles.length) break;
  }
  const pending = fs.readdirSync(DL).filter(f => f.endsWith('.crdownload') && !f.startsWith('downloads.htm'));
  result.export = { newFiles, pending, toast: await evalJs(`document.getElementById('toast').textContent`), journal: await evalJs(`document.querySelectorAll('#journal-list li').length`), journalFirst: await evalJs(`document.querySelector('#journal-list li') ? document.querySelector('#journal-list li').innerText : ''`) };
  if (newFiles.length) {
    const p = path.join(DL, newFiles[0]);
    const stat = fs.statSync(p);
    result.export.fileSize = stat.size;
    result.export.pngMagic = fs.readFileSync(p).subarray(0, 8).toString('hex');
  }

  // Export réel d'une scène Signature : nom de fichier, taille et magie PNG.
  await setState({ product: 'tshirt', collection: 'signature', color: 'gildan-blanc', thread: 'noir', view: 'editor1_front', template: 'ouverture', format: 'post', copyMode: 'auto' });
  const beforeSig = new Set(fs.readdirSync(DL));
  await evalJs(`exportPng()`);
  let sigFiles = [];
  for (let k = 0; k < 40; k++) {
    await sleep(250);
    sigFiles = fs.readdirSync(DL).filter(f => !beforeSig.has(f) && !f.endsWith('.crdownload'));
    if (sigFiles.length) break;
  }
  result.exportSignature = { newFiles: sigFiles, expected: 'olmo-lux_signature_ouverture_tshirt_gildan-blanc_noir_editorial_post.png', journal: await evalJs(`document.querySelectorAll('#journal-list li').length`) };
  if (sigFiles.length) {
    const p = path.join(DL, sigFiles[0]);
    result.exportSignature.fileSize = fs.statSync(p).size;
    result.exportSignature.pngMagic = fs.readFileSync(p).subarray(0, 8).toString('hex');
  }

  // Journal + preflight visibles (full page)
  await shot('11-desktop-full-after.png', true);

  // Responsive : largeurs, débordement, captures
  result.responsive = {};
  for (const [w, h] of [[1440, 900], [1024, 768], [768, 1024], [390, 844], [320, 700]]) {
    await S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
    await sleep(350);
    const info = await evalJs(`({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, scrollH: document.documentElement.scrollHeight, clipped: [...document.querySelectorAll('button, input, .contract-summary')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1); }).map(el => (el.id || el.textContent || el.className).trim().slice(0, 40)) })`);
    result.responsive[w + 'x' + h] = info;
    if (w === 1024 || w === 768 || w === 390 || w === 320) await shot(`12-responsive-${w}x${h}-full.png`, true);
  }
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await S('Page.reload');
  await waitFor(`typeof state !== 'undefined' && !!CONTRACT && state.rendered === true`);
  await sleep(400);
  await evalJs(`window.scrollTo(0, 0)`);
  await sleep(150);
  result.mobileReload = await evalJs(`({ detailsOpen: document.querySelector('.contract-details').open, workbenchTop: Math.round(document.querySelector('.workbench').getBoundingClientRect().top), contractTop: Math.round(document.querySelector('.contract').getBoundingClientRect().top), scrollW: document.documentElement.scrollWidth, innerW: innerWidth })`);
  await setState({ product: 'hoodie', collection: 'nsc', color: 'charcoal', thread: 'or', view: 'editor_front', template: 'ouverture', format: 'post', copyMode: 'auto' });
  await shot('13-mobile-night-full.png', true);
  // Mobile : parcours Signature par vrais clics (collection → vue), sans setState.
  await evalJs(`document.querySelector('#opt-collection button[data-value="signature"]').click()`);
  await waitFor(`state.collection === 'signature' && state.rendered === true`);
  await evalJs(`document.querySelector('#opt-view button[data-value="new_flatlay_front"]').click()`);
  await waitFor(`state.view === 'new_flatlay_front' && state.rendered === true`);
  await sleep(250);
  await shot('13b-mobile-signature-full.png', true);
  result.mobileSignatureOverflow = await evalJs(`({ scrollW: document.documentElement.scrollWidth, innerW: innerWidth, collectionButtons: [...document.querySelectorAll('#opt-collection button')].map(b => Math.round(b.getBoundingClientRect().width)), chips: document.querySelectorAll('#opt-color .chip').length, state: { product: state.product, color: state.color, thread: state.thread, view: state.view } })`);

  // Jetons de couleur officiels : pastille sélectionnée night = or-faint (18 %),
  // survols du CTA dérivés des jetons (color-mix), aucun hex hors charte.
  result.colorAlignment = await evalJs(`(async()=>{
    const wait = () => new Promise(r => setTimeout(r, 350));
    const read = () => {
      const chip = document.querySelector('#opt-color .chip[aria-pressed="true"]');
      const probe = document.createElement('span');
      probe.style.cssText = 'position:absolute;width:1px;height:1px;background:var(--btn-hover)';
      document.body.appendChild(probe);
      const out = {
        theme: document.body.dataset.theme,
        selectedChipBg: chip ? getComputedStyle(chip).backgroundColor : null,
        buttonHoverBg: getComputedStyle(probe).backgroundColor
      };
      probe.remove();
      return out;
    };
    const city = read();
    Object.assign(state, { product: 'hoodie', collection: 'nsc', color: 'charcoal', thread: 'or', view: 'editor_front', template: 'ouverture', format: 'post', copyMode: 'auto' });
    updateUi(); await wait();
    const night = read();
    Object.assign(state, { product: 'hoodie', collection: 'city', color: 'heather-grey', thread: 'noir', view: 'editor_front', template: 'ouverture', format: 'post', copyMode: 'auto' });
    updateUi(); await wait();
    return { city, night, colorMixSupported: CSS.supports('background', 'color-mix(in srgb, #000, #fff)') };
  })()`, true);

  // Erreurs console / page
  result.consoleErrors = events.filter(e =>
    (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') ||
    (e.method === 'Runtime.exceptionThrown') ||
    (e.method === 'Log.entryAdded' && e.params.entry.level === 'error')
  ).map(e => e.method === 'Log.entryAdded' ? e.params.entry.text : (e.params.exceptionDetails ? e.params.exceptionDetails.text : e.params.args.map(a => a.value || a.description).join(' '))).slice(0, 20);

  console.log(JSON.stringify(result, null, 2));
} catch (err) {
  console.error('TEST ERROR', err);
  process.exitCode = 1;
} finally {
  try { ws.close(); } catch { /* rien */ }
  try { chrome.kill(); } catch { /* rien */ }
  await sleep(400);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* profil temporaire */ }
  try { fs.rmSync(DL_ROOT, { recursive: true, force: true }); } catch { /* téléchargements de test */ }
}

'use strict';

/* Station OLMO lux — moteur de la station
   Rendu : canvas 2D, une seule source pour l’aperçu et l’export PNG.
   Contenu : contract.json (contrat de marque) + assets/data.js (inventaire Gelato). */

const FORMATS = {
  post:   { id: 'post',   short: 'Post 4:5',  label: 'Post 4:5',   w: 1080, h: 1350, tag: 'post' },
  story:  { id: 'story',  short: 'Story 9:16', label: 'Story 9:16', w: 1080, h: 1920, tag: 'story' },
  square: { id: 'square', short: 'Carré 1:1', label: 'Carré 1:1',  w: 1080, h: 1080, tag: 'square' }
};

const TEMPLATES = [
  { id: 'ouverture', label: 'Ouverture', sub: 'Le vêtement' },
  { id: 'detail',    label: 'Détail',    sub: 'La broderie' },
  { id: 'prix',      label: 'Prix',      sub: 'La carte' }
];

const PRODUCTS = [
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'sweat',  label: 'Sweat' },
  { id: 'tshirt', label: 'T-shirt Signature' }
];

const COLLECTIONS = [
  { id: 'city', label: 'City Club',        sub: 'Lumière du jour' },
  { id: 'nsc',  label: 'Night Shift Club', sub: 'La nuit' },
  { id: 'signature', label: 'Signature',   sub: 'La permanence' }
];

const ARCHIVE_MODE = new URLSearchParams(window.location.search).get('direction') === 'archive';
const ARCHIVE_INDEX = { ouverture: '01 / 03', detail: '02 / 03', prix: '03 / 03' };

const THREADS = { or: 'fil or', noir: 'fil noir' };

// Libellés coloris tels qu’affichés sur les fiches produit du site. Ils servent
// aux mentions de la direction Archive ; le reste de la Station garde ses libellés.
const SITE_COLOR_LABELS = {
  'arctic-white': 'Blanc',
  'heather-grey': 'Gris chiné',
  'heather-gray': 'Gris chiné',
  'charcoal': 'Charbon',
  'charcoal-heather': 'Bruyère charbon',
  'deep-black': 'Noir',
  'black': 'Noir',
  'oxford-navy': 'Marine Oxford',
  'navy': 'Marine',
  'gildan-blanc': 'Blanc',
  'sols-vert-empire': 'Vert forêt',
  'sols-off-white': 'Blanc cassé',
  'sols-noir-profond': 'Noir',
  'sols-bleu-marine': 'Marine',
  'sols-beige-fonce': 'Beige foncé',
  'sols-vert-printemps': 'Vert printemps'
};

function siteColorLabelFor(entry) {
  return SITE_COLOR_LABELS[entry.color] || entry.colorLabel;
}

const SWATCH = {
  'arctic-white': '#ecebe4',
  'heather-grey': '#9a9a98',
  'heather-gray': '#9a9a98',
  'charcoal': '#4b4c4c',
  'charcoal-heather': '#5d5954',
  'deep-black': '#181818',
  'black': '#111111',
  'oxford-navy': '#26324b',
  'navy': '#1f2a44',
  'gildan-blanc': '#f4f4f1',
  'sols-vert-empire': '#1f3a2e',
  'sols-off-white': '#e7e2d6',
  'sols-noir-profond': '#171717',
  'sols-bleu-marine': '#1c2438',
  'sols-beige-fonce': '#a98557',
  'sols-vert-printemps': '#3f8f4f'
};

const COLOR_RANK = {
  'arctic-white': 0, 'heather-grey': 1, 'heather-gray': 1,
  'charcoal': 2, 'deep-black': 3, 'black': 3,
  'charcoal-heather': 4, 'oxford-navy': 5, 'navy': 5,
  'gildan-blanc': 0, 'sols-vert-empire': 1, 'sols-off-white': 2,
  'sols-noir-profond': 3, 'sols-bleu-marine': 4, 'sols-beige-fonce': 5,
  'sols-vert-printemps': 6
};

const VIEW_ORDER = [
  'editor_front',
  'face',
  'new_flatlay_front',
  'editor1_front',
  'editor_neck-inner',
  'editor_wrist-left-embroidery',
  'premium_model_female_woman1_front',
  'premium_model_male_man1_front',
  'new_premium_model_editorial-2',
  'premium_model_male_man2_front',
  'new_premium_model_male_man2_front',
  'person2_front',
  'person2_female_front',
  'person2_male_front',
  'person1_front',
  'person1_female_front',
  'person1_profile-left',
  'person1_profile-right'
];

// La collection Signature n'a pas de thème propre dans la charte de juillet 2026 :
// elle suit le thème city (clair, accent terra), sans couleur hors système.
const SIGNATURE_PRODUCT_VIEWS = new Set(['face', 'new_flatlay_front', 'editor1_front', 'editor_neck-inner']);

let DATA = null;
let CONTRACT = null;
let INVENTORY = [];
let fontsReady = Promise.resolve();

const state = {
  collection: 'city',
  product: 'hoodie',
  color: 'heather-grey',
  thread: 'noir',
  view: 'editor_front',
  template: 'ouverture',
  format: 'post',
  copy: '',
  copyMode: 'auto',
  rendered: false,
  fails: 0,
  warns: 0,
  exporting: false
};

const VIEW_LABEL_OVERRIDE = {
  'premium_model_male_man1_front': 'Porté · homme 1',
  'new_premium_model_male_man2_front': 'Porté · homme 2',
  'face': 'Devant',
  'new_flatlay_front': 'À plat',
  'editor1_front': 'Éditorial',
  'editor_neck-inner': 'Détail col',
  'person1_female_front': 'Porté · femme 1',
  'person2_female_front': 'Porté · femme 2',
  'person2_male_front': 'Porté · homme',
  'person1_front': 'Porté · homme',
  'person2_front': 'Porté · femme',
  'person1_profile-left': 'Porté · profil gauche',
  'person1_profile-right': 'Porté · profil droit'
};

const els = {};
const imgCache = new Map();
let renderToken = 0;
const measureCanvas = document.createElement('canvas');
const measureCtx = measureCanvas.getContext('2d');
let storageOk = true;
let journalMemory = [];

/* ---------- Petits utilitaires ---------- */

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function countWords(s) {
  const t = String(s || '').trim();
  return t ? t.replace(/\s+/g, ' ').split(' ').filter(Boolean).length : 0;
}

function productLabel() { return (PRODUCTS.find(p => p.id === state.product) || PRODUCTS[0]).label; }
function collectionLabel() { return (COLLECTIONS.find(c => c.id === state.collection) || COLLECTIONS[0]).label; }
function templateLabel() { return (TEMPLATES.find(t => t.id === state.template) || TEMPLATES[0]).label; }
function isSignature() { return state.collection === 'signature'; }
function isLightCollection() { return state.collection !== 'nsc'; }
function productOptions() {
  return state.collection === 'signature'
    ? PRODUCTS.filter(p => p.id === 'tshirt')
    : PRODUCTS.filter(p => p.id !== 'tshirt');
}
function viewKeyFor(entry) {
  return entry.view;
}
function pickFrontEntry(entries) {
  if (state.collection === 'signature') {
    return entries.find(e => e.view === 'face' && !e.scene)
      || entries.find(e => e.view === 'new_flatlay_front' && !e.scene)
      || entries.find(e => !e.scene)
      || entries[0];
  }
  return entries.find(e => e.view === 'editor_front' && !e.scene)
    || entries.find(e => !e.scene)
    || entries[0];
}
function sourceTypeFor(entry) {
  // Une photo opaque de mise en situation (y compris avec personne) est un
  // « visuel en situation » : mention dédiée et avertissement scene.
  if (entry.scene) return 'scene';
  if (['editor_front', 'face', 'new_flatlay_front', 'editor_neck-inner'].includes(entry.view)) return 'product';
  if (entry.view === 'editor_wrist-left-embroidery') return 'wrist';
  if (entry.person || entry.isModel) return 'porte';
  return 'product';
}
function viewLabelFor(view) {
  const e = INVENTORY.find(x => x.view === view);
  return e ? labelForViewEntry(e) : '';
}

function labelForViewEntry(e) {
  return VIEW_LABEL_OVERRIDE[e.view] || e.viewLabel;
}

function loadImage(src) {
  if (!imgCache.has(src)) {
    const p = new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Image introuvable : ' + src));
      img.src = src;
    });
    imgCache.set(src, p);
  }
  return imgCache.get(src);
}

/* ---------- Inventaire & état ---------- */

function entriesFor(product, collection) {
  return INVENTORY.filter(e => e.product === product && e.collection === collection);
}

function colorOptions() {
  const map = new Map();
  entriesFor(state.product, state.collection).forEach(e => {
    const key = e.color + '|' + e.thread;
    if (!map.has(key)) map.set(key, { key, color: e.color, thread: e.thread, colorLabel: e.colorLabel });
  });
  return [...map.values()].sort((a, b) => {
    const d = (COLOR_RANK[a.color] ?? 9) - (COLOR_RANK[b.color] ?? 9);
    if (d) return d;
    return a.thread === b.thread ? 0 : (a.thread === 'noir' ? -1 : 1);
  });
}

function viewOptions() {
  const order = v => { const i = VIEW_ORDER.indexOf(v); return i < 0 ? 99 : i; };
  const entries = entriesFor(state.product, state.collection)
    .filter(e => e.color === state.color && e.thread === state.thread)
    .sort((a, b) => order(a.view) - order(b.view));
  // Chaque vue est un fichier source distinct : on dédoublonne par identifiant de vue,
  // jamais par libellé, pour qu’aucun mockup valide ne soit inaccessible.
  const seen = new Set();
  const out = [];
  entries.forEach(e => {
    if (seen.has(e.view)) return;
    seen.add(e.view);
    out.push(e);
  });
  return out;
}

function ensureValidState() {
  const pOpts = productOptions();
  if (!pOpts.some(p => p.id === state.product)) {
    state.product = pOpts[0].id;
    state.color = undefined;
    state.thread = undefined;
    state.view = undefined;
  }
  const colors = colorOptions();
  if (!colors.length) return;
  let current = colors.find(o => o.color === state.color && o.thread === state.thread);
  if (!current) {
    let pref = null;
    if (state.collection === 'signature') {
      pref = colors.find(o => o.color === 'gildan-blanc');
    } else if (state.collection === 'nsc') {
      pref = colors.find(o => o.thread === 'or' && (o.color === 'charcoal' || o.color === 'charcoal-heather'))
        || colors.find(o => o.thread === 'or');
    } else {
      pref = colors.find(o => o.color === 'heather-grey' || o.color === 'heather-gray')
        || colors.find(o => o.color === 'arctic-white');
    }
    current = pref || colors[0];
    state.color = current.color;
    state.thread = current.thread;
    state.view = undefined;
  }
  const views = viewOptions();
  if (!views.length) return;
  if (!views.some(e => e.view === state.view)) {
    const front = views.find(e => e.view === 'editor_front')
      || views.find(e => e.view === 'face' && !e.scene)
      || views.find(e => e.view === 'new_flatlay_front' && !e.scene)
      || views.find(e => !e.scene)
      || views[0];
    state.view = front ? front.view : views[0].view;
  }
}

function suggestions() {
  if (!CONTRACT) return [];
  if (state.template === 'ouverture') return CONTRACT.copy[state.collection] || [];
  if (state.template === 'detail') {
    const t = CONTRACT.copy.detail[`${state.collection}_${state.thread}`];
    return t ? [t] : [];
  }
  return [];
}

function defaultCopy() {
  const s = suggestions();
  return s[0] || '';
}

function resolveSource() {
  if (!CONTRACT) return null;
  const base = entriesFor(state.product, state.collection)
    .filter(e => e.color === state.color && e.thread === state.thread);
  if (!base.length) return null;

  if (state.template === 'detail') {
    const key = `${state.collection}_${state.thread}`;
    const d = DATA && DATA.detail ? DATA.detail[key] : null;
    if (!d) return null;
    return {
      kind: 'detail',
      imgSrc: d.src,
      bbox: d.bbox,
      file: d.file,
      entry: null,
      sourceType: 'detail',
      mention: buildMention({ kind: 'detail', sourceType: 'detail' })
    };
  }

  let entry;
  if (state.template === 'prix') {
    entry = pickFrontEntry(base);
  } else {
    entry = base.find(e => e.view === state.view) || pickFrontEntry(base) || base[0];
  }
  if (!entry) return null;

  const sourceType = sourceTypeFor(entry);
  const kind = state.template === 'prix' ? 'prix' : 'ouverture';
  const resolved = {
    kind,
    imgSrc: entry.src,
    bbox: entry.bbox,
    file: entry.file,
    entry,
    sourceType,
    // Les photos opaques et le détail col (macrophotographie détachée) passent
    // par la composition en bandeau éditorial.
    scene: !!(kind === 'ouverture' && (entry.scene || entry.view === 'editor_neck-inner'))
  };
  resolved.mention = buildMention(resolved);
  return resolved;
}

function keepTogether(text) {
  return String(text).replaceAll(' ', '\u00A0');
}

function buildMention(resolved) {
  if (resolved.kind === 'detail') {
    const key = `detail_${state.collection}_${state.thread}`;
    const raw = CONTRACT.copy.mentions[key] || '';
    return raw
      .replaceAll('poitrine et poignet gauche', 'poitrine\u00A0et\u00A0poignet\u00A0gauche')
      .replaceAll('poitrine gauche', 'poitrine\u00A0gauche');
  }
  const colorLabel = keepTogether(
    resolved.entry
      ? (ARCHIVE_MODE ? siteColorLabelFor(resolved.entry) : resolved.entry.colorLabel)
      : state.color
  );
  const threadLabel = keepTogether(THREADS[state.thread]);
  if (state.collection === 'signature') {
    const key = resolved.entry && resolved.entry.view === 'editor_neck-inner' ? 'signature_col'
      : resolved.sourceType === 'scene' ? 'signature_scene'
        : resolved.sourceType === 'porte' ? 'signature_porte'
          : 'signature';
    const tpl = CONTRACT.copy.mentions[key] || CONTRACT.copy.mentions.signature || '';
    return tpl
      .replaceAll('{color}', colorLabel)
      .replaceAll('{thread}', threadLabel);
  }
  const tpl = CONTRACT.copy.mentions[resolved.sourceType] || CONTRACT.copy.mentions.product;
  return tpl
    .replaceAll('{product}', productLabel().toLowerCase())
    .replaceAll('{collection}', keepTogether(collectionLabel()))
    .replaceAll('{color}', colorLabel)
    .replaceAll('{thread}', threadLabel);
}

/* ---------- Couleurs & contraste ---------- */

function hexLum(hex) {
  const h = String(hex).replace('#', '');
  const v = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const rgb = [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrastRatio(a, b) {
  const la = hexLum(a), lb = hexLum(b);
  const hi = Math.max(la, lb), lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

function ratioFr(n) {
  return (Math.round(n * 10) / 10).toFixed(1).replace('.', ',');
}

/* ---------- Préflight ---------- */

function computePreflight(resolved) {
  const checks = [];
  if (!resolved) {
    checks.push({ id: 'source', status: 'fail', title: 'Source', detail: 'Aucun visuel source pour cette combinaison.' });
    return checks;
  }
  const isDetail = resolved.kind === 'detail';
  const collection = collectionLabel();

  if (isDetail) {
    const lightDetail = state.thread === 'noir' && state.collection !== 'nsc';
    let themeDetail;
    if (lightDetail) {
      themeDetail = state.collection === 'city'
        ? 'City Club · fond clair city, texte noir, accent terra, phénix fil noir.'
        : 'Signature · fond clair city, texte noir, accent terra, phénix fil noir.';
    } else if (state.collection === 'nsc') {
      themeDetail = 'Night Shift Club · fond nuit, texte blanc-cassé, accent or.';
    } else if (state.collection === 'city') {
      themeDetail = 'City Club · fond marine (surface-alt), texte blanc-cassé, accent or.';
    } else {
      themeDetail = 'Signature · fond marine (surface-alt), texte blanc-cassé, accent or, phénix fil or.';
    }
    checks.push({ id: 'theme', status: 'pass', title: 'Collection et thème', detail: themeDetail });
  } else {
    checks.push({
      id: 'theme', status: 'pass', title: 'Collection et thème',
      detail: state.collection === 'nsc'
        ? 'Night Shift Club → thème night, fond sombre, accent or.'
        : state.collection === 'city'
          ? 'City Club → thème city, fond clair, accent terra.'
          : 'Signature → thème city (clair), accent terra, sans couleur hors système.'
    });
  }

  let threadOk = true;
  let threadDetail;
  if (state.collection === 'nsc' && state.thread !== 'or') {
    threadOk = false;
    threadDetail = 'Night Shift Club : fil or exclusivement.';
  } else if (state.collection === 'city' && state.thread === 'or'
    && ['arctic-white', 'heather-grey', 'heather-gray'].includes(state.color)) {
    threadOk = false;
    threadDetail = 'Pas de fil or sur un coloris clair.';
  } else if (state.collection === 'signature') {
    const cl = resolved.entry ? resolved.entry.colorLabel : state.color;
    threadDetail = `${THREADS[state.thread]} sur ${cl} · T-shirt Signature.`;
  } else {
    const cl = resolved.entry ? resolved.entry.colorLabel : state.color;
    threadDetail = `${THREADS[state.thread]} sur ${cl} · ${collection}.`;
  }
  checks.push({ id: 'thread', status: threadOk ? 'pass' : 'fail', title: 'Fil et coloris', detail: threadDetail });

  const darkDetail = isDetail && !(state.thread === 'noir' && state.collection !== 'nsc');
  let ink, accent, mentionColor, bgWorst;
  if (darkDetail) {
    ink = '#f8f8f2'; accent = '#c5a647'; mentionColor = '#a8a8a0';
    bgWorst = state.collection === 'nsc' ? '#141412' : '#0c1b33';
  } else if (state.collection === 'nsc') {
    ink = '#f8f8f2'; accent = '#c5a647'; mentionColor = '#a8a8a0'; bgWorst = '#141412';
  } else {
    ink = '#1d1d1b'; accent = '#963e07'; mentionColor = '#4a4a46'; bgWorst = '#e3e0d5';
  }
  const rInk = contrastRatio(ink, bgWorst);
  const rAcc = contrastRatio(accent, bgWorst);
  const rMen = contrastRatio(mentionColor, bgWorst);
  checks.push({
    id: 'contrast',
    status: (rInk >= 4.5 && rAcc >= 4.5 && rMen >= 4.5) ? 'pass' : 'fail',
    title: 'Contraste de l’encre',
    detail: `Texte ${ratioFr(rInk)}:1 · accent ${ratioFr(rAcc)}:1 · mention ${ratioFr(rMen)}:1 (seuil 4,5:1).`
  });

  if (state.template === 'prix') {
    checks.push({
      id: 'copy', status: 'pass', title: 'Copie',
      detail: state.collection === 'signature'
        ? 'Carte prix verrouillée : T-shirt Signature 41 €, Livraison offerte, Lien en bio.'
        : 'Carte prix verrouillée : Hoodie 69 €, Sweat 59 €, Livraison offerte, Lien en bio.'
    });
    checks.push({
      id: 'price', status: 'pass', title: 'Prix',
      detail: state.collection === 'signature' ? 'Prix unique 41 € · aucun prix barré.' : 'Prix uniques · aucun prix barré.'
    });
  } else {
    const words = countWords(state.copy);
    const low = String(state.copy).toLowerCase();
    const bad = [];
    (CONTRACT.forbidden || []).forEach(t => {
      if (low.includes(String(t).toLowerCase())) bad.push(String(t));
    });
    (CONTRACT.forbiddenPatterns || []).forEach(p => {
      try {
        const m = new RegExp(p, 'iu').exec(state.copy);
        if (m) bad.push(m[0]);
      } catch (e) { /* motif invalide ignoré */ }
    });
    const badUnique = [...new Map(bad.map(t => [String(t).toLowerCase(), String(t)])).values()];
    const titleKind = resolved.kind === 'ouverture' && resolved.scene ? 'ouvertureScene' : resolved.kind;
    const spec = titleSpec(titleKind, state.format);
    const fit = spec ? fitTitle(measureCtx, state.copy, spec) : { fits: true };
    const problems = [];
    if (!words) problems.push('titre vide');
    else {
      if (words > CONTRACT.titleMaxWords) problems.push(`${words} mots sur ${CONTRACT.titleMaxWords} : coupez-le`);
      if (badUnique.length) problems.push(`terme interdit : ${badUnique.slice(0, 3).join(', ')}`);
      if (!fit.fits) problems.push('le titre dépasse la zone de texte de ce format');
    }
    const ok = problems.length === 0;
    let detail = `${words} mot${words > 1 ? 's' : ''} · maximum ${CONTRACT.titleMaxWords}.`;
    if (problems.length) detail += ' ' + problems.join(' · ') + '.';
    checks.push({ id: 'copy', status: ok ? 'pass' : 'fail', title: 'Copie', detail });
  }

  const sourceLabel = isDetail ? 'Fichier de broderie' : 'Fichier Gelato d’origine';
  checks.push({
    id: 'source', status: 'pass', title: 'Source fidèle',
    detail: `${sourceLabel} : ${resolved.file}. Aucune régénération IA.`
  });

  if (resolved.sourceType === 'porte') {
    checks.push({
      id: 'modele', status: 'warn', title: 'Visuel porté',
      detail: 'Mockup Gelato : la broderie affichée est une illustration. Contrôle visuel avant diffusion.'
    });
  }
  if (resolved.sourceType === 'scene') {
    checks.push({
      id: 'scene', status: 'warn', title: 'Visuel en situation',
      detail: 'Photo opaque de mise en situation : la broderie est une illustration de mockup. Contrôle visuel avant diffusion.'
    });
  }
  if (isDetail) {
    checks.push({
      id: 'broderie', status: 'warn', title: 'Détail broderie',
      detail: 'Fichier de broderie du dossier, pas une photo de la pièce. Vérifier la correspondance avec le design en production.'
    });
  }

  const fmt = FORMATS[state.format];
  const fmtDesc = state.format === 'story'
    ? 'Story 9:16 · 250 px libres en haut et en bas.'
    : state.format === 'square'
      ? 'Carré 1:1 · mention dans le cadre.'
      : 'Post 4:5 · format par défaut.';
  checks.push({ id: 'format', status: 'pass', title: 'Format', detail: `${fmtDesc} ${fmt.w} × ${fmt.h} px.` });

  return checks;
}

/* ---------- Rendu canvas : thèmes et outils ---------- */

function themeFor(kind) {
  const light = {
    ink: '#1d1d1b', soft: '#4a4a46', faint: '#6a6a64',
    accent: '#963e07', label: '#963e07', line: 'rgba(29,29,27,0.12)',
    wordmark: '#963e07', lux: '#963e07', mention: '#4a4a46',
    satin: false, bg: 'city'
  };
  const dark = bg => ({
    ink: '#f8f8f2', soft: '#cfcfc6', faint: '#a8a8a0',
    accent: '#c5a647', label: '#c5a647', line: 'rgba(248,248,242,0.12)',
    wordmark: '#c5a647', lux: '#f8f8f2', mention: '#a8a8a0',
    satin: true, bg
  });
  if (kind === 'detail') {
    // Le phénix fil noir ne se détache pas sur le marine : sur City Club et
    // Signature, le fil noir se compose sur le fond clair du thème city.
    if (state.thread === 'noir' && state.collection !== 'nsc') return { ...light };
    return dark(state.collection === 'nsc' ? 'night' : 'marine');
  }
  // City Club et Signature lisent en thème city ; Night Shift Club en thème night.
  return state.collection === 'nsc' ? dark('night') : { ...light };
}

function fillBackground(ctx, W, H, theme) {
  if (theme.bg === 'marine') {
    ctx.fillStyle = '#0c1b33';
    ctx.fillRect(0, 0, W, H);
    return;
  }
  const g = ctx.createLinearGradient(0, 0, 0, H);
  if (theme.bg === 'city') {
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.55, '#f8f8f2');
    g.addColorStop(1, '#e3e0d5');
  } else {
    g.addColorStop(0, '#1d1d1b');
    g.addColorStop(1, '#141412');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function setFont(ctx, size, family, style = 'normal', weight = 400) {
  ctx.font = `${style} ${weight} ${size}px "${family}", Georgia, serif`;
}

function drawTracked(ctx, text, x, baseline, tracking) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const chars = [...String(text)];
  let w = 0;
  chars.forEach(ch => { w += ctx.measureText(ch).width + tracking; });
  w -= tracking;
  let cx = x;
  chars.forEach(ch => {
    ctx.fillText(ch, cx, baseline);
    cx += ctx.measureText(ch).width + tracking;
  });
  return w;
}

function drawWordmark(ctx, x, baseline, size, theme) {
  setFont(ctx, size, 'Cinzel', 'normal', 600);
  ctx.fillStyle = theme.wordmark;
  const w = drawTracked(ctx, 'OLMO', x, baseline, size * 0.18);
  setFont(ctx, size, 'Lora', 'italic', 400);
  ctx.fillStyle = theme.lux;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('lux', x + w + Math.max(7, size * 0.36), baseline);
}

function drawLabel(ctx, text, x, baseline, size, color) {
  setFont(ctx, size, 'Cinzel', 'normal', 400);
  ctx.fillStyle = color;
  return drawTracked(ctx, String(text).toUpperCase(), x, baseline, size * 0.32);
}

function wrapWords(ctx, text, maxWidth) {
  // Découpe uniquement sur l'espace ordinaire : les espaces insécables gardent
  // « fil or », « poitrine gauche », « noir profond Sols » d'un seul tenant.
  const words = String(text || '').split(' ').filter(Boolean);
  const lines = [];
  let cur = '';
  words.forEach(w => {
    const test = cur ? cur + ' ' + w : w;
    if (cur && ctx.measureText(test).width > maxWidth) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  });
  if (cur) lines.push(cur);
  return lines;
}

function drawMention(ctx, text, opt, color) {
  if (!text) return;
  const size = opt.size || 16;
  const lh = size * 1.5;
  setFont(ctx, size, 'Lora', 'normal', 400);
  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const lines = wrapWords(ctx, text, opt.maxWidth);
  const firstBaseline = opt.bottom - (lines.length - 1) * lh - size * 0.22;
  lines.forEach((line, i) => {
    const lx = opt.align === 'right' ? opt.x - ctx.measureText(line).width : opt.x;
    ctx.fillText(line, lx, firstBaseline + i * lh);
  });
}

function drawRule(ctx, x, y, w, theme) {
  if (theme.satin) {
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, 'rgba(197,166,71,0.55)');
    g.addColorStop(0.5, '#c5a647');
    g.addColorStop(1, 'rgba(197,166,71,0.55)');
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = 'rgba(29,29,27,0.4)';
  }
  ctx.fillRect(x, y, w, 2);
}

/* ---------- Titres ---------- */

function tokenizeTitle(text) {
  const words = String(text || '').trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  if (!words.length) return [];
  const n = words.length;
  const k = n <= 3 ? 1 : 2;
  return words.map((w, i) => ({ text: w, accent: i >= n - k }));
}

function lineWidth(ctx, line) {
  let w = 0;
  line.forEach((t, i) => {
    if (i) w += ctx.measureText(' ').width;
    w += ctx.measureText(t.text).width;
  });
  return w;
}

function splitLongToken(ctx, token, maxWidth) {
  if (ctx.measureText(token.text).width <= maxWidth) return [token];
  const chunks = [];
  let chunk = '';
  for (const ch of [...token.text]) {
    const test = chunk + ch;
    if (chunk && ctx.measureText(test).width > maxWidth) {
      chunks.push({ text: chunk, accent: token.accent });
      chunk = ch;
    } else {
      chunk = test;
    }
  }
  if (chunk) chunks.push({ text: chunk, accent: token.accent });
  return chunks;
}

function buildTitleLines(ctx, tokens, maxWidth) {
  if (!tokens.length) return [];
  const toks = [];
  tokens.forEach(t => { splitLongToken(ctx, t, maxWidth).forEach(x => toks.push(x)); });
  const lines = [];
  let start = 0;
  const commaIdx = toks.findIndex(t => t.text.endsWith(','));
  if (commaIdx >= 0 && commaIdx < toks.length - 1) {
    const first = toks.slice(0, commaIdx + 1);
    if (lineWidth(ctx, first) <= maxWidth) {
      lines.push(first);
      start = commaIdx + 1;
    }
  }
  let cur = [];
  let curText = '';
  for (let i = start; i < toks.length; i++) {
    const t = toks[i];
    const test = curText ? curText + ' ' + t.text : t.text;
    if (cur.length && ctx.measureText(test).width > maxWidth) {
      lines.push(cur);
      cur = [];
      curText = '';
    }
    curText = curText ? curText + ' ' + t.text : t.text;
    cur.push(t);
  }
  if (cur.length) lines.push(cur);
  return lines;
}

function fitTitle(ctx, text, opts) {
  const tokens = tokenizeTitle(text);
  if (!tokens.length) return { size: opts.baseSize, lines: [], lineHeight: opts.baseSize * 1.04, fits: true };
  for (let size = opts.baseSize; size >= opts.minSize; size -= 2) {
    setFont(ctx, size, 'Gilda Display', 'normal', 400);
    const lines = buildTitleLines(ctx, tokens, opts.maxWidth);
    const lh = size * 1.04;
    const maxLine = lines.length ? Math.max(...lines.map(l => lineWidth(ctx, l))) : 0;
    if (lines.length <= opts.maxLines && lines.length * lh <= opts.maxHeight && maxLine <= opts.maxWidth + 0.5) {
      return { size, lines, lineHeight: lh, fits: true };
    }
  }
  for (let size = opts.minSize - 2; size >= 24; size -= 2) {
    setFont(ctx, size, 'Gilda Display', 'normal', 400);
    const lines = buildTitleLines(ctx, tokens, opts.maxWidth);
    const lh = size * 1.04;
    const maxLine = lines.length ? Math.max(...lines.map(l => lineWidth(ctx, l))) : 0;
    // Sous la taille plancher, le rendu reste lisible mais le préflight refuse :
    // un titre qui exige de descendre sous minSize est hors contrat.
    if (maxLine <= opts.maxWidth + 0.5 && lines.length <= opts.maxLines && lines.length * lh <= opts.maxHeight) {
      return { size, lines, lineHeight: lh, fits: false };
    }
  }
  setFont(ctx, opts.minSize, 'Gilda Display', 'normal', 400);
  const lines = buildTitleLines(ctx, tokens, opts.maxWidth);
  return { size: opts.minSize, lines, lineHeight: opts.minSize * 1.04, fits: false };
}

function titleSpec(kind, fmtId) {
  if (kind === 'ouverture') {
    if (fmtId === 'post') return { baseSize: 88, minSize: 56, maxWidth: 520, maxLines: 3, maxHeight: 300 };
    if (fmtId === 'square') return { baseSize: 68, minSize: 46, maxWidth: 440, maxLines: 3, maxHeight: 224 };
    return { baseSize: 100, minSize: 60, maxWidth: 660, maxLines: 4, maxHeight: 390 };
  }
  if (kind === 'detail') {
    if (fmtId === 'post') return { baseSize: 90, minSize: 56, maxWidth: 560, maxLines: 2, maxHeight: 220 };
    if (fmtId === 'square') return { baseSize: 64, minSize: 44, maxWidth: 560, maxLines: 2, maxHeight: 170 };
    return { baseSize: 96, minSize: 56, maxWidth: 560, maxLines: 2, maxHeight: 260 };
  }
  if (kind === 'ouvertureScene') {
    if (fmtId === 'post') return { baseSize: 74, minSize: 48, maxWidth: 580, maxLines: 2, maxHeight: 165 };
    if (fmtId === 'square') return { baseSize: 46, minSize: 32, maxWidth: 520, maxLines: 2, maxHeight: 110 };
    return { baseSize: 86, minSize: 56, maxWidth: 620, maxLines: 3, maxHeight: 245 };
  }
  return null;
}

function drawTitleBlock(ctx, fit, x, top, theme) {
  if (!fit.lines.length) return top;
  setFont(ctx, fit.size, 'Gilda Display', 'normal', 400);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const space = ctx.measureText(' ').width;
  fit.lines.forEach((line, li) => {
    const baseline = top + fit.size * 0.80 + li * fit.lineHeight;
    let cx = x;
    line.forEach((tok, i) => {
      if (i) cx += space;
      ctx.fillStyle = tok.accent ? theme.accent : theme.ink;
      ctx.fillText(tok.text, cx, baseline);
      cx += ctx.measureText(tok.text).width;
    });
  });
  return top + fit.lines.length * fit.lineHeight;
}

/* ---------- Images produit ---------- */

function shadowFor(color) {
  const lum = hexLum(SWATCH[color] || '#888888');
  if (isLightCollection()) {
    if (lum > 0.8) return { color: 'rgba(29,29,27,0.32)', blur: 58, offsetY: 34 };
    if (lum > 0.55) return { color: 'rgba(29,29,27,0.17)', blur: 46, offsetY: 30 };
    return null;
  }
  return lum < 0.2 ? { color: 'rgba(0,0,0,0.55)', blur: 44, offsetY: 30 } : null;
}

function drawCropped(ctx, img, bbox, box, shadow) {
  const iw = img.naturalWidth, ih = img.naturalHeight;
  const sx = bbox[0] * iw, sy = bbox[1] * ih;
  const sw = (bbox[2] - bbox[0]) * iw, sh = (bbox[3] - bbox[1]) * ih;
  if (sw <= 0 || sh <= 0) return null;
  const scale = Math.min(box.maxW / sw, box.maxH / sh);
  const dw = sw * scale, dh = sh * scale;
  let dx, dy;
  if (typeof box.right === 'number') {
    dx = box.right - dw;
    dy = box.bottom - dh;
  } else {
    dx = box.centerX - dw / 2;
    dy = box.top;
  }
  if (shadow) {
    ctx.save();
    ctx.shadowColor = shadow.color;
    ctx.shadowBlur = shadow.blur;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = shadow.offsetY;
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    ctx.restore();
  } else {
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  return { x: dx, y: dy, w: dw, h: dh };
}

/* ---------- Gabarits ---------- */

function drawOuverture(ctx, fmt, img, bbox, resolved) {
  const W = fmt.w, H = fmt.h;
  const theme = themeFor('ouverture');
  fillBackground(ctx, W, H, theme);
  let L;
  if (fmt.id === 'post') {
    L = {
      margin: 72, brandSize: 25, brandBase: 76, labelSize: 23, labelBase: 168,
      titleBase: 88, titleTop: 207, titleMin: 56, titleWidth: 520, titleMaxLines: 3, titleMaxHeight: 300,
      prod: { maxW: 572, maxH: 748, right: 1008, bottom: 1208 },
      mention: { x: 72, bottom: 1186, maxWidth: 344, size: 16, align: 'left' }
    };
  } else if (fmt.id === 'square') {
    L = {
      margin: 56, brandSize: 22, brandBase: 68, labelSize: 20, labelBase: 138,
      titleBase: 68, titleTop: 170, titleMin: 46, titleWidth: 440, titleMaxLines: 3, titleMaxHeight: 224,
      prod: { maxW: 430, maxH: 520, right: 1024, bottom: 930 },
      mention: { x: 56, bottom: 990, maxWidth: 330, size: 15, align: 'left' }
    };
  } else {
    L = {
      margin: 72, brandSize: 28, brandBase: 272, labelSize: 25, labelBase: 352,
      titleBase: 100, titleTop: 396, titleMin: 60, titleWidth: 660, titleMaxLines: 4, titleMaxHeight: 390,
      prod: { maxW: 610, maxH: 760, right: 1008, bottom: 1560 },
      mention: { x: 72, bottom: 1646, maxWidth: 344, size: 16, align: 'left' }
    };
  }
  drawWordmark(ctx, L.margin, L.brandBase, L.brandSize, theme);
  drawLabel(ctx, collectionLabel(), L.margin, L.labelBase, L.labelSize, theme.label);
  const fit = fitTitle(ctx, state.copy, titleSpec('ouverture', fmt.id));
  drawTitleBlock(ctx, fit, L.margin, L.titleTop, theme);
  const shadow = resolved.sourceType === 'product' ? shadowFor(state.color) : null;
  drawCropped(ctx, img, bbox, L.prod, shadow);
  drawMention(ctx, resolved.mention, L.mention, theme.mention);
}

/* Visuel en situation (photo opaque) : l'image occupe le haut du cadre,
   le texte vit dans un bandeau au thème de la collection sous l'image. */
function drawImageCover(ctx, img, dx, dy, dw, dh, focusY = 0.1) {
  const iw = img.naturalWidth, ih = img.naturalHeight;
  const s = Math.max(dw / iw, dh / ih);
  const sw = dw / s, sh = dh / s;
  const sx = (iw - sw) / 2;
  const sy = Math.max(0, Math.min(ih - sh, (ih - sh) * focusY));
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawBboxCover(ctx, img, bbox, dx, dy, dw, dh, focusY = 0.6) {
  const iw = img.naturalWidth, ih = img.naturalHeight;
  const bx = bbox[0] * iw, by = bbox[1] * ih;
  const bw = (bbox[2] - bbox[0]) * iw, bh = (bbox[3] - bbox[1]) * ih;
  const s = Math.max(dw / bw, dh / bh);
  const sw = dw / s, sh = dh / s;
  const sx = bx + (bw - sw) / 2;
  const sy = by + Math.max(0, Math.min(bh - sh, (bh - sh) * focusY));
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawOuvertureScene(ctx, fmt, img, bbox, resolved) {
  const W = fmt.w, H = fmt.h;
  const theme = themeFor('ouverture');
  fillBackground(ctx, W, H, theme);
  let L;
  if (fmt.id === 'post') {
    L = {
      margin: 72, imgH: 800, brandSize: 25, brandBase: 866, labelSize: 23, labelBase: 928, titleTop: 958,
      mention: { x: 72, bottom: 1186, maxWidth: 560, size: 16, align: 'left' }
    };
  } else if (fmt.id === 'square') {
    L = {
      margin: 56, imgH: 720, brandSize: 20, brandBase: 780, labelSize: 18, labelBase: 834, titleTop: 860,
      mention: { x: 56, bottom: 1020, maxWidth: 500, size: 14, align: 'left' }
    };
  } else {
    L = {
      margin: 72, imgH: 1160, brandSize: 28, brandBase: 1236, labelSize: 25, labelBase: 1298, titleTop: 1328,
      mention: { x: 72, bottom: 1646, maxWidth: 560, size: 16, align: 'left' }
    };
  }
  if (resolved.entry && resolved.entry.view === 'editor_neck-inner') {
    drawBboxCover(ctx, img, bbox, 0, 0, W, L.imgH, fmt.id === 'square' ? 0.15 : 0.6);
  } else {
    drawImageCover(ctx, img, 0, 0, W, L.imgH, fmt.id === 'square' ? 0.06 : 0.1);
  }
  ctx.fillStyle = theme.line;
  ctx.fillRect(0, L.imgH, W, 1);
  drawWordmark(ctx, L.margin, L.brandBase, L.brandSize, theme);
  drawLabel(ctx, collectionLabel(), L.margin, L.labelBase, L.labelSize, theme.label);
  const fit = fitTitle(ctx, state.copy, titleSpec('ouvertureScene', fmt.id));
  drawTitleBlock(ctx, fit, L.margin, L.titleTop, theme);
  drawMention(ctx, resolved.mention, L.mention, theme.mention);
}

function drawPrix(ctx, fmt, img, bbox, resolved) {
  const W = fmt.w, H = fmt.h;
  const theme = themeFor('prix');
  fillBackground(ctx, W, H, theme);
  const p = CONTRACT.pricing;
  let L;
  if (fmt.id === 'post') {
    L = {
      margin: 72, brandSize: 25, brandBase: 76, blockTop: 150, labelSize: 23,
      rowLabelSize: 20, priceSize: 62, rowsWidth: 360, rowH: 104, padTop: 20, gapBefore: 30,
      bodySize: 25, ctaSize: 21,
      prod: { maxW: 572, maxH: 748, right: 1008, bottom: 1208 },
      mention: { x: 72, bottom: 1186, maxWidth: 344, size: 16, align: 'left' }
    };
  } else if (fmt.id === 'square') {
    L = {
      margin: 56, brandSize: 22, brandBase: 68, blockTop: 110, labelSize: 20,
      rowLabelSize: 18, priceSize: 52, rowsWidth: 380, rowH: 90, padTop: 18, gapBefore: 22,
      bodySize: 22, ctaSize: 19,
      prod: { maxW: 420, maxH: 500, right: 1024, bottom: 930 },
      mention: { x: 56, bottom: 990, maxWidth: 330, size: 15, align: 'left' }
    };
  } else {
    L = {
      margin: 72, brandSize: 28, brandBase: 272, blockTop: 420, labelSize: 23,
      rowLabelSize: 20, priceSize: 62, rowsWidth: 360, rowH: 104, padTop: 20, gapBefore: 30,
      bodySize: 25, ctaSize: 21,
      prod: { maxW: 610, maxH: 700, right: 1008, bottom: 1560 },
      mention: { x: 72, bottom: 1646, maxWidth: 344, size: 16, align: 'left' }
    };
  }
  drawWordmark(ctx, L.margin, L.brandBase, L.brandSize, theme);
  drawLabel(ctx, collectionLabel(), L.margin, L.blockTop + L.labelSize * 0.80, L.labelSize, theme.label);

  let y = L.blockTop + L.labelSize * 1.6 + L.gapBefore;
  const rows = state.collection === 'signature'
    ? [['tshirt', p.tshirt]]
    : [['hoodie', p.hoodie], ['sweat', p.sweat]];
  rows.forEach(([key, val]) => {
    const priceBase = y + L.padTop + L.priceSize * 0.80;
    const rowText = key === 'tshirt' ? 'T-SHIRT' : key.toUpperCase();
    setFont(ctx, L.rowLabelSize, 'Cinzel', 'normal', 400);
    ctx.fillStyle = theme.label;
    drawTracked(ctx, rowText, L.margin, priceBase - 3, L.rowLabelSize * 0.28);
    setFont(ctx, L.priceSize, 'Gilda Display', 'normal', 400);
    ctx.fillStyle = theme.ink;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`${val} ${p.currency}`, L.margin + L.rowsWidth, priceBase);
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.line;
    ctx.fillRect(L.margin, y + L.rowH - 1, L.rowsWidth, 1);
    y += L.rowH;
  });

  const bodyBase = y + 26 + L.bodySize * 0.80;
  setFont(ctx, L.bodySize, 'Lora', 'normal', 400);
  ctx.fillStyle = theme.soft;
  ctx.textAlign = 'left';
  ctx.fillText(p.shipping, L.margin, bodyBase);
  const satinY = bodyBase + L.bodySize * 0.25 + 44;
  drawRule(ctx, L.margin, satinY, L.rowsWidth, theme);
  setFont(ctx, L.ctaSize, 'Cinzel', 'normal', 600);
  ctx.fillStyle = theme.ink;
  drawTracked(ctx, String(p.cta).toUpperCase(), L.margin, satinY + 2 + 18 + L.ctaSize * 0.8, L.ctaSize * 0.26);

  const shadow = resolved.sourceType === 'product' ? shadowFor(state.color) : null;
  drawCropped(ctx, img, bbox, L.prod, shadow);
  drawMention(ctx, resolved.mention, L.mention, theme.mention);
}

function drawDetail(ctx, fmt, img, bbox, resolved) {
  const W = fmt.w, H = fmt.h;
  const theme = themeFor('detail');
  fillBackground(ctx, W, H, theme);
  let L;
  if (fmt.id === 'post') {
    L = {
      margin: 72, brandSize: 25, brandBase: 76,
      imgBox: { maxW: 640, maxH: 640, centerX: 540, top: 170 },
      mention: { x: 1008, bottom: 1186, maxWidth: 344, size: 16, align: 'right' },
      rule: { x: 72, bottom: 442, width: 132 },
      text: { x: 72, bottom: 170, labelSize: 23, titleBase: 90, titleMin: 56, width: 560, maxLines: 2, maxHeight: 220 },
      gapAfterLabel: 16
    };
  } else if (fmt.id === 'square') {
    L = {
      margin: 56, brandSize: 22, brandBase: 68,
      imgBox: { maxW: 560, maxH: 420, centerX: 540, top: 116 },
      mention: { x: 1024, bottom: 980, maxWidth: 330, size: 15, align: 'right' },
      rule: { x: 56, bottom: 360, width: 112 },
      text: { x: 56, bottom: 130, labelSize: 20, titleBase: 64, titleMin: 44, width: 560, maxLines: 2, maxHeight: 170 },
      gapAfterLabel: 12
    };
  } else {
    L = {
      margin: 72, brandSize: 28, brandBase: 272,
      imgBox: { maxW: 760, maxH: 720, centerX: 540, top: 360 },
      mention: { x: 1008, bottom: 1646, maxWidth: 344, size: 16, align: 'right' },
      rule: { x: 72, bottom: 610, width: 132 },
      text: { x: 72, bottom: 330, labelSize: 23, titleBase: 96, titleMin: 56, width: 560, maxLines: 2, maxHeight: 260 },
      gapAfterLabel: 16
    };
  }
  drawWordmark(ctx, L.margin, L.brandBase, L.brandSize, theme);
  drawCropped(ctx, img, bbox, L.imgBox, null);

  const fit = fitTitle(ctx, state.copy, titleSpec('detail', fmt.id));
  const labelLineH = L.text.labelSize * 1.6;
  const total = labelLineH + L.gapAfterLabel + fit.lines.length * fit.lineHeight;
  const blockTop = H - L.text.bottom - total;
  drawLabel(ctx, 'Le détail', L.text.x, blockTop + L.text.labelSize * 0.80, L.text.labelSize, theme.label);
  drawTitleBlock(ctx, fit, L.text.x, blockTop + labelLineH + L.gapAfterLabel, theme);

  drawRule(ctx, L.rule.x, H - L.rule.bottom - 2, L.rule.width, theme);
  drawMention(ctx, resolved.mention, L.mention, theme.mention);
}

/* ---------- Direction Archive (essais, activée par ?direction=archive) ---------- */

function drawTrackedRight(ctx, text, right, baseline, tracking) {
  const chars = [...String(text)];
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let w = 0;
  chars.forEach(ch => { w += ctx.measureText(ch).width + tracking; });
  w -= tracking;
  let cx = right - w;
  chars.forEach(ch => {
    ctx.fillText(ch, cx, baseline);
    cx += ctx.measureText(ch).width + tracking;
  });
  return w;
}

function archiveFrame(fmt) {
  if (fmt.id === 'post') {
    return { margin: 72, brandSize: 25, brandBase: 78, ruleY: 108, labelBase: 148, labelSize: 18, indexBase: 80, indexSize: 15 };
  }
  if (fmt.id === 'square') {
    return { margin: 56, brandSize: 22, brandBase: 68, ruleY: 94, labelBase: 130, labelSize: 16, indexBase: 70, indexSize: 13 };
  }
  return { margin: 72, brandSize: 28, brandBase: 272, ruleY: 304, labelBase: 350, labelSize: 20, indexBase: 276, indexSize: 17 };
}

function drawArchiveHeader(ctx, fmt, theme, label, index) {
  const F = archiveFrame(fmt);
  drawWordmark(ctx, F.margin, F.brandBase, F.brandSize, theme);
  setFont(ctx, F.indexSize, 'Cinzel', 'normal', 400);
  ctx.fillStyle = theme.label;
  drawTrackedRight(ctx, index, fmt.w - F.margin, F.indexBase, F.indexSize * 0.26);
  ctx.fillStyle = theme.line;
  ctx.fillRect(F.margin, F.ruleY, fmt.w - F.margin * 2, 1);
  drawLabel(ctx, label, F.margin, F.labelBase, F.labelSize, theme.label);
}

function archiveTitleSpec(kind, fmtId) {
  if (kind === 'ouverture') {
    if (fmtId === 'post') return { baseSize: 84, minSize: 56, maxWidth: 500, maxLines: 3, maxHeight: 255 };
    if (fmtId === 'square') return { baseSize: 64, minSize: 44, maxWidth: 430, maxLines: 3, maxHeight: 200 };
    return { baseSize: 96, minSize: 56, maxWidth: 620, maxLines: 4, maxHeight: 360 };
  }
  if (fmtId === 'post') return { baseSize: 88, minSize: 56, maxWidth: 540, maxLines: 2, maxHeight: 220 };
  if (fmtId === 'square') return { baseSize: 62, minSize: 44, maxWidth: 520, maxLines: 2, maxHeight: 165 };
  return { baseSize: 92, minSize: 56, maxWidth: 560, maxLines: 2, maxHeight: 240 };
}

function drawArchiveOuverture(ctx, fmt, img, bbox, resolved) {
  const theme = themeFor('ouverture');
  fillBackground(ctx, fmt.w, fmt.h, theme);
  const F = archiveFrame(fmt);
  drawArchiveHeader(ctx, fmt, theme, collectionLabel(), ARCHIVE_INDEX.ouverture);

  let prod;
  let mention;
  let titleTop;
  if (fmt.id === 'post') {
    prod = { maxW: 572, maxH: 760, right: 1008, bottom: 1208 };
    mention = { x: 72, bottom: 1186, maxWidth: 344, size: 16, align: 'left' };
    titleTop = 184;
  } else if (fmt.id === 'square') {
    prod = { maxW: 420, maxH: 500, right: 1024, bottom: 930 };
    mention = { x: 56, bottom: 990, maxWidth: 330, size: 15, align: 'left' };
    titleTop = 158;
  } else {
    prod = { maxW: 610, maxH: 840, right: 1008, bottom: 1560 };
    mention = { x: 72, bottom: 1646, maxWidth: 344, size: 16, align: 'left' };
    titleTop = 386;
  }

  const fit = fitTitle(ctx, state.copy, archiveTitleSpec('ouverture', fmt.id));
  drawTitleBlock(ctx, fit, F.margin, titleTop, theme);
  const shadow = resolved.sourceType === 'product' ? shadowFor(state.color) : null;
  drawCropped(ctx, img, bbox, prod, shadow);
  drawMention(ctx, resolved.mention, mention, theme.mention);
}

function archiveSpecFacts() {
  const thread = String(THREADS[state.thread]).toUpperCase();
  if (state.collection === 'city' && state.thread === 'or') {
    return { thread, motif: 'LOCKUP CITY CLUB', placement: 'POITRINE CENTRALE' };
  }
  const isSignature = state.collection === 'signature';
  return {
    thread,
    motif: 'PHÉNIX',
    placement: isSignature ? 'POITRINE GAUCHE' : 'POITRINE ET POIGNET GAUCHE'
  };
}

function drawArchiveSpecColumn(ctx, x, top, width, theme, facts, o) {
  const rows = [
    ['FIL', facts.thread],
    ['MOTIF', facts.motif],
    ['PLACEMENT', facts.placement]
  ];
  let y = top;
  rows.forEach(([label, value], i) => {
    drawLabel(ctx, label, x, y + o.labelSize * 0.8, o.labelSize, theme.label);
    setFont(ctx, o.valueSize, 'Lora', 'normal', 400);
    ctx.fillStyle = theme.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const lines = wrapWords(ctx, value, width);
    const firstBase = y + o.labelSize * 1.35 + o.valueSize * 1.1;
    lines.forEach((line, li) => ctx.fillText(line, x, firstBase + li * o.valueSize * 1.3));
    y = firstBase + (lines.length - 1) * o.valueSize * 1.3 + o.valueSize * 0.75 + o.gap;
    if (i < rows.length - 1) {
      ctx.fillStyle = theme.line;
      ctx.fillRect(x, y, width, 1);
      y += o.gap;
    }
  });
  return y;
}

function drawArchiveDetail(ctx, fmt, img, bbox, resolved) {
  const theme = themeFor('detail');
  fillBackground(ctx, fmt.w, fmt.h, theme);
  const F = archiveFrame(fmt);
  drawArchiveHeader(ctx, fmt, theme, 'Le détail', ARCHIVE_INDEX.detail);

  const G = fmt.id === 'post'
    ? { img: { maxW: 560, maxH: 560, centerX: 360, top: 214 }, spec: { x: 716, top: 230, width: 292, labelSize: 20, valueSize: 26, gap: 18 }, titleBottom: 170, mention: { x: 1008, bottom: 1186, maxWidth: 344, size: 16, align: 'right' } }
    : fmt.id === 'square'
      ? { img: { maxW: 460, maxH: 370, centerX: 300, top: 164 }, spec: { x: 604, top: 168, width: 420, labelSize: 18, valueSize: 22, gap: 14 }, titleBottom: 130, mention: { x: 1024, bottom: 980, maxWidth: 330, size: 15, align: 'right' } }
      : { img: { maxW: 680, maxH: 760, centerX: 372, top: 420 }, spec: { x: 744, top: 428, width: 264, labelSize: 20, valueSize: 24, gap: 18 }, titleBottom: 330, mention: { x: 1008, bottom: 1646, maxWidth: 344, size: 16, align: 'right' } };

  drawCropped(ctx, img, bbox, G.img, null);

  const specBottom = drawArchiveSpecColumn(ctx, G.spec.x, G.spec.top, G.spec.width, theme, archiveSpecFacts(), G.spec);
  ctx.fillStyle = theme.line;
  ctx.fillRect(G.spec.x - 18, G.spec.top, 1, specBottom - G.spec.top);

  const fit = fitTitle(ctx, state.copy, archiveTitleSpec('detail', fmt.id));
  const blockTop = fmt.h - G.titleBottom - fit.lines.length * fit.lineHeight;
  ctx.fillStyle = theme.line;
  ctx.fillRect(F.margin, blockTop - 30, 120, 1);
  drawTitleBlock(ctx, fit, F.margin, blockTop, theme);
  drawMention(ctx, resolved.mention, G.mention, theme.mention);
}

function drawArchivePrix(ctx, fmt, img, bbox, resolved) {
  const W = fmt.w, H = fmt.h;
  const theme = themeFor('prix');
  fillBackground(ctx, W, H, theme);
  const F = archiveFrame(fmt);
  drawArchiveHeader(ctx, fmt, theme, collectionLabel(), ARCHIVE_INDEX.prix);
  const p = CONTRACT.pricing;
  const G = fmt.id === 'post'
    ? { tagX: 72, tagY: 252, tagW: 440, pad: 26, rowH: 96, rowLabelSize: 19, priceSize: 58, bodySize: 23, ctaSize: 19, bodyGap: 34, prod: { maxW: 480, maxH: 740, right: 1008, bottom: 1208 }, mention: { x: 72, bottom: 1186, maxWidth: 344, size: 16, align: 'left' } }
    : fmt.id === 'square'
      ? { tagX: 56, tagY: 196, tagW: 380, pad: 22, rowH: 84, rowLabelSize: 17, priceSize: 48, bodySize: 21, ctaSize: 17, bodyGap: 28, prod: { maxW: 410, maxH: 480, right: 1024, bottom: 930 }, mention: { x: 56, bottom: 990, maxWidth: 330, size: 15, align: 'left' } }
      : { tagX: 72, tagY: 430, tagW: 400, pad: 26, rowH: 96, rowLabelSize: 19, priceSize: 58, bodySize: 23, ctaSize: 19, bodyGap: 34, prod: { maxW: 520, maxH: 800, right: 1008, bottom: 1560 }, mention: { x: 72, bottom: 1646, maxWidth: 344, size: 16, align: 'left' } };

  const rows = state.collection === 'signature'
    ? [['tshirt', p.tshirt]]
    : [['hoodie', p.hoodie], ['sweat', p.sweat]];
  const innerX = G.tagX + G.pad;
  const innerW = G.tagW - G.pad * 2;
  const rowTop0 = G.tagY + G.pad;
  const afterRows = rowTop0 + rows.length * G.rowH;
  const bodyBase = afterRows + G.bodyGap;
  const ruleY = bodyBase + 22;
  const ctaBase = ruleY + 22 + G.ctaSize * 0.8;
  const tagBottom = ctaBase + 24;
  const tagStroke = theme.satin ? 'rgba(248,248,242,0.30)' : 'rgba(29,29,27,0.34)';

  // L’étiquette est tenue au filet de tête par un fil et un œillet : elle n’est
  // donc pas une carte flottante. Aucun remplissage, aucun arrondi.
  const hangX = G.tagX + G.tagW / 2;
  ctx.fillStyle = tagStroke;
  ctx.fillRect(hangX, F.ruleY, 1, G.tagY + 16 - F.ruleY);
  ctx.strokeStyle = tagStroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(hangX, G.tagY + 22, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(G.tagX + 0.5, G.tagY + 0.5, G.tagW - 1, tagBottom - G.tagY - 1);

  rows.forEach(([key, val], i) => {
    const rowTop = rowTop0 + i * G.rowH;
    const priceBase = rowTop + G.rowH * 0.72;
    const rowText = key === 'tshirt' ? 'T-SHIRT' : key.toUpperCase();
    setFont(ctx, G.rowLabelSize, 'Cinzel', 'normal', 400);
    ctx.fillStyle = theme.label;
    drawTracked(ctx, rowText, innerX, priceBase - 2, G.rowLabelSize * 0.28);
    setFont(ctx, G.priceSize, 'Gilda Display', 'normal', 400);
    ctx.fillStyle = theme.ink;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`${val} ${p.currency}`, innerX + innerW, priceBase);
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.line;
    ctx.fillRect(innerX, rowTop + G.rowH - 1, innerW, 1);
  });

  setFont(ctx, G.bodySize, 'Lora', 'normal', 400);
  ctx.fillStyle = theme.soft;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(p.shipping, innerX, bodyBase);
  drawRule(ctx, innerX, ruleY, innerW, theme);
  setFont(ctx, G.ctaSize, 'Cinzel', 'normal', 600);
  ctx.fillStyle = theme.ink;
  drawTracked(ctx, String(p.cta).toUpperCase(), innerX, ctaBase, G.ctaSize * 0.26);

  const shadow = resolved.sourceType === 'product' ? shadowFor(state.color) : null;
  drawCropped(ctx, img, bbox, G.prod, shadow);
  drawMention(ctx, resolved.mention, G.mention, theme.mention);
}

/* ---------- Rendu asynchrone ---------- */

function canvasAlt(resolved) {
  const fmt = FORMATS[state.format];
  const parts = [templateLabel(), productLabel(), collectionLabel(), resolved.entry ? resolved.entry.colorLabel : THREADS[state.thread]];
  return `Aperçu du visuel ${ARCHIVE_MODE ? 'Direction Archive · ' : ''}${parts.join(' · ')} — ${fmt.label}, ${fmt.w} × ${fmt.h} px. Mention : ${resolved.mention || ''}`;
}

async function scheduleRender(resolved) {
  if (!resolved) {
    state.rendered = false;
    updateExportBtn();
    setStageError('Aucune source disponible pour cette combinaison.');
    return;
  }
  const token = ++renderToken;
  state.rendered = false;
  updateExportBtn();
  els.loading.hidden = false;
  els.stageError.hidden = true;
  try {
    await fontsReady;
    const img = await loadImage(resolved.imgSrc);
    if (token !== renderToken) return;
    const fmt = FORMATS[state.format];
    const canvas = els.canvas;
    canvas.width = fmt.w;
    canvas.height = fmt.h;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, fmt.w, fmt.h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    if (ARCHIVE_MODE) {
      if (resolved.kind === 'detail') drawArchiveDetail(ctx, fmt, img, resolved.bbox, resolved);
      else if (resolved.kind === 'prix') drawArchivePrix(ctx, fmt, img, resolved.bbox, resolved);
      else if (resolved.scene) drawOuvertureScene(ctx, fmt, img, resolved.bbox, resolved);
      else drawArchiveOuverture(ctx, fmt, img, resolved.bbox, resolved);
    } else {
      if (resolved.kind === 'detail') drawDetail(ctx, fmt, img, resolved.bbox, resolved);
      else if (resolved.kind === 'prix') drawPrix(ctx, fmt, img, resolved.bbox, resolved);
      else if (resolved.scene) drawOuvertureScene(ctx, fmt, img, resolved.bbox, resolved);
      else drawOuverture(ctx, fmt, img, resolved.bbox, resolved);
    }
    if (token !== renderToken) return;
    canvas.setAttribute('aria-label', canvasAlt(resolved));
    els.loading.hidden = true;
    state.rendered = true;
    updateExportBtn();
  } catch (err) {
    if (token !== renderToken) return;
    els.loading.hidden = true;
    state.rendered = false;
    updateExportBtn();
    setStageError('Rendu impossible : ' + (err && err.message ? err.message : 'image introuvable'));
  }
}

function setStageError(msg) {
  els.loading.hidden = true;
  els.stageError.textContent = msg;
  els.stageError.hidden = false;
}

function updateExportBtn() {
  const disabled = !state.rendered || state.exporting || state.fails > 0;
  els.exportBtn.disabled = disabled;
  els.exportBtn.setAttribute('aria-disabled', disabled ? 'true' : 'false');
}

/* ---------- Interface ---------- */

function setPressed(container, value) {
  container.querySelectorAll('button[data-value]').forEach(btn => {
    btn.setAttribute('aria-pressed', btn.dataset.value === value ? 'true' : 'false');
  });
}

function renderChecks(checks) {
  els.pfList.innerHTML = checks.map(c => {
    const mark = c.status === 'pass' ? '✓' : c.status === 'warn' ? '!' : '×';
    return `<li class="check check--${c.status}">
      <span class="check-mark" aria-hidden="true">${mark}</span>
      <div><p class="check-title">${esc(c.title)}</p><p class="check-detail">${esc(c.detail)}</p></div>
    </li>`;
  }).join('');
}

function replaceHtmlKeepFocus(container, html, key) {
  const active = document.activeElement;
  let token = null;
  if (active && container.contains(active)) {
    token = key === 'index' ? active.dataset.index : active.dataset.value;
  }
  container.innerHTML = html;
  if (token == null) return;
  const btn = [...container.querySelectorAll('button')].find(b =>
    (key === 'index' ? b.dataset.index : b.dataset.value) === token);
  if (btn) btn.focus({ preventScroll: true });
}

function frontViewLabel() {
  const entries = entriesFor(state.product, state.collection)
    .filter(e => e.color === state.color && e.thread === state.thread);
  const front = pickFrontEntry(entries);
  return front ? labelForViewEntry(front) : 'visuel de face';
}

function updateUi() {
  if (!CONTRACT) return;
  ensureValidState();

  document.body.dataset.theme = state.collection === 'nsc' ? 'night' : 'city';

  const pOpts = productOptions();
  const pSig = pOpts.map(p => p.id).join(',');
  if (els.optProduct.dataset.sig !== pSig) {
    els.optProduct.dataset.sig = pSig;
    els.optProduct.innerHTML = pOpts.map(p =>
      `<button type="button" class="seg-btn" data-value="${esc(p.id)}" aria-pressed="false">${esc(p.label)}</button>`
    ).join('');
  }

  setPressed(els.optCollection, state.collection);
  setPressed(els.optProduct, state.product);
  setPressed(els.optTemplate, state.template);
  setPressed(els.optFormat, state.format);

  const colors = colorOptions();
  replaceHtmlKeepFocus(els.optColor, colors.map(o => {
    const on = o.color === state.color && o.thread === state.thread;
    return `<button type="button" class="chip" data-value="${esc(o.key)}" aria-pressed="${on ? 'true' : 'false'}">
      <span class="swatch" style="background:${SWATCH[o.color] || '#777777'}" aria-hidden="true"></span>
      <span class="chip-txt"><span class="chip-name">${esc(o.colorLabel)}</span><span class="chip-thread">${esc(THREADS[o.thread])}</span></span>
    </button>`;
  }).join(''), 'value');
  if (els.colorNote) {
    els.colorNote.textContent = isSignature() ? 'Gildan · Sols coton bio' : '';
    els.colorNote.hidden = !isSignature();
  }

  const views = viewOptions();
  replaceHtmlKeepFocus(els.optView, views.map(e =>
    `<button type="button" class="opt-btn" data-value="${esc(e.view)}" aria-pressed="${e.view === state.view ? 'true' : 'false'}">${esc(labelForViewEntry(e))}</button>`
  ).join(''), 'value');
  const viewDisabled = state.template !== 'ouverture';
  els.stepView.disabled = viewDisabled;
  els.viewHint.textContent = viewDisabled
    ? (state.template === 'detail'
      ? 'Le détail utilise le fichier de broderie du dossier.'
      : `La carte prix utilise le visuel « ${frontViewLabel()} ».`)
    : (views.length === 1 ? 'Une seule vue disponible pour ce coloris.' : 'La vue s’applique à l’ouverture.');
  els.templateHint.textContent = state.template === 'ouverture'
    ? 'Le vêtement, avec le titre et la mention.'
    : state.template === 'detail'
      ? (isSignature() ? 'La broderie : phénix seul, au fil du coloris.' : 'La broderie : lockup ou phénix selon le fil.')
      : (isSignature()
        ? 'Le T-shirt à 41 €, la livraison offerte et un seul appel à l’action.'
        : 'Les deux prix, la livraison offerte et un seul appel à l’action.');

  if (state.copyMode === 'auto') state.copy = defaultCopy();
  const isPrix = state.template === 'prix';
  els.copyInput.hidden = isPrix;
  els.copyRow.hidden = isPrix;
  els.copyPrix.hidden = !isPrix;
  if (isPrix) {
    els.copyPrix.textContent = isSignature()
      ? 'La carte prix est verrouillée : T-shirt Signature 41 €, Livraison offerte, Lien en bio.'
      : 'La carte prix est verrouillée : Hoodie 69 €, Sweat 59 €, Livraison offerte, Lien en bio.';
  }
  els.wordCount.hidden = isPrix;
  els.copyInput.disabled = isPrix;
  if (!isPrix && els.copyInput.value !== state.copy) els.copyInput.value = state.copy;

  const sug = suggestions();
  replaceHtmlKeepFocus(els.copySuggest, sug.map((s, i) =>
    `<button type="button" class="suggest-btn" data-index="${i}">${esc(s)}</button>`
  ).join(''), 'index');
  els.copySuggest.hidden = isPrix || sug.length === 0;

  const wc = countWords(state.copy);
  els.wordCount.textContent = `${wc} / ${CONTRACT.titleMaxWords} mots`;
  els.wordCount.classList.toggle('is-over', wc > CONTRACT.titleMaxWords);

  const fmt = FORMATS[state.format];
  els.previewTitle.textContent = isSignature()
    ? `${productLabel()}, ${THREADS[state.thread]}`
    : `${productLabel()} ${collectionLabel()}, ${THREADS[state.thread]}`;
  const viewPart = state.template === 'ouverture' ? viewLabelFor(state.view) + ' · ' : '';
  els.previewMeta.textContent = `${collectionLabel()} · ${templateLabel()} · ${viewPart}${fmt.w} × ${fmt.h} px`;
  els.stage.dataset.format = state.format;

  const resolved = resolveSource();
  const checks = computePreflight(resolved);
  renderChecks(checks);
  state.fails = checks.filter(c => c.status === 'fail').length;
  state.warns = checks.filter(c => c.status === 'warn').length;
  if (state.fails) {
    const firstFail = checks.find(c => c.status === 'fail');
    setExportSpec(`Export bloqué · ${firstFail.title} : ${firstFail.detail}`, true);
    setPfStatus('À corriger avant export', 'fail');
  } else {
    setExportSpec(`PNG · ${fmt.w} × ${fmt.h} px`, false);
    if (state.warns) {
      setPfStatus(`Prêt à exporter · ${state.warns} point${state.warns > 1 ? 's' : ''} à vérifier`, 'warn');
    } else {
      setPfStatus('Prêt à exporter', 'ready');
    }
  }
  updateExportBtn();
  scheduleRender(resolved);
}

/* Les deux seules zones live de la page ne sont réécrites que si leur texte change. */
function setPfStatus(text, stateAttr) {
  if (els.pfStatus.textContent !== text) els.pfStatus.textContent = text;
  if (els.pfStatus.dataset.state !== stateAttr) els.pfStatus.dataset.state = stateAttr;
}

function setExportSpec(text, blocked) {
  if (els.exportSpec.textContent !== text) els.exportSpec.textContent = text;
  els.exportSpec.classList.toggle('is-blocked', !!blocked);
}

function flipMoment() {
  if (!els.canvas.animate) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  els.canvas.animate(
    [{ opacity: 0.45 }, { opacity: 1 }],
    { duration: 320, easing: 'cubic-bezier(.22,.61,.36,1)' }
  );
}

/* ---------- Journal de production ---------- */

const JOURNAL_KEY = 'olmo-station-journal-v1';

function storageAvailable() {
  try {
    const k = '__olmo_station_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch (e) {
    return false;
  }
}

function loadJournal() {
  if (!storageOk) return journalMemory.slice();
  try {
    const raw = localStorage.getItem(JOURNAL_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return journalMemory.slice();
  }
}

function saveJournal(arr) {
  journalMemory = arr.slice();
  if (!storageOk) return;
  try {
    localStorage.setItem(JOURNAL_KEY, JSON.stringify(arr));
  } catch (e) {
    storageOk = false;
    journalMemory = arr.slice();
    if (els.journalEmpty) {
      els.journalEmpty.textContent = 'Journal non conservé : le stockage local est bloqué par le navigateur. Les exports restent possibles.';
    }
  }
}

function renderJournal() {
  const arr = loadJournal();
  els.journalEmpty.hidden = arr.length > 0;
  els.journalList.innerHTML = arr.map(e => {
    let time = '';
    try {
      time = new Date(e.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    } catch (err) { time = ''; }
    return `<li>
      <span class="j-name">${esc(e.filename)}</span>
      <span class="j-meta">${esc(e.label || '')}${time ? ' · ' + esc(time) : ''}</span>
    </li>`;
  }).join('');
}

function logExport(filename, label) {
  const arr = loadJournal();
  arr.unshift({
    at: new Date().toISOString(),
    filename,
    label: label || ''
  });
  saveJournal(arr.slice(0, 8));
  renderJournal();
}

/* ---------- Export PNG ---------- */

function shortView(view) {
  if (view === 'editor_front') return 'devant';
  if (view === 'face') return 'face';
  if (view === 'new_flatlay_front') return 'a-plat';
  if (view === 'editor1_front') return 'editorial';
  if (view === 'editor_neck-inner') return 'col';
  if (view === 'editor_wrist-left-embroidery') return 'poignet';
  if (view === 'premium_model_female_woman1_front') return 'porte-femme';
  if (view === 'new_premium_model_editorial-2') return 'porte-editorial';
  if (view === 'premium_model_male_man1_front') return 'porte-homme-1';
  if (view === 'premium_model_male_man2_front' || view === 'new_premium_model_male_man2_front') return 'porte-homme-2';
  if (view === 'person1_female_front') return 'porte-femme-1';
  if (view === 'person2_female_front') return 'porte-femme-2';
  if (view === 'person2_male_front' || view === 'person1_front') return 'porte-homme';
  if (view === 'person2_front') return 'porte-femme';
  if (view === 'person1_profile-left') return 'porte-profil-gauche';
  if (view === 'person1_profile-right') return 'porte-profil-droit';
  return 'vue';
}

function exportFilename() {
  const viewPart = state.template === 'ouverture' ? '_' + shortView(state.view) : '';
  return ['olmo-lux', state.collection, state.template, state.product, state.color, state.thread + viewPart, FORMATS[state.format].tag]
    .join('_')
    .replace(/[^a-z0-9_-]+/gi, '-')
    + '.png';
}

let toastTimer = null;
function toast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), 3600);
}

async function exportPng() {
  if (!state.rendered || state.exporting || state.fails > 0) return;
  // Nom et libellé figés au moment du clic : l’image et le journal décrivent le même état.
  const filename = exportFilename();
  const label = `${FORMATS[state.format].short} · ${templateLabel()}`;
  state.exporting = true;
  updateExportBtn();
  try {
    // toBlob capture le bitmap courant immédiatement, avant tout autre rendu.
    const blob = await new Promise((resolve, reject) => {
      try {
        els.canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Le navigateur n’a pas produit l’image.'))), 'image/png');
      } catch (err) { reject(err); }
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 8000);
    logExport(filename, label);
    toast(`PNG exporté · ${filename}`);
  } catch (err) {
    toast('Export impossible : ' + (err && err.message ? err.message : 'erreur inconnue'));
  } finally {
    state.exporting = false;
    updateExportBtn();
  }
}

/* ---------- Construction de l’interface ---------- */

function buildOptions() {
  els.optCollection.innerHTML = COLLECTIONS.map(c =>
    `<button type="button" class="seg-btn" data-value="${c.id}" aria-pressed="false">${esc(c.label)}<span class="seg-sub">${esc(c.sub)}</span></button>`
  ).join('');
  els.optTemplate.innerHTML = TEMPLATES.map(t =>
    `<button type="button" class="seg-btn" data-value="${t.id}" aria-pressed="false">${esc(t.label)}<span class="seg-sub">${esc(t.sub)}</span></button>`
  ).join('');
  els.optFormat.innerHTML = Object.values(FORMATS).map(f =>
    `<button type="button" class="seg-btn" data-value="${f.id}" aria-pressed="false">${esc(f.short)}<span class="seg-sub">${f.w} × ${f.h}</span></button>`
  ).join('');
}

function fillContract() {
  els.rules.innerHTML = (CONTRACT.rules || []).map(r =>
    `<li><span class="n">${esc(r.n)}</span><div><p class="r-title">${esc(r.title)}</p><p class="r-text">${esc(r.text)}</p></div></li>`
  ).join('');
  els.palette.innerHTML = (CONTRACT.palette || []).map(c =>
    `<li><span class="swatch" style="background:${esc(c.hex)}" aria-hidden="true"></span><span><span class="p-name">${esc(c.name)}</span><span class="p-hex">${esc(c.hex)}</span></span></li>`
  ).join('');
  els.bans.innerHTML = (CONTRACT.forbidden || []).map(f => `<li>${esc(f)}</li>`).join('');
  if (DATA && DATA.counts) {
    const sigCount = INVENTORY.filter(e => e.collection === 'signature').length;
    els.inventoryNote.textContent = `${DATA.counts.valid} visuels conformes sur ${DATA.counts.total} : ${DATA.counts.valid - sigCount} pour City Club et Night Shift Club, ${sigCount} pour Signature (7 t-shirts). ${DATA.counts.excluded} fichiers « Night Shift Club en fil noir » sont écartés par le contrat. L’emblème vectoriel n’est pas dans le dossier : la station ne le redessine pas et signe avec le mot-symbole.`;
  }
}

function bindEvents() {
  const guard = container => {
    let disabled = false;
    try { disabled = !!container.closest('fieldset').disabled; } catch (e) { disabled = false; }
    return disabled;
  };

  // Entrée dans le champ Titre ne doit jamais soumettre ni recharger la page.
  const form = document.getElementById('poste-form');
  if (form) form.addEventListener('submit', ev => ev.preventDefault());

  els.optCollection.addEventListener('click', ev => {
    const btn = ev.target.closest('button[data-value]');
    if (!btn || guard(els.optCollection) || state.collection === btn.dataset.value) return;
    state.collection = btn.dataset.value;
    state.color = undefined;
    state.thread = undefined;
    state.view = undefined;
    state.copyMode = 'auto';
    updateUi();
    flipMoment();
  });

  els.optProduct.addEventListener('click', ev => {
    const btn = ev.target.closest('button[data-value]');
    if (!btn || guard(els.optProduct) || state.product === btn.dataset.value) return;
    state.product = btn.dataset.value;
    state.color = undefined;
    state.thread = undefined;
    state.view = undefined;
    updateUi();
  });

  els.optColor.addEventListener('click', ev => {
    const btn = ev.target.closest('button[data-value]');
    if (!btn) return;
    const [color, thread] = btn.dataset.value.split('|');
    if (state.color === color && state.thread === thread) return;
    state.color = color;
    state.thread = thread;
    const views = viewOptions();
    if (!views.some(e => e.view === state.view)) {
      const front = views.find(e => e.view === 'editor_front');
      state.view = front ? front.view : (views[0] ? views[0].view : state.view);
    }
    if (state.copyMode === 'auto' || (state.template === 'detail' && state.copyMode === 'preset')) state.copyMode = 'auto';
    updateUi();
  });

  els.optTemplate.addEventListener('click', ev => {
    const btn = ev.target.closest('button[data-value]');
    if (!btn || guard(els.optTemplate) || state.template === btn.dataset.value) return;
    state.template = btn.dataset.value;
    state.copyMode = 'auto';
    updateUi();
  });

  els.optView.addEventListener('click', ev => {
    const btn = ev.target.closest('button[data-value]');
    if (!btn || guard(els.optView) || state.view === btn.dataset.value) return;
    state.view = btn.dataset.value;
    updateUi();
  });

  els.optFormat.addEventListener('click', ev => {
    const btn = ev.target.closest('button[data-value]');
    if (!btn || guard(els.optFormat) || state.format === btn.dataset.value) return;
    state.format = btn.dataset.value;
    updateUi();
  });

  els.copyInput.addEventListener('input', () => {
    state.copy = els.copyInput.value;
    state.copyMode = els.copyInput.value.trim() === defaultCopy() ? 'auto' : 'custom';
    updateUi();
  });

  els.copySuggest.addEventListener('click', ev => {
    const btn = ev.target.closest('.suggest-btn');
    if (!btn) return;
    const s = suggestions()[Number(btn.dataset.index)];
    if (s == null) return;
    state.copy = s;
    state.copyMode = s === defaultCopy() ? 'auto' : 'preset';
    updateUi();
  });

  els.exportBtn.addEventListener('click', exportPng);
}

/* ---------- Démarrage ---------- */

function cacheEls() {
  const ids = [
    'canvas', 'stage', 'loading', 'stage-error', 'export-btn', 'export-spec',
    'preview-title', 'preview-meta', 'pf-list', 'pf-status', 'rules', 'palette', 'bans',
    'inventory-note', 'opt-collection', 'opt-product', 'opt-color', 'opt-template',
    'template-hint', 'step-view', 'opt-view', 'view-hint', 'opt-format', 'step-copy', 'color-note',
    'copy-input', 'copy-row', 'copy-suggest', 'copy-prix', 'word-count', 'journal-list',
    'journal-empty', 'toast'
  ];
  ids.forEach(id => { els[toId(id)] = document.getElementById(id); });
}

function toId(kebab) {
  return kebab.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

function fatal(err) {
  console.error(err);
  const station = document.querySelector('.station');
  if (!station) return;
  station.innerHTML = `<section class="workbench" style="grid-column:1/-1">
    <p class="kicker">Station indisponible</p>
    <h1>La station n’a pas pu démarrer.</h1>
    <p class="wb-spec">${esc(err && err.message ? err.message : String(err))}</p>
    <p class="wb-spec">Lancez <code>node serve.mjs</code> dans le dossier <code>station-olmo-lux</code>, puis ouvrez <code>http://127.0.0.1:8787</code>.</p>
  </section>`;
}

async function init() {
  try {
    if (!globalThis.OLMO_DATA) throw new Error('assets/data.js manquant ou invalide.');
    const res = await fetch('contract.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('contract.json illisible (' + res.status + ').');
    CONTRACT = await res.json();
    DATA = globalThis.OLMO_DATA;
    INVENTORY = DATA.inventory.slice();
  } catch (err) {
    fatal(err);
    return;
  }

  cacheEls();
  storageOk = storageAvailable();
  if (!storageOk) {
    els.journalEmpty.textContent = 'Journal non conservé : le stockage local est bloqué par le navigateur. Les exports restent possibles.';
  }
  fillContract();
  buildOptions();
  bindEvents();
  renderJournal();

  ensureValidState();
  if (state.copyMode === 'auto') state.copy = defaultCopy();
  const contractDetails = document.querySelector('.contract-details');
  if (contractDetails && window.matchMedia('(max-width: 1080px)').matches) contractDetails.open = false;

  fontsReady = (async () => {
    try {
      const specs = [
        '400 88px "Gilda Display"', '400 64px "Gilda Display"',
        '500 13px "Lora"', '400 25px "Lora"', 'italic 400 25px "Lora"',
        '600 25px "Cinzel"', '400 23px "Cinzel"', '600 12px "Cinzel"'
      ];
      await Promise.all(specs.map(s => document.fonts.load(s)));
      await document.fonts.ready;
    } catch (err) {
      console.warn('Polices :', err);
    }
  })();

  updateUi();
  // Les métriques du titre utilisent les polices : on rejoue le préflight une fois chargées.
  fontsReady.then(() => { if (CONTRACT) updateUi(); });
}

init();

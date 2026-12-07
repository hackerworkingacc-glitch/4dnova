import fs from 'node:fs';
import path from 'node:path';

const DICT_PATH = path.resolve('public/data/dictionary.json');
const QUEUE_4X4_PATH = path.resolve('scripts/art/queue-4x4.json');
const MANIFEST_PATH = path.resolve('public/data/dict-art-manifest.json');

function normZh(z) {
  return String(z || '').trim().replace(/\s+/g, '');
}
function normEn(e) {
  return String(e || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
function makeConceptKey(en, zh) {
  const z = normZh(zh);
  if (z && z !== '—' && z !== '-') return `zh:${z}`;
  const e = normEn(en);
  if (e && e !== '—' && e !== '-') return `en:${e}`;
  return '';
}

const dict = JSON.parse(fs.readFileSync(DICT_PATH, 'utf8'));
const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
const q4 = JSON.parse(fs.readFileSync(QUEUE_4X4_PATH, 'utf8'));

// Keep only original already-generated sheets in q4 (idempotent re-run safety)
const SHEETS_DIR = path.resolve('public/images/dict-sheets');
const existingGFiles = new Set(
  fs.readdirSync(SHEETS_DIR).filter((f) => /^g\d+\.webp$/.test(f)).map((f) => f.replace(/\.webp$/, ''))
);
q4.sheets = q4.sheets.filter((s) => existingGFiles.has(s.id));

// Build exact English -> existing art lookup from already-covered entries
const enToArt = new Map();
for (const book of ['magnum', 'sportstoto', 'damacai', 'tpk']) {
  for (const [en, zh] of Object.values(dict[book])) {
    const ck = makeConceptKey(en, zh);
    const hit = manifest.map[ck];
    const ek = normEn(en);
    if (hit && ek && !enToArt.has(ek)) {
      enToArt.set(ek, hit);
    }
  }
}

// 1. Instant exact-English alias matching to existing paintings
const enAliasMap = {};
const uncoveredStats = new Map(); // ck -> { key, en, zh, freq, isTpk }

for (const book of ['magnum', 'sportstoto', 'damacai', 'tpk']) {
  for (const [en, zh] of Object.values(dict[book])) {
    const ck = makeConceptKey(en, zh);
    if (!ck) continue;
    if (manifest.map[ck]) continue;
    const ek = normEn(en);
    if (ek && enToArt.has(ek)) {
      enAliasMap[ck] = enToArt.get(ek);
      continue;
    }
    if (!uncoveredStats.has(ck)) {
      uncoveredStats.set(ck, { key: ck, en, zh, freq: 0, isTpk: book === 'tpk' });
    }
    const st = uncoveredStats.get(ck);
    st.freq++;
    if (book === 'tpk') st.isTpk = true;
  }
}

// 2. Group genuinely new concepts by exact normalized English so we never draw duplicate paintings
const groups = new Map();
for (const item of uncoveredStats.values()) {
  const ek = normEn(item.en);
  const gk = ek || item.key;
  if (!groups.has(gk)) {
    groups.set(gk, {
      key: item.key,
      en: item.en,
      zh: item.zh,
      aliases: [],
      freq: item.freq,
      isTpk: item.isTpk
    });
  } else {
    const g = groups.get(gk);
    if (item.key !== g.key && !g.aliases.includes(item.key)) {
      g.aliases.push(item.key);
    }
    g.freq += item.freq;
    if (item.isTpk) g.isTpk = true;
  }
}

// Prioritize: TPK 3D first (each covers 10 4D numbers!), then multi-book shared concepts (freq desc)
const sortedNew = [...groups.values()].sort((a, b) => {
  if (a.isTpk !== b.isTpk) return a.isTpk ? -1 : 1;
  if (b.freq !== a.freq) return b.freq - a.freq;
  return a.key.localeCompare(b.key);
});

const startNum = q4.sheets.length;
const newSheets = [];
for (let i = 0; i < sortedNew.length; i += 16) {
  const slice = sortedNew.slice(i, i + 16);
  const id = `g${String(startNum + newSheets.length).padStart(4, '0')}`;
  newSheets.push({
    id,
    tier: slice[0].isTpk ? 1 : slice[0].freq >= 2 ? 2 : 3,
    items: slice.map((c, idx) => ({
      slot: idx,
      key: c.key,
      en: c.en,
      zh: c.zh,
      ...(c.aliases.length ? { aliases: c.aliases } : {})
    }))
  });
}

q4.sheets.push(...newSheets);
q4.enAliasMap = enAliasMap;
q4.total4x4Sheets = q4.sheets.length;
q4.totalRemainingConcepts = q4.sheets.reduce((acc, s) => acc + s.items.length, 0);

fs.writeFileSync(QUEUE_4X4_PATH + '.tmp', JSON.stringify(q4, null, 2));
fs.renameSync(QUEUE_4X4_PATH + '.tmp', QUEUE_4X4_PATH);

// Apply instant English alias matches into manifest immediately!
let instantAdded = 0;
for (const [k, hit] of Object.entries(enAliasMap)) {
  if (!manifest.map[k]) {
    manifest.map[k] = hit;
    instantAdded++;
  }
}
manifest.covered = Object.keys(manifest.map).length;
manifest.version = 5;
fs.writeFileSync(MANIFEST_PATH + '.tmp', JSON.stringify(manifest));
fs.renameSync(MANIFEST_PATH + '.tmp', MANIFEST_PATH);

console.log(`Instant exact-English alias matches applied: +${instantAdded} (manifest now covers ${manifest.covered} concepts)`);
console.log(`Appended ${newSheets.length} new 4x4 sheets (g${String(startNum).padStart(4, '0')}..g${String(startNum + newSheets.length - 1).padStart(4, '0')}) for ${sortedNew.length} unique new concepts!`);
console.log('First new sheet preview:', newSheets[0].id, newSheets[0].items.slice(0, 8).map(i => `${i.zh}(${i.en})`).join(', '));

import fs from 'fs';
import path from 'path';

const DICT_PATH = path.resolve('public/data/dictionary.json');
const MANIFEST_PATH = path.resolve('public/data/dict-art-manifest.json');
const CONCURRENCY = Number(process.env.CONCURRENCY || 12);

function decodeEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRows(html) {
  const results = {};
  const rowRe = /<tr[^>]*>\s*<td[^>]*>\s*<img[^>]*src=["']([^"']+)["'][^>]*>\s*<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/gi;
  let m;
  while ((m = rowRe.exec(html)) !== null) {
    const imgSrc = m[1].toLowerCase();
    const numRaw = m[2].replace(/<[^>]+>/g, '').trim();
    const enRaw = decodeEntities(m[3].replace(/<[^>]+>/g, ''));
    const zhRaw = decodeEntities(m[4].replace(/<[^>]+>/g, ''));
    if (!enRaw && !zhRaw) continue;
    if (enRaw === '—' && zhRaw === '—') continue;

    let book = null;
    if (imgSrc.includes('logo_magnum')) book = 'magnum';
    else if (imgSrc.includes('logo_toto')) book = 'sportstoto';
    else if (imgSrc.includes('logo_damacai')) book = 'damacai';
    else if (imgSrc.includes('tpk')) book = 'tpk';

    if (book && numRaw) {
      results[book] = {
        num: book === 'tpk' ? numRaw.padStart(3, '0') : numRaw.padStart(4, '0'),
        en: enRaw,
        zh: zhRaw
      };
    }
  }
  return results;
}

async function fetchOne(num4d) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const r = await fetch('https://www.4dmoon.com/4d-dictionary', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        },
        body: `num4d=${num4d}&magnum=yes&sportstoto=yes&damacai=yes&tpk=yes`,
        signal: AbortSignal.timeout(10000)
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const html = await r.text();
      return parseRows(html);
    } catch (err) {
      if (attempt === 4) return { __error: err.message };
      await new Promise((res) => setTimeout(res, 400 * attempt));
    }
  }
  return {};
}

function saveDictAtomic(dict) {
  // Sort keys cleanly
  const out = {};
  for (const k of ['magnum', 'sportstoto', 'damacai', 'tpk']) {
    out[k] = {};
    for (const num of Object.keys(dict[k] || {}).sort()) {
      out[k][num] = dict[k][num];
    }
  }
  const tmp = DICT_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(out));
  fs.renameSync(tmp, DICT_PATH);
}

function normalizeConceptKey(en = '', zh = '') {
  const cleanZh = String(zh || '').trim().replace(/\s+/g, '');
  if (cleanZh && cleanZh !== '—' && cleanZh !== '-') return `zh:${cleanZh}`;
  const cleanEn = String(en || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (cleanEn && cleanEn !== '—' && cleanEn !== '-') return `en:${cleanEn}`;
  return '';
}

async function main() {
  const dict = JSON.parse(fs.readFileSync(DICT_PATH, 'utf8'));
  const before = {
    magnum: Object.keys(dict.magnum).length,
    sportstoto: Object.keys(dict.sportstoto).length,
    damacai: Object.keys(dict.damacai).length,
    tpk: Object.keys(dict.tpk).length
  };
  console.log('Before counts:', before, 'total:', Object.values(before).reduce((a, b) => a + b, 0));

  const missingNums = [];
  for (let i = 0; i < 10000; i++) {
    const n4 = String(i).padStart(4, '0');
    const n3 = n4.slice(1);
    if (!dict.magnum[n4] || !dict.sportstoto[n4] || !dict.damacai[n4] || !dict.tpk[n3]) {
      missingNums.push(n4);
    }
  }
  console.log(`Numbers with >=1 missing book: ${missingNums.length} / 10000 (concurrency=${CONCURRENCY})`);

  let idx = 0;
  let done = 0;
  let added = { magnum: 0, sportstoto: 0, damacai: 0, tpk: 0 };
  let errors = 0;
  const startTime = Date.now();

  async function worker() {
    while (true) {
      const myIdx = idx++;
      if (myIdx >= missingNums.length) break;
      const n4 = missingNums[myIdx];
      const n3 = n4.slice(1);

      // Re-check in case tpk[n3] was already filled by an earlier 4D number with same last 3 digits!
      if (dict.magnum[n4] && dict.sportstoto[n4] && dict.damacai[n4] && dict.tpk[n3]) {
        done++;
        continue;
      }

      const parsed = await fetchOne(n4);
      if (parsed.__error) {
        errors++;
      } else {
        for (const book of ['magnum', 'sportstoto', 'damacai', 'tpk']) {
          const hit = parsed[book];
          if (!hit) continue;
          const key = book === 'tpk' ? n3 : n4;
          if (!dict[book][key]) {
            dict[book][key] = [hit.en, hit.zh];
            added[book]++;
          }
        }
      }

      done++;
      if (done % 500 === 0 || done === missingNums.length) {
        saveDictAtomic(dict);
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        const rate = (done / Math.max(0.1, (Date.now() - startTime) / 1000)).toFixed(1);
        console.log(
          `[${done}/${missingNums.length}] ${elapsed}s (${rate}/s) added=${JSON.stringify(added)} errors=${errors}`
        );
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  saveDictAtomic(dict);

  const after = {
    magnum: Object.keys(dict.magnum).length,
    sportstoto: Object.keys(dict.sportstoto).length,
    damacai: Object.keys(dict.damacai).length,
    tpk: Object.keys(dict.tpk).length
  };
  console.log('\n=== BACKFILL COMPLETE ===');
  console.log('After counts:', after, 'total:', Object.values(after).reduce((a, b) => a + b, 0));
  console.log('Added:', added, 'errors:', errors);

  // Check coverage of 0000-9999 & art manifest overlap
  let all4 = 0, any1 = 0, none = 0;
  for (let i = 0; i < 10000; i++) {
    const n4 = String(i).padStart(4, '0');
    const c = (dict.magnum[n4] ? 1 : 0) + (dict.sportstoto[n4] ? 1 : 0) + (dict.damacai[n4] ? 1 : 0) + (dict.tpk[n4.slice(1)] ? 1 : 0);
    if (c === 4) all4++;
    if (c > 0) any1++;
    if (c === 0) none++;
  }
  console.log('0000-9999 coverage:', { all4, any1, none });

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const concepts = new Set();
  const uncovered = new Set();
  for (const book of ['magnum', 'sportstoto', 'damacai', 'tpk']) {
    for (const [en, zh] of Object.values(dict[book])) {
      const ck = normalizeConceptKey(en, zh);
      if (!ck) continue;
      concepts.add(ck);
      if (!manifest.map[ck]) uncovered.add(ck);
    }
  }
  console.log('Total unique concepts:', concepts.size, '| Already have art:', concepts.size - uncovered.size, '| Need new art:', uncovered.size);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

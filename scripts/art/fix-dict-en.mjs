/**
 * Audits ALL English translations in public/data/dictionary.json using Chinese (`zh`) as ground truth!
 * Calls Vertex AI `us-central1/gemini-2.5-flash` (separate text quota, zero conflict with image gen)
 * in batches of 120 unique (zh, en) pairs, returning ONLY pairs where the English translation is
 * clearly wrong, mismatched, or misspelled, along with a concise, accurate English correction.
 *
 * Usage: node scripts/art/fix-dict-en.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { GoogleAuth } from 'google-auth-library';

const ROOT = process.cwd();
const DICT_PATH = path.join(ROOT, 'public', 'data', 'dictionary.json');
const REPORT_PATH = path.join(ROOT, 'scripts', 'art', 'en-fixes-report.json');
const PROJECT_ID = (process.env.VERTEX_PROJECT_ID || 'project-2e3bed8e-cd31-4846-a47').trim();

const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] });

async function getToken() {
  const client = await auth.getClient();
  const res = await client.getAccessToken();
  return typeof res === 'string' ? res : res?.token;
}

async function auditBatch(batch, token) {
  const url = `https://aiplatform.googleapis.com/v1/projects/${PROJECT_ID}/locations/global/publishers/google/models/gemini-3.1-flash-lite:generateContent`;
  const lines = batch.map((b, i) => `${i}|${b.zh}|${b.en}`).join('\n');
  const prompt = [
    'You are auditing a Malaysian/Singaporean 4D Dream Dictionary where the Chinese term (`zh`) is the STRICT GROUND TRUTH.',
    'Review each line formatted as `index|zh|current_en`.',
    'ONLY output corrections for entries where `current_en` is clearly WRONG, mistranslated, contradicts `zh` (e.g. "银两" translated as "Gold Ingot" should be "Silver Ingot"; "鲗鱼" translated as "Goldfish" should be "Crucian Carp"; "金盾" translated as "Gold Coin" should be "Golden Shield"), or has an obvious spelling typo.',
    'Do NOT flag acceptable synonyms, stylistic differences, or Malaysian English terms that match the Chinese meaning.',
    'Return ONLY a valid JSON array of objects: `[{"i": 0, "en": "Corrected English"}]` (use Title Case, concise 1-5 words). If all entries in the batch are accurate, return `[]`.',
    '',
    lines
  ].join('\n');

  for (let attempt = 1; attempt <= 5; attempt++) {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'x-goog-user-project': PROJECT_ID
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json'
        }
      }),
      signal: AbortSignal.timeout(60000)
    });

    if (resp.status === 429 || resp.status >= 500) {
      await new Promise((r) => setTimeout(r, 3000 * attempt));
      continue;
    }
    const json = await resp.json();
    if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${JSON.stringify(json).slice(0, 220)}`);
    const txt = json?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    try {
      const parsed = JSON.parse(txt);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      const m = txt.match(/\[[\s\S]*\]/);
      return m ? JSON.parse(m[0]) : [];
    }
  }
  return [];
}

async function main() {
  const dict = JSON.parse(fs.readFileSync(DICT_PATH, 'utf8'));
  const pairMap = new Map(); // "zh|en" -> { zh, en }

  for (const map of Object.values(dict)) {
    for (const [, [en = '', zh = '']] of Object.entries(map)) {
      const cz = String(zh || '').trim();
      const ce = String(en || '').trim();
      if (!cz) continue;
      const k = `${cz}|${ce}`;
      if (!pairMap.has(k)) pairMap.set(k, { key: k, zh: cz, en: ce });
    }
  }

  const pairs = [...pairMap.values()];
  const BATCH_SIZE = 150;
  const batches = [];
  for (let i = 0; i < pairs.length; i += BATCH_SIZE) {
    batches.push(pairs.slice(i, i + BATCH_SIZE));
  }

  console.log(`Auditing ${pairs.length} unique (zh, en) pairs across ${batches.length} batches...`);
  const token = await getToken();

  const corrections = new Map(); // "zh|oldEn" -> newEn
  const reportList = [];
  let cursor = 0;
  let doneBatches = 0;

  const worker = async () => {
    while (cursor < batches.length) {
      const bIdx = cursor++;
      const batch = batches[bIdx];
      try {
        const fixes = await auditBatch(batch, token);
        for (const f of fixes) {
          const item = batch[f.i];
          const newEn = String(f.en || '').trim();
          if (item && newEn && newEn.toLowerCase() !== item.en.toLowerCase()) {
            corrections.set(item.key, newEn);
            reportList.push({ zh: item.zh, oldEn: item.en, newEn });
          }
        }
      } catch (err) {
        console.error(`Batch ${bIdx} error:`, err.message);
      }
      doneBatches++;
      if (doneBatches % 15 === 0 || doneBatches === batches.length) {
        console.log(`Progress: ${doneBatches}/${batches.length} batches | Fixes found: ${corrections.size}`);
      }
    }
  };

  await Promise.all(Array.from({ length: 4 }, () => worker()));

  // Apply all corrections to dictionary.json
  let updatedEntries = 0;
  for (const map of Object.values(dict)) {
    for (const [num, entry] of Object.entries(map)) {
      const cz = String(entry[1] || '').trim();
      const ce = String(entry[0] || '').trim();
      const fixed = corrections.get(`${cz}|${ce}`);
      if (fixed) {
        map[num] = [fixed, cz];
        updatedEntries++;
      }
    }
  }

  fs.writeFileSync(DICT_PATH, JSON.stringify(dict));
  fs.writeFileSync(REPORT_PATH, JSON.stringify({ totalPairsAudited: pairs.length, uniqueFixes: corrections.size, updatedEntries, samples: reportList.slice(0, 200), allFixes: reportList }, null, 2));
  console.log(`DONE! Audited ${pairs.length} pairs -> fixed ${corrections.size} mistranslations (${updatedEntries} dictionary entries updated).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

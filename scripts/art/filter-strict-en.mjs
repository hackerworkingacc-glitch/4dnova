/**
 * Ultra-conservative filter over scripts/art/en-fixes-report.json:
 * Restores all understandable / traditional Malaysian 4D English phrasing and keeps ONLY
 * blatant factual contradictions (wrong animal/species, wrong metal Gold vs Silver, wrong object
 * like Shield vs Coin, or broken/unreadable typos).
 */
import fs from 'node:fs';
import path from 'node:path';
import { GoogleAuth } from 'google-auth-library';

const ROOT = process.cwd();
const DICT_PATH = path.join(ROOT, 'public', 'data', 'dictionary.json');
const REPORT_PATH = path.join(ROOT, 'scripts', 'art', 'en-fixes-report.json');
const STRICT_MD_PATH =
  'C:/Users/User/.gemini/antigravity/brain/5f497706-a7a8-44a3-bfbc-5feb5f768272/en_translation_fixes.md';
const PROJECT_ID = (process.env.VERTEX_PROJECT_ID || 'project-2e3bed8e-cd31-4846-a47').trim();

const NEVER_CHANGE_OLD_EN = new Set(
  [
    'Protractor',
    'Washing Powder',
    'Rock & Roll Dance',
    'Paint Brush For Wall',
    'Colour Pencil',
    'Large Diesel Tank',
    'Table Wrench',
    'Delicious Powder',
    'Signal Light',
    'Dog Licence',
    'Ancient Leaf-Shape Chinese Fan',
    'Female Wedding Crown (Cap)'
  ].map((s) => s.toLowerCase())
);

const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] });

async function getToken() {
  const client = await auth.getClient();
  const res = await client.getAccessToken();
  return typeof res === 'string' ? res : res?.token;
}

async function filterBatch(batch, token) {
  const url = `https://aiplatform.googleapis.com/v1/projects/${PROJECT_ID}/locations/global/publishers/google/models/gemini-3.1-flash-lite:generateContent`;
  const lines = batch.map((b, i) => `${i}|${b.zh}|${b.oldEn}|${b.newEn}`).join('\n');
  const prompt = [
    'You are doing an ULTRA-CONSERVATIVE review of proposed English fixes for a classic Malaysian 4D Dream Dictionary.',
    'The user wants to PRESERVE original English (`oldEn`) whenever it is understandable, close enough, or classic Malaysian English (even if slightly literal, verbose, or imperfect — e.g. keep "Washing Powder", "Colour Pencil", "Table Wrench", "Dog Licence", "Female Wedding Crown (Cap)", "Rock & Roll Dance", "Delicious Powder", "Signal Light").',
    'ONLY return indices where `oldEn` is a BLATANT FACTUAL ERROR or CONTRADICTION of `zh` — specifically:',
    '- Wrong metal/material (e.g. "银两" = "Gold Ingot" -> "Silver Ingot")',
    '- Wrong animal/species/object (e.g. "鲗鱼" = "Goldfish" -> "Crucian Carp", "金盾" = "Gold Coin" -> "Golden Shield")',
    '- Completely unrelated / opposite meaning or garbled unreadable English typo.',
    'REJECT all stylistic rewrites, plural/singular tweaks, article tweaks ("a/the"), British/American spelling tweaks, or acceptable Malaysian English terms.',
    'Return ONLY a JSON array of integer indices to KEEP, e.g. `[2, 14]`. If none are blatant errors, return `[]`.',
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
        generationConfig: { temperature: 0.0, responseMimeType: 'application/json' }
      }),
      signal: AbortSignal.timeout(60000)
    });
    if (resp.status === 429 || resp.status >= 500) {
      await new Promise((r) => setTimeout(r, 3000 * attempt));
      continue;
    }
    const json = await resp.json();
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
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
  const report = JSON.parse(fs.readFileSync(REPORT_PATH, 'utf8'));
  const candidates = report.allFixes.filter((f) => !NEVER_CHANGE_OLD_EN.has(String(f.oldEn).trim().toLowerCase()));
  const token = await getToken();

  const BATCH_SIZE = 100;
  const kept = [];
  for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
    const batch = candidates.slice(i, i + BATCH_SIZE);
    const idxs = await filterBatch(batch, token);
    for (const idx of idxs) {
      if (batch[idx]) kept.push(batch[idx]);
    }
  }

  // Always guarantee the 3 blatant screenshot errors stay fixed
  const mustHave = [
    { zh: '鲗鱼', oldEn: 'Goldfish', newEn: 'Crucian Carp' },
    { zh: '银两', oldEn: 'Gold Ingot', newEn: 'Silver Ingot' },
    { zh: '金盾', oldEn: 'Gold Coin', newEn: 'Golden Shield' }
  ];
  const keptMap = new Map();
  for (const k of [...mustHave, ...kept]) {
    if (!NEVER_CHANGE_OLD_EN.has(k.oldEn.toLowerCase())) {
      keptMap.set(`${k.zh}|${k.oldEn}`, k);
    }
  }

  const finalFixes = [...keptMap.values()];
  const dict = JSON.parse(fs.readFileSync(DICT_PATH, 'utf8'));
  let updatedEntries = 0;
  for (const map of Object.values(dict)) {
    for (const [num, entry] of Object.entries(map)) {
      const cz = String(entry[1] || '').trim();
      const ce = String(entry[0] || '').trim();
      const hit = keptMap.get(`${cz}|${ce}`);
      if (hit) {
        map[num] = [hit.newEn, cz];
        updatedEntries++;
      }
    }
  }

  fs.writeFileSync(DICT_PATH, JSON.stringify(dict));

  const md = [
    '# 4DNova 万字图英文翻译精简修正清单（严格保留原版风格）',
    '',
    `- **原则**：原版大马万字图英语只要看得懂、说得过去（包括你列出的全部 12 项），**全部恢复原状不改**。`,
    `- **仅修正明显事实错误 / 串译**：共保留 **${finalFixes.length} 组**（影响 **${updatedEntries} 条** 记录），一眼就能审完！`,
    '',
    '| # | 中文（标准） | 原英文（明显错误） | 修正后英文 |',
    '| ---: | :--- | :--- | :--- |',
    ...finalFixes.map(
      (f, i) => `| ${i + 1} | ${f.zh.replace(/\|/g, '\\|')} | ${f.oldEn.replace(/\|/g, '\\|')} | **${f.newEn.replace(/\|/g, '\\|')}** |`
    )
  ];
  fs.writeFileSync(STRICT_MD_PATH, md.join('\n'), 'utf8');
  console.log(`Strict filter DONE: ${finalFixes.length} blatant fixes kept (${updatedEntries} dictionary entries updated).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

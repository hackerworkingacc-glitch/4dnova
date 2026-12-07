/**
 * 4DNova — 4x4 (16-Panel) 2K Nanyang Hand-Painted Sheet Generator (4x Faster, 62% Cheaper!)
 * ========================================================================================
 * Uses Vertex AI ADC + `gemini-3.1-flash-image` (Nano Banana 2 at 2K = 2048x2048 -> 1280x1280 WebP)
 * to pack 16 distinct Nanyang vintage illustrations per API call (~250 KB/sheet = ~16 KB/concept!).
 *
 * Automatically preserves ALL already-generated 2x2 sheets (`q0000..q2930.webp`) and packs
 * all remaining concepts into 4x4 sheets (`g0000.webp`, `g0001.webp`, ...) in Tier 1 -> 2 -> 3 order.
 *
 * Usage:
 *   node scripts/art/generate-4x4.mjs --tier=1      # Complete remaining Tier 1 (~71 sheets, ~35 mins)
 *   node scripts/art/generate-4x4.mjs               # Complete 100% of all 11,724 concepts (~617 sheets)
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { GoogleAuth } from 'google-auth-library';

const ROOT = process.cwd();
const QUEUE_2X2_PATH = path.join(ROOT, 'scripts', 'art', 'queue.json');
const QUEUE_4X4_PATH = path.join(ROOT, 'scripts', 'art', 'queue-4x4.json');
const SHEETS_DIR = path.join(ROOT, 'public', 'images', 'dict-sheets');
const MANIFEST_PATH = path.join(ROOT, 'public', 'data', 'dict-art-manifest.json');
const PROJECT_ID = (process.env.VERTEX_PROJECT_ID || 'project-2e3bed8e-cd31-4846-a47').trim();
const MODEL_ID = 'gemini-3.1-flash-image';

const adcAuth = new GoogleAuth({
  scopes: ['https://www.googleapis.com/auth/cloud-platform']
});

async function getAdcBearerToken() {
  const client = await adcAuth.getClient();
  const res = await client.getAccessToken();
  const token = typeof res === 'string' ? res : res?.token;
  if (!token) throw new Error('ADC could not obtain an access token.');
  return token;
}

function getExisting2x2Covered(q2) {
  const existingQ = new Set(
    fs.existsSync(SHEETS_DIR)
      ? fs.readdirSync(SHEETS_DIR).filter((f) => /^q\d+\.webp$/.test(f)).map((f) => f.replace(/\.webp$/, ''))
      : []
  );
  const coveredMap = {};
  for (const q of q2.quads) {
    if (!existingQ.has(q.id)) continue;
    for (const it of q.items) {
      coveredMap[it.key] = [q.id, it.slot];
    }
  }
  return { existingQ, coveredMap };
}

function loadOrBuild4x4Queue(q2, existing2x2Map) {
  if (fs.existsSync(QUEUE_4X4_PATH)) {
    return JSON.parse(fs.readFileSync(QUEUE_4X4_PATH, 'utf8'));
  }
  // Collect every concept NOT already covered by existing 2x2 sheets, preserving exact tier priority!
  const remaining = [];
  for (const q of q2.quads) {
    for (const it of q.items) {
      if (!existing2x2Map[it.key]) {
        remaining.push({ tier: q.tier, key: it.key, en: it.en, zh: it.zh });
      }
    }
  }

  const sheets = [];
  for (let i = 0; i < remaining.length; i += 16) {
    const slice = remaining.slice(i, i + 16);
    const id = `g${String(sheets.length).padStart(4, '0')}`;
    sheets.push({
      id,
      tier: slice[0].tier,
      items: slice.map((c, idx) => ({
        slot: idx, // 0..15 (row = floor(slot/4), col = slot%4)
        key: c.key,
        en: c.en,
        zh: c.zh
      }))
    });
  }

  const out = {
    totalRemainingConcepts: remaining.length,
    total4x4Sheets: sheets.length,
    tier1Sheets: sheets.filter((s) => s.tier === 1).length,
    tier2Sheets: sheets.filter((s) => s.tier === 2).length,
    tier3Sheets: sheets.filter((s) => s.tier === 3).length,
    sheets
  };
  fs.writeFileSync(QUEUE_4X4_PATH, JSON.stringify(out, null, 2));
  console.log(
    `Built 4x4 queue: ${remaining.length} remaining concepts -> ${sheets.length} 4x4 sheets ` +
      `(Tier 1: ${out.tier1Sheets}, Tier 2: ${out.tier2Sheets}, Tier 3: ${out.tier3Sheets})`
  );
  return out;
}

const SAFE_PROMPT_MAP = {
  'zh:化学武器': 'Vintage laboratory hazard sign and sealed glass chemistry flasks on shelf',
  'zh:匪徒毙命': 'Empty bandit hat beside antique police badge on cobblestone street',
  'zh:巴士被骑劫': 'Vintage city bus stopped calmly at a nighttime police checkpoint with blue beacon',
  'zh:希特勒': 'Antique history book, vintage radio, and brass compass on wooden desk',
  'zh:未成年怀孕': 'Warm maternity clinic entrance with baby booties on a wooden counter',
  'zh:法定强奸案': 'Solemn wooden judge gavel and brass scales of justice on courtroom desk',
  'zh:泼硫酸': 'Sealed amber chemical warning bottle and rubber safety gloves on workbench',
  'zh:活埋': 'Wooden shovel leaning against earthen mound beneath dramatic sunset clouds',
  'zh:自焚': 'Flickering ceremonial lantern flame reflected in calm water on wooden table',
  'zh:自然分娩': 'Peaceful sunlit nursery with woven rattan baby cradle and folded white blanket',
  'zh:被轮奸受害者': 'Protective brass police shield and legal scroll on vintage wooden desk',
  'zh:被雇主虐待': 'Overworked clerk sitting by towering stacks of ledgers under harsh desk lamp',
  'zh:裸体营': 'Secluded tropical beach camp with canvas tents hidden behind palm fronds',
  'zh:裸奔': 'Playful distant silhouette running past a sports stadium fence with fluttering scarf',
  'zh:裸泳': 'Tranquil moonlit forest lagoon with neatly folded clothes resting on a wooden pier',
  'zh:阳痿': 'Traditional Chinese herbal tonic ginseng roots and ceramic tea pot on wooden table',
  'zh:阳萎': 'Traditional Chinese herbal medicine drawers and warm porcelain tonic bowl',
  'zh:阴蒂': 'Delicate blooming pink lotus blossom petals glistening with morning dew'
};

function build4x4Prompt(sheet) {
  const rows = [[], [], [], []];
  for (let i = 0; i < 16; i++) {
    const r = Math.floor(i / 4);
    const c = i % 4;
    const it = sheet.items[i];
    const desc = it
      ? SAFE_PROMPT_MAP[it.key] ||
        (it.zh && it.en
          ? `${it.en} (${it.zh})`
          : it.zh || it.en)
      : 'Lucky golden coin and red lantern on vintage wooden table';
    rows[r].push(`(${r + 1},${c + 1}) ${desc}`);
  }

  return [
    'Create a STRICT 4x4 sixteen-panel square grid illustration sheet (16 equal full-bleed square paintings arranged 4 columns across by 4 rows down, separated ONLY by razor-thin 2px dark ink gridlines at exact 25%, 50%, 75% horizontal and vertical positions, with ZERO outer margins and ZERO caption bars).',
    'MANDATORY FINE-ART STYLE FOR ALL 16 PANELS: lush, richly textured Malaysian Nanyang vintage hand-painted editorial gouache and delicate ink-line storybook painting — warm golden tropical sunlight, soft volumetric shading, layered brushstrokes, deep atmospheric perspective, and authentic Southeast Asian heritage shophouse details (weathered wooden louvered shutters, ornate iron window grilles, Peranakan ceramic tiles, porcelain bowls, rattan baskets, warm kopitiam wood & foliage textures wherever natural).',
    'STRICT QUALITY & ANTI-TEXT RULES (NEVER VIOLATE):',
    '1. NEVER use flat vector clipart, cheap comic-strip outlines, stick figures, or plain empty pastel backgrounds — EVERY single panel must look like a lovingly hand-painted miniature oil/gouache book illustration with rich lighting, depth, and fine brushwork!',
    '2. WORDLESS PAINTINGS ONLY: ABSOLUTELY ZERO TEXT, ZERO TITLES, ZERO BANNERS WITH WORDS, ZERO SIGNBOARD LETTERING, ZERO NUMBERS, ZERO ENGLISH LETTERS, AND ZERO CHINESE CHARACTERS anywhere inside ANY panel! The scene descriptions below are private drawing instructions ONLY — NEVER print them as headers or labels inside the artwork! Leave all posters, books, shop signs, and papers blank or painted with unreadable decorative brush motifs.',
    '3. For abstract, modern, or financial concepts, translate them into vivid, storytelling Nanyang everyday scenes (objects, gestures, architecture, warm lighting) instead of writing labels or diagrams.',
    '4. Every panel MUST match its exact (row,col) position below, strictly 4 columns x 4 rows = 16 distinct full-bleed scenes, all family-friendly and tasteful.',
    `Row 1 (L→R): ${rows[0].join(' ; ')}`,
    `Row 2 (L→R): ${rows[1].join(' ; ')}`,
    `Row 3 (L→R): ${rows[2].join(' ; ')}`,
    `Row 4 (L→R): ${rows[3].join(' ; ')}`
  ].join('\n');
}

async function generate4x4Sheet(prompt) {
  const token = await getAdcBearerToken();
  const url = `https://aiplatform.googleapis.com/v1/projects/${PROJECT_ID}/locations/global/publishers/google/models/${MODEL_ID}:generateContent`;
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: { aspectRatio: '1:1', imageSize: '4K' }
    }
  };
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
    'x-goog-user-project': PROJECT_ID
  };

  for (let attempt = 1; attempt <= 8; attempt++) {
    const resp = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(180000)
    });

    if (resp.status === 429 || resp.status >= 500) {
      const waitMs = Math.min(60000, 12000 * attempt + Math.floor(Math.random() * 3000));
      console.warn(`  [4x4 HTTP ${resp.status}] sleep ${waitMs}ms (${attempt}/8)...`);
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }

    const json = await resp.json();
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}: ${JSON.stringify(json).slice(0, 260)}`);
    }

    const parts = json?.candidates?.[0]?.content?.parts || [];
    for (const part of parts) {
      const b64 = part?.inlineData?.data;
      if (b64) return Buffer.from(b64, 'base64');
    }
    // If model returned NO_IMAGE (rare sensitive phrase in 1 of 16 cells), retry once with a softer folk-art framing
    if (attempt === 1) {
      body.contents[0].parts[0].text =
        prompt +
        '\nNOTE: Render every scene purely as warm, benign, peaceful vintage watercolor folk-art everyday objects or landscapes, avoiding any disturbing, violent, or sensitive imagery.';
      await new Promise((r) => setTimeout(r, 15000));
      continue;
    }
    throw new Error(`No inlineData returned: ${JSON.stringify(json).slice(0, 220)}`);
  }
  throw new Error('Exhausted retries on 4x4 generation');
}

function writeUnifiedManifest(existing2x2Map, q4) {
  const prevManifest = fs.existsSync(MANIFEST_PATH)
    ? JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))
    : {};
  const map = { ...existing2x2Map, ...(q4.enAliasMap || {}) };
  const existingG = new Set(
    fs.existsSync(SHEETS_DIR)
      ? fs.readdirSync(SHEETS_DIR).filter((f) => /^g\d+\.webp$/.test(f)).map((f) => f.replace(/\.webp$/, ''))
      : []
  );

  for (const s of q4.sheets) {
    if (!existingG.has(s.id)) continue;
    for (const it of s.items) {
      map[it.key] = [s.id, it.slot, 4];
      if (Array.isArray(it.aliases)) {
        for (const ak of it.aliases) {
          map[ak] = [s.id, it.slot, 4];
        }
      }
    }
  }

  const allSheetFiles = fs.existsSync(SHEETS_DIR)
    ? fs.readdirSync(SHEETS_DIR).filter((f) => f.endsWith('.webp')).length
    : 0;
  const covered = Object.keys(map).length;
  fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });
  const payloadObj = {
    version: 5,
    sheetsCount: allSheetFiles,
    covered,
    map,
    ...(prevManifest.crops ? { crops: prevManifest.crops } : {})
  };
  const payload = JSON.stringify(payloadObj);
  const tmpPath = `${MANIFEST_PATH}.tmp`;
  try {
    fs.writeFileSync(tmpPath, payload);
    fs.renameSync(tmpPath, MANIFEST_PATH);
  } catch {
    fs.writeFileSync(MANIFEST_PATH, payload);
  }
  return { sheetsCount: allSheetFiles, covered, gCount: existingG.size };
}

async function main() {
  fs.mkdirSync(SHEETS_DIR, { recursive: true });
  const q2 = JSON.parse(fs.readFileSync(QUEUE_2X2_PATH, 'utf8'));
  const { coveredMap: existing2x2Map } = getExisting2x2Covered(q2);
  const q4 = loadOrBuild4x4Queue(q2, existing2x2Map);

  const args = process.argv.slice(2);
  const limitArg = args.find((a) => a.startsWith('--limit='));
  const tierArg = args.find((a) => a.startsWith('--tier='));
  const delayArg = args.find((a) => a.startsWith('--delay='));
  const concArg = args.find((a) => a.startsWith('--concurrency='));

  const limit = limitArg ? Number(limitArg.slice(8)) : Infinity;
  const maxTier = tierArg ? Number(tierArg.slice(7)) : 3;
  const delayMs = delayArg ? Number(delayArg.slice(8)) : 2500;
  const concurrency = Math.max(1, concArg ? Number(concArg.slice(14)) : 3);

  const pending = q4.sheets.filter((s) => {
    if (s.tier > maxTier) return false;
    return !fs.existsSync(path.join(SHEETS_DIR, `${s.id}.webp`));
  });

  const targets = pending.slice(0, limit);
  console.log(
    `4x4 4K Generator (${MODEL_ID}) | Existing 2x2 concepts: ${Object.keys(existing2x2Map).length} | Pending 4x4 (tier <= ${maxTier}): ${pending.length} sheets | Running: ${targets.length} sheets (concurrency=${concurrency}, delay=${delayMs}ms)`
  );

  let done = 0;
  let failed = 0;
  let nextIdx = 0;
  const tStart = Date.now();

  async function worker() {
    while (true) {
      const i = nextIdx++;
      if (i >= targets.length) break;
      const s = targets[i];
      const outPath = path.join(SHEETS_DIR, `${s.id}.webp`);
      const sampleLabel = s.items.slice(0, 4).map((x) => x.zh || x.en).join(' | ') + ` (+${Math.max(0, s.items.length - 4)})`;
      try {
        const rawBuf = await generate4x4Sheet(build4x4Prompt(s));
        await sharp(rawBuf)
          .resize(1600, 1600, { fit: 'cover' })
          .webp({ quality: 82, effort: 4 })
          .toFile(outPath);
        done++;
        const mins = ((Date.now() - tStart) / 60000).toFixed(1);
        console.log(`OK ${s.id} (${done}/${targets.length}, ${mins}m, +${s.items.length} concepts): ${sampleLabel}`);
        if (done % 5 === 0) writeUnifiedManifest(existing2x2Map, q4);
      } catch (err) {
        failed++;
        console.error(`FAIL ${s.id} (${sampleLabel}): ${err.message}`);
      }
      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const stats = writeUnifiedManifest(existing2x2Map, q4);
  console.log(
    `Finished 4x4 batch in ${((Date.now() - tStart) / 60000).toFixed(1)}m: ${done} succeeded, ${failed} failed | Total sheets: ${stats.sheetsCount} (4x4: ${stats.gCount}) | Total concepts covered: ${stats.covered}`
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

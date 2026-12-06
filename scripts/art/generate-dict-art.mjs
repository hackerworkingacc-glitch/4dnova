/**
 * 4DNova — Resumable Vertex AI / Nano Banana 2 (gemini-3.1-flash-image) 2x2 Nanyang Art Generator
 * ===============================================================================================
 * Generates authentic Malaysian/Nanyang vintage hand-painted gouache 2x2 quad sheets,
 * converts them to crisp 768x768 WebP (~45 KB each), and updates public/data/dict-art-manifest.json.
 *
 * Authentication (loaded automatically from .env.local or environment):
 *   Option A (Simplest): VERTEX_API_KEY=...   (from "Get API key" in Gemini Platform Studio)
 *   Option B (Service Account): GOOGLE_APPLICATION_CREDENTIALS=path/to/key.sa.json
 *                               VERTEX_PROJECT_ID=project-2e3bed8e-cd31-4846-a47
 *
 * Usage:
 *   node scripts/art/generate-dict-art.mjs --limit=2              # Test 2 quads (8 illustrations)
 *   node scripts/art/generate-dict-art.mjs --tier=1               # Generate all Tier 1 (popular + 大伯公 3D)
 *   node scripts/art/generate-dict-art.mjs --concurrency=4        # Full resumable run
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { GoogleAuth } from 'google-auth-library';

const ROOT = process.cwd();
const QUEUE_PATH = path.join(ROOT, 'scripts', 'art', 'queue.json');
const SHEETS_DIR = path.join(ROOT, 'public', 'images', 'dict-sheets');
const MANIFEST_PATH = path.join(ROOT, 'public', 'data', 'dict-art-manifest.json');
const MODEL_ID = process.env.VERTEX_IMAGE_MODEL || 'gemini-3.1-flash-image';

function loadEnvLocal() {
  for (const fname of ['.env.local', '.env']) {
    const p = path.join(ROOT, fname);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      let val = m[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[m[1]]) process.env[m[1]] = val;
    }
  }
}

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

function buildQuadPrompt(quad) {
  const slots = ['TOP-LEFT', 'TOP-RIGHT', 'BOTTOM-LEFT', 'BOTTOM-RIGHT'];
  const panelLines = quad.items.map((it, idx) => {
    const desc = [it.en, it.zh].filter(Boolean).join(' / ');
    return `- ${slots[idx]} panel: ${desc}`;
  });
  while (panelLines.length < 4) {
    panelLines.push(`- ${slots[panelLines.length]} panel: Lucky golden coin and red lantern on vintage wooden table`);
  }

  return [
    'Create a STRICT 2x2 four-panel square grid illustration sheet (4 equal square panels arranged 2 across by 2 down, meeting cleanly at exact 50% vertical and 50% horizontal center lines with NO outer margins and NO thick borders).',
    'Art style for ALL 4 panels: warm nostalgic Malaysian Nanyang vintage hand-painted editorial gouache & ink-line storybook illustration, rich warm sunlit palette, fine ink contour details, authentic Southeast Asian / Malaysian shophouse everyday atmosphere (wooden shutters, iron grilles, ceramic flowerpots, bamboo steamers, kopitiam textures where natural).',
    'CRITICAL RULES:',
    '1. ABSOLUTELY NO TEXT, NO NUMBERS, NO LETTERS, NO CHINESE CHARACTERS, NO CAPTIONS, NO LABELS, NO WATERMARKS anywhere inside any panel!',
    '2. Each panel must be an edge-to-edge full-bleed square scene occupying its exact 50%x50% quadrant.',
    '3. Keep all subjects family-friendly, tasteful, and vividly recognizable at a glance.',
    'Subjects for the 4 equal square panels:',
    ...panelLines
  ].join('\n');
}

async function generateQuadImageBuffer(prompt) {
  const bearerToken = (process.env.VERTEX_ACCESS_TOKEN || '').trim();
  const projectId = (process.env.VERTEX_PROJECT_ID || 'project-2e3bed8e-cd31-4846-a47').trim();

  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: {
        aspectRatio: '1:1',
        imageSize: '1K'
      }
    }
  };

  const token = bearerToken || (await getAdcBearerToken());
  const url = `https://aiplatform.googleapis.com/v1/projects/${projectId}/locations/global/publishers/google/models/${MODEL_ID}:generateContent`;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
    'x-goog-user-project': projectId
  };

  for (let attempt = 1; attempt <= 5; attempt++) {
    const resp = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90000)
    });

    if (resp.status === 429 || resp.status >= 500) {
      const waitMs = Math.min(30000, 2000 * Math.pow(2, attempt - 1));
      console.warn(`  [HTTP ${resp.status}] backing off ${waitMs}ms (attempt ${attempt}/5)...`);
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }

    const json = await resp.json();
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}: ${JSON.stringify(json).slice(0, 400)}`);
    }

    const parts = json?.candidates?.[0]?.content?.parts || [];
    for (const part of parts) {
      const b64 = part?.inlineData?.data;
      if (b64) return Buffer.from(b64, 'base64');
    }
    throw new Error(`No inlineData image returned: ${JSON.stringify(json).slice(0, 300)}`);
  }
  throw new Error('Exhausted retries after rate limiting / server errors');
}

function writeManifest(queue) {
  const existingSheets = new Set(
    fs.existsSync(SHEETS_DIR)
      ? fs.readdirSync(SHEETS_DIR).filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, ''))
      : []
  );

  // Compact manifest: { sheets: { [conceptKey]: [sheetId, slot] } }
  // e.g. "zh:大伯公": ["q0000", 0]
  const map = {};
  let covered = 0;
  for (const q of queue.quads) {
    if (!existingSheets.has(q.id)) continue;
    for (const it of q.items) {
      map[it.key] = [q.id, it.slot];
      covered++;
    }
  }
  fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify({ version: 1, sheetsCount: existingSheets.size, covered, map }));
  return { sheetsCount: existingSheets.size, covered };
}

async function main() {
  loadEnvLocal();
  if (!fs.existsSync(QUEUE_PATH)) {
    throw new Error('Missing scripts/art/queue.json — run `node scripts/art/build-queue.mjs` first!');
  }
  fs.mkdirSync(SHEETS_DIR, { recursive: true });

  const args = process.argv.slice(2);
  const limitArg = args.find((a) => a.startsWith('--limit='));
  const tierArg = args.find((a) => a.startsWith('--tier='));
  const concArg = args.find((a) => a.startsWith('--concurrency='));

  const limit = limitArg ? Number(limitArg.slice(8)) : Infinity;
  const maxTier = tierArg ? Number(tierArg.slice(7)) : 3;
  const concurrency = Math.max(1, Math.min(8, concArg ? Number(concArg.slice(14)) : 3));

  const queue = JSON.parse(fs.readFileSync(QUEUE_PATH, 'utf8'));
  const pending = queue.quads.filter((q) => {
    if (q.tier > maxTier) return false;
    return !fs.existsSync(path.join(SHEETS_DIR, `${q.id}.webp`));
  });

  const targets = pending.slice(0, limit);
  console.log(
    `Model: ${MODEL_ID} | Pending (tier <= ${maxTier}): ${pending.length} quads | Running: ${targets.length} quads (concurrency=${concurrency})`
  );

  let done = 0;
  let failed = 0;
  let cursor = 0;

  const worker = async (wid) => {
    while (cursor < targets.length) {
      const idx = cursor++;
      const q = targets[idx];
      const outPath = path.join(SHEETS_DIR, `${q.id}.webp`);
      const label = q.items.map((i) => i.zh || i.en).join(' | ');
      try {
        const rawBuf = await generateQuadImageBuffer(buildQuadPrompt(q));
        await sharp(rawBuf)
          .resize(768, 768, { fit: 'cover' })
          .webp({ quality: 80, effort: 4 })
          .toFile(outPath);
        done++;
        console.log(`[W${wid}] OK ${q.id} (${done}/${targets.length}): ${label}`);
        if (done % 10 === 0) writeManifest(queue);
      } catch (err) {
        failed++;
        console.error(`[W${wid}] FAIL ${q.id} (${label}): ${err.message}`);
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, (_, i) => worker(i + 1)));
  const stats = writeManifest(queue);
  console.log(`Finished batch: ${done} succeeded, ${failed} failed | Total live sheets: ${stats.sheetsCount} (${stats.covered} concepts covered)`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

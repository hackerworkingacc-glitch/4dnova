/**
 * 4DNova — Multi-Lane Vertex AI ADC 2x2 Nanyang Hand-Painted Art Generator
 * ========================================================================
 * Uses Google Application Default Credentials (ADC) across multiple Vertex AI
 * regional/model lanes to stay smoothly inside Free Trial RPM limits while
 * maximizing throughput (zero API keys, zero service account key files!).
 *
 * Usage:
 *   node scripts/art/generate-dict-art.mjs --limit=6     # Test all lanes
 *   node scripts/art/generate-dict-art.mjs --tier=1      # Generate Tier 1 (744 quads / 2,976 concepts)
 *   node scripts/art/generate-dict-art.mjs               # Full resumable run (2,931 quads / 11,724 concepts)
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { GoogleAuth } from 'google-auth-library';

const ROOT = process.cwd();
const QUEUE_PATH = path.join(ROOT, 'scripts', 'art', 'queue.json');
const SHEETS_DIR = path.join(ROOT, 'public', 'images', 'dict-sheets');
const MANIFEST_PATH = path.join(ROOT, 'public', 'data', 'dict-art-manifest.json');
const PROJECT_ID = (process.env.VERTEX_PROJECT_ID || 'project-2e3bed8e-cd31-4846-a47').trim();

// 2 independent model lanes (matches Free Trial ~5-6 RPM project ceiling cleanly with near-zero 429s!)
const LANES = [
  { location: 'global', model: 'gemini-3.1-flash-image' },
  { location: 'us-central1', model: 'gemini-2.5-flash-image' }
];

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
    '1. ABSOLUTELY NO TEXT, NO NUMBERS, NO LETTERS, NO CHINESE CHARACTERS, NO CAPTIONS, NO LABELS, NO WATERMARKS anywhere inside any panel (keep signs, tins, books and banners purely decorative with no readable words)!',
    '2. Each panel must be an edge-to-edge full-bleed square scene occupying its exact 50%x50% quadrant.',
    '3. Keep all subjects family-friendly, tasteful, and vividly recognizable at a glance.',
    'Subjects for the 4 equal square panels:',
    ...panelLines
  ].join('\n');
}

function buildEndpointUrl(location, model) {
  const host = location === 'global' ? 'aiplatform.googleapis.com' : `${location}-aiplatform.googleapis.com`;
  return `https://${host}/v1/projects/${PROJECT_ID}/locations/${location}/publishers/google/models/${model}:generateContent`;
}

async function generateQuadOnLane(prompt, lane) {
  const token = await getAdcBearerToken();
  const url = buildEndpointUrl(lane.location, lane.model);
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: { aspectRatio: '1:1' }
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
      signal: AbortSignal.timeout(90000)
    });

    if (resp.status === 429 || resp.status >= 500) {
      const waitMs = Math.min(60000, 10000 * attempt + Math.floor(Math.random() * 3000));
      console.warn(`  [${lane.location}/${lane.model} HTTP ${resp.status}] sleep ${waitMs}ms (${attempt}/8)...`);
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }

    const json = await resp.json();
    if (!resp.ok) {
      const err = new Error(`HTTP ${resp.status}: ${JSON.stringify(json).slice(0, 260)}`);
      err.status = resp.status;
      throw err;
    }

    const parts = json?.candidates?.[0]?.content?.parts || [];
    for (const part of parts) {
      const b64 = part?.inlineData?.data;
      if (b64) return Buffer.from(b64, 'base64');
    }
    throw new Error(`No inlineData returned (${lane.location}): ${JSON.stringify(json).slice(0, 200)}`);
  }
  throw new Error(`Exhausted retries on ${lane.location}/${lane.model}`);
}

function writeManifest(queue) {
  const existingSheets = new Set(
    fs.existsSync(SHEETS_DIR)
      ? fs.readdirSync(SHEETS_DIR).filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, ''))
      : []
  );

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
  if (!fs.existsSync(QUEUE_PATH)) {
    throw new Error('Missing scripts/art/queue.json — run `node scripts/art/build-queue.mjs` first!');
  }
  fs.mkdirSync(SHEETS_DIR, { recursive: true });

  const args = process.argv.slice(2);
  const limitArg = args.find((a) => a.startsWith('--limit='));
  const tierArg = args.find((a) => a.startsWith('--tier='));
  const delayArg = args.find((a) => a.startsWith('--delay='));

  const limit = limitArg ? Number(limitArg.slice(8)) : Infinity;
  const maxTier = tierArg ? Number(tierArg.slice(7)) : 3;
  const laneDelayMs = delayArg ? Number(delayArg.slice(8)) : 18000;

  const queue = JSON.parse(fs.readFileSync(QUEUE_PATH, 'utf8'));
  const pending = queue.quads.filter((q) => {
    if (q.tier > maxTier) return false;
    return !fs.existsSync(path.join(SHEETS_DIR, `${q.id}.webp`));
  });

  const targets = pending.slice(0, limit);
  const activeLanes = LANES.slice(0, Math.min(LANES.length, targets.length || 1));

  console.log(
    `Multi-Lane ADC Generator | Project: ${PROJECT_ID} | Pending (tier <= ${maxTier}): ${pending.length} | Running: ${targets.length} across ${activeLanes.length} lanes (delay=${laneDelayMs}ms)`
  );

  let done = 0;
  let failed = 0;
  let cursor = 0;
  const tStart = Date.now();

  const worker = async (lane, laneIdx) => {
    // Stagger worker startup by 1.2s each so initial burst doesn't collide
    await new Promise((r) => setTimeout(r, laneIdx * 1200));
    let laneBroken = false;

    while (cursor < targets.length && !laneBroken) {
      const idx = cursor++;
      const q = targets[idx];
      const outPath = path.join(SHEETS_DIR, `${q.id}.webp`);
      const label = q.items.map((i) => i.zh || i.en).join(' | ');
      try {
        const rawBuf = await generateQuadOnLane(buildQuadPrompt(q), lane);
        await sharp(rawBuf)
          .resize(640, 640, { fit: 'cover' })
          .webp({ quality: 74, effort: 4 })
          .toFile(outPath);
        done++;
        const mins = ((Date.now() - tStart) / 60000).toFixed(1);
        console.log(`[${lane.location}] OK ${q.id} (${done}/${targets.length}, ${mins}m): ${label}`);
        if (done % 5 === 0) writeManifest(queue);
      } catch (err) {
        if (err.status === 404 || err.status === 403) {
          console.error(`[${lane.location}] Disabling unsupported lane: ${err.message}`);
          // Put item back onto global fallback? Just mark failed so next resumable pass grabs it
          laneBroken = true;
        } else {
          console.error(`[${lane.location}] FAIL ${q.id} (${label}): ${err.message}`);
        }
        failed++;
      }
      if (cursor < targets.length && !laneBroken && laneDelayMs > 0) {
        await new Promise((r) => setTimeout(r, laneDelayMs));
      }
    }
  };

  await Promise.all(activeLanes.map((lane, i) => worker(lane, i)));
  const stats = writeManifest(queue);
  console.log(
    `Finished batch in ${((Date.now() - tStart) / 60000).toFixed(1)}m: ${done} succeeded, ${failed} failed | Total live sheets: ${stats.sheetsCount} (${stats.covered} concepts covered)`
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

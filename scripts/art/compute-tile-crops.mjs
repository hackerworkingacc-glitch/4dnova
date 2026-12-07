import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const SHEETS_DIR = path.resolve('public/images/dict-sheets');
const MANIFEST_PATH = path.resolve('public/data/dict-art-manifest.json');
const VERIFY_OUT = path.resolve(
  'C:/Users/User/.gemini/antigravity/brain/5f497706-a7a8-44a3-bfbc-5feb5f768272/scratch/crop-verify.png'
);

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

// Collect unique sheets and their grid size
const sheetGrid = new Map();
for (const [, val] of Object.entries(manifest.map)) {
  const [sheetId, , grid = 2] = val;
  if (!sheetGrid.has(sheetId)) sheetGrid.set(sheetId, grid);
}

function classifyLine(data, W, isHorizontal, fixedCoord, start, end) {
  let whiteCount = 0;
  let creamCount = 0;
  let darkCount = 0;
  let sumR = 0, sumG = 0, sumB = 0;
  let sumR2 = 0, sumG2 = 0, sumB2 = 0;
  const n = end - start;
  if (n <= 0) return { isWhite: false, isLightUniform: false, isDark: false, isUniform: false, meanLum: 128 };

  for (let p = start; p < end; p++) {
    const x = isHorizontal ? p : fixedCoord;
    const y = isHorizontal ? fixedCoord : p;
    const idx = (y * W + x) * 3;
    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    if (r >= 230 && g >= 230 && b >= 230 && (maxC - minC) <= 24) whiteCount++;
    if (r >= 215 && g >= 205 && b >= 185 && (maxC - minC) <= 38) creamCount++;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum <= 85) darkCount++;
    sumR += r; sumG += g; sumB += b;
    sumR2 += r * r; sumG2 += g * g; sumB2 += b * b;
  }

  const mR = sumR / n, mG = sumG / n, mB = sumB / n;
  const stdR = Math.sqrt(Math.max(0, sumR2 / n - mR * mR));
  const stdG = Math.sqrt(Math.max(0, sumG2 / n - mG * mG));
  const stdB = Math.sqrt(Math.max(0, sumB2 / n - mB * mB));
  const maxStd = Math.max(stdR, stdG, stdB);
  const meanLum = 0.299 * mR + 0.587 * mG + 0.114 * mB;

  return {
    isWhite: whiteCount / n >= 0.86,
    isLightUniform: (creamCount / n >= 0.88 && maxStd <= 14),
    isDark: darkCount / n >= 0.76,
    isUniform: maxStd <= 14,
    meanLum
  };
}

function detectEdgeInset(data, W, H, x0, y0, x1, y1, side) {
  const tw = x1 - x0;
  const th = y1 - y0;
  const span = side === 'top' || side === 'bottom' ? th : tw;
  const maxScan = Math.round(span * 0.13);
  const padX = Math.round(tw * 0.18);
  const padY = Math.round(th * 0.18);

  const lines = [];
  for (let d = 0; d < maxScan; d++) {
    let info;
    if (side === 'top') info = classifyLine(data, W, true, y0 + d, x0 + padX, x1 - padX);
    else if (side === 'bottom') info = classifyLine(data, W, true, y1 - 1 - d, x0 + padX, x1 - padX);
    else if (side === 'left') info = classifyLine(data, W, false, x0 + d, y0 + padY, y1 - padY);
    else info = classifyLine(data, W, false, x1 - 1 - d, y0 + padY, y1 - padY);
    lines.push(info);
  }

  // Phase 1: Check for a neighbor's dark seam right at d=0..4 followed by a white/light gutter,
  // OR a white/light gutter starting at d=0, optionally followed by a colored/dark panel frame!
  let d = 0;

  // Step 1a: Skip neighbor's dark edge line right on the seam (at most 5px) ONLY if followed by white/light gutter
  let seamDark = 0;
  while (seamDark < Math.min(6, maxScan) && (lines[seamDark].isDark || (lines[seamDark].isUniform && lines[seamDark].meanLum < 170))) {
    seamDark++;
  }
  if (seamDark > 0 && seamDark < maxScan && (lines[seamDark].isWhite || lines[seamDark].isLightUniform)) {
    d = seamDark;
  }

  // Step 1b: Walk through white / light-paper gutter
  const gutterStart = d;
  while (d < maxScan && (lines[d].isWhite || lines[d].isLightUniform)) {
    d++;
  }
  const sawWhiteGutter = d > gutterStart;

  if (sawWhiteGutter) {
    // Allow 1-2px anti-aliasing transition right after white gutter
    let aa = d;
    while (aa < Math.min(d + 2, maxScan) && lines[aa].isUniform && !lines[aa].isDark && !lines[aa].isWhite) {
      aa++;
    }
    // Check for an optional uniform colored border band + thin dark frame line right after the white gutter
    let cur = aa;
    const maxFrameSpan = Math.max(14, Math.round(span * 0.055));
    let sawDarkFrame = false;
    while (cur < maxScan && (cur - d) < maxFrameSpan) {
      const L = lines[cur];
      if (L.isDark) {
        sawDarkFrame = true;
        cur++;
      } else if (sawDarkFrame) {
        // We just exited the dark frame line! Stop immediately!
        break;
      } else if (L.isUniform && !L.isWhite && !L.isLightUniform) {
        // Uniform colored frame band (e.g. orange/brown/gold frame around tile)
        cur++;
      } else {
        break;
      }
    }

    if (sawDarkFrame) {
      return Math.min(maxScan, cur + 2);
    }
    // No dark frame after white gutter: if white ended before maxScan - 3, trim white + any thin uniform frame
    if (d < maxScan - 3) {
      return Math.min(Math.round(span * 0.11), cur + 2);
    }
    // Entire 13% scan was white with no dark frame -> intentional white background scene
    return 0;
  }

  // Phase 2: No white gutter at edge; check for a thin dark divider line right on the tile seam (1..10px)
  if (seamDark > 0 && seamDark <= Math.max(8, Math.round(span * 0.025))) {
    return seamDark + 2;
  }

  return 0;
}

const DEFAULT_BLEED = 0.016; // 1.6% clean minimum bleed on all 4 sides

async function main() {
  const entries = [...sheetGrid.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const crops = {};
  let totalTiles = 0;
  let customCrops = 0;
  let qCustom = 0;
  let gCustom = 0;

  const BATCH = 16;
  for (let i = 0; i < entries.length; i += BATCH) {
    const batch = entries.slice(i, i + BATCH);
    await Promise.all(batch.map(async ([sheetId, grid]) => {
      const fp = path.join(SHEETS_DIR, `${sheetId}.webp`);
      if (!fs.existsSync(fp)) return;
      const { data, info } = await sharp(fp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const W = info.width, H = info.height;
      const cellW = W / grid, cellH = H / grid;

      for (let slot = 0; slot < grid * grid; slot++) {
        const row = Math.floor(slot / grid);
        const col = slot % grid;
        const x0 = Math.round(col * cellW);
        const y0 = Math.round(row * cellH);
        const x1 = Math.round((col + 1) * cellW);
        const y1 = Math.round((row + 1) * cellH);

        const rawT = detectEdgeInset(data, W, H, x0, y0, x1, y1, 'top');
        const rawB = detectEdgeInset(data, W, H, x0, y0, x1, y1, 'bottom');
        const rawL = detectEdgeInset(data, W, H, x0, y0, x1, y1, 'left');
        const rawR = detectEdgeInset(data, W, H, x0, y0, x1, y1, 'right');

        const minPxX = Math.ceil(cellW * DEFAULT_BLEED);
        const minPxY = Math.ceil(cellH * DEFAULT_BLEED);

        const inT = Math.max(minPxY, rawT);
        const inB = Math.max(minPxY, rawB);
        const inL = Math.max(minPxX, rawL);
        const inR = Math.max(minPxX, rawR);

        totalTiles++;
        // Only save custom crop when at least one side needed MORE than default bleed!
        if (rawT > minPxY || rawB > minPxY || rawL > minPxX || rawR > minPxX) {
          const nx0 = (x0 + inL) / W;
          const nx1 = (x1 - inR) / W;
          const ny0 = (y0 + inT) / H;
          const ny1 = (y1 - inB) / H;
          const cw = nx1 - nx0;
          const ch = ny1 - ny0;
          const s = Math.min(cw, ch);
          const cx = nx0 + (cw - s) / 2;
          const cy = ny0 + (ch - s) / 2;

          crops[`${sheetId}:${slot}`] = [
            Math.round(cx * 10000),
            Math.round(cy * 10000),
            Math.round(s * 10000)
          ];
          customCrops++;
          if (grid === 2) qCustom++;
          else gCustom++;
        }
      }
    }));
  }

  // Sort keys deterministically
  const sortedCrops = {};
  for (const k of Object.keys(crops).sort()) {
    sortedCrops[k] = crops[k];
  }

  manifest.crops = sortedCrops;
  manifest.version = 4;

  const tmp = MANIFEST_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(manifest));
  fs.renameSync(tmp, MANIFEST_PATH);

  const sizeKB = Math.round(fs.statSync(MANIFEST_PATH).size / 1024);
  console.log(`Done! Scanned ${totalTiles} tiles across ${entries.length} sheets.`);
  console.log(`Saved ${customCrops} precision crop boxes (2x2: ${qCustom}, 4x4: ${gCustom}).`);
  console.log(`Updated manifest size: ${sizeKB} KB`);
  console.log('Sample g0181 crops:', {
    'g0181:0': sortedCrops['g0181:0'],
    'g0181:2': sortedCrops['g0181:2'],
    'g0181:3': sortedCrops['g0181:3'],
    'g0181:6': sortedCrops['g0181:6']
  });

  // Render visual verification strip of 8 tricky tiles (g0181:0,2,3,6 and g0002:0,3 and q0000:0 and g0429:2)
  const testTiles = [
    ['g0181', 3, 4],
    ['g0181', 2, 4],
    ['g0181', 0, 4],
    ['g0181', 6, 4],
    ['g0002', 0, 4],
    ['g0002', 3, 4],
    ['g0429', 2, 4],
    ['q0276', 1, 2]
  ];
  const composites = [];
  for (let i = 0; i < testTiles.length; i++) {
    const [sid, slot, grid] = testTiles[i];
    const fp = path.join(SHEETS_DIR, `${sid}.webp`);
    const meta = await sharp(fp).metadata();
    const W = meta.width, H = meta.height;
    const crop = sortedCrops[`${sid}:${slot}`];
    let left, top, size;
    if (crop) {
      left = Math.round((crop[0] / 10000) * W);
      top = Math.round((crop[1] / 10000) * H);
      size = Math.round((crop[2] / 10000) * W);
    } else {
      const cell = W / grid;
      const col = slot % grid, row = Math.floor(slot / grid);
      const bleed = Math.ceil(cell * DEFAULT_BLEED);
      left = Math.round(col * cell) + bleed;
      top = Math.round(row * cell) + bleed;
      size = Math.round(cell) - bleed * 2;
    }
    const tileBuf = await sharp(fp)
      .extract({ left, top, width: Math.min(size, W - left), height: Math.min(size, H - top) })
      .resize(240, 240)
      .png()
      .toBuffer();
    const gx = (i % 4) * 260 + 20;
    const gy = Math.floor(i / 4) * 260 + 20;
    composites.push({ input: tileBuf, left: gx, top: gy });
  }
  fs.mkdirSync(path.dirname(VERIFY_OUT), { recursive: true });
  await sharp({
    create: { width: 4 * 260 + 20, height: 2 * 260 + 20, channels: 4, background: { r: 30, g: 34, b: 42, alpha: 1 } }
  })
    .composite(composites)
    .png()
    .toFile(VERIFY_OUT);
  console.log('Saved visual verification grid to', VERIFY_OUT);
}

main().catch(err => { console.error(err); process.exit(1); });

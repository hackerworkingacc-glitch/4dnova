import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const SHEETS_DIR = path.resolve('public/images/dict-sheets');
const MANIFEST_PATH = path.resolve('public/data/dict-art-manifest.json');

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

// Group sheets & grid sizes from manifest
const sheetGrid = new Map();
for (const [, val] of Object.entries(manifest.map)) {
  const [sheetId, , grid = 2] = val;
  if (!sheetGrid.has(sheetId)) sheetGrid.set(sheetId, grid);
}

// Helper: analyze a scanline (array of RGB triples along middle 70% of tile edge)
function classifyLine(data, W, isHorizontal, fixedCoord, start, end) {
  let whiteCount = 0;
  let darkCount = 0;
  let sumR = 0, sumG = 0, sumB = 0;
  let sumR2 = 0, sumG2 = 0, sumB2 = 0;
  const n = end - start;
  if (n <= 0) return { isWhite: false, isDark: false, isUniform: false, meanLum: 128 };

  for (let p = start; p < end; p++) {
    const x = isHorizontal ? p : fixedCoord;
    const y = isHorizontal ? fixedCoord : p;
    const idx = (y * W + x) * 3;
    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    if (r >= 232 && g >= 232 && b >= 232 && (maxC - minC) <= 22) whiteCount++;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum <= 75) darkCount++;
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
    isWhite: whiteCount / n >= 0.88,
    isDark: darkCount / n >= 0.78,
    isUniform: maxStd <= 12,
    meanLum
  };
}

// Detect exact inset (in pixels) from one edge of a tile
function detectEdgeInset(data, W, H, x0, y0, x1, y1, side) {
  const tw = x1 - x0;
  const th = y1 - y0;
  const maxScan = Math.round((side === 'top' || side === 'bottom' ? th : tw) * 0.12);
  // Sample middle 64% of the edge so rounded corners or adjacent lines don't disturb us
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

  // Pattern A: White/uniform gutter followed by dark frame line (classic panel border like g0181!)
  // Look for dark line anywhere in 0..maxScan where everything before it is white/uniform/dark
  let lastDarkEnd = -1;
  let sawBorderBefore = true;
  for (let d = 0; d < maxScan; d++) {
    const L = lines[d];
    if (L.isDark) {
      // consume contiguous dark pixels (plus 1px anti-aliasing transition)
      let e = d;
      while (e < maxScan && (lines[e].isDark || (e - d < 10 && lines[e].meanLum < 150 && lines[e].isUniform))) {
        e++;
      }
      if (sawBorderBefore) {
        lastDarkEnd = e;
        d = e - 1;
      } else {
        break;
      }
    } else if (L.isWhite || (L.isUniform && L.meanLum > 215)) {
      continue;
    } else {
      sawBorderBefore = false;
      break;
    }
  }

  if (lastDarkEnd > 0) {
    // Trim right past the dark frame + 2px anti-aliasing bleed
    return { inset: Math.min(maxScan, lastDarkEnd + 2), reason: 'gutter+frame' };
  }

  // Pattern B: Pure white / light uniform margin with NO dark frame (e.g., white border around art)
  let whiteRun = 0;
  while (whiteRun < maxScan && (lines[whiteRun].isWhite || (lines[whiteRun].isUniform && lines[whiteRun].meanLum > 225))) {
    whiteRun++;
  }
  // If the ENTIRE 12% scan is pure white, it's likely an intentional white-background drawing -> only apply default 1.5% seam bleed
  if (whiteRun > 0 && whiteRun < maxScan - 2) {
    return { inset: whiteRun + 2, reason: 'white-margin' };
  }

  // Pattern C: Pure dark/black divider line right on the seam (0..12px)
  let darkRun = 0;
  while (darkRun < Math.min(14, maxScan) && lines[darkRun].isDark) {
    darkRun++;
  }
  if (darkRun > 0) {
    return { inset: darkRun + 2, reason: 'dark-seam' };
  }

  return { inset: 0, reason: 'clean' };
}

async function main() {
  const entries = [...sheetGrid.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  console.log(`Auditing ${entries.length} sheets...`);

  let totalTiles = 0;
  let tilesWithBorders = 0;
  let sheetsWithBorders = 0;
  const reasonCounts = { 'gutter+frame': 0, 'white-margin': 0, 'dark-seam': 0, clean: 0 };
  const worstExamples = [];

  // Process in small batches for speed
  const BATCH = 16;
  for (let i = 0; i < entries.length; i += BATCH) {
    const batch = entries.slice(i, i + BATCH);
    await Promise.all(batch.map(async ([sheetId, grid]) => {
      const fp = path.join(SHEETS_DIR, `${sheetId}.webp`);
      if (!fs.existsSync(fp)) return;
      const { data, info } = await sharp(fp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const W = info.width, H = info.height;
      const cellW = W / grid, cellH = H / grid;

      let sheetHasBorder = false;
      for (let slot = 0; slot < grid * grid; slot++) {
        const row = Math.floor(slot / grid);
        const col = slot % grid;
        const x0 = Math.round(col * cellW);
        const y0 = Math.round(row * cellH);
        const x1 = Math.round((col + 1) * cellW);
        const y1 = Math.round((row + 1) * cellH);

        const top = detectEdgeInset(data, W, H, x0, y0, x1, y1, 'top');
        const bottom = detectEdgeInset(data, W, H, x0, y0, x1, y1, 'bottom');
        const left = detectEdgeInset(data, W, H, x0, y0, x1, y1, 'left');
        const right = detectEdgeInset(data, W, H, x0, y0, x1, y1, 'right');

        totalTiles++;
        const maxPct = Math.max(
          top.inset / cellH,
          bottom.inset / cellH,
          left.inset / cellW,
          right.inset / cellW
        );
        // Anything beyond our old 1.5% trim was visibly leaking white/black border!
        if (maxPct > 0.016) {
          tilesWithBorders++;
          sheetHasBorder = true;
          for (const side of [top, bottom, left, right]) {
            if (side.inset > 0) reasonCounts[side.reason]++;
          }
          if (worstExamples.length < 25 || sheetId === 'g0181') {
            worstExamples.push({
              sheetId, grid, slot,
              pct: {
                t: +(top.inset / cellH * 100).toFixed(1),
                b: +(bottom.inset / cellH * 100).toFixed(1),
                l: +(left.inset / cellW * 100).toFixed(1),
                r: +(right.inset / cellW * 100).toFixed(1)
              },
              reasons: [top.reason, bottom.reason, left.reason, right.reason]
            });
          }
        }
      }
      if (sheetHasBorder) sheetsWithBorders++;
    }));
  }

  console.log('\n=== FULL 1,089-SHEET BORDER AUDIT ===');
  console.log(`Total tiles scanned: ${totalTiles}`);
  console.log(`Sheets with visible border (>1.6%): ${sheetsWithBorders} / ${entries.length}`);
  console.log(`Tiles with visible border (>1.6%): ${tilesWithBorders} / ${totalTiles} (${(tilesWithBorders / totalTiles * 100).toFixed(1)}%)`);
  console.log('Edge reasons:', reasonCounts);
  console.log('\nSample detected bordered tiles (including g0181):');
  for (const ex of worstExamples.filter(e => e.sheetId === 'g0181').slice(0, 4)) {
    console.log('  [g0181]', JSON.stringify(ex));
  }
  for (const ex of worstExamples.filter(e => e.sheetId !== 'g0181').slice(0, 12)) {
    console.log('  [sample]', JSON.stringify(ex));
  }
}

main().catch(err => { console.error(err); process.exit(1); });

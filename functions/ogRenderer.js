const fs = require('node:fs');
const path = require('node:path');

// Configure Fontconfig BEFORE requiring sharp so Linux Cloud Functions renders NotoSansCJKsc-Bold.otf crisply.
const FONTS_DIR = path.join(__dirname, 'fonts');
const FONTCONFIG_FILE = '/tmp/4dnova-fonts.conf';
try {
  if (fs.existsSync(FONTS_DIR)) {
    fs.writeFileSync(
      FONTCONFIG_FILE,
      `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>${FONTS_DIR}</dir>
  <cachedir>/tmp/fc-cache</cachedir>
</fontconfig>`,
      'utf8'
    );
    process.env.FONTCONFIG_FILE = FONTCONFIG_FILE;
    process.env.FONTCONFIG_PATH = '/tmp';
  }
} catch {
  // Ignore on non-Linux hosts
}

const sharp = require('sharp');
const {
  BASE_URL,
  formatDisplayDate,
  fetchBufferSafe,
  getSheetBufferCached
} = require('./ogData');

const LOGO_CACHE = new Map();
const RESIZED_LOGO_CACHE = new Map();

function getLogoPng(opCode) {
  if (!LOGO_CACHE.has(opCode)) {
    const file = path.join(__dirname, 'assets', 'logos', `${opCode}.png`);
    if (fs.existsSync(file)) {
      LOGO_CACHE.set(opCode, fs.readFileSync(file));
    } else {
      LOGO_CACHE.set(opCode, null);
    }
  }
  return LOGO_CACHE.get(opCode);
}

async function getRoundedLogoBadgePng(opCode, size = 44) {
  const cacheKey = `${opCode}:${size}`;
  if (RESIZED_LOGO_CACHE.has(cacheKey)) {
    return RESIZED_LOGO_CACHE.get(cacheKey);
  }
  const raw = getLogoPng(opCode);
  if (!raw) return null;
  try {
    const resized = await sharp(raw)
      .resize(size, size, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
      .png()
      .toBuffer();
    const mask = Buffer.from(
      `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="${size}" height="${size}" rx="9" ry="9" fill="#FFFFFF"/></svg>`
    );
    const out = await sharp(resized)
      .composite([{ input: mask, blend: 'dest-in' }])
      .png()
      .toBuffer();
    RESIZED_LOGO_CACHE.set(cacheKey, out);
    return out;
  } catch {
    return null;
  }
}

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const FONT_STACK = `'Noto Sans CJK SC', 'Noto Sans SC', 'Microsoft YaHei UI', 'PingFang SC', 'Segoe UI', Arial, sans-serif`;
const MONO_STACK = `'JetBrains Mono', 'Noto Sans CJK SC', 'Consolas', monospace`;

async function renderOperatorOgJpg({ opCode, meta, draw, isZh }) {
  const title = isZh ? meta.labelZh : meta.labelEn;
  const dateDisplay = formatDisplayDate(draw.DD, isZh);
  const subMeta = draw.DN ? `${dateDisplay}  ·  ${draw.DN}` : dateDisplay;

  const specSlots =
    Array.isArray(draw.specials) && draw.specials.length > 0
      ? draw.specials
      : Array(opCode === 'M' || opCode === 'T' ? 13 : 10).fill('----');
  const consSlots =
    Array.isArray(draw.consolations) && draw.consolations.length > 0
      ? draw.consolations
      : Array(10).fill('----');

  const isSpec13 = specSlots.length > 10;
  const specGrid = isSpec13
    ? [
        ...specSlots.slice(0, 10),
        '',
        specSlots[10] || '----',
        specSlots[11] || '----',
        specSlots[12] || '----',
        ''
      ]
    : specSlots.slice(0, 10);

  const gridX = 42;
  const gridW = 1116;
  const colW = gridW / 5;
  const podiumColW = gridW / 3;

  const podiumY = 108;
  const podiumHeadH = 34;
  const podiumBodyH = 78;
  const podiumH = podiumHeadH + podiumBodyH; // ends 220

  const specY = 232;
  const specHeadH = 30;
  const specRows = isSpec13 ? 3 : 2;
  const specRowH = isSpec13 ? 42 : 58;
  const specBoxH = specHeadH + specRows * specRowH; // 388 (13) or 378 (10)

  const consY = specY + specBoxH + 12; // 400 (13) or 390 (10)
  const consHeadH = 30;
  const consRowH = isSpec13 ? 48 : 58;
  const consBoxH = consHeadH + 2 * consRowH; // 526 (13) or 536 (10)

  const specFontSize = isSpec13 ? 34 : 38;
  const consFontSize = isSpec13 ? 35 : 38;

  const liveBadge = draw.isLive
    ? `<rect x="816" y="36" width="114" height="40" rx="20" fill="#0F1218" fill-opacity="0.9"/>
       <circle cx="841" cy="56" r="6" fill="#34D399"/>
       <text x="859" y="63" font-family="${FONT_STACK}" font-size="19" font-weight="800" fill="#FFFFFF">LIVE</text>`
    : '';

  const renderGridCells = (cells, baseY, headerH, rowH, rowsCount, fontSize) => {
    const hLines = Array.from({ length: rowsCount - 1 }, (_, r) => {
      const ly = baseY + headerH + (r + 1) * rowH;
      return `<line x1="${gridX}" y1="${ly}" x2="${gridX + gridW}" y2="${ly}" stroke="#EFECE4" stroke-width="1.5"/>`;
    }).join('');

    const vLines = [1, 2, 3, 4].map((c) => {
      const lx = gridX + c * colW;
      return `<line x1="${lx}" y1="${baseY + headerH}" x2="${lx}" y2="${baseY + headerH + rowsCount * rowH}" stroke="#EFECE4" stroke-width="1.5"/>`;
    }).join('');

    const texts = cells
      .map((val, idx) => {
        if (!val) return '';
        const col = idx % 5;
        const row = Math.floor(idx / 5);
        const cx = gridX + col * colW + colW / 2;
        const cy = baseY + headerH + row * rowH + rowH / 2 + fontSize * 0.34;
        const isPending = val === '----';
        return `<text x="${cx}" y="${cy}" text-anchor="middle" font-family="${MONO_STACK}" font-size="${fontSize}" font-weight="800" letter-spacing="2" fill="${isPending ? '#B8B0A0' : '#111827'}">${esc(val)}</text>`;
      })
      .join('');

    return hLines + vLines + texts;
  };

  const podiumCols = [
    { label: isZh ? '首奖 · 1ST' : '1ST PRIZE', val: draw.P1, labelColor: '#F0CB75' },
    { label: isZh ? '二奖 · 2ND' : '2ND PRIZE', val: draw.P2, labelColor: '#FFFFFF' },
    { label: isZh ? '三奖 · 3RD' : '3RD PRIZE', val: draw.P3, labelColor: '#FFFFFF' }
  ];

  const svg = `
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="#F7F5F0"/>

  <!-- Single Unified Card -->
  <rect x="24" y="16" width="1152" height="598" rx="22" fill="#FFFFFF" stroke="#E5DFD2" stroke-width="2"/>

  <!-- Top Operator Header Band -->
  <path d="M24 38 C24 25 36 16 50 16 L1150 16 C1164 16 1176 25 1176 38 L1176 96 L24 96 Z" fill="${meta.accentHex}"/>

  <!-- Logo White Backing Box -->
  <rect x="42" y="25" width="62" height="62" rx="14" fill="#FFFFFF"/>

  <!-- Operator Name & Date -->
  <text x="120" y="53" font-family="${FONT_STACK}" font-size="32" font-weight="800" fill="${meta.headerTextHex}">${esc(title)}</text>
  <text x="120" y="81" font-family="${FONT_STACK}" font-size="19" font-weight="700" fill="${meta.headerTextHex}" fill-opacity="0.92">${esc(subMeta)}</text>

  ${liveBadge}

  <!-- Brand Pill on Right -->
  <rect x="946" y="36" width="212" height="40" rx="20" fill="#0F1218"/>
  <text x="1052" y="63" text-anchor="middle" font-family="${FONT_STACK}" font-size="18" font-weight="800" fill="#F0CB75">${isZh ? '4D星耀直播' : '4DNova Live'}</text>

  <!-- Section 1: Unified Top 3 Podium -->
  <rect x="${gridX}" y="${podiumY}" width="${gridW}" height="${podiumH}" rx="14" fill="#FFFFFF" stroke="#E5DFD2" stroke-width="2"/>
  <path d="M${gridX} ${podiumY + 14} C${gridX} ${podiumY + 6} ${gridX + 8} ${podiumY} ${gridX + 16} ${podiumY} L${gridX + gridW - 16} ${podiumY} C${gridX + gridW - 8} ${podiumY} ${gridX + gridW} ${podiumY + 6} ${gridX + gridW} ${podiumY + 14} L${gridX + gridW} ${podiumY + podiumHeadH} L${gridX} ${podiumY + podiumHeadH} Z" fill="#0F1218"/>
  <line x1="${gridX + podiumColW}" y1="${podiumY}" x2="${gridX + podiumColW}" y2="${podiumY + podiumH}" stroke="#E5DFD2" stroke-width="1.5"/>
  <line x1="${gridX + podiumColW * 2}" y1="${podiumY}" x2="${gridX + podiumColW * 2}" y2="${podiumY + podiumH}" stroke="#E5DFD2" stroke-width="1.5"/>
  <line x1="${gridX + podiumColW}" y1="${podiumY + 6}" x2="${gridX + podiumColW}" y2="${podiumY + podiumHeadH - 6}" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="1.5"/>
  <line x1="${gridX + podiumColW * 2}" y1="${podiumY + 6}" x2="${gridX + podiumColW * 2}" y2="${podiumY + podiumHeadH - 6}" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="1.5"/>
  ${podiumCols
    .map((col, idx) => {
      const cx = gridX + idx * podiumColW + podiumColW / 2;
      const isPending = !col.val || col.val === '----';
      return `
        <text x="${cx}" y="${podiumY + 24}" text-anchor="middle" font-family="${FONT_STACK}" font-size="19" font-weight="800" fill="${col.labelColor}">${esc(col.label)}</text>
        <text x="${cx}" y="${podiumY + podiumHeadH + 59}" text-anchor="middle" font-family="${MONO_STACK}" font-size="60" font-weight="800" letter-spacing="4" fill="${isPending ? '#B8B0A0' : '#0F1218'}">${esc(col.val || '----')}</text>
      `;
    })
    .join('')}

  <!-- Section 2: Special -->
  <rect x="${gridX}" y="${specY}" width="${gridW}" height="${specBoxH}" rx="14" fill="#FFFFFF" stroke="#E5DFD2" stroke-width="2"/>
  <path d="M${gridX} ${specY + 14} C${gridX} ${specY + 6} ${gridX + 8} ${specY} ${gridX + 16} ${specY} L${gridX + gridW - 16} ${specY} C${gridX + gridW - 8} ${specY} ${gridX + gridW} ${specY + 6} ${gridX + gridW} ${specY + 14} L${gridX + gridW} ${specY + specHeadH} L${gridX} ${specY + specHeadH} Z" fill="#0F1218"/>
  <text x="600" y="${specY + 22}" text-anchor="middle" font-family="${FONT_STACK}" font-size="18" font-weight="800" letter-spacing="2" fill="#FFFFFF">${isZh ? '特别奖 · SPECIAL' : 'SPECIAL'}</text>
  ${renderGridCells(specGrid, specY, specHeadH, specRowH, specRows, specFontSize)}

  <!-- Section 3: Consolation -->
  <rect x="${gridX}" y="${consY}" width="${gridW}" height="${consBoxH}" rx="14" fill="#FFFFFF" stroke="#E5DFD2" stroke-width="2"/>
  <path d="M${gridX} ${consY + 14} C${gridX} ${consY + 6} ${gridX + 8} ${consY} ${gridX + 16} ${consY} L${gridX + gridW - 16} ${consY} C${gridX + gridW - 8} ${consY} ${gridX + gridW} ${consY + 6} ${gridX + gridW} ${consY + 14} L${gridX + gridW} ${consY + consHeadH} L${gridX} ${consY + consHeadH} Z" fill="#0F1218"/>
  <text x="600" y="${consY + 22}" text-anchor="middle" font-family="${FONT_STACK}" font-size="18" font-weight="800" letter-spacing="2" fill="#FFFFFF">${isZh ? '安慰奖 · CONSOLATION' : 'CONSOLATION'}</text>
  ${renderGridCells(consSlots, consY, consHeadH, consRowH, 2, consFontSize)}

  <!-- Bottom Obsidian Watermark Strip -->
  <rect x="${gridX}" y="554" width="${gridW}" height="44" rx="12" fill="#0F1218"/>
  <polygon points="72,564 75,573 84,576 75,579 72,588 69,579 60,576 69,573" fill="#E6B958"/>
  <text x="96" y="583" font-family="${FONT_STACK}" font-size="19" font-weight="800" fill="#E6B958">${isZh ? '4D星耀 · 实时开彩与42年历史' : '4DNova · Real-Time 4D Results &amp; 42-Year Archive'}</text>
  <text x="1138" y="583" text-anchor="end" font-family="${MONO_STACK}" font-size="18" font-weight="700" fill="#D1D5DB">dresults-4f6ef.web.app</text>
</svg>`;

  const logoBuf = getLogoPng(opCode);
  let pipeline = sharp(Buffer.from(svg));
  if (logoBuf) {
    const resizedLogo = await sharp(logoBuf).resize(54, 54, { fit: 'contain' }).png().toBuffer();
    pipeline = pipeline.composite([{ input: resizedLogo, top: 29, left: 46 }]);
  }
  return pipeline.resize(1200, 630).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
}

async function renderRoundedIllustPng(item, targetSize = 184) {
  try {
    let rawBuf = null;
    if (item.overridePath) {
      const localOverride = path.join(__dirname, 'dict-overrides', path.basename(item.overridePath));
      let buf = null;
      if (fs.existsSync(localOverride)) {
        buf = fs.readFileSync(localOverride);
      } else {
        buf = await fetchBufferSafe(`${BASE_URL}${item.overridePath}`);
      }
      if (buf) {
        rawBuf = await sharp(buf).resize(targetSize, targetSize, { fit: 'cover' }).png().toBuffer();
      }
    } else if (item.artHit && item.artHit[0]) {
      const [sheetId, slot = 0, grid = 2] = item.artHit;
      const sheetBuf = await getSheetBufferCached(sheetId);
      if (sheetBuf) {
        const meta = await sharp(sheetBuf).metadata();
        const w = meta.width || 1024;
        const h = meta.height || 1024;
        let left = 0;
        let top = 0;
        let boxSize = Math.round(Math.min(w, h) * 0.48);

        if (item.crop && item.crop[2] > 0 && item.crop[2] < 10000) {
          left = Math.round((item.crop[0] / 10000) * w);
          top = Math.round((item.crop[1] / 10000) * h);
          boxSize = Math.round((item.crop[2] / 10000) * Math.min(w, h));
        } else if (grid === 4) {
          const row = Math.floor(slot / 4);
          const col = slot % 4;
          const posPct = [0.0052, 0.3351, 0.6649, 0.9948];
          const s = 100 / 414;
          left = Math.round((posPct[col] || 0.0052) * (1 - s) * w);
          top = Math.round((posPct[row] || 0.0052) * (1 - s) * h);
          boxSize = Math.round(s * Math.min(w, h));
        } else {
          const row = Math.floor(slot / 2);
          const col = slot % 2;
          const posPct = [0.01, 0.99];
          const s = 100 / 207;
          left = Math.round((posPct[col] || 0.01) * (1 - s) * w);
          top = Math.round((posPct[row] || 0.01) * (1 - s) * h);
          boxSize = Math.round(s * Math.min(w, h));
        }

        left = Math.max(0, Math.min(w - 2, left));
        top = Math.max(0, Math.min(h - 2, top));
        const ew = Math.max(2, Math.min(w - left, boxSize));
        const eh = Math.max(2, Math.min(h - top, boxSize));

        rawBuf = await sharp(sheetBuf)
          .extract({ left, top, width: ew, height: eh })
          .resize(targetSize, targetSize, { fit: 'cover' })
          .png()
          .toBuffer();
      }
    }

    if (!rawBuf) return null;
    const mask = Buffer.from(
      `<svg width="${targetSize}" height="${targetSize}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="${targetSize}" height="${targetSize}" rx="12" ry="12" fill="#FFFFFF"/></svg>`
    );
    return await sharp(rawBuf)
      .composite([{ input: mask, blend: 'dest-in' }])
      .png()
      .toBuffer();
  } catch {
    return null;
  }
}

function wrapTextLines(str, maxChars = 14) {
  const clean = String(str || '').trim();
  if (!clean) return ['—'];
  const isCjk = /[\u4e00-\u9fff]/.test(clean);
  const limit = isCjk ? Math.min(8, maxChars) : maxChars;
  if (clean.length <= limit) return [clean];
  if (!isCjk && clean.includes(' ')) {
    const words = clean.split(/\s+/);
    let line1 = '';
    let idx = 0;
    while (idx < words.length && (line1 ? `${line1} ${words[idx]}` : words[idx]).length <= limit) {
      line1 = line1 ? `${line1} ${words[idx]}` : words[idx];
      idx += 1;
    }
    if (!line1) {
      line1 = clean.slice(0, limit);
      return [line1, clean.slice(limit, limit * 2)];
    }
    const line2 = words.slice(idx).join(' ');
    return line2 ? [line1, line2.slice(0, limit + 2) + (line2.length > limit + 2 ? '…' : '')] : [line1];
  }
  const line1 = clean.slice(0, limit);
  const rest = clean.slice(limit);
  return [line1, rest.slice(0, limit) + (rest.length > limit ? '…' : '')];
}

const { OP_META } = require('./ogData');

const OP_COMPACT_MAP = {
  M: { en: 'Magnum', zh: '万能' },
  D: { en: 'Damacai', zh: '大马彩' },
  T: { en: 'Toto', zh: '多多' },
  G: { en: 'GD Lotto', zh: '豪龙' },
  N: { en: '9Lotto', zh: '9Lotto' },
  P: { en: 'Perdana', zh: 'Perdana' },
  H: { en: 'Hari', zh: '天天' },
  K: { en: 'STC 4D', zh: '山打根' },
  B: { en: 'Sabah88', zh: '沙巴88' },
  W: { en: 'Sweep', zh: '砂劳越' },
  S: { en: 'SG 4D', zh: '新加坡' }
};

const OP_STD_MAP = {
  M: { en: 'Magnum', zh: '万能 4D' },
  D: { en: 'Damacai', zh: '大马彩' },
  T: { en: 'SportsToto', zh: '多多 4D' },
  G: { en: 'Grand Dragon', zh: '豪龙 4D' },
  N: { en: 'Nine Lotto', zh: 'Nine Lotto' },
  P: { en: 'Perdana', zh: 'Perdana' },
  H: { en: 'Hari Hari', zh: '天天好运' },
  K: { en: 'Sandakan', zh: '山打根' },
  B: { en: 'Sabah 88', zh: '沙巴 88' },
  W: { en: 'CashSweep', zh: '砂劳越' },
  S: { en: 'Singapore', zh: '新加坡 4D' }
};

async function renderDictOgJpg({ num, items, isZh }) {
  const cols = (items || []).slice(0, 4);
  const startX = 38;
  const colGap = 16;
  const colW = 269; // 4 * 269 + 3 * 16 = 1124 (x: 38..1162)
  const illSize = 236;
  const illPadX = 16;
  const cardTop = 108;
  const cardH = 432;

  // Render 4 cropped Nanyang sprite illustrations in parallel
  const illBuffers = await Promise.all(cols.map((it) => renderRoundedIllustPng(it, illSize)));

  const svg = `
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="#F7F5F0"/>
  <rect x="24" y="16" width="1152" height="598" rx="22" fill="#FFFFFF" stroke="#E5DFD2" stroke-width="2"/>

  <!-- Header -->
  <path d="M24 38 C24 25 36 16 50 16 L1150 16 C1164 16 1176 25 1176 38 L1176 96 L24 96 Z" fill="#0F1218"/>
  <rect x="38" y="25" width="144" height="62" rx="14" fill="#C89B3C"/>
  <text x="110" y="70" text-anchor="middle" font-family="${MONO_STACK}" font-size="44" font-weight="800" letter-spacing="3" fill="#0F1218">${esc(num)}</text>
  <text x="200" y="54" font-family="${FONT_STACK}" font-size="31" font-weight="800" fill="#FFFFFF">${isZh ? `${num} 万字图解大全` : `4D Dictionary · ${num}`}</text>
  <text x="200" y="82" font-family="${FONT_STACK}" font-size="18" font-weight="600" fill="#E6B958">${isZh ? '万能 · 多多 · 大马彩 · 大伯公 3D 手绘万字图对照' : 'Magnum · SportsToto · Damacai · TPK 3D Illustrated Meanings'}</text>

  <!-- 4 Equal Illustrated Columns -->
  ${cols
    .map((item, idx) => {
      const cx = startX + idx * (colW + colGap);
      const title = isZh ? item.zh : item.en;
      const primaryLines = wrapTextLines(isZh ? item.meaningZh : item.meaningEn, 15);
      const subLines = wrapTextLines(isZh ? item.meaningEn : item.meaningZh, 20);
      const hasIll = Boolean(illBuffers[idx]);

      return `
      <g transform="translate(${cx}, ${cardTop})">
        <rect x="0" y="0" width="${colW}" height="${cardH}" rx="18" fill="#FAF8F4" stroke="#E5DFD2" stroke-width="2"/>
        <!-- Top Operator + Number Pill -->
        <circle cx="20" cy="25" r="7" fill="${item.dot}"/>
        <text x="34" y="32" font-family="${FONT_STACK}" font-size="21" font-weight="800" fill="#111827">${esc(title)}</text>
        <rect x="${colW - 74}" y="11" width="60" height="28" rx="8" fill="#0F1218"/>
        <text x="${colW - 44}" y="30" text-anchor="middle" font-family="${MONO_STACK}" font-size="17" font-weight="800" fill="#E6B958">${esc(item.n)}</text>

        <!-- Large Cropped Illustration Frame -->
        <rect x="${illPadX}" y="48" width="${illSize}" height="${illSize}" rx="14" fill="#F3EAD3" stroke="#E6DCC6" stroke-width="1.5"/>
        ${
          !hasIll
            ? `<text x="${colW / 2}" y="178" text-anchor="middle" font-family="${MONO_STACK}" font-size="44" font-weight="800" fill="#9A7020">${esc(item.n)}</text>`
            : ''
        }

        <!-- Annotations Below Illustration -->
        <line x1="16" y1="298" x2="${colW - 16}" y2="298" stroke="#E5DFD2" stroke-width="1.5"/>
        <text x="${colW / 2}" y="335" text-anchor="middle" font-family="${FONT_STACK}" font-size="${primaryLines.length > 1 ? 23 : 27}" font-weight="800" fill="#0F1218">${esc(primaryLines[0])}</text>
        ${primaryLines[1] ? `<text x="${colW / 2}" y="365" text-anchor="middle" font-family="${FONT_STACK}" font-size="23" font-weight="800" fill="#0F1218">${esc(primaryLines[1])}</text>` : ''}
        <text x="${colW / 2}" y="${primaryLines[1] ? 398 : 375}" text-anchor="middle" font-family="${FONT_STACK}" font-size="16" font-weight="600" fill="#6B7280">${esc(subLines[0] || '')}</text>
        ${subLines[1] ? `<text x="${colW / 2}" y="${primaryLines[1] ? 419 : 397}" text-anchor="middle" font-family="${FONT_STACK}" font-size="16" font-weight="600" fill="#6B7280">${esc(subLines[1])}</text>` : ''}
      </g>`;
    })
    .join('')}

  <!-- Footer -->
  <rect x="38" y="554" width="1124" height="44" rx="12" fill="#0F1218"/>
  <polygon points="66,564 69,573 78,576 69,579 66,588 63,579 54,576 63,573" fill="#E6B958"/>
  <text x="90" y="583" font-family="${FONT_STACK}" font-size="19" font-weight="800" fill="#E6B958">${isZh ? '4D星耀 · 31,000+ 手绘南洋万字图解大全' : '4DNova · 31,000+ Illustrated 4D Dream &amp; Number Guide'}</text>
  <text x="1142" y="583" text-anchor="end" font-family="${MONO_STACK}" font-size="18" font-weight="700" fill="#D1D5DB">dresults-4f6ef.web.app</text>
</svg>`;

  const composites = [];
  for (let idx = 0; idx < cols.length; idx += 1) {
    if (illBuffers[idx]) {
      const cx = startX + idx * (colW + colGap) + illPadX;
      composites.push({ input: illBuffers[idx], top: cardTop + 48, left: cx });
    }
  }

  let pipeline = sharp(Buffer.from(svg));
  if (composites.length > 0) {
    pipeline = pipeline.composite(composites);
  }
  return pipeline.resize(1200, 630).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
}

async function renderHistoryOgJpg({ num, items, stats, isZh }) {
  const cols = (items || []).slice(0, 4);
  const startX = 38;
  const colGap = 16;
  const dictColW = 269; // 4 * 269 + 3 * 16 = 1124 (x: 38..1162)
  const dictCardTop = 102;
  const dictCardH = 284;
  const illSize = 184;
  const illPadX = 42; // (269 - 184) / 2 ≈ 42.5

  const opCounts = (stats && Array.isArray(stats.opCounts) && stats.opCounts.length > 0)
    ? stats.opCounts
    : [
        { code: 'M', count: 0 },
        { code: 'D', count: 0 },
        { code: 'T', count: 0 }
      ];
  const nCols = opCounts.length;
  const logoSize = nCols >= 7 ? 44 : 48;

  // Render 4 dictionary art crops & N operator logos in parallel
  const [illBuffers, logoBuffers] = await Promise.all([
    Promise.all(cols.map((it) => renderRoundedIllustPng(it, illSize))),
    Promise.all(opCounts.map((entry) => getRoundedLogoBadgePng(entry.code, logoSize)))
  ]);
  const years = stats && Number.isFinite(stats.years) ? stats.years : 0;
  const earliestYear = (stats && stats.earliestYear) || 1985;
  const currentYear = (stats && stats.currentYear) || 2026;
  const mode = (stats && stats.mode) === 'perm' ? 'perm' : 'straight';
  const totalHits = stats ? stats.totalHits : 0;
  const lastDate = stats ? stats.lastDate : '—';

  const durationZh = years > 0
    ? `近 ${years} 年`
    : (earliestYear === 1985 ? '全部 42 年' : `全部 ${earliestYear}–${currentYear}`);
  const durationEn = years > 0
    ? `Last ${years} ${years === 1 ? 'Year' : 'Years'}`
    : (earliestYear === 1985 ? 'All 42 Years' : `All Time · ${earliestYear}–${currentYear}`);

  const modeZh = mode === 'perm' ? '包字/跳字' : '正字直选';
  const modeEn = mode === 'perm' ? 'Box / Perm' : 'Straight Match';

  // Horizontal N-column table below the 4 illustrations
  const tableX = 38;
  const tableY = 398;
  const tableW = 1124;
  const tableH = 152;
  const colW = tableW / nCols;
  const tableHeaderH = 38;
  const logoTopY = tableY + tableHeaderH + 9; // 445

  const useCompactName = nCols >= 7;
  const nameFontSize = nCols >= 10 ? 15 : nCols >= 8 ? 17 : nCols >= 6 ? 19 : 21;
  const countFontSize = nCols >= 10 ? 40 : nCols >= 8 ? 44 : 50;

  const colSegmentsSvg = opCounts
    .map((entry, idx) => {
      const cx = tableX + idx * colW;
      const centerX = cx + colW / 2;
      const meta = OP_META[entry.code] || { accentHex: '#C89B3C' };
      const labelObj = (useCompactName ? OP_COMPACT_MAP[entry.code] : OP_STD_MAP[entry.code]) || {
        en: entry.code,
        zh: entry.code
      };
      const opName = isZh ? labelObj.zh : labelObj.en;
      const isAlt = idx % 2 === 1;
      const hits = entry.count || 0;
      const logoLeft = Math.round(centerX - logoSize / 2);

      const divHeader = idx > 0
        ? `<line x1="${cx.toFixed(2)}" y1="${tableY + 8}" x2="${cx.toFixed(2)}" y2="${tableY + tableHeaderH - 6}" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>`
        : '';
      const divBody = idx > 0
        ? `<line x1="${cx.toFixed(2)}" y1="${tableY + tableHeaderH}" x2="${cx.toFixed(2)}" y2="${tableY + tableH}" stroke="#E5DFD2" stroke-width="1.5"/>`
        : '';

      return `
      <!-- Horizontal Column ${idx + 1}: ${entry.code} -->
      ${
        isAlt
          ? `<rect x="${cx.toFixed(2)}" y="${tableY + tableHeaderH}" width="${colW.toFixed(2)}" height="${tableH - tableHeaderH - 2}" fill="#FAF8F4"/>`
          : ''
      }
      <rect x="${cx.toFixed(2)}" y="${tableY}" width="${colW.toFixed(2)}" height="5" fill="${meta.accentHex}"/>
      ${divHeader}
      ${divBody}
      <text x="${centerX.toFixed(2)}" y="${tableY + 28}" text-anchor="middle" font-family="${FONT_STACK}" font-size="${nameFontSize}" font-weight="800" fill="#FFFFFF">${esc(opName)}</text>
      <!-- Operator Logo Backing Frame Above Hit Count -->
      <rect x="${logoLeft - 1}" y="${logoTopY - 1}" width="${logoSize + 2}" height="${logoSize + 2}" rx="10" fill="#FFFFFF" stroke="#D5CCB8" stroke-width="1.5"/>
      <text x="${centerX.toFixed(2)}" y="${tableY + tableH - 16}" text-anchor="middle" font-family="${MONO_STACK}" font-size="${countFontSize}" font-weight="800" fill="${hits > 0 ? '#0F1218' : '#9CA3AF'}">${hits}</text>`;
    })
    .join('');

  const svg = `
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <clipPath id="histTableClip">
      <rect x="${tableX}" y="${tableY}" width="${tableW}" height="${tableH}" rx="16"/>
    </clipPath>
  </defs>

  <rect width="1200" height="630" fill="#F7F5F0"/>
  <rect x="24" y="14" width="1152" height="602" rx="22" fill="#FFFFFF" stroke="#E5DFD2" stroke-width="2"/>

  <!-- Header with Duration annotated cleanly in Main Title -->
  <path d="M24 36 C24 23 36 14 50 14 L1150 14 C1164 14 1176 23 1176 36 L1176 92 L24 92 Z" fill="#0F1218"/>
  <rect x="38" y="23" width="144" height="58" rx="14" fill="#C89B3C"/>
  <text x="110" y="67" text-anchor="middle" font-family="${MONO_STACK}" font-size="43" font-weight="800" letter-spacing="3" fill="#0F1218">${esc(num)}</text>
  <text x="200" y="51" font-family="${FONT_STACK}" font-size="30" font-weight="800" fill="#FFFFFF">${esc(
    isZh
      ? `${num} · 历年开彩统计（${durationZh}）`
      : `4D History · ${num} (${durationEn})`
  )}</text>
  <text x="200" y="79" font-family="${FONT_STACK}" font-size="18" font-weight="700" fill="#E6B958">${esc(
    isZh
      ? `${modeZh} · 已选 ${nCols} 家机构 · 总计 ${totalHits} 次${lastDate !== '—' ? ` · 最近 ${lastDate}` : ''}`
      : `${modeEn} · ${nCols} Selected ${nCols === 1 ? 'Op' : 'Ops'} · ${totalHits} Hits${lastDate !== '—' ? ` · Last ${lastDate}` : ''}`
  )}</text>

  <!-- Row 1: 4 Equal Illustrated Dictionary Columns -->
  ${cols
    .map((item, idx) => {
      const cx = startX + idx * (dictColW + colGap);
      const title = isZh ? item.zh : item.en;
      const primaryLines = wrapTextLines(isZh ? item.meaningZh : item.meaningEn, 14);
      const subLines = wrapTextLines(isZh ? item.meaningEn : item.meaningZh, 20);
      const hasIll = Boolean(illBuffers[idx]);

      return `
      <g transform="translate(${cx}, ${dictCardTop})">
        <rect x="0" y="0" width="${dictColW}" height="${dictCardH}" rx="16" fill="#FAF8F4" stroke="#E5DFD2" stroke-width="2"/>
        <circle cx="18" cy="19" r="6" fill="${item.dot}"/>
        <text x="30" y="25" font-family="${FONT_STACK}" font-size="19" font-weight="800" fill="#111827">${esc(title)}</text>
        <rect x="${dictColW - 68}" y="7" width="56" height="24" rx="7" fill="#0F1218"/>
        <text x="${dictColW - 40}" y="24" text-anchor="middle" font-family="${MONO_STACK}" font-size="15" font-weight="800" fill="#E6B958">${esc(item.n)}</text>

        <rect x="${illPadX}" y="36" width="${illSize}" height="${illSize}" rx="12" fill="#F3EAD3" stroke="#E6DCC6" stroke-width="1.5"/>
        ${
          !hasIll
            ? `<text x="${dictColW / 2}" y="138" text-anchor="middle" font-family="${MONO_STACK}" font-size="36" font-weight="800" fill="#9A7020">${esc(item.n)}</text>`
            : ''
        }

        <line x1="14" y1="228" x2="${dictColW - 14}" y2="228" stroke="#E5DFD2" stroke-width="1.5"/>
        <text x="${dictColW / 2}" y="255" text-anchor="middle" font-family="${FONT_STACK}" font-size="${primaryLines.length > 1 ? 19 : 21}" font-weight="800" fill="#0F1218">${esc(primaryLines[0])}</text>
        ${primaryLines[1] ? `<text x="${dictColW / 2}" y="276" text-anchor="middle" font-family="${FONT_STACK}" font-size="18" font-weight="800" fill="#0F1218">${esc(primaryLines[1])}</text>` : `<text x="${dictColW / 2}" y="276" text-anchor="middle" font-family="${FONT_STACK}" font-size="14" font-weight="600" fill="#6B7280">${esc(subLines[0] || '')}</text>`}
      </g>`;
    })
    .join('')}

  <!-- Row 2: Horizontal N-Column Operator Logo + Total Hits Table -->
  <g clip-path="url(#histTableClip)">
    <rect x="${tableX}" y="${tableY}" width="${tableW}" height="${tableH}" fill="#FFFFFF"/>
    <rect x="${tableX}" y="${tableY}" width="${tableW}" height="${tableHeaderH}" fill="#0F1218"/>
    ${colSegmentsSvg}
  </g>
  <rect x="${tableX}" y="${tableY}" width="${tableW}" height="${tableH}" rx="16" fill="none" stroke="#D5CCB8" stroke-width="2"/>

  <!-- Footer -->
  <rect x="38" y="560" width="1124" height="42" rx="12" fill="#0F1218"/>
  <polygon points="66,569 69,578 78,581 69,584 66,593 63,584 54,581 63,578" fill="#E6B958"/>
  <text x="90" y="588" font-family="${FONT_STACK}" font-size="19" font-weight="800" fill="#E6B958">${isZh ? '4D星耀 · 万字图解 &amp; 42年历年开彩数据库' : '4DNova · Illustrated 4D Dictionary &amp; 42-Year History'}</text>
  <text x="1142" y="588" text-anchor="end" font-family="${MONO_STACK}" font-size="18" font-weight="700" fill="#D1D5DB">dresults-4f6ef.web.app</text>
</svg>`;

  const composites = [];
  for (let idx = 0; idx < cols.length; idx += 1) {
    if (illBuffers[idx]) {
      const cx = startX + idx * (dictColW + colGap) + illPadX;
      composites.push({ input: illBuffers[idx], top: dictCardTop + 36, left: cx });
    }
  }
  for (let idx = 0; idx < opCounts.length; idx += 1) {
    if (logoBuffers[idx]) {
      const centerX = tableX + idx * colW + colW / 2;
      composites.push({
        input: logoBuffers[idx],
        top: logoTopY,
        left: Math.round(centerX - logoSize / 2)
      });
    }
  }

  let pipeline = sharp(Buffer.from(svg));
  if (composites.length > 0) {
    pipeline = pipeline.composite(composites);
  }
  return pipeline.resize(1200, 630).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
}

module.exports = {
  renderOperatorOgJpg,
  renderDictOgJpg,
  renderHistoryOgJpg
};

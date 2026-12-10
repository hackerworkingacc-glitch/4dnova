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
      const buf = await fetchBufferSafe(`${BASE_URL}${item.overridePath}`);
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

const OP_SHORT_MAP = {
  M: { en: 'Magnum', zh: '万能 4D' },
  D: { en: 'Damacai', zh: '大马彩' },
  T: { en: 'SportsToto', zh: '多多 4D' },
  S: { en: 'Singapore', zh: '新加坡 4D' },
  K: { en: 'Sandakan', zh: '山打根' },
  B: { en: 'Sabah 88', zh: '沙巴 88' },
  W: { en: 'CashSweep', zh: '砂劳越' },
  G: { en: 'GD Lotto', zh: '豪龙 4D' },
  N: { en: 'Nine Lotto', zh: 'Nine Lotto' },
  P: { en: 'Perdana', zh: 'Perdana' },
  H: { en: 'Hari Hari', zh: '天天好运' }
};

async function renderDictOgJpg({ num, items, stats, isZh }) {
  const cols = (items || []).slice(0, 4);
  const illSize = 182;
  const colW = 204;
  const colGap = 12;
  const startX = 36;
  const cardTop = 108;
  const cardH = 426;

  // Render cropped sprite illustrations in parallel
  const illBuffers = await Promise.all(cols.map((it) => renderRoundedIllustPng(it, illSize)));

  const straightTotal = stats ? stats.straightTotal : 0;
  const boxTotal = stats ? stats.boxTotal : 0;
  const byOp = (stats && stats.byOp) || {};
  const priorityOrder = ['M', 'D', 'T', 'S', 'K', 'B', 'W', 'G', 'N', 'P', 'H'];
  const sortedOps = [...priorityOrder]
    .sort((a, b) => (byOp[b] || 0) - (byOp[a] || 0) || priorityOrder.indexOf(a) - priorityOrder.indexOf(b))
    .slice(0, 8);

  const histX = startX + 4 * (colW + colGap); // 900
  const histW = 1164 - histX; // 264

  const svg = `
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="#F7F5F0"/>
  <rect x="24" y="16" width="1152" height="598" rx="22" fill="#FFFFFF" stroke="#E5DFD2" stroke-width="2"/>

  <!-- Header -->
  <path d="M24 38 C24 25 36 16 50 16 L1150 16 C1164 16 1176 25 1176 38 L1176 96 L24 96 Z" fill="#0F1218"/>
  <rect x="38" y="25" width="144" height="62" rx="14" fill="#C89B3C"/>
  <text x="110" y="70" text-anchor="middle" font-family="${MONO_STACK}" font-size="44" font-weight="800" letter-spacing="3" fill="#0F1218">${esc(num)}</text>
  <text x="200" y="54" font-family="${FONT_STACK}" font-size="30" font-weight="800" fill="#FFFFFF">${isZh ? `${num} 万字图解 &amp; 历年统计` : `4D Dictionary · ${num} &amp; 42Y Hits`}</text>
  <text x="200" y="82" font-family="${FONT_STACK}" font-size="18" font-weight="600" fill="#E6B958">${isZh ? '万能 · 多多 · 大马彩 · 大伯公 3D 手绘万字图 + 各公司开彩总数' : 'Magnum · SportsToto · Damacai · TPK 3D + 42-Year Operator Hits'}</text>

  <!-- Columns 1–4: 4 Illustrated Dictionary Cards -->
  ${cols
    .map((item, idx) => {
      const cx = startX + idx * (colW + colGap);
      const title = isZh ? item.zh : item.en;
      const primaryLines = wrapTextLines(isZh ? item.meaningZh : item.meaningEn, 15);
      const subLines = wrapTextLines(isZh ? item.meaningEn : item.meaningZh, 19);
      const hasIll = Boolean(illBuffers[idx]);

      return `
      <g transform="translate(${cx}, ${cardTop})">
        <rect x="0" y="0" width="${colW}" height="${cardH}" rx="16" fill="#FAF8F4" stroke="#E5DFD2" stroke-width="2"/>
        <!-- Top Operator + Number Pill -->
        <circle cx="18" cy="24" r="6" fill="${item.dot}"/>
        <text x="30" y="30" font-family="${FONT_STACK}" font-size="18" font-weight="800" fill="#111827">${esc(title)}</text>
        <rect x="${colW - 68}" y="11" width="58" height="25" rx="7" fill="#0F1218"/>
        <text x="${colW - 39}" y="29" text-anchor="middle" font-family="${MONO_STACK}" font-size="15" font-weight="800" fill="#E6B958">${esc(item.n)}</text>

        <!-- Illustration Slot Placeholder Frame -->
        <rect x="11" y="44" width="${illSize}" height="${illSize}" rx="12" fill="#F3EAD3" stroke="#E6DCC6" stroke-width="1.5"/>
        ${
          !hasIll
            ? `<text x="${colW / 2}" y="144" text-anchor="middle" font-family="${MONO_STACK}" font-size="36" font-weight="800" fill="#9A7020">${esc(item.n)}</text>`
            : ''
        }

        <!-- Meaning Below Illustration -->
        <line x1="12" y1="240" x2="${colW - 12}" y2="240" stroke="#E5DFD2" stroke-width="1.5"/>
        <text x="${colW / 2}" y="274" text-anchor="middle" font-family="${FONT_STACK}" font-size="${primaryLines.length > 1 ? 21 : 24}" font-weight="800" fill="#0F1218">${esc(primaryLines[0])}</text>
        ${primaryLines[1] ? `<text x="${colW / 2}" y="302" text-anchor="middle" font-family="${FONT_STACK}" font-size="21" font-weight="800" fill="#0F1218">${esc(primaryLines[1])}</text>` : ''}
        <text x="${colW / 2}" y="${primaryLines[1] ? 336 : 314}" text-anchor="middle" font-family="${FONT_STACK}" font-size="15" font-weight="600" fill="#6B7280">${esc(subLines[0] || '')}</text>
        ${subLines[1] ? `<text x="${colW / 2}" y="${primaryLines[1] ? 356 : 334}" text-anchor="middle" font-family="${FONT_STACK}" font-size="15" font-weight="600" fill="#6B7280">${esc(subLines[1])}</text>` : ''}
      </g>`;
    })
    .join('')}

  <!-- Column 5: 42-Year Operator Hit Counts -->
  <g transform="translate(${histX}, ${cardTop})">
    <rect x="0" y="0" width="${histW}" height="${cardH}" rx="16" fill="#FFFFFF" stroke="#E5DFD2" stroke-width="2"/>
    <path d="M0 16 C0 7 7 0 16 0 L${histW - 16} 0 C${histW - 7} 0 ${histW} 7 ${histW} 16 L${histW} 40 L0 40 Z" fill="#0F1218"/>
    <text x="${histW / 2}" y="26" text-anchor="middle" font-family="${FONT_STACK}" font-size="17" font-weight="800" fill="#F0CB75">${isZh ? '42年各家开彩次数' : '42Y DRAW HITS'}</text>

    <!-- Straight & Box Pills -->
    <rect x="10" y="49" width="${(histW - 28) / 2}" height="44" rx="10" fill="#FAF8F4" stroke="#E5DFD2"/>
    <text x="${10 + (histW - 28) / 4}" y="66" text-anchor="middle" font-family="${FONT_STACK}" font-size="12" font-weight="700" fill="#6B7280">${isZh ? '正字总计' : 'STRAIGHT'}</text>
    <text x="${10 + (histW - 28) / 4}" y="87" text-anchor="middle" font-family="${MONO_STACK}" font-size="20" font-weight="800" fill="#0F1218">${straightTotal}</text>

    <rect x="${18 + (histW - 28) / 2}" y="49" width="${(histW - 28) / 2}" height="44" rx="10" fill="#FBF5E6" stroke="#C89B3C" stroke-opacity="0.4"/>
    <text x="${18 + ((histW - 28) * 3) / 4}" y="66" text-anchor="middle" font-family="${FONT_STACK}" font-size="12" font-weight="700" fill="#9A7020">${isZh ? '包字/跳字' : 'BOX HITS'}</text>
    <text x="${18 + ((histW - 28) * 3) / 4}" y="87" text-anchor="middle" font-family="${MONO_STACK}" font-size="20" font-weight="800" fill="#9A7020">${boxTotal}</text>

    <!-- Per-Operator Rows -->
    ${sortedOps
      .map((opCode, rIdx) => {
        const ry = 104 + rIdx * 39;
        const opName = OP_SHORT_MAP[opCode] ? (isZh ? OP_SHORT_MAP[opCode].zh : OP_SHORT_MAP[opCode].en) : opCode;
        const hits = byOp[opCode] || 0;
        const divider = rIdx > 0 ? `<line x1="12" y1="${ry}" x2="${histW - 12}" y2="${ry}" stroke="#F3F0E8" stroke-width="1.5"/>` : '';
        return `${divider}
          <text x="14" y="${ry + 26}" font-family="${FONT_STACK}" font-size="17" font-weight="700" fill="#374151">${esc(opName)}</text>
          <text x="${histW - 14}" y="${ry + 26}" text-anchor="end" font-family="${MONO_STACK}" font-size="20" font-weight="800" fill="${hits > 0 ? '#0F1218' : '#9CA3AF'}">${hits}</text>`;
      })
      .join('')}
  </g>

  <!-- Footer -->
  <rect x="36" y="552" width="1128" height="44" rx="12" fill="#0F1218"/>
  <polygon points="64,562 67,571 76,574 67,577 64,586 61,577 52,574 61,571" fill="#E6B958"/>
  <text x="88" y="581" font-family="${FONT_STACK}" font-size="19" font-weight="800" fill="#E6B958">${isZh ? '4D星耀 · 31,000+ 手绘万字图解与42年数据库' : '4DNova · 31,000+ Illustrated 4D Dictionary &amp; History'}</text>
  <text x="1142" y="581" text-anchor="end" font-family="${MONO_STACK}" font-size="18" font-weight="700" fill="#D1D5DB">dresults-4f6ef.web.app</text>
</svg>`;

  const composites = [];
  for (let idx = 0; idx < cols.length; idx += 1) {
    if (illBuffers[idx]) {
      const cx = startX + idx * (colW + colGap) + 11;
      composites.push({ input: illBuffers[idx], top: cardTop + 44, left: cx });
    }
  }

  let pipeline = sharp(Buffer.from(svg));
  if (composites.length > 0) {
    pipeline = pipeline.composite(composites);
  }
  return pipeline.resize(1200, 630).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
}

async function renderHistoryOgJpg({ num, stats, isZh }) {
  const straight = stats ? stats.straightTotal : 0;
  const top3 = stats ? stats.straightTop3 : 0;
  const box = stats ? stats.boxTotal : 0;
  const lastDate = stats ? stats.lastDate : '—';
  const lastOp = stats && stats.lastOpMeta ? (isZh ? stats.lastOpMeta.labelZh : stats.lastOpMeta.labelEn) : '';

  const svg = `
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="#F7F5F0"/>
  <rect x="28" y="24" width="1144" height="582" rx="28" fill="#FFFFFF" stroke="#E5DFD2" stroke-width="2"/>

  <!-- Header -->
  <path d="M28 52 C28 36 40 24 56 24 L1144 24 C1160 24 1172 36 1172 52 L1172 142 L28 142 Z" fill="#0F1218"/>
  <rect x="56" y="42" width="196" height="78" rx="16" fill="#C89B3C"/>
  <text x="154" y="98" text-anchor="middle" font-family="${MONO_STACK}" font-size="52" font-weight="800" letter-spacing="4" fill="#0F1218">${esc(num)}</text>
  <text x="278" y="78" font-family="${FONT_STACK}" font-size="35" font-weight="800" fill="#FFFFFF">${isZh ? `${num} · 42年历年中奖统计` : `4D History · ${num} (1985–2026)`}</text>
  <text x="278" y="114" font-family="${FONT_STACK}" font-size="22" font-weight="600" fill="#E6B958">${isZh ? '涵盖新马柬 11 家万字超过 100 万条开彩记录' : 'All-time Straight &amp; Box permutation analytics across 11 operators'}</text>

  <!-- 3 KPI Boxes -->
  ${[
    { label: isZh ? '正字总中奖' : 'STRAIGHT HITS', val: String(straight), x: 56, color: '#0F1218' },
    { label: isZh ? '入围前三奖' : 'TOP 3 PODIUM', val: String(top3), x: 424, color: '#C81E1E' },
    { label: isZh ? '包字 / 跳字总数' : 'BOX / PERM HITS', val: String(box), x: 792, color: '#9A7020' }
  ]
    .map(
      (k) => `
    <g transform="translate(${k.x}, 182)">
      <rect x="0" y="0" width="352" height="236" rx="22" fill="#FAF8F4" stroke="#E5DFD2" stroke-width="2"/>
      <text x="176" y="54" text-anchor="middle" font-family="${FONT_STACK}" font-size="24" font-weight="800" fill="#4A3C22">${esc(k.label)}</text>
      <text x="176" y="176" text-anchor="middle" font-family="${MONO_STACK}" font-size="92" font-weight="800" fill="${k.color}">${esc(k.val)}</text>
    </g>`
    )
    .join('')}

  <rect x="56" y="446" width="1088" height="60" rx="14" fill="#FBF5E6" stroke="#C89B3C" stroke-opacity="0.35"/>
  <text x="600" y="485" text-anchor="middle" font-family="${FONT_STACK}" font-size="26" font-weight="800" fill="#4A3C22">${esc(
    isZh
      ? `最近正字开出：${lastDate}${lastOp ? ` · ${lastOp}` : ''}`
      : `Last Straight Hit: ${lastDate}${lastOp ? ` · ${lastOp}` : ''}`
  )}</text>

  <rect x="56" y="528" width="1088" height="54" rx="14" fill="#0F1218"/>
  <polygon points="90,543 93,552 102,555 93,558 90,567 87,558 78,555 87,552" fill="#E6B958"/>
  <text x="114" y="563" font-family="${FONT_STACK}" font-size="22" font-weight="800" fill="#E6B958">${isZh ? '4D星耀 · 42年历年开彩数据库' : '4DNova · 42-Year 4D Draw Archive'}</text>
  <text x="1120" y="563" text-anchor="end" font-family="${MONO_STACK}" font-size="20" font-weight="700" fill="#D1D5DB">dresults-4f6ef.web.app</text>
</svg>`;

  return sharp(Buffer.from(svg)).resize(1200, 630).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
}

module.exports = {
  renderOperatorOgJpg,
  renderDictOgJpg,
  renderHistoryOgJpg
};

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
const { formatDisplayDate } = require('./ogData');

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

  const p1Label = isZh ? '首奖 1ST' : '1ST PRIZE';
  const p2Label = isZh ? '二奖 2ND' : '2ND PRIZE';
  const p3Label = isZh ? '三奖 3RD' : '3RD PRIZE';

  const specPreview = (draw.specials || []).slice(0, 6);
  const consPreview = (draw.consolations || []).slice(0, 6);
  const highlightLine =
    specPreview.length > 0
      ? `${isZh ? '特别奖' : 'Special'}: ${specPreview.join(' · ')}${draw.specials.length > 6 ? ' ...' : ''}`
      : consPreview.length > 0
        ? `${isZh ? '安慰奖' : 'Consolation'}: ${consPreview.join(' · ')}`
        : isZh
          ? '完整前三、特别奖、安慰奖与积宝金额尽在 4DNova'
          : 'Tap to inspect all 23 winning numbers & jackpot prizes';

  const liveBadge = draw.isLive
    ? `<rect x="766" y="42" width="124" height="44" rx="22" fill="#0F1218" fill-opacity="0.88"/>
       <circle cx="792" cy="64" r="7" fill="#34D399"/>
       <text x="812" y="72" font-family="${FONT_STACK}" font-size="22" font-weight="800" fill="#FFFFFF">LIVE</text>`
    : '';

  const svg = `
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="#F7F5F0"/>

  <!-- Outer Card -->
  <rect x="28" y="24" width="1144" height="582" rx="28" fill="#FFFFFF" stroke="#E5DFD2" stroke-width="2"/>

  <!-- Top Operator Header Band -->
  <path d="M28 52 C28 36 40 24 56 24 L1144 24 C1160 24 1172 36 1172 52 L1172 146 L28 146 Z" fill="${meta.accentHex}"/>

  <!-- Logo White Backing Box -->
  <rect x="56" y="42" width="88" height="88" rx="20" fill="#FFFFFF"/>

  <!-- Operator Name & Date -->
  <text x="166" y="82" font-family="${FONT_STACK}" font-size="40" font-weight="800" fill="${meta.headerTextHex}">${esc(title)}</text>
  <text x="166" y="120" font-family="${FONT_STACK}" font-size="24" font-weight="700" fill="${meta.headerTextHex}" fill-opacity="0.92">${esc(subMeta)}</text>

  ${liveBadge}

  <!-- Brand Pill on Right -->
  <rect x="910" y="42" width="234" height="44" rx="22" fill="#0F1218"/>
  <text x="1027" y="72" text-anchor="middle" font-family="${FONT_STACK}" font-size="21" font-weight="800" fill="#F0CB75">${isZh ? '4D星耀直播' : '4DNova Live'}</text>

  <!-- 3 Podium Cards -->
  ${[
    { label: p1Label, val: draw.P1, x: 56, badgeBg: '#0F1218', badgeTxt: '#F0CB75' },
    { label: p2Label, val: draw.P2, x: 424, badgeBg: '#1E2433', badgeTxt: '#FFFFFF' },
    { label: p3Label, val: draw.P3, x: 792, badgeBg: '#1E2433', badgeTxt: '#FFFFFF' }
  ]
    .map(
      (col) => `
    <g transform="translate(${col.x}, 178)">
      <rect x="0" y="0" width="352" height="248" rx="22" fill="#FAF8F4" stroke="#E5DFD2" stroke-width="2"/>
      <path d="M0 22 C0 10 10 0 22 0 L330 0 C342 0 352 10 352 22 L352 58 L0 58 Z" fill="${col.badgeBg}"/>
      <text x="176" y="38" text-anchor="middle" font-family="${FONT_STACK}" font-size="25" font-weight="800" fill="${col.badgeTxt}">${esc(col.label)}</text>
      <text x="176" y="182" text-anchor="middle" font-family="${MONO_STACK}" font-size="96" font-weight="800" letter-spacing="4" fill="#0F1218">${esc(col.val || '----')}</text>
    </g>`
    )
    .join('')}

  <!-- Special Highlight Bar -->
  <rect x="56" y="450" width="1088" height="60" rx="14" fill="#FBF5E6" stroke="#C89B3C" stroke-opacity="0.35"/>
  <text x="600" y="489" text-anchor="middle" font-family="${MONO_STACK}" font-size="25" font-weight="700" fill="#4A3C22">${esc(highlightLine)}</text>

  <!-- Bottom Obsidian Watermark Strip -->
  <rect x="56" y="528" width="1088" height="54" rx="14" fill="#0F1218"/>
  <polygon points="90,543 93,552 102,555 93,558 90,567 87,558 78,555 87,552" fill="#E6B958"/>
  <text x="114" y="563" font-family="${FONT_STACK}" font-size="22" font-weight="800" fill="#E6B958">${isZh ? '4D星耀 · 实时开彩与42年历史' : '4DNova · Real-Time 4D Results'}</text>
  <text x="1120" y="563" text-anchor="end" font-family="${MONO_STACK}" font-size="20" font-weight="700" fill="#D1D5DB">dresults-4f6ef.web.app</text>
</svg>`;

  const logoBuf = getLogoPng(opCode);
  let pipeline = sharp(Buffer.from(svg));
  if (logoBuf) {
    pipeline = pipeline.composite([{ input: logoBuf, top: 48, left: 62 }]);
  }
  return pipeline.resize(1200, 630).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
}

async function renderDictOgJpg({ num, items, isZh }) {
  const rows = (items || []).slice(0, 4);
  const svg = `
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="#F7F5F0"/>
  <rect x="28" y="24" width="1144" height="582" rx="28" fill="#FFFFFF" stroke="#E5DFD2" stroke-width="2"/>

  <!-- Header -->
  <path d="M28 52 C28 36 40 24 56 24 L1144 24 C1160 24 1172 36 1172 52 L1172 138 L28 138 Z" fill="#0F1218"/>
  <rect x="56" y="42" width="196" height="76" rx="16" fill="#C89B3C"/>
  <text x="154" y="96" text-anchor="middle" font-family="${MONO_STACK}" font-size="52" font-weight="800" letter-spacing="4" fill="#0F1218">${esc(num)}</text>
  <text x="278" y="76" font-family="${FONT_STACK}" font-size="34" font-weight="800" fill="#FFFFFF">${isZh ? `${num} 万字图解大全` : `4D Dictionary · ${num}`}</text>
  <text x="278" y="112" font-family="${FONT_STACK}" font-size="21" font-weight="600" fill="#E6B958">${isZh ? '万能 · 多多 · 大马彩 · 大伯公 3D 含义对照' : 'Magnum · SportsToto · Damacai · Tua Pek Kong 3D'}</text>

  <!-- 2x2 Grid of Dictionary Meanings -->
  ${rows
    .map((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 56 + col * 556;
      const y = 166 + row * 170;
      const title = isZh ? item.zh : item.en;
      const primaryMeaning = isZh ? item.meaningZh : item.meaningEn;
      const subMeaning = isZh ? item.meaningEn : item.meaningZh;
      return `
      <g transform="translate(${x}, ${y})">
        <rect x="0" y="0" width="532" height="148" rx="18" fill="#FAF8F4" stroke="#E5DFD2" stroke-width="2"/>
        <circle cx="30" cy="36" r="8" fill="${item.dot}"/>
        <text x="48" y="44" font-family="${FONT_STACK}" font-size="24" font-weight="800" fill="#4A3C22">${esc(title)} · ${esc(item.n)}</text>
        <text x="24" y="94" font-family="${FONT_STACK}" font-size="30" font-weight="800" fill="#0F1218">${esc(String(primaryMeaning).slice(0, 26))}</text>
        <text x="24" y="128" font-family="${FONT_STACK}" font-size="20" font-weight="600" fill="#6B7280">${esc(String(subMeaning).slice(0, 38))}</text>
      </g>`;
    })
    .join('')}

  <rect x="56" y="528" width="1088" height="54" rx="14" fill="#0F1218"/>
  <polygon points="90,543 93,552 102,555 93,558 90,567 87,558 78,555 87,552" fill="#E6B958"/>
  <text x="114" y="563" font-family="${FONT_STACK}" font-size="22" font-weight="800" fill="#E6B958">${isZh ? '4D星耀 · 31,000+ 手绘万字图解' : '4DNova · 31,000+ Illustrated 4D Meanings'}</text>
  <text x="1120" y="563" text-anchor="end" font-family="${MONO_STACK}" font-size="20" font-weight="700" fill="#D1D5DB">dresults-4f6ef.web.app</text>
</svg>`;

  return sharp(Buffer.from(svg)).resize(1200, 630).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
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

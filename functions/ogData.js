const fs = require('node:fs');
const path = require('node:path');
const BASE_URL = 'https://dresults-4f6ef.web.app';

const MONTHS = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
};
const DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'];

const OP_CODES = ['M', 'D', 'T', 'K', 'B', 'W', 'S', 'G', 'N', 'P', 'H'];
const UI_OP_ORDER = ['M', 'D', 'T', 'G', 'N', 'P', 'H', 'K', 'B', 'W', 'S'];
const OPERATOR_EARLIEST_YEAR = {
  M: 1985, D: 1992, T: 1992, K: 1995, W: 1996,
  B: 2001, S: 2007, P: 2018, H: 2019, G: 2020, N: 2022
};
const TIERS = ['1st', '2nd', '3rd', 'Special', 'Consolation'];

let manifestPromise = null;
let datesPromise = null;
const sheetBufferCache = new Map();

const OP_META = {
  M: {
    code: 'M',
    region: 'west',
    regionPath: '',
    labelEn: 'Magnum 4D',
    labelZh: '万能 4D',
    accentHex: '#FACC15',
    headerTextHex: '#111827',
    htmlMarkers: ['Magnum 4D', 'logo_magnum']
  },
  D: {
    code: 'D',
    region: 'west',
    regionPath: '',
    labelEn: 'Damacai 1+3D',
    labelZh: '大马彩 1+3D',
    accentHex: '#14247B',
    headerTextHex: '#FFFFFF',
    htmlMarkers: ['Damacai 1+3D', 'logo_damacai']
  },
  T: {
    code: 'T',
    region: 'west',
    regionPath: '',
    labelEn: 'SportsToto 4D',
    labelZh: '多多博彩 4D',
    accentHex: '#D91B24',
    headerTextHex: '#FFFFFF',
    htmlMarkers: ['SportsToto 4D', 'logo_toto4d']
  },
  K: {
    code: 'K',
    region: 'east',
    regionPath: 'sabah-sarawak-4d-results',
    labelEn: 'Sandakan STC 4D',
    labelZh: '山打根 STC 4D',
    accentHex: '#B45309',
    headerTextHex: '#FFFFFF',
    htmlMarkers: ['Sandakan 4D', 'logo_stc4d']
  },
  B: {
    code: 'B',
    region: 'east',
    regionPath: 'sabah-sarawak-4d-results',
    labelEn: 'Sabah 88 4D',
    labelZh: '沙巴 88 4D',
    accentHex: '#2563EB',
    headerTextHex: '#FFFFFF',
    htmlMarkers: ['Sabah 4D', 'logo_sabah88']
  },
  W: {
    code: 'W',
    region: 'east',
    regionPath: 'sabah-sarawak-4d-results',
    labelEn: 'Sarawak CashSweep',
    labelZh: '砂劳越大万',
    accentHex: '#047857',
    headerTextHex: '#FFFFFF',
    htmlMarkers: ['Sarawak CashSweep', 'logo_cashsweep']
  },
  S: {
    code: 'S',
    region: 'sg',
    regionPath: 'singapore-4d-results',
    labelEn: 'Singapore 4D',
    labelZh: '新加坡 4D',
    accentHex: '#0284C7',
    headerTextHex: '#FFFFFF',
    htmlMarkers: ['Singapore 4D', 'logo_sg4d']
  },
  G: {
    code: 'G',
    region: 'cambodia',
    regionPath: 'cambodia-4d-results',
    labelEn: 'Grand Dragon 4D',
    labelZh: '豪龙 4D',
    accentHex: '#D97706',
    headerTextHex: '#FFFFFF',
    htmlMarkers: []
  },
  N: {
    code: 'N',
    region: 'cambodia',
    regionPath: 'cambodia-4d-results',
    labelEn: 'Nine Lotto',
    labelZh: 'Nine Lotto',
    accentHex: '#E11D48',
    headerTextHex: '#FFFFFF',
    htmlMarkers: []
  },
  P: {
    code: 'P',
    region: 'cambodia',
    regionPath: 'cambodia-4d-results',
    labelEn: 'Perdana 4D',
    labelZh: 'Perdana 4D',
    accentHex: '#7C3AED',
    headerTextHex: '#FFFFFF',
    htmlMarkers: []
  },
  H: {
    code: 'H',
    region: 'cambodia',
    regionPath: 'cambodia-4d-results',
    labelEn: 'Lucky Hari Hari 4D',
    labelZh: '天天好运 4D',
    accentHex: '#EA580C',
    headerTextHex: '#FFFFFF',
    htmlMarkers: []
  }
};

function parseIsoDate(raw) {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  const dmy = trimmed.match(/(\d{1,2})-([A-Za-z]{3})-(\d{4})/);
  if (dmy) {
    const mm = MONTHS[dmy[2].toLowerCase()];
    if (mm) return `${dmy[3]}-${mm}-${dmy[1].padStart(2, '0')}`;
  }
  const iso = trimmed.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return '';
}

function formatDisplayDate(iso, isZh) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '—';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return iso;
  const dayName = isZh ? DAYS_ZH[dt.getUTCDay()] : DAYS_EN[dt.getUTCDay()];
  return `${iso} (${dayName})`;
}

function cleanVal(v) {
  const s = String(v || '').trim();
  return /^\d{3,4}$/.test(s) ? s : '----';
}

function extractFeedNumbers(feed, opCode) {
  if (!feed || typeof feed !== 'object') return null;
  const specLen = opCode === 'M' || opCode === 'T' ? 13 : 10;
  const specials = [];
  for (let i = 1; i <= specLen; i += 1) {
    specials.push(cleanVal(feed[`S${i}`]));
  }
  const consolations = [];
  for (let i = 1; i <= 10; i += 1) {
    consolations.push(cleanVal(feed[`C${i}`]));
  }
  return {
    P1: cleanVal(feed.P1),
    P2: cleanVal(feed.P2),
    P3: cleanVal(feed.P3),
    DN: String(feed.DN || '').trim(),
    DD: parseIsoDate(feed.DD) || String(feed.DD || '').trim(),
    isLive: String(feed.LS || '') === '1',
    specials,
    consolations
  };
}

function extractCompactDraw(raw, isoDate) {
  if (!raw || typeof raw !== 'object') return null;
  const rawS = Array.isArray(raw.s) ? raw.s.map(cleanVal) : [];
  const rawC = Array.isArray(raw.c) ? raw.c.map(cleanVal) : [];
  const specials = Array.from({ length: 10 }, (_, i) => rawS[i] || '----');
  const consolations = Array.from({ length: 10 }, (_, i) => rawC[i] || '----');
  return {
    P1: cleanVal(raw.p1),
    P2: cleanVal(raw.p2),
    P3: cleanVal(raw.p3),
    DN: String(raw.dn || '').trim(),
    DD: isoDate,
    isLive: false,
    specials,
    consolations
  };
}

function parseLegacyHtmlBlock(htmlStr, opCode, isoDate) {
  if (!htmlStr || typeof htmlStr !== 'string') return null;
  const meta = OP_META[opCode];
  if (!meta || !meta.htmlMarkers.length) return null;

  const chunks = htmlStr.split(/<div class="col-lg-4/i);
  const block = chunks.find((c) => meta.htmlMarkers.some((m) => c.includes(m)));
  if (!block) return null;

  const dnMatch = block.match(/<span class="rdd">([^<]+)<\/span>/i);
  const drawMatch = dnMatch ? dnMatch[1].match(/#\S+/) : null;
  const top3 = [...block.matchAll(/<td[^>]*class="rtn"[^>]*>(\d{4}|----)<\/td>/gi)].map((m) => m[1]);
  const others = [...block.matchAll(/<td[^>]*class="rbn"[^>]*>(\d{4}|----)<\/td>/gi)].map((m) => m[1]);

  if (top3.length < 3) return null;
  const specLen = opCode === 'M' || opCode === 'T' ? 13 : 10;
  const specSlice = others.slice(0, specLen);
  const consSlice = others.slice(specLen, specLen + 10);

  return {
    P1: cleanVal(top3[0]),
    P2: cleanVal(top3[1]),
    P3: cleanVal(top3[2]),
    DN: drawMatch ? drawMatch[0] : '',
    DD: isoDate,
    isLive: false,
    specials: Array.from({ length: specLen }, (_, i) => cleanVal(specSlice[i])),
    consolations: Array.from({ length: 10 }, (_, i) => cleanVal(consSlice[i]))
  };
}

async function fetchJsonSafe(url, retries = 1) {
  for (let i = 0; i <= retries; i += 1) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(6000)
      });
      if (res.ok) return await res.json();
    } catch {
      // retry once cleanly on transient network/cold blip
    }
  }
  return null;
}

async function fetchOperatorResult(db, opCode, requestedIsoDate) {
  const meta = OP_META[opCode];
  if (!meta) return null;

  let liveMatched = null;
  let liveLatestFallback = null;
  let isCurrentLiveDate = false;

  try {
    const snap = await db.collection('live_draws').doc(meta.region).get();
    if (snap.exists) {
      const docData = snap.data() || {};
      const payloadRaw = docData.payloadEn || '{}';
      const parsed = typeof payloadRaw === 'string' ? JSON.parse(payloadRaw) : payloadRaw;
      const feed = parsed && parsed[opCode];
      const extracted = extractFeedNumbers(feed, opCode);
      if (extracted) {
        liveLatestFallback = extracted;
        if (!requestedIsoDate || extracted.DD === requestedIsoDate) {
          liveMatched = extracted;
          isCurrentLiveDate = true;
        }
      }
    }
  } catch {
    // Fall back to static feeds/archive below
  }

  if (liveMatched) {
    return {
      meta,
      draw: liveMatched,
      isCurrentLiveDate: true
    };
  }

  if (requestedIsoDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedIsoDate)) {
    const ym = requestedIsoDate.slice(0, 7);
    const monthJson = await fetchJsonSafe(`${BASE_URL}/data/past/${ym}.json`);
    const dayObj = monthJson && monthJson[requestedIsoDate];
    if (dayObj) {
      let archiveDraw = null;
      if (dayObj.ops && dayObj.ops[opCode]) {
        archiveDraw = extractFeedNumbers(dayObj.ops[opCode], opCode);
        if (archiveDraw) archiveDraw.DD = requestedIsoDate;
      }
      if (!archiveDraw && (opCode === 'G' || opCode === 'N' || opCode === 'P' || opCode === 'H')) {
        archiveDraw = extractCompactDraw(dayObj[opCode.toLowerCase()], requestedIsoDate);
      }
      if (!archiveDraw) {
        const htmlField = meta.region === 'west' ? dayObj.a : meta.region === 'east' ? dayObj.b : dayObj.c;
        archiveDraw = parseLegacyHtmlBlock(htmlField, opCode, requestedIsoDate);
      }
      if (archiveDraw) {
        return {
          meta,
          draw: archiveDraw,
          isCurrentLiveDate: false
        };
      }
    }
  }

  return {
    meta,
    draw: liveLatestFallback || {
      P1: '----',
      P2: '----',
      P3: '----',
      DN: '',
      DD: requestedIsoDate || '',
      isLive: false,
      specials: [],
      consolations: []
    },
    isCurrentLiveDate: true
  };
}

async function fetchBufferSafe(url, retries = 1) {
  for (let i = 0; i <= retries; i += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
    } catch {
      // retry once cleanly on transient network/cold blip
    }
  }
  return null;
}

function getArtManifestCached() {
  if (!manifestPromise) {
    const localFile = path.join(__dirname, 'dict-art-manifest.json');
    if (fs.existsSync(localFile)) {
      try {
        manifestPromise = Promise.resolve(JSON.parse(fs.readFileSync(localFile, 'utf8')));
        return manifestPromise;
      } catch {
        manifestPromise = null;
      }
    }
    manifestPromise = fetchJsonSafe(`${BASE_URL}/data/dict-art-manifest.json`).then((m) => {
      if (!m) manifestPromise = null;
      return m;
    });
  }
  return manifestPromise;
}

function getHistoryDatesCached() {
  if (!datesPromise) {
    datesPromise = fetchJsonSafe(`${BASE_URL}/data/history/dates.json`).then((d) => {
      if (!d) datesPromise = null;
      return d;
    });
  }
  return datesPromise;
}

function getSheetBufferCached(sheetId) {
  if (!sheetBufferCache.has(sheetId)) {
    // Cap memory cache cleanly at 60 sheets (~6 MB) inside the container
    if (sheetBufferCache.size >= 60) {
      const firstKey = sheetBufferCache.keys().next().value;
      if (firstKey) sheetBufferCache.delete(firstKey);
    }
    sheetBufferCache.set(
      sheetId,
      fetchBufferSafe(`${BASE_URL}/images/dict-sheets/${sheetId}.webp`).then((buf) => {
        if (!buf) sheetBufferCache.delete(sheetId);
        return buf;
      })
    );
  }
  return sheetBufferCache.get(sheetId);
}

function normalizeConceptKey(en = '', zh = '') {
  const cleanZh = String(zh || '').trim().replace(/\s+/g, '');
  if (cleanZh && cleanZh !== '—' && cleanZh !== '-') return `zh:${cleanZh}`;
  const cleanEn = String(en || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (cleanEn && cleanEn !== '—' && cleanEn !== '-') return `en:${cleanEn}`;
  return '';
}

async function fetchDictPreview(num4d, includeManifest = false) {
  if (!/^\d{4}$/.test(num4d)) return { items: [], manifest: null };
  const [shard, manifest] = await Promise.all([
    fetchJsonSafe(`${BASE_URL}/data/dict-4d/${num4d.slice(-2)}.json`),
    includeManifest ? getArtManifestCached() : Promise.resolve(null)
  ]);
  if (!shard) return { items: [], manifest };

  const sources = [
    { key: 'magnum', en: 'Magnum', zh: '万能', dot: '#FACC15', n: num4d },
    { key: 'sportstoto', en: 'Toto', zh: '多多', dot: '#DC2626', n: num4d },
    { key: 'damacai', en: 'Damacai', zh: '大马彩', dot: '#2563EB', n: num4d },
    { key: 'tpk', en: 'TPK 3D', zh: '大伯公 3D', dot: '#D97706', n: num4d.slice(1) }
  ];

  const items = sources.map((s) => {
    const hit = shard[s.key] && shard[s.key][s.n];
    const meaningEn = (hit && hit[0]) || '—';
    const meaningZh = (hit && hit[1]) || (hit && hit[0]) || '—';
    const exactOverride = `${String(hit?.[1] || '').trim()}|${String(hit?.[0] || '').trim().toLowerCase()}`;
    const conceptKey = normalizeConceptKey(hit?.[0], hit?.[1]);
    const artHit = manifest && manifest.map ? manifest.map[conceptKey] : null;
    const crop = artHit && manifest && manifest.crops ? manifest.crops[`${artHit[0]}:${artHit[1]}`] : null;
    return {
      ...s,
      meaningEn,
      meaningZh,
      overridePath: exactOverride === '金条|gold bar' ? '/images/dict-overrides/gold-bar-single.webp' : '',
      artHit,
      crop
    };
  });

  return { items, manifest };
}

function canonicalKey(num4d) {
  return String(num4d).split('').sort().join('');
}

function shardForCanonical(canon) {
  let h = 2166136261;
  for (let i = 0; i < canon.length; i += 1) {
    h ^= canon.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 64;
}

function parseHistSpec(opsSlug = '', yearsRaw = '0', modeChar = 's') {
  const upperChars = String(opsSlug || '').toUpperCase().split('');
  const charSet = new Set(upperChars.filter((c) => UI_OP_ORDER.includes(c)));
  const ops = UI_OP_ORDER.filter((c) => charSet.has(c));
  const activeOps = ops.length > 0 ? ops : ['M', 'D', 'T'];
  const parsedY = Number.parseInt(String(yearsRaw || '0'), 10);
  const years = Number.isFinite(parsedY) && parsedY > 0 && parsedY <= 42 ? parsedY : 0;
  const mode = String(modeChar || 's').toLowerCase() === 'p' ? 'perm' : 'straight';
  return {
    ops: activeOps,
    years,
    mode,
    slug: `${activeOps.join('')}-${years}-${mode === 'perm' ? 'p' : 's'}`
  };
}

async function fetchHistoryPreview(num4d, spec = {}) {
  if (!/^\d{4}$/.test(num4d)) return null;
  const canon = canonicalKey(num4d);
  const shardFile = `s${String(shardForCanonical(canon)).padStart(2, '0')}.json`;

  const activeOps = Array.isArray(spec.ops) && spec.ops.length > 0 ? spec.ops : ['M', 'D', 'T'];
  const opsSet = new Set(activeOps);
  const years = Number.isFinite(spec.years) && spec.years > 0 ? Math.min(42, spec.years) : 0;
  const mode = spec.mode === 'perm' ? 'perm' : 'straight';

  let cutoffIso = '';
  if (years > 0) {
    const nowMyt = new Date(Date.now() + 8 * 3600 * 1000);
    nowMyt.setUTCFullYear(nowMyt.getUTCFullYear() - years);
    cutoffIso = nowMyt.toISOString().slice(0, 10);
  }

  const currentYear = new Date(Date.now() + 8 * 3600 * 1000).getUTCFullYear() || 2026;
  const earliestYear = Math.min(...activeOps.map((op) => OPERATOR_EARLIEST_YEAR[op] || 1985));

  const [meta, shardMap] = await Promise.all([
    getHistoryDatesCached(),
    fetchJsonSafe(`${BASE_URL}/data/history/${shardFile}`)
  ]);
  if (!meta || !shardMap) return null;

  const dates = Array.isArray(meta.dates) ? meta.dates : [];
  const rows = Array.isArray(shardMap[canon]) ? shardMap[canon] : [];
  let straightTotal = 0;
  let boxTotal = 0;
  let totalHits = 0;
  let lastDate = '';
  let lastOp = '';
  const byOp = {};
  for (const c of activeOps) byOp[c] = 0;

  for (const tuple of rows) {
    const [opIdx, dateIdx, drawnNum] = tuple;
    const op = OP_CODES[opIdx] || 'M';
    if (!opsSet.has(op)) continue;
    const d = dates[dateIdx] || '';
    if (!d || (cutoffIso && d < cutoffIso)) continue;

    const isStraight = drawnNum === num4d;
    if (isStraight) straightTotal += 1;
    else boxTotal += 1;

    const includeRow = mode === 'perm' ? !isStraight : isStraight;
    if (!includeRow) continue;

    totalHits += 1;
    byOp[op] = (byOp[op] || 0) + 1;
    if (!lastDate || d > lastDate) {
      lastDate = d;
      lastOp = op;
    }
  }

  return {
    num: num4d,
    ops: activeOps,
    years,
    mode,
    earliestYear,
    currentYear,
    totalHits,
    opCounts: activeOps.map((code) => ({ code, count: byOp[code] || 0 })),
    straightTotal,
    boxTotal,
    lastDate: lastDate || '—',
    lastOpMeta: lastOp ? OP_META[lastOp] : null,
    byOp
  };
}

module.exports = {
  BASE_URL,
  OP_META,
  parseIsoDate,
  formatDisplayDate,
  parseHistSpec,
  fetchOperatorResult,
  fetchDictPreview,
  fetchHistoryPreview,
  fetchBufferSafe,
  getSheetBufferCached
};

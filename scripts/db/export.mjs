/**
 * Zero-Cost Static CDN Shard Exporter
 * Compiles SQLite master DB (database/4dnova.db) into ultra-fast static shards under public/data/:
 *  - public/data/db-stats.json              (database coverage & stats)
 *  - public/data/past-index.json            (all available draw dates for calendar)
 *  - public/data/past/{YYYY-MM}.json        (monthly past-draw shards)
 *  - public/data/history/s00.json..s63.json (64 canonical-permutation shards for <50ms 1985-2026 lookups!)
 *  - public/data/ai-analytics.json          (zero-cost precomputed 42-year hot/cold/positional analytics & daily AI picks)
 *
 * Usage: node scripts/db/export.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  openDatabase,
  PUBLIC_DIR,
  OP_CODES,
  PRIZE_TIERS,
  SHARD_COUNT,
  shardForCanonical
} from './core.mjs';

const DATA_DIR = path.join(PUBLIC_DIR, 'data');
const PAST_DIR = path.join(DATA_DIR, 'past');
const HIST_DIR = path.join(DATA_DIR, 'history');

function main() {
  const t0 = Date.now();
  const db = openDatabase();
  fs.mkdirSync(PAST_DIR, { recursive: true });
  fs.mkdirSync(HIST_DIR, { recursive: true });

  // 1. Export monthly past-draw shards + past-index.json (ALL 9 operators: MY/SG + Special Tue + Daily Cambodia G/N!)
  const pastRows = db
    .prepare('SELECT draw_date, west_html, east_html, sg_html FROM past_pages ORDER BY draw_date DESC')
    .all();

  const byMonth = {};
  const mySgDatesSet = new Set();
  const allPastDatesSet = new Set();

  for (const row of pastRows) {
    if (!row.west_html && !row.east_html && !row.sg_html) continue;
    mySgDatesSet.add(row.draw_date);
    allPastDatesSet.add(row.draw_date);
    const ym = row.draw_date.slice(0, 7);
    if (!byMonth[ym]) byMonth[ym] = {};
    byMonth[ym][row.draw_date] = {
      a: row.west_html,
      b: row.east_html,
      c: row.sg_html
    };
  }

  // Merge Cambodia daily draws (G, N, P, H) AND fallback structured draws for any recent MY/SG date lacking past_pages HTML (e.g. today!)
  const allDrawRows = db
    .prepare(
      'SELECT draw_date, operator_code, draw_no, p1, p2, p3, specials_json, consolations_json FROM draws ORDER BY draw_date DESC'
    )
    .all();

  for (const r of allDrawRows) {
    const ym = r.draw_date.slice(0, 7);
    const code = r.operator_code;
    if (code === 'G' || code === 'N' || code === 'P' || code === 'H') {
      if (!byMonth[ym]) byMonth[ym] = {};
      if (!byMonth[ym][r.draw_date]) byMonth[ym][r.draw_date] = {};
      const key = code.toLowerCase();
      const entry = {
        p1: r.p1,
        p2: r.p2,
        p3: r.p3,
        s: JSON.parse(r.specials_json),
        c: JSON.parse(r.consolations_json)
      };
      if (r.draw_no) entry.dn = r.draw_no;
      byMonth[ym][r.draw_date][key] = entry;
      allPastDatesSet.add(r.draw_date);
    } else if (!mySgDatesSet.has(r.draw_date)) {
      // Structured fallback when MY/SG draw exists in SQLite before upstream past_pages HTML is published
      if (!byMonth[ym]) byMonth[ym] = {};
      if (!byMonth[ym][r.draw_date]) byMonth[ym][r.draw_date] = {};
      if (!byMonth[ym][r.draw_date].ops) byMonth[ym][r.draw_date].ops = {};
      const entry = {
        p1: r.p1,
        p2: r.p2,
        p3: r.p3,
        s: JSON.parse(r.specials_json),
        c: JSON.parse(r.consolations_json)
      };
      if (r.draw_no) entry.dn = r.draw_no;
      byMonth[ym][r.draw_date].ops[code] = entry;
      allPastDatesSet.add(r.draw_date);
    }
  }
  // Ensure any date with structured MY/SG ops is also marked in mySgDatesSet (gold calendar highlight)
  for (const monthObj of Object.values(byMonth)) {
    for (const [dt, dayObj] of Object.entries(monthObj)) {
      if (dayObj.ops && Object.keys(dayObj.ops).length > 0) {
        mySgDatesSet.add(dt);
      }
    }
  }

  // Build per-date operator bitmask (aligned with OP_CODES) so PastResultsPage can filter & disable non-draw dates per operator in O(1)
  const opBitMap = Object.fromEntries(OP_CODES.map((c, i) => [c, 1 << i]));
  const dateOpMask = new Map();
  for (const r of allDrawRows) {
    const bit = opBitMap[r.operator_code];
    if (bit) {
      dateOpMask.set(r.draw_date, (dateOpMask.get(r.draw_date) || 0) | bit);
    }
  }

  const allPastDates = [...allPastDatesSet].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  const masks = allPastDates.map((d) => dateOpMask.get(d) || 0);

  for (const [ym, obj] of Object.entries(byMonth)) {
    fs.writeFileSync(path.join(PAST_DIR, `${ym}.json`), JSON.stringify(obj));
  }
  fs.writeFileSync(
    path.join(DATA_DIR, 'past-index.json'),
    JSON.stringify({ dates: allPastDates, ops: OP_CODES, masks })
  );

  // 2. Export 64 canonical-permutation shards for all-time 4D History!
  // Compact schema per shard:
  // { ops: OP_CODES, tiers: PRIZE_TIERS, dates: ["2026-12-06", ...], m: { "1234": [[opIdx, dateIdx, num, tierIdx], ...] } }
  const opIdxMap = Object.fromEntries(OP_CODES.map((c, i) => [c, i]));
  const tierIdxMap = Object.fromEntries(PRIZE_TIERS.map((t, i) => [t, i]));

  const distinctDates = db
    .prepare('SELECT DISTINCT draw_date FROM draw_prizes ORDER BY draw_date DESC')
    .all()
    .map((r) => r.draw_date);
  const dateIdxMap = new Map(distinctDates.map((d, i) => [d, i]));

  const shards = Array.from({ length: SHARD_COUNT }, () => ({}));
  const stmt = db.prepare(
    'SELECT canonical_key, operator_code, draw_date, number_4d, prize_tier FROM draw_prizes ORDER BY draw_date DESC'
  );

  let totalPrizeRows = 0;
  for (const row of stmt.iterate()) {
    const opIdx = opIdxMap[row.operator_code];
    const tierIdx = tierIdxMap[row.prize_tier];
    const dateIdx = dateIdxMap.get(row.draw_date);
    if (opIdx === undefined || tierIdx === undefined || dateIdx === undefined) continue;

    const shardId = shardForCanonical(row.canonical_key);
    const bucket = shards[shardId];
    if (!bucket[row.canonical_key]) bucket[row.canonical_key] = [];
    bucket[row.canonical_key].push([opIdx, dateIdx, row.number_4d, tierIdx]);
    totalPrizeRows++;
  }

  // Write global date table once (shared across all 64 shards to keep every shard tiny!)
  fs.writeFileSync(
    path.join(HIST_DIR, 'dates.json'),
    JSON.stringify({ ops: OP_CODES, tiers: PRIZE_TIERS, dates: distinctDates })
  );

  let maxShardBytes = 0;
  let totalShardBytes = 0;
  for (let i = 0; i < SHARD_COUNT; i++) {
    const fname = `s${String(i).padStart(2, '0')}.json`;
    const payload = JSON.stringify(shards[i]);
    fs.writeFileSync(path.join(HIST_DIR, fname), payload);
    totalShardBytes += payload.length;
    if (payload.length > maxShardBytes) maxShardBytes = payload.length;
  }

  // Remove old monolithic history-draws.json if present (replaced by 64 ultra-fast shards)
  const legacyHist = path.join(DATA_DIR, 'history-draws.json');
  if (fs.existsSync(legacyHist)) fs.unlinkSync(legacyHist);

  // 2b. Export compact Cambodia daily draws archive (G, N, P, H) so CI hydration restores all 11 operators cleanly
  const gnRows = db
    .prepare("SELECT draw_date, operator_code, p1, p2, p3, specials_json, consolations_json FROM draws WHERE operator_code IN ('G','N','P','H') ORDER BY draw_date DESC")
    .all()
    .map((r) => [r.operator_code, r.draw_date, r.p1, r.p2, r.p3, JSON.parse(r.specials_json), JSON.parse(r.consolations_json)]);
  fs.writeFileSync(path.join(DATA_DIR, 'daily-gn-archive.json'), JSON.stringify(gnRows));

  // 3. Export db-stats.json
  const drawTotals = db
    .prepare(
      'SELECT COUNT(DISTINCT draw_date) AS drawDays, COUNT(*) AS operatorDraws, MIN(draw_date) AS earliestDate, MAX(draw_date) AS latestDate FROM draws'
    )
    .get();

  const stats = {
    earliestDate: drawTotals.earliestDate || '',
    latestDate: drawTotals.latestDate || '',
    drawDays: drawTotals.drawDays || 0,
    pastPageDays: allPastDates.length,
    operatorDraws: drawTotals.operatorDraws || 0,
    winningRecords: totalPrizeRows,
    shardCount: SHARD_COUNT,
    updatedAt: new Date().toISOString()
  };
  fs.writeFileSync(path.join(DATA_DIR, 'db-stats.json'), JSON.stringify(stats, null, 2));

  // 4. Export ai-analytics.json (42-year hot/overdue/digit-position analytics & deterministic daily AI picks)
  const aiAnalytics = buildAiAnalytics(db, stats);
  const aiPayload = JSON.stringify(aiAnalytics);
  fs.writeFileSync(path.join(DATA_DIR, 'ai-analytics.json'), aiPayload);

  db.close();
  console.log(
    `Exported in ${((Date.now() - t0) / 1000).toFixed(2)}s | ${stats.earliestDate}..${stats.latestDate} | ${stats.drawDays} draw days | ${stats.operatorDraws} operator draws | ${stats.winningRecords} winning records | 64 shards total ${(totalShardBytes / 1024 / 1024).toFixed(2)} MB (max shard ${(maxShardBytes / 1024).toFixed(1)} KB) | ai-analytics.json ${(aiPayload.length / 1024).toFixed(1)} KB`
  );
}

function daysBetween(isoA, isoB) {
  const msA = Date.parse(`${isoA}T00:00:00Z`);
  const msB = Date.parse(`${isoB}T00:00:00Z`);
  if (!Number.isFinite(msA) || !Number.isFinite(msB)) return 0;
  return Math.max(0, Math.round((msA - msB) / 86400000));
}

function subtractDaysIso(isoDate, days) {
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (!Number.isFinite(ms)) return '1985-01-01';
  const d = new Date(ms - days * 86400000);
  return d.toISOString().slice(0, 10);
}

function mulberry32(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isBalanced4D(numStr) {
  let odd = 0;
  let big = 0;
  let sum = 0;
  const seen = new Set();
  for (let i = 0; i < 4; i++) {
    const d = Number(numStr[i]);
    if (d % 2 === 1) odd++;
    if (d >= 5) big++;
    sum += d;
    seen.add(d);
  }
  return odd === 2 && big === 2 && sum >= 15 && sum <= 22 && seen.size >= 3;
}

function pickWeightedDigit(weights, rng) {
  const total = weights.reduce((acc, w) => acc + w, 0);
  if (total <= 0) return Math.floor(rng() * 10);
  let r = rng() * total;
  for (let d = 0; d < 10; d++) {
    r -= weights[d];
    if (r <= 0) return d;
  }
  return 9;
}

function buildAiAnalytics(db, stats) {
  const scopes = ['ALL', ...OP_CODES];
  const drawCounts = {};
  const latestDates = {};
  for (const sc of scopes) {
    drawCounts[sc] = 0;
    latestDates[sc] = '';
  }

  for (const r of db
    .prepare('SELECT operator_code, COUNT(*) AS cnt, MAX(draw_date) AS maxd FROM draws GROUP BY operator_code')
    .all()) {
    drawCounts[r.operator_code] = r.cnt;
    latestDates[r.operator_code] = r.maxd || '';
    drawCounts.ALL += r.cnt;
    if (!latestDates.ALL || (r.maxd && r.maxd > latestDates.ALL)) {
      latestDates.ALL = r.maxd || latestDates.ALL;
    }
  }

  const cutoffs365 = {};
  const state = {};
  for (const sc of scopes) {
    const latest = latestDates[sc] || stats.latestDate || '2026-12-06';
    cutoffs365[sc] = subtractDaysIso(latest, 365);
    state[sc] = {
      latestDate: latest,
      totalDraws: drawCounts[sc],
      totalRecords: 0,
      digitSampleCap: sc === 'ALL' ? 6900 : 2300,
      digitSampled: 0,
      digitFreq: [
        new Array(10).fill(0),
        new Array(10).fill(0),
        new Array(10).fill(0),
        new Array(10).fill(0)
      ],
      // num -> [allTimeHits, top3Hits, recentHits, recentTop3Hits, lastDate]
      nums: new Map()
    };
  }

  const prizeStmt = db.prepare(
    'SELECT operator_code, draw_date, number_4d, prize_tier FROM draw_prizes ORDER BY draw_date DESC'
  );

  for (const row of prizeStmt.iterate()) {
    const num = row.number_4d;
    if (!/^\d{4}$/.test(num)) continue;
    const isTop3 = row.prize_tier === '1st' || row.prize_tier === '2nd' || row.prize_tier === '3rd';
    const d0 = num.charCodeAt(0) - 48;
    const d1 = num.charCodeAt(1) - 48;
    const d2 = num.charCodeAt(2) - 48;
    const d3 = num.charCodeAt(3) - 48;

    const targetScopes = ['ALL', row.operator_code];
    for (const sc of targetScopes) {
      const st = state[sc];
      if (!st) continue;
      st.totalRecords++;
      if (st.digitSampled < st.digitSampleCap) {
        st.digitFreq[0][d0]++;
        st.digitFreq[1][d1]++;
        st.digitFreq[2][d2]++;
        st.digitFreq[3][d3]++;
        st.digitSampled++;
      }
      const inRecent = row.draw_date >= cutoffs365[sc];
      let rec = st.nums.get(num);
      if (!rec) {
        rec = [0, 0, 0, 0, row.draw_date];
        st.nums.set(num, rec);
      }
      rec[0]++;
      if (isTop3) rec[1]++;
      if (inRecent) {
        rec[2]++;
        if (isTop3) rec[3]++;
      }
    }
  }

  const operatorsOut = {};
  for (const sc of scopes) {
    const st = state[sc];
    const entries = [...st.nums.entries()];

    // Hot numbers: most frequent in last 365 days
    const hotSorted = entries
      .filter(([, r]) => r[2] > 0)
      .sort((a, b) => b[1][2] - a[1][2] || b[1][3] - a[1][3] || b[1][0] - a[1][0] || (a[1][4] < b[1][4] ? 1 : -1))
      .slice(0, 12)
      .map(([num, r]) => ({
        num,
        recentHits: r[2],
        allTimeHits: r[0],
        top3Hits: r[1],
        lastDate: r[4]
      }));

    // Overdue numbers: historically frequent numbers with the longest gap since last draw
    const minHistDefault = sc === 'ALL' ? 80 : sc === 'G' || sc === 'N' || sc === 'P' || sc === 'H' ? 5 : sc === 'K' || sc === 'B' || sc === 'W' ? 8 : 11;
    let overduePool = entries.filter(([, r]) => r[0] >= minHistDefault);
    if (overduePool.length < 24) {
      const avgHits = entries.length > 0 ? st.totalRecords / entries.length : 1;
      overduePool = entries.filter(([, r]) => r[0] >= Math.max(2, Math.floor(avgHits)));
    }
    const overdueSorted = overduePool
      .sort((a, b) => (a[1][4] < b[1][4] ? -1 : a[1][4] > b[1][4] ? 1 : b[1][0] - a[1][0]))
      .slice(0, 12)
      .map(([num, r]) => ({
        num,
        allTimeHits: r[0],
        top3Hits: r[1],
        lastDate: r[4],
        daysSince: daysBetween(st.latestDate, r[4])
      }));

    // Deterministic daily AI picks seeded by latestDate + scope
    const rng = mulberry32(`${st.latestDate}:${sc}:4dnova-ai-v1`);
    const hotWeights = st.digitFreq.map((arr) => arr.map((v) => Math.max(1, v * v)));
    const coldWeights = st.digitFreq.map((arr) => {
      const maxV = Math.max(...arr, 1);
      return arr.map((v) => Math.max(1, (maxV - v + 1) * (maxV - v + 1)));
    });

    const hotPickSet = new Set();
    if (hotSorted[0]) hotPickSet.add(hotSorted[0].num);
    if (hotSorted[1]) hotPickSet.add(hotSorted[1].num);
    let guard = 0;
    while (hotPickSet.size < 4 && guard++ < 200) {
      const candidate = [0, 1, 2, 3].map((p) => pickWeightedDigit(hotWeights[p], rng)).join('');
      hotPickSet.add(candidate);
    }

    const coldPickSet = new Set();
    if (overdueSorted[0]) coldPickSet.add(overdueSorted[0].num);
    if (overdueSorted[1]) coldPickSet.add(overdueSorted[1].num);
    guard = 0;
    while (coldPickSet.size < 4 && guard++ < 200) {
      const candidate = [0, 1, 2, 3].map((p) => pickWeightedDigit(coldWeights[p], rng)).join('');
      coldPickSet.add(candidate);
    }

    const balancedSet = new Set();
    guard = 0;
    while (balancedSet.size < 4 && guard++ < 800) {
      const candidate = [0, 1, 2, 3].map((p) => pickWeightedDigit(st.digitFreq[p], rng)).join('');
      if (isBalanced4D(candidate)) balancedSet.add(candidate);
    }
    while (balancedSet.size < 4) {
      balancedSet.add(String(Math.floor(rng() * 10000)).padStart(4, '0'));
    }

    const hotArr = [...hotPickSet];
    const coldArr = [...coldPickSet];
    const balArr = [...balancedSet];

    const jackpotPairs = [
      [hotArr[0] || '1688', coldArr[0] || '2388'],
      [balArr[0] || '3689', hotArr[2] || balArr[1] || '4829']
    ];

    operatorsOut[sc] = {
      latestDate: st.latestDate,
      totalDraws: st.totalDraws,
      totalRecords: st.totalRecords,
      digitSampled: st.digitSampled,
      hotNumbers: hotSorted,
      overdueNumbers: overdueSorted,
      digitFreq: st.digitFreq,
      dailyPicks: {
        hot: hotArr,
        cold: coldArr,
        balanced: balArr,
        jackpot: jackpotPairs
      }
    };
  }

  return {
    generatedAt: new Date().toISOString(),
    earliestDate: stats.earliestDate,
    latestDate: stats.latestDate,
    totalDraws: stats.operatorDraws,
    totalRecords: stats.winningRecords,
    operators: operatorsOut
  };
}

main();

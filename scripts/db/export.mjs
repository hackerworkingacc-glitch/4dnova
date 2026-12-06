/**
 * Zero-Cost Static CDN Shard Exporter
 * Compiles SQLite master DB (database/4dnova.db) into ultra-fast static shards under public/data/:
 *  - public/data/db-stats.json              (database coverage & stats)
 *  - public/data/past-index.json            (all available draw dates for calendar)
 *  - public/data/past/{YYYY-MM}.json        (monthly past-draw shards)
 *  - public/data/history/s00.json..s63.json (64 canonical-permutation shards for <50ms 1985-2026 lookups!)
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

  // Merge Cambodia daily draws (G, N) AND fallback structured draws for any recent MY/SG date lacking past_pages HTML (e.g. today!)
  const allDrawRows = db
    .prepare(
      'SELECT draw_date, operator_code, draw_no, p1, p2, p3, specials_json, consolations_json FROM draws ORDER BY draw_date DESC'
    )
    .all();

  for (const r of allDrawRows) {
    const ym = r.draw_date.slice(0, 7);
    const code = r.operator_code;
    if (code === 'G' || code === 'N') {
      if (!byMonth[ym]) byMonth[ym] = {};
      if (!byMonth[ym][r.draw_date]) byMonth[ym][r.draw_date] = {};
      const key = code === 'G' ? 'g' : 'n';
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

  const allPastDates = [...allPastDatesSet].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  const myDates = [...mySgDatesSet].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));

  for (const [ym, obj] of Object.entries(byMonth)) {
    fs.writeFileSync(path.join(PAST_DIR, `${ym}.json`), JSON.stringify(obj));
  }
  fs.writeFileSync(
    path.join(DATA_DIR, 'past-index.json'),
    JSON.stringify({ dates: allPastDates, myDates })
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

  // 2b. Export compact G & N daily draws archive so CI hydration restores all 9 operators cleanly
  const gnRows = db
    .prepare("SELECT draw_date, operator_code, p1, p2, p3, specials_json, consolations_json FROM draws WHERE operator_code IN ('G','N') ORDER BY draw_date DESC")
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

  db.close();
  console.log(
    `Exported in ${((Date.now() - t0) / 1000).toFixed(2)}s | ${stats.earliestDate}..${stats.latestDate} | ${stats.drawDays} draw days | ${stats.operatorDraws} operator draws | ${stats.winningRecords} winning records | 64 shards total ${(totalShardBytes / 1024 / 1024).toFixed(2)} MB (max shard ${(maxShardBytes / 1024).toFixed(1)} KB)`
  );
}

main();

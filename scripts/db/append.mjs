/**
 * Incremental Live-Draw Append Script
 * Runs after every new 4D draw (locally or via GitHub Actions cloud cron):
 *  1. Syncs latest live JSON feeds (feedwest/feedeast/feedsg + zh-cn) into public/
 *  2. Parses today's live feeds + checks last 7 days of past-results
 *  3. Appends any new/updated draw results into SQLite database/4dnova.db (idempotent)
 *  4. Re-exports updated CDN shards under public/data/
 *
 * Usage: node scripts/db/append.mjs [--days=7]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { openDatabase, parsePastResultsHtml, createUpsertHelpers, PUBLIC_DIR } from './core.mjs';
import { parseGrandDragonCheck4d, parseNineLottoOfficial, parse4dPredictOperator } from './backfill-daily.mjs';

const FEEDS = [
  'feedwest.json',
  'feedeast.json',
  'feedsg.json',
  'zh-cn/feedwest.json',
  'zh-cn/feedeast.json',
  'zh-cn/feedsg.json'
];

function parseFeedDateToIso(ddStr) {
  // Format: "(Sun) 06-Dec-2026" -> "2026-12-06"
  if (!ddStr) return null;
  const m = ddStr.match(/(\d{2})-([A-Za-z]{3})-(\d{4})/);
  if (!m) return null;
  const months = {
    Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
    Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12'
  };
  const mm = months[m[2]];
  if (!mm) return null;
  return `${m[3]}-${mm}-${m[1]}`;
}

function extractFeedOperatorDraws(feedObj, mappings) {
  const byDate = {};
  for (const [feedKey, opCode] of mappings) {
    const obj = feedObj?.[feedKey];
    if (!obj || !obj.P1 || !/^\d{4}$/.test(obj.P1) || !/^\d{4}$/.test(obj.P2 || '') || !/^\d{4}$/.test(obj.P3 || '')) {
      continue;
    }
    const iso = parseFeedDateToIso(obj.DD);
    if (!iso) continue;
    const specials = [];
    for (let i = 1; i <= 13; i++) {
      if (obj[`S${i}`] && /^\d{4}$/.test(obj[`S${i}`])) specials.push(obj[`S${i}`]);
    }
    const consolations = [];
    for (let i = 1; i <= 10; i++) {
      if (obj[`C${i}`] && /^\d{4}$/.test(obj[`C${i}`])) consolations.push(obj[`C${i}`]);
    }
    if (!byDate[iso]) byDate[iso] = [];
    byDate[iso].push({
      draw_date: iso,
      operator_code: opCode,
      draw_no: obj.DN || null,
      p1: obj.P1,
      p2: obj.P2,
      p3: obj.P3,
      zodiac: obj.ZODIAC || null,
      specials,
      consolations
    });
  }
  return byDate;
}

async function main() {
  const daysArg = process.argv.find((a) => a.startsWith('--days='));
  const lookbackDays = daysArg ? Number(daysArg.slice(7)) || 7 : 7;
  const startedAt = new Date().toISOString();

  // 1. Fetch & save latest live JSON feeds
  const loadedFeeds = {};
  for (const f of FEEDS) {
    try {
      const res = await fetch(`https://www.4dmoon.com/${f}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        signal: AbortSignal.timeout(15000)
      });
      if (!res.ok) continue;
      const text = await res.text();
      const json = JSON.parse(text);
      const dest = path.join(PUBLIC_DIR, f);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, text, 'utf8');
      loadedFeeds[f] = json;
      console.log(`Synced live feed: ${f}`);
    } catch (e) {
      console.warn(`Skipped live feed ${f}:`, e.message);
    }
  }

  const db = openDatabase();
  const { saveParsedDay } = createUpsertHelpers(db);

  // If running on a fresh CI runner where SQLite isn't cached, hydrate from public/data/past/*.json first
  const existingCount = db.prepare('SELECT COUNT(*) AS cnt FROM draws').get().cnt;
  if (existingCount === 0) {
    const pastDir = path.join(PUBLIC_DIR, 'data', 'past');
    if (fs.existsSync(pastDir)) {
      let seeded = 0;
      for (const file of fs.readdirSync(pastDir).filter((f) => f.endsWith('.json'))) {
        const monthObj = JSON.parse(fs.readFileSync(path.join(pastDir, file), 'utf8'));
        for (const [dt, content] of Object.entries(monthObj)) {
          const synthetic = `<div id="sectionA">${content.a || ''}</div><div id="sectionB">${content.b || ''}</div><div id="sectionC">${content.c || ''}</div><div id="autorotate">`;
          const parsed = parsePastResultsHtml(dt, synthetic);
          if (parsed) {
            saveParsedDay(parsed);
            seeded++;
          } else if (content.ops && Object.keys(content.ops).length > 0) {
            const draws = Object.entries(content.ops).map(([opCode, d]) => ({
              draw_date: dt,
              operator_code: opCode,
              draw_no: d.dn || null,
              p1: d.p1,
              p2: d.p2,
              p3: d.p3,
              zodiac: null,
              specials: d.s || [],
              consolations: d.c || []
            }));
            saveParsedDay({ date: dt, westHtml: '', eastHtml: '', sgHtml: '', draws });
            seeded++;
          }
        }
      }
      console.log(`Hydrated fresh SQLite DB with ${seeded} historical draw days from public/data/past/.`);
    }
    const gnPath = path.join(PUBLIC_DIR, 'data', 'daily-gn-archive.json');
    if (fs.existsSync(gnPath)) {
      const gnRows = JSON.parse(fs.readFileSync(gnPath, 'utf8'));
      for (const [op, dt, p1, p2, p3, specials, consolations] of gnRows) {
        saveParsedDay({
          date: dt,
          westHtml: '',
          eastHtml: '',
          sgHtml: '',
          draws: [{ draw_date: dt, operator_code: op, draw_no: null, p1, p2, p3, zodiac: null, specials, consolations }]
        });
      }
      console.log(`Hydrated ${gnRows.length} Grand Dragon / Nine Lotto draws from daily-gn-archive.json.`);
    }
  }

  let totalAppendedDraws = 0;
  let datesChecked = 0;

  // 2. Append completed draws from today's live feeds into SQLite
  const feedBuckets = [
    extractFeedOperatorDraws(loadedFeeds['feedwest.json'], [['D', 'D'], ['M', 'M'], ['T', 'T'], ['G', 'G'], ['N', 'N']]),
    extractFeedOperatorDraws(loadedFeeds['feedeast.json'], [['K', 'K'], ['B', 'B'], ['W', 'W']]),
    extractFeedOperatorDraws(loadedFeeds['feedsg.json'], [['S', 'S']])
  ];
  const mergedLiveByDate = {};
  for (const bucket of feedBuckets) {
    for (const [dt, arr] of Object.entries(bucket)) {
      if (!mergedLiveByDate[dt]) mergedLiveByDate[dt] = [];
      mergedLiveByDate[dt].push(...arr);
    }
  }
  for (const [dt, draws] of Object.entries(mergedLiveByDate)) {
    saveParsedDay({ date: dt, westHtml: '', eastHtml: '', sgHtml: '', draws });
    totalAppendedDraws += draws.length;
    console.log(`Appended ${draws.length} live operator draws for ${dt}`);
  }

  // 3. Check last N days from past-results archive to capture full West/East/SG past-page HTML & any delayed draws
  const now = new Date();
  for (let i = 0; i <= lookbackDays; i++) {
    const d = new Date(now.getTime() - i * 86400000);
    const dt = d.toISOString().slice(0, 10);
    datesChecked++;
    try {
      const res = await fetch(`https://www.4dmoon.com/past-results/${dt}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        signal: AbortSignal.timeout(15000)
      });
      if (!res.ok) continue;
      const html = await res.text();
      if (!html.includes('class="mbx"')) continue;
      const parsed = parsePastResultsHtml(dt, html);
      if (parsed && parsed.draws.length > 0) {
        saveParsedDay(parsed);
        totalAppendedDraws += parsed.draws.length;
        console.log(`Archived past draw page & ${parsed.draws.length} operator draws for ${dt}`);
      }
    } catch {
      // ignore transient errors
    }

    // Also append daily Grand Dragon 4D (G), Nine Lotto (N), Perdana 4D (P) & Lucky Hari Hari 4D (H)
    try {
      const rG = await fetch(`https://www.check4d.org/past-results/${dt}/`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        signal: AbortSignal.timeout(12000)
      });
      if (rG.ok) {
        const gDraw = parseGrandDragonCheck4d(dt, await rG.text());
        if (gDraw) {
          saveParsedDay({ date: dt, westHtml: '', eastHtml: '', sgHtml: '', draws: [gDraw] });
          totalAppendedDraws++;
        }
      }
    } catch {}
    try {
      const rN = await fetch(`https://www.9lotto.com/result/${dt}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        signal: AbortSignal.timeout(12000)
      });
      if (rN.ok) {
        const nDraw = parseNineLottoOfficial(dt, await rN.text());
        if (nDraw) {
          saveParsedDay({ date: dt, westHtml: '', eastHtml: '', sgHtml: '', draws: [nDraw] });
          totalAppendedDraws++;
        }
      }
    } catch {}
    try {
      const rP = await fetch(`https://cambodia.4dpredict.app/perdana4d/?d=${dt}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        signal: AbortSignal.timeout(12000)
      });
      if (rP.ok) {
        const pDraw = parse4dPredictOperator(dt, await rP.text(), 'P');
        if (pDraw) {
          saveParsedDay({ date: dt, westHtml: '', eastHtml: '', sgHtml: '', draws: [pDraw] });
          totalAppendedDraws++;
        }
      }
    } catch {}
    try {
      const rH = await fetch(`https://cambodia.4dpredict.app/hari4d/?d=${dt}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        signal: AbortSignal.timeout(12000)
      });
      if (rH.ok) {
        const hDraw = parse4dPredictOperator(dt, await rH.text(), 'H');
        if (hDraw) {
          saveParsedDay({ date: dt, westHtml: '', eastHtml: '', sgHtml: '', draws: [hDraw] });
          totalAppendedDraws++;
        }
      }
    } catch {}
  }

  // 3b. Synthesize static fallback public/feedcambodia.json & public/zh-cn/feedcambodia.json from latest DB/live draws
  try {
    const makeStaticFeed = (row) => {
      if (!row) return undefined;
      const [y, m, d] = row.draw_date.split('-').map(Number);
      const dtObj = new Date(Date.UTC(y, m - 1, d));
      const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const feed = {
        DD: `(${days[dtObj.getUTCDay()]}) ${String(d).padStart(2, '0')}-${months[m - 1]}-${y}`,
        DN: row.draw_no || '',
        LS: '0',
        P1: row.p1,
        P2: row.p2,
        P3: row.p3
      };
      const sp = JSON.parse(row.specials_json || '[]');
      const co = JSON.parse(row.consolations_json || '[]');
      sp.forEach((v, idx) => { feed[`S${idx + 1}`] = v; });
      co.forEach((v, idx) => { feed[`C${idx + 1}`] = v; });
      return feed;
    };
    const latestOf = (code) =>
      db.prepare('SELECT draw_date, draw_no, p1, p2, p3, specials_json, consolations_json FROM draws WHERE operator_code = ? ORDER BY draw_date DESC LIMIT 1').get(code);
    const cambodiaStatic = {
      G: loadedFeeds['feedwest.json']?.G || makeStaticFeed(latestOf('G')),
      N: loadedFeeds['feedwest.json']?.N || makeStaticFeed(latestOf('N')),
      P: makeStaticFeed(latestOf('P')),
      H: makeStaticFeed(latestOf('H'))
    };
    const cStr = JSON.stringify(cambodiaStatic);
    fs.writeFileSync(path.join(PUBLIC_DIR, 'feedcambodia.json'), cStr, 'utf8');
    fs.mkdirSync(path.join(PUBLIC_DIR, 'zh-cn'), { recursive: true });
    fs.writeFileSync(path.join(PUBLIC_DIR, 'zh-cn', 'feedcambodia.json'), cStr, 'utf8');
    console.log('Synthesized static live fallback: feedcambodia.json & zh-cn/feedcambodia.json');
  } catch (e) {
    console.warn('Could not synthesize feedcambodia.json:', e.message);
  }

  db.prepare(
    'INSERT INTO sync_logs (run_type, started_at, finished_at, dates_checked, draws_saved, notes) VALUES (?, ?, ?, ?, ?, ?)'
  ).run('append', startedAt, new Date().toISOString(), datesChecked, totalAppendedDraws, `lookback=${lookbackDays}d`);
  db.close();

  // 4. Re-export static CDN shards
  console.log('Exporting updated CDN shards...');
  execFileSync(process.execPath, [path.join(import.meta.dirname, 'export.mjs')], { stdio: 'inherit' });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

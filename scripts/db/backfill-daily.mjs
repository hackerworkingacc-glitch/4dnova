/**
 * Resumable Daily-Draw Historical Backfill for Cambodia 4D (G, N, P, H)
 * - Grand Dragon 4D (G):   2020-03-01 -> today via check4d.org past-results archive
 * - Nine Lotto (N):        2022-06-01 -> today via 9lotto.com official past-results archive
 * - Perdana 4D (P):        2018-12-16 -> today via cambodia.4dpredict.app/perdana4d/?d=
 * - Lucky Hari Hari (H):   2019-01-01 -> today via cambodia.4dpredict.app/hari4d/?d=
 *
 * Uses separate checkpoint keys (`G:YYYY-MM-DD`, `N:...`, `P:...`, `H:...`) in `backfill_checkpoints`
 * for full resumability (断点续传).
 *
 * Usage:
 *   node scripts/db/backfill-daily.mjs [--concurrency=20] [--only=G|N|P|H|PH]
 */
import { openDatabase, createUpsertHelpers } from './core.mjs';

function parseArgs(argv) {
  const args = {
    concurrency: 16,
    only: null,
    gdFrom: '2020-03-01',
    nFrom: '2022-06-01',
    pFrom: '2018-12-16',
    hFrom: '2019-01-01',
    to: new Date().toISOString().slice(0, 10)
  };
  for (const raw of argv.slice(2)) {
    if (raw.startsWith('--concurrency=')) args.concurrency = Math.max(1, Number(raw.slice(14)) || 16);
    else if (raw.startsWith('--only=')) args.only = raw.slice(7).toUpperCase();
    else if (raw.startsWith('--gd-from=')) args.gdFrom = raw.slice(10);
    else if (raw.startsWith('--n-from=')) args.nFrom = raw.slice(9);
    else if (raw.startsWith('--p-from=')) args.pFrom = raw.slice(9);
    else if (raw.startsWith('--h-from=')) args.hFrom = raw.slice(9);
    else if (raw.startsWith('--to=')) args.to = raw.slice(5);
  }
  return args;
}

function generateEveryDay(fromStr, toStr) {
  const out = [];
  const start = new Date(`${fromStr}T00:00:00Z`);
  const end = new Date(`${toStr}T00:00:00Z`);
  for (let t = end.getTime(); t >= start.getTime(); t -= 86400000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

function extractById(html, id) {
  const m = html.match(new RegExp(`id=["']${id}["'][^>]*>\\s*([^<\\s]+)\\s*<`, 'i'));
  return m ? m[1].trim() : '';
}

export function parseGrandDragonCheck4d(dateStr, html) {
  if (!html.includes('id="gp1"')) return null;
  const p1 = extractById(html, 'gp1');
  const p2 = extractById(html, 'gp2');
  const p3 = extractById(html, 'gp3');
  if (!/^\d{4}$/.test(p1) || !/^\d{4}$/.test(p2) || !/^\d{4}$/.test(p3)) return null;

  const specials = [];
  for (let i = 1; i <= 13; i++) {
    const v = extractById(html, `gs${i}`);
    if (/^\d{4}$/.test(v)) specials.push(v);
  }
  const consolations = [];
  for (let i = 1; i <= 10; i++) {
    const v = extractById(html, `gc${i}`);
    if (/^\d{4}$/.test(v)) consolations.push(v);
  }
  if (specials.length === 0 && consolations.length === 0) return null;

  return {
    draw_date: dateStr,
    operator_code: 'G',
    draw_no: null,
    p1,
    p2,
    p3,
    zodiac: null,
    specials,
    consolations
  };
}

export function parseNineLottoOfficial(dateStr, html) {
  // Verify page actually rendered requested date (9lotto falls back to latest date when date has no draw!)
  if (!html.includes(`placeholder="${dateStr}"`)) return null;
  const p1 = extractById(html, 'n1');
  const p2 = extractById(html, 'n2');
  const p3 = extractById(html, 'n3');
  if (!/^\d{4}$/.test(p1) || !/^\d{4}$/.test(p2) || !/^\d{4}$/.test(p3)) return null;

  const spLetters = 'ABCDEFGHIJKLM'.split('');
  const coLetters = 'NOPQRSTUVW'.split('');
  const specials = [];
  for (const ch of spLetters) {
    const v = extractById(html, `n${ch}`);
    if (/^\d{4}$/.test(v)) specials.push(v);
  }
  const consolations = [];
  for (const ch of coLetters) {
    const v = extractById(html, `n${ch}`);
    if (/^\d{4}$/.test(v)) consolations.push(v);
  }
  if (specials.length === 0 && consolations.length === 0) return null;

  return {
    draw_date: dateStr,
    operator_code: 'N',
    draw_no: null,
    p1,
    p2,
    p3,
    zodiac: null,
    specials,
    consolations
  };
}

export function parse4dPredictOperator(dateStr, html, opCode) {
  if (!html || !html.includes(dateStr)) return null;
  const trTop = html.match(/<tr class="is-size-2[^"]*">([\s\S]*?)<\/tr>/i);
  const top3 = trTop ? trTop[1].match(/\d{4}/g) || [] : [];
  if (top3.length < 3) return null;

  const spIdx = html.indexOf('>SPECIAL<');
  const coIdx = html.indexOf('>CONSOLATION<');
  if (spIdx === -1 || coIdx === -1 || coIdx <= spIdx) return null;
  const spHtml = html.slice(spIdx, coIdx);
  const coEnd = html.indexOf('</table>', coIdx);
  const coHtml = html.slice(coIdx, coEnd > coIdx ? coEnd : coIdx + 2000);

  const specials = [...spHtml.matchAll(/<td[^>]*>\s*(\d{4})\s*<\/td>/gi)].map((m) => m[1]);
  const consolations = [...coHtml.matchAll(/<td[^>]*>\s*(\d{4})\s*<\/td>/gi)].map((m) => m[1]);
  if (specials.length === 0 && consolations.length === 0) return null;

  return {
    draw_date: dateStr,
    operator_code: opCode,
    draw_no: null,
    p1: top3[0],
    p2: top3[1],
    p3: top3[2],
    zodiac: null,
    specials: specials.slice(0, 13),
    consolations: consolations.slice(0, 10)
  };
}

async function fetchUrl(url, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(15000)
      });
      if (!r.ok) {
        if (r.status >= 500 && attempt < retries) {
          await new Promise((res) => setTimeout(res, 500 * (attempt + 1)));
          continue;
        }
        return { ok: false, status: r.status };
      }
      return { ok: true, html: await r.text() };
    } catch {
      if (attempt < retries) {
        await new Promise((res) => setTimeout(res, 600 * (attempt + 1)));
        continue;
      }
      return { ok: false, status: 0 };
    }
  }
  return { ok: false, status: 0 };
}

async function runOperatorBackfill(db, helpers, op, fromStr, toStr, concurrency, urlFn, parseFn) {
  const { saveParsedDay, upsertCheckpoint } = helpers;
  const doneSet = new Set(
    db
      .prepare("SELECT check_date FROM backfill_checkpoints WHERE check_date LIKE ? AND status IN ('found','empty')")
      .all(`${op}:%`)
      .map((r) => r.check_date.slice(2))
  );

  const candidates = generateEveryDay(fromStr, toStr);
  const pending = candidates.filter((d) => !doneSet.has(d));
  console.log(`\n[${op}] Range ${fromStr}..${toStr} | Total: ${candidates.length} | Done: ${doneSet.size} | Pending: ${pending.length}`);
  if (pending.length === 0) return { checked: 0, found: 0 };

  let idx = 0;
  let checked = 0;
  let found = 0;
  let errors = 0;
  const t0 = Date.now();

  async function worker() {
    while (idx < pending.length) {
      const dt = pending[idx++];
      const res = await fetchUrl(urlFn(dt));
      checked++;
      const cpKey = `${op}:${dt}`;
      if (!res.ok) {
        errors++;
        upsertCheckpoint.run(cpKey, 'error', 0);
      } else {
        const draw = parseFn(dt, res.html);
        if (draw) {
          // Save draw & prize rows into SQLite without touching past_pages HTML
          saveParsedDay({ date: dt, westHtml: '', eastHtml: '', sgHtml: '', draws: [draw] });
          upsertCheckpoint.run(cpKey, 'found', 1);
          found++;
        } else {
          upsertCheckpoint.run(cpKey, 'empty', 0);
        }
      }
      if (checked % 150 === 0 || checked === pending.length) {
        const rate = (checked / Math.max(0.1, (Date.now() - t0) / 1000)).toFixed(1);
        console.log(`[${op} ${dt}] ${checked}/${pending.length} (${rate}/s) | +${found} draws | errors=${errors}`);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  return { checked, found };
}

// Run only when invoked directly
if (process.argv[1] && process.argv[1].endsWith('backfill-daily.mjs')) {
  const args = parseArgs(process.argv);
  const startedAt = new Date().toISOString();
  const db = openDatabase();
  const helpers = createUpsertHelpers(db);

  let totalChecked = 0;
  let totalFound = 0;

  const shouldRun = (code) => !args.only || args.only.includes(code);

  if (shouldRun('G')) {
    const rG = await runOperatorBackfill(
      db,
      helpers,
      'G',
      args.gdFrom,
      args.to,
      args.concurrency,
      (dt) => `https://www.check4d.org/past-results/${dt}/`,
      parseGrandDragonCheck4d
    );
    totalChecked += rG.checked;
    totalFound += rG.found;
  }

  if (shouldRun('N')) {
    const rN = await runOperatorBackfill(
      db,
      helpers,
      'N',
      args.nFrom,
      args.to,
      args.concurrency,
      (dt) => `https://www.9lotto.com/result/${dt}`,
      parseNineLottoOfficial
    );
    totalChecked += rN.checked;
    totalFound += rN.found;
  }

  if (shouldRun('P')) {
    const rP = await runOperatorBackfill(
      db,
      helpers,
      'P',
      args.pFrom,
      args.to,
      args.concurrency,
      (dt) => `https://cambodia.4dpredict.app/perdana4d/?d=${dt}`,
      (dt, html) => parse4dPredictOperator(dt, html, 'P')
    );
    totalChecked += rP.checked;
    totalFound += rP.found;
  }

  if (shouldRun('H')) {
    const rH = await runOperatorBackfill(
      db,
      helpers,
      'H',
      args.hFrom,
      args.to,
      args.concurrency,
      (dt) => `https://cambodia.4dpredict.app/hari4d/?d=${dt}`,
      (dt, html) => parse4dPredictOperator(dt, html, 'H')
    );
    totalChecked += rH.checked;
    totalFound += rH.found;
  }

  db.prepare(
    'INSERT INTO sync_logs (run_type, started_at, finished_at, dates_checked, draws_saved, notes) VALUES (?, ?, ?, ?, ?, ?)'
  ).run('backfill-daily', startedAt, new Date().toISOString(), totalChecked, totalFound, `Cambodia G+N+P+H daily backfill`);

  db.close();
  console.log(`\nDaily backfill done! Checked ${totalChecked} dates, saved ${totalFound} Cambodia draws.`);
}

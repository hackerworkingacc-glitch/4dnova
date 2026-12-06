/**
 * Resumable full-history backfill (1985–2026+) into SQLite database/4dnova.db
 *
 * Features:
 * - Automatic checkpointing (backfill_checkpoints table) — Ctrl+C anytime & re-run to resume!
 * - Configurable date range, concurrency, and Special Tuesday scan
 * - Polite retries with exponential backoff
 *
 * Usage examples:
 *   node scripts/db/backfill.mjs                              # Full 1985-05-01 -> today (Wed/Sat/Sun + Tue)
 *   node scripts/db/backfill.mjs --from=2020-01-01            # 2020 -> today
 *   node scripts/db/backfill.mjs --from=1985-05-01 --to=1999-12-31 --concurrency=16
 *   node scripts/db/backfill.mjs --no-tue                     # Only Wed/Sat/Sun (faster)
 */
import fs from 'node:fs';
import path from 'node:path';
import { openDatabase, parsePastResultsHtml, createUpsertHelpers, PUBLIC_DIR } from './core.mjs';

function parseArgs(argv) {
  const args = {
    from: '1985-05-01',
    to: new Date().toISOString().slice(0, 10),
    concurrency: 14,
    includeTue: true,
    includeOtherDays: false,
    limit: Infinity,
    seedLocal: true
  };
  for (const raw of argv.slice(2)) {
    if (raw.startsWith('--from=')) args.from = raw.slice(7);
    else if (raw.startsWith('--to=')) args.to = raw.slice(5);
    else if (raw.startsWith('--concurrency=')) args.concurrency = Math.max(1, Number(raw.slice(14)) || 12);
    else if (raw.startsWith('--limit=')) args.limit = Math.max(1, Number(raw.slice(8)) || Infinity);
    else if (raw === '--no-tue') args.includeTue = false;
    else if (raw === '--all-days') args.includeOtherDays = true;
    else if (raw === '--no-seed-local') args.seedLocal = false;
  }
  return args;
}

// Fast local seed from already-downloaded public/data/past/*.json if DB is fresh
function seedFromExistingLocal(db, saveParsedDay) {
  const pastDir = path.join(PUBLIC_DIR, 'data', 'past');
  if (!fs.existsSync(pastDir)) return 0;
  const existingCheck = new Set(
    db.prepare('SELECT check_date FROM backfill_checkpoints WHERE status = ?').all('found').map((r) => r.check_date)
  );
  let seeded = 0;
  for (const file of fs.readdirSync(pastDir).filter((f) => f.endsWith('.json'))) {
    const monthObj = JSON.parse(fs.readFileSync(path.join(pastDir, file), 'utf8'));
    for (const [dt, content] of Object.entries(monthObj)) {
      if (existingCheck.has(dt)) continue;
      // Reconstruct synthetic HTML wrapper to reuse parser cleanly
      const synthetic = `<div id="sectionA">${content.a || ''}</div><div id="sectionB">${content.b || ''}</div><div id="sectionC">${content.c || ''}</div><div id="autorotate">`;
      const parsed = parsePastResultsHtml(dt, synthetic);
      if (parsed) {
        saveParsedDay(parsed);
        seeded++;
      }
    }
  }
  return seeded;
}

function generateCandidateDates(fromStr, toStr, includeTue, includeOtherDays) {
  const dates = [];
  const start = new Date(`${fromStr}T00:00:00Z`);
  const end = new Date(`${toStr}T00:00:00Z`);
  // Walk backwards (newest -> oldest) so recent years finish first!
  for (let t = end.getTime(); t >= start.getTime(); t -= 86400000) {
    const d = new Date(t);
    const dow = d.getUTCDay(); // 0=Sun, 2=Tue, 3=Wed, 6=Sat
    if (includeOtherDays || dow === 0 || dow === 3 || dow === 6 || (includeTue && dow === 2)) {
      dates.push(d.toISOString().slice(0, 10));
    }
  }
  return dates;
}

async function fetchDayWithRetry(dateStr, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`https://www.4dmoon.com/past-results/${dateStr}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(15000)
      });
      if (!res.ok) {
        if (res.status >= 500 && attempt < retries) {
          await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
          continue;
        }
        return { ok: false, status: res.status };
      }
      const html = await res.text();
      return { ok: true, html };
    } catch {
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        continue;
      }
      return { ok: false, status: 0 };
    }
  }
  return { ok: false, status: 0 };
}

async function main() {
  const args = parseArgs(process.argv);
  const startedAt = new Date().toISOString();
  const db = openDatabase();
  const { saveParsedDay, upsertCheckpoint } = createUpsertHelpers(db);

  if (args.seedLocal) {
    const seeded = seedFromExistingLocal(db, saveParsedDay);
    if (seeded > 0) console.log(`Seeded ${seeded} already-downloaded dates from public/data/past/ into SQLite.`);
  }

  // Load already checked dates (found or empty) so we resume cleanly!
  const doneRows = db
    .prepare("SELECT check_date FROM backfill_checkpoints WHERE status IN ('found', 'empty')")
    .all();
  const doneSet = new Set(doneRows.map((r) => r.check_date));

  const allCandidates = generateCandidateDates(args.from, args.to, args.includeTue, args.includeOtherDays);
  let pending = allCandidates.filter((d) => !doneSet.has(d));
  if (pending.length > args.limit) pending = pending.slice(0, args.limit);

  console.log(
    `Backfill range ${args.from} -> ${args.to} | Total candidates: ${allCandidates.length} | Already checkpointed: ${
      allCandidates.length - pending.length
    } | Pending: ${pending.length} (concurrency=${args.concurrency})`
  );

  if (pending.length === 0) {
    console.log('All dates in range are already backfilled!');
    db.close();
    return;
  }

  let idx = 0;
  let checked = 0;
  let foundDates = 0;
  let drawsSaved = 0;
  let errors = 0;
  const t0 = Date.now();

  async function worker() {
    while (idx < pending.length) {
      const dt = pending[idx++];
      const res = await fetchDayWithRetry(dt);
      checked++;
      if (!res.ok) {
        errors++;
        upsertCheckpoint.run(dt, 'error', 0);
      } else if (!res.html.includes('class="mbx"')) {
        upsertCheckpoint.run(dt, 'empty', 0);
      } else {
        const parsed = parsePastResultsHtml(dt, res.html);
        if (parsed && parsed.draws.length > 0) {
          saveParsedDay(parsed);
          foundDates++;
          drawsSaved += parsed.draws.length;
        } else {
          upsertCheckpoint.run(dt, 'empty', 0);
        }
      }

      if (checked % 100 === 0 || checked === pending.length) {
        const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
        const rate = (checked / Math.max(0.1, (Date.now() - t0) / 1000)).toFixed(1);
        console.log(
          `[${dt}] ${checked}/${pending.length} checked (${rate}/s, ${elapsed}s) | +${foundDates} draw days | +${drawsSaved} operator draws | errors=${errors}`
        );
      }
    }
  }

  await Promise.all(Array.from({ length: args.concurrency }, worker));

  const finishedAt = new Date().toISOString();
  db.prepare(
    'INSERT INTO sync_logs (run_type, started_at, finished_at, dates_checked, draws_saved, notes) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    'backfill',
    startedAt,
    finishedAt,
    checked,
    drawsSaved,
    `range=${args.from}..${args.to}, foundDays=${foundDates}, errors=${errors}`
  );

  const totals = db
    .prepare(
      'SELECT COUNT(DISTINCT draw_date) AS days, COUNT(*) AS draws, MIN(draw_date) AS minDate, MAX(draw_date) AS maxDate FROM draws'
    )
    .get();
  const prizeTotal = db.prepare('SELECT COUNT(*) AS cnt FROM draw_prizes').get();
  console.log('\n=== SQLite Database Summary ===');
  console.log(
    `Date Range: ${totals.minDate} -> ${totals.maxDate} | Draw Days: ${totals.days} | Operator Draws: ${totals.draws} | Winning 4D Records: ${prizeTotal.cnt}`
  );

  db.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

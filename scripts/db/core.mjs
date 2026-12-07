import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const ROOT_DIR = path.resolve(import.meta.dirname, '..', '..');
export const DB_DIR = path.join(ROOT_DIR, 'database');
export const DB_PATH = path.join(DB_DIR, '4dnova.db');
export const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

export const OP_CODES = ['M', 'D', 'T', 'K', 'B', 'W', 'S', 'G', 'N', 'P', 'H'];
export const PRIZE_TIERS = ['1st', '2nd', '3rd', 'Special', 'Consolation'];
export const SHARD_COUNT = 64;

export function canonicalKey(num4d) {
  return String(num4d).split('').sort().join('');
}

export function shardForCanonical(canon) {
  // Deterministic FNV-1a 32-bit hash -> 0..63 (must match frontend src/utils/historyShard.ts!)
  let h = 2166136261;
  for (let i = 0; i < canon.length; i++) {
    h ^= canon.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % SHARD_COUNT;
}

export function openDatabase() {
  fs.mkdirSync(DB_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS draws (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      draw_date TEXT NOT NULL,
      operator_code TEXT NOT NULL,
      draw_no TEXT,
      p1 TEXT NOT NULL,
      p2 TEXT NOT NULL,
      p3 TEXT NOT NULL,
      zodiac TEXT,
      specials_json TEXT NOT NULL,
      consolations_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(draw_date, operator_code)
    );

    CREATE TABLE IF NOT EXISTS draw_prizes (
      draw_date TEXT NOT NULL,
      operator_code TEXT NOT NULL,
      number_4d TEXT NOT NULL,
      canonical_key TEXT NOT NULL,
      prize_tier TEXT NOT NULL,
      prize_pos INTEGER NOT NULL,
      PRIMARY KEY (draw_date, operator_code, prize_tier, prize_pos)
    );

    CREATE INDEX IF NOT EXISTS idx_prizes_num ON draw_prizes(number_4d, draw_date DESC);
    CREATE INDEX IF NOT EXISTS idx_prizes_canon ON draw_prizes(canonical_key, draw_date DESC);
    CREATE INDEX IF NOT EXISTS idx_draws_date ON draws(draw_date DESC);

    CREATE TABLE IF NOT EXISTS past_pages (
      draw_date TEXT PRIMARY KEY,
      west_html TEXT NOT NULL DEFAULT '',
      east_html TEXT NOT NULL DEFAULT '',
      sg_html TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS backfill_checkpoints (
      check_date TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      operators_found INTEGER NOT NULL DEFAULT 0,
      checked_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sync_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_type TEXT NOT NULL,
      started_at TEXT NOT NULL,
      finished_at TEXT NOT NULL,
      dates_checked INTEGER NOT NULL DEFAULT 0,
      draws_saved INTEGER NOT NULL DEFAULT 0,
      notes TEXT
    );
  `);
  return db;
}

export function parsePastResultsHtml(dateStr, html) {
  const getSection = (id, nextMarker) => {
    const startIdx = html.indexOf(`id="${id}"`);
    if (startIdx === -1) return '';
    const openEnd = html.indexOf('>', startIdx) + 1;
    let endIdx = nextMarker ? html.indexOf(nextMarker, openEnd) : -1;
    if (endIdx === -1) endIdx = html.indexOf('<div id="autorotate"', openEnd);
    if (endIdx === -1) return '';
    let chunk = html.slice(openEnd, endIdx).trim();
    if (!nextMarker) chunk = chunk.replace(/(<\/div>\s*){3,5}$/, '');
    else chunk = chunk.replace(/<\/div>\s*$/, '');
    return chunk.trim();
  };

  const secA = getSection('sectionA', '<div id="sectionB"');
  const secB = getSection('sectionB', '<div id="sectionC"');
  const secC = getSection('sectionC', null);
  if (!secA && !secB && !secC) return null;

  const draws = [];
  const extractCards = (secHtml) => {
    if (!secHtml) return;
    const parts = secHtml.split('<div class="mbx">').slice(1);
    for (const card of parts) {
      let op = null;
      if (card.includes('Damacai 1+3D')) op = 'D';
      else if (card.includes('Magnum 4D<br>')) op = 'M';
      else if (card.includes('SportsToto 4D<br>')) op = 'T';
      else if (card.includes('Grand Dragon 4D')) op = 'G';
      else if (card.includes('Nine Lotto')) op = 'N';
      else if (card.includes('Sandakan 4D<br>')) op = 'K';
      else if (card.includes('Sabah 4D<br>')) op = 'B';
      else if (card.includes('Sarawak CashSweep<br>')) op = 'W';
      else if (card.includes('Singapore 4D<br>')) op = 'S';
      if (!op) continue;

      const top3 = [...card.matchAll(/<td class="rtn">(\d{4})<\/td>/g)].map((m) => m[1]);
      if (top3.length < 3) continue;

      const dnMatch = card.match(/#([A-Za-z0-9/-]+)/);
      const drawNo = dnMatch ? `#${dnMatch[1]}` : null;
      const zodiacMatch = card.match(/Zodiac<\/td><td[^>]*>([A-Z]+)<\/td>/i);
      const zodiac = zodiacMatch ? zodiacMatch[1].toUpperCase() : null;

      const spIdx = card.indexOf('>Special<');
      const coIdx = card.indexOf('>Consolation<');
      const spHtml = spIdx !== -1 && coIdx !== -1 ? card.slice(spIdx, coIdx) : '';
      const coHtml = coIdx !== -1 ? card.slice(coIdx) : '';

      const specials = [...spHtml.matchAll(/<td class="rbn">(\d{4})<\/td>/g)].map((m) => m[1]);
      const consolations = [...coHtml.matchAll(/<td class="rbn">(\d{4})<\/td>/g)].map((m) => m[1]);

      draws.push({
        draw_date: dateStr,
        operator_code: op,
        draw_no: drawNo,
        p1: top3[0],
        p2: top3[1],
        p3: top3[2],
        zodiac,
        specials,
        consolations
      });
    }
  };

  extractCards(secA);
  extractCards(secB);
  extractCards(secC);

  if (draws.length === 0) return null;
  return { date: dateStr, westHtml: secA, eastHtml: secB, sgHtml: secC, draws };
}

export function createUpsertHelpers(db) {
  const upsertDraw = db.prepare(`
    INSERT INTO draws (draw_date, operator_code, draw_no, p1, p2, p3, zodiac, specials_json, consolations_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(draw_date, operator_code) DO UPDATE SET
      draw_no = excluded.draw_no,
      p1 = excluded.p1,
      p2 = excluded.p2,
      p3 = excluded.p3,
      zodiac = excluded.zodiac,
      specials_json = excluded.specials_json,
      consolations_json = excluded.consolations_json,
      updated_at = datetime('now')
  `);

  const deletePrizes = db.prepare(`
    DELETE FROM draw_prizes WHERE draw_date = ? AND operator_code = ?
  `);

  const insertPrize = db.prepare(`
    INSERT OR REPLACE INTO draw_prizes (draw_date, operator_code, number_4d, canonical_key, prize_tier, prize_pos)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const upsertPastPage = db.prepare(`
    INSERT INTO past_pages (draw_date, west_html, east_html, sg_html, updated_at)
    VALUES (?, ?, ?, ?, datetime('now'))
    ON CONFLICT(draw_date) DO UPDATE SET
      west_html = excluded.west_html,
      east_html = excluded.east_html,
      sg_html = excluded.sg_html,
      updated_at = datetime('now')
  `);

  const upsertCheckpoint = db.prepare(`
    INSERT INTO backfill_checkpoints (check_date, status, operators_found, checked_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(check_date) DO UPDATE SET
      status = excluded.status,
      operators_found = excluded.operators_found,
      checked_at = datetime('now')
  `);

  function saveParsedDay(parsed) {
    db.exec('BEGIN');
    try {
      if (parsed.westHtml || parsed.eastHtml || parsed.sgHtml) {
        upsertPastPage.run(parsed.date, parsed.westHtml || '', parsed.eastHtml || '', parsed.sgHtml || '');
      }
      for (const d of parsed.draws) {
        upsertDraw.run(
          d.draw_date,
          d.operator_code,
          d.draw_no || null,
          d.p1,
          d.p2,
          d.p3,
          d.zodiac || null,
          JSON.stringify(d.specials),
          JSON.stringify(d.consolations)
        );
        deletePrizes.run(d.draw_date, d.operator_code);
        insertPrize.run(d.draw_date, d.operator_code, d.p1, canonicalKey(d.p1), '1st', 0);
        insertPrize.run(d.draw_date, d.operator_code, d.p2, canonicalKey(d.p2), '2nd', 0);
        insertPrize.run(d.draw_date, d.operator_code, d.p3, canonicalKey(d.p3), '3rd', 0);
        d.specials.forEach((n, idx) => {
          insertPrize.run(d.draw_date, d.operator_code, n, canonicalKey(n), 'Special', idx);
        });
        d.consolations.forEach((n, idx) => {
          insertPrize.run(d.draw_date, d.operator_code, n, canonicalKey(n), 'Consolation', idx);
        });
      }
      upsertCheckpoint.run(parsed.date, 'found', parsed.draws.length);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  return { saveParsedDay, upsertCheckpoint };
}

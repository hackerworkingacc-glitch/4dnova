import { openDatabase, DB_PATH } from './core.mjs';
import fs from 'node:fs';

const db = openDatabase();
const totals = db
  .prepare(
    'SELECT COUNT(DISTINCT draw_date) AS days, COUNT(*) AS draws, MIN(draw_date) AS minDate, MAX(draw_date) AS maxDate FROM draws'
  )
  .get();
const prizes = db.prepare('SELECT COUNT(*) AS cnt FROM draw_prizes').get();
const pasts = db.prepare('SELECT COUNT(*) AS cnt FROM past_pages').get();
const cp = db
  .prepare("SELECT status, COUNT(*) AS cnt FROM backfill_checkpoints GROUP BY status")
  .all();
const byOp = db
  .prepare('SELECT operator_code, COUNT(*) AS cnt, MIN(draw_date) AS firstDate, MAX(draw_date) AS lastDate FROM draws GROUP BY operator_code ORDER BY cnt DESC')
  .all();
const logs = db.prepare('SELECT * FROM sync_logs ORDER BY id DESC LIMIT 5').all();

console.log('=== 4DNova SQLite Database Status ===');
console.log('DB File:', DB_PATH, `(${(fs.statSync(DB_PATH).size / 1024 / 1024).toFixed(2)} MB)`);
console.log(`Range: ${totals.minDate || '-'} -> ${totals.maxDate || '-'}`);
console.log(`Draw Days: ${totals.days} | Past Pages: ${pasts.cnt} | Operator Draws: ${totals.draws} | Winning 4D Records: ${prizes.cnt}`);
console.log('Checkpoints:', cp);
console.log('\nBy Operator:');
console.table(byOp);
if (logs.length) {
  console.log('Recent Sync Logs:');
  console.table(logs);
}
db.close();

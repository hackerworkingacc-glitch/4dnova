/**
 * Splits public/data/dictionary.json (31,000 entries) into 100 tiny ~11 KB shards
 * under public/data/dict-4d/{00..99}.json keyed by the last 2 digits (`num.slice(-2)`).
 * Both 4D entries (`1234`) and Tua Pek Kong 3D entries (`234`) share suffix `34`.
 *
 * Usage: node scripts/db/build-dict-shards.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../public/data');
const DICT_PATH = path.join(DATA_DIR, 'dictionary.json');
const OUT_DIR = path.join(DATA_DIR, 'dict-4d');

const dict = JSON.parse(fs.readFileSync(DICT_PATH, 'utf8'));
fs.mkdirSync(OUT_DIR, { recursive: true });

const shards = {};
for (let i = 0; i < 100; i++) {
  shards[String(i).padStart(2, '0')] = {};
}

for (const [src, map] of Object.entries(dict)) {
  if (!map || typeof map !== 'object') continue;
  for (const [num, entry] of Object.entries(map)) {
    if (num.length < 2) continue;
    const suffix = num.slice(-2);
    if (!shards[suffix]) continue;
    if (!shards[suffix][src]) shards[suffix][src] = {};
    shards[suffix][src][num] = entry;
  }
}

let totalBytes = 0;
let maxBytes = 0;
for (const [suffix, payloadObj] of Object.entries(shards)) {
  const payload = JSON.stringify(payloadObj);
  fs.writeFileSync(path.join(OUT_DIR, `${suffix}.json`), payload);
  totalBytes += payload.length;
  if (payload.length > maxBytes) maxBytes = payload.length;
}

console.log(
  `Generated 100 dict-4d shards under public/data/dict-4d/ | total ${(totalBytes / 1024).toFixed(1)} KB | max shard ${(maxBytes / 1024).toFixed(1)} KB`
);

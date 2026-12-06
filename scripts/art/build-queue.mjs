/**
 * Builds the prioritized, deduplicated 2x2 quad generation queue from public/data/dictionary.json.
 *
 * Strategy:
 *  - Deduplicates 19,149 entries across magnum/sportstoto/damacai/tpk into ~11,700 unique concepts
 *    (keyed by normalized ZH or EN meaning so identical concepts share crisp artwork across operators!).
 *  - Groups every 4 concepts into 1 single 2x2 quad sheet (q0000.webp .. q29xx.webp) -> 4x cheaper &
 *    4x fewer files (~2,930 WebP sheets total, ~130 MB — effortless for Git + Firebase Hosting!).
 *  - Priority ordering (highest user value first!):
 *      Tier 1: Popular dream keywords + ALL 628 大伯公 3D entries
 *      Tier 2: Concepts appearing in 2+ operators (Magnum + SportsToto + Damacai)
 *      Tier 3: Remaining single-operator concepts (100% coverage)
 *
 * Usage: node scripts/art/build-queue.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DICT_PATH = path.join(ROOT, 'public', 'data', 'dictionary.json');
const ART_DIR = path.join(ROOT, 'scripts', 'art');
const QUEUE_PATH = path.join(ART_DIR, 'queue.json');

const POPULAR_TERMS = new Set([
  '大伯公', '大伯', '大笑', '大包', '大军阀', '大肚婆', '公务员', '大力士',
  '财神', '观音', '佛', '龙', '虎', '蛇', '钱', '车', '金', '马', '狗', '猫', '猪', '鸡', '鱼', '鸟',
  '结婚', '婴儿', '警察', '医生', '鬼', '屋', '飞机', '船', '咖啡', '发财', '彩票', '黄金', '雨', '火'
]);

export function normalizeConceptKey(en = '', zh = '') {
  const cleanZh = String(zh || '').trim().replace(/\s+/g, '');
  if (cleanZh && cleanZh !== '—' && cleanZh !== '-') return `zh:${cleanZh}`;
  const cleanEn = String(en || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (cleanEn && cleanEn !== '—' && cleanEn !== '-') return `en:${cleanEn}`;
  return '';
}

function main() {
  const dict = JSON.parse(fs.readFileSync(DICT_PATH, 'utf8'));
  const concepts = new Map();

  for (const [src, map] of Object.entries(dict)) {
    for (const [num, [en = '', zh = '']] of Object.entries(map)) {
      const key = normalizeConceptKey(en, zh);
      if (!key) continue;
      let item = concepts.get(key);
      if (!item) {
        item = { key, en: en.trim(), zh: zh.trim(), sources: new Set(), sampleNum: num };
        concepts.set(key, item);
      } else {
        if (!item.en && en.trim()) item.en = en.trim();
        if (!item.zh && zh.trim()) item.zh = zh.trim();
      }
      item.sources.add(src);
    }
  }

  const list = [...concepts.values()].map((item) => {
    const isPopular = POPULAR_TERMS.has(item.zh) || [...POPULAR_TERMS].some((p) => item.zh.includes(p));
    const isTpk = item.sources.has('tpk');
    const srcCount = item.sources.size;
    // Lower tier number = generated first!
    let tier = 3;
    if (isPopular || isTpk) tier = 1;
    else if (srcCount >= 2) tier = 2;
    return {
      key: item.key,
      en: item.en,
      zh: item.zh,
      tier,
      srcCount,
      sampleNum: item.sampleNum
    };
  });

  list.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.srcCount !== b.srcCount) return b.srcCount - a.srcCount;
    return a.sampleNum.localeCompare(b.sampleNum);
  });

  // Pack 4 concepts per 2x2 quad sheet
  const quads = [];
  for (let i = 0; i < list.length; i += 4) {
    const slice = list.slice(i, i + 4);
    const id = `q${String(quads.length).padStart(4, '0')}`;
    quads.push({
      id,
      tier: slice[0].tier,
      items: slice.map((c, idx) => ({
        slot: idx, // 0=TL, 1=TR, 2=BL, 3=BR
        key: c.key,
        en: c.en,
        zh: c.zh
      }))
    });
  }

  fs.mkdirSync(ART_DIR, { recursive: true });
  fs.writeFileSync(
    QUEUE_PATH,
    JSON.stringify(
      {
        totalConcepts: list.length,
        totalQuads: quads.length,
        tier1Quads: quads.filter((q) => q.tier === 1).length,
        tier2Quads: quads.filter((q) => q.tier === 2).length,
        tier3Quads: quads.filter((q) => q.tier === 3).length,
        quads
      },
      null,
      2
    )
  );

  console.log(
    `Built art queue: ${list.length} unique concepts -> ${quads.length} quads ` +
      `(Tier 1: ${quads.filter((q) => q.tier === 1).length}, Tier 2: ${quads.filter((q) => q.tier === 2).length}, Tier 3: ${quads.filter((q) => q.tier === 3).length})`
  );
}

main();

import fs from 'node:fs';
import path from 'node:path';

const DIST_DIR = path.resolve('dist');
const BASE_URL = 'https://dresults-4f6ef.web.app';
const BASE_HTML = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');

function escapeAttr(val) {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const ROUTES = [
  {
    route: 'zh-cn',
    lang: 'zh-CN',
    title: '4D星耀 — 实时万字开彩成绩 | 万能、大马彩、多多博彩、新加坡与柬埔寨万字',
    description: '最快新马柬 11 大万字开彩直播、42年超过 8,188 期历年成绩查询、跳字/包字统计、31,000 条手绘万字图解与个人心水笔记。'
  },
  {
    route: '4d-dictionary',
    lang: 'en',
    title: '4D Dictionary — 31,000+ Illustrated Dream & Number Meanings | 4DNova',
    description: 'Search 31,000+ Magnum, SportsToto, Damacai & Tua Pek Kong 3D illustrated 4D meanings by keyword or 4D number.'
  },
  {
    route: 'zh-cn/4d-dictionary',
    lang: 'zh-CN',
    title: '万字图解大全 — 31,000+ 手绘解梦与号码对照 | 4D星耀',
    description: '收录万能、多多、大马彩及大伯公 3D 共 31,000 条高清手绘万字图解，支持中英文关键字与 4 位号码秒查。'
  },
  {
    route: '4d-history',
    lang: 'en',
    title: '4D History — 42-Year Straight & Box Winning Records | 4DNova',
    description: 'Check any 4D number across 1985–2026 (1M+ winning records) with straight & box counts, operator breakdown, and concrete draw dates.'
  },
  {
    route: 'zh-cn/4d-history',
    lang: 'zh-CN',
    title: '4D 历年中奖记录 — 42年正字与跳字开彩统计 | 4D星耀',
    description: '秒查 1985–2026 年超过 100 万条万字开彩数据库，支持各家机构前三/特别/安慰奖统计及具体中奖日期。'
  },
  {
    route: 'past-results',
    lang: 'en',
    title: 'Past 4D Results Archive (1985–2026) | 4DNova',
    description: 'Browse complete historical 4D results for Magnum, Damacai, SportsToto, Singapore, Sabah, Sarawak & Cambodia draws.'
  },
  {
    route: 'zh-cn/past-results',
    lang: 'zh-CN',
    title: '历年万字开彩成绩档案 (1985–2026) | 4D星耀',
    description: '按日期与万字公司筛选 1985 年至今 8,188+ 期完整历年开彩成绩。'
  },
  {
    route: 'ai-picks',
    lang: 'en',
    title: 'AI 4D Picks & 42-Year Statistical Trend Radar | 4DNova',
    description: 'Generate smart 4D Jackpot pairs, hot momentum picks, overdue cold numbers, and 0–9 digit trends from 42 years of draw history.'
  },
  {
    route: 'zh-cn/ai-picks',
    lang: 'zh-CN',
    title: 'AI 选号与 42 年冷热红字分析 | 4D星耀',
    description: '基于 42 年开彩大数据分析热门红字、均衡组合、追冷号及 4D 积宝双组配对。'
  },
  {
    route: 'notes',
    lang: 'en',
    title: 'My 4D Notebook — Save Numbers & Draw Alerts | 4DNova',
    description: 'Keep personal 4D numbers with instant dictionary & 42-year history lookup, QR backup recovery, and live draw notifications.'
  },
  {
    route: 'zh-cn/notes',
    lang: 'zh-CN',
    title: '4D 心水笔记 — 号码备忘、开彩通知与二维码备份 | 4D星耀',
    description: '记录心水 4D 号码与备注，即时查看万字图与历年战绩，并支持开彩日提醒与二维码安全备份。'
  },
  {
    route: 'west-malaysia-4d-results',
    lang: 'en',
    title: 'West Malaysia Live 4D Results — Magnum, Damacai & SportsToto | 4DNova',
    description: 'Live draw results for Magnum 4D, Damacai 1+3D and SportsToto 4D with next draw countdown and past archive.'
  },
  {
    route: 'zh-cn/west-malaysia-4d-results',
    lang: 'zh-CN',
    title: '西马实时万字成绩 — 万能、大马彩与多多博彩 | 4D星耀',
    description: '实时同步万能 4D、大马彩 1+3D 与多多博彩 4D 最新开彩成绩与下期开彩倒数。'
  },
  {
    route: 'sabah-sarawak-4d-results',
    lang: 'en',
    title: 'East Malaysia 4D Results — Sandakan, Sabah 88 & CashSweep | 4DNova',
    description: 'Live 4D results for Sandakan STC, Sabah 88 4D/3D/Lotto and Sarawak Special CashSweep.'
  },
  {
    route: 'zh-cn/sabah-sarawak-4d-results',
    lang: 'zh-CN',
    title: '东马实时万字成绩 — 山打根 STC、沙巴 88 与砂劳越大万 | 4D星耀',
    description: '同步山打根 STC 4D、沙巴 88 万字/乐透及砂劳越大万最新开彩成绩。'
  },
  {
    route: 'singapore-4d-results',
    lang: 'en',
    title: 'Singapore Pools 4D & Toto Live Results | 4DNova',
    description: 'Real-time Singapore 4D and Singapore Toto draw results, schedule countdown and archive.'
  },
  {
    route: 'zh-cn/singapore-4d-results',
    lang: 'zh-CN',
    title: '新加坡 4D 与多多实时开彩成绩 | 4D星耀',
    description: '实时更新新加坡 4D 与 Singapore Toto 最新开彩成绩及历年记录查询。'
  },
  {
    route: 'cambodia-4d-results',
    lang: 'en',
    title: 'Cambodia Daily 4D Results — GD Lotto, Nine Lotto, Perdana & Hari Hari | 4DNova',
    description: 'Daily live 4D results for Grand Dragon Lotto, Nine Lotto, Perdana 4D and Lucky Hari Hari.'
  },
  {
    route: 'zh-cn/cambodia-4d-results',
    lang: 'zh-CN',
    title: '柬埔寨每日万字开彩 — 豪龙、Nine Lotto、Perdana 与天天好运 | 4D星耀',
    description: '每日实时更新豪龙 GD Lotto、Nine Lotto、Perdana 与天天好运 4D 开彩成绩。'
  }
];

let count = 0;
for (const entry of ROUTES) {
  const canonicalUrl = `${BASE_URL}/${entry.route}`;
  let html = BASE_HTML
    .replace(/<html lang="[^"]*">/, `<html lang="${escapeAttr(entry.lang)}">`)
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeAttr(entry.title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
      `<meta name="description" content="${escapeAttr(entry.description)}" />`
    )
    .replace(
      /<meta property="og:title" content="[^"]*" \/>/,
      `<meta property="og:title" content="${escapeAttr(entry.title)}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:description" content="${escapeAttr(entry.description)}" />`
    )
    .replace(
      /<meta property="og:url" content="[^"]*" \/>/,
      `<meta property="og:url" content="${escapeAttr(canonicalUrl)}" />`
    )
    .replace(
      /<meta name="twitter:title" content="[^"]*" \/>/,
      `<meta name="twitter:title" content="${escapeAttr(entry.title)}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
      `<meta name="twitter:description" content="${escapeAttr(entry.description)}" />`
    );

  const outFile = path.join(DIST_DIR, `${entry.route}.html`);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, html, 'utf8');
  count += 1;
}

console.log(`Generated ${count} localized Open Graph HTML entrypoints in dist/`);

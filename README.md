# 4DNova (星耀万字) — Live Malaysia & Singapore 4D Results Hub

A modern, bilingual (**English / 中文**), zero-monthly-cost 4D results, 42-year draw archive, permutation history analytics, and illustrated dream-number dictionary built with **React 19 + TypeScript + Tailwind CSS v4** and hosted on **Firebase Hosting (`dresults-4f6ef`)**.

- **Live Site (EN)**: https://dresults-4f6ef.web.app/
- **Live Site (中文)**: https://dresults-4f6ef.web.app/zh-cn/

## Coverage (All 9 Operators, 1985–Present)
- **7,928+ Draw Days · 38,362+ Operator Draws · 877,744+ Winning 4D Records**
- **West Malaysia**: Magnum 4D (1985+), Damacai 1+3D / 3+3D (1992+), SportsToto 4D / 5D / 6D / Lotto / Fireball (1992+), Grand Dragon 4D (2020+), Nine Lotto (2022+)
- **East Malaysia**: Sandakan STC 4D (1995+), Sarawak CashSweep (1996+), Sabah 88 3D / 4D / Lotto 6/45 (2001+)
- **Singapore**: Singapore Pools 4D (2007+) & Singapore Toto
- **4D Dictionary**: 19,149 bilingual dream & number entries across Magnum, SportsToto, Damacai & 大伯公 3D

## Zero-Cost Architecture ($0/month, Zero Cron Delay)
1. **Static CDN Shards on Firebase Hosting (Spark Free Tier)**:
   - `public/data/history/s00.json`..`s63.json`: 64 canonical-permutation shards — searching any 4D number (Straight + Permutation across 42 years) fetches **1 single ~70 KB gzipped file** (`<50ms`, `$0` database read cost).
   - `public/data/past/{YYYY-MM}.json`: Monthly past-draw archive shards.
   - `public/data/daily-gn-archive.json`: Compact Grand Dragon & Nine Lotto daily draw archive.
2. **Real-Time First-Hand Live Draws (<3s delay, Free Cloudflare Worker)**:
   - See `workers/live-proxy/worker.js` — deploy to Cloudflare Workers (Free tier: 100,000 requests/day, no credit card):
     ```bash
     cd workers/live-proxy
     npx wrangler deploy
     ```
   - Set `VITE_LIVE_API_BASE=https://4dnova-live-proxy.<your-subdomain>.workers.dev` in `.env` (or GitHub Actions build env) and rebuild so users get **live second-by-second draw updates** during 7:00–8:00 PM MYT draw nights!
   - The Worker's built-in **Cloudflare Cron Trigger** fires GitHub Actions `workflow_dispatch` **on the exact second** at 20:05 & 20:45 MYT daily — completely eliminating GitHub Actions' 1–5 hour schedule delay!

## Local Commands
```bash
npm install
npm run dev              # Start local Vite dev server
npm run build            # TypeScript check + Vite production build
npm run db:status        # View SQLite DB coverage across all 9 operators
npm run db:append        # Append latest draws (all 9 operators) & re-export CDN shards
npm run db:backfill      # Resumable 1985–present backfill (classic 7 operators)
npm run db:backfill-daily # Resumable daily backfill (Grand Dragon & Nine Lotto)
npm run db:export        # Re-export 64 shards from SQLite
```

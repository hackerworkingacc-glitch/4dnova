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
2. **Football-Scoreboard Real-Time Live Draws & Zero-Delay Archive (Google Apps Script, $0/month)**:
   - See `scripts/apps-script/Code.gs` and `scripts/apps-script/SETUP.md` (3-minute paste & deploy in Google Apps Script, no CLI or credit card needed).
   - **3-Second Live Relay (`doGet`)**: Polls live official draw feeds with 3-second server-side `CacheService` caching so viewers watch numbers reveal one by one (Consolation → Special → 3rd → 2nd → 1st) with a Football-Scoreboard live ticker, per-operator reveal progress bars (`X / 23`), flip-glow animations, and optional sound chimes.
   - **Exact-Time Daily Trigger (`triggerDailyArchive`)**: Calls GitHub Actions `workflow_dispatch` on the exact minute at 20:15 MYT daily — completely eliminating GitHub Actions' 1–5 hour schedule queue delay.
   - Connect your deployed Apps Script Web App URL via `VITE_APPS_SCRIPT_LIVE_URL` in `.env` (or test instantly via `/?liveUrl=https://script.google.com/macros/s/.../exec`).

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

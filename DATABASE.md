# 4DNova Zero-Cost All-Time 4D Database Architecture (1985–Present)

## Why This Architecture Costs $0 / Month Forever

For a non-profit 4D results website, pay-per-read cloud databases (like Firestore on Blaze or Cloud Storage egress) risk unexpected bills when traffic spikes on draw nights. Instead, **4DNova** uses a **Zero-Cost Sharded Database + Cloud Automation** architecture:

1. **Master Relational Database (`database/4dnova.db` — SQLite via Node 24 built-in `node:sqlite`)**
   - Stores every official draw since **1985** with strict relational integrity (`UNIQUE(draw_date, operator_code)`), idempotent upserts, flattened prize index (`draw_prizes`), full past-draw HTML archive (`past_pages`), resumable checkpoints (`backfill_checkpoints`), and append audit logs (`sync_logs`).
2. **64 Canonical-Permutation CDN Shards (`public/data/history/s00.json` .. `s63.json`)**
   - Every 4D number is indexed by its sorted-digit canonical signature (`4321`, `2341`, `1234` → `1234`) and hashed into 64 static JSON shards (~50 KB gzipped each).
   - Searching **any 4D number (Straight + Permutation across 42 years!)** fetches **1 single static file** from Firebase Hosting CDN in `<50ms` — **0 database read charges**.
3. **Monthly Past-Draw Shards (`public/data/past/{YYYY-MM}.json`)**
   - Selecting any historical date (1985–present) fetches only that single month's ~15–25 KB file.
4. **24/7 Cloud Auto-Append Without Keeping Your PC On (`.github/workflows/auto-append-draws.yml`)**
   - GitHub Actions runs automatically on **Tue, Wed, Sat, Sun at 20:15 & 21:15 MYT** (100% free tier):
     - Fetches the latest official draw results
     - Appends them idempotently to `database/4dnova.db`
     - Re-exports updated CDN shards under `public/data/`
     - Commits the updated database back to GitHub
     - Rebuilds & deploys to Firebase Hosting (`dresults-4f6ef`)

---

## Commands

```powershell
# Inspect database totals, date range, operator breakdown & sync logs
npm run db:status

# Resumable backfill (automatically skips already-checkpointed dates if interrupted)
npm run db:backfill
# Or backfill a custom date range:
node scripts/db/backfill.mjs --from=1985-05-01 --to=2026-12-06 --concurrency=16

# Append newly drawn results (live feeds + last 7 days) & re-export shards
npm run db:append

# Re-export all static shards from SQLite without fetching remote data
npm run db:export
```

---

## Enabling 24/7 Automatic Post-Draw Append on GitHub Actions (One-Time Setup)

1. Push `c:\Users\User\4D` to a GitHub repository (public or private).
2. Generate a Firebase Hosting deploy service account in one command:
   ```powershell
   npx firebase-tools init hosting:github --project dresults-4f6ef
   ```
   (Or manually add a Firebase Service Account JSON to GitHub Repository Settings → Secrets and variables → Actions → `FIREBASE_SERVICE_ACCOUNT_DRESULTS_4F6EF`.)
3. Done! Every **Tue / Wed / Sat / Sun** after draws finish, GitHub Actions automatically appends the new winning numbers to the database, commits the backup, and publishes the updated site to `https://dresults-4f6ef.web.app` — with **$0 monthly cost** and **no PC needed**.

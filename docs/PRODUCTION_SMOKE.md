# Production Smoke & Migration Runbook

This runbook documents the exact commands and verification checklist for deploying **SiamQuantum Atlas** to Cloudflare Pages + Workers + D1 (`qatlas_db`) + R2 (`qatlas-storage`).

## 1. Fresh D1 Migration Verification (Local Pre-flight)

Before applying migrations to production D1, verify that all SQL files in `server/migrations/d1/` apply sequentially from zero without errors:

```bash
rm -f /tmp/fresh_d1_test.db
bun -e '
import { Database } from "bun:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const db = new Database("/tmp/fresh_d1_test.db");
const dir = "server/migrations/d1";
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
for (const file of files) {
  db.exec(readFileSync(join(dir, file), "utf8"));
  console.log("Applied:", file);
}
const tables = db
  .query("SELECT name FROM sqlite_master WHERE type='\''table'\'' AND name NOT LIKE '\''sqlite_%'\'' ORDER BY name")
  .all();
console.log("Tables (" + tables.length + "):", tables.map((t: any) => t.name).join(", "));
db.close();
'
```

## 2. Production D1 Migrations (`qatlas_db`)

1. **Back up production D1** before applying new migrations:
   ```bash
   npx wrangler d1 export qatlas_db --remote --output="/tmp/qatlas_db-backup-$(date +%Y%m%d-%H%M%S).sql"
   ```
2. **Inspect pending migrations**:
   ```bash
   npx wrangler d1 migrations list qatlas_db --remote
   ```
3. **Apply migrations**:
   ```bash
   npx wrangler d1 migrations apply qatlas_db --remote
   ```
4. **Verify tables in D1**:
   ```bash
   npx wrangler d1 execute qatlas_db --remote --command "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;"
   ```

## 3. R2 Storage Upload / Download Check (`qatlas-storage`)

### Option A: Using `server/scripts/check-r2.ts` (S3-compatible API)
```bash
cd server
R2_ACCOUNT_ID="<account-id>" \
R2_ACCESS_KEY_ID="<access-key>" \
R2_SECRET_ACCESS_KEY="<secret-key>" \
R2_BUCKET="qatlas-storage" \
bun run check:r2
```
Expected output: `R2 OK: qatlas-storage/healthchecks/r2-check-<ts>.txt put/get/delete succeeded.`

### Option B: Using Wrangler R2 CLI
```bash
echo "smoke-ok" > /tmp/r2-smoke.txt
npx wrangler r2 object put qatlas-storage/healthchecks/smoke.txt --file=/tmp/r2-smoke.txt --remote
npx wrangler r2 object get qatlas-storage/healthchecks/smoke.txt --file=/tmp/r2-smoke-out.txt --remote
diff -u /tmp/r2-smoke.txt /tmp/r2-smoke-out.txt
npx wrangler r2 object delete qatlas-storage/healthchecks/smoke.txt --remote
rm -f /tmp/r2-smoke.txt /tmp/r2-smoke-out.txt
```

## 4. Production API Smoke Test

Set `BASE_URL` to your deployed origin (e.g., `https://siamquantum-atlas.pages.dev`):

```bash
export BASE_URL="https://your-production-domain.example"

# 1. Health & public read endpoints
curl --fail -sS "$BASE_URL/healthz" | jq .
curl --fail -sS "$BASE_URL/api/stats/summary" | jq '.ok'
curl --fail -sS "$BASE_URL/api/datasets" | jq '.ok'
curl --fail -sS "$BASE_URL/api/benchmarks" | jq '.ok'
curl --fail -sS "$BASE_URL/api/notebooks" | jq '.ok'
curl --fail -sS "$BASE_URL/api/rankings/users" | jq '.ok'

# 2. Auth roundtrip (use a dedicated smoke account)
curl --fail -sS -c /tmp/prod-cookies.txt -H 'Content-Type: application/json' \
  -d '{"email":"smoke@example.com","password":"<smoke-password>"}' \
  "$BASE_URL/api/auth/local/login" | jq '.ok'

curl --fail -sS -b /tmp/prod-cookies.txt "$BASE_URL/api/auth/me" | jq '.data.user.email'
rm -f /tmp/prod-cookies.txt
```

## 5. Release Verification Checklist

- [x] `bun test` passes — 123/123 tests (1,883 assertions) across 13 files, including E2E smoke, privacy boundary, and `security-hardening.test.ts`.
- [x] `cd server && bun run typecheck` passes with 0 errors.
- [x] `cd frontend && bun --bun ./node_modules/.bin/vue-tsc --noEmit` passes with 0 errors.
- [x] `cd frontend && bun --bun ./node_modules/.bin/vite build` succeeds cleanly.
- [x] Fresh D1 migration test applies all `server/migrations/d1/*.sql` files (`0001`–`0013`) cleanly.
- [x] Production D1 backup exported (`/tmp/qatlas_db-backup-20261221-132044.sql`) and `wrangler d1 migrations apply qatlas_db --remote` succeeded through `0013_notebook_colab_url.sql`.
- [x] R2 upload/download verified on `qatlas-storage` in live production (`https://qatlas.creativelabth.com`).
- [x] Production `/healthz`, `/api/sources`, `/api/datasets`, `/api/benchmarks`, `/api/notebooks`, and login / forgot-password flow verified.
- [x] `+ Create` modals and `?create=1` flows verified on live production.
- [x] Admin dataset moderation (`Approve`, `Hide`, `Reject`) and discussion moderation (`Hide` thread/reply) verified via automated route tests (default publish moderation set to `approved`).

## 6. Verified Production Smoke Log (2026-12-21 / 2026-12-22 ICT)

- **Repository & Commit:** `CreativeLabTH-Group/SiamQuantum-Atlas` `main` @ `63a7ba5a9ebca23a833433725f0199a8ec7f0223`
- **GitHub Actions CI:** Passed (`https://github.com/CreativeLabTH-Group/SiamQuantum-Atlas/actions/runs/50852574943`, completed 2026-12-22 00:01 ICT)
- **Production Origin:** `https://qatlas.creativelabth.com`
- **Cloudflare Worker:** `siamquantum-atlas` (`worker/wrangler.jsonc`), Version ID `3eec61a5-b7e4-4a09-a4ec-f9b737e7d15b` (68 static assets uploaded)
- **D1 Database:** `qatlas_db` (`8dac1c14-08d5-401e-a1bf-f603c650cbb2`), latest applied migration `0013_notebook_colab_url.sql`
- **Quality Gates (local & CI):**
  - `bun test`: 123 pass, 0 fail (1,883 `expect()` calls)
  - `bun run check:i18n`: 1,804 / 1,804 keys (0 missing/unused, 0 hardcoded English)
  - `bun run check:ui`: 0 raw hex violations across 35 page files
  - `bun run check:slop`: PASS (191 files scanned, 0 violations)
  - `bun run check:docs`: PASS (123 endpoints across 18 route groups)
- **Live Endpoint Smoke Checks (`2026-12-22 00:01 ICT`):**
  - `GET /database` → `200 text/html`
  - `GET /covers/datasets.jpg` → `200 image/jpeg` (140,111 bytes)
  - `GET /api/sources` → `200`, 1,183 total records with `credibility_tier` & `credibility_label` (Tier 1 Institutional: 44, Tier 2 Verified Media: 82, Tier 3 Community: 1,057)
  - `GET /api/sources?tier=1`, `?tier=2`, `?tier=3` → `200`, matching tier totals
  - `GET /api/notebooks/vqe-h2-chemical-accuracy-starter-notebook/ipynb` → `200`, valid `nbformat` 4.5
- **Manual Owner Verification on Live Production (`2026-12-22 00:11 ICT`):**
  - Verified `/map` (globe framing), `/database` (cover fallback & 3-tier credibility filter), `/settings/profile` (banner themes), login & forgot-password, R2 file upload/download, and `+ Create` modals all working on `https://qatlas.creativelabth.com`.

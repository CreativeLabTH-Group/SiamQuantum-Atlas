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

- [ ] `cd server && bun test` passes (all unit + `#16` E2E smoke + `#17` privacy boundary tests).
- [ ] `cd server && bun run typecheck` passes with 0 errors.
- [ ] `cd frontend && bun --bun ./node_modules/.bin/vue-tsc --noEmit` passes with 0 errors.
- [ ] `cd frontend && bun --bun ./node_modules/.bin/vite build` succeeds cleanly.
- [ ] Fresh D1 migration test on `/tmp/fresh_d1_test.db` applies all `server/migrations/d1/*.sql` files cleanly.
- [ ] Production D1 backup exported and `wrangler d1 migrations apply qatlas_db --remote` succeeded.
- [ ] R2 `put/get/delete` smoke check succeeded on `qatlas-storage`.
- [ ] Production `/healthz`, `/api/datasets`, `/api/benchmarks`, `/api/notebooks`, and auth login/session cookie verified.
- [ ] `?create=1` deep links open create modals on `/datasets?create=1`, `/notebooks?create=1`, and `/benchmarks?create=1` (or prompt sign-in when logged out).
- [ ] Admin dataset moderation (`Approve`, `Hide`, `Reject`) and discussion moderation (`Hide` thread/reply) verified.

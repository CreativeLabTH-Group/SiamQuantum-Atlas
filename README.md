# SiamQuantum Atlas

SiamQuantum Atlas is a Thai quantum intelligence platform: a Vue 3 analytics SPA backed by a Hono API and SQLite. It maps sources, evidence, concepts, and trends from the Thai quantum ecosystem.

## Stack

- Bun 1.4+
- Hono + TypeScript in `server/`
- SQLite corpus in `data/processed/` (D1-compatible schema)
- Vue 3 + Vite SPA in `frontend/`
- Caddy ingress on `http://localhost:8765`
- No Python runtime

## Quick start

```bash
cp .env.example .env
docker compose up -d --build
```

Open `http://localhost:8765`.

The API reads `data/processed/siamquantum_atlas.db` directly. If the file is missing, it creates an empty schema automatically. Copy an existing corpus snapshot to that path to load real data.

## Development

One command for both API and frontend (Ctrl+C stops both):

```bash
make dev
```

Open `http://127.0.0.1:5173`. The API runs on port `8766` and Vite proxies `/api` to it.

## Routes

- `/dashboard` — primary analytics overview
- `/atlas` — globe and concept network
- `/database` — source corpus browser and XLSX export
- `/submit-data` — authenticated research submission
- `/profile` — account and profile workspace
- `/admin` — admin review and access control
- `/about`
- `/analytics` — compatibility redirect to `/dashboard`

## API

Key Hono endpoints:

- `GET /api/stats/summary`
- `GET /api/stats/yearly`
- `GET /api/corpus/coverage`
- `GET /api/sources`
- `GET /api/geo/list?scope=strict`
- `GET /api/graph`
- `POST /api/auth/local/register`
- `POST /api/auth/local/login`
- `GET /api/auth/me`
- `GET/PATCH /api/profile`
- `GET /api/submitted-data/mine`
- `POST /api/submitted-data`
- `GET /api/export/xlsx`

## Profile pictures (R2)

Set the R2 S3 credentials on the API host:

```env
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET=qatlas-storage
```

Create an R2 API token with **Object Read & Write** for the bucket. The browser only talks to the Hono API; credentials never reach the frontend.

When R2 is not configured, the local Bun runtime stores objects on disk instead (default: `storage/` next to the SQLite file, or `STORAGE_LOCAL_PATH`).

- `POST /api/profile/avatar` — authenticated multipart upload
- `GET /api/avatar/:userId/:file` — public cached image
- The object key is stored as `/api/avatar/...` in `local_users.avatar_url`

When Hono runs on Cloudflare Pages/Workers, the existing `STORAGE` binding is used instead of S3 credentials.

Verify the S3 credentials:

```bash
cd server
bun run check:r2
```

## Database

SQLite is the single source of truth for the local/server runtime. The corpus file is not bundled in this repository; copy it to `data/processed/siamquantum_atlas.db`.

The same SQLite schema is used for Cloudflare D1 under `server/migrations/d1/`.

Do not commit `.env`, database files, database dumps, or credentials.

## SiamQuantum Atlas API Contract (#18)

All JSON endpoints return the standard envelope:
```json
{ "ok": true, "data": { ... }, "error": null }
```
Errors return `{ "ok": false, "data": null, "error": { "code": "...", "message": "...", "details"?: ... } }` with `401` (`auth_required`), `403` (`admin_required` / `*_forbidden`), `404` (`*_not_found`), `409` (`*_slug_taken` / `*_exists` / `benchmark_ended` / `benchmark_submission_limit_exceeded`), `422` (`*_invalid`), or `500` (`dataset_artifact_corrupted`).

- **Datasets**: `GET /api/datasets`, `GET /api/datasets/:slug`, `POST /api/datasets` (auth), `POST /api/datasets/:slug/versions` (owner/admin multipart `file` + `version_tag` `vMAJOR.MINOR.PATCH`), `GET /api/datasets/:slug/versions/:tag/download` (SHA-256 verified stream).
- **Benchmarks & Leaderboards**: `GET /api/benchmarks`, `GET /api/benchmarks/:slug`, `GET /api/benchmarks/:slug/participation`, `POST /api/benchmarks/:slug/join` (auth), `POST /api/benchmarks` (admin), `POST /api/benchmarks/:slug/submissions` (auth multipart `file` + `title`), `GET /api/benchmarks/:slug/leaderboard`, `GET /api/leaderboards/researchers`.
- **Notebooks**: `GET /api/notebooks`, `GET /api/notebooks/:slug`, `GET /api/notebooks/:slug/ipynb` (nbformat v4 `.ipynb` download with the same visibility rules), `POST /api/notebooks` (auth; optional validated `colab_url` under `https://colab.research.google.com/`), `PATCH/DELETE /api/notebooks/:slug` (owner/admin), `POST /api/notebooks/:slug/fork` (auth), `POST /api/notebooks/:slug/queue` (auth owner; legacy/optional status hook). Google Colab is the primary runtime, browser Pyodide is the lightweight Python preview, and the execution model is documented in `docs/NOTEBOOK_EXECUTION_CONTRACT.md`.
- **Discussions**: `GET /api/discussions?target_type=dataset|benchmark&target_id=<id>`, `POST /api/discussions` (auth), `POST /api/discussions/:id/replies` (auth), `PATCH /api/discussions/:id` (author), `PATCH /api/discussions/replies/:id` (author), `PATCH /api/admin/discussions/:id/moderate` (admin), `PATCH /api/admin/discussion-replies/:id/moderate` (admin).
- **Teams**: `GET /api/teams/mine` (auth), `POST /api/teams` (auth), `POST /api/teams/:id/invite` (owner), `POST /api/teams/:id/respond` (auth), `POST /api/teams/:id/leave` (auth member).
- **Models**: `GET /api/models`, `GET /api/models/:slug`, `POST /api/models` (auth), `POST /api/models/:slug/versions` (owner multipart `file` + `version_tag` `vMAJOR.MINOR.PATCH`), `GET /api/models/:slug/versions/:tag/download` (SHA-256 verified stream).
- **Courses**: `GET /api/courses`, `GET /api/courses/:slug`, `POST /api/courses` (admin), `POST /api/courses/:slug/lessons/:lessonId/complete` (auth).
- **Rankings & Medals**: `GET /api/leaderboards/researchers`, `GET /api/rankings/users`, `POST /api/admin/medals/sync` (admin).
- **Notifications**: `GET /api/notifications` (auth), `PATCH /api/notifications/:id/read` (auth), `POST /api/notifications/read-all` (auth).
- **Profiles & Moderation**: `GET /api/researchers/:id`, `GET/PATCH /api/admin/datasets`, `GET/PATCH /api/admin/benchmarks`, `GET/PATCH /api/admin/benchmark-submissions`.
- **D1 / R2 vs Local Fallback**: Production uses Cloudflare D1 (`DB`) and R2 (`STORAGE`); local Bun development uses `SQLITE_PATH` and `STORAGE_LOCAL_PATH` (`server/src/lib/storage.ts`).

### Dataset moderation default (production decision: Option B)

**Production decision: Option B** — new datasets are `approved` by default, so submissions publish immediately. Operators must explicitly opt into pre-publication review by setting:

```env
DATASET_MODERATION_DEFAULT=pending
```

`server/src/routes/datasets.ts` already implements this default (`approved` unless `DATASET_MODERATION_DEFAULT=pending`); no code behavior change is needed.

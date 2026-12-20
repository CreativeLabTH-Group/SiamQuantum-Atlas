---
name: verify-siamquantum-atlas
description: Drive the Siam Quantum Atlas docker stack (Caddy :8765 proxying hono api :8766) and prove changes work. Use after any edit to SiamQuantum-Atlas, or when a proof of the app is needed.
---

# Verify siamquantum-atlas

Repo: `WEBAPP/SIAMQUANT/SiamQuantum-Atlas`. Surface: Vue SPA (`/` via Caddy) + hono JSON API (`/api/*` via Caddy proxy). Harness: plain HTTP (curl). Evidence: `/tmp/opencode/verify/siamquantum-atlas/`.

## Launch

```bash
E=/tmp/opencode/verify/siamquantum-atlas; mkdir -p $E
cd WEBAPP/SIAMQUANT/SiamQuantum-Atlas
docker ps --format '{{.Names}}' | grep -x 'siamquantum-hono\|siamquantum-caddy' && echo SHARED_INSTANCE_STOP || docker compose up -d --build
```

Fixed container names: if either already runs, STOP — refuse to double-drive. All env vars have working defaults (R2/YouTube/Google keys optional). Ready = `curl :8765/healthz → OK` AND `curl :8765/api/healthz → 200`.

## Doctor

```bash
docker ps --format '{{.Names}} {{.Status}}' | grep siamquantum
curl -s http://127.0.0.1:8765/healthz       # OK (caddy itself)
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8765/api/healthz  # hono through proxy
```

## Drive (read-only)

```bash
E=/tmp/opencode/verify/siamquantum-atlas
curl -s -o $E/caddy-health.txt http://127.0.0.1:8765/healthz
curl -s -o $E/api-healthz.json http://127.0.0.1:8765/api/healthz
curl -s -o $E/home.html http://127.0.0.1:8765/   # 200, SPA shell
```

Proof = saved bodies showing ingress → proxy → api → SPA all live, not the container `Up` flag alone.

## Evidence

Keep the three files above plus `docker compose logs --no-color hono caddy > $E/compose.log`.

## Cleanup

```bash
cd WEBAPP/SIAMQUANT/SiamQuantum-Atlas && docker compose down
docker ps --format '{{.Names}}' | grep siamquantum || echo "stack gone"
ls /tmp/opencode/verify/siamquantum-atlas/
```

`./data` is bind-mounted (SQLite lives there): GET-only driving writes nothing. Offline alternative (no docker): `just test` = server typecheck + frontend build — proves code compiles, not that the app runs.

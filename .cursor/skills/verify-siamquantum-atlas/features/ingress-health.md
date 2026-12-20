## Ingress health

### Sub-features

- `GET /healthz` → `OK` (Caddy itself).
- `GET /api/healthz` → 200 JSON (hono through the Caddy proxy).

### How to get to it (user POV)

Implicit — every page load and API call flows through here.

### Driving it with curl

```bash
curl -s -o caddy-health.txt -w "\n%{http_code}\n" http://127.0.0.1:8765/healthz   # OK + 200
curl -s -o api-healthz.json -w "\n%{http_code}\n" http://127.0.0.1:8765/api/healthz  # 200
```

Proves ingress → proxy → api, layer by layer: if the first passes and the second fails, the fault is past Caddy.

### Gotchas

- Hono binds only inside the compose network (`expose`, no host port) — always drive through :8765, never :8766 from the host.

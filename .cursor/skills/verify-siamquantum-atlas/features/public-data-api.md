## Public data API

### Sub-features

- Public read routes through the proxy: `/api/stats/summary`, `/api/sources`, `/api/categories`, `/api/graph` → 200 JSON (no auth).

### How to get to it (user POV)

Atlas dashboard widgets (stats, source list, category filters, knowledge graph) read these on page load.

### Driving it with curl

```bash
E=/tmp/opencode/verify/siamquantum-atlas
curl -s -o $E/stats-summary.json -w "\n%{http_code}\n" http://127.0.0.1:8765/api/stats/summary   # 200
curl -s -o /dev/null -w "sources:%{http_code}\n" http://127.0.0.1:8765/api/sources                # 200
python3 -c "import json;d=json.load(open('$E/stats-summary.json'));print(type(d))"
```

Proves the app serves real domain data (backed by `./data` SQLite), not just health pings.

### Gotchas

- Authenticated admin routes (`/api/admin/*`, `/api/auth/*`) are unmapped — same rule as AIHUB: no mocked tokens to fake a pass.

## SPA shell

### Sub-features

- `GET /` → 200 Vue SPA shell (`index.html` fallback for client routes).

### How to get to it (user POV)

Open `http://127.0.0.1:8765/`.

### Driving it with curl

```bash
curl -s -o home.html -w "%{http_code}\n" http://127.0.0.1:8765/
grep -ci "<!doctype html" home.html  # ≥1
```

### Gotchas

- The served bundle is baked at image build time — a `frontend/src` change needs `docker compose up -d --build` before this journey can see it. `just front-build` alone only proves it compiles.

---
title: Atlas, Analytics & Database
description: Explore the Thai quantum corpus across the interactive 3D globe, knowledge graph, analytics dashboard, and searchable source database.
order: 1
section: atlas
updated: 2026-12-18
---

The Atlas, Analytics, and Database pages visualize and index the Thailand Quantum Corpus stored in SQLite/Turso (`sources`, `entities`, `triplets`, `geo`, and approved `local_submitted_data`).

## Relevance Scope (`PUBLIC_SCOPE`)

By default, public endpoints apply the `strict` Thai-quantum relevance scope (`PUBLIC_SCOPE`), which filters `sources` to verified quantum-technology and Thailand-related records.

- `/api/stats/summary`, `/api/stats/yearly`, and `/api/corpus/coverage` are cached for **300s** (`max-age=300`, `stale-while-revalidate=600`).
- `/api/geo/list` is cached for **600s** (`stale-while-revalidate=1200`).
- `/api/graph` is cached for **3600s** (`stale-while-revalidate=7200`).

## Atlas & Knowledge Network (`/atlas`)

The Atlas page (`AtlasPage.vue`) switches between two interactive views via the **Globe** / **Network** toggle (or `?view=network`):

### Globe View (`mode: 'globe'`)

- Powered by `GET /api/geo/list?scope=strict` (and `QuantumGlobe.vue` with `GeoMap.vue` fallback when WebGL is unavailable).
- Combines **real geolocation** rows from `geo` (excluding CDN-resolved entries where `is_cdn_resolved = 1` unless `?cdn=true` is passed) with **approximate country centroids** (`is_approximate: 1`) mapped from `sources.channel_country` across 16 supported country codes (`TH`, `US`, `CN`, `JP`, `GB`, `SG`, `DE`, `KR`, `AU`, `IN`, `FR`, `CA`, `NL`, `CH`, `SE`, `IL`).
- Each query returns up to `2000` real rows and `2000` approximate candidates, clustered client-side by `aggregateGeoClusters` and filterable by search query, `platform`, `quantum_domain`, and `published_year`.

### Network View (`mode: 'network'`)

- Powered by `GET /api/graph` (`NetworkPage.vue`), which reads up to `10,000` rows from `triplets` joined with `sources`.
- Normalizes `subject` and `object` concepts (minimum 2 characters, excluding self-loops) into graph nodes sized by degree (`val`) and colored by dominant `quantum_domain` group (`computing`, `fundamentals`, `education`, `policy`, `qkd`, `materials`, `sensing`).

> [!NOTE]
> `GET /api/graph` includes filtered sources by default (`include_filtered=true`) unless `?include_filtered=false` is passed to restrict triplets to `PUBLIC_SCOPE`.

## Analytics Dashboard (`/dashboard`)

The Analytics page (`AnalyticsPage.vue`) summarizes corpus volume, yearly growth, platform mix, and quantum domain distribution using two endpoints:

- `GET /api/stats/summary`: returns `total_sources`, `total_triplets`, `year_range`, `geo_count` (`geo_real_count + geo_approximate_count`), and `platforms` breakdown (`youtube`, `gdelt`, `manual_seed`, `web`).
- `GET /api/corpus/coverage`: returns `total`, `years`, `by_year` (counts per year and platform), and `by_domain` (counts per `quantum_domain`).

Both endpoints accept `year` (4-digit), `platform`, `domain`, and `q` (search across `title`, `raw_text`, `url`) query parameters.

## Corpus Database (`/database`)

The Database page (`DatabasePage.vue`) merges two data sources into a unified, searchable catalog (16 items per page in **Table** or **Card** view):

1. **Indexed corpus sources** (`GET /api/sources`): queries `sources` left-joined with `entities` (`content_type`, `production_type`, `area`, `engagement_level`, `media_format`, `user_intent`) and `has_real_geo` status. Supports pagination (`page`, `page_size` up to `1000`) and filtering by `source_id`, `year`, `platform`, `quantum_domain`, `content_type`, `search`, and `relevance_scope`.
2. **Approved community submissions** (`local_submitted_data` with `status = 'approved'`): deduplicated by URL against indexed sources, labeled with platform `community` and IDs prefixed `C<id>`.

You can export the corpus directly from the Database page via `/api/export/xlsx`.

> [!TIP]
> On viewports narrower than `768px`, the Database page automatically switches from Table view to Card view for readability.

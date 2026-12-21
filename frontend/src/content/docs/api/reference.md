---
title: API Reference
description: Auto-generated HTTP endpoint reference for SiamQuantum Atlas.
order: 1
section: api
updated: 2026-12-21
---

## Public

Source: `server/src/routes/public.ts`

### `GET` `/api/stats/summary`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `year` | query | `string` | No | - |
| `platform` | query | `string` | No | - |
| `domain` | query | `string` | No | - |
| `q` | query | `string` | No | - |

```bash
curl -sS "/api/stats/summary?year=2026"
```

### `GET` `/api/stats/yearly`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `year` | query | `string` | No | - |
| `platform` | query | `string` | No | - |
| `domain` | query | `string` | No | - |
| `q` | query | `string` | No | - |

```bash
curl -sS "/api/stats/yearly?year=2026"
```

### `GET` `/api/corpus/coverage`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `year` | query | `string` | No | - |
| `platform` | query | `string` | No | - |
| `domain` | query | `string` | No | - |
| `q` | query | `string` | No | - |

```bash
curl -sS "/api/corpus/coverage?year=2026"
```

### `GET` `/api/sources`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `page` | query | `integer` | No | min: 1, max: 100000, default: 1 |
| `page_size` | query | `integer` | No | min: 1, max: 1000, default: 20 |
| `include_filtered` | query | `string` | No | - |
| `relevance_scope` | query | `string` | No | - |
| `quality` | query | `string` | No | - |
| `tier` | query | `string` | No | - |
| `source_id` | query | `string` | No | - |
| `year` | query | `string` | No | - |
| `platform` | query | `string` | No | - |
| `quantum_domain` | query | `string` | No | - |
| `search` | query | `string` | No | - |
| `content_type` | query | `string` | No | - |

```bash
curl -sS "/api/sources?page=1"
```

### `GET` `/api/geo/list`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `cdn` | query | `string` | No | - |
| `scope` | query | `string` | No | - |

```bash
curl -sS "/api/geo/list?cdn=<cdn>"
```

### `GET` `/api/graph`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `include_filtered` | query | `string` | No | - |

```bash
curl -sS "/api/graph?include_filtered=<include_filtered>"
```

## Auth

Source: `server/src/routes/auth.ts`

### `GET` `/api/auth/config`

- **Auth:** Public

```bash
curl -sS "/api/auth/config"
```

### `POST` `/api/auth/google`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `credential` | body | `string` | Yes | min: 20 |

```bash
curl -sS -X POST -H "Content-Type: application/json" -d '{"credential":"<credential>"}' "/api/auth/google"
```

### `POST` `/api/auth/local/register`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `email` | body | `string` | Yes | email |
| `password` | body | `string` | Yes | min: 6 |

```bash
curl -sS -X POST -H "Content-Type: application/json" -d '{"email":"researcher@example.org","password":"<password>"}' "/api/auth/local/register"
```

### `POST` `/api/auth/local/login`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `email` | body | `string` | Yes | email |
| `password` | body | `string` | Yes | min: 6 |

```bash
curl -sS -X POST -H "Content-Type: application/json" -d '{"email":"researcher@example.org","password":"<password>"}' "/api/auth/local/login"
```

### `POST` `/api/auth/local/logout`

- **Auth:** Public

```bash
curl -sS -X POST "/api/auth/local/logout"
```

### `POST` `/api/auth/local/forgot-password`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `email` | body | `string` | Yes | email |

```bash
curl -sS -X POST -H "Content-Type: application/json" -d '{"email":"researcher@example.org"}' "/api/auth/local/forgot-password"
```

### `POST` `/api/auth/local/reset-password`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `token` | body | `string` | Yes | min: 10 |
| `password` | body | `string` | Yes | min: 6 |

```bash
curl -sS -X POST -H "Content-Type: application/json" -d '{"token":"<token>","password":"<password>"}' "/api/auth/local/reset-password"
```

### `DELETE` `/api/auth/account`

- **Auth:** Session required

```bash
curl -sS -X DELETE -b cookies.txt "/api/auth/account"
```

### `GET` `/api/auth/me`

- **Auth:** Public

```bash
curl -sS "/api/auth/me"
```

### `POST` `/api/auth/sync-profile`

- **Auth:** Session required

```bash
curl -sS -X POST -b cookies.txt "/api/auth/sync-profile"
```

### `GET` `/api/profile`

- **Auth:** Session required

```bash
curl -sS -b cookies.txt "/api/profile"
```

### `PATCH` `/api/profile`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `display_name` | body | `string | null` | No | max: 160 |
| `bio` | body | `string | null` | No | max: 1000 |
| `website_url` | body | `string | null` | No | max: 500 |
| `avatar_url` | body | `string | null` | No | max: 400000 |
| `organization` | body | `string | null` | No | max: 200 |
| `focus` | body | `string | null` | No | max: 200 |
| `citation` | body | `string | null` | No | max: 300 |
| `handle` | body | `string` | No | regex |
| `banner_variant` | body | `string | null` | No | max: 60 |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"display_name":"<display_name>","bio":"<bio>","website_url":"<website_url>","avatar_url":"<avatar_url>"}' "/api/profile"
```

## ApiTokens

Source: `server/src/routes/apiTokens.ts`

### `GET` `/api/tokens`

- **Auth:** Session required

```bash
curl -sS -b cookies.txt "/api/tokens"
```

### `POST` `/api/tokens`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `name` | body | `string` | Yes | min: 1, max: 60 |
| `scopes` | body | `array<enum>` | Yes | min: 1 |
| `expiresInDays` | body | `union` | No | - |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"name":"<name>","scopes":[],"expiresInDays":"<expiresInDays>"}' "/api/tokens"
```

### `DELETE` `/api/tokens/:id`

- **Auth:** Session required

```bash
curl -sS -X DELETE -b cookies.txt "/api/tokens/:id"
```

## Avatar

Source: `server/src/routes/avatar.ts`

### `POST` `/api/profile/avatar`

- **Auth:** Session required

```bash
curl -sS -X POST -b cookies.txt "/api/profile/avatar"
```

### `GET` `/api/avatar/:userId/:file`

- **Auth:** Public

```bash
curl -sS "/api/avatar/:userId/:file"
```

## Submissions

Source: `server/src/routes/submissions.ts`

### `GET` `/api/submitted-data/mine`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `limit` | query | `integer` | No | min: 1, max: 500, default: 100 |

```bash
curl -sS -b cookies.txt "/api/submitted-data/mine?limit=1"
```

### `GET` `/api/submitted-data/public`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `limit` | query | `integer` | No | min: 1, max: 200, default: 50 |

```bash
curl -sS "/api/submitted-data/public?limit=1"
```

### `POST` `/api/submitted-data`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `title` | body | `string` | Yes | min: 1, max: 500 |
| `url` | body | `string` | Yes | url |
| `category` | body | `string` | Yes | min: 1, max: 120 |
| `handle` | body | `string` | No | max: 200 |
| `province_code` | body | `string | null` | No | max: 120 |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"title":"<title>","url":"<url>","category":"quantum-computing","handle":"<handle>"}' "/api/submitted-data"
```

### `GET` `/api/categories`

- **Auth:** Public

```bash
curl -sS "/api/categories"
```

### `POST` `/api/categories`

- **Auth:** Session required

```bash
curl -sS -X POST -b cookies.txt "/api/categories"
```

### `GET` `/api/admin/submitted-data`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `status` | query | `string` | No | - |
| `category` | query | `string` | No | - |
| `limit` | query | `integer` | No | min: 1, max: 500, default: 200 |

```bash
curl -sS -b cookies.txt "/api/admin/submitted-data?status=approved"
```

### `PATCH` `/api/admin/submitted-data/:id`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `status` | body | `enum` | No | values: `pending` \| `approved` \| `rejected` |
| `analysis_status` | body | `enum` | No | values: `queued` \| `processing` \| `completed` \| `failed` |
| `analysis_result` | body | `unknown` | No | - |
| `province_code` | body | `string | null` | No | max: 120 |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"status":"approved","analysis_status":"queued","analysis_result":"<analysis_result>","province_code":"<province_code>"}' "/api/admin/submitted-data/:id"
```

### `GET` `/api/admin/users`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `q` | query | `string` | No | - |
| `limit` | query | `integer` | No | min: 1, max: 1000, default: 500 |

```bash
curl -sS -b cookies.txt "/api/admin/users?q=quantum"
```

### `PATCH` `/api/admin/users/:id`

- **Auth:** Admin only

```bash
curl -sS -X PATCH -b cookies.txt "/api/admin/users/:id"
```

### `GET` `/api/admin/audit-log`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `limit` | query | `integer` | No | min: 1, max: 500, default: 100 |

```bash
curl -sS -b cookies.txt "/api/admin/audit-log?limit=1"
```

## Datasets

Source: `server/src/routes/datasets.ts`

### `GET` `/api/datasets`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `q` | query | `string` | No | - |
| `domain` | query | `string` | No | - |
| `license` | query | `string` | No | - |
| `page` | query | `integer` | No | min: 1, max: 100000, default: 1 |
| `limit` | query | `integer` | No | min: 1, max: 100, default: 20 |
| `mine` | query | `string` | No | - |

```bash
curl -sS "/api/datasets?q=quantum"
```

### `GET` `/api/datasets/:slug`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |

```bash
curl -sS "/api/datasets/:slug?owner=<owner>"
```

### `POST` `/api/datasets`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `title` | body | `string` | Yes | min: 1, max: 200 |
| `slug` | body | `slugSchema` | No | - |
| `summary` | body | `string | null` | No | max: 2000 |
| `description` | body | `string | null` | No | max: 20000 |
| `domain` | body | `string` | No | min: 1, max: 64, default: 'general' |
| `license` | body | `string` | No | min: 1, max: 64, default: 'CC-BY-4.0' |
| `visibility` | body | `enum` | No | values: `public` \| `private`, default: 'public' |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"title":"<title>","slug":"<slug>","summary":"<summary>","description":"<description>"}' "/api/datasets"
```

### `POST` `/api/datasets/:slug/versions`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |

```bash
curl -sS -X POST -b cookies.txt "/api/datasets/:slug/versions"
```

### `PATCH` `/api/datasets/:slug`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |
| `title` | body | `string` | No | min: 1, max: 200 |
| `summary` | body | `string | null` | No | max: 2000 |
| `description` | body | `string | null` | No | max: 20000 |
| `domain` | body | `string` | No | min: 1, max: 64 |
| `license` | body | `string` | No | min: 1, max: 64 |
| `visibility` | body | `enum` | No | values: `public` \| `private` |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"title":"<title>","summary":"<summary>","description":"<description>","domain":"superconducting"}' "/api/datasets/:slug"
```

### `DELETE` `/api/datasets/:slug`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |

```bash
curl -sS -X DELETE -b cookies.txt "/api/datasets/:slug"
```

### `GET` `/api/datasets/:slug/versions/:tag/download`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |

```bash
curl -sS "/api/datasets/:slug/versions/:tag/download?owner=<owner>"
```

## Benchmarks

Source: `server/src/routes/benchmarks.ts`

### `GET` `/api/benchmarks`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `q` | query | `string` | No | - |
| `status` | query | `string` | No | - |
| `task_type` | query | `string` | No | - |
| `metric` | query | `string` | No | - |
| `page` | query | `integer` | No | min: 1, max: 100000, default: 1 |
| `limit` | query | `integer` | No | min: 1, max: 100, default: 20 |

```bash
curl -sS "/api/benchmarks?q=quantum"
```

### `GET` `/api/benchmarks/:slug`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |

```bash
curl -sS "/api/benchmarks/:slug?owner=<owner>"
```

### `GET` `/api/benchmarks/:slug/participation`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |

```bash
curl -sS "/api/benchmarks/:slug/participation?owner=<owner>"
```

### `POST` `/api/benchmarks/:slug/join`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |
| `team_id` | body | `integer | null` | No | > 0 |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"team_id":1}' "/api/benchmarks/:slug/join"
```

### `POST` `/api/benchmarks`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `title` | body | `string` | Yes | min: 1, max: 200 |
| `subtitle` | body | `string` | No | max: 500 |
| `slug` | body | `slugSchema` | No | - |
| `visibility` | body | `enum` | No | values: `private` \| `public` |
| `description` | body | `string | null` | No | max: 20000 |
| `task_type` | body | `literal` | No | value: 'suite' |
| `metric_name` | body | `literal` | No | value: 'score' |
| `metric_direction` | body | `enum` | No | values: `asc` \| `desc` |
| `dataset_id` | body | `integer | null` | No | > 0 |
| `dataset_version_id` | body | `integer | null` | No | > 0 |
| `scorer_config` | body | `object` | No | - |
| `status` | body | `enum` | No | values: `active` \| `closed` \| `draft`, default: 'active' |
| `starts_at` | body | `string | null` | No | ISO datetime |
| `ends_at` | body | `string | null` | No | ISO datetime |
| `rules_text` | body | `string | null` | No | max: 20000 |
| `submission_limit_per_user` | body | `integer | null` | No | > 0, max: 1000 |
| `submission_limit_per_team` | body | `integer | null` | No | > 0, max: 1000 |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"title":"<title>","subtitle":"<subtitle>","slug":"<slug>","visibility":"private"}' "/api/benchmarks"
```

### `PATCH` `/api/benchmarks/:slug`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |
| `title` | body | `string` | No | min: 1, max: 200 |
| `subtitle` | body | `string` | No | max: 500 |
| `description` | body | `string | null` | No | max: 20000 |
| `description_sections` | body | `array<object>` | No | - |
| `visibility` | body | `enum` | No | values: `private` \| `public` |
| `citation_text` | body | `string` | No | max: 20000 |
| `provenance_sources` | body | `array<object>` | No | max: 30 |
| `provenance_citations` | body | `array<object>` | No | max: 30 |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"title":"<title>","subtitle":"<subtitle>","description":"<description>","description_sections":[]}' "/api/benchmarks/:slug"
```

### `DELETE` `/api/benchmarks/:slug`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |

```bash
curl -sS -X DELETE -b cookies.txt "/api/benchmarks/:slug"
```

### `POST` `/api/benchmarks/:slug/collaborators`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |
| `identifier` | body | `string` | No | max: 200 |
| `handle` | body | `string` | No | max: 100 |
| `email` | body | `string` | No | max: 200 |
| `role` | body | `enum` | No | values: `editor` \| `viewer`, default: 'editor' |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"identifier":"<identifier>","handle":"<handle>","email":"<email>","role":"editor"}' "/api/benchmarks/:slug/collaborators"
```

### `DELETE` `/api/benchmarks/:slug/collaborators/:userId`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |

```bash
curl -sS -X DELETE -b cookies.txt "/api/benchmarks/:slug/collaborators/:userId"
```

### `GET` `/api/benchmark-tasks`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `scope` | query | `string` | No | - |
| `q` | query | `string` | No | - |

```bash
curl -sS -b cookies.txt "/api/benchmark-tasks?scope=<scope>"
```

### `POST` `/api/benchmark-tasks`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `title` | body | `string` | Yes | min: 1, max: 200 |
| `description` | body | `string` | No | max: 5000, default: '' |
| `task_type` | body | `enum` | No | values: `classification` \| `regression` \| `qasm` \| `other` \| `suite`, default: 'classification' |
| `metric_name` | body | `string` | No | min: 1, max: 64, default: 'accuracy' |
| `metric_direction` | body | `enum` | No | values: `asc` \| `desc`, default: 'desc' |
| `dataset_id` | body | `integer | null` | No | > 0 |
| `visibility` | body | `enum` | No | values: `private` \| `public`, default: 'private' |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"title":"<title>","description":"<description>","task_type":"classification","metric_name":"<metric_name>"}' "/api/benchmark-tasks"
```

### `POST` `/api/benchmarks/:slug/tasks`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |
| `task_id` | body | `integer` | Yes | > 0 |
| `sort_order` | body | `integer` | No | min: 0 |
| `title` | body | `string` | Yes | min: 1, max: 200 |
| `description` | body | `string` | No | max: 5000, default: '' |
| `task_type` | body | `enum` | No | values: `classification` \| `regression` \| `qasm` \| `other` \| `suite`, default: 'classification' |
| `metric_name` | body | `string` | No | min: 1, max: 64, default: 'accuracy' |
| `metric_direction` | body | `enum` | No | values: `asc` \| `desc`, default: 'desc' |
| `dataset_id` | body | `integer | null` | No | > 0 |
| `visibility` | body | `enum` | No | values: `private` \| `public`, default: 'private' |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"task_id":1,"sort_order":1,"title":"<title>","description":"<description>"}' "/api/benchmarks/:slug/tasks"
```

### `DELETE` `/api/benchmarks/:slug/tasks/:taskId`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |

```bash
curl -sS -X DELETE -b cookies.txt "/api/benchmarks/:slug/tasks/:taskId"
```

### `POST` `/api/benchmarks/:slug/model-scores`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |
| `task_id` | body | `integer` | Yes | > 0 |
| `model_id` | body | `integer` | Yes | > 0 |
| `score` | body | `number` | Yes | - |
| `notes` | body | `string` | No | max: 2000, default: '' |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"task_id":1,"model_id":1,"score":1,"notes":"<notes>"}' "/api/benchmarks/:slug/model-scores"
```

### `POST` `/api/benchmarks/:slug/submissions`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |

```bash
curl -sS -X POST -b cookies.txt "/api/benchmarks/:slug/submissions"
```

## Leaderboards

Source: `server/src/routes/leaderboards.ts`

### `GET` `/api/benchmarks/:slug/leaderboard`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |
| `page` | query | `integer` | No | min: 1, max: 100000, default: 1 |
| `limit` | query | `integer` | No | min: 1, max: 100, default: 50 |

```bash
curl -sS "/api/benchmarks/:slug/leaderboard?owner=<owner>"
```

### `GET` `/api/leaderboards/researchers`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `page` | query | `integer` | No | min: 1, max: 100000, default: 1 |
| `limit` | query | `integer` | No | min: 1, max: 100, default: 50 |

```bash
curl -sS "/api/leaderboards/researchers?page=1"
```

## Researchers

Source: `server/src/routes/researchers.ts`

### `GET` `/api/researchers`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `q` | query | `string` | No | - |
| `limit` | query | `integer` | No | min: 1, max: 100, default: 20 |

```bash
curl -sS "/api/researchers?q=quantum"
```

### `GET` `/api/researchers/:id`

- **Auth:** Public

```bash
curl -sS "/api/researchers/:id"
```

### `POST` `/api/researchers/:id/follow`

- **Auth:** Session required

```bash
curl -sS -X POST -b cookies.txt "/api/researchers/:id/follow"
```

### `DELETE` `/api/researchers/:id/follow`

- **Auth:** Session required

```bash
curl -sS -X DELETE -b cookies.txt "/api/researchers/:id/follow"
```

## Admin

Source: `server/src/routes/admin.ts`

### `GET` `/api/admin/datasets`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `limit` | query | `integer` | No | min: 1, max: 200, default: 50 |
| `moderation_status` | query | `string` | No | - |

```bash
curl -sS -b cookies.txt "/api/admin/datasets?limit=1"
```

### `PATCH` `/api/admin/datasets/:id`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `moderation_status` | body | `enum` | No | values: `approved` \| `pending` \| `rejected` \| `hidden` |
| `visibility` | body | `enum` | No | values: `public` \| `private` |
| `featured` | body | `boolean` | No | - |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"moderation_status":"approved","visibility":"public","featured":true}' "/api/admin/datasets/:id"
```

### `GET` `/api/admin/benchmarks`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `limit` | query | `integer` | No | min: 1, max: 200, default: 50 |

```bash
curl -sS -b cookies.txt "/api/admin/benchmarks?limit=1"
```

### `PATCH` `/api/admin/benchmarks/:id`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `status` | body | `enum` | No | values: `active` \| `closed` \| `draft` |
| `ends_at` | body | `string | null` | No | ISO datetime |
| `rules_text` | body | `string | null` | No | max: 20000 |
| `submission_limit_per_user` | body | `integer | null` | No | > 0, max: 1000 |
| `submission_limit_per_team` | body | `integer | null` | No | > 0, max: 1000 |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"status":"approved","ends_at":"2026-01-01T00:00:00Z","rules_text":"<rules_text>","submission_limit_per_user":1}' "/api/admin/benchmarks/:id"
```

### `GET` `/api/admin/benchmark-submissions`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `limit` | query | `integer` | No | min: 1, max: 200, default: 50 |
| `status` | query | `string` | No | - |

```bash
curl -sS -b cookies.txt "/api/admin/benchmark-submissions?limit=1"
```

### `PATCH` `/api/admin/benchmark-submissions/:id`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `status` | body | `enum` | Yes | values: `scored` \| `disqualified` \| `rejected` |
| `error_text` | body | `string | null` | No | max: 500 |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"status":"approved","error_text":"<error_text>"}' "/api/admin/benchmark-submissions/:id"
```

## Notebooks

Source: `server/src/routes/notebooks.ts`

### `GET` `/api/notebooks`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `q` | query | `string` | No | - |
| `dataset_id` | query | `string` | No | - |
| `benchmark_id` | query | `string` | No | - |
| `page` | query | `integer` | No | min: 1, max: 100000, default: 1 |
| `limit` | query | `integer` | No | min: 1, max: 100, default: 20 |
| `mine` | query | `string` | No | - |

```bash
curl -sS "/api/notebooks?q=quantum"
```

### `GET` `/api/notebooks/:slug`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |

```bash
curl -sS "/api/notebooks/:slug?owner=<owner>"
```

### `GET` `/api/notebooks/:slug/ipynb`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |

```bash
curl -sS "/api/notebooks/:slug/ipynb?owner=<owner>"
```

### `POST` `/api/notebooks`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `title` | body | `string` | Yes | min: 1, max: 200 |
| `slug` | body | `slugSchema` | No | - |
| `summary` | body | `string | null` | No | max: 500 |
| `language` | body | `enum` | No | values: `python` \| `qasm` \| `typescript`, default: 'python' |
| `code_content` | body | `string` | No | max: 200000, default: '' |
| `colab_url` | body | `string | null` | No | max: 2048 |
| `dataset_id` | body | `integer | null` | No | > 0 |
| `dataset_version_id` | body | `integer | null` | No | > 0 |
| `benchmark_id` | body | `integer | null` | No | > 0 |
| `visibility` | body | `enum` | No | values: `public` \| `private`, default: 'public' |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"title":"<title>","slug":"<slug>","summary":"<summary>","language":"python"}' "/api/notebooks"
```

### `POST` `/api/notebooks/:slug/queue`

- **Auth:** Session required

```bash
curl -sS -X POST -b cookies.txt "/api/notebooks/:slug/queue"
```

### `PATCH` `/api/notebooks/:slug`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `title` | body | `string` | No | min: 1, max: 200 |
| `summary` | body | `string | null` | No | max: 500 |
| `language` | body | `enum` | No | values: `python` \| `qasm` \| `typescript` |
| `code_content` | body | `string` | No | max: 200000 |
| `colab_url` | body | `string | null` | No | max: 2048 |
| `output_json` | body | `union | null` | No | - |
| `execution_status` | body | `enum` | No | values: `idle` \| `queued` \| `running` \| `completed` \| `succeeded` \| `failed` \| `error` |
| `visibility` | body | `enum` | No | values: `public` \| `private` |
| `dataset_id` | body | `integer | null` | No | > 0 |
| `benchmark_id` | body | `integer | null` | No | > 0 |
| `owner` | query | `string` | No | - |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"title":"<title>","summary":"<summary>","language":"python","code_content":"<code_content>"}' "/api/notebooks/:slug"
```

### `DELETE` `/api/notebooks/:slug`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |

```bash
curl -sS -X DELETE -b cookies.txt "/api/notebooks/:slug"
```

### `POST` `/api/notebooks/:slug/fork`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `title` | body | `string` | No | min: 1, max: 200 |
| `owner` | query | `string` | No | - |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"title":"<title>"}' "/api/notebooks/:slug/fork"
```

## Discussions

Source: `server/src/routes/discussions.ts`

### `GET` `/api/discussions`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `target_type` | query | `string` | No | - |
| `target_id` | query | `string` | No | - |

```bash
curl -sS "/api/discussions?target_type=<target_type>"
```

### `POST` `/api/discussions`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `target_type` | body | `enum` | Yes | - |
| `target_id` | body | `integer` | Yes | > 0 |
| `title` | body | `string` | Yes | min: 1, max: 200 |
| `body` | body | `string` | Yes | min: 1, max: 10000 |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"target_type":"value","target_id":1,"title":"<title>","body":"<body>"}' "/api/discussions"
```

### `POST` `/api/discussions/:id/replies`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `body` | body | `string` | Yes | min: 1, max: 10000 |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"body":"<body>"}' "/api/discussions/:id/replies"
```

### `PATCH` `/api/discussions/:id`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `title` | body | `string` | No | min: 1, max: 200 |
| `body` | body | `string` | Yes | min: 1, max: 10000 |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"title":"<title>","body":"<body>"}' "/api/discussions/:id"
```

### `PATCH` `/api/discussions/replies/:id`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `body` | body | `string` | Yes | min: 1, max: 10000 |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"body":"<body>"}' "/api/discussions/replies/:id"
```

### `PATCH` `/api/admin/discussions/:id/moderate`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `status` | body | `enum` | Yes | values: `active` \| `hidden` |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"status":"approved"}' "/api/admin/discussions/:id/moderate"
```

### `PATCH` `/api/admin/discussion-replies/:id/moderate`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `status` | body | `enum` | Yes | values: `active` \| `hidden` |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"status":"approved"}' "/api/admin/discussion-replies/:id/moderate"
```

## Teams

Source: `server/src/routes/teams.ts`

### `GET` `/api/teams`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `q` | query | `string` | No | - |
| `limit` | query | `integer` | No | min: 1, max: 100, default: 20 |

```bash
curl -sS "/api/teams?q=quantum"
```

### `GET` `/api/teams/mine`

- **Auth:** Session required

```bash
curl -sS -b cookies.txt "/api/teams/mine"
```

### `GET` `/api/teams/:id`

- **Auth:** Public

```bash
curl -sS "/api/teams/:id"
```

### `POST` `/api/teams`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `name` | body | `string` | Yes | min: 2, max: 120 |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"name":"<name>"}' "/api/teams"
```

### `POST` `/api/teams/:id/invite`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `identifier` | body | `string` | No | min: 1 |
| `user_id` | body | `string` | No | min: 1 |
| `email` | body | `string` | No | min: 1 |
| `display_name` | body | `string` | No | min: 1 |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"identifier":"<identifier>","user_id":"<user_id>","email":"<email>","display_name":"<display_name>"}' "/api/teams/:id/invite"
```

### `POST` `/api/teams/:id/respond`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `action` | body | `enum` | Yes | values: `accept` \| `decline` |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"action":"accept"}' "/api/teams/:id/respond"
```

### `POST` `/api/teams/:id/leave`

- **Auth:** Session required

```bash
curl -sS -X POST -b cookies.txt "/api/teams/:id/leave"
```

### `PATCH` `/api/teams/:id`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `name` | body | `string` | Yes | min: 2, max: 120 |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"name":"<name>"}' "/api/teams/:id"
```

### `DELETE` `/api/teams/:id`

- **Auth:** Session required

```bash
curl -sS -X DELETE -b cookies.txt "/api/teams/:id"
```

## Models

Source: `server/src/routes/models.ts`

### `GET` `/api/models`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `q` | query | `string` | No | - |
| `framework` | query | `string` | No | - |
| `page` | query | `integer` | No | min: 1, max: 100000, default: 1 |
| `limit` | query | `integer` | No | min: 1, max: 100, default: 20 |
| `mine` | query | `string` | No | - |

```bash
curl -sS "/api/models?q=quantum"
```

### `GET` `/api/models/:slug`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |

```bash
curl -sS "/api/models/:slug?owner=<owner>"
```

### `POST` `/api/models`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `title` | body | `string` | Yes | min: 1, max: 200 |
| `slug` | body | `slugSchema` | No | - |
| `summary` | body | `string | null` | No | max: 500 |
| `framework` | body | `string` | No | min: 1, max: 64, default: 'qiskit' |
| `task_type` | body | `string` | No | min: 1, max: 64, default: 'circuit-synthesis' |
| `license` | body | `string` | No | min: 1, max: 64, default: 'Apache-2.0' |
| `visibility` | body | `enum` | No | values: `public` \| `private`, default: 'public' |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"title":"<title>","slug":"<slug>","summary":"<summary>","framework":"<framework>"}' "/api/models"
```

### `POST` `/api/models/:slug/versions`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |

```bash
curl -sS -X POST -b cookies.txt "/api/models/:slug/versions"
```

### `PATCH` `/api/models/:slug`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |
| `title` | body | `string` | No | min: 1, max: 200 |
| `summary` | body | `string | null` | No | max: 500 |
| `framework` | body | `string` | No | min: 1, max: 64 |
| `task_type` | body | `string` | No | min: 1, max: 64 |
| `license` | body | `string` | No | min: 1, max: 64 |
| `visibility` | body | `enum` | No | values: `public` \| `private` |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"title":"<title>","summary":"<summary>","framework":"<framework>","task_type":"<task_type>"}' "/api/models/:slug"
```

### `DELETE` `/api/models/:slug`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `owner` | query | `string` | No | - |

```bash
curl -sS -X DELETE -b cookies.txt "/api/models/:slug"
```

### `GET` `/api/models/:slug/versions/:tag/download`

- **Auth:** Public

```bash
curl -sS "/api/models/:slug/versions/:tag/download"
```

## Courses

Source: `server/src/routes/courses.ts`

### `GET` `/api/courses`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `q` | query | `string` | No | - |
| `limit` | query | `string` | No | - |

```bash
curl -sS "/api/courses?q=quantum"
```

### `GET` `/api/courses/:slug`

- **Auth:** Public

```bash
curl -sS "/api/courses/:slug"
```

### `POST` `/api/courses`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `title` | body | `string` | Yes | min: 1, max: 200 |
| `slug` | body | `slugSchema` | No | - |
| `summary` | body | `string | null` | No | max: 500 |
| `level` | body | `enum` | No | values: `beginner` \| `intermediate` \| `advanced`, default: 'beginner' |
| `status` | body | `enum` | No | values: `published` \| `draft`, default: 'published' |
| `learning_outcomes` | body | `array<string> | null` | No | item: min: 1, max: 200, max: 12 |
| `prerequisites` | body | `array<string> | null` | No | item: min: 1, max: 200, max: 10 |
| `estimated_hours` | body | `number | null` | No | min: 0.25, max: 200 |
| `lessons` | body | `array<object>` | No | default: [] |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"title":"<title>","slug":"<slug>","summary":"<summary>","level":"beginner"}' "/api/courses"
```

### `PATCH` `/api/courses/:slug`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `title` | body | `string` | No | min: 1, max: 200 |
| `summary` | body | `string | null` | No | max: 500 |
| `level` | body | `enum` | No | values: `beginner` \| `intermediate` \| `advanced` |
| `status` | body | `enum` | No | values: `published` \| `draft` |
| `learning_outcomes` | body | `array<string> | null` | No | item: min: 1, max: 200, max: 12 |
| `prerequisites` | body | `array<string> | null` | No | item: min: 1, max: 200, max: 10 |
| `estimated_hours` | body | `number | null` | No | min: 0.25, max: 200 |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"title":"<title>","summary":"<summary>","level":"beginner","status":"approved"}' "/api/courses/:slug"
```

### `DELETE` `/api/courses/:slug`

- **Auth:** Admin only

```bash
curl -sS -X DELETE -b cookies.txt "/api/courses/:slug"
```

### `POST` `/api/courses/:slug/lessons`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `title` | body | `string` | Yes | min: 1, max: 200 |
| `slug` | body | `slugSchema` | No | - |
| `content_md` | body | `string` | Yes | min: 1, max: 100000 |
| `sort_order` | body | `integer` | No | > 0, default: 1 |
| `dataset_id` | body | `integer | null` | No | > 0 |
| `benchmark_id` | body | `integer | null` | No | > 0 |
| `notebook_id` | body | `integer | null` | No | > 0 |
| `video_url` | body | `string | null` | No | max: 500 |
| `duration_minutes` | body | `integer | null` | No | min: 1, max: 600 |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"title":"<title>","slug":"<slug>","content_md":"<content_md>","sort_order":1}' "/api/courses/:slug/lessons"
```

### `PATCH` `/api/courses/:slug/lessons/:lessonId`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `title` | body | `string` | No | min: 1, max: 200 |
| `content_md` | body | `string` | No | min: 1, max: 100000 |
| `sort_order` | body | `integer` | No | > 0 |
| `dataset_id` | body | `integer | null` | No | > 0 |
| `benchmark_id` | body | `integer | null` | No | > 0 |
| `notebook_id` | body | `integer | null` | No | > 0 |
| `video_url` | body | `string | null` | No | max: 500 |
| `duration_minutes` | body | `integer | null` | No | min: 1, max: 600 |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"title":"<title>","content_md":"<content_md>","sort_order":1,"dataset_id":1}' "/api/courses/:slug/lessons/:lessonId"
```

### `DELETE` `/api/courses/:slug/lessons/:lessonId`

- **Auth:** Admin only

```bash
curl -sS -X DELETE -b cookies.txt "/api/courses/:slug/lessons/:lessonId"
```

### `POST` `/api/courses/:slug/lessons/:lessonId/complete`

- **Auth:** Session required

```bash
curl -sS -X POST -b cookies.txt "/api/courses/:slug/lessons/:lessonId/complete"
```

### `POST` `/api/courses/:slug/lessons/:lessonId/quiz`

- **Auth:** Session required

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `answers` | body | `record<string, array<integer>>` | Yes | - |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"answers":{}}' "/api/courses/:slug/lessons/:lessonId/quiz"
```

### `GET` `/api/courses/:slug/lessons/:lessonId/quiz/admin`

- **Auth:** Admin only

```bash
curl -sS -b cookies.txt "/api/courses/:slug/lessons/:lessonId/quiz/admin"
```

### `POST` `/api/courses/:slug/lessons/:lessonId/quiz/questions`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `prompt_md` | body | `string` | Yes | min: 1, max: 10000 |
| `kind` | body | `enum` | No | values: `single` \| `multi`, default: 'single' |
| `options` | body | `array<string>` | Yes | item: min: 1, max: 1000, min: 2, max: 6 |
| `correct_indices` | body | `array<integer>` | Yes | item: min: 0, max: 5, min: 1, max: 6 |
| `explanation_md` | body | `string | null` | No | max: 10000 |
| `sort_order` | body | `integer` | No | > 0 |

```bash
curl -sS -X POST -b cookies.txt -H "Content-Type: application/json" -d '{"prompt_md":"<prompt_md>","kind":"single","options":[],"correct_indices":[]}' "/api/courses/:slug/lessons/:lessonId/quiz/questions"
```

### `PATCH` `/api/courses/:slug/lessons/:lessonId/quiz/questions/:questionId`

- **Auth:** Admin only

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `prompt_md` | body | `string` | No | min: 1, max: 10000 |
| `kind` | body | `enum` | No | values: `single` \| `multi` |
| `options` | body | `array<string>` | No | item: min: 1, max: 1000, min: 2, max: 6 |
| `correct_indices` | body | `array<integer>` | No | item: min: 0, max: 5, min: 1, max: 6 |
| `explanation_md` | body | `string | null` | No | max: 10000 |
| `sort_order` | body | `integer` | No | > 0 |

```bash
curl -sS -X PATCH -b cookies.txt -H "Content-Type: application/json" -d '{"prompt_md":"<prompt_md>","kind":"single","options":[],"correct_indices":[]}' "/api/courses/:slug/lessons/:lessonId/quiz/questions/:questionId"
```

### `DELETE` `/api/courses/:slug/lessons/:lessonId/quiz/questions/:questionId`

- **Auth:** Admin only

```bash
curl -sS -X DELETE -b cookies.txt "/api/courses/:slug/lessons/:lessonId/quiz/questions/:questionId"
```

## Community

Source: `server/src/routes/community.ts`

### `POST` `/api/admin/medals/sync`

- **Auth:** Admin only

```bash
curl -sS -X POST -b cookies.txt "/api/admin/medals/sync"
```

### `GET` `/api/rankings/users`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `limit` | query | `integer` | No | min: 1, max: 100, default: 50 |

```bash
curl -sS "/api/rankings/users?limit=1"
```

### `GET` `/api/notifications`

- **Auth:** Session required

```bash
curl -sS -b cookies.txt "/api/notifications"
```

### `PATCH` `/api/notifications/:id/read`

- **Auth:** Session required

```bash
curl -sS -X PATCH -b cookies.txt "/api/notifications/:id/read"
```

### `POST` `/api/notifications/read-all`

- **Auth:** Session required

```bash
curl -sS -X POST -b cookies.txt "/api/notifications/read-all"
```

## Export

Source: `server/src/routes/export.ts`

### `GET` `/api/export/xlsx`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `year` | query | `string` | No | - |
| `platform` | query | `string` | No | - |

```bash
curl -sS "/api/export/xlsx?year=2026"
```

## System

Source: `server/src/routes/system.ts`

### `GET` `/api/healthz`

- **Auth:** Public

```bash
curl -sS "/api/healthz"
```

### `GET` `/api/stats/platform`

- **Auth:** Public

```bash
curl -sS "/api/stats/platform"
```

### `GET` `/api/pipeline/live`

- **Auth:** Public

| Name | In | Type | Required | Limits |
| --- | --- | --- | --- | --- |
| `limit` | query | `string` | No | - |

```bash
curl -sS "/api/pipeline/live?limit=<limit>"
```

### `POST` `/api/pipeline/ingest`

- **Auth:** Admin only

```bash
curl -sS -X POST -b cookies.txt "/api/pipeline/ingest"
```

### `POST` `/api/admin/seed-corpus`

- **Auth:** Admin only

```bash
curl -sS -X POST -b cookies.txt "/api/admin/seed-corpus"
```

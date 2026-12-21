---
title: Competitions and Benchmarks Guide
description: Differences between competitions and benchmarks, joining rules, team and user submission limits, scoring metrics, leaderboards, and medals.
order: 1
section: competitions
updated: 2026-12-18
---

SiamQuantum Atlas provides both **Competitions** (`/competitions`) and **Benchmarks** (`/benchmarks`) to evaluate quantum algorithms and machine learning models deterministically.

## Competitions vs. Benchmarks

Under the hood, competitions and benchmarks share the same `benchmarks` database table and `/api/benchmarks` endpoints. They differ in scheduling, rules, and participation controls:

| Feature | Benchmarks | Competitions |
| --- | --- | --- |
| Purpose | Open-ended evaluation challenges | Time-boxed challenges with formal rules |
| Schedule (`starts_at`, `ends_at`) | Optional / typically open-ended | Enforced ISO-8601 start and end timestamps |
| Rules (`rules_text`) | Optional | Up to `20,000` characters of Markdown rules |
| Joining (`POST /api/benchmarks/:slug/join`) | Optional | Tracks participants and optional team affiliation |
| Submission limits | Optional | `submission_limit_per_user` and `submission_limit_per_team` (`1–1000`) |

Draft challenges (`status: "draft"`) are visible only to their owner and administrators. Active challenges (`status: "active"`) accept submissions within their `[starts_at, ends_at]` window; closed challenges (`status: "closed"`) reject new submissions.

## Joining and Team Rules

To join a competition, send `POST /api/benchmarks/:slug/join` (or click **Join Competition** in the UI).

- You cannot join a competition whose `status` is not `active` or whose `ends_at` timestamp has passed.
- To participate as part of a team, pass `team_id`. You must already be an `accepted` member of that team in `team_members`.
- If `submission_limit_per_user` is set, your non-disqualified submissions are capped at that count.
- If `submission_limit_per_team` is set and you submit with a `team_id`, total non-disqualified submissions from that team are capped at that limit.

> [!WARNING]
> Submissions made before `starts_at` return `409 benchmark_not_started`, and submissions after `ends_at` return `409 benchmark_ended`.

## Submission Formats and Limits

Submissions are uploaded via `POST /api/benchmarks/:slug/submissions` as `multipart/form-data` with:

- `title` (required, `1–200` characters)
- `notes` (optional, up to `2,000` characters)
- `team_id` (optional, requires `accepted` membership)
- `file` (required, **1 byte to 25 MB**, `MAX_SCORING_BYTES = 25 * 1024 * 1024`)

Allowed submission file formats:

- **Tabular / Structured**: `.csv`, `.tsv`, `.json`, `.jsonl`
- **Quantum Circuits**: `.qasm` (supported only for `qasm` tasks with the `gate_count` metric)

For tabular formats (`csv`, `tsv`, `json`, `jsonl`), the scorer aligns rows with the ground truth dataset version using `id_column` (default `id`) and reads predictions from `prediction_column` (default `prediction`, falling back to `target`, `value`, `score`, or the first non-ID column).

## Scoring Metrics

Each challenge pairs a `task_type` with a specific `metric_name`:

| Task Type | Metric | Direction | Details |
| --- | --- | --- | --- |
| `classification` | `accuracy` | `desc` (higher is better) | Fraction of exact string matches between target and prediction. |
| `classification` | `f1` | `desc` (higher is better) | Binary F1 (for `0`/`1`, `true`/`false`, or configured `positive_label`) or macro-averaged F1 across all labels. |
| `regression` | `rmse` | `asc` (lower is better) | Root mean squared error: $\sqrt{\frac{1}{n}\sum_{i=1}^n (\hat{y}_i - y_i)^2}$. |
| `regression` | `fidelity` | `desc` (higher is better) | Requires values in $[0, 1]$; computed as $\max(0, \min(1, 1 - \text{MAE}))$. |
| `qasm` | `gate_count` | `asc` (lower is better) | Static OpenQASM parser counting two-qubit gates (`gate_metric: "two_qubit"`, default) or total gates (`gate_metric: "total"`), plus circuit depth and qubit count. |

> [!NOTE]
> `gate_count` challenges do not require a ground truth dataset file. The scorer parses the submitted `.qasm` file directly, verifying qubit declarations (`qreg` or `qubit`) and rejecting malformed gates or out-of-range qubit indices.

## Leaderboards and Medals

Leaderboards rank each participant by their single best `scored` submission according to `metric_direction` (`asc` or `desc`). Ties are broken by earliest submission `created_at` timestamp, then lowest submission `id`.

Every time a submission is scored, `syncMedalsForAll` updates user medals across all non-draft benchmarks and competitions:

- **Gold**: Rank `#1` (worth **100 points** on `/rankings`)
- **Silver**: Ranks `#2–#3` (worth **50 points**)
- **Bronze**: Ranks `#4–#10` (worth **20 points**)

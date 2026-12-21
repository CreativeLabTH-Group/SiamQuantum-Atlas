---
title: FAQ & Troubleshooting
description: Resolve login issues, Google Sign-In origin errors, session cookie problems, dataset upload limits, and benchmark submission errors.
order: 1
section: faq
updated: 2026-12-18
---

Common authentication, upload, and submission issues on SiamQuantum Atlas, along with the exact HTTP status codes and error codes returned by the API.

## Login and Session Issues

### `sq_local_session` Cookie Not Persisting

SiamQuantum Atlas stores sessions in the `sq_local_session` cookie (`HttpOnly`, `SameSite=Lax`, `Path=/`, 30-day lifetime).

- **Local HTTP with `SESSION_COOKIE_SECURE=true`**: If `SESSION_COOKIE_SECURE=true` is set in the server environment while you access the app over `http://localhost`, browsers refuse to store or send the cookie, leaving you signed out. Set `SESSION_COOKIE_SECURE=false` for local HTTP development and `true` behind HTTPS in production.
- **Rate limiting**: `POST /api/auth/local/login` and `POST /api/auth/local/register` allow **10 attempts per 10 minutes** per client. Exceeding this returns HTTP `429`.

### Google Sign-In Fails or Does Not Appear

- **Missing client ID (`503 google_not_configured`)**: `GOOGLE_CLIENT_ID` is not set on the server, so `GET /api/auth/config` reports `google_oauth_available: false`.
- **Origin mismatch in Google Identity Services**: Your exact frontend origin (for example `http://localhost:5173` or your production `https://` domain) must be added to **Authorized JavaScript origins** in Google Cloud Console for that OAuth 2.0 Client ID.
- **Token verification errors**:
  - `401 google_invalid`: The Google ID token failed `oauth2.googleapis.com/tokeninfo` verification or its `aud` claim does not match `GOOGLE_CLIENT_ID`.
  - `401 google_email_unverified`: The Google account's email is not verified.

### Common Auth Error Codes

| HTTP | Code | Cause & Fix |
| --- | --- | --- |
| `400` | `reset_token_invalid` | Password reset token is invalid or expired (tokens expire after 30 minutes). |
| `401` | `auth_invalid` | Incorrect email or password (passwords require at least 6 characters). |
| `409` | `email_exists` | An account with that email already exists; sign in or reset password. |
| `409` | `handle_taken` | Requested profile handle is already used by another researcher. |
| `422` | `profile_invalid` | Invalid profile field (for example `handle` must match `^[a-z0-9_-]{3,30}$`). |

> [!WARNING]
> Never share your `sq_local_session` cookie or password reset tokens. In production (`NODE_ENV=production`), `/api/auth/local/forgot-password` never echoes `reset_token` in the JSON response.

## Dataset Upload Limits and Errors

Dataset artifacts uploaded via `POST /api/datasets/:slug/versions` are validated before storage:

- **File size limit**: Artifacts must be between **1 byte and 50 MB** (`422 dataset_file_size_invalid`).
- **Ownership**: Only the dataset owner can publish new versions (`403 dataset_forbidden`).
- **Unique slugs & versions**: Duplicate dataset slugs return `409 dataset_slug_taken`; duplicate version tags on the same dataset return `409 dataset_version_exists`.
- **Storage & integrity**:
  - `503 storage_not_configured`: Object storage (R2/local storage) is not configured on the server.
  - `500 dataset_artifact_corrupted`: SHA-256 verification failed when reading the artifact back from storage.

## Benchmark & Competition Submission Errors

Submissions to `POST /api/benchmarks/:slug/submissions` enforce strict window, format, size, and quota checks:

- **File size limit**: Artifacts must be between **1 byte and 25 MB** (`422 benchmark_file_size_invalid`).
- **Accepted formats**: Only **CSV, TSV, JSON, JSONL, or QASM** files are accepted (`422 benchmark_file_type_invalid`).
- **Submission window & status**:
  - `409 benchmark_closed`: Benchmark/competition is not open for submissions.
  - `409 benchmark_not_started`: Current time is earlier than `starts_at`.
  - `409 benchmark_ended`: Current time is past `ends_at`.
- **Limits & team membership**:
  - `403 team_membership_required`: You passed `team_id` without having `status = 'accepted'` in that team.
  - `409 benchmark_submission_limit_exceeded`: You or your team reached `submission_limit_per_user` or `submission_limit_per_team` (disqualified submissions are excluded from the count).
- **Scorer errors (`422 benchmark_submission_invalid`)**: Missing `title` (1–200 chars), `notes` over 2,000 chars, or a submission file that fails schema/metric scoring.

> [!TIP]
> Check the benchmark's **Overview** and **Rules** tabs before uploading to verify the required file format (CSV/TSV/JSON/JSONL/QASM), target columns, and per-user or per-team submission limits.

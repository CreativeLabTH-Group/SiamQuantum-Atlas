---
title: Models Guide
description: Publish quantum ML model cards, manage SemVer versions, upload artifacts up to 50 MB, and verify SHA-256 checksums.
order: 1
section: models
updated: 2026-12-18
---

The Models registry (`/models`) stores quantum machine learning checkpoints, circuit synthesis models, and versioned model artifacts with framework/task metadata and SHA-256 verification.

## Model Cards and Metadata Fields

Create a model from `/models` or via `POST /api/models`. Each model card records:

| Field | Constraints | Default |
| --- | --- | --- |
| `title` | Required, `1–200` characters | — |
| `slug` | Optional URL slug (auto-generated from `title` if omitted) | — |
| `summary` | Optional, up to `500` characters | `null` |
| `framework` | `1–64` characters | `qiskit` |
| `task_type` | `1–64` characters | `circuit-synthesis` |
| `license` | `1–64` characters | `Apache-2.0` |
| `visibility` | `public` or `private` | `public` |

On `/models`, visitors can search by title or summary and filter models by `framework` and `task_type`. Each model detail page (`/models/:slug`) exposes two tabs: **Model Card** (overview, metadata, and quick download) and **Versions** (full version history and artifact upload for owners).

## Publishing Versions and Artifacts

Model owners can publish immutable versions via `POST /api/models/:slug/versions` (or from the **Versions** tab on `ModelDetailPage.vue`) using `multipart/form-data`:

- `version_tag`: Strict SemVer 2.0.0 tag with a `v` prefix (for example `v1.0.0` or `v2.1.0-rc.1`). Duplicate tags for the same model return `409 model_version_exists`.
- `file`: Non-empty model artifact file up to **50 MB** (`MAX_ARTIFACT_BYTES = 50 * 1024 * 1024`).
- `changelog`: Optional notes describing changes in this version.

> [!NOTE]
> Whenever a new version is published, the server recalculates `latest_version` using SemVer precedence (`pickLatestSemver`) and updates the model card's default download target.

## Integrity Verification and Downloads

During upload, the server computes the **SHA-256** digest (`sha256Hex`) of the artifact and stores it alongside `file_name`, `content_type`, and `size_bytes`.

When downloading an artifact via `GET /api/models/:slug/versions/:tag/download`:

1. Access is checked (`public` + `approved`, or owner/admin for `private` models).
2. The server re-hashes the stored bytes and verifies the digest against the recorded `sha256`, returning `500 model_artifact_corrupted` if they differ.
3. The response includes `X-Checksum-Sha256: <sha256>` and increments `download_count`.

> [!TIP]
> You can copy any version's SHA-256 checksum directly from the **Versions** tab on the model detail page to verify local downloads in CI or training scripts.

---
title: Datasets Guide
description: Create datasets, upload versioned artifacts, verify SHA-256 checksums, and configure licenses and visibility.
order: 1
section: datasets
updated: 2026-12-18
---

Datasets on SiamQuantum Atlas store versioned data artifacts with automatic schema inspection, SHA-256 integrity verification, and usage tracking across benchmarks, notebooks, and courses.

## Creating a Dataset

Signed-in users can create a dataset from `/datasets` or via `POST /api/datasets`. Each dataset includes:

| Field | Constraints | Default |
| --- | --- | --- |
| `title` | Required, `1–200` characters | — |
| `slug` | Optional URL slug (auto-generated from `title` if omitted) | — |
| `summary` | Optional, up to `2,000` characters | `null` |
| `description` | Optional Markdown, up to `20,000` characters | `null` |
| `domain` | `1–64` characters (e.g. `general`, quantum domains) | `general` |
| `license` | `1–64` characters (e.g. `CC-BY-4.0`, `MIT`) | `CC-BY-4.0` |
| `visibility` | `public` or `private` | `public` |

Slugs are scoped per owner. If two owners publish datasets with the same slug, read and download requests can disambiguate with `?owner=<owner_id>`.

## Uploading and Versioning Artifacts

Datasets use strict SemVer 2.0.0 version tags prefixed with `v` (for example `v1.0.0` or `v1.0.0-rc.1`, up to 64 characters). Upload a new version on the dataset detail page or via `POST /api/datasets/:slug/versions` using `multipart/form-data` with:

- `version_tag`: Unique SemVer tag for this dataset (duplicate tags return `409 dataset_version_exists`).
- `file`: Artifact file between **1 byte and 50 MB** (`MAX_ARTIFACT_BYTES = 50 * 1024 * 1024`).
- `changelog`: Optional release notes for the version.

Supported file extensions:

- `.csv`, `.tsv`
- `.json`, `.jsonl`
- `.qasm`
- `.parquet`, `.txt`, `.xlsx`

When a version is uploaded, the server computes `latest_version` across all recorded tags using SemVer precedence.

## SHA-256 Checksums and Downloads

Every uploaded artifact is hashed with **SHA-256** (`sha256Hex`) before storage. When downloading a version via `GET /api/datasets/:slug/versions/:tag/download`:

- The response includes `ETag: "<sha256>"` and `X-Checksum-Sha256: <sha256>` headers.
- Conditional requests using `If-None-Match` return `304 Not Modified` when the checksum matches.
- Before streaming bytes to the client, the server re-computes the SHA-256 digest of the stored object and returns `500 dataset_artifact_corrupted` if it does not match the recorded checksum.

> [!TIP]
> Verify downloaded files locally against the `sha256` field shown in the dataset's **Data Explorer** panel:
> ```bash
> sha256sum dataset-file.csv
> ```

## Preview Formats (CSV, JSON, QASM)

On the dataset detail page, `DataExplorerSection` inspects each version's metadata (`row_count` and `schema_json`) extracted during upload:

- **CSV / TSV** (`.csv`, `.tsv`): Parses header columns and counts data rows (`row_count`). Embedded preview rows render in a scrollable table with column counts.
- **JSON / JSONL** (`.json`, `.jsonl`): Extracts object keys as `columns` and counts array elements, top-level keys, or non-empty lines.
- **OpenQASM** (`.qasm`): Detected as `format: "qasm"`. Because `.qasm` files are quantum circuit source files rather than tabular data, tabular row previews are omitted; download the file to inspect register declarations and gate operations.

> [!NOTE]
> Datasets linked to an active competition may have their preview and download restricted until you join the competition.

## Visibility and Moderation

- **`public`**: Visible in `/datasets` search and accessible to all visitors once `moderation_status` is `approved`.
- **`private`**: Visible only to the dataset owner and administrators (`role === 'admin'`). Private datasets are excluded from public listings.

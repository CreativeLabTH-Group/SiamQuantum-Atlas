---
title: Notebooks Guide
description: Write and execute Python notebooks in the browser with Pyodide, export to Google Colab, and attach datasets or benchmarks.
order: 1
section: notebooks
updated: 2026-12-18
---

Notebooks on SiamQuantum Atlas let you write, save, fork, and share code in **Python** (`python`), **OpenQASM** (`qasm`), or **TypeScript** (`typescript`), with optional links to datasets and benchmarks.

## Creating and Managing Notebooks

Signed-in users can create notebooks via `POST /api/notebooks` with:

- `title` (`1–200` characters) and optional `slug`
- `summary` (up to `500` characters)
- `language`: `python` (default), `qasm`, or `typescript`
- `code_content`: up to `200,000` characters
- `visibility`: `public` (default) or `private`
- `dataset_id`, `dataset_version_id`, and `benchmark_id`: optional links to platform resources

Any signed-in user can fork a visible notebook (`POST /api/notebooks/:slug/fork`), which copies its code, saved output, language, and attached dataset/benchmark references into a new notebook under their own account.

## In-Browser Python Runtime (Pyodide)

Python notebooks can be executed directly in your browser without a backend compute server using **Pyodide v0.27.4** (`runPythonInBrowser` in `notebookRuntime.ts`), loaded from `cdn.jsdelivr.net/pyodide/v0.27.4/full/`.

When you click **Run in Browser**:

1. Pyodide loads once per browser tab (`window.__sqaPyodide`) and preloads packages detected from your `import` statements via `pyodide.loadPackagesFromImports(code)`.
2. `sys.stdout` and `sys.stderr` are captured into strings.
3. `MPLBACKEND` is set to `Agg`. Any open `matplotlib.pyplot` figures are automatically rendered as base64-encoded PNG images and displayed below the editor.
4. Exceptions are caught and returned as a formatted Python traceback in `error`.

> [!WARNING]
> **Runtime limits**:
> - Execution runs in the browser's WebAssembly sandbox, subject to browser tab memory and CPU limits.
> - Only pure-Python packages and Pyodide-compiled scientific packages (such as `numpy`, `scipy`, `matplotlib`) are available. Packages requiring native C extensions not built for Pyodide (or live hardware backends) will fail to import.
> - Saved `output_json` payloads are capped at `500,000` characters when persisted via `PATCH /api/notebooks/:slug`.
> - In-browser execution applies to `python` notebooks; `qasm` and `typescript` notebooks are stored as source code and not executed in Pyodide.

## Open in Google Colab and `.ipynb` Export

For workloads that require Qiskit, PennyLane, or GPU acceleration, click **Open in Colab** on any notebook detail page:

1. SiamQuantum Atlas converts your code and latest execution output into a standard Jupyter Notebook (`nbformat` 4.5) `.ipynb` file using `buildIpynbJson` (`# %%` and `# %% [markdown]` cell markers are preserved as separate code and markdown cells).
2. The browser downloads `<slug>.ipynb` and opens `https://colab.research.google.com/#create=true` in a new tab so you can drag and drop the file into Colab.

You can also import existing `.ipynb` files into the editor (`parseIpynbToCode`), which converts Jupyter cells into `# %%` / `# %% [markdown]` sections and detects the notebook language from `kernelspec`.

## Attaching Datasets and Benchmarks

When creating or editing a notebook (`POST /api/notebooks` or `PATCH /api/notebooks/:slug`), you can attach:

- A **Dataset** (`dataset_id`, and optionally a specific `dataset_version_id`)
- A **Benchmark or Competition** (`benchmark_id`)

Attached resources appear on the notebook detail page (`GET /api/notebooks/:slug`), and the notebook is cross-referenced in the dataset's **Used By** count and benchmark listings.

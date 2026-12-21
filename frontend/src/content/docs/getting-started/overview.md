---
title: Getting Started with SiamQuantum Atlas
description: Platform overview, account creation, navigation structure, and first steps for quantum computing researchers.
order: 1
section: getting-started
updated: 2026-12-18
---

SiamQuantum Atlas is a web platform for quantum computing and quantum machine learning research. It brings together versioned datasets, deterministic benchmarks and timed competitions, browser-executable notebooks, model registries, and structured courses in a single workspace.

## Creating an Account

You can browse public datasets, models, notebooks, courses, benchmarks, and competitions without signing in. To create resources, join competitions, submit solutions, or fork notebooks, sign in at `/login` (or open the profile menu in the top bar).

SiamQuantum Atlas supports two authentication methods:

- **Email and Password**: Register at `/login?mode=register` (`POST /api/auth/local/register`). Passwords must be at least **6 characters** long. The server allocates a unique `@handle` automatically from your email address and creates a session cookie (`sq_local_session`).
- **Google Sign-In**: When `GOOGLE_CLIENT_ID` is configured on the server (`GET /api/auth/config`), you can sign in or register with a verified Google account (`POST /api/auth/google`).

> [!NOTE]
> Authentication endpoints (`/api/auth/local/register` and `/api/auth/local/login`) are rate-limited to **10 attempts per 10 minutes**. If you forget your password, use `/login?mode=forgot` to request a reset token valid for 30 minutes.

After signing in, you can customize your display name, handle (`3–30` lowercase alphanumeric characters, `_`, or `-`), bio, organization, research focus, citation, website URL, and avatar in your profile settings.

## Navigating the Platform

The left sidebar organizes the platform into four groups:

1. **Primary Sections**:
   - **Home** (`/home`): Activity feed and quick entry points.
   - **Competitions** (`/competitions`): Timed challenges with rules, participation tracking, and submission limits.
   - **Datasets** (`/datasets`): Versioned quantum and tabular datasets with SHA-256 checksums.
   - **Models** (`/models`): Quantum ML checkpoints and circuit models with framework and task metadata.
   - **Notebooks** (`/notebooks`): Python, OpenQASM, and TypeScript notebooks with in-browser Pyodide execution.
   - **Courses** (`/courses`): Guided quantum computing lessons linked to datasets and benchmarks.
   - **Benchmarks** (`/benchmarks`): Open-ended deterministic evaluation challenges and leaderboards.
2. **More**:
   - **Database** (`/database`), **Analytics** (`/dashboard`), **Map** (`/atlas`), **Rankings** (`/rankings`), and **Teams** (`/teams`).
3. **About & Admin**:
   - **About** (`/about`) and, for administrator accounts (`role === 'admin'`), **Admin Panel** (`/admin`).
4. **Your Work** (signed-in users):
   - Quick shortcuts to **My Datasets**, **My Models**, **My Notebooks**, and **My Submissions**.

> [!TIP]
> Use the **Create** button at the top of the sidebar (or the search bar in the top navigation) to jump directly to creating a dataset, model, notebook, benchmark, or competition.

## First Steps

1. **Explore a Dataset**: Open `/datasets`, filter by `domain` or `license`, and inspect a dataset's versions, schema columns, and SHA-256 checksums.
2. **Run a Notebook**: Open any Python notebook under `/notebooks` and click **Run in Browser** to execute code locally via Pyodide, or **Open in Colab** to export an `.ipynb` file for Google Colab.
3. **Enter a Benchmark or Competition**: Open `/competitions` or `/benchmarks`, review the metric and submission format, click **Join Competition** if required, and upload your prediction or `.qasm` circuit artifact to see your score on the leaderboard.

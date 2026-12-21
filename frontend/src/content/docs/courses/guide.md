---
title: Courses & Quizzes
description: Browse structured quantum computing courses, watch embedded lessons, complete server-graded quizzes, and track lesson progress.
order: 1
section: courses
updated: 2026-12-18
---

Courses on SiamQuantum Atlas organize markdown lessons, video walkthroughs, interactive quizzes, and linked platform resources (datasets, benchmarks, and notebooks) into ordered learning tracks.

## Browsing and Course Structure

Published courses are visible at `/courses` and each course lives at `/courses/:slug`. A course includes:

- **Metadata**: `title`, `summary`, `level` (`beginner`, `intermediate`, or `advanced`), `estimated_hours` (`0.25` to `200`), `prerequisites` (up to 10 items), and `learning_outcomes` (up to 12 items).
- **Status**: `published` courses are publicly readable; `draft` courses are visible only to administrators and the course owner.
- **Tabs**: Each course page (`/courses/:slug`) provides an **Overview** tab (about, learning outcomes, prerequisites) and a **Lessons** tab (ordered syllabus).

The primary action button on a course page adapts to your progress: **Start learning** when no lessons are completed, **Continue lesson N** for the next incomplete lesson, or **Review course** once all lessons are finished.

> [!NOTE]
> Course creation, editing, lesson management, and quiz authoring are restricted to administrators (`role: "admin"`).

## Lesson Pages and Linked Resources

Individual lessons are served at `/courses/:slug/lessons/:lessonSlug` and ordered by `sort_order`. Legacy `?lesson=<id|slug>` query parameters on the course page automatically redirect to the canonical lesson route.

Each lesson can include:

- **Markdown content** (`content_md`, up to 100,000 characters) with automatic `h2`/`h3` table-of-contents anchors.
- **Optional video embed** (`video_url`) and `duration_minutes` (`1` to `600` minutes).
- **Linked platform resources**: an optional `dataset`, `benchmark`, and `notebook` displayed both on the lesson page and in the course header.
- **Check your understanding quiz**: an optional set of single-choice and multi-select questions.

## YouTube and Vimeo Video Embeds

Lesson videos are validated and normalized on the server before saving. Only `https://` URLs without embedded credentials or custom ports are accepted:

| Provider | Accepted URL formats | Embedded player |
| --- | --- | --- |
| YouTube | `https://youtube.com/watch?v=...`, `www.youtube.com`, `m.youtube.com`, `/embed/<id>`, `/shorts/<id>`, `https://youtu.be/<id>` (11-char ID) | `https://www.youtube-nocookie.com/embed/<id>?rel=0` |
| Vimeo | `https://vimeo.com/<numeric-id>` | `https://player.vimeo.com/video/<id>` |

Invalid URLs or unsupported hosts return HTTP `400` (`invalid_video_url`). Embedded players render inside a lazy-loaded, sandboxed `<iframe>` (`allow-scripts allow-same-origin allow-presentation allow-popups`).

## Quizzes and Server-Side Grading

Lessons can attach multiple-choice questions (`single` radio buttons or `multi` checkboxes), each with 2 to 6 options.

1. Sign in to submit answers — unauthenticated visitors can view questions but see **Sign in to submit quiz**.
2. Select at least one option for each question and submit (`POST /api/courses/:slug/lessons/:lessonId/quiz`).
3. The server deduplicates and sorts your selected indices, compares them against the stored `correct_indices` (exact set match required for `multi` questions), and stores the attempt in `lesson_quiz_attempts`.
4. The response returns `score`, `total`, `passed`, per-question `correct` status, `correct_indices`, and optional `explanation_md`.

> [!IMPORTANT]
> Passing a lesson quiz requires **100% accuracy** (`total > 0 && score === total`). When `passed` is `true`, the server automatically marks the lesson complete in `course_progress`.

## Progress Tracking

Lesson completion is persisted per signed-in user in `course_progress`:

- **Automatic completion**: Passing a lesson's quiz with 100% score records completion immediately and returns updated `{ completed, total }` counts.
- **Manual completion**: Clicking **Mark complete** calls `POST /api/courses/:slug/lessons/:lessonId/complete` (idempotent; duplicate completions are ignored).
- **Rate limits**: Both `/complete` and `/quiz` endpoints are rate-limited to **60 requests per 60 seconds** per user.

> [!TIP]
> You can retake a quiz if you miss a question, or review completed lessons at any time without losing your completion status.

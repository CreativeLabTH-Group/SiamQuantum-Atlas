import { createHash, pbkdf2Sync, randomBytes } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { inspectArtifact, sha256Hex } from '../server/src/lib/artifacts'
import { buildBenchmarks } from './prod-starter/content-benchmarks'
import { buildDatasets, buildModels } from './prod-starter/content-core'
import {
  buildCourses,
  buildDiscussions,
  buildNotebooks,
} from './prod-starter/content-curriculum'
import type { StarterBenchmark } from './prod-starter/types'

interface ManifestEntry {
  key: string
  file: string
  contentType: string
}

const ROOT = resolve(import.meta.dir, '..')
const TMP_DIR = join(ROOT, 'tmp')
const R2_DIR = join(TMP_DIR, 'prod-starter-r2')
const SQL_PATH = join(TMP_DIR, 'prod-starter-seed.sql')
const MANIFEST_PATH = join(R2_DIR, 'manifest.json')
const TIMESTAMP = '2026-12-20T00:00:00.000Z'
const CURATOR_EMAIL = 'atlas@creativelabth.com'
const CURATOR_HANDLE = 'siamquantum-atlas'
const CURATOR_ID = createHash('sha256')
  .update(`official-curator:${CURATOR_EMAIL}`)
  .digest('hex')
  .slice(0, 32)

const CURATOR_ID_SQL = `(SELECT id FROM local_users WHERE email = ${sqlText(CURATOR_EMAIL)} LIMIT 1)`

function sqlText(value: string): string {
  return `'${value.replaceAll("'", "''")}'`
}

function sqlNumber(value: number): string {
  if (!Number.isFinite(value)) {
    throw new Error(`Invalid numeric SQL value: ${value}`)
  }
  return String(value)
}

function datasetIdSql(slug: string): string {
  return `(SELECT d.id FROM datasets d INNER JOIN local_users u ON u.id = d.owner_id WHERE u.email = ${sqlText(CURATOR_EMAIL)} AND d.slug = ${sqlText(slug)} LIMIT 1)`
}

function datasetVersionIdSql(slug: string, versionTag: string): string {
  return `(SELECT dv.id FROM dataset_versions dv INNER JOIN datasets d ON d.id = dv.dataset_id INNER JOIN local_users u ON u.id = d.owner_id WHERE u.email = ${sqlText(CURATOR_EMAIL)} AND d.slug = ${sqlText(slug)} AND dv.version_tag = ${sqlText(versionTag)} LIMIT 1)`
}

function modelIdSql(slug: string): string {
  return `(SELECT m.id FROM models m INNER JOIN local_users u ON u.id = m.owner_id WHERE u.email = ${sqlText(CURATOR_EMAIL)} AND m.slug = ${sqlText(slug)} LIMIT 1)`
}

function benchmarkIdSql(slug: string): string {
  return `(SELECT b.id FROM benchmarks b INNER JOIN local_users u ON u.id = b.owner_id WHERE u.email = ${sqlText(CURATOR_EMAIL)} AND b.slug = ${sqlText(slug)} LIMIT 1)`
}

function benchmarkTaskIdSql(slug: string): string {
  return `(SELECT t.id FROM benchmark_tasks t INNER JOIN local_users u ON u.id = t.owner_id WHERE u.email = ${sqlText(CURATOR_EMAIL)} AND t.slug = ${sqlText(slug)} LIMIT 1)`
}

function notebookIdSql(slug: string): string {
  return `(SELECT n.id FROM notebooks n INNER JOIN local_users u ON u.id = n.owner_id WHERE u.email = ${sqlText(CURATOR_EMAIL)} AND n.slug = ${sqlText(slug)} LIMIT 1)`
}

function courseIdSql(slug: string): string {
  return `(SELECT c.id FROM courses c INNER JOIN local_users u ON u.id = c.owner_id WHERE u.email = ${sqlText(CURATOR_EMAIL)} AND c.slug = ${sqlText(slug)} LIMIT 1)`
}

function lessonIdSql(courseSlug: string, lessonSlug: string): string {
  return `(SELECT l.id FROM course_lessons l INNER JOIN courses c ON c.id = l.course_id INNER JOIN local_users u ON u.id = c.owner_id WHERE u.email = ${sqlText(CURATOR_EMAIL)} AND c.slug = ${sqlText(courseSlug)} AND l.slug = ${sqlText(lessonSlug)} LIMIT 1)`
}

function targetIdSql(targetType: string, targetSlug: string): string {
  switch (targetType) {
    case 'dataset':
      return datasetIdSql(targetSlug)
    case 'benchmark':
      return benchmarkIdSql(targetSlug)
    case 'model':
      return modelIdSql(targetSlug)
    case 'notebook':
      return notebookIdSql(targetSlug)
    case 'course':
      return courseIdSql(targetSlug)
    default:
      throw new Error(`Unsupported discussion target type: ${targetType}`)
  }
}

function discussionIdSql(targetType: string, targetSlug: string, title: string): string {
  return `(SELECT d.id FROM discussions d WHERE d.target_type = ${sqlText(targetType)} AND d.target_id = ${targetIdSql(targetType, targetSlug)} AND d.title = ${sqlText(title)} AND d.author_id = ${CURATOR_ID_SQL} LIMIT 1)`
}

function storeArtifact(
  manifest: ManifestEntry[],
  key: string,
  content: string,
  contentType: string,
): { sha256: string; sizeBytes: number; bytes: Uint8Array } {
  const segments = key.split('/').filter(Boolean)
  if (
    segments.length === 0 ||
    segments.some(
      (segment) =>
        segment === '.' ||
        segment === '..' ||
        segment.includes('\\') ||
        segment.includes('\0'),
    )
  ) {
    throw new Error(`Invalid storage key: ${key}`)
  }
  const bytes = new TextEncoder().encode(content)
  const target = join(R2_DIR, ...segments)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, bytes)
  const file = relative(ROOT, target).split(sep).join('/')
  manifest.push({ key, file, contentType })
  return { sha256: sha256Hex(bytes), sizeBytes: bytes.byteLength, bytes }
}

function buildBenchmarkStatements(sql: string[], benchmark: StarterBenchmark): void {
  const sectionsJson = JSON.stringify(
    benchmark.descriptionSections.map((section, index) => ({
      id: section.id ?? `section-${index + 1}`,
      title: section.title,
      body: section.body,
    })),
  )
  const benchmarkId = benchmarkIdSql(benchmark.slug)

  sql.push(
    `INSERT OR IGNORE INTO benchmarks (slug, owner_id, title, subtitle, description, visibility, version, task_type, metric_name, metric_direction, status, dataset_id, dataset_version_id, ground_truth_key, scorer_config_json, starts_at, ends_at, rules_text, submission_limit_per_user, submission_limit_per_team, description_sections_json, citation_text, provenance_sources_json, provenance_citations_json, created_at, updated_at) VALUES (${sqlText(benchmark.slug)}, ${CURATOR_ID_SQL}, ${sqlText(benchmark.title)}, ${sqlText(benchmark.subtitle)}, ${sqlText(benchmark.description)}, 'public', 1, 'suite', 'score', 'desc', 'active', NULL, NULL, NULL, '{}', NULL, NULL, NULL, NULL, NULL, ${sqlText(sectionsJson)}, ${sqlText(benchmark.citationText)}, ${sqlText(JSON.stringify(benchmark.provenanceSources))}, ${sqlText(JSON.stringify(benchmark.provenanceCitations))}, ${sqlText(TIMESTAMP)}, ${sqlText(TIMESTAMP)});`,
  )
  sql.push(
    `INSERT OR IGNORE INTO benchmark_collaborators (benchmark_id, user_id, role, created_at) VALUES (${benchmarkId}, ${CURATOR_ID_SQL}, 'owner', ${sqlText(TIMESTAMP)});`,
  )

  for (const [index, task] of benchmark.tasks.entries()) {
    const datasetId = task.datasetSlug ? datasetIdSql(task.datasetSlug) : 'NULL'
    sql.push(
      `INSERT OR IGNORE INTO benchmark_tasks (slug, owner_id, title, description, task_type, metric_name, metric_direction, dataset_id, visibility, created_at, updated_at) VALUES (${sqlText(task.slug)}, ${CURATOR_ID_SQL}, ${sqlText(task.title)}, ${sqlText(task.description)}, ${sqlText(task.taskType)}, ${sqlText(task.metricName)}, ${sqlText(task.metricDirection)}, ${datasetId}, 'public', ${sqlText(TIMESTAMP)}, ${sqlText(TIMESTAMP)});`,
    )
    sql.push(
      `INSERT OR IGNORE INTO benchmark_task_links (benchmark_id, task_id, sort_order, created_at) VALUES (${benchmarkId}, ${benchmarkTaskIdSql(task.slug)}, ${index + 1}, ${sqlText(TIMESTAMP)});`,
    )
  }

  for (const score of benchmark.modelScores) {
    sql.push(
      `INSERT OR IGNORE INTO benchmark_model_scores (benchmark_id, task_id, model_id, score, submitted_by, notes, created_at) VALUES (${benchmarkId}, ${benchmarkTaskIdSql(score.taskSlug)}, ${modelIdSql(score.modelSlug)}, ${sqlNumber(score.score)}, ${CURATOR_ID_SQL}, ${sqlText(score.notes)}, ${sqlText(TIMESTAMP)});`,
    )
  }
}

function main(): void {
  rmSync(R2_DIR, { recursive: true, force: true })
  rmSync(SQL_PATH, { force: true })
  mkdirSync(R2_DIR, { recursive: true })

  const manifest: ManifestEntry[] = []
  const sql: string[] = []

  const salt = randomBytes(16).toString('hex')
  const passwordSecret = randomBytes(32).toString('base64url')
  const passwordHash = pbkdf2Sync(passwordSecret, salt, 100_000, 32, 'sha256').toString('hex')

  sql.push(
    `INSERT OR IGNORE INTO local_users (id, email, password_salt, password_hash, display_name, avatar_url, bio, website_url, organization, focus, citation, role, handle, created_at, updated_at) VALUES (${sqlText(CURATOR_ID)}, ${sqlText(CURATOR_EMAIL)}, ${sqlText(salt)}, ${sqlText(passwordHash)}, ${sqlText('SiamQuantum Atlas')}, NULL, ${sqlText('Official curated starter content for SiamQuantum Atlas: reproducible quantum datasets, circuits, notebooks, courses, and benchmarks.')}, ${sqlText('https://qatlas.creativelabth.com')}, ${sqlText('SiamQuantum Atlas')}, ${sqlText('Quantum computing education and reproducible benchmarks')}, NULL, 'admin', ${sqlText(CURATOR_HANDLE)}, ${sqlText(TIMESTAMP)}, ${sqlText(TIMESTAMP)});`,
  )

  const datasets = buildDatasets()
  for (const dataset of datasets) {
    const key = `datasets/${dataset.slug}/${dataset.versionTag}/${dataset.fileName}`
    const stored = storeArtifact(manifest, key, dataset.content, dataset.contentType)
    const info = inspectArtifact(dataset.fileName, stored.bytes)
    const rowCount = info.row_count === null ? 'NULL' : sqlNumber(info.row_count)
    const schemaJson = info.schema_json === null ? 'NULL' : sqlText(info.schema_json)
    sql.push(
      `INSERT OR IGNORE INTO datasets (slug, owner_id, title, summary, description, domain, license, visibility, moderation_status, featured, latest_version, download_count, created_at, updated_at) VALUES (${sqlText(dataset.slug)}, ${CURATOR_ID_SQL}, ${sqlText(dataset.title)}, ${sqlText(dataset.summary)}, ${sqlText(dataset.description)}, ${sqlText(dataset.domain)}, ${sqlText(dataset.license)}, 'public', 'approved', ${dataset.featured ? 1 : 0}, ${sqlText(dataset.versionTag)}, 0, ${sqlText(TIMESTAMP)}, ${sqlText(TIMESTAMP)});`,
    )
    sql.push(
      `INSERT OR IGNORE INTO dataset_versions (dataset_id, version_tag, changelog, storage_key, file_name, content_type, sha256, size_bytes, row_count, schema_json, created_by, created_at) VALUES (${datasetIdSql(dataset.slug)}, ${sqlText(dataset.versionTag)}, ${sqlText(dataset.changelog)}, ${sqlText(key)}, ${sqlText(dataset.fileName)}, ${sqlText(dataset.contentType)}, ${sqlText(stored.sha256)}, ${sqlNumber(stored.sizeBytes)}, ${rowCount}, ${schemaJson}, ${CURATOR_ID_SQL}, ${sqlText(TIMESTAMP)});`,
    )
  }

  const models = buildModels()
  for (const model of models) {
    const key = `models/${model.slug}/${model.versionTag}/${model.fileName}`
    const stored = storeArtifact(manifest, key, model.content, model.contentType)
    sql.push(
      `INSERT OR IGNORE INTO models (slug, owner_id, title, summary, framework, task_type, license, visibility, moderation_status, latest_version, download_count, created_at, updated_at) VALUES (${sqlText(model.slug)}, ${CURATOR_ID_SQL}, ${sqlText(model.title)}, ${sqlText(model.summary)}, ${sqlText(model.framework)}, ${sqlText(model.taskType)}, ${sqlText(model.license)}, 'public', 'approved', ${sqlText(model.versionTag)}, 0, ${sqlText(TIMESTAMP)}, ${sqlText(TIMESTAMP)});`,
    )
    sql.push(
      `INSERT OR IGNORE INTO model_versions (model_id, version_tag, changelog, storage_key, file_name, content_type, sha256, size_bytes, created_by, created_at) VALUES (${modelIdSql(model.slug)}, ${sqlText(model.versionTag)}, ${sqlText(model.changelog)}, ${sqlText(key)}, ${sqlText(model.fileName)}, ${sqlText(model.contentType)}, ${sqlText(stored.sha256)}, ${sqlNumber(stored.sizeBytes)}, ${CURATOR_ID_SQL}, ${sqlText(TIMESTAMP)});`,
    )
  }

  for (const benchmark of buildBenchmarks()) {
    buildBenchmarkStatements(sql, benchmark)
  }

  for (const notebook of buildNotebooks()) {
    const datasetId = notebook.datasetSlug ? datasetIdSql(notebook.datasetSlug) : 'NULL'
    const datasetVersionId = notebook.datasetSlug
      ? datasetVersionIdSql(notebook.datasetSlug, 'v1.0.0')
      : 'NULL'
    const benchmarkId = notebook.benchmarkSlug ? benchmarkIdSql(notebook.benchmarkSlug) : 'NULL'
    sql.push(
      `INSERT OR IGNORE INTO notebooks (slug, owner_id, title, summary, language, code_content, output_json, execution_status, dataset_id, dataset_version_id, benchmark_id, visibility, moderation_status, created_at, updated_at) VALUES (${sqlText(notebook.slug)}, ${CURATOR_ID_SQL}, ${sqlText(notebook.title)}, ${sqlText(notebook.summary)}, ${sqlText(notebook.language)}, ${sqlText(notebook.codeContent)}, NULL, 'idle', ${datasetId}, ${datasetVersionId}, ${benchmarkId}, 'public', 'approved', ${sqlText(TIMESTAMP)}, ${sqlText(TIMESTAMP)});`,
    )
  }

  for (const course of buildCourses()) {
    sql.push(
      `INSERT OR IGNORE INTO courses (slug, owner_id, title, summary, level, status, learning_outcomes, prerequisites, estimated_hours, created_at, updated_at) VALUES (${sqlText(course.slug)}, ${CURATOR_ID_SQL}, ${sqlText(course.title)}, ${sqlText(course.summary)}, ${sqlText(course.level)}, 'published', ${sqlText(JSON.stringify(course.learningOutcomes))}, ${sqlText(JSON.stringify(course.prerequisites))}, ${sqlNumber(course.estimatedHours)}, ${sqlText(TIMESTAMP)}, ${sqlText(TIMESTAMP)});`,
    )
    for (const lesson of course.lessons) {
      const lessonId = lessonIdSql(course.slug, lesson.slug)
      const datasetId = lesson.datasetSlug ? datasetIdSql(lesson.datasetSlug) : 'NULL'
      const benchmarkId = lesson.benchmarkSlug ? benchmarkIdSql(lesson.benchmarkSlug) : 'NULL'
      const notebookId = lesson.notebookSlug ? notebookIdSql(lesson.notebookSlug) : 'NULL'
      sql.push(
        `INSERT OR IGNORE INTO course_lessons (course_id, slug, title, content_md, sort_order, dataset_id, benchmark_id, notebook_id, video_provider, video_id, duration_minutes, created_at, updated_at) VALUES (${courseIdSql(course.slug)}, ${sqlText(lesson.slug)}, ${sqlText(lesson.title)}, ${sqlText(lesson.contentMd)}, ${lesson.sortOrder}, ${datasetId}, ${benchmarkId}, ${notebookId}, NULL, NULL, ${lesson.durationMinutes}, ${sqlText(TIMESTAMP)}, ${sqlText(TIMESTAMP)});`,
      )
      for (const question of lesson.quizQuestions) {
        sql.push(
          `INSERT OR IGNORE INTO lesson_quiz_questions (lesson_id, sort_order, prompt_md, kind, options_json, correct_json, explanation_md, created_at, updated_at) SELECT ${lessonId}, ${question.sortOrder}, ${sqlText(question.promptMd)}, ${sqlText(question.kind)}, ${sqlText(JSON.stringify(question.options))}, ${sqlText(JSON.stringify(question.correctIndices))}, ${sqlText(question.explanationMd)}, ${sqlText(TIMESTAMP)}, ${sqlText(TIMESTAMP)} WHERE NOT EXISTS (SELECT 1 FROM lesson_quiz_questions q WHERE q.lesson_id = ${lessonId} AND q.sort_order = ${question.sortOrder} LIMIT 1);`,
        )
      }
    }
  }

  for (const discussion of buildDiscussions()) {
    const targetId = targetIdSql(discussion.targetType, discussion.targetSlug)
    const discussionId = discussionIdSql(
      discussion.targetType,
      discussion.targetSlug,
      discussion.title,
    )
    sql.push(
      `INSERT OR IGNORE INTO discussions (target_type, target_id, author_id, title, body, status, created_at, updated_at) SELECT ${sqlText(discussion.targetType)}, ${targetId}, ${CURATOR_ID_SQL}, ${sqlText(discussion.title)}, ${sqlText(discussion.body)}, 'active', ${sqlText(TIMESTAMP)}, ${sqlText(TIMESTAMP)} WHERE NOT EXISTS (SELECT 1 FROM discussions d WHERE d.target_type = ${sqlText(discussion.targetType)} AND d.target_id = ${targetId} AND d.title = ${sqlText(discussion.title)} AND d.author_id = ${CURATOR_ID_SQL} LIMIT 1);`,
    )
    for (const reply of discussion.replies ?? []) {
      sql.push(
        `INSERT OR IGNORE INTO discussion_replies (discussion_id, author_id, body, status, created_at, updated_at) SELECT ${discussionId}, ${CURATOR_ID_SQL}, ${sqlText(reply.body)}, 'active', ${sqlText(TIMESTAMP)}, ${sqlText(TIMESTAMP)} WHERE NOT EXISTS (SELECT 1 FROM discussion_replies r WHERE r.discussion_id = ${discussionId} AND r.author_id = ${CURATOR_ID_SQL} AND r.body = ${sqlText(reply.body)} LIMIT 1);`,
      )
    }
  }

  writeFileSync(SQL_PATH, `${sql.join('\n\n')}\n`)
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`)

  console.log(
    `Generated ${relative(ROOT, SQL_PATH)} (${sql.length} statements) and ${manifest.length} R2 artifacts under ${relative(ROOT, R2_DIR)}.`,
  )
  console.log(
    `Starter counts: ${datasets.length} datasets, ${models.length} models, ${buildBenchmarks().length} benchmarks, ${buildNotebooks().length} notebooks, ${buildCourses().length} courses, ${buildDiscussions().length} discussions.`,
  )
}

main()

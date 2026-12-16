import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { Database } from 'bun:sqlite'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { app } from './app'
import { setLocalSqlExecutor } from './db/client'
import { createBunSqliteExecutor, ensureSqliteSchema } from './db/sqlite'

const database = new Database(':memory:')
let storageRoot = ''
let userSequence = 0

beforeAll(() => {
  storageRoot = mkdtempSync(join(tmpdir(), 'sq-atlas-storage-'))
  process.env.STORAGE_LOCAL_PATH = storageRoot
  ensureSqliteSchema(database)
  setLocalSqlExecutor(createBunSqliteExecutor(database))
})

afterAll(() => {
  setLocalSqlExecutor(undefined)
  database.close()
  rmSync(storageRoot, { recursive: true, force: true })
  delete process.env.STORAGE_LOCAL_PATH
})

async function registerUser(prefix = 'user'): Promise<{ cookie: string; userId: string; email: string }> {
  userSequence += 1
  const email = `${prefix}-${Date.now()}-${userSequence}@example.com`
  const response = await app.request('/api/auth/local/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'testpass123' }),
  })
  const body = (await response.json()) as any
  const cookie = (response.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
  return { cookie, userId: body.data.user.id, email }
}

function artifactForm(
  fields: Record<string, string>,
  fileName: string,
  content: string,
  type: string
): FormData {
  const form = new FormData()
  for (const [key, value] of Object.entries(fields)) form.set(key, value)
  form.set('file', new File([content], fileName, { type }))
  return form
}

describe('SiamQuantum Hono API', () => {
  it('responds to health checks', async () => {
    const response = await app.request('/healthz')
    expect(response.status).toBe(200)
    const body = (await response.json()) as any
    expect(body.ok).toBe(true)
    expect(body.data.runtime).toBe('bun')
  })

  it('returns null auth state for guests', async () => {
    const response = await app.request('/api/auth/me')
    expect(response.status).toBe(200)
    const body = (await response.json()) as any
    expect(body.ok).toBe(true)
    expect(body.data.user).toBeNull()
  })

  it('rejects invalid local credentials', async () => {
    const response = await app.request('/api/auth/local/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@example.com', password: 'wrong-password' }),
    })
    expect(response.status).toBe(401)
  })

  it('registers and logs in a local user', async () => {
    const email = `test-${Date.now()}@example.com`
    const password = 'testpass123'
    const register = await app.request('/api/auth/local/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    expect(register.status).toBe(201)

    const login = await app.request('/api/auth/local/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    expect(login.status).toBe(200)
    const body = (await login.json()) as any
    expect(body.data.user.email).toBe(email)
  })

  it('serves the core public corpus endpoints', async () => {
    for (const path of ['/api/stats/summary', '/api/stats/yearly', '/api/corpus/coverage', '/api/sources', '/api/geo/list', '/api/graph']) {
      const response = await app.request(path)
      expect(response.status).toBe(200)
      const body = (await response.json()) as any
      expect(body.ok).toBe(true)
    }
  })

  it('includes approved submissions in the public list', async () => {
    const now = new Date().toISOString()
    database.run(
      `INSERT INTO local_users (id, email, password_salt, password_hash, role, created_at, updated_at)
       VALUES ('approved-test-user', 'approved-test@example.com', 'salt', 'hash', 'user', ?, ?)`,
      [now, now]
    )
    database.run(
      `INSERT INTO local_submitted_data
        (user_id, title, description, source_url, category, status, analysis_status, metadata, created_at, updated_at)
       VALUES ('approved-test-user', 'Approved test submission', 'Description', 'https://example.com/approved-test',
               'Quantum Computing', 'approved', 'queued', '{}', ?, ?)`,
      [now, now]
    )

    const response = await app.request('/api/submitted-data/public?limit=5')
    expect(response.status).toBe(200)
    const body = (await response.json()) as any
    expect(body.data.items.some((item: any) => item.title === 'Approved test submission')).toBe(true)
  })

  it('returns a JSON 404 for unknown API routes', async () => {
    const response = await app.request('/api/does-not-exist')
    expect(response.status).toBe(404)
    const body = (await response.json()) as any
    expect(body.ok).toBe(false)
    expect(body.error.code).toBe('not_found')
  })

  it('applies Kaggle-for-Quantum schema migrations idempotently', () => {
    ensureSqliteSchema(database)

    const migrations = database
      .query('SELECT filename FROM schema_migrations ORDER BY filename ASC')
      .all() as Array<{ filename: string }>
    expect(migrations.map((m) => m.filename)).toEqual([
      '0001_schema.sql',
      '0002_kaggle_schema.sql',
      '0003_slug_owner_uniqueness.sql',
      '0004_competition_rules.sql',
      '0005_kaggle_expansion.sql',
      '0006_competition_participants.sql',
    ])

    const tables = database
      .query("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('datasets', 'dataset_versions', 'benchmarks', 'benchmark_submissions') ORDER BY name ASC")
      .all() as Array<{ name: string }>
    expect(tables.map((t) => t.name)).toEqual([
      'benchmark_submissions',
      'benchmarks',
      'dataset_versions',
      'datasets',
    ])

    const now = new Date().toISOString()
    database.run(
      `INSERT INTO local_users (id, email, password_salt, password_hash, role, created_at, updated_at)
       VALUES ('kaggle-schema-user', 'kaggle-schema@example.com', 'salt', 'hash', 'user', ?, ?)`,
      [now, now]
    )
    database.run(
      `INSERT INTO datasets (slug, owner_id, title, domain, created_at, updated_at)
       VALUES ('bell-state-benchmark', 'kaggle-schema-user', 'Bell State Corpus', 'quantum-ml', ?, ?)`,
      [now, now]
    )
    const dataset = database.query("SELECT id FROM datasets WHERE slug = 'bell-state-benchmark'").get() as { id: number }
    database.run(
      `INSERT INTO dataset_versions (dataset_id, version_tag, storage_key, file_name, sha256, size_bytes, created_by, created_at)
       VALUES (?, 'v1.0.0', 'datasets/1/v1.0.0.json', 'v1.0.0.json', 'abc123', 42, 'kaggle-schema-user', ?)`,
      [dataset.id, now]
    )

    expect(() =>
      database.run(
        `INSERT INTO dataset_versions (dataset_id, version_tag, storage_key, file_name, sha256, size_bytes, created_by, created_at)
         VALUES (?, 'v1.0.0', 'datasets/1/dup.json', 'dup.json', 'def456', 10, 'kaggle-schema-user', ?)`,
        [dataset.id, now]
      )
    ).toThrow()
  })

  it('publishes datasets with immutable checksummed versions', async () => {
    const owner = await registerUser('dataset-owner')

    const unauthorized = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Unauthorized dataset' }),
    })
    expect(unauthorized.status).toBe(401)

    const invalidCreate = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({}),
    })
    expect(invalidCreate.status).toBe(422)

    const create = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({
        title: 'Thai Quantum Benchmarks',
        summary: 'Ground truth labels for Thai quantum challenges.',
        domain: 'quantum-nlp',
        license: 'CC-BY-4.0',
      }),
    })
    expect(create.status).toBe(201)
    const createBody = (await create.json()) as any
    const dataset = createBody.data.dataset
    expect(dataset.slug).toBe('thai-quantum-benchmarks')

    const csv = 'id,target\n1,alpha\n2,beta\n3,alpha\n4,beta\n'
    const expectedSha = createHash('sha256').update(csv).digest('hex')
    const upload = await app.request(`/api/datasets/${dataset.slug}/versions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm({ version_tag: 'v1.0.0', changelog: 'Initial labels' }, 'labels.csv', csv, 'text/csv'),
    })
    expect(upload.status).toBe(201)
    const uploadBody = (await upload.json()) as any
    expect(uploadBody.data.version.sha256).toBe(expectedSha)
    expect(uploadBody.data.version.row_count).toBe(4)

    const duplicate = await app.request(`/api/datasets/${dataset.slug}/versions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm({ version_tag: 'v1.0.0' }, 'labels.csv', csv, 'text/csv'),
    })
    expect(duplicate.status).toBe(409)

    const other = await registerUser('dataset-other')
    const forbidden = await app.request(`/api/datasets/${dataset.slug}/versions`, {
      method: 'POST',
      headers: { Cookie: other.cookie },
      body: artifactForm({ version_tag: 'v2.0.0' }, 'labels.csv', csv, 'text/csv'),
    })
    expect(forbidden.status).toBe(403)

    const list = await app.request('/api/datasets?q=Quantum')
    expect(list.status).toBe(200)
    const listBody = (await list.json()) as any
    expect(listBody.data.items.some((item: any) => item.slug === dataset.slug)).toBe(true)

    const filtered = await app.request('/api/datasets?domain=quantum-nlp&license=CC-BY-4.0&page=1&limit=1')
    expect(filtered.status).toBe(200)
    const filteredBody = (await filtered.json()) as any
    expect(filteredBody.data.items).toHaveLength(1)
    expect(filteredBody.data.total).toBe(1)

    const download = await app.request(`/api/datasets/${dataset.slug}/versions/v1.0.0/download`)
    expect(download.status).toBe(200)
    expect(download.headers.get('x-checksum-sha256')).toBe(expectedSha)
    expect(await download.text()).toBe(csv)

    const detail = await app.request(`/api/datasets/${dataset.slug}`)
    expect(detail.status).toBe(200)
    const detailBody = (await detail.json()) as any
    expect(detailBody.data.dataset.download_count).toBe(1)
    expect(detailBody.data.dataset.latest_version).toBe('v1.0.0')
    expect(detailBody.data.versions[0].schema.columns).toEqual(['id', 'target'])

    const privateCreate = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({ title: 'Private Quantum Set', visibility: 'private' }),
    })
    expect(privateCreate.status).toBe(201)
    const privateBody = (await privateCreate.json()) as any
    const privateSlug = privateBody.data.dataset.slug

    const guestPrivate = await app.request(`/api/datasets/${privateSlug}`)
    expect(guestPrivate.status).toBe(404)
    const ownerPrivate = await app.request(`/api/datasets/${privateSlug}`, {
      headers: { Cookie: owner.cookie },
    })
    expect(ownerPrivate.status).toBe(200)

    const ownerList = await app.request('/api/datasets?q=Private', {
      headers: { Cookie: owner.cookie },
    })
    expect(ownerList.status).toBe(200)
    const ownerListBody = (await ownerList.json()) as any
    expect(ownerListBody.data.items.some((item: any) => item.slug === privateSlug)).toBe(true)

    const otherList = await app.request('/api/datasets?q=Private', {
      headers: { Cookie: other.cookie },
    })
    expect(otherList.status).toBe(200)
    const otherListBody = (await otherList.json()) as any
    expect(otherListBody.data.items.some((item: any) => item.slug === privateSlug)).toBe(false)

    const wildcardSearch = await app.request('/api/datasets?q=%25')
    expect(wildcardSearch.status).toBe(200)
    const wildcardBody = (await wildcardSearch.json()) as any
    expect(wildcardBody.data.items).toHaveLength(0)

    const notModified = await app.request(
      `/api/datasets/${dataset.slug}/versions/v1.0.0/download`,
      { headers: { 'If-None-Match': `"${expectedSha}"` } }
    )
    expect(notModified.status).toBe(304)

    const missingTagDownload = await app.request(
      `/api/datasets/${dataset.slug}/versions/v9.9.9/download`
    )
    expect(missingTagDownload.status).toBe(404)

    const privateUpload = await app.request(`/api/datasets/${privateSlug}/versions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm({ version_tag: 'v1.0.0' }, 'secret.csv', csv, 'text/csv'),
    })
    expect(privateUpload.status).toBe(201)

    const guestPrivateDownload = await app.request(
      `/api/datasets/${privateSlug}/versions/v1.0.0/download`
    )
    expect(guestPrivateDownload.status).toBe(404)
    const ownerPrivateDownload = await app.request(
      `/api/datasets/${privateSlug}/versions/v1.0.0/download`,
      { headers: { Cookie: owner.cookie } }
    )
    expect(ownerPrivateDownload.status).toBe(200)

    const badExt = await app.request(`/api/datasets/${dataset.slug}/versions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm(
        { version_tag: 'v1.1.0' },
        'payload.exe',
        'binary-content',
        'application/octet-stream'
      ),
    })
    expect(badExt.status).toBe(422)

    const oversizedForm = new FormData()
    oversizedForm.set('version_tag', 'v1.2.0')
    oversizedForm.set(
      'file',
      new File([new Uint8Array(50 * 1024 * 1024 + 1)], 'huge.csv', { type: 'text/csv' })
    )
    const oversizedUpload = await app.request(`/api/datasets/${dataset.slug}/versions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: oversizedForm,
    })
    expect(oversizedUpload.status).toBe(422)

    const [raceA, raceB] = await Promise.all([
      app.request(`/api/datasets/${dataset.slug}/versions`, {
        method: 'POST',
        headers: { Cookie: owner.cookie },
        body: artifactForm({ version_tag: 'v2.0.0' }, 'labels.csv', csv, 'text/csv'),
      }),
      app.request(`/api/datasets/${dataset.slug}/versions`, {
        method: 'POST',
        headers: { Cookie: owner.cookie },
        body: artifactForm({ version_tag: 'v2.0.0' }, 'labels.csv', csv, 'text/csv'),
      }),
    ])
    expect([raceA.status, raceB.status].sort()).toEqual([201, 409])
    const winnerDownload = await app.request(
      `/api/datasets/${dataset.slug}/versions/v2.0.0/download`
    )
    expect(winnerDownload.status).toBe(200)
    expect(await winnerDownload.text()).toBe(csv)
  })

  it('handles dataset version formats, admin uploads, and download checksum errors', async () => {
    const owner = await registerUser('ds-formats-owner')
    const admin = await registerUser('ds-formats-admin')
    database.run("UPDATE local_users SET role = 'admin' WHERE id = ?", [admin.userId])

    const create = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({
        title: 'Multi-Format Quantum Corpus',
        domain: 'quantum-circuits',
        license: 'MIT',
      }),
    })
    expect(create.status).toBe(201)
    const { data: createData } = (await create.json()) as any
    const slug = createData.dataset.slug

    const unauthVersion = await app.request(`/api/datasets/${slug}/versions`, {
      method: 'POST',
      body: artifactForm({ version_tag: 'v0.1.0' }, 'circuit.qasm', 'OPENQASM 2.0;', 'text/plain'),
    })
    expect(unauthVersion.status).toBe(401)
    const unauthBody = (await unauthVersion.json()) as any
    expect(unauthBody.ok).toBe(false)
    expect(unauthBody.data).toBeNull()
    expect(unauthBody.error?.code).toBe('auth_required')

    const jsonPayload = JSON.stringify([{ id: 1, qubits: 2 }, { id: 2, qubits: 4 }])
    const jsonUpload = await app.request(`/api/datasets/${slug}/versions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm({ version_tag: 'v1.0.0' }, 'circuits.json', jsonPayload, 'application/json'),
    })
    expect(jsonUpload.status).toBe(201)
    const jsonBody = (await jsonUpload.json()) as any
    expect(jsonBody.data.version.sha256).toBe(createHash('sha256').update(jsonPayload).digest('hex'))
    expect(jsonBody.data.version.size_bytes).toBe(Buffer.byteLength(jsonPayload))
    expect(jsonBody.data.version.row_count).toBe(2)

    const qasmPayload = 'OPENQASM 2.0;\nqreg q[2];\nh q[0];\ncx q[0],q[1];\n'
    const qasmUpload = await app.request(`/api/datasets/${slug}/versions`, {
      method: 'POST',
      headers: { Cookie: admin.cookie },
      body: artifactForm({ version_tag: 'v1.1.0' }, 'bell.qasm', qasmPayload, 'text/plain'),
    })
    expect(qasmUpload.status).toBe(201)
    const qasmBody = (await qasmUpload.json()) as any
    expect(qasmBody.data.version.sha256).toBe(createHash('sha256').update(qasmPayload).digest('hex'))
    expect(qasmBody.data.version.size_bytes).toBe(Buffer.byteLength(qasmPayload))

    const parquetPayload = 'PAR1mock-parquet-bytesPAR1'
    const parquetUpload = await app.request(`/api/datasets/${slug}/versions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm({ version_tag: 'v1.2.0' }, 'table.parquet', parquetPayload, 'application/octet-stream'),
    })
    expect(parquetUpload.status).toBe(201)
    const parquetBody = (await parquetUpload.json()) as any
    expect(parquetBody.data.version.sha256).toBe(createHash('sha256').update(parquetPayload).digest('hex'))
    expect(parquetBody.data.version.size_bytes).toBe(Buffer.byteLength(parquetPayload))

    const row = database
      .query(
        "SELECT storage_key FROM dataset_versions WHERE dataset_id = ? AND version_tag = 'v1.0.0'"
      )
      .get(createData.dataset.id) as { storage_key: string }
    const artifactPath = join(storageRoot, row.storage_key)

    writeFileSync(artifactPath, '{"tampered":true}')
    const corruptedDownload = await app.request(`/api/datasets/${slug}/versions/v1.0.0/download`)
    expect(corruptedDownload.status).toBe(500)
    const corruptedBody = (await corruptedDownload.json()) as any
    expect(corruptedBody.ok).toBe(false)
    expect(corruptedBody.data).toBeNull()
    expect(corruptedBody.error?.code).toBe('dataset_artifact_corrupted')

    const detailAfterCorrupt = await app.request(`/api/datasets/${slug}`)
    const detailAfterCorruptBody = (await detailAfterCorrupt.json()) as any
    expect(detailAfterCorruptBody.data.dataset.download_count).toBe(0)

    unlinkSync(artifactPath)
    const missingStorageDownload = await app.request(`/api/datasets/${slug}/versions/v1.0.0/download`)
    expect(missingStorageDownload.status).toBe(404)
    const missingStorageBody = (await missingStorageDownload.json()) as any
    expect(missingStorageBody.ok).toBe(false)
    expect(missingStorageBody.error?.code).toBe('dataset_artifact_not_found')
  })

  it('creates benchmarks, scores submissions, and exposes results', async () => {
    const owner = await registerUser('benchmark-owner')
    const admin = await registerUser('benchmark-admin')
    database.run("UPDATE local_users SET role = 'admin' WHERE id = ?", [admin.userId])

    const createDataset = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({ title: 'Benchmark Ground Truth', domain: 'quantum-ml' }),
    })
    const datasetBody = (await createDataset.json()) as any
    const dataset = datasetBody.data.dataset
    const groundTruth = 'id,target\n1,alpha\n2,beta\n3,alpha\n4,beta\n'
    const upload = await app.request(`/api/datasets/${dataset.slug}/versions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm({ version_tag: 'v1.0.0' }, 'targets.csv', groundTruth, 'text/csv'),
    })
    const uploadBody = (await upload.json()) as any
    const versionId = uploadBody.data.version.id

    const nonAdminCreate = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({ title: 'Not allowed' }),
    })
    expect(nonAdminCreate.status).toBe(403)

    const benchmarkBody = {
      title: 'Quantum Label Accuracy Challenge',
      description: 'Classify quantum labels.',
      task_type: 'classification',
      metric_name: 'accuracy',
      dataset_id: dataset.id,
      dataset_version_id: versionId,
      scorer_config: {
        format: 'csv',
        id_column: 'id',
        prediction_column: 'prediction',
        target_column: 'target',
      },
    }
    const createBenchmark = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify(benchmarkBody),
    })
    expect(createBenchmark.status).toBe(201)
    const benchmarkCreated = (await createBenchmark.json()) as any
    const benchmark = benchmarkCreated.data.benchmark
    expect(benchmark.slug).toBe('quantum-label-accuracy-challenge')
    expect(benchmark.metric_direction).toBe('desc')

    const list = await app.request('/api/benchmarks?status=active')
    expect(list.status).toBe(200)
    const listBody = (await list.json()) as any
    expect(listBody.data.items.some((item: any) => item.slug === benchmark.slug)).toBe(true)

    const detail = await app.request(`/api/benchmarks/${benchmark.slug}`)
    expect(detail.status).toBe(200)
    const detailBody = (await detail.json()) as any
    expect(detailBody.data.benchmark.dataset_version.version_tag).toBe('v1.0.0')
    expect(detailBody.data.benchmark.scorer_config.target_column).toBe('target')

    const predictions = 'id,prediction\n1,alpha\n2,alpha\n3,alpha\n4,beta\n'
    const submit = await app.request(`/api/benchmarks/${benchmark.slug}/submissions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm({ title: 'Baseline labels' }, 'predictions.csv', predictions, 'text/csv'),
    })
    expect(submit.status).toBe(201)
    const submitBody = (await submit.json()) as any
    expect(submitBody.data.submission.status).toBe('scored')
    expect(submitBody.data.submission.score).toBe(0.75)
    expect(submitBody.data.submission.metrics.accuracy).toBe(0.75)

    const unauthenticated = await app.request(`/api/benchmarks/${benchmark.slug}/submissions`, {
      method: 'POST',
      body: artifactForm({ title: 'Guest' }, 'predictions.csv', predictions, 'text/csv'),
    })
    expect(unauthenticated.status).toBe(401)

    const invalid = await app.request(`/api/benchmarks/${benchmark.slug}/submissions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm({ title: 'Broken' }, 'predictions.csv', 'id,prediction\n1,alpha\n', 'text/csv'),
    })
    expect(invalid.status).toBe(422)
    const invalidBody = (await invalid.json()) as any
    expect(invalidBody.error.code).toBe('benchmark_submission_invalid')

    const qasmBenchmark = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Bell State Gate Budget',
        task_type: 'qasm',
        metric_name: 'gate_count',
        scorer_config: { format: 'qasm', gate_metric: 'two_qubit' },
      }),
    })
    expect(qasmBenchmark.status).toBe(201)
    const qasmBody = (await qasmBenchmark.json()) as any
    const qasmSlug = qasmBody.data.benchmark.slug

    const circuit = `OPENQASM 2.0;
include "qelib1.inc";
qreg q[2];
h q[0];
cx q[0],q[1];
measure q[0] -> c[0];
measure q[1] -> c[1];`
    const submitQasm = await app.request(`/api/benchmarks/${qasmSlug}/submissions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm({ title: 'Bell circuit' }, 'bell.qasm', circuit, 'text/plain'),
    })
    expect(submitQasm.status).toBe(201)
    const qasmSubmitBody = (await submitQasm.json()) as any
    expect(qasmSubmitBody.data.submission.score).toBe(1)
    expect(qasmSubmitBody.data.submission.metrics.two_qubit_gate_count).toBe(1)

    const unsupportedBinary = await app.request(`/api/benchmarks/${benchmark.slug}/submissions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm(
        { title: 'Parquet binary' },
        'predictions.parquet',
        'PAR1',
        'application/octet-stream'
      ),
    })
    expect(unsupportedBinary.status).toBe(422)
    expect(((await unsupportedBinary.json()) as any).error.code).toBe('benchmark_file_type_invalid')

    const f1TruthRes = await app.request(`/api/datasets/${dataset.slug}/versions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm({ version_tag: 'v2.0.0' }, 'f1.csv', 'id,target\n1,1\n2,0\n3,1\n4,0\n', 'text/csv'),
    })
    const f1VersionId = ((await f1TruthRes.json()) as any).data.version.id
    const f1BenchRes = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Quantum F1 Challenge',
        task_type: 'classification',
        metric_name: 'f1',
        dataset_id: dataset.id,
        dataset_version_id: f1VersionId,
      }),
    })
    expect(f1BenchRes.status).toBe(201)
    const f1Slug = ((await f1BenchRes.json()) as any).data.benchmark.slug
    const f1Sub = await app.request(`/api/benchmarks/${f1Slug}/submissions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm({ title: 'F1 sub' }, 'pred.csv', 'id,prediction\n1,1\n2,0\n3,0\n4,0\n', 'text/csv'),
    })
    expect(f1Sub.status).toBe(201)
    expect(((await f1Sub.json()) as any).data.submission.score).toBe(0.666667)

    const regTruthRes = await app.request(`/api/datasets/${dataset.slug}/versions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm({ version_tag: 'v3.0.0' }, 'reg.csv', 'id,target\n1,0.8\n2,0.9\n', 'text/csv'),
    })
    const regVersionId = ((await regTruthRes.json()) as any).data.version.id
    for (const metricName of ['rmse', 'fidelity'] as const) {
      const regBench = await app.request('/api/benchmarks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
        body: JSON.stringify({
          title: `Quantum ${metricName} Challenge`,
          task_type: 'regression',
          metric_name: metricName,
          dataset_id: dataset.id,
          dataset_version_id: regVersionId,
        }),
      })
      expect(regBench.status).toBe(201)
      const regSlug = ((await regBench.json()) as any).data.benchmark.slug
      const regSub = await app.request(`/api/benchmarks/${regSlug}/submissions`, {
        method: 'POST',
        headers: { Cookie: owner.cookie },
        body: artifactForm({ title: `${metricName} sub` }, 'pred.csv', 'id,prediction\n1,1.0\n2,0.8\n', 'text/csv'),
      })
      expect(regSub.status).toBe(201)
    }

    const draftBench = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Draft Benchmark',
        task_type: 'qasm',
        metric_name: 'gate_count',
        status: 'draft',
      }),
    })
    const draftSlug = ((await draftBench.json()) as any).data.benchmark.slug
    expect((await app.request(`/api/benchmarks/${draftSlug}`)).status).toBe(404)
    expect(
      (await app.request(`/api/benchmarks/${draftSlug}`, { headers: { Cookie: admin.cookie } })).status
    ).toBe(200)

    const closedBench = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Closed Benchmark',
        task_type: 'qasm',
        metric_name: 'gate_count',
        status: 'closed',
      }),
    })
    const closedSlug = ((await closedBench.json()) as any).data.benchmark.slug
    const closedSub = await app.request(`/api/benchmarks/${closedSlug}/submissions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm({ title: 'Late' }, 'bell.qasm', circuit, 'text/plain'),
    })
    expect(closedSub.status).toBe(409)

    const futureStart = new Date(Date.now() + 86_400_000).toISOString()
    const futureBench = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Future Benchmark',
        task_type: 'qasm',
        metric_name: 'gate_count',
        starts_at: futureStart,
      }),
    })
    const futureSlug = ((await futureBench.json()) as any).data.benchmark.slug
    const futureSub = await app.request(`/api/benchmarks/${futureSlug}/submissions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm({ title: 'Early' }, 'bell.qasm', circuit, 'text/plain'),
    })
    expect(futureSub.status).toBe(409)

    const pastStart = new Date(Date.now() - 172_800_000).toISOString()
    const pastEnd = new Date(Date.now() - 86_400_000).toISOString()
    const endedBench = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Ended Benchmark',
        task_type: 'qasm',
        metric_name: 'gate_count',
        starts_at: pastStart,
        ends_at: pastEnd,
      }),
    })
    const endedSlug = ((await endedBench.json()) as any).data.benchmark.slug
    const endedSub = await app.request(`/api/benchmarks/${endedSlug}/submissions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: artifactForm({ title: 'Expired' }, 'bell.qasm', circuit, 'text/plain'),
    })
    expect(endedSub.status).toBe(409)
  })

  it('enforces hardened slug, owner uniqueness, and strict semver latest_version semantics', async () => {
    const ownerA = await registerUser('slug-owner-a')
    const ownerB = await registerUser('slug-owner-b')
    const adminA = await registerUser('slug-admin-a')
    const adminB = await registerUser('slug-admin-b')
    database.run("UPDATE local_users SET role = 'admin' WHERE id IN (?, ?)", [
      adminA.userId,
      adminB.userId,
    ])

    // 1. Reserved and invalid explicit slugs return 422 envelope
    for (const badSlug of ['admin', 'new', 'datasets', 'UpperCase', 'bad_slug', '-leading']) {
      const res = await app.request('/api/datasets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerA.cookie },
        body: JSON.stringify({ title: 'Valid Title', slug: badSlug }),
      })
      expect(res.status).toBe(422)
      const body = (await res.json()) as any
      expect(body.ok).toBe(false)
      expect(body.data).toBeNull()
      expect(body.error.code).toBe('dataset_invalid')
    }

    // Autogenerated slug from reserved title avoids reserved word
    const reservedTitleDs = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerA.cookie },
      body: JSON.stringify({ title: 'Admin' }),
    })
    expect(reservedTitleDs.status).toBe(201)
    expect(((await reservedTitleDs.json()) as any).data.dataset.slug).toBe('admin-dataset')

    // 2. Explicit slug conflict for same owner returns 409 (no silent suffixing)
    const explicitFirst = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerA.cookie },
      body: JSON.stringify({ title: 'Quantum Circuits', slug: 'quantum-circuits' }),
    })
    expect(explicitFirst.status).toBe(201)

    const explicitConflict = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerA.cookie },
      body: JSON.stringify({ title: 'Quantum Circuits Copy', slug: 'quantum-circuits' }),
    })
    expect(explicitConflict.status).toBe(409)
    const conflictBody = (await explicitConflict.json()) as any
    expect(conflictBody.ok).toBe(false)
    expect(conflictBody.data).toBeNull()
    expect(conflictBody.error.code).toBe('dataset_slug_taken')

    // 3. Autogenerated slug conflict for same owner deterministically auto-suffixes
    const auto1 = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerA.cookie },
      body: JSON.stringify({ title: 'Duplicate Title' }),
    })
    const auto2 = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerA.cookie },
      body: JSON.stringify({ title: 'Duplicate Title' }),
    })
    expect(auto1.status).toBe(201)
    expect(auto2.status).toBe(201)
    expect(((await auto1.json()) as any).data.dataset.slug).toBe('duplicate-title')
    expect(((await auto2.json()) as any).data.dataset.slug).toBe('duplicate-title-2')

    // 4. Owner uniqueness: different owner can reuse the same explicit slug
    const ownerBExplicit = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerB.cookie },
      body: JSON.stringify({ title: 'Owner B Quantum Circuits', slug: 'quantum-circuits' }),
    })
    expect(ownerBExplicit.status).toBe(201)

    // Un-scoped lookup is ambiguous (409); ?owner=<id> disambiguates
    const ambiguousGet = await app.request('/api/datasets/quantum-circuits')
    expect(ambiguousGet.status).toBe(409)
    expect(((await ambiguousGet.json()) as any).error.code).toBe('dataset_slug_ambiguous')

    const ownerAGet = await app.request(`/api/datasets/quantum-circuits?owner=${ownerA.userId}`)
    expect(ownerAGet.status).toBe(200)
    expect(((await ownerAGet.json()) as any).data.dataset.owner.id).toBe(ownerA.userId)

    const ownerBGet = await app.request(`/api/datasets/quantum-circuits?owner=${ownerB.userId}`)
    expect(ownerBGet.status).toBe(200)
    expect(((await ownerBGet.json()) as any).data.dataset.owner.id).toBe(ownerB.userId)

    // Same owner-uniqueness & conflict rules apply to benchmarks
    const benchA = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminA.cookie },
      body: JSON.stringify({
        title: 'Shared Bench',
        slug: 'shared-bench',
        task_type: 'qasm',
        metric_name: 'gate_count',
      }),
    })
    expect(benchA.status).toBe(201)

    const benchAConflict = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminA.cookie },
      body: JSON.stringify({
        title: 'Shared Bench Again',
        slug: 'shared-bench',
        task_type: 'qasm',
        metric_name: 'gate_count',
      }),
    })
    expect(benchAConflict.status).toBe(409)
    expect(((await benchAConflict.json()) as any).error.code).toBe('benchmark_slug_taken')

    const benchB = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminB.cookie },
      body: JSON.stringify({
        title: 'Owner B Shared Bench',
        slug: 'shared-bench',
        task_type: 'qasm',
        metric_name: 'gate_count',
      }),
    })
    expect(benchB.status).toBe(201)

    const benchAmbiguous = await app.request('/api/benchmarks/shared-bench')
    expect(benchAmbiguous.status).toBe(409)
    expect(((await benchAmbiguous.json()) as any).error.code).toBe('benchmark_slug_ambiguous')

    const benchBGet = await app.request(`/api/benchmarks/shared-bench?owner=${adminB.userId}`)
    expect(benchBGet.status).toBe(200)
    expect(((await benchBGet.json()) as any).data.benchmark.title).toBe('Owner B Shared Bench')

    // 5. Strict semver validation (422), duplicate tag (409), and deterministic latest_version
    const csv = 'id,target\n1,alpha\n'
    for (const badTag of ['1.0.0', 'v1.0', 'v01.0.0', 'latest', 'v1.0.0+build']) {
      const res = await app.request('/api/datasets/quantum-circuits/versions', {
        method: 'POST',
        headers: { Cookie: ownerA.cookie },
        body: artifactForm({ version_tag: badTag }, 'labels.csv', csv, 'text/csv'),
      })
      expect(res.status).toBe(422)
      const body = (await res.json()) as any
      expect(body.ok).toBe(false)
      expect(body.data).toBeNull()
      expect(body.error.code).toBe('dataset_version_invalid')
    }

    // Upload v2.0.0, then older v1.5.0, then v2.1.0-rc.1, then v2.1.0
    const v200 = await app.request('/api/datasets/quantum-circuits/versions', {
      method: 'POST',
      headers: { Cookie: ownerA.cookie },
      body: artifactForm({ version_tag: 'v2.0.0' }, 'labels.csv', csv, 'text/csv'),
    })
    expect(v200.status).toBe(201)

    const v200Dup = await app.request('/api/datasets/quantum-circuits/versions', {
      method: 'POST',
      headers: { Cookie: ownerA.cookie },
      body: artifactForm({ version_tag: 'v2.0.0' }, 'labels.csv', csv, 'text/csv'),
    })
    expect(v200Dup.status).toBe(409)
    expect(((await v200Dup.json()) as any).error.code).toBe('dataset_version_exists')

    const v150 = await app.request('/api/datasets/quantum-circuits/versions', {
      method: 'POST',
      headers: { Cookie: ownerA.cookie },
      body: artifactForm({ version_tag: 'v1.5.0' }, 'labels.csv', csv, 'text/csv'),
    })
    expect(v150.status).toBe(201)

    // latest_version must remain v2.0.0 even though v1.5.0 was uploaded later
    const afterOlder = await app.request(`/api/datasets/quantum-circuits?owner=${ownerA.userId}`)
    expect(((await afterOlder.json()) as any).data.dataset.latest_version).toBe('v2.0.0')

    const v210rc = await app.request('/api/datasets/quantum-circuits/versions', {
      method: 'POST',
      headers: { Cookie: ownerA.cookie },
      body: artifactForm({ version_tag: 'v2.1.0-rc.1' }, 'labels.csv', csv, 'text/csv'),
    })
    expect(v210rc.status).toBe(201)
    const afterRc = await app.request(`/api/datasets/quantum-circuits?owner=${ownerA.userId}`)
    expect(((await afterRc.json()) as any).data.dataset.latest_version).toBe('v2.1.0-rc.1')

    const v210 = await app.request('/api/datasets/quantum-circuits/versions', {
      method: 'POST',
      headers: { Cookie: ownerA.cookie },
      body: artifactForm({ version_tag: 'v2.1.0' }, 'labels.csv', csv, 'text/csv'),
    })
    expect(v210.status).toBe(201)
    const afterFinal = await app.request(`/api/datasets/quantum-circuits?owner=${ownerA.userId}`)
    const finalBody = (await afterFinal.json()) as any
    expect(finalBody.data.dataset.latest_version).toBe('v2.1.0')
    expect(finalBody.data.versions.map((v: any) => v.version_tag)).toEqual([
      'v2.1.0',
      'v2.1.0-rc.1',
      'v2.0.0',
      'v1.5.0',
    ])
  })

  it('serves deterministic ASC/DESC benchmark leaderboards and global researcher rankings', async () => {
    const admin = await registerUser('lb-admin')
    database.run("UPDATE local_users SET role = 'admin' WHERE id = ?", [admin.userId])

    const alice = await registerUser('lb-alice')
    const bob = await registerUser('lb-bob')
    const carol = await registerUser('lb-carol')

    // Draft benchmark must not leak via ?status=draft or leaderboard endpoint
    const draftBench = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Hidden Draft Bench',
        slug: 'hidden-draft-bench',
        task_type: 'qasm',
        metric_name: 'gate_count',
        status: 'draft',
      }),
    })
    expect(draftBench.status).toBe(201)

    const guestDraftList = await app.request('/api/benchmarks?status=draft')
    expect(guestDraftList.status).toBe(200)
    const guestDraftBody = (await guestDraftList.json()) as any
    expect(guestDraftBody.data.items.some((b: any) => b.slug === 'hidden-draft-bench')).toBe(false)

    const guestDraftLb = await app.request('/api/benchmarks/hidden-draft-bench/leaderboard')
    expect(guestDraftLb.status).toBe(404)

    // 1. DESC benchmark (accuracy) with ground truth
    const dsRes = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({ title: 'Leaderboard Truth', domain: 'quantum-ml' }),
    })
    const ds = ((await dsRes.json()) as any).data.dataset
    const truthCsv = 'id,target\n1,a\n2,b\n3,a\n4,b\n'
    const verRes = await app.request(`/api/datasets/${ds.slug}/versions`, {
      method: 'POST',
      headers: { Cookie: alice.cookie },
      body: artifactForm({ version_tag: 'v1.0.0' }, 'truth.csv', truthCsv, 'text/csv'),
    })
    const versionId = ((await verRes.json()) as any).data.version.id

    const descBenchRes = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'DESC Accuracy Board',
        slug: 'desc-accuracy-board',
        task_type: 'classification',
        metric_name: 'accuracy',
        dataset_id: ds.id,
        dataset_version_id: versionId,
      }),
    })
    expect(descBenchRes.status).toBe(201)

    // Bob submits 0.75 first, then 1.0; Alice submits 1.0 earlier than Bob's 1.0?
    // Let's submit Bob=0.75, Alice=1.0, Bob=1.0, Carol=0.5, and set explicit timestamps to test tie-breaking
    const bobFirst = await app.request('/api/benchmarks/desc-accuracy-board/submissions', {
      method: 'POST',
      headers: { Cookie: bob.cookie },
      body: artifactForm(
        { title: 'Bob 75%' },
        'pred.csv',
        'id,prediction\n1,a\n2,b\n3,a\n4,a\n',
        'text/csv'
      ),
    })
    const bobBest = await app.request('/api/benchmarks/desc-accuracy-board/submissions', {
      method: 'POST',
      headers: { Cookie: bob.cookie },
      body: artifactForm(
        { title: 'Bob 100%' },
        'pred.csv',
        'id,prediction\n1,a\n2,b\n3,a\n4,b\n',
        'text/csv'
      ),
    })
    const aliceBest = await app.request('/api/benchmarks/desc-accuracy-board/submissions', {
      method: 'POST',
      headers: { Cookie: alice.cookie },
      body: artifactForm(
        { title: 'Alice 100%' },
        'pred.csv',
        'id,prediction\n1,a\n2,b\n3,a\n4,b\n',
        'text/csv'
      ),
    })
    const carolSub = await app.request('/api/benchmarks/desc-accuracy-board/submissions', {
      method: 'POST',
      headers: { Cookie: carol.cookie },
      body: artifactForm(
        { title: 'Carol 50%' },
        'pred.csv',
        'id,prediction\n1,a\n2,a\n3,a\n4,a\n',
        'text/csv'
      ),
    })
    expect(bobFirst.status).toBe(201)
    expect(bobBest.status).toBe(201)
    expect(aliceBest.status).toBe(201)
    expect(carolSub.status).toBe(201)

    // Ensure Alice's 1.0 has an earlier created_at than Bob's 1.0 for deterministic tie-break
    const bobBestId = ((await bobBest.json()) as any).data.submission.id
    const aliceBestId = ((await aliceBest.json()) as any).data.submission.id
    database.run('UPDATE benchmark_submissions SET created_at = ? WHERE id = ?', [
      '2026-12-16T01:00:00.000Z',
      aliceBestId,
    ])
    database.run('UPDATE benchmark_submissions SET created_at = ? WHERE id = ?', [
      '2026-12-16T02:00:00.000Z',
      bobBestId,
    ])

    const descLbRes = await app.request('/api/benchmarks/desc-accuracy-board/leaderboard')
    expect(descLbRes.status).toBe(200)
    const descLbBody = (await descLbRes.json()) as any
    expect(descLbBody.ok).toBe(true)
    expect(descLbBody.data.benchmark.metric_direction).toBe('desc')
    expect(descLbBody.data.total).toBe(3)
    expect(descLbBody.data.items.map((item: any) => item.user.id)).toEqual([
      alice.userId,
      bob.userId,
      carol.userId,
    ])
    expect(descLbBody.data.items.map((item: any) => item.score)).toEqual([1, 1, 0.5])
    expect(descLbBody.data.items[0].rank).toBe(1)
    expect(descLbBody.data.items[0].sha256).toHaveLength(64)
    expect(descLbBody.data.items[0].user.email).toBeUndefined()
    expect(descLbBody.data.items[0].user.password_hash).toBeUndefined()

    // 2. ASC benchmark (gate_count)
    const ascBenchRes = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'ASC Gate Count Board',
        slug: 'asc-gate-board',
        task_type: 'qasm',
        metric_name: 'gate_count',
      }),
    })
    expect(ascBenchRes.status).toBe(201)

    // Carol submits 1 two-qubit gate, Bob submits 2 two-qubit gates (then 3, worse)
    const carolQasm = await app.request('/api/benchmarks/asc-gate-board/submissions', {
      method: 'POST',
      headers: { Cookie: carol.cookie },
      body: artifactForm(
        { title: 'Carol 1-CX' },
        'c.qasm',
        'OPENQASM 2.0;\nqreg q[2];\nh q[0];\ncx q[0],q[1];\n',
        'text/plain'
      ),
    })
    const bobQasm2 = await app.request('/api/benchmarks/asc-gate-board/submissions', {
      method: 'POST',
      headers: { Cookie: bob.cookie },
      body: artifactForm(
        { title: 'Bob 2-CX' },
        'b2.qasm',
        'OPENQASM 2.0;\nqreg q[2];\ncx q[0],q[1];\ncx q[1],q[0];\n',
        'text/plain'
      ),
    })
    const bobQasm3 = await app.request('/api/benchmarks/asc-gate-board/submissions', {
      method: 'POST',
      headers: { Cookie: bob.cookie },
      body: artifactForm(
        { title: 'Bob 3-CX' },
        'b3.qasm',
        'OPENQASM 2.0;\nqreg q[2];\ncx q[0],q[1];\ncx q[1],q[0];\ncx q[0],q[1];\n',
        'text/plain'
      ),
    })
    expect(carolQasm.status).toBe(201)
    expect(bobQasm2.status).toBe(201)
    expect(bobQasm3.status).toBe(201)

    const ascLbRes = await app.request('/api/benchmarks/asc-gate-board/leaderboard')
    expect(ascLbRes.status).toBe(200)
    const ascLbBody = (await ascLbRes.json()) as any
    expect(ascLbBody.data.benchmark.metric_direction).toBe('asc')
    expect(ascLbBody.data.items.map((item: any) => item.user.id)).toEqual([
      carol.userId,
      bob.userId,
    ])
    expect(ascLbBody.data.items.map((item: any) => item.score)).toEqual([1, 2])

    // 3. Global researcher leaderboard
    const globalRes = await app.request('/api/leaderboards/researchers')
    expect(globalRes.status).toBe(200)
    const globalBody = (await globalRes.json()) as any
    expect(globalBody.ok).toBe(true)
    expect(globalBody.data.items.length).toBeGreaterThanOrEqual(3)
    const serialized = JSON.stringify(globalBody)
    expect(serialized).not.toContain('password_hash')
    expect(serialized).not.toContain('@siamquantum.test')

    const aliceGlobal = globalBody.data.items.find((r: any) => r.user.id === alice.userId)
    expect(aliceGlobal.dataset_count).toBeGreaterThanOrEqual(1)
    expect(aliceGlobal.first_place_count).toBeGreaterThanOrEqual(1)
    expect(aliceGlobal.points).toBeGreaterThanOrEqual(110)
  })

  it('enforces competition rules, submission limits (#26), public researcher profiles (#7), and admin moderation (#8)', async () => {
    const admin = await registerUser('comp-admin')
    database.run("UPDATE local_users SET role = 'admin' WHERE id = ?", [admin.userId])
    const alice = await registerUser('comp-alice')
    const bob = await registerUser('comp-bob')

    const dsRes = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({ title: 'Competition Ground Truth', domain: 'quantum-ml' }),
    })
    const ds = ((await dsRes.json()) as any).data.dataset
    const verRes = await app.request(`/api/datasets/${ds.slug}/versions`, {
      method: 'POST',
      headers: { Cookie: alice.cookie },
      body: artifactForm({ version_tag: 'v1.0.0' }, 'truth.csv', 'id,target\n1,a\n2,b\n', 'text/csv'),
    })
    const versionId = ((await verRes.json()) as any).data.version.id

    // #26 Competition with rules_text and submission_limit_per_user = 1
    const bmRes = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Rules Limited Challenge',
        slug: 'rules-limited-challenge',
        task_type: 'classification',
        metric_name: 'accuracy',
        dataset_id: ds.id,
        dataset_version_id: versionId,
        rules_text: 'One submission per researcher. No external leaks.',
        submission_limit_per_user: 1,
      }),
    })
    expect(bmRes.status).toBe(201)
    const bmBody = (await bmRes.json()) as any
    expect(bmBody.data.benchmark.rules_text).toBe('One submission per researcher. No external leaks.')
    expect(bmBody.data.benchmark.submission_limit_per_user).toBe(1)

    const sub1 = await app.request('/api/benchmarks/rules-limited-challenge/submissions', {
      method: 'POST',
      headers: { Cookie: bob.cookie },
      body: artifactForm({ title: 'Bob First' }, 'p.csv', 'id,prediction\n1,a\n2,b\n', 'text/csv'),
    })
    expect(sub1.status).toBe(201)
    const sub1Id = ((await sub1.json()) as any).data.submission.id

    const sub2 = await app.request('/api/benchmarks/rules-limited-challenge/submissions', {
      method: 'POST',
      headers: { Cookie: bob.cookie },
      body: artifactForm({ title: 'Bob Over Limit' }, 'p.csv', 'id,prediction\n1,a\n2,b\n', 'text/csv'),
    })
    expect(sub2.status).toBe(409)
    expect(((await sub2.json()) as any).error.code).toBe('benchmark_submission_limit_exceeded')

    // #7 Public researcher profile (no email/password_hash leaked)
    const profileRes = await app.request(`/api/researchers/${bob.userId}`)
    expect(profileRes.status).toBe(200)
    const profileText = await profileRes.text()
    expect(profileText).not.toContain('password_hash')
    expect(profileText).not.toContain('@siamquantum.test')
    const profileBody = JSON.parse(profileText)
    expect(profileBody.data.leaderboard_placements.length).toBe(1)

    // #8 Admin moderation: non-admin 403, admin moderates dataset/benchmark/submission + audit log
    const nonAdminMod = await app.request('/api/admin/datasets', { headers: { Cookie: alice.cookie } })
    expect(nonAdminMod.status).toBe(403)

    const hideDs = await app.request(`/api/admin/datasets/${ds.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ moderation_status: 'hidden' }),
    })
    expect(hideDs.status).toBe(200)
    expect((await app.request(`/api/datasets/${ds.slug}`)).status).toBe(404)

    const approveDs = await app.request(`/api/admin/datasets/${ds.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ moderation_status: 'approved', visibility: 'public' }),
    })
    expect(approveDs.status).toBe(200)
    expect((await app.request(`/api/datasets/${ds.slug}`)).status).toBe(200)

    const disqSub = await app.request(`/api/admin/benchmark-submissions/${sub1Id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ status: 'disqualified', error_text: 'Flagged in QA' }),
    })
    expect(disqSub.status).toBe(200)

    const closeBm = await app.request(`/api/admin/benchmarks/${bmBody.data.benchmark.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ status: 'closed' }),
    })
    expect(closeBm.status).toBe(200)

    const auditRows = database
      .query("SELECT action FROM admin_audit_log WHERE target_type IN ('dataset', 'benchmark', 'benchmark_submission')")
      .all() as Array<{ action: string }>
    expect(auditRows.length).toBeGreaterThanOrEqual(4)
  })

  it('passes #16 E2E smoke loop and #17 security & privacy boundary audit', async () => {
    const admin = await registerUser('e2e-admin')
    database.run("UPDATE local_users SET role = 'admin' WHERE id = ?", [admin.userId])
    const researcher = await registerUser('e2e-researcher')
    const outsider = await registerUser('e2e-outsider')

    // #16 E2E: register -> publish dataset -> upload truth -> create benchmark -> submit -> leaderboard -> download & SHA-256
    const dsCreate = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: researcher.cookie },
      body: JSON.stringify({ title: 'E2E Smoke Corpus', domain: 'quantum-computing', license: 'MIT' }),
    })
    expect(dsCreate.status).toBe(201)
    const ds = ((await dsCreate.json()) as any).data.dataset

    const truthCsv = 'id,target\n1,0.9\n2,0.8\n'
    const expectedSha = createHash('sha256').update(truthCsv).digest('hex')
    const verUpload = await app.request(`/api/datasets/${ds.slug}/versions`, {
      method: 'POST',
      headers: { Cookie: researcher.cookie },
      body: artifactForm({ version_tag: 'v1.0.0' }, 'truth.csv', truthCsv, 'text/csv'),
    })
    expect(verUpload.status).toBe(201)
    const verId = ((await verUpload.json()) as any).data.version.id

    const bmCreate = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'E2E Fidelity Benchmark',
        task_type: 'regression',
        metric_name: 'fidelity',
        dataset_id: ds.id,
        dataset_version_id: verId,
      }),
    })
    expect(bmCreate.status).toBe(201)
    const bm = ((await bmCreate.json()) as any).data.benchmark

    const sub = await app.request(`/api/benchmarks/${bm.slug}/submissions`, {
      method: 'POST',
      headers: { Cookie: outsider.cookie },
      body: artifactForm({ title: 'Outsider Pred' }, 'pred.csv', 'id,prediction\n1,0.9\n2,0.8\n', 'text/csv'),
    })
    expect(sub.status).toBe(201)
    expect(((await sub.json()) as any).data.submission.score).toBe(1)

    const lb = await app.request(`/api/benchmarks/${bm.slug}/leaderboard`)
    expect(lb.status).toBe(200)
    const lbText = await lb.text()
    expect(lbText).not.toContain('password_hash')
    expect(lbText).not.toContain('@siamquantum.test')
    expect(lbText).not.toContain('storage_key')

    const dl = await app.request(`/api/datasets/${ds.slug}/versions/v1.0.0/download`)
    expect(dl.status).toBe(200)
    expect(dl.headers.get('x-checksum-sha256')).toBe(expectedSha)
    expect(createHash('sha256').update(await dl.text()).digest('hex')).toBe(expectedSha)

    // #17 Security & privacy checks: path traversal, CORS, HttpOnly/SameSite cookies
    const traversal = await app.request(`/api/datasets/${ds.slug}/versions/..%2F..%2Fetc%2Fpasswd/download`)
    expect(traversal.status).toBe(404)

    const corsRes = await app.request('/api/datasets', {
      headers: { Origin: 'http://localhost:5173' },
    })
    expect(corsRes.headers.get('access-control-allow-origin')).toBe('http://localhost:5173')
    expect(corsRes.headers.get('access-control-allow-credentials')).toBe('true')

    const loginEmail = `cookie-check-${Date.now()}@siamquantum.test`
    await app.request('/api/auth/local/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: loginEmail, password: 'Password123!', display_name: 'Cookie Check' }),
    })
    const loginRes = await app.request('/api/auth/local/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: loginEmail, password: 'Password123!' }),
    })
    const setCookie = loginRes.headers.get('set-cookie') ?? ''
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie).toContain('SameSite=Lax')
  })

  it('supports Kaggle expansion #20 notebooks, #21 discussions, #22 teams, #23 models, #24 courses, #25 medals & notifications', async () => {
    const admin = await registerUser('exp-admin')
    database.run("UPDATE local_users SET role = 'admin' WHERE id = ?", [admin.userId])
    const alice = await registerUser('exp-alice')
    const bob = await registerUser('exp-bob')

    // Dataset & benchmark for attachments
    const ds = ((await (await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({ title: 'Expansion Dataset' }),
    })).json()) as any).data.dataset
    const ver = ((await (await app.request(`/api/datasets/${ds.slug}/versions`, {
      method: 'POST',
      headers: { Cookie: alice.cookie },
      body: artifactForm({ version_tag: 'v1.0.0' }, 't.csv', 'id,target\n1,a\n', 'text/csv'),
    })).json()) as any).data.version
    const bm = ((await (await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Expansion Bench',
        task_type: 'classification',
        metric_name: 'accuracy',
        dataset_id: ds.id,
        dataset_version_id: ver.id,
      }),
    })).json()) as any).data.benchmark

    // #20 Notebooks (public/private visibility, queued outside Hono)
    const nbPub = await app.request('/api/notebooks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({
        title: 'Quantum Circuit Analysis',
        dataset_id: ds.id,
        dataset_version_id: ver.id,
        benchmark_id: bm.id,
        code_content: 'print("hello quantum")',
        visibility: 'public',
      }),
    })
    expect(nbPub.status).toBe(201)
    const nbPriv = await app.request('/api/notebooks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({ title: 'Private Notes', visibility: 'private' }),
    })
    expect(nbPriv.status).toBe(201)
    const privSlug = ((await nbPriv.json()) as any).data.notebook.slug
    expect((await app.request(`/api/notebooks/${privSlug}`, { headers: { Cookie: bob.cookie } })).status).toBe(404)
    const queueRes = await app.request(`/api/notebooks/${((await nbPub.json()) as any).data.notebook.slug}/queue`, {
      method: 'POST',
      headers: { Cookie: alice.cookie },
    })
    expect(queueRes.status).toBe(200)
    expect(((await queueRes.json()) as any).data.notebook.execution_status).toBe('queued')

    // #21 Discussions (thread, reply, author edit, admin moderate -> audit log)
    const threadRes = await app.request('/api/discussions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({ target_type: 'dataset', target_id: ds.id, title: 'Qubit Noise?', body: 'How was noise calibrated?' }),
    })
    expect(threadRes.status).toBe(201)
    const threadId = ((await threadRes.json()) as any).data.thread.id
    const replyRes = await app.request(`/api/discussions/${threadId}/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bob.cookie },
      body: JSON.stringify({ body: 'Calibrated on IBMQ.' }),
    })
    expect(replyRes.status).toBe(201)
    expect((await app.request(`/api/discussions?target_type=dataset&target_id=${ds.id}`)).status).toBe(200)
    const modThread = await app.request(`/api/admin/discussions/${threadId}/moderate`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ status: 'hidden' }),
    })
    expect(modThread.status).toBe(200)

    // #22 Teams (create, invite, accept, team submission, team leaderboard)
    const teamRes = await app.request('/api/teams', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({ name: 'Bangkok Qubits' }),
    })
    expect(teamRes.status).toBe(201)
    const teamId = ((await teamRes.json()) as any).data.team.id
    expect((await app.request(`/api/teams/${teamId}/invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({ user_id: bob.userId }),
    })).status).toBe(201)
    expect((await app.request(`/api/teams/${teamId}/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bob.cookie },
      body: JSON.stringify({ action: 'accept' }),
    })).status).toBe(200)
    const teamSub = await app.request(`/api/benchmarks/${bm.slug}/submissions`, {
      method: 'POST',
      headers: { Cookie: bob.cookie },
      body: artifactForm({ title: 'Team Entry', team_id: String(teamId) }, 'p.csv', 'id,prediction\n1,a\n', 'text/csv'),
    })
    expect(teamSub.status).toBe(201)
    const teamLb = ((await (await app.request(`/api/benchmarks/${bm.slug}/leaderboard`)).json()) as any)
    expect(teamLb.data.items[0].team.name).toBe('Bangkok Qubits')

    // #23 Models catalog
    const modelRes = await app.request('/api/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({ title: 'Qiskit Transpiler v1', framework: 'qiskit' }),
    })
    expect(modelRes.status).toBe(201)
    const modelSlug = ((await modelRes.json()) as any).data.model.slug
    const modelVer = await app.request(`/api/models/${modelSlug}/versions`, {
      method: 'POST',
      headers: { Cookie: alice.cookie },
      body: artifactForm({ version_tag: 'v1.0.0' }, 'weights.json', '{"weights":[1,2]}', 'application/json'),
    })
    expect(modelVer.status).toBe(201)
    const modelDl = await app.request(`/api/models/${modelSlug}/versions/v1.0.0/download`)
    expect(modelDl.status).toBe(200)
    expect(modelDl.headers.get('x-checksum-sha256')).toHaveLength(64)

    // #24 Courses
    const courseRes = await app.request('/api/courses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Intro to Quantum ML',
        status: 'published',
        lessons: [{ title: 'Lesson 1', content_md: '# Welcome', dataset_id: ds.id, benchmark_id: bm.id }],
      }),
    })
    expect(courseRes.status).toBe(201)
    const courseBody = (await courseRes.json()) as any
    const lessonId = courseBody.data.lessons[0].id
    const completeRes = await app.request(`/api/courses/${courseBody.data.course.slug}/lessons/${lessonId}/complete`, {
      method: 'POST',
      headers: { Cookie: bob.cookie },
    })
    expect(completeRes.status).toBe(200)

    // #25 Medals, rankings & notifications
    const medalSync = await app.request('/api/admin/medals/sync', {
      method: 'POST',
      headers: { Cookie: admin.cookie },
    })
    expect(medalSync.status).toBe(200)
    const rankings = await app.request('/api/rankings/users')
    expect(rankings.status).toBe(200)
    const rankText = await rankings.text()
    expect(rankText).not.toContain('password_hash')
    expect(rankText).not.toContain('@siamquantum.test')

    const aliceNotifs = ((await (await app.request('/api/notifications', { headers: { Cookie: alice.cookie } })).json()) as any).data.items
    expect(aliceNotifs.some((n: any) => n.kind === 'discussion_reply')).toBe(true)
    const bobNotifs = ((await (await app.request('/api/notifications', { headers: { Cookie: bob.cookie } })).json()) as any).data.items
    expect(bobNotifs.some((n: any) => n.kind === 'team_invite')).toBe(true)
    expect(bobNotifs.some((n: any) => n.kind === 'medal_awarded')).toBe(true)
  })

  it('enforces #26 competition join/deadlines/limits, #21 edit own post + audit log, #9 Option B moderation, and /api/stats/platform', async () => {
    const admin = await registerUser('comp-admin')
    database.run("UPDATE local_users SET role = 'admin' WHERE id = ?", [admin.userId])
    const alice = await registerUser('comp-alice')
    const bob = await registerUser('comp-bob')

    // #9 Option B: dataset defaults to approved, admin hide/reject excludes from public endpoints and logs audit
    const dsCreateRes = await app.request('/api/datasets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({ title: 'Moderation Target Set', domain: 'quantum-ml' }),
    })
    expect(dsCreateRes.status).toBe(201)
    const dsBody = (await dsCreateRes.json()) as any
    expect(dsBody.data.dataset.moderation_status).toBe('approved')
    const dsId = dsBody.data.dataset.id
    const dsSlug = dsBody.data.dataset.slug

    const dsHideRes = await app.request(`/api/admin/datasets/${dsId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ moderation_status: 'hidden' }),
    })
    expect(dsHideRes.status).toBe(200)

    const guestHiddenList = ((await (await app.request('/api/datasets')).json()) as any).data.items
    expect(guestHiddenList.some((d: any) => d.id === dsId)).toBe(false)
    expect((await app.request(`/api/datasets/${dsSlug}`)).status).toBe(404)

    const dsRejectRes = await app.request(`/api/admin/datasets/${dsId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ moderation_status: 'rejected' }),
    })
    expect(dsRejectRes.status).toBe(200)
    expect((await app.request(`/api/datasets/${dsSlug}`)).status).toBe(404)

    const dsAudit = database
      .query("SELECT action, target_type, target_id FROM admin_audit_log WHERE target_type = 'dataset' AND target_id = ?")
      .all(String(dsId)) as Array<{ action: string }>
    expect(dsAudit.length).toBeGreaterThanOrEqual(2)
    expect(dsAudit[0]?.action).toBe('dataset_moderated')

    // Re-approve dataset for stats & benchmark linking
    await app.request(`/api/admin/datasets/${dsId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ moderation_status: 'approved' }),
    })

    // #21: author edits own post (edited_at set), non-author gets 403, admin hide logs to admin_audit_log
    const threadRes = await app.request('/api/discussions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({ target_type: 'dataset', target_id: dsId, title: 'Initial Title', body: 'Initial Body' }),
    })
    expect(threadRes.status).toBe(201)
    const threadId = ((await threadRes.json()) as any).data.thread.id

    const nonAuthorEdit = await app.request(`/api/discussions/${threadId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: bob.cookie },
      body: JSON.stringify({ title: 'Hijack', body: 'Nope' }),
    })
    expect(nonAuthorEdit.status).toBe(403)

    const authorEdit = await app.request(`/api/discussions/${threadId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({ title: 'Edited Title', body: 'Edited Body' }),
    })
    expect(authorEdit.status).toBe(200)
    const editedThread = ((await authorEdit.json()) as any).data.thread
    expect(editedThread.title).toBe('Edited Title')
    expect(editedThread.edited_at).toBeTruthy()

    const adminHideThread = await app.request(`/api/admin/discussions/${threadId}/moderate`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({ status: 'hidden' }),
    })
    expect(adminHideThread.status).toBe(200)
    const discAudit = database
      .query("SELECT action FROM admin_audit_log WHERE target_type = 'discussion' AND target_id = ?")
      .get(String(threadId)) as { action: string } | null
    expect(discAudit?.action).toBe('discussion_moderated')

    // Create an active discussion, notebook, and course so /api/stats/platform reflects live counts
    await app.request('/api/discussions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: alice.cookie },
      body: JSON.stringify({ target_type: 'dataset', target_id: dsId, title: 'Active Thread', body: 'Visible' }),
    })

    // #26 Competition join, idempotency, deadline & submission limits
    const futureEnd = new Date(Date.now() + 86_400_000).toISOString()
    const compRes = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'QASM Challenge 2026',
        slug: 'qasm-challenge-2026',
        task_type: 'qasm',
        metric_name: 'gate_count',
        ends_at: futureEnd,
        rules_text: 'Keep 2-qubit gate count minimal.',
        submission_limit_per_user: 1,
        submission_limit_per_team: 1,
      }),
    })
    expect(compRes.status).toBe(201)

    const guestJoin = await app.request('/api/benchmarks/qasm-challenge-2026/join', { method: 'POST' })
    expect(guestJoin.status).toBe(401)

    const aliceJoin1 = await app.request('/api/benchmarks/qasm-challenge-2026/join', {
      method: 'POST',
      headers: { Cookie: alice.cookie },
    })
    expect(aliceJoin1.status).toBe(201)
    const join1Body = (await aliceJoin1.json()) as any
    expect(join1Body.data.joined).toBe(true)
    expect(join1Body.data.participant_count).toBe(1)

    // Idempotent second join
    const aliceJoin2 = await app.request('/api/benchmarks/qasm-challenge-2026/join', {
      method: 'POST',
      headers: { Cookie: alice.cookie },
    })
    expect(aliceJoin2.status).toBe(200)
    const join2Body = (await aliceJoin2.json()) as any
    expect(join2Body.data.joined).toBe(true)
    expect(join2Body.data.already_joined).toBe(true)
    expect(join2Body.data.participant_count).toBe(1)

    const detailAlice = ((await (await app.request('/api/benchmarks/qasm-challenge-2026', {
      headers: { Cookie: alice.cookie },
    })).json()) as any).data.benchmark
    expect(detailAlice.joined).toBe(true)
    expect(detailAlice.participant_count).toBe(1)

    const detailGuest = ((await (await app.request('/api/benchmarks/qasm-challenge-2026')).json()) as any).data.benchmark
    expect(detailGuest.joined).toBe(false)
    expect(detailGuest.participant_count).toBe(1)

    const qasmBody = 'OPENQASM 2.0;\ninclude "qelib1.inc";\nqreg q[2];\nh q[0];\ncx q[0],q[1];\n'
    const firstSub = await app.request('/api/benchmarks/qasm-challenge-2026/submissions', {
      method: 'POST',
      headers: { Cookie: alice.cookie },
      body: artifactForm({ title: 'First Attempt' }, 'circ.qasm', qasmBody, 'text/plain'),
    })
    expect(firstSub.status).toBe(201)

    // User submission limit exceeded (limit = 1)
    const secondSub = await app.request('/api/benchmarks/qasm-challenge-2026/submissions', {
      method: 'POST',
      headers: { Cookie: alice.cookie },
      body: artifactForm({ title: 'Second Attempt' }, 'circ.qasm', qasmBody, 'text/plain'),
    })
    expect(secondSub.status).toBe(409)
    expect(((await secondSub.json()) as any).error.code).toBe('benchmark_submission_limit_exceeded')

    // Expired competition deadline
    const pastEnd = new Date(Date.now() - 86_400_000).toISOString()
    const expiredRes = await app.request('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
      body: JSON.stringify({
        title: 'Expired Challenge',
        slug: 'expired-challenge',
        task_type: 'qasm',
        metric_name: 'gate_count',
        ends_at: pastEnd,
      }),
    })
    expect(expiredRes.status).toBe(201)

    const expiredSub = await app.request('/api/benchmarks/expired-challenge/submissions', {
      method: 'POST',
      headers: { Cookie: bob.cookie },
      body: artifactForm({ title: 'Late Attempt' }, 'circ.qasm', qasmBody, 'text/plain'),
    })
    expect(expiredSub.status).toBe(409)
    expect(((await expiredSub.json()) as any).error.code).toBe('benchmark_ended')

    // Home live stats endpoint
    const statsRes = await app.request('/api/stats/platform')
    expect(statsRes.status).toBe(200)
    const statsBody = (await statsRes.json()) as any
    expect(statsBody.ok).toBe(true)
    expect(Number.isInteger(statsBody.data.datasets)).toBe(true)
    expect(statsBody.data.datasets).toBeGreaterThanOrEqual(1)
    expect(statsBody.data.competitions).toBeGreaterThanOrEqual(2)
    expect(statsBody.data.discussions).toBeGreaterThanOrEqual(1)
  })
})

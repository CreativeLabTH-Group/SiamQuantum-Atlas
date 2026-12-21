import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { Database } from 'bun:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { app } from '../app'
import { setLocalSqlExecutor } from '../db/client'
import { createBunSqliteExecutor, ensureSqliteSchema } from '../db/sqlite'
import { isAllowedModelArtifact } from '../lib/artifacts'
import { resetRateLimitsForTest } from '../lib/rateLimit'

const database = new Database(':memory:')
let storageRoot = ''
let seq = 0

beforeAll(() => {
  storageRoot = mkdtempSync(join(tmpdir(), 'sq-security-hardening-'))
  process.env.STORAGE_LOCAL_PATH = storageRoot
  ensureSqliteSchema(database)
  setLocalSqlExecutor(createBunSqliteExecutor(database))
})

beforeEach(() => {
  resetRateLimitsForTest()
})

afterAll(() => {
  setLocalSqlExecutor(undefined)
  database.close()
  rmSync(storageRoot, { recursive: true, force: true })
  delete process.env.STORAGE_LOCAL_PATH
})

async function registerUser(prefix: string, makeAdmin = false) {
  seq += 1
  const res = await app.request('/api/auth/local/register', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': `10.60.${Math.floor(seq / 250)}.${(seq % 250) + 1}`,
    },
    body: JSON.stringify({
      email: `${prefix}-${Date.now()}-${seq}@example.com`,
      password: 'testpass123',
      display_name: prefix,
    }),
  })
  expect(res.status).toBe(201)
  const body = (await res.json()) as any
  const userId = body.data.user.id as string
  if (makeAdmin) database.run("UPDATE local_users SET role = 'admin' WHERE id = ?", [userId])
  return { cookie: res.headers.get('set-cookie')!.split(';')[0]!, userId }
}

function authJson(cookie: string, method: string, body?: unknown) {
  return {
    method,
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }
}

function versionForm(file: File, tag = 'v1.0.0') {
  const form = new FormData()
  form.set('version_tag', tag)
  form.set('file', file)
  return form
}

describe('model artifact extension allowlist', () => {
  it('allows supported model artifact extensions including .tar.gz', () => {
    const allowed = [
      'model.safetensors',
      'model.onnx',
      'model.pt',
      'model.pth',
      'model.bin',
      'model.gguf',
      'model.h5',
      'model.keras',
      'model.pkl',
      'model.joblib',
      'model.qpy',
      'circuit.qasm',
      'config.json',
      'arrays.npz',
      'array.npy',
      'graph.pb',
      'model.tflite',
      'bundle.zip',
      'archive.tar.gz',
      'MODEL.SAFETENSORS',
    ]
    for (const name of allowed) {
      expect(isAllowedModelArtifact(name)).toBe(true)
    }
  })

  it('rejects disallowed model artifact extensions', () => {
    const rejected = ['page.html', 'icon.svg', 'malware.exe', 'script.sh', 'notes.txt', 'payload.tar', 'no-extension']
    for (const name of rejected) {
      expect(isAllowedModelArtifact(name)).toBe(false)
    }
  })
})

describe('private resource write disclosure', () => {
  it('returns 404 for non-owner writes to a private model and preserves owner/admin access', async () => {
    const owner = await registerUser('model-owner')
    const other = await registerUser('model-other')
    const admin = await registerUser('model-admin', true)
    const slug = 'private-model-write'
    const created = await app.request(
      '/api/models',
      authJson(owner.cookie, 'POST', { title: 'Private Model', slug, visibility: 'private' })
    )
    expect(created.status).toBe(201)

    const otherPatch = await app.request('/api/models/' + slug, authJson(other.cookie, 'PATCH', { title: 'Hijack' }))
    expect(otherPatch.status).toBe(404)
    expect(((await otherPatch.json()) as any).error.code).toBe('model_not_found')

    const otherDelete = await app.request('/api/models/' + slug, authJson(other.cookie, 'DELETE'))
    expect(otherDelete.status).toBe(404)
    expect(((await otherDelete.json()) as any).error.code).toBe('model_not_found')

    const otherScoped = await app.request(
      `/api/models/${slug}?owner=${owner.userId}`,
      authJson(other.cookie, 'PATCH', { title: 'Hijack' })
    )
    expect(otherScoped.status).toBe(404)
    expect(((await otherScoped.json()) as any).error.code).toBe('model_not_found')

    const otherVersion = await app.request(`/api/models/${slug}/versions`, {
      method: 'POST',
      headers: { Cookie: other.cookie },
      body: versionForm(new File(['weights'], 'model.safetensors')),
    })
    expect(otherVersion.status).toBe(404)
    expect(((await otherVersion.json()) as any).error.code).toBe('model_not_found')

    const otherScopedVersion = await app.request(`/api/models/${slug}/versions?owner=${owner.userId}`, {
      method: 'POST',
      headers: { Cookie: other.cookie },
      body: versionForm(new File(['weights'], 'model.safetensors')),
    })
    expect(otherScopedVersion.status).toBe(404)
    expect(((await otherScopedVersion.json()) as any).error.code).toBe('model_not_found')

    const ownerPatch = await app.request(`/api/models/${slug}`, authJson(owner.cookie, 'PATCH', { title: 'Own Model' }))
    expect(ownerPatch.status).toBe(200)

    const ownerVersion = await app.request(`/api/models/${slug}/versions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: versionForm(new File(['weights'], 'model.safetensors'), 'v1.0.0'),
    })
    expect(ownerVersion.status).toBe(201)

    const ownerScopedVersion = await app.request(`/api/models/${slug}/versions?owner=${owner.userId}`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: versionForm(new File(['weights'], 'model.safetensors'), 'v1.0.1'),
    })
    expect(ownerScopedVersion.status).toBe(201)

    const adminPatch = await app.request(`/api/models/${slug}`, authJson(admin.cookie, 'PATCH', { title: 'Admin Updated' }))
    expect(adminPatch.status).toBe(200)
  })

  it('returns 404 for non-owner writes to an unapproved public model', async () => {
    const owner = await registerUser('model-pending-owner')
    const other = await registerUser('model-pending-other')
    const slug = 'pending-model-write'
    const created = await app.request('/api/models', authJson(owner.cookie, 'POST', { title: 'Pending Model', slug }))
    expect(created.status).toBe(201)
    const modelId = ((await created.json()) as any).data.model.id as number
    database.run("UPDATE models SET moderation_status = 'pending' WHERE id = ?", [modelId])

    const res = await app.request(`/api/models/${slug}`, authJson(other.cookie, 'PATCH', { title: 'Hidden' }))
    expect(res.status).toBe(404)
    expect(((await res.json()) as any).error.code).toBe('model_not_found')
  })

  it('returns 403 for non-owner writes to a public approved model', async () => {
    const owner = await registerUser('model-public-owner')
    const other = await registerUser('model-public-other')
    const slug = 'public-model-write'
    const created = await app.request('/api/models', authJson(owner.cookie, 'POST', { title: 'Public Model', slug }))
    expect(created.status).toBe(201)

    const patchRes = await app.request(`/api/models/${slug}`, authJson(other.cookie, 'PATCH', { title: 'Nope' }))
    expect(patchRes.status).toBe(403)
    expect(((await patchRes.json()) as any).error.code).toBe('model_forbidden')

    const deleteRes = await app.request(`/api/models/${slug}`, authJson(other.cookie, 'DELETE'))
    expect(deleteRes.status).toBe(403)
    expect(((await deleteRes.json()) as any).error.code).toBe('model_forbidden')

    const versionRes = await app.request(`/api/models/${slug}/versions`, {
      method: 'POST',
      headers: { Cookie: other.cookie },
      body: versionForm(new File(['weights'], 'model.safetensors')),
    })
    expect(versionRes.status).toBe(403)
    expect(((await versionRes.json()) as any).error.code).toBe('model_forbidden')
  })

  it('returns 404 for non-owner writes to a private dataset and preserves owner/admin access', async () => {
    const owner = await registerUser('dataset-owner')
    const other = await registerUser('dataset-other')
    const admin = await registerUser('dataset-admin', true)
    const slug = 'private-dataset-write'
    const created = await app.request(
      '/api/datasets',
      authJson(owner.cookie, 'POST', { title: 'Private Dataset', slug, visibility: 'private' })
    )
    expect(created.status).toBe(201)

    const otherPatch = await app.request(`/api/datasets/${slug}`, authJson(other.cookie, 'PATCH', { title: 'Hijack' }))
    expect(otherPatch.status).toBe(404)
    expect(((await otherPatch.json()) as any).error.code).toBe('dataset_not_found')

    const otherDelete = await app.request(`/api/datasets/${slug}`, authJson(other.cookie, 'DELETE'))
    expect(otherDelete.status).toBe(404)
    expect(((await otherDelete.json()) as any).error.code).toBe('dataset_not_found')

    const otherScoped = await app.request(
      `/api/datasets/${slug}?owner=${owner.userId}`,
      authJson(other.cookie, 'PATCH', { title: 'Hijack' })
    )
    expect(otherScoped.status).toBe(404)
    expect(((await otherScoped.json()) as any).error.code).toBe('dataset_not_found')

    const otherVersion = await app.request(`/api/datasets/${slug}/versions`, {
      method: 'POST',
      headers: { Cookie: other.cookie },
      body: versionForm(new File(['a,b\n1,2\n'], 'data.csv', { type: 'text/csv' })),
    })
    expect(otherVersion.status).toBe(404)
    expect(((await otherVersion.json()) as any).error.code).toBe('dataset_not_found')

    const ownerPatch = await app.request(`/api/datasets/${slug}`, authJson(owner.cookie, 'PATCH', { title: 'Own Dataset' }))
    expect(ownerPatch.status).toBe(200)

    const ownerVersion = await app.request(`/api/datasets/${slug}/versions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: versionForm(new File(['a,b\n1,2\n'], 'data.csv', { type: 'text/csv' })),
    })
    expect(ownerVersion.status).toBe(201)

    const adminPatch = await app.request(`/api/datasets/${slug}`, authJson(admin.cookie, 'PATCH', { title: 'Admin Updated' }))
    expect(adminPatch.status).toBe(200)
  })

  it('returns 404 for non-owner writes to an unapproved public dataset', async () => {
    const owner = await registerUser('dataset-pending-owner')
    const other = await registerUser('dataset-pending-other')
    const slug = 'pending-dataset-write'
    const created = await app.request('/api/datasets', authJson(owner.cookie, 'POST', { title: 'Pending Dataset', slug }))
    expect(created.status).toBe(201)
    const datasetId = ((await created.json()) as any).data.dataset.id as number
    database.run("UPDATE datasets SET moderation_status = 'pending' WHERE id = ?", [datasetId])

    const res = await app.request(`/api/datasets/${slug}`, authJson(other.cookie, 'PATCH', { title: 'Hidden' }))
    expect(res.status).toBe(404)
    expect(((await res.json()) as any).error.code).toBe('dataset_not_found')
  })

  it('returns 403 for non-owner writes to a public approved dataset', async () => {
    const owner = await registerUser('dataset-public-owner')
    const other = await registerUser('dataset-public-other')
    const slug = 'public-dataset-write'
    const created = await app.request('/api/datasets', authJson(owner.cookie, 'POST', { title: 'Public Dataset', slug }))
    expect(created.status).toBe(201)

    const patchRes = await app.request(`/api/datasets/${slug}`, authJson(other.cookie, 'PATCH', { title: 'Nope' }))
    expect(patchRes.status).toBe(403)
    expect(((await patchRes.json()) as any).error.code).toBe('dataset_forbidden')

    const deleteRes = await app.request(`/api/datasets/${slug}`, authJson(other.cookie, 'DELETE'))
    expect(deleteRes.status).toBe(403)
    expect(((await deleteRes.json()) as any).error.code).toBe('dataset_forbidden')

    const versionRes = await app.request(`/api/datasets/${slug}/versions`, {
      method: 'POST',
      headers: { Cookie: other.cookie },
      body: versionForm(new File(['a,b\n1,2\n'], 'data.csv', { type: 'text/csv' })),
    })
    expect(versionRes.status).toBe(403)
    expect(((await versionRes.json()) as any).error.code).toBe('dataset_forbidden')
  })

  it('keeps ambiguous slug writes safe for private/public collisions and admins', async () => {
    const privateOwner = await registerUser('dup-private-owner')
    const publicOwner = await registerUser('dup-public-owner')
    const other = await registerUser('dup-other')
    const admin = await registerUser('dup-admin', true)
    const slug = 'dup-dataset-write'

    expect(
      (
        await app.request(
          '/api/datasets',
          authJson(privateOwner.cookie, 'POST', { title: 'Private Dup', slug, visibility: 'private' })
        )
      ).status
    ).toBe(201)
    expect(
      (
        await app.request(
          '/api/datasets',
          authJson(publicOwner.cookie, 'POST', { title: 'Public Dup', slug, visibility: 'public' })
        )
      ).status
    ).toBe(201)

    const otherPatch = await app.request(`/api/datasets/${slug}`, authJson(other.cookie, 'PATCH', { title: 'Nope' }))
    expect(otherPatch.status).toBe(403)
    expect(((await otherPatch.json()) as any).error.code).toBe('dataset_forbidden')

    const adminPatch = await app.request(`/api/datasets/${slug}`, authJson(admin.cookie, 'PATCH', { title: 'Nope' }))
    expect(adminPatch.status).toBe(409)
    expect(((await adminPatch.json()) as any).error.code).toBe('dataset_slug_ambiguous')

    const adminScoped = await app.request(
      `/api/datasets/${slug}?owner=${privateOwner.userId}`,
      authJson(admin.cookie, 'PATCH', { title: 'Admin Scoped' })
    )
    expect(adminScoped.status).toBe(200)
  })
})

describe('model artifact upload validation', () => {
  it('rejects disallowed extensions with 400 and accepts allowed artifacts', async () => {
    const owner = await registerUser('artifact-owner')
    const slug = 'artifact-model'
    const created = await app.request('/api/models', authJson(owner.cookie, 'POST', { title: 'Artifact Model', slug }))
    expect(created.status).toBe(201)
    const modelId = ((await created.json()) as any).data.model.id as number

    for (const name of ['model.html', 'model.svg', 'model.exe', 'model.sh']) {
      const res = await app.request(`/api/models/${slug}/versions`, {
        method: 'POST',
        headers: { Cookie: owner.cookie },
        body: versionForm(new File(['content'], name), 'v1.0.0'),
      })
      expect(res.status).toBe(400)
      expect(((await res.json()) as any).error.code).toBe('model_file_type_invalid')
    }
    expect(database.query('SELECT COUNT(*) AS n FROM model_versions WHERE model_id = ?').get(modelId)).toEqual({ n: 0 })

    const safetensors = await app.request(`/api/models/${slug}/versions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: versionForm(new File(['weights'], 'model.safetensors'), 'v1.0.0'),
    })
    expect(safetensors.status).toBe(201)

    const tarball = await app.request(`/api/models/${slug}/versions`, {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: versionForm(new File(['archive'], 'bundle.tar.gz'), 'v1.0.1'),
    })
    expect(tarball.status).toBe(201)
    expect(database.query('SELECT COUNT(*) AS n FROM model_versions WHERE model_id = ?').get(modelId)).toEqual({ n: 2 })
  })
})

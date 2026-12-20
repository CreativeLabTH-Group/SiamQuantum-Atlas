import { Database } from 'bun:sqlite'
import { describe, expect, it } from 'bun:test'
import { createSql } from '../db/client'
import { createBunSqliteExecutor, ensureSqliteSchema } from '../db/sqlite'
import {
  getBenchmarkRef,
  getCourseRef,
  getDatasetRef,
  getDatasetVersionRef,
  getModelRef,
  getNotebookRef,
} from './refs'

function setupTestDb() {
  const db = new Database(':memory:')
  ensureSqliteSchema(db)
  const sql = createSql(createBunSqliteExecutor(db))
  const now = '2026-12-18T00:00:00.000Z'

  db.run(
    `INSERT INTO local_users (id, email, password_salt, password_hash, display_name, avatar_url, role, created_at, updated_at)
     VALUES (?, ?, 's', 'h', ?, ?, ?, ?, ?)`,
    ['owner-1', 'owner@example.com', 'Owner One', 'https://example.com/a.png', 'user', now, now]
  )
  db.run(
    `INSERT INTO local_users (id, email, password_salt, password_hash, display_name, avatar_url, role, created_at, updated_at)
     VALUES (?, ?, 's', 'h', ?, NULL, ?, ?, ?)`,
    ['other-1', 'other@example.com', 'Other User', 'user', now, now]
  )
  db.run(
    `INSERT INTO local_users (id, email, password_salt, password_hash, display_name, avatar_url, role, created_at, updated_at)
     VALUES (?, ?, 's', 'h', ?, NULL, ?, ?, ?)`,
    ['admin-1', 'admin@example.com', 'Admin User', 'admin', now, now]
  )

  return { db, sql, now }
}

describe('shared entity refs', () => {
  it('resolves public refs with owner metadata and enforces visibility/draft rules', async () => {
    const { db, sql, now } = setupTestDb()

    try {
      db.run(
        `INSERT INTO datasets (id, slug, owner_id, title, visibility, moderation_status, created_at, updated_at)
         VALUES (1, 'pub-ds', 'owner-1', 'Public Dataset', 'public', 'approved', ?, ?),
                (2, 'priv-ds', 'owner-1', 'Private Dataset', 'private', 'approved', ?, ?)`,
        [now, now, now, now]
      )
      db.run(
        `INSERT INTO dataset_versions (id, dataset_id, version_tag, storage_key, file_name, sha256, size_bytes, created_by, created_at)
         VALUES (10, 1, 'v1.0.0', 'k1', 'f1.csv', 'abc', 10, 'owner-1', ?),
                (11, 2, 'v0.1.0', 'k2', 'f2.csv', 'def', 10, 'owner-1', ?)`,
        [now, now]
      )
      db.run(
        `INSERT INTO models (id, slug, owner_id, title, visibility, moderation_status, created_at, updated_at)
         VALUES (1, 'pub-model', 'owner-1', 'Public Model', 'public', 'approved', ?, ?),
                (2, 'priv-model', 'owner-1', 'Private Model', 'private', 'approved', ?, ?)`,
        [now, now, now, now]
      )
      db.run(
        `INSERT INTO notebooks (id, slug, owner_id, title, visibility, moderation_status, created_at, updated_at)
         VALUES (1, 'pub-nb', 'owner-1', 'Public Notebook', 'public', 'approved', ?, ?),
                (2, 'priv-nb', 'owner-1', 'Private Notebook', 'private', 'approved', ?, ?)`,
        [now, now, now, now]
      )
      db.run(
        `INSERT INTO courses (id, slug, owner_id, title, status, created_at, updated_at)
         VALUES (1, 'pub-course', 'owner-1', 'Published Course', 'published', ?, ?),
                (2, 'draft-course', 'owner-1', 'Draft Course', 'draft', ?, ?)`,
        [now, now, now, now]
      )
      db.run(
        `INSERT INTO benchmarks (id, slug, owner_id, title, task_type, metric_name, status, starts_at, ends_at, rules_text, created_at, updated_at)
         VALUES (1, 'std-bm', 'owner-1', 'Standard Benchmark', 'classification', 'accuracy', 'active', NULL, NULL, NULL, ?, ?),
                (2, 'comp-bm', 'owner-1', 'Quantum Challenge', 'classification', 'accuracy', 'active', '2026-01-01', NULL, 'Follow rules', ?, ?),
                (3, 'draft-bm', 'owner-1', 'Draft Benchmark', 'classification', 'accuracy', 'draft', NULL, NULL, NULL, ?, ?)`,
        [now, now, now, now, now, now]
      )

      const owner = { id: 'owner-1', role: 'user' }
      const other = { id: 'other-1', role: 'user' }
      const admin = { id: 'admin-1', role: 'admin' }

      expect(await getDatasetRef(sql, 1)).toEqual({
        id: 1,
        slug: 'pub-ds',
        title: 'Public Dataset',
        kind: 'dataset',
        owner: {
          id: 'owner-1',
          display_name: 'Owner One',
          avatar: 'https://example.com/a.png',
          handle: null,
        },
      })
      expect(await getDatasetRef(sql, 2, null)).toBeNull()
      expect(await getDatasetRef(sql, 2, other)).toBeNull()
      expect((await getDatasetRef(sql, 2, owner))?.slug).toBe('priv-ds')
      expect((await getDatasetRef(sql, 2, admin))?.slug).toBe('priv-ds')

      expect(await getDatasetVersionRef(sql, 10)).toEqual({ id: 10, version: 'v1.0.0' })
      expect(await getDatasetVersionRef(sql, 11, other)).toBeNull()
      expect(await getDatasetVersionRef(sql, 11, owner)).toEqual({ id: 11, version: 'v0.1.0' })

      expect((await getModelRef(sql, 1))?.kind).toBe('model')
      expect(await getModelRef(sql, 2, other)).toBeNull()
      expect((await getModelRef(sql, 2, owner))?.slug).toBe('priv-model')

      expect((await getNotebookRef(sql, 1))?.kind).toBe('notebook')
      expect(await getNotebookRef(sql, 2, other)).toBeNull()
      expect((await getNotebookRef(sql, 2, admin))?.slug).toBe('priv-nb')

      expect((await getCourseRef(sql, 1))?.kind).toBe('course')
      expect(await getCourseRef(sql, 2, other)).toBeNull()
      expect((await getCourseRef(sql, 2, owner))?.slug).toBe('draft-course')

      expect((await getBenchmarkRef(sql, 1))?.kind).toBe('benchmark')
      expect((await getBenchmarkRef(sql, 2))?.kind).toBe('competition')
      expect(await getBenchmarkRef(sql, 3, other)).toBeNull()
      expect((await getBenchmarkRef(sql, 3, owner))?.kind).toBe('benchmark')

      expect(await getDatasetRef(sql, null)).toBeNull()
      expect(await getDatasetRef(sql, 9999)).toBeNull()
    } finally {
      db.close()
    }
  })
})

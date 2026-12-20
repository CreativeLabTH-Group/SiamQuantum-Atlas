import type { SqlClient } from '../db/client'
import { canViewBenchmarkRecord } from './benchmarkAccess'

export type EntityOwner = {
  id: string
  display_name: string
  avatar: string | null
  handle?: string | null
}

export type EntityKind = 'dataset' | 'model' | 'benchmark' | 'competition' | 'notebook' | 'course'

export type EntityRef = {
  id: number
  slug: string
  title: string
  kind?: EntityKind
  owner: EntityOwner | null
}

export type RefViewer = {
  id: string
  role?: string | null
} | null | undefined

type OwnerRow = {
  id: number
  slug: string
  title: string
  owner_id: string
  owner_display_name: string | null
  owner_avatar: string | null
  owner_handle?: string | null
}

function canViewRestricted(ownerId: string, viewer?: RefViewer): boolean {
  return Boolean(viewer && (viewer.id === ownerId || viewer.role === 'admin'))
}

function isValidId(id: number | null | undefined): id is number {
  return typeof id === 'number' && Number.isInteger(id) && id > 0
}

function toEntityRef(row: OwnerRow, kind: EntityKind): EntityRef {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    kind,
    owner: row.owner_id
      ? {
          id: row.owner_id,
          display_name: row.owner_display_name ?? row.owner_id,
          avatar: row.owner_avatar ?? null,
          handle: row.owner_handle ?? null,
        }
      : null,
  }
}

export async function getDatasetRef(
  sql: SqlClient,
  id: number | null | undefined,
  viewer?: RefViewer
): Promise<EntityRef | null> {
  if (!isValidId(id)) return null
  const [row] = await sql<(OwnerRow & { visibility: string })[]>`
    SELECT d.id, d.slug, d.title, d.owner_id, d.visibility,
           u.display_name AS owner_display_name, u.avatar_url AS owner_avatar, u.handle AS owner_handle
    FROM datasets d
    LEFT JOIN local_users u ON u.id = d.owner_id
    WHERE d.id = ${id}
    LIMIT 1
  `
  if (!row) return null
  if (row.visibility === 'private' && !canViewRestricted(row.owner_id, viewer)) {
    return null
  }
  return toEntityRef(row, 'dataset')
}

export async function getDatasetVersionRef(
  sql: SqlClient,
  id: number | null | undefined,
  viewer?: RefViewer
): Promise<{ id: number; version: string } | null> {
  if (!isValidId(id)) return null
  const [row] = await sql<{ id: number; version_tag: string; owner_id: string; visibility: string }[]>`
    SELECT dv.id, dv.version_tag, d.owner_id, d.visibility
    FROM dataset_versions dv
    INNER JOIN datasets d ON d.id = dv.dataset_id
    WHERE dv.id = ${id}
    LIMIT 1
  `
  if (!row) return null
  if (row.visibility === 'private' && !canViewRestricted(row.owner_id, viewer)) {
    return null
  }
  return { id: row.id, version: row.version_tag }
}

export async function getModelRef(
  sql: SqlClient,
  id: number | null | undefined,
  viewer?: RefViewer
): Promise<EntityRef | null> {
  if (!isValidId(id)) return null
  const [row] = await sql<(OwnerRow & { visibility: string })[]>`
    SELECT m.id, m.slug, m.title, m.owner_id, m.visibility,
           u.display_name AS owner_display_name, u.avatar_url AS owner_avatar, u.handle AS owner_handle
    FROM models m
    LEFT JOIN local_users u ON u.id = m.owner_id
    WHERE m.id = ${id}
    LIMIT 1
  `
  if (!row) return null
  if (row.visibility === 'private' && !canViewRestricted(row.owner_id, viewer)) {
    return null
  }
  return toEntityRef(row, 'model')
}

export async function getBenchmarkRef(
  sql: SqlClient,
  id: number | null | undefined,
  viewer?: RefViewer
): Promise<EntityRef | null> {
  if (!isValidId(id)) return null
  const [row] = await sql<
    (OwnerRow & {
      status: string
      visibility: string | null
      starts_at: string | null
      ends_at: string | null
      rules_text: string | null
    })[]
  >`
    SELECT b.id, b.slug, b.title, b.owner_id, b.status, b.visibility,
           b.starts_at, b.ends_at, b.rules_text,
           u.display_name AS owner_display_name, u.avatar_url AS owner_avatar, u.handle AS owner_handle
    FROM benchmarks b
    LEFT JOIN local_users u ON u.id = b.owner_id
    WHERE b.id = ${id}
    LIMIT 1
  `
  if (!row) return null
  if (!(await canViewBenchmarkRecord(sql, row, viewer))) {
    return null
  }
  const kind: EntityKind = row.starts_at || row.ends_at || row.rules_text ? 'competition' : 'benchmark'
  return toEntityRef(row, kind)
}

export async function getNotebookRef(
  sql: SqlClient,
  id: number | null | undefined,
  viewer?: RefViewer
): Promise<EntityRef | null> {
  if (!isValidId(id)) return null
  const [row] = await sql<(OwnerRow & { visibility: string })[]>`
    SELECT n.id, n.slug, n.title, n.owner_id, n.visibility,
           u.display_name AS owner_display_name, u.avatar_url AS owner_avatar, u.handle AS owner_handle
    FROM notebooks n
    LEFT JOIN local_users u ON u.id = n.owner_id
    WHERE n.id = ${id}
    LIMIT 1
  `
  if (!row) return null
  if (row.visibility === 'private' && !canViewRestricted(row.owner_id, viewer)) {
    return null
  }
  return toEntityRef(row, 'notebook')
}

export async function getCourseRef(
  sql: SqlClient,
  id: number | null | undefined,
  viewer?: RefViewer
): Promise<EntityRef | null> {
  if (!isValidId(id)) return null
  const [row] = await sql<(OwnerRow & { status: string })[]>`
    SELECT c.id, c.slug, c.title, c.owner_id, c.status,
           u.display_name AS owner_display_name, u.avatar_url AS owner_avatar, u.handle AS owner_handle
    FROM courses c
    LEFT JOIN local_users u ON u.id = c.owner_id
    WHERE c.id = ${id}
    LIMIT 1
  `
  if (!row) return null
  if (row.status === 'draft' && !canViewRestricted(row.owner_id, viewer)) {
    return null
  }
  return toEntityRef(row, 'course')
}

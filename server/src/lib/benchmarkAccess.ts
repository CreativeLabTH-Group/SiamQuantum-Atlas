import type { SqlClient } from '../db/client'

export type BenchmarkAccessUser =
  | {
      id: string
      role?: string | null
    }
  | null
  | undefined

export type BenchmarkAccessRecord = {
  id: number
  owner_id: string
  status: string
  visibility?: string | null
}

export function benchmarkVisibility(visibility: string | null | undefined): 'public' | 'private' {
  return visibility === 'private' ? 'private' : 'public'
}

export function isBenchmarkRestricted(benchmark: BenchmarkAccessRecord): boolean {
  return benchmark.status === 'draft' || benchmarkVisibility(benchmark.visibility) === 'private'
}

export async function isBenchmarkCollaborator(
  sql: SqlClient,
  benchmarkId: number,
  userId: string
): Promise<boolean> {
  const [row] = await sql<{ id: number }[]>`
    SELECT id FROM benchmark_collaborators
    WHERE benchmark_id = ${benchmarkId} AND user_id = ${userId}
    LIMIT 1
  `
  return Boolean(row)
}

export async function canManageBenchmark(
  sql: SqlClient,
  benchmark: BenchmarkAccessRecord,
  user: BenchmarkAccessUser
): Promise<boolean> {
  if (!user) return false
  if (user.role === 'admin') return true
  if (user.id === benchmark.owner_id) return true
  return isBenchmarkCollaborator(sql, benchmark.id, user.id)
}

export async function canViewBenchmarkRecord(
  sql: SqlClient,
  benchmark: BenchmarkAccessRecord,
  user: BenchmarkAccessUser
): Promise<boolean> {
  if (!isBenchmarkRestricted(benchmark)) return true
  if (!user) return false
  if (user.role === 'admin') return true
  if (user.id === benchmark.owner_id) return true
  return isBenchmarkCollaborator(sql, benchmark.id, user.id)
}

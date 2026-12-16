import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'

async function fetchData<T>(url: string, errorMessage: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(errorMessage)
  const json = await res.json()
  return (json.data ?? json) as T
}

async function fetchSnapshot<T>(snapshotUrl: string, apiUrl: string, errorMessage: string): Promise<T> {
  try {
    return await fetchData<T>(apiUrl, errorMessage)
  } catch {
    const res = await fetch(snapshotUrl)
    if (!res.ok) throw new Error(errorMessage)
    const json = await res.json()
    return json.data as T
  }
}

function hasActiveFilters(filters?: Ref<AnalyticsFilters | undefined>): boolean {
  const value = filters?.value
  return Boolean(value?.year || value?.platform || value?.domain || value?.q?.trim())
}

export interface SummaryStats {
  total_sources: number
  total_triplets: number
  year_range: [number, number]
  geo_count: number
  platforms: Array<{ platform: string; count: number }>
}

export interface GeoItem {
  source_id: number
  lat: number
  lng: number
  city?: string
  region?: string
  isp?: string
  asn_org?: string
  is_cdn_resolved?: number | null
  platform: string
  url: string
  title: string
  published_year?: number | null
  quantum_domain?: string | null
  channel_title?: string | null
  channel_country?: string | null
  is_approximate?: number | null
  relevance_confidence?: number | null
  fetched_at?: string | null
  view_count?: number | null
  is_quantum_tech?: number | null
  is_thailand_related?: number | null
}

export interface NetworkNode {
  id: string
  label: string
  group?: string
  category?: string
  val?: number
  color?: string
}

export interface NetworkLink {
  source: any
  target: any
  label?: string
  weight?: number
}

export interface NetworkData {
  nodes: NetworkNode[]
  links: NetworkLink[]
}

export interface SourceItem {
  id: number
  display_id?: string
  title?: string
  url: string
  platform: string
  published_year?: number
  raw_text?: string
  channel_title?: string
  view_count?: number
}

export interface AnalyticsFilters {
  year?: string
  platform?: string
  domain?: string
  q?: string
}

export function useStatsSummaryQuery(filters?: Ref<AnalyticsFilters | undefined>) {
  return useQuery({
    queryKey: computed(() => [
      'stats',
      'summary',
      filters?.value?.year ?? 'all',
      filters?.value?.platform ?? 'all',
      filters?.value?.domain ?? 'all',
      filters?.value?.q ?? '',
    ]),
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<SummaryStats> => {
      if (!hasActiveFilters(filters)) {
        return fetchSnapshot<SummaryStats>(
          '/data/stats-summary.json',
          '/api/stats/summary',
          'Failed to load stats summary'
        )
      }
      const params = new URLSearchParams()
      if (filters?.value?.year && filters.value.year !== 'all') params.set('year', filters.value.year)
      if (filters?.value?.platform && filters.value.platform !== 'all') params.set('platform', filters.value.platform)
      if (filters?.value?.domain && filters.value.domain !== 'all') params.set('domain', filters.value.domain)
      if (filters?.value?.q?.trim()) params.set('q', filters.value.q.trim())
      return fetchData<SummaryStats>(
        `/api/stats/summary${params.size ? `?${params}` : ''}`,
        'Failed to load stats summary'
      )
    },
  })
}

export interface YearlyStatsData {
  years: string[]
  counts: Record<string, { total: number; gdelt?: number; youtube?: number; manual_seed?: number; web?: number }>
}

export function useYearlyStatsQuery() {
  return useQuery({
    queryKey: ['stats', 'yearly'],
    queryFn: async (): Promise<YearlyStatsData> =>
      fetchSnapshot<YearlyStatsData>(
        '/data/stats-yearly.json',
        '/api/stats/yearly',
        'Failed to load yearly stats'
      ),
  })
}

export interface CorpusCoverageData {
  total: number
  by_year: Record<string, Record<string, number>>
  by_domain: Array<{ domain: string; count: number }>
  years: string[]
}

export function useCorpusCoverageQuery(filters?: Ref<AnalyticsFilters | undefined>) {
  return useQuery({
    queryKey: computed(() => [
      'corpus',
      'coverage',
      filters?.value?.year ?? 'all',
      filters?.value?.platform ?? 'all',
      filters?.value?.domain ?? 'all',
      filters?.value?.q ?? '',
    ]),
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<CorpusCoverageData> => {
      if (!hasActiveFilters(filters)) {
        return fetchSnapshot<CorpusCoverageData>(
          '/data/corpus-coverage.json',
          '/api/corpus/coverage',
          'Failed to load corpus coverage'
        )
      }
      const params = new URLSearchParams()
      if (filters?.value?.year && filters.value.year !== 'all') params.set('year', filters.value.year)
      if (filters?.value?.platform && filters.value.platform !== 'all') params.set('platform', filters.value.platform)
      if (filters?.value?.domain && filters.value.domain !== 'all') params.set('domain', filters.value.domain)
      if (filters?.value?.q?.trim()) params.set('q', filters.value.q.trim())
      return fetchData<CorpusCoverageData>(
        `/api/corpus/coverage${params.size ? `?${params}` : ''}`,
        'Failed to load corpus coverage'
      )
    },
  })
}

export function useGeoListQuery(scope: string = 'th') {
  return useQuery({
    queryKey: ['geo', 'list', scope],
    queryFn: async (): Promise<GeoItem[]> => {
      const apiUrl = `/api/geo/list?scope=${encodeURIComponent(scope)}`
      if (['strict', 'th', 'quantum', 'all'].includes(scope)) {
        return fetchSnapshot<GeoItem[]>(`/data/geo-${scope}.json`, apiUrl, 'Failed to load geographic data')
      }
      return fetchData<GeoItem[]>(apiUrl, 'Failed to load geographic data')
    },
  })
}

export function useNetworkGraphQuery() {
  return useQuery({
    queryKey: ['network', 'graph'],
    queryFn: async (): Promise<NetworkData> =>
      fetchSnapshot<NetworkData>('/data/graph.json', '/api/graph', 'Failed to load network graph'),
  })
}

export function useSourcesQuery(params: { year?: string; platform?: string; q?: string } = {}) {
  return useQuery({
    queryKey: ['sources', params],
    queryFn: async (): Promise<SourceItem[]> => {
      if (!params.year && !params.platform && !params.q) {
        const data = await fetchSnapshot<{ items?: SourceItem[] }>(
          '/data/sources.json',
          '/api/sources?page=1&page_size=1000',
          'Failed to load sources'
        )
        return data.items ?? []
      }

      const buildQuery = (page: number) => {
        const query = new URLSearchParams()
        if (params.year) query.set('year', params.year)
        if (params.platform) query.set('platform', params.platform)
        if (params.q) query.set('search', params.q)
        query.set('page_size', '100')
        query.set('page', String(page))
        return query.toString()
      }

      const res1 = await fetch(`/api/sources?${buildQuery(1)}`)
      if (!res1.ok) throw new Error('Failed to load sources')
      const json1 = await res1.json()
      const total = json1.data?.total || 0
      let items: SourceItem[] = json1.data?.items || (Array.isArray(json1.data) ? json1.data : [])

      if (total > 100) {
        const totalPages = Math.ceil(total / 100)
        const fetchPromises = []
        for (let p = 2; p <= totalPages; p++) {
          fetchPromises.push(
            fetch(`/api/sources?${buildQuery(p)}`)
              .then((r) => r.json())
              .then((j) => j.data?.items || [])
          )
        }
        const rest = await Promise.all(fetchPromises)
        for (const r of rest) {
          items = items.concat(r)
        }
      }

      return items
    },
  })
}

export interface SubmitDataPayload {
  title: string
  url: string
  category: string
  handle?: string
  province_code?: string | null
}

export function useSubmitDataMutation() {
  return useMutation({
    mutationFn: async (payload: SubmitDataPayload) => {
      const res = await fetch('/api/submitted-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: payload.title,
          url: payload.url,
          category: payload.category,
          handle: payload.handle,
          province_code: payload.province_code ?? null,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.error?.message || 'Failed to submit data')
      }
      return json
    },
  })
}

export interface AuthUser {
  id: string
  email: string
  display_name?: string
  avatar_url?: string | null
  role?: string
}

export function useAuthUserQuery() {
  return useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async (): Promise<AuthUser | null> => {
      try {
        const res = await fetch('/api/auth/me')
        if (!res.ok) return null
        const json = await res.json()
        if (!json.ok || !json.data?.user) return null
        return {
          ...json.data.user,
          role: json.data.profile?.role ?? json.data.user.role,
        } as AuthUser
      } catch {
        return null
      }
    },
    staleTime: 1000 * 60 * 5,
  })
}

export function useAuthConfigQuery() {
  return useQuery({
    queryKey: ['auth', 'config'],
    queryFn: async (): Promise<{ google_oauth_available: boolean; google_client_id: string }> => {
      try {
        const res = await fetch('/api/auth/config')
        const json = await res.json()
        return {
          google_oauth_available: Boolean(json?.data?.google_oauth_available),
          google_client_id: json?.data?.google_client_id ?? '',
        }
      } catch {
        return { google_oauth_available: false, google_client_id: '' }
      }
    },
    staleTime: Infinity,
  })
}

export function useLocalLoginMutation() {
  return useMutation({
    mutationFn: async (payload: { email: string; password?: string }) => {
      const res = await fetch('/api/auth/local/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: payload.email,
          password: payload.password ?? '',
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || 'Login failed')
      }
      return json.data.user
    },
  })
}

export function useLocalRegisterMutation() {
  return useMutation({
    mutationFn: async (payload: {
      email: string
      password: string
      display_name?: string
      username?: string
    }) => {
      const res = await fetch('/api/auth/local/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || 'Registration failed')
      }
      return json.data.user
    },
  })
}

export function useLocalLogoutMutation() {
  return useMutation({
    mutationFn: async () => {
      await fetch('/api/auth/local/logout', { method: 'POST' })
    },
  })
}

export interface MySubmission {
  id: number
  title?: string
  description?: string
  source_url?: string
  category?: string
  page_target?: string
  status?: string
  analysis_status?: string
  metadata?: Record<string, unknown>
  province_code?: string | null
  created_at?: string
  updated_at?: string
}

export function useMySubmissionsQuery(enabled?: Ref<boolean>) {
  return useQuery({
    ...(enabled ? { enabled } : {}),
    queryKey: ['submitted-data', 'mine'],
    queryFn: async (): Promise<MySubmission[]> => {
      const res = await fetch('/api/submitted-data/mine?limit=100')
      if (!res.ok) return []
      const json = await res.json().catch(() => null)
      return json?.ok && Array.isArray(json?.data?.items) ? json.data.items : []
    },
    staleTime: 1000 * 30,
  })
}

export interface AdminSubmission extends MySubmission {
  user_id?: string
  submitted_by?: string
}

export function useApprovedSubmissionsQuery() {
  return useQuery({
    queryKey: ['submitted-data', 'public'],
    queryFn: async (): Promise<AdminSubmission[]> => {
      const res = await fetch('/api/submitted-data/public?limit=200')
      if (!res.ok) return []
      const json = await res.json().catch(() => null)
      return json?.ok && Array.isArray(json?.data?.items) ? json.data.items : []
    },
    staleTime: 1000 * 30,
  })
}

export function useAdminSubmissionsQuery(status: Ref<string>, category: Ref<string>, enabled: Ref<boolean>) {
  return useQuery({
    queryKey: computed(() => ['admin', 'submissions', status.value, category.value]),
    enabled,
    queryFn: async (): Promise<AdminSubmission[]> => {
      const params = new URLSearchParams()
      if (status.value && status.value !== 'all') params.set('status', status.value)
      if (category.value && category.value !== 'all') params.set('category', category.value)
      params.set('limit', '200')
      const res = await fetch(`/api/admin/submitted-data?${params.toString()}`)
      if (!res.ok) throw new Error('Failed to load admin submissions')
      const json = await res.json().catch(() => null)
      return json?.ok && Array.isArray(json?.data?.items) ? json.data.items : []
    },
    staleTime: 1000 * 30,
  })
}

export interface AdminSubmissionPatch {
  status?: string
  analysis_status?: string
  analysis_result?: unknown
  province_code?: string | null
}

export function useAdminUpdateSubmissionMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, patch }: { id: number; patch: AdminSubmissionPatch }) => {
      const res = await fetch(`/api/admin/submitted-data/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.error?.message || 'Failed to update submission')
      }
      return json
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'submissions'] })
      queryClient.invalidateQueries({ queryKey: ['submitted-data', 'mine'] })
      queryClient.invalidateQueries({ queryKey: ['submitted-data', 'public'] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit-log'] })
    },
  })
}

export interface AdminUser {
  id: string
  email: string
  display_name?: string
  role: string
  created_at?: string
}

export function useAdminUsersQuery(enabled: Ref<boolean>, search: Ref<string>) {
  return useQuery({
    queryKey: computed(() => ['admin', 'users', search.value]),
    enabled,
    queryFn: async (): Promise<AdminUser[]> => {
      const params = new URLSearchParams()
      if (search.value.trim()) params.set('q', search.value.trim())
      params.set('limit', '500')
      const res = await fetch(`/api/admin/users?${params.toString()}`)
      if (!res.ok) throw new Error('Failed to load users')
      const json = await res.json().catch(() => null)
      return json?.ok && Array.isArray(json?.data?.items) ? json.data.items : []
    },
    staleTime: 1000 * 30,
  })
}

export interface AdminAuditEvent {
  id: number
  admin_user_id: string
  admin_email?: string
  action: string
  target_type: string
  target_id?: string
  details?: Record<string, unknown>
  created_at: string
}

export function useAdminAuditLogQuery(enabled: Ref<boolean>) {
  return useQuery({
    queryKey: ['admin', 'audit-log'],
    enabled,
    queryFn: async (): Promise<AdminAuditEvent[]> => {
      const res = await fetch('/api/admin/audit-log?limit=100')
      if (!res.ok) throw new Error('Failed to load audit log')
      const json = await res.json().catch(() => null)
      return json?.ok && Array.isArray(json?.data?.items) ? json.data.items : []
    },
    staleTime: 1000 * 30,
  })
}

export interface DatasetOwner {
  id: string
  display_name: string | null
  organization: string | null
  avatar_url: string | null
}

export interface Dataset {
  id: number
  slug: string
  title: string
  summary: string | null
  description: string | null
  domain: string
  license: string
  visibility: 'public' | 'private' | string
  moderation_status: string
  featured: boolean
  latest_version: string | null
  download_count: number
  created_at: string
  updated_at: string
  owner: DatasetOwner
}

export interface DatasetSchema {
  format?: string
  columns?: string[]
  [key: string]: unknown
}

export interface DatasetVersion {
  id: number
  version_tag: string
  changelog: string | null
  file_name: string
  content_type: string
  sha256: string
  size_bytes: number
  row_count: number | null
  schema: DatasetSchema | null
  created_by: string
  created_at: string
  download_url: string
}

export interface DatasetsListParams {
  q?: string
  domain?: string
  license?: string
  page?: number
  limit?: number
}

export interface DatasetsListResponse {
  items: Dataset[]
  page: number
  limit: number
  total: number
}

export interface DatasetDetailResponse {
  dataset: Dataset
  versions: DatasetVersion[]
}

export interface CreateDatasetPayload {
  title: string
  slug?: string
  summary?: string | null
  description?: string | null
  domain?: string
  license?: string
  visibility?: 'public' | 'private'
}

export interface PublishDatasetVersionPayload {
  slug: string
  owner?: string
  version_tag: string
  changelog?: string
  file: File
}

export function useDatasetsQuery(params: Ref<DatasetsListParams>) {
  return useQuery({
    queryKey: computed(() => [
      'datasets',
      'list',
      params.value.q ?? '',
      params.value.domain ?? '',
      params.value.license ?? '',
      params.value.page ?? 1,
      params.value.limit ?? 12,
    ]),
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<DatasetsListResponse> => {
      const search = new URLSearchParams()
      if (params.value.q?.trim()) search.set('q', params.value.q.trim())
      if (params.value.domain && params.value.domain !== 'all') search.set('domain', params.value.domain)
      if (params.value.license && params.value.license !== 'all') search.set('license', params.value.license)
      search.set('page', String(params.value.page ?? 1))
      search.set('limit', String(params.value.limit ?? 12))

      const res = await fetch(`/api/datasets?${search.toString()}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error?.message || 'Failed to load datasets')
      }
      return json.data as DatasetsListResponse
    },
    staleTime: 1000 * 30,
  })
}

export function useDatasetDetailQuery(slug: Ref<string>, owner?: Ref<string | undefined>) {
  return useQuery({
    queryKey: computed(() => ['datasets', 'detail', slug.value, owner?.value ?? '']),
    enabled: computed(() => Boolean(slug.value)),
    queryFn: async (): Promise<DatasetDetailResponse> => {
      const search = new URLSearchParams()
      if (owner?.value) search.set('owner', owner.value)
      const qs = search.toString()
      const res = await fetch(`/api/datasets/${encodeURIComponent(slug.value)}${qs ? `?${qs}` : ''}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        const err = new Error(json?.error?.message || 'Dataset not found') as Error & {
          code?: string
          status?: number
        }
        err.code = json?.error?.code
        err.status = res.status
        throw err
      }
      return json.data as DatasetDetailResponse
    },
    staleTime: 1000 * 30,
  })
}

export function useCreateDatasetMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: CreateDatasetPayload): Promise<Dataset> => {
      const body: Record<string, unknown> = {
        title: payload.title.trim(),
        domain: payload.domain || 'general',
        license: payload.license || 'CC-BY-4.0',
        visibility: payload.visibility || 'public',
      }
      if (payload.slug?.trim()) body.slug = payload.slug.trim()
      if (payload.summary?.trim()) body.summary = payload.summary.trim()
      if (payload.description?.trim()) body.description = payload.description.trim()

      const res = await fetch('/api/datasets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        const err = new Error(json?.error?.message || 'Failed to create dataset') as Error & {
          code?: string
          status?: number
        }
        err.code = json?.error?.code
        err.status = res.status
        throw err
      }
      return json.data.dataset as Dataset
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['datasets'] })
    },
  })
}

export function usePublishDatasetVersionMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: PublishDatasetVersionPayload): Promise<DatasetVersion> => {
      const formData = new FormData()
      formData.append('version_tag', payload.version_tag.trim())
      if (payload.changelog?.trim()) formData.append('changelog', payload.changelog.trim())
      formData.append('file', payload.file)

      const search = new URLSearchParams()
      if (payload.owner) search.set('owner', payload.owner)
      const qs = search.toString()

      const res = await fetch(
        `/api/datasets/${encodeURIComponent(payload.slug)}/versions${qs ? `?${qs}` : ''}`,
        {
          method: 'POST',
          body: formData,
        }
      )
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        const err = new Error(json?.error?.message || 'Failed to publish dataset version') as Error & {
          code?: string
          status?: number
        }
        err.code = json?.error?.code
        err.status = res.status
        throw err
      }
      return json.data.version as DatasetVersion
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['datasets'] })
      queryClient.invalidateQueries({ queryKey: ['datasets', 'detail', variables.slug] })
    },
  })
}

// ---------- Benchmarks, Competitions & Leaderboards (#6, #26) ----------

export interface Benchmark {
  id: number
  slug: string
  title: string
  description: string | null
  task_type: 'classification' | 'regression' | 'qasm'
  metric_name: 'accuracy' | 'f1' | 'rmse' | 'fidelity' | 'gate_count'
  metric_direction: 'asc' | 'desc'
  status: 'active' | 'closed' | 'draft'
  starts_at: string | null
  ends_at: string | null
  rules_text: string | null
  submission_limit_per_user: number | null
  submission_limit_per_team: number | null
  scorer_config: Record<string, unknown>
  dataset: {
    id: number
    slug: string | null
    title: string | null
    latest_version: string | null
  } | null
  dataset_version: {
    id: number
    version_tag: string | null
    file_name: string | null
    sha256: string | null
  } | null
  owner: DatasetOwner
  submission_count: number
  joined?: boolean
  participant_count?: number
  created_at: string
  updated_at: string
}

export interface BenchmarkSubmission {
  id: number
  benchmark_id: number
  user_id: string
  team_id: number | null
  title: string
  notes: string | null
  sha256: string
  status: string
  score: number | null
  metrics: Record<string, number>
  evaluated_at: string | null
  created_at: string
}

export interface LeaderboardEntry {
  rank: number
  submission_id: number
  title: string
  score: number
  metrics: Record<string, number> | null
  sha256: string
  created_at: string
  evaluated_at: string | null
  user: {
    id: string
    display_name: string
    organization: string | null
    avatar_url: string | null
  }
  team: {
    id: number
    slug: string
    name: string
  } | null
}

export interface BenchmarksListParams {
  q?: string
  status?: string
  task_type?: string
  metric?: string
  page?: number
  limit?: number
}

export function useBenchmarksQuery(params: Ref<BenchmarksListParams>) {
  return useQuery({
    queryKey: computed(() => [
      'benchmarks',
      params.value.q ?? '',
      params.value.status ?? '',
      params.value.task_type ?? '',
      params.value.metric ?? '',
      params.value.page ?? 1,
      params.value.limit ?? 12,
    ]),
    queryFn: async () => {
      const search = new URLSearchParams()
      if (params.value.q?.trim()) search.set('q', params.value.q.trim())
      if (params.value.status && params.value.status !== 'all') search.set('status', params.value.status)
      if (params.value.task_type && params.value.task_type !== 'all') search.set('task_type', params.value.task_type)
      if (params.value.metric && params.value.metric !== 'all') search.set('metric', params.value.metric)
      search.set('page', String(params.value.page ?? 1))
      search.set('limit', String(params.value.limit ?? 12))

      const res = await fetch(`/api/benchmarks?${search.toString()}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error?.message || 'Failed to load benchmarks')
      }
      return json.data as { items: Benchmark[]; page: number; limit: number; total: number }
    },
  })
}

export function useBenchmarkDetailQuery(slug: Ref<string>, owner?: Ref<string | undefined>) {
  return useQuery({
    queryKey: computed(() => ['benchmarks', 'detail', slug.value, owner?.value ?? '']),
    enabled: computed(() => Boolean(slug.value)),
    queryFn: async () => {
      const search = new URLSearchParams()
      if (owner?.value) search.set('owner', owner.value)
      const qs = search.toString()
      const res = await fetch(`/api/benchmarks/${encodeURIComponent(slug.value)}${qs ? `?${qs}` : ''}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error?.message || 'Failed to load benchmark')
      }
      return json.data.benchmark as Benchmark
    },
  })
}

export function useBenchmarkLeaderboardQuery(slug: Ref<string>, owner?: Ref<string | undefined>) {
  return useQuery({
    queryKey: computed(() => ['benchmarks', 'leaderboard', slug.value, owner?.value ?? '']),
    enabled: computed(() => Boolean(slug.value)),
    queryFn: async () => {
      const search = new URLSearchParams()
      if (owner?.value) search.set('owner', owner.value)
      const qs = search.toString()
      const res = await fetch(`/api/benchmarks/${encodeURIComponent(slug.value)}/leaderboard${qs ? `?${qs}` : ''}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error?.message || 'Failed to load leaderboard')
      }
      return json.data as { items: LeaderboardEntry[]; total: number }
    },
  })
}

export interface CreateBenchmarkPayload {
  title: string
  slug?: string
  description?: string | null
  task_type: 'classification' | 'regression' | 'qasm'
  metric_name: 'accuracy' | 'f1' | 'rmse' | 'fidelity' | 'gate_count'
  metric_direction?: 'asc' | 'desc'
  dataset_id?: number | null
  dataset_version_id?: number | null
  scorer_config?: Record<string, unknown>
  status?: 'active' | 'closed' | 'draft'
  starts_at?: string | null
  ends_at?: string | null
  rules_text?: string | null
  submission_limit_per_user?: number | null
  submission_limit_per_team?: number | null
}

export function useCreateBenchmarkMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: CreateBenchmarkPayload) => {
      const res = await fetch('/api/benchmarks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        const err = new Error(json?.error?.message || 'Failed to create competition') as Error & {
          code?: string
          status?: number
        }
        err.code = json?.error?.code
        err.status = res.status
        throw err
      }
      return json.data.benchmark as Benchmark
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['benchmarks'] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'benchmarks'] })
      queryClient.invalidateQueries({ queryKey: ['stats', 'platform'] })
    },
  })
}

export function useJoinBenchmarkMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { slug: string; owner?: string }) => {
      const search = new URLSearchParams()
      if (payload.owner) search.set('owner', payload.owner)
      const qs = search.toString()
      const res = await fetch(
        `/api/benchmarks/${encodeURIComponent(payload.slug)}/join${qs ? `?${qs}` : ''}`,
        { method: 'POST' }
      )
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error?.message || 'Failed to join competition')
      }
      return json.data as { joined: boolean; participant_count: number }
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['benchmarks'] })
      queryClient.invalidateQueries({ queryKey: ['benchmarks', 'detail', variables.slug] })
    },
  })
}

export function useSubmitBenchmarkMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { slug: string; owner?: string; title: string; notes?: string; team_id?: number | null; file: File }) => {
      const fd = new FormData()
      fd.set('title', payload.title.trim())
      if (payload.notes?.trim()) fd.set('notes', payload.notes.trim())
      if (payload.team_id) fd.set('team_id', String(payload.team_id))
      formFileSet: fd.set('file', payload.file)

      const search = new URLSearchParams()
      if (payload.owner) search.set('owner', payload.owner)
      const qs = search.toString()

      const res = await fetch(
        `/api/benchmarks/${encodeURIComponent(payload.slug)}/submissions${qs ? `?${qs}` : ''}`,
        { method: 'POST', body: fd }
      )
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error?.message || 'Failed to submit benchmark artifact')
      }
      return json.data.submission as BenchmarkSubmission
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['benchmarks'] })
      queryClient.invalidateQueries({ queryKey: ['benchmarks', 'detail', variables.slug] })
      queryClient.invalidateQueries({ queryKey: ['benchmarks', 'leaderboard', variables.slug] })
    },
  })
}

export interface ResearcherRankItem {
  rank: number
  user: {
    id: string
    display_name: string
    organization: string | null
    avatar_url: string | null
  }
  dataset_count: number
  total_downloads: number
  benchmark_count: number
  first_place_count: number
  top_3_count: number
  points: number
}

export function useResearchersLeaderboardQuery() {
  return useQuery({
    queryKey: ['leaderboards', 'researchers'],
    queryFn: async () => {
      const res = await fetch('/api/leaderboards/researchers?limit=20')
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error?.message || 'Failed to load researcher rankings')
      }
      return json.data.items as ResearcherRankItem[]
    },
  })
}

// ---------- Researcher Public Profile (#7) ----------

export interface ResearcherProfileResponse {
  researcher: {
    id: string
    display_name: string
    organization: string | null
    focus: string | null
    avatar_url: string | null
    created_at: string
  }
  datasets: Array<{
    id: number
    slug: string
    title: string
    summary: string | null
    domain: string
    license: string
    latest_version: string | null
    download_count: number
    created_at: string
  }>
  leaderboard_placements: Array<{
    benchmark_id: number
    benchmark_slug: string
    benchmark_title: string
    metric_name: string
    metric_direction: string
    score: number
    placement: number
    created_at: string
  }>
  corpus_submissions: Array<{
    id: number
    title: string
    category: string
    source_url: string | null
    province_code: string | null
    created_at: string
  }>
  medals: Array<{
    id: number
    source_type: string
    source_id: number
    tier: string
    title: string
    awarded_at: string
  }>
}

export function useResearcherProfileQuery(id: Ref<string>) {
  return useQuery({
    queryKey: computed(() => ['researcher', id.value]),
    enabled: computed(() => Boolean(id.value)),
    queryFn: async () => {
      const res = await fetch(`/api/researchers/${encodeURIComponent(id.value)}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error?.message || 'Failed to load researcher profile')
      }
      return json.data as ResearcherProfileResponse
    },
  })
}

// ---------- Admin Moderation for Kaggle Entities (#8) ----------

export function useAdminDatasetsQuery(enabled: Ref<boolean>, statusFilter?: Ref<string>) {
  return useQuery({
    queryKey: computed(() => ['admin', 'datasets', statusFilter?.value ?? 'all']),
    enabled,
    queryFn: async () => {
      const qs = statusFilter?.value && statusFilter.value !== 'all' ? `?moderation_status=${statusFilter.value}` : ''
      const res = await fetch(`/api/admin/datasets${qs}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to load admin datasets')
      return json.data.items as Array<Record<string, any>>
    },
  })
}

export function useAdminModerateDatasetMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { id: number; patch: Record<string, unknown> }) => {
      const res = await fetch(`/api/admin/datasets/${payload.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload.patch),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to moderate dataset')
      return json.data.dataset
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'datasets'] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] })
      queryClient.invalidateQueries({ queryKey: ['datasets'] })
    },
  })
}

export function useAdminBenchmarksQuery(enabled: Ref<boolean>) {
  return useQuery({
    queryKey: ['admin', 'benchmarks'],
    enabled,
    queryFn: async () => {
      const res = await fetch('/api/admin/benchmarks')
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to load admin benchmarks')
      return json.data.items as Array<Record<string, any>>
    },
  })
}

export function useAdminUpdateBenchmarkMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { id: number; patch: Record<string, unknown> }) => {
      const res = await fetch(`/api/admin/benchmarks/${payload.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload.patch),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to update benchmark')
      return json.data.benchmark
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'benchmarks'] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] })
      queryClient.invalidateQueries({ queryKey: ['benchmarks'] })
    },
  })
}

// ---------- #20 Notebooks ----------

export interface NotebookItem {
  id: number
  slug: string
  owner_id: string
  title: string
  summary: string | null
  language: 'python' | 'qasm' | 'typescript'
  code_content?: string
  execution_status: string
  dataset_id: number | null
  dataset_version_id: number | null
  benchmark_id: number | null
  visibility: 'public' | 'private'
  owner_name: string
  owner_avatar?: string | null
  created_at: string
  updated_at: string
}

export function useNotebooksQuery(q?: Ref<string>) {
  return useQuery({
    queryKey: computed(() => ['notebooks', q?.value ?? '']),
    queryFn: async () => {
      const qs = q?.value?.trim() ? `?q=${encodeURIComponent(q.value.trim())}` : ''
      const res = await fetch(`/api/notebooks${qs}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to load notebooks')
      return json.data.items as NotebookItem[]
    },
  })
}

export function useNotebookDetailQuery(slug: Ref<string>, owner?: Ref<string | undefined>) {
  return useQuery({
    queryKey: computed(() => ['notebooks', 'detail', slug.value, owner?.value ?? '']),
    enabled: computed(() => Boolean(slug.value)),
    queryFn: async () => {
      const qs = owner?.value ? `?owner=${encodeURIComponent(owner.value)}` : ''
      const res = await fetch(`/api/notebooks/${encodeURIComponent(slug.value)}${qs}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Notebook not found')
      return json.data.notebook as NotebookItem
    },
  })
}

export function useCreateNotebookMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: {
      title: string
      summary?: string
      language: 'python' | 'qasm' | 'typescript'
      code_content: string
      dataset_id?: number | null
      benchmark_id?: number | null
      visibility: 'public' | 'private'
    }) => {
      const res = await fetch('/api/notebooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to create notebook')
      return json.data.notebook as NotebookItem
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notebooks'] })
    },
  })
}

export function useQueueNotebookMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (slug: string) => {
      const res = await fetch(`/api/notebooks/${encodeURIComponent(slug)}/queue`, { method: 'POST' })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to queue notebook')
      return json.data.notebook
    },
    onSuccess: (_d, slug) => {
      queryClient.invalidateQueries({ queryKey: ['notebooks', 'detail', slug] })
    },
  })
}

// ---------- #21 Discussions ----------

export interface DiscussionThread {
  id: number
  target_type: 'dataset' | 'benchmark'
  target_id: number
  author_id: string
  author_name: string
  title: string
  body: string
  edited_at: string | null
  created_at: string
}

export interface DiscussionReply {
  id: number
  discussion_id: number
  author_id: string
  author_name: string
  body: string
  edited_at: string | null
  created_at: string
}

export function useDiscussionsQuery(targetType: 'dataset' | 'benchmark', targetId: Ref<number | undefined>) {
  return useQuery({
    queryKey: computed(() => ['discussions', targetType, targetId.value ?? 0]),
    enabled: computed(() => Boolean(targetId.value)),
    queryFn: async () => {
      const res = await fetch(`/api/discussions?target_type=${targetType}&target_id=${targetId.value}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to load discussions')
      return json.data as { threads: DiscussionThread[]; replies: DiscussionReply[] }
    },
  })
}

export function useCreateDiscussionMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { target_type: 'dataset' | 'benchmark'; target_id: number; title: string; body: string }) => {
      const res = await fetch('/api/discussions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to start discussion')
      return json.data.thread as DiscussionThread
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['discussions', vars.target_type, vars.target_id] })
    },
  })
}

export function useReplyDiscussionMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { discussion_id: number; body: string; target_type: 'dataset' | 'benchmark'; target_id: number }) => {
      const res = await fetch(`/api/discussions/${payload.discussion_id}/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: payload.body }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to post reply')
      return json.data.reply as DiscussionReply
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['discussions', vars.target_type, vars.target_id] })
    },
  })
}

export function useEditDiscussionMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { id: number; title?: string; body: string; target_type: 'dataset' | 'benchmark'; target_id: number }) => {
      const res = await fetch(`/api/discussions/${payload.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: payload.title, body: payload.body }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to edit discussion')
      return json.data.thread
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['discussions', vars.target_type, vars.target_id] })
    },
  })
}

// ---------- #22 Teams ----------

export interface TeamMembership {
  id: number
  slug: string
  name: string
  owner_id: string
  role: string
  status: 'accepted' | 'invited' | 'declined'
  created_at: string
}

export function useMyTeamsQuery(enabled: Ref<boolean>) {
  return useQuery({
    queryKey: ['teams', 'mine'],
    enabled,
    queryFn: async () => {
      const res = await fetch('/api/teams/mine')
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to load teams')
      return json.data.items as TeamMembership[]
    },
  })
}

export function useCreateTeamMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (name: string) => {
      const res = await fetch('/api/teams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to create team')
      return json.data.team
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teams', 'mine'] }),
  })
}

export function useInviteTeamMemberMutation() {
  return useMutation({
    mutationFn: async (payload: { teamId: number; userId: string }) => {
      const res = await fetch(`/api/teams/${payload.teamId}/invite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: payload.userId }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to invite member')
      return json.data
    },
  })
}

export function useRespondTeamInviteMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { teamId: number; action: 'accept' | 'decline' }) => {
      const res = await fetch(`/api/teams/${payload.teamId}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: payload.action }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to respond to invite')
      return json.data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teams', 'mine'] }),
  })
}

// ---------- #23 Models ----------

export interface ModelItem {
  id: number
  slug: string
  owner_id: string
  title: string
  summary: string | null
  framework: string
  task_type: string
  license: string
  visibility: 'public' | 'private'
  latest_version: string | null
  download_count: number
  owner_name: string
  created_at: string
}

export interface ModelVersionItem {
  id: number
  model_id: number
  version_tag: string
  changelog: string | null
  file_name: string
  sha256: string
  size_bytes: number
  created_at: string
}

export function useModelsQuery(q?: Ref<string>) {
  return useQuery({
    queryKey: computed(() => ['models', q?.value ?? '']),
    queryFn: async () => {
      const qs = q?.value?.trim() ? `?q=${encodeURIComponent(q.value.trim())}` : ''
      const res = await fetch(`/api/models${qs}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to load models')
      return json.data.items as ModelItem[]
    },
  })
}

export function useModelDetailQuery(slug: Ref<string>, owner?: Ref<string | undefined>) {
  return useQuery({
    queryKey: computed(() => ['models', 'detail', slug.value, owner?.value ?? '']),
    enabled: computed(() => Boolean(slug.value)),
    queryFn: async () => {
      const qs = owner?.value ? `?owner=${encodeURIComponent(owner.value)}` : ''
      const res = await fetch(`/api/models/${encodeURIComponent(slug.value)}${qs}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Model not found')
      return json.data as { model: ModelItem; versions: ModelVersionItem[] }
    },
  })
}

// ---------- #24 Courses ----------

export interface CourseItem {
  id: number
  slug: string
  title: string
  summary: string | null
  level: string
  status: string
  owner_name: string
  lesson_count: number
  created_at: string
}

export interface CourseLesson {
  id: number
  course_id: number
  slug: string
  title: string
  content_md: string
  sort_order: number
  dataset_id: number | null
  benchmark_id: number | null
  notebook_id: number | null
}

export function useCoursesQuery() {
  return useQuery({
    queryKey: ['courses'],
    queryFn: async () => {
      const res = await fetch('/api/courses')
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to load courses')
      return json.data.items as CourseItem[]
    },
  })
}

export function useCourseDetailQuery(slug: Ref<string>) {
  return useQuery({
    queryKey: computed(() => ['courses', 'detail', slug.value]),
    enabled: computed(() => Boolean(slug.value)),
    queryFn: async () => {
      const res = await fetch(`/api/courses/${encodeURIComponent(slug.value)}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Course not found')
      return json.data as { course: CourseItem; lessons: CourseLesson[]; completed_lesson_ids: number[] }
    },
  })
}

export function useCompleteLessonMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { slug: string; lessonId: number }) => {
      const res = await fetch(`/api/courses/${encodeURIComponent(payload.slug)}/lessons/${payload.lessonId}/complete`, {
        method: 'POST',
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to record lesson progress')
      return json.data
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['courses', 'detail', vars.slug] })
    },
  })
}

// ---------- #25 Rankings & Notifications ----------

export interface UserRankingItem {
  rank: number
  user: {
    id: string
    display_name: string
    organization: string | null
    avatar_url: string | null
  }
  gold_medals: number
  silver_medals: number
  bronze_medals: number
  dataset_count: number
  points: number
}

export interface NotificationItem {
  id: number
  kind: string
  title: string
  body: string | null
  link: string | null
  is_read: number
  created_at: string
}

export function useUserRankingsQuery() {
  return useQuery({
    queryKey: ['rankings', 'users'],
    queryFn: async () => {
      const res = await fetch('/api/rankings/users')
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to load rankings')
      return json.data.items as UserRankingItem[]
    },
  })
}

export function useNotificationsQuery(enabled: Ref<boolean>) {
  return useQuery({
    queryKey: ['notifications'],
    enabled,
    queryFn: async () => {
      const res = await fetch('/api/notifications')
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to load notifications')
      return json.data.items as NotificationItem[]
    },
  })
}

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/notifications/${id}/read`, { method: 'PATCH' })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to mark notification read')
      return json.data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })
}


export interface PlatformStats {
  datasets: number
  notebooks: number
  competitions: number
  courses: number
  discussions: number
}

export function usePlatformStatsQuery() {
  return useQuery({
    queryKey: ['stats', 'platform'],
    queryFn: async () => {
      const res = await fetch('/api/stats/platform')
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error?.message || 'Failed to load platform statistics')
      }
      return json.data as PlatformStats
    },
  })
}

export function useAdminBenchmarkSubmissionsQuery(enabled: Ref<boolean>) {
  return useQuery({
    queryKey: ['admin', 'benchmark-submissions'],
    enabled,
    queryFn: async () => {
      const res = await fetch('/api/admin/benchmark-submissions')
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to load benchmark submissions')
      return json.data.items as Array<Record<string, any>>
    },
  })
}

export function useAdminModerateSubmissionMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { id: number; status: 'scored' | 'disqualified' | 'rejected'; error_text?: string }) => {
      const res = await fetch(`/api/admin/benchmark-submissions/${payload.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: payload.status, error_text: payload.error_text }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to moderate submission')
      return json.data.submission
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'benchmark-submissions'] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] })
      queryClient.invalidateQueries({ queryKey: ['benchmarks'] })
    },
  })
}


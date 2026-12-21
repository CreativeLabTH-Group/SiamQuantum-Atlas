import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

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

function apiError(
  json: unknown,
  fallback: string,
  status?: number
): Error & { code?: string; status?: number } {
  const record =
    json && typeof json === 'object'
      ? (json as { error?: { message?: unknown; code?: unknown } })
      : null
  const message =
    typeof record?.error?.message === 'string' && record.error.message
      ? record.error.message
      : fallback
  const error = new Error(message) as Error & { code?: string; status?: number }
  if (typeof record?.error?.code === 'string') {
    error.code = record.error.code
  }
  if (status !== undefined) {
    error.status = status
  }
  return error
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
  like_count?: number
  comment_count?: number
  relevance_confidence?: number | null
  credibility_tier?: 1 | 2 | 3
  credibility_label?: 'institutional' | 'verified_media' | 'community'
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

export interface SourcesQueryParams {
  year?: string
  platform?: string
  q?: string
  quality?: string
  tier?: string
}

export function useSourcesQuery(params: MaybeRefOrGetter<SourcesQueryParams> = {}) {
  return useQuery({
    queryKey: computed(() => {
      const value = toValue(params) ?? {}
      return ['sources', value.year ?? '', value.platform ?? '', value.q ?? '', value.quality ?? '', value.tier ?? '']
    }),
    queryFn: async (): Promise<SourceItem[]> => {
      const value = toValue(params) ?? {}
      const quality = value.quality && value.quality !== 'all' ? value.quality : undefined
      const tier = value.tier && value.tier !== 'all' ? value.tier : undefined
      if (!value.year && !value.platform && !value.q && !quality && !tier) {
        const data = await fetchSnapshot<{ items?: SourceItem[] }>(
          '/data/sources.json',
          '/api/sources?page=1&page_size=1000',
          'Failed to load sources'
        )
        return data.items ?? []
      }

      const buildQuery = (page: number) => {
        const query = new URLSearchParams()
        if (value.year) query.set('year', value.year)
        if (value.platform) query.set('platform', value.platform)
        if (value.q) query.set('search', value.q)
        if (quality) query.set('quality', quality)
        if (tier) query.set('tier', tier)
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

export interface CategoryItem {
  id: number
  name: string
  slug: string
  description: string | null
}

export function useCategoriesQuery() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const res = await fetch('/api/categories')
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to load categories')
      return json.data.items as CategoryItem[]
    },
  })
}

export interface AuthUser {
  id: string
  email: string
  display_name?: string
  handle?: string | null
  banner_variant?: string | null
  avatar_url?: string | null
  role?: string
  profile?: {
    handle?: string | null
    banner_variant?: string | null
    bio?: string
    organization?: string
    focus?: string
    citation?: string
    [key: string]: unknown
  } | null
}

export interface ProfilePayload {
  display_name?: string
  handle?: string | null
  banner_variant?: string | null
  bio?: string | null
  organization?: string | null
  focus?: string | null
  citation?: string | null
  website_url?: string | null
  avatar_url?: string | null
}

export type UpdateProfilePayload = ProfilePayload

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
          profile: json.data.profile ?? json.data.user.profile ?? null,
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

export function useForgotPasswordMutation() {
  return useMutation({
    mutationFn: async (payload: { email: string }): Promise<{ sent: boolean; reset_token?: string }> => {
      const res = await fetch('/api/auth/local/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || 'Failed to send reset instructions')
      }
      return json.data
    },
  })
}

export function useResetPasswordMutation() {
  return useMutation({
    mutationFn: async (payload: { token: string; password: string }): Promise<{ reset: boolean }> => {
      const res = await fetch('/api/auth/local/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || 'Failed to reset password')
      }
      return json.data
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

export interface EntityOwner {
  id: string
  display_name: string
  avatar: string | null
}

export type EntityKind =
  | 'dataset'
  | 'model'
  | 'benchmark'
  | 'competition'
  | 'notebook'
  | 'course'

export interface EntityRef {
  id: number
  slug: string
  title: string
  kind?: EntityKind
  owner: EntityOwner | null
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
  owner_id?: string | null
  cover_image_url?: string | null
  coverImage?: string | null
  thumbnail?: string | null
  thumbnail_url?: string | null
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
  mine?: boolean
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
  used_by?: {
    benchmarks: EntityRef[]
    notebooks_count: number
    courses: EntityRef[]
  }
}

export type DatasetItem = Dataset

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

export function useDatasetsQuery(
  params: Ref<DatasetsListParams>,
  enabled?: MaybeRefOrGetter<boolean>,
  mine?: Ref<boolean> | boolean
) {
  return useQuery({
    enabled: computed(() => (enabled === undefined ? true : toValue(enabled))),
    queryKey: computed(() => [
      'datasets',
      'list',
      Boolean(params.value.mine || toValue(mine)),
      params.value.q ?? '',
      params.value.domain ?? '',
      params.value.license ?? '',
      params.value.page ?? 1,
      params.value.limit ?? 12,
    ]),
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<DatasetsListResponse> => {
      const search = new URLSearchParams()
      if (params.value.mine || toValue(mine)) search.set('mine', '1')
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

export interface UpdateDatasetPayload {
  slug: string
  owner?: string
  title?: string
  summary?: string | null
  description?: string | null
  domain?: string
  license?: string
  visibility?: 'public' | 'private'
}

export function useUpdateDatasetMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: UpdateDatasetPayload): Promise<Dataset> => {
      const { slug, owner, ...patch } = payload
      const qs = owner ? `?owner=${encodeURIComponent(owner)}` : ''
      const res = await fetch(`/api/datasets/${encodeURIComponent(slug)}${qs}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to update dataset')
      return json.data.dataset as Dataset
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['datasets'] })
    },
  })
}

export function useDeleteDatasetMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { slug: string; owner?: string }) => {
      const qs = payload.owner ? `?owner=${encodeURIComponent(payload.owner)}` : ''
      const res = await fetch(`/api/datasets/${encodeURIComponent(payload.slug)}${qs}`, {
        method: 'DELETE',
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to delete dataset')
      return json.data as { deleted: boolean; slug: string }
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

export type BenchmarkTaskType = 'classification' | 'regression' | 'qasm' | 'other' | 'suite'
export type BenchmarkMetricName = 'accuracy' | 'f1' | 'rmse' | 'fidelity' | 'gate_count' | 'score'
export type BenchmarkVisibility = 'private' | 'public'
export type BenchmarkTaskInputType = 'classification' | 'regression' | 'qasm' | 'other'

export interface BenchmarkDescriptionSection {
  id: string
  title: string
  body: string
}

export interface BenchmarkProvenanceLink {
  label: string
  url: string
}

export interface BenchmarkCollaboratorUser {
  id: string
  display_name: string
  handle: string | null
  avatar_url: string | null
}

export interface BenchmarkCollaborator {
  id: number
  user_id: string
  role: string
  created_at: string
  user: BenchmarkCollaboratorUser
}

export interface BenchmarkTask {
  id: number
  slug: string
  owner_id: string
  title: string
  description: string
  task_type: BenchmarkTaskType
  metric_name: string
  metric_direction: 'asc' | 'desc'
  dataset_id: number | null
  visibility: BenchmarkVisibility
  sort_order?: number
  created_at: string
  updated_at: string
  owner: BenchmarkCollaboratorUser | null
  dataset: {
    id: number
    slug: string | null
    title: string | null
  } | null
}

export interface BenchmarkTaskLink {
  id: number
  benchmark_id: number
  task_id: number
  sort_order: number
  created_at: string
}

export interface Benchmark {
  id: number
  slug: string
  title: string
  subtitle: string
  description: string | null
  visibility: BenchmarkVisibility
  version: number
  description_sections: BenchmarkDescriptionSection[]
  citation_text: string
  provenance_sources: BenchmarkProvenanceLink[]
  provenance_citations: BenchmarkProvenanceLink[]
  owner_handle: string | null
  collaborators?: BenchmarkCollaborator[]
  tasks?: BenchmarkTask[]
  task_type: BenchmarkTaskType
  metric_name: BenchmarkMetricName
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
  owner_id?: string | null
  owner?: (DatasetOwner & { avatar?: string | null }) | null
  used_in_courses?: EntityRef[]
  submission_count: number
  joined?: boolean
  participant_count?: number
  owner_name?: string | null
  cover_image_url?: string | null
  coverImage?: string | null
  thumbnail?: string | null
  thumbnail_url?: string | null
  created_at: string
  updated_at: string
}

export type BenchmarkItem = Benchmark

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

export interface SuiteTask {
  id: number
  slug: string
  title: string
  description: string
  task_type: string
  metric_name: string
  metric_direction: 'asc' | 'desc'
  sort_order: number
}

export interface SuiteModelScore {
  score: number
  notes: string
  created_at: string
  submitted_by: string | null
}

export interface SuiteModelEntry {
  rank: number
  model: {
    id: number
    slug: string
    title: string
    framework: string
    owner: {
      id: string
      display_name: string
      avatar_url: string | null
    } | null
  }
  scores: Record<string, SuiteModelScore>
  scored_tasks: number
  avg_rank: number | null
  wins: number
}

export interface BenchmarkLeaderboardSuite {
  tasks: SuiteTask[]
  models: SuiteModelEntry[]
  total_models: number
}

export interface BenchmarkLeaderboardResponse {
  benchmark: {
    id: number
    slug: string
    title: string
    metric_name: string
    metric_direction: string
    status: string
  }
  items: LeaderboardEntry[]
  page?: number
  limit?: number
  total: number
  suite: BenchmarkLeaderboardSuite
}

export interface BenchmarkTasksQueryParams {
  scope: 'mine' | 'community'
  q?: string
}

export interface BenchmarkTasksResponse {
  items: BenchmarkTask[]
  total: number
}

export function useBenchmarkTasksQuery(
  params: MaybeRefOrGetter<BenchmarkTasksQueryParams>,
  enabled?: MaybeRefOrGetter<boolean>
) {
  return useQuery({
    enabled: computed(() => (enabled === undefined ? true : toValue(enabled))),
    queryKey: computed(() => {
      const value = toValue(params)
      return ['benchmark-tasks', value.scope, value.q ?? '']
    }),
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<BenchmarkTasksResponse> => {
      const value = toValue(params)
      const search = new URLSearchParams()
      search.set('scope', value.scope)
      if (value.q?.trim()) search.set('q', value.q.trim())
      const res = await fetch(`/api/benchmark-tasks?${search.toString()}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw apiError(json, 'Failed to load benchmark tasks', res.status)
      return json.data as BenchmarkTasksResponse
    },
  })
}

export interface BenchmarksListParams {
  q?: string
  status?: string
  task_type?: string
  metric?: string
  page?: number
  limit?: number
}

export function useBenchmarksQuery(
  params: Ref<BenchmarksListParams>,
  enabled?: MaybeRefOrGetter<boolean>
) {
  return useQuery({
    enabled: computed(() => (enabled === undefined ? true : toValue(enabled))),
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
    queryFn: async (): Promise<BenchmarkLeaderboardResponse> => {
      const search = new URLSearchParams()
      if (owner?.value) search.set('owner', owner.value)
      const qs = search.toString()
      const res = await fetch(`/api/benchmarks/${encodeURIComponent(slug.value)}/leaderboard${qs ? `?${qs}` : ''}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw apiError(json, 'Failed to load leaderboard', res.status)
      }
      return json.data as BenchmarkLeaderboardResponse
    },
  })
}

export interface CreateBenchmarkPayload {
  title: string
  subtitle?: string
  slug?: string
  description?: string | null
  visibility?: BenchmarkVisibility
  task_type?: 'classification' | 'regression' | 'qasm'
  metric_name?: 'accuracy' | 'f1' | 'rmse' | 'fidelity' | 'gate_count'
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
        throw apiError(json, 'Failed to create benchmark', res.status)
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

export interface UpdateBenchmarkPayload {
  slug: string
  owner?: string
  title?: string
  subtitle?: string
  description?: string | null
  description_sections?: BenchmarkDescriptionSection[]
  visibility?: BenchmarkVisibility
  citation_text?: string
  provenance_sources?: BenchmarkProvenanceLink[]
  provenance_citations?: BenchmarkProvenanceLink[]
}

export function useUpdateBenchmarkMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: UpdateBenchmarkPayload): Promise<Benchmark> => {
      const { slug, owner, ...patch } = payload
      const qs = owner ? `?owner=${encodeURIComponent(owner)}` : ''
      const res = await fetch(`/api/benchmarks/${encodeURIComponent(slug)}${qs}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw apiError(json, 'Failed to update benchmark', res.status)
      }
      return json.data.benchmark as Benchmark
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['benchmarks'] })
    },
  })
}

export function useDeleteBenchmarkMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { slug: string; owner?: string }): Promise<{ deleted: boolean }> => {
      const qs = payload.owner ? `?owner=${encodeURIComponent(payload.owner)}` : ''
      const res = await fetch(`/api/benchmarks/${encodeURIComponent(payload.slug)}${qs}`, {
        method: 'DELETE',
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw apiError(json, 'Failed to delete benchmark', res.status)
      }
      return json.data as { deleted: boolean }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['benchmarks'] })
    },
  })
}

export function useAddBenchmarkCollaboratorMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: {
      slug: string
      owner?: string
      identifier: string
      role?: 'editor' | 'viewer'
    }): Promise<BenchmarkCollaborator> => {
      const qs = payload.owner ? `?owner=${encodeURIComponent(payload.owner)}` : ''
      const body: { identifier: string; role?: 'editor' | 'viewer' } = {
        identifier: payload.identifier,
      }
      if (payload.role) body.role = payload.role
      const res = await fetch(
        `/api/benchmarks/${encodeURIComponent(payload.slug)}/collaborators${qs}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      )
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw apiError(json, 'Failed to add collaborator', res.status)
      }
      return json.data.collaborator as BenchmarkCollaborator
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['benchmarks'] })
    },
  })
}

export function useRemoveBenchmarkCollaboratorMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: {
      slug: string
      owner?: string
      userId: string
    }): Promise<{ removed: boolean }> => {
      const qs = payload.owner ? `?owner=${encodeURIComponent(payload.owner)}` : ''
      const res = await fetch(
        `/api/benchmarks/${encodeURIComponent(payload.slug)}/collaborators/${encodeURIComponent(payload.userId)}${qs}`,
        { method: 'DELETE' }
      )
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw apiError(json, 'Failed to remove collaborator', res.status)
      }
      return json.data as { removed: boolean }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['benchmarks'] })
    },
  })
}

export interface CreateBenchmarkTaskPayload {
  title: string
  description?: string
  task_type: BenchmarkTaskInputType
  metric_name: string
  metric_direction: 'asc' | 'desc'
  dataset_id?: number | null
  visibility?: BenchmarkVisibility
}

export function useCreateBenchmarkTaskMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: CreateBenchmarkTaskPayload): Promise<BenchmarkTask> => {
      const body: Record<string, unknown> = {
        title: payload.title.trim(),
        description: payload.description?.trim() ?? '',
        task_type: payload.task_type,
        metric_name: payload.metric_name.trim(),
        metric_direction: payload.metric_direction,
      }
      if (payload.dataset_id !== undefined) body.dataset_id = payload.dataset_id
      if (payload.visibility) body.visibility = payload.visibility
      const res = await fetch('/api/benchmark-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw apiError(json, 'Failed to create benchmark task', res.status)
      }
      return json.data.task as BenchmarkTask
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['benchmark-tasks'] })
    },
  })
}

export type AttachBenchmarkTaskPayload =
  | { slug: string; owner?: string; task_id: number }
  | ({ slug: string; owner?: string } & CreateBenchmarkTaskPayload)

export interface AttachBenchmarkTaskResponse {
  task: BenchmarkTask
  link: BenchmarkTaskLink
  already_attached?: boolean
}

export function useAttachBenchmarkTaskMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: AttachBenchmarkTaskPayload): Promise<AttachBenchmarkTaskResponse> => {
      const qs = payload.owner ? `?owner=${encodeURIComponent(payload.owner)}` : ''
      const body =
        'task_id' in payload
          ? { task_id: payload.task_id }
          : {
              title: payload.title.trim(),
              description: payload.description?.trim() ?? '',
              task_type: payload.task_type,
              metric_name: payload.metric_name.trim(),
              metric_direction: payload.metric_direction,
              dataset_id: payload.dataset_id ?? null,
              visibility: payload.visibility ?? 'private',
            }
      const res = await fetch(
        `/api/benchmarks/${encodeURIComponent(payload.slug)}/tasks${qs}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      )
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw apiError(json, 'Failed to attach benchmark task', res.status)
      }
      const data = json.data as AttachBenchmarkTaskResponse
      return {
        task: data.task,
        link: data.link,
        ...(data.already_attached ? { already_attached: true } : {}),
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['benchmarks'] })
      queryClient.invalidateQueries({ queryKey: ['benchmark-tasks'] })
    },
  })
}

export function useDetachBenchmarkTaskMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: {
      slug: string
      owner?: string
      taskId: number
    }): Promise<{ detached: boolean }> => {
      const qs = payload.owner ? `?owner=${encodeURIComponent(payload.owner)}` : ''
      const res = await fetch(
        `/api/benchmarks/${encodeURIComponent(payload.slug)}/tasks/${encodeURIComponent(String(payload.taskId))}${qs}`,
        { method: 'DELETE' }
      )
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw apiError(json, 'Failed to detach benchmark task', res.status)
      }
      return json.data as { detached: boolean }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['benchmarks'] })
      queryClient.invalidateQueries({ queryKey: ['benchmark-tasks'] })
    },
  })
}

export interface BenchmarkModelScore {
  id: number
  benchmark_id: number
  task_id: number
  model_id: number
  score: number
  notes: string
  submitted_by: string | null
  created_at: string
  model: {
    id: number
    slug: string
    title: string
    framework: string
  }
  task: {
    id: number
    title: string
    metric_name: string
    metric_direction: string
  }
}

export interface UpsertModelScorePayload {
  slug: string
  owner?: string
  task_id: number
  model_id: number
  score: number
  notes?: string
}

export function useUpsertModelScoreMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: UpsertModelScorePayload): Promise<BenchmarkModelScore> => {
      const qs = payload.owner ? `?owner=${encodeURIComponent(payload.owner)}` : ''
      const res = await fetch(
        `/api/benchmarks/${encodeURIComponent(payload.slug)}/model-scores${qs}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            task_id: payload.task_id,
            model_id: payload.model_id,
            score: payload.score,
            notes: payload.notes?.trim() ?? '',
          }),
        }
      )
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw apiError(json, 'Failed to record model score', res.status)
      }
      return json.data.score as BenchmarkModelScore
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['benchmarks'] })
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
  id?: string
  handle?: string | null
  display_name?: string
  avatar_url?: string | null
  banner_variant?: string | null
  bio?: string | null
  website_url?: string | null
  organization?: string | null
  focus?: string | null
  joined_at?: string
  last_seen_bucket?: string | null
  followers_count?: number
  following_count?: number
  is_following?: boolean
  is_me?: boolean
  researcher: {
    id: string
    handle?: string | null
    display_name: string
    banner_variant?: string | null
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
    description?: string | null
    domain: string
    license: string
    visibility?: string
    moderation_status?: string
    featured?: boolean
    latest_version: string | null
    download_count: number
    created_at: string
    updated_at?: string
    owner_id?: string | null
    cover_image_url?: string | null
    coverImage?: string | null
    thumbnail?: string | null
    thumbnail_url?: string | null
  }>
  models?: Array<{
    id: number
    slug: string
    title: string
    summary: string | null
    framework: string
    task_type: string
    license: string
    visibility: string
    moderation_status: string
    latest_version: string | null
    download_count: number
    created_at: string
    updated_at?: string
    owner_id?: string | null
    cover_image_url?: string | null
    coverImage?: string | null
    thumbnail?: string | null
    thumbnail_url?: string | null
  }>
  notebooks?: Array<{
    id: number
    slug: string
    title: string
    summary: string | null
    language: string
    execution_status: string
    dataset_id: number | null
    benchmark_id: number | null
    visibility: string
    moderation_status: string
    created_at: string
    updated_at: string
    owner_id?: string | null
    owner_name?: string | null
    cover_image_url?: string | null
    coverImage?: string | null
    thumbnail?: string | null
    thumbnail_url?: string | null
  }>
  courses?: Array<{
    id: number
    slug: string
    title: string
    summary: string | null
    level: string
    status: string
    created_at: string
    updated_at: string
    owner_id?: string | null
    owner_name?: string | null
    lesson_count?: number
    cover_image_url?: string | null
    coverImage?: string | null
    thumbnail?: string | null
    thumbnail_url?: string | null
  }>
  teams?: Array<{
    id: number
    slug: string
    name: string
    owner_id: string
    owner_name?: string | null
    role: string
    joined_at: string
    created_at: string
    updated_at?: string
    member_count?: number
    cover_image_url?: string | null
    coverImage?: string | null
    thumbnail?: string | null
    thumbnail_url?: string | null
  }>
  competitions?: Array<{
    id: number
    slug: string
    title: string
    kind?: EntityKind
    owner: EntityOwner | null
    benchmark: EntityRef
    team_id: number | null
    joined_at: string
    status: string
    starts_at: string | null
    ends_at: string | null
    task_type?: string
    metric_name?: string
    metric_direction?: string
    description?: string | null
    subtitle?: string | null
    rules_text?: string | null
    participant_count?: number
    submission_count?: number
    owner_id?: string | null
    joined?: boolean
    cover_image_url?: string | null
    coverImage?: string | null
    thumbnail?: string | null
    thumbnail_url?: string | null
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
    benchmark?: EntityRef | null
  }>
  counts?: {
    datasets: number
    models: number
    notebooks: number
    courses: number
    competitions: number
    teams: number
  }
}

export function useResearcherProfileQuery(id: Ref<string>) {
  return useQuery({
    queryKey: computed(() => ['researcher-profile', id.value]),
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

// ---------- Admin Moderation for Entities (#8) ----------

export type AdminModerationStatus = 'approved' | 'rejected' | 'flagged' | 'pending'

export function useAdminModelsQuery(status?: MaybeRefOrGetter<string>, enabled?: MaybeRefOrGetter<boolean>) {
  return useQuery({
    enabled: computed(() => (enabled === undefined ? true : toValue(enabled))),
    queryKey: computed(() => ['admin', 'models', toValue(status) ?? 'all']),
    queryFn: async () => {
      const s = toValue(status)
      const qs = s && s !== 'all' ? `?moderation_status=${encodeURIComponent(s)}` : ''
      const res = await fetch(`/api/admin/models${qs}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to load admin models')
      return json.data.items as Array<Record<string, any>>
    },
  })
}

export function useModerateModelMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { id: number; moderation_status: AdminModerationStatus; reason?: string | null }) => {
      const { id, ...body } = payload
      const res = await fetch(`/api/admin/models/${id}/moderation`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to moderate model')
      return json.data.model as Record<string, any>
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'models'] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] })
      queryClient.invalidateQueries({ queryKey: ['models'] })
    },
  })
}

export function useAdminNotebooksQuery(status?: MaybeRefOrGetter<string>, enabled?: MaybeRefOrGetter<boolean>) {
  return useQuery({
    enabled: computed(() => (enabled === undefined ? true : toValue(enabled))),
    queryKey: computed(() => ['admin', 'notebooks', toValue(status) ?? 'all']),
    queryFn: async () => {
      const s = toValue(status)
      const qs = s && s !== 'all' ? `?moderation_status=${encodeURIComponent(s)}` : ''
      const res = await fetch(`/api/admin/notebooks${qs}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to load admin notebooks')
      return json.data.items as Array<Record<string, any>>
    },
  })
}

export function useModerateNotebookMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { id: number; moderation_status: AdminModerationStatus; reason?: string | null }) => {
      const { id, ...body } = payload
      const res = await fetch(`/api/admin/notebooks/${id}/moderation`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to moderate notebook')
      return json.data.notebook as Record<string, any>
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'notebooks'] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] })
      queryClient.invalidateQueries({ queryKey: ['notebooks'] })
    },
  })
}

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
  output_json?: string | null
  execution_status: string
  colab_url?: string | null
  dataset_id: number | null
  dataset_version_id: number | null
  benchmark_id: number | null
  dataset?: EntityRef | null
  dataset_version?: { id: number; version: string } | null
  benchmark?: EntityRef | null
  visibility: 'public' | 'private'
  owner_name: string
  owner_avatar?: string | null
  created_at: string
  updated_at: string
  cover_image_url?: string | null
  coverImage?: string | null
  thumbnail?: string | null
  thumbnail_url?: string | null
}

export function useNotebooksQuery(
  q?: Ref<string>,
  enabled?: MaybeRefOrGetter<boolean>,
  mine?: Ref<boolean> | boolean
) {
  return useQuery({
    enabled: computed(() => (enabled === undefined ? true : toValue(enabled))),
    queryKey: computed(() => ['notebooks', q?.value ?? '', Boolean(toValue(mine))]),
    queryFn: async () => {
      const search = new URLSearchParams()
      if (q?.value?.trim()) search.set('q', q.value.trim())
      if (toValue(mine)) search.set('mine', '1')
      const qs = search.toString() ? `?${search.toString()}` : ''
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
      colab_url?: string | null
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

export function useUpdateNotebookMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: {
      slug: string
      owner?: string
      title?: string
      summary?: string | null
      language?: 'python' | 'qasm' | 'typescript'
      code_content?: string
      colab_url?: string | null
      output_json?: string | null
      execution_status?: string
      visibility?: 'public' | 'private'
      dataset_id?: number | null
      benchmark_id?: number | null
    }) => {
      const { slug, owner, ...patch } = payload
      const qs = owner ? `?owner=${encodeURIComponent(owner)}` : ''
      const res = await fetch(`/api/notebooks/${encodeURIComponent(slug)}${qs}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to update notebook')
      return json.data.notebook as NotebookItem
    },
    onSuccess: (_d, payload) => {
      queryClient.invalidateQueries({ queryKey: ['notebooks'] })
      queryClient.invalidateQueries({ queryKey: ['notebooks', 'detail', payload.slug] })
    },
  })
}

export function useDeleteNotebookMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { slug: string; owner?: string }) => {
      const qs = payload.owner ? `?owner=${encodeURIComponent(payload.owner)}` : ''
      const res = await fetch(`/api/notebooks/${encodeURIComponent(payload.slug)}${qs}`, {
        method: 'DELETE',
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to delete notebook')
      return json.data
    },
    onSuccess: (_d, payload) => {
      queryClient.invalidateQueries({ queryKey: ['notebooks'] })
      queryClient.invalidateQueries({ queryKey: ['notebooks', 'detail', payload.slug] })
    },
  })
}

export function useForkNotebookMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { slug: string; owner?: string }) => {
      const qs = payload.owner ? `?owner=${encodeURIComponent(payload.owner)}` : ''
      const res = await fetch(`/api/notebooks/${encodeURIComponent(payload.slug)}/fork${qs}`, {
        method: 'POST',
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to fork notebook')
      return json.data.notebook as NotebookItem
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notebooks'] })
    },
  })
}

// ---------- #21 Discussions ----------

export type DiscussionTargetType = 'dataset' | 'benchmark' | 'model' | 'notebook' | 'course' | 'team'

export interface DiscussionThread {
  id: number
  target_type: DiscussionTargetType
  status?: 'active' | 'hidden'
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

export function useDiscussionsQuery(targetType: DiscussionTargetType, targetId: Ref<number | undefined>) {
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
    mutationFn: async (payload: { target_type: DiscussionTargetType; target_id: number; title: string; body: string }) => {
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
    mutationFn: async (payload: { discussion_id: number; body: string; target_type: DiscussionTargetType; target_id: number }) => {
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
    mutationFn: async (payload: { id: number; title?: string; body: string; target_type: DiscussionTargetType; target_id: number }) => {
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

export const useCreateDiscussionReplyMutation = useReplyDiscussionMutation
export const useUpdateDiscussionMutation = useEditDiscussionMutation

export function useModerateDiscussionMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: {
      id: number
      status: 'active' | 'hidden'
      kind?: 'thread' | 'reply'
      target_type?: DiscussionTargetType
      target_id?: number
    }) => {
      const path =
        payload.kind === 'reply'
          ? `/api/admin/discussion-replies/${payload.id}/moderate`
          : `/api/admin/discussions/${payload.id}/moderate`
      const res = await fetch(path, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: payload.status }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to moderate discussion')
      return (json.data.thread ?? json.data.reply) as DiscussionThread | DiscussionReply
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['discussions'] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] })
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

export interface TeamMemberItem {
  user_id: string
  display_name: string | null
  handle?: string | null
  avatar: string | null
  role: string
  status?: 'accepted' | 'invited' | 'declined'
  joined_at: string
}

export interface TeamSubmissionItem {
  id: number
  score: number | null
  status: string
  created_at: string
  submitter: EntityOwner
  benchmark: EntityRef
}

export interface TeamPendingInvite {
  user_id: string
  handle: string | null
  display_name: string | null
  invited_at: string
}

export interface TeamDetailResponse {
  id: number
  slug: string
  name: string
  description?: string | null
  created_at: string
  owner_id?: string
  my_status?: 'accepted' | 'pending' | null
  my_role?: string | null
  pending_invites?: TeamPendingInvite[]
  members: TeamMemberItem[]
  invites?: TeamMemberItem[]
  competitions: EntityRef[]
  benchmarks: EntityRef[]
  submissions: TeamSubmissionItem[]
}

export function useTeamDetailQuery(teamId: MaybeRefOrGetter<string>) {
  const resolvedId = computed(() => toValue(teamId).trim())
  return useQuery({
    queryKey: computed(() => ['teams', 'detail', resolvedId.value]),
    enabled: computed(() => Boolean(resolvedId.value)),
    queryFn: async () => {
      const res = await fetch(`/api/teams/${encodeURIComponent(resolvedId.value)}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error?.message || 'Failed to load team')
      }
      return json.data as TeamDetailResponse
    },
  })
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teams'] }),
  })
}

export function useInviteTeamMemberMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { teamId: number; userId?: string; identifier?: string }) => {
      const body: Record<string, string> = {}
      if (payload.userId) body.user_id = payload.userId
      if (payload.identifier) body.identifier = payload.identifier
      const res = await fetch(`/api/teams/${payload.teamId}/invite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to invite member')
      return json.data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teams'] }),
  })
}

export function useUpdateTeamMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { teamId: number; name: string }) => {
      const res = await fetch(`/api/teams/${payload.teamId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: payload.name }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to update team')
      return json.data.team
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teams'] }),
  })
}

export function useDeleteTeamMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (teamId: number) => {
      const res = await fetch(`/api/teams/${teamId}`, { method: 'DELETE' })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to delete team')
      return json.data as { deleted: boolean; id: number }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teams'] }),
  })
}

export interface TeamSearchItem {
  id: number
  slug: string
  name: string
  owner_id: string
  created_at: string
  member_count: number
}

export function useTeamsSearchQuery(
  q?: MaybeRefOrGetter<string>,
  limit?: MaybeRefOrGetter<number | undefined>,
  enabled?: MaybeRefOrGetter<boolean>
) {
  return useQuery({
    enabled: computed(() => (enabled === undefined ? true : toValue(enabled))),
    queryKey: computed(() => ['teams', 'search', toValue(q)?.trim() ?? '', toValue(limit) ?? 20]),
    queryFn: async () => {
      const search = new URLSearchParams()
      const term = toValue(q)?.trim()
      const lim = toValue(limit)
      if (term) search.set('q', term)
      if (lim) search.set('limit', String(lim))
      const qs = search.toString() ? `?${search.toString()}` : ''
      const res = await fetch(`/api/teams${qs}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to load teams')
      return json.data.items as TeamSearchItem[]
    },
  })
}

export const useTeamsQuery = useTeamsSearchQuery

export interface ResearcherSearchItem {
  id: string
  handle: string | null
  display_name: string | null
  organization: string | null
  focus: string | null
  avatar_url: string | null
  created_at: string
}

export function useResearchersSearchQuery(
  q?: MaybeRefOrGetter<string>,
  limit?: MaybeRefOrGetter<number | undefined>,
  enabled?: MaybeRefOrGetter<boolean>
) {
  return useQuery({
    enabled: computed(() => (enabled === undefined ? true : toValue(enabled))),
    queryKey: computed(() => ['researchers', 'search', toValue(q)?.trim() ?? '', toValue(limit) ?? 20]),
    queryFn: async () => {
      const search = new URLSearchParams()
      const term = toValue(q)?.trim()
      const lim = toValue(limit)
      if (term) search.set('q', term)
      if (lim) search.set('limit', String(lim))
      const qs = search.toString() ? `?${search.toString()}` : ''
      const res = await fetch(`/api/researchers${qs}`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to search researchers')
      return json.data.items as ResearcherSearchItem[]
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teams'] }),
  })
}

export function useLeaveTeamMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (teamId: number) => {
      const res = await fetch(`/api/teams/${teamId}/leave`, { method: 'POST' })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to leave team')
      return json.data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teams'] }),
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
  updated_at?: string
  cover_image_url?: string | null
  coverImage?: string | null
  thumbnail?: string | null
  thumbnail_url?: string | null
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

export function useModelsQuery(q?: Ref<string>, mine?: Ref<boolean> | boolean) {
  return useQuery({
    queryKey: computed(() => ['models', q?.value ?? '', Boolean(toValue(mine))]),
    queryFn: async () => {
      const search = new URLSearchParams()
      if (q?.value?.trim()) search.set('q', q.value.trim())
      if (toValue(mine)) search.set('mine', '1')
      const qs = search.toString() ? `?${search.toString()}` : ''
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

export function useUpdateModelMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: {
      slug: string
      owner?: string
      title?: string
      summary?: string | null
      framework?: string
      task_type?: string
      license?: string
      visibility?: 'public' | 'private'
    }) => {
      const { slug, owner, ...patch } = payload
      const qs = owner ? `?owner=${encodeURIComponent(owner)}` : ''
      const res = await fetch(`/api/models/${encodeURIComponent(slug)}${qs}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to update model')
      return json.data.model as ModelItem
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['models'] })
    },
  })
}

export function useDeleteModelMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { slug: string; owner?: string }) => {
      const qs = payload.owner ? `?owner=${encodeURIComponent(payload.owner)}` : ''
      const res = await fetch(`/api/models/${encodeURIComponent(payload.slug)}${qs}`, {
        method: 'DELETE',
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to delete model')
      return json.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['models'] })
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
  owner_id?: string
  owner_name: string
  lesson_count: number
  created_at: string
  updated_at?: string
  learning_outcomes?: string[]
  prerequisites?: string[]
  estimated_hours?: number | null
  progress?: { completed: number; total: number }
  cover_image_url?: string | null
  coverImage?: string | null
  thumbnail?: string | null
  thumbnail_url?: string | null
}

export type Course = CourseItem

export interface LessonQuizQuestion {
  id: number
  lesson_id: number
  sort_order: number
  prompt_md: string
  kind: 'single' | 'multi'
  options: string[]
}

export interface AdminQuizQuestion extends LessonQuizQuestion {
  correct_indices: number[]
  explanation_md?: string | null
}

export interface QuizQuestionResult {
  question_id: number
  correct: boolean
  selected: number[]
  correct_indices: number[]
  explanation_md?: string | null
}

export interface QuizSubmitResponse {
  score: number
  total: number
  passed: boolean
  results: QuizQuestionResult[]
  completed: boolean
  progress: { completed: number; total: number }
}

export interface QuizQuestionPayload {
  prompt_md: string
  kind: 'single' | 'multi'
  options: string[]
  correct_indices: number[]
  explanation_md?: string | null
  sort_order?: number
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
  dataset?: EntityRef | null
  benchmark?: EntityRef | null
  notebook?: EntityRef | null
  video_provider?: 'youtube' | 'vimeo' | null
  video_id?: string | null
  duration_minutes?: number | null
  completed?: boolean
  quiz_count?: number
  quiz_questions?: LessonQuizQuestion[]
}

export function useCoursesQuery(
  q?: MaybeRefOrGetter<string | undefined>,
  limit?: MaybeRefOrGetter<number | undefined>
) {
  return useQuery({
    queryKey: computed(() => ['courses', toValue(q)?.trim() ?? '', toValue(limit) ?? 0]),
    queryFn: async () => {
      const search = new URLSearchParams()
      const term = toValue(q)?.trim()
      const lim = toValue(limit)
      if (term) search.set('q', term)
      if (lim) search.set('limit', String(lim))
      const qs = search.toString() ? `?${search.toString()}` : ''
      const res = await fetch(`/api/courses${qs}`)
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

export interface CreateCoursePayload {
  title: string
  slug?: string
  summary?: string | null
  level?: 'beginner' | 'intermediate' | 'advanced'
  status?: 'published' | 'draft'
}

export interface UpdateCoursePayload {
  slug: string
  title?: string
  summary?: string | null
  level?: 'beginner' | 'intermediate' | 'advanced' | string
  status?: 'published' | 'draft' | string
  learning_outcomes?: string[]
  prerequisites?: string[]
  estimated_hours?: number | null
}

export interface CourseLessonPayload {
  title: string
  slug?: string
  content_md: string
  sort_order?: number
  dataset_id?: number | null
  benchmark_id?: number | null
  notebook_id?: number | null
  video_url?: string | null
  duration_minutes?: number | null
}

async function courseMutateJson(url: string, method: string, body?: unknown, fallbackError = 'Course request failed') {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const json = await res.json().catch(() => null)
  if (!res.ok || !json?.ok) throw new Error(json?.error?.message || fallbackError)
  return json.data
}

export function useCreateCourseMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: CreateCoursePayload) => {
      const data = await courseMutateJson('/api/courses', 'POST', payload, 'Failed to create course')
      return (data?.course ?? data) as CourseItem
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['courses'] })
    },
  })
}

export function useUpdateCourseMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ slug, ...body }: UpdateCoursePayload) => {
      const data = await courseMutateJson(
        `/api/courses/${encodeURIComponent(slug)}`,
        'PATCH',
        body,
        'Failed to update course'
      )
      return (data?.course ?? data) as CourseItem
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['courses'] })
      queryClient.invalidateQueries({ queryKey: ['courses', 'detail', vars.slug] })
    },
  })
}

export function useDeleteCourseMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (slug: string) =>
      courseMutateJson(`/api/courses/${encodeURIComponent(slug)}`, 'DELETE', undefined, 'Failed to delete course'),
    onSuccess: (_d, slug) => {
      queryClient.invalidateQueries({ queryKey: ['courses'] })
      queryClient.invalidateQueries({ queryKey: ['courses', 'detail', slug] })
    },
  })
}

export function useAddCourseLessonMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ slug, ...body }: { slug: string } & CourseLessonPayload) => {
      const data = await courseMutateJson(
        `/api/courses/${encodeURIComponent(slug)}/lessons`,
        'POST',
        body,
        'Failed to add lesson'
      )
      return (data?.lesson ?? data) as CourseLesson
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['courses'] })
      queryClient.invalidateQueries({ queryKey: ['courses', 'detail', vars.slug] })
    },
  })
}

export function useUpdateCourseLessonMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ slug, lessonId, ...body }: { slug: string; lessonId: number } & Partial<CourseLessonPayload>) => {
      const data = await courseMutateJson(
        `/api/courses/${encodeURIComponent(slug)}/lessons/${lessonId}`,
        'PATCH',
        body,
        'Failed to update lesson'
      )
      return (data?.lesson ?? data) as CourseLesson
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['courses'] })
      queryClient.invalidateQueries({ queryKey: ['courses', 'detail', vars.slug] })
    },
  })
}

export function useDeleteCourseLessonMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { slug: string; lessonId: number }) =>
      courseMutateJson(
        `/api/courses/${encodeURIComponent(payload.slug)}/lessons/${payload.lessonId}`,
        'DELETE',
        undefined,
        'Failed to delete lesson'
      ),
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['courses'] })
      queryClient.invalidateQueries({ queryKey: ['courses', 'detail', vars.slug] })
    },
  })
}

function invalidateCourseQuizQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  slug: string,
  lessonId?: number
) {
  queryClient.invalidateQueries({ queryKey: ['courses'] })
  queryClient.invalidateQueries({ queryKey: ['course', slug] })
  queryClient.invalidateQueries({ queryKey: ['courses', 'detail', slug] })
  if (typeof lessonId === 'number') {
    queryClient.invalidateQueries({ queryKey: ['courses', 'quiz', 'admin', slug, lessonId] })
  }
}

export function useSubmitLessonQuizMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { slug: string; lessonId: number; answers: Record<string, number[]> }) => {
      const data = await courseMutateJson(
        `/api/courses/${encodeURIComponent(payload.slug)}/lessons/${payload.lessonId}/quiz`,
        'POST',
        { answers: payload.answers },
        'Failed to submit quiz'
      )
      return data as QuizSubmitResponse
    },
    onSuccess: (_d, vars) => {
      invalidateCourseQuizQueries(queryClient, vars.slug)
    },
  })
}

export function useAdminLessonQuizQuery(
  slug: MaybeRefOrGetter<string>,
  lessonId: MaybeRefOrGetter<number | null | undefined>
) {
  return useQuery({
    queryKey: computed(() => ['courses', 'quiz', 'admin', toValue(slug), toValue(lessonId)]),
    enabled: computed(() => {
      const s = toValue(slug)
      const id = toValue(lessonId)
      return Boolean(s) && typeof id === 'number' && id > 0
    }),
    queryFn: async () => {
      const s = toValue(slug)
      const id = toValue(lessonId)
      const res = await fetch(`/api/courses/${encodeURIComponent(s)}/lessons/${id}/quiz/admin`)
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to load quiz questions')
      const raw = json.data
      const list = Array.isArray(raw) ? raw : (raw?.questions ?? raw?.items ?? [])
      return list as AdminQuizQuestion[]
    },
  })
}

export function useCreateQuizQuestionMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ slug, lessonId, ...body }: { slug: string; lessonId: number } & QuizQuestionPayload) => {
      const data = await courseMutateJson(
        `/api/courses/${encodeURIComponent(slug)}/lessons/${lessonId}/quiz/questions`,
        'POST',
        body,
        'Failed to create quiz question'
      )
      return (data?.question ?? data) as AdminQuizQuestion
    },
    onSuccess: (_d, vars) => {
      invalidateCourseQuizQueries(queryClient, vars.slug, vars.lessonId)
    },
  })
}

export function useUpdateQuizQuestionMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      slug,
      lessonId,
      questionId,
      ...body
    }: { slug: string; lessonId: number; questionId: number } & Partial<QuizQuestionPayload>) => {
      const data = await courseMutateJson(
        `/api/courses/${encodeURIComponent(slug)}/lessons/${lessonId}/quiz/questions/${questionId}`,
        'PATCH',
        body,
        'Failed to update quiz question'
      )
      return (data?.question ?? data) as AdminQuizQuestion
    },
    onSuccess: (_d, vars) => {
      invalidateCourseQuizQueries(queryClient, vars.slug, vars.lessonId)
    },
  })
}

export function useDeleteQuizQuestionMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { slug: string; lessonId: number; questionId: number }) =>
      courseMutateJson(
        `/api/courses/${encodeURIComponent(payload.slug)}/lessons/${payload.lessonId}/quiz/questions/${payload.questionId}`,
        'DELETE',
        undefined,
        'Failed to delete quiz question'
      ),
    onSuccess: (_d, vars) => {
      invalidateCourseQuizQueries(queryClient, vars.slug, vars.lessonId)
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

export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/notifications/read-all', { method: 'POST' })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to mark all notifications read')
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


function useFollowMutationFactory(method: 'POST' | 'DELETE') {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/researchers/${encodeURIComponent(id)}/follow`, { method })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message || 'Failed to update follow')
      return json.data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['researcher-profile'] }),
  })
}

export function useFollowResearcherMutation() {
  return useFollowMutationFactory('POST')
}

export function useUnfollowResearcherMutation() {
  return useFollowMutationFactory('DELETE')
}

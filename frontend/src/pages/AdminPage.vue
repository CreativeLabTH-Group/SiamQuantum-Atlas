<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  ExternalLink,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useCategoriesQuery,
  useAdminSubmissionsQuery,
  useAdminUpdateSubmissionMutation,
  useAdminUsersQuery,
  useAdminAuditLogQuery,
  useAdminDatasetsQuery,
  useAdminModerateDatasetMutation,
  useAdminBenchmarksQuery,
  useAdminUpdateBenchmarkMutation,
  useAdminBenchmarkSubmissionsQuery,
  useAdminModerateSubmissionMutation,
  useAdminModelsQuery,
  useModerateModelMutation,
  useAdminNotebooksQuery,
  useModerateNotebookMutation,
  type AdminModerationStatus,
  type AdminSubmission,
} from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import Tabs from '@/components/ui/Tabs.vue'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { t } from '@/composables/useLocale'
import { formatDate, formatDateTime } from '@/lib/format'
import { THAI_PROVINCES } from '@/lib/provinces'
import { getTagVariant } from '@/lib/tagStyle'

type AdminTab =
  | 'submissions'
  | 'datasets'
  | 'models'
  | 'notebooks'
  | 'benchmarks'
  | 'benchSubmissions'
  | 'access'
  | 'audit'

interface AdminTabItem {
  value: AdminTab
  label: string
  count?: number
}

const { data: authUser, isPending: authPending } = useAuthUserQuery()
const isAdmin = computed(() => authUser.value?.role === 'admin')

const activeTab = ref<AdminTab>('submissions')
const status = ref('pending')
const category = ref('all')
const userSearch = ref('')
const actionError = ref('')

const {
  data: submissions,
  isPending: isSubmissionsPending,
  isError: isSubmissionsError,
  error: submissionsError,
  refetch: refetchSubmissions,
  isFetching: isSubmissionsFetching,
} = useAdminSubmissionsQuery(status, category, isAdmin)
const { mutateAsync: patchAdminSubmission, isPending: isUpdatingSubmission } =
  useAdminUpdateSubmissionMutation()

const {
  data: adminUsers,
  isPending: isUsersPending,
  isError: isUsersError,
  error: usersError,
  refetch: refetchUsers,
  isFetching: isUsersFetching,
} = useAdminUsersQuery(isAdmin, userSearch)

const {
  data: auditLog,
  isPending: isAuditPending,
  isError: isAuditError,
  error: auditError,
  refetch: refetchAudit,
  isFetching: isAuditFetching,
} = useAdminAuditLogQuery(isAdmin)

const {
  data: adminDatasets,
  isPending: isDatasetsPending,
  isError: isDatasetsError,
  error: datasetsError,
  refetch: refetchDatasets,
  isFetching: isDatasetsFetching,
} = useAdminDatasetsQuery(isAdmin)
const { mutateAsync: moderateDataset, isPending: isModeratingDataset } =
  useAdminModerateDatasetMutation()

const {
  data: adminModels,
  isPending: isModelsPending,
  isError: isModelsError,
  error: modelsError,
  refetch: refetchModels,
  isFetching: isModelsFetching,
} = useAdminModelsQuery(undefined, isAdmin)
const { mutateAsync: moderateModel, isPending: isModeratingModel } = useModerateModelMutation()

const {
  data: adminNotebooks,
  isPending: isNotebooksPending,
  isError: isNotebooksError,
  error: notebooksError,
  refetch: refetchNotebooks,
  isFetching: isNotebooksFetching,
} = useAdminNotebooksQuery(undefined, isAdmin)
const { mutateAsync: moderateNotebook, isPending: isModeratingNotebook } =
  useModerateNotebookMutation()

const {
  data: adminBenchmarks,
  isPending: isBenchmarksPending,
  isError: isBenchmarksError,
  error: benchmarksError,
  refetch: refetchBenchmarks,
  isFetching: isBenchmarksFetching,
} = useAdminBenchmarksQuery(isAdmin)
const { mutateAsync: updateBenchmark, isPending: isUpdatingBenchmark } =
  useAdminUpdateBenchmarkMutation()

const {
  data: adminBenchSubs,
  isPending: isBenchSubsPending,
  isError: isBenchSubsError,
  error: benchSubsError,
  refetch: refetchBenchSubs,
  isFetching: isBenchSubsFetching,
} = useAdminBenchmarkSubmissionsQuery(isAdmin)
const { mutateAsync: moderateBenchSub, isPending: isModeratingBenchSub } =
  useAdminModerateSubmissionMutation()

const { data: apiCategories } = useCategoriesQuery()

const errorMessage = computed(() => messageOf(submissionsError.value))
const adminCount = computed(() => (adminUsers.value ?? []).filter((user) => user.role === 'admin').length)

const statusOptions = computed(() => [
  { value: 'all', label: t('All Statuses') },
  { value: 'pending', label: t('Pending') },
  { value: 'approved', label: t('Approved') },
  { value: 'rejected', label: t('Rejected') },
])

const categories = computed(() => {
  const names = new Set<string>()
  for (const cat of apiCategories.value ?? []) {
    if (cat.name?.trim()) names.add(cat.name.trim())
  }
  for (const sub of submissions.value ?? []) {
    if (sub.category?.trim()) names.add(sub.category.trim())
  }
  return Array.from(names).sort((a, b) => a.localeCompare(b))
})

const pendingSubmissionCount = computed(
  () => (submissions.value ?? []).filter((item) => item.status === 'pending').length
)
const pendingDatasetCount = computed(
  () => (adminDatasets.value ?? []).filter((item) => item.moderation_status === 'pending').length
)
const pendingModelCount = computed(
  () => (adminModels.value ?? []).filter((item) => item.moderation_status === 'pending').length
)
const pendingNotebookCount = computed(
  () => (adminNotebooks.value ?? []).filter((item) => item.moderation_status === 'pending').length
)
const pendingBenchmarkCount = computed(
  () => (adminBenchmarks.value ?? []).filter((item) => item.status === 'draft').length
)
const pendingScoreCount = computed(
  () =>
    (adminBenchSubs.value ?? []).filter(
      (item) => item.status === 'queued' || item.status === 'pending'
    ).length
)

function countOrUndefined(count: number) {
  return count > 0 ? count : undefined
}

const adminTabs = computed<AdminTabItem[]>(() => [
  { value: 'submissions', label: t('Submissions'), count: countOrUndefined(pendingSubmissionCount.value) },
  { value: 'datasets', label: t('Datasets'), count: countOrUndefined(pendingDatasetCount.value) },
  { value: 'models', label: t('Models'), count: countOrUndefined(pendingModelCount.value) },
  { value: 'notebooks', label: t('Notebooks'), count: countOrUndefined(pendingNotebookCount.value) },
  { value: 'benchmarks', label: t('Benchmarks'), count: countOrUndefined(pendingBenchmarkCount.value) },
  { value: 'benchSubmissions', label: t('Scores'), count: countOrUndefined(pendingScoreCount.value) },
  { value: 'access', label: t('Access Control') },
  { value: 'audit', label: t('Audit Log') },
])

function selectTab(value: string) {
  activeTab.value = value as AdminTab
  actionError.value = ''
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : t('Unknown error')
}

function localizeStatus(value?: string | null): string {
  switch ((value || 'pending').toLowerCase()) {
    case 'pending':
      return t('Pending')
    case 'approved':
      return t('Approved')
    case 'rejected':
      return t('Rejected')
    case 'hidden':
      return t('Hidden')
    case 'flagged':
      return t('Flagged')
    case 'active':
      return t('Active')
    case 'closed':
      return t('Closed')
    case 'draft':
      return t('Draft')
    case 'scored':
      return t('Scored')
    case 'disqualified':
      return t('Disqualified')
    case 'queued':
      return t('Queued')
    case 'completed':
      return t('Completed')
    case 'processing':
      return t('Processing')
    case 'failed':
      return t('Failed')
    default:
      return value || '—'
  }
}

function localizeCategory(value: string): string {
  switch (value.trim()) {
    case 'Quantum Computing':
      return t('Quantum Computing')
    case 'Research':
      return t('Research')
    case 'News':
      return t('News')
    case 'Research Paper':
      return t('Research Paper')
    case 'Paper':
      return t('Paper')
    case 'Article':
      return t('Article')
    case 'Video':
      return t('Video')
    case 'Lecture':
      return t('Lecture')
    case 'Publication':
      return t('Publication')
    case 'University':
      return t('University')
    case 'Event':
      return t('Event')
    default:
      return value
  }
}

function localizeDomain(value: string): string {
  switch (value.trim()) {
    case 'general':
    case 'General':
      return t('General')
    case 'error-correction':
      return t('Error Correction')
    case 'quantum-chemistry':
      return t('Quantum Chemistry')
    case 'quantum-communication':
      return t('Quantum Communication')
    case 'quantum-computing':
      return t('Quantum Computing')
    case 'quantum-education':
      return t('Quantum Education')
    case 'quantum-machine-learning':
      return t('Quantum Machine Learning')
    case 'quantum-optimization':
      return t('Quantum Optimization')
    case 'quantum-sensing':
      return t('Quantum Sensing')
    case 'quantum-simulation':
      return t('Quantum Simulation')
    case 'not_applicable':
      return t('Not applicable')
    default:
      return value
  }
}

function localizeFramework(value: string): string {
  switch (value.trim().toLowerCase()) {
    case 'qiskit':
      return t('qiskit')
    case 'pennylane':
      return t('pennylane')
    case 'cirq':
      return t('cirq')
    case 'pytorch':
      return t('pytorch')
    case 'tensorflow':
      return t('tensorflow')
    case 'jax':
      return t('jax')
    case 'onnx':
      return t('onnx')
    default:
      return value
  }
}

function localizeLanguage(value: string): string {
  switch (value.trim().toLowerCase()) {
    case 'python':
      return t('Python')
    case 'qasm':
      return t('OpenQASM')
    case 'typescript':
      return t('TypeScript')
    default:
      return value
  }
}

function localizeMetric(value: string): string {
  switch (value.trim().toLowerCase()) {
    case 'accuracy':
      return t('Accuracy')
    case 'f1':
      return t('F1 Score')
    case 'rmse':
      return t('RMSE')
    case 'fidelity':
      return t('Fidelity')
    case 'gate_count':
      return t('Gate Count')
    case 'score':
      return t('Score')
    default:
      return value
  }
}

function statusVariant(value?: string | null): 'success' | 'warning' | 'danger' | 'neutral' {
  const normalized = (value || 'pending').toLowerCase()
  if (['approved', 'active', 'completed', 'scored'].includes(normalized)) return 'success'
  if (['rejected', 'hidden', 'closed', 'disqualified', 'failed'].includes(normalized)) return 'danger'
  if (['pending', 'flagged', 'processing', 'queued', 'draft'].includes(normalized)) return 'warning'
  return 'neutral'
}

function visibilityLabel(value?: string | null) {
  if (value === 'public') return t('Public')
  if (value === 'private') return t('Private')
  return value || '—'
}

function roleLabel(value?: string | null) {
  if (value === 'admin') return t('Admin')
  if (value === 'user') return t('User')
  return value || '—'
}

async function patchSubmission(item: AdminSubmission, patch: Record<string, unknown>) {
  actionError.value = ''
  try {
    await patchAdminSubmission({ id: item.id, patch })
  } catch (err: unknown) {
    actionError.value = err instanceof Error && err.message ? err.message : t('Failed to update submission')
  }
}

async function updateProvince(item: AdminSubmission, value: string) {
  await patchSubmission(item, { province_code: value === 'none' ? null : value })
}

async function handleModerateDataset(id: number, patch: Record<string, unknown>) {
  actionError.value = ''
  try {
    await moderateDataset({ id, patch })
  } catch (err: unknown) {
    actionError.value = err instanceof Error && err.message ? err.message : t('Failed to moderate dataset')
  }
}

async function handleModerateModel(id: number, moderation_status: AdminModerationStatus) {
  actionError.value = ''
  try {
    await moderateModel({ id, moderation_status })
  } catch (err: unknown) {
    actionError.value = err instanceof Error && err.message ? err.message : t('Failed to moderate model')
  }
}

async function handleModerateNotebook(id: number, moderation_status: AdminModerationStatus) {
  actionError.value = ''
  try {
    await moderateNotebook({ id, moderation_status })
  } catch (err: unknown) {
    actionError.value = err instanceof Error && err.message ? err.message : t('Failed to moderate notebook')
  }
}

async function handleUpdateBenchmark(id: number, statusValue: 'active' | 'closed') {
  actionError.value = ''
  try {
    await updateBenchmark({ id, patch: { status: statusValue } })
  } catch (err: unknown) {
    actionError.value = err instanceof Error && err.message ? err.message : t('Failed to update benchmark')
  }
}

async function handleModerateBenchSub(id: number, statusValue: 'scored' | 'disqualified') {
  actionError.value = ''
  try {
    await moderateBenchSub({
      id,
      status: statusValue,
      ...(statusValue === 'disqualified'
        ? { error_text: t('Invalidated by admin moderation') }
        : {}),
    })
  } catch (err: unknown) {
    actionError.value =
      err instanceof Error && err.message ? err.message : t('Failed to moderate benchmark submission')
  }
}

const isFetchingData = ref(false)
const fetchMessage = ref('')
const fetchError = ref('')

async function triggerFetch() {
  if (isFetchingData.value) return
  isFetchingData.value = true
  fetchMessage.value = ''
  fetchError.value = ''
  try {
    const res = await fetch('/api/pipeline/ingest', { method: 'POST' })
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Failed to fetch new data'))
    }
    const data = json.data ?? {}
    const inserted = data.inserted ?? 0
    const errors: string[] = Array.isArray(data.errors) ? data.errors : []
    const summary = t('Fetched {inserted} new sources, found {fetched}, YouTube {youtube}, GDELT {gdelt}, Web {web}, duplicates {skipped}, AI filtered {filtered}', {
      inserted,
      fetched: data.fetched ?? 0,
      youtube: data.youtube ?? 0,
      gdelt: data.gdelt ?? 0,
      web: data.web ?? 0,
      skipped: data.skipped ?? 0,
      filtered: data.filtered ?? 0,
    })
    if (!inserted && errors.length) {
      fetchError.value = `${summary} — ${errors.join('; ')}`
    } else {
      const errorHint = errors.join('; ')
      fetchMessage.value = errorHint ? `${summary} — ${errorHint}` : summary
    }
  } catch (err: unknown) {
    fetchError.value = err instanceof Error && err.message ? err.message : t('Failed to fetch new data')
  } finally {
    isFetchingData.value = false
  }
}

const isImporting = ref(false)
const importMessage = ref('')
const importError = ref('')

async function importCorpus() {
  if (isImporting.value) return
  isImporting.value = true
  importMessage.value = ''
  importError.value = ''
  try {
    const res = await fetch('/api/admin/seed-corpus', { method: 'POST' })
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Import failed'))
    }
    const counts = json.data?.tables ?? {}
    importMessage.value = t('Imported {imported} records, sources {sources}, triplets {triplets}', {
      imported: json.data?.imported ?? 0,
      sources: counts.sources ?? 0,
      triplets: counts.triplets ?? 0,
    })
  } catch (err: unknown) {
    importError.value = err instanceof Error && err.message ? err.message : t('Import failed')
  } finally {
    isImporting.value = false
  }
}
</script>

<template>
  <PageShell>
    <div class="w-full select-none pb-6 space-y-6">
      <PageHeader
        :title="t('Admin Review Panel')"
        :description="t('Review submitted research before it is published to the Atlas.')"
      >
        <template #actions>
          <Button
            v-if="isAdmin"
            variant="outline"
            size="sm"
            :disabled="isImporting"
            @click="importCorpus"
           class="min-h-10">
            <Upload class="h-3.5 w-3.5" />
            {{ isImporting ? t('Importing...') : t('Import old corpus') }}
          </Button>
          <Button
            v-if="isAdmin"
            variant="outline"
            size="sm"
            :disabled="isFetchingData"
            @click="triggerFetch"
           class="min-h-10">
            <RefreshCw class="h-3.5 w-3.5" :class="isFetchingData ? 'animate-spin' : ''" />
            {{ isFetchingData ? t('Fetching...') : t('Fetch Now') }}
          </Button>
        </template>
      </PageHeader>

      <Alert v-if="fetchMessage || fetchError" :variant="fetchError ? 'danger' : 'success'">
        {{ fetchError || fetchMessage }}
      </Alert>

      <Alert v-if="importMessage || importError" :variant="importError ? 'danger' : 'success'">
        {{ importError || importMessage }}
      </Alert>

      <div v-if="authPending" class="divide-y divide-subtle" aria-busy="true" aria-hidden="true">
        <div v-for="i in 4" :key="i" class="space-y-2 py-5">
          <Skeleton height="h-3" width="w-40" />
          <Skeleton height="h-5" width="w-2/3" />
          <Skeleton height="h-4" width="w-1/3" />
        </div>
      </div>

      <div v-else-if="!isAdmin" class="py-12 text-center space-y-3">
        <p class="m-0 text-sm font-medium text-secondary">{{ t('Admin access required') }}</p>
        <p class="m-0 text-xs text-muted">
          {{ t('Only accounts with the admin role can review submitted research.') }}
        </p>
        <RouterLink to="/dashboard" class="inline-block no-underline">
          <Button variant="outline" size="sm" class="min-h-10">{{ t('Go to Dashboard') }}</Button>
        </RouterLink>
      </div>

      <template v-else>
        <Tabs
          :model-value="activeTab"
          :tabs="adminTabs"
          :aria-label="t('Admin Panel')"
          @update:model-value="selectTab"
        />

        <Alert v-if="actionError" variant="danger">
          {{ actionError }}
        </Alert>

        <section v-if="activeTab === 'submissions'" :aria-label="t('Submissions moderation')">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-subtle py-4">
            <div class="flex flex-wrap items-center gap-2.5">
              <Select v-model="status">
                <SelectTrigger
                  class="h-10 w-auto min-w-[148px] max-w-full rounded-full border border-subtle bg-surface-card px-3.5 text-base md:text-sm font-sans text-primary hover:bg-surface-hover"
                  :aria-label="t('Status')"
                >
                  <SelectValue :placeholder="t('All Statuses')" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="option in statusOptions" :key="option.value" :value="option.value">
                    {{ option.label }}
                  </SelectItem>
                </SelectContent>
              </Select>

              <Select v-model="category">
                <SelectTrigger
                  class="h-10 w-auto min-w-[180px] max-w-full rounded-full border border-subtle bg-surface-card px-3.5 text-base md:text-sm font-sans text-primary hover:bg-surface-hover"
                  :aria-label="t('Category')"
                >
                  <SelectValue :placeholder="t('All Categories')" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{{ t('All Categories') }}</SelectItem>
                  <SelectItem v-for="item in categories" :key="item" :value="item">
                    {{ localizeCategory(item) }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button
              variant="outline"
              size="sm"
              :disabled="isSubmissionsFetching"
              @click="refetchSubmissions()"
             class="min-h-10">
              <RefreshCw class="h-3.5 w-3.5" :class="isSubmissionsFetching ? 'animate-spin' : ''" />
              {{ isSubmissionsFetching ? t('Refreshing...') : t('Refresh') }}
            </Button>
          </div>

          <div v-if="isSubmissionsPending" class="divide-y divide-subtle" aria-busy="true" aria-hidden="true">
            <div v-for="i in 4" :key="i" class="space-y-2 py-5">
              <Skeleton height="h-3" width="w-44" />
              <Skeleton height="h-5" width="w-2/3" />
              <Skeleton height="h-4" width="w-1/3" />
            </div>
          </div>

          <Alert v-else-if="isSubmissionsError" variant="danger" class="mt-4" :title="t('Unable to load submissions')">
            {{ errorMessage }}
          </Alert>

          <div v-else-if="!submissions?.length" class="py-12 text-center">
            <p class="m-0 text-sm font-medium text-secondary">{{ t('No submissions match the current filters') }}</p>
            <p class="mt-1 m-0 text-xs text-muted">{{ t('Try changing the status or category filter.') }}</p>
          </div>

          <div v-else class="divide-y divide-subtle">
            <div
              v-for="item in submissions"
              :key="item.id"
              class="flex flex-col gap-4 py-5 transition-colors hover:bg-white/[0.02] lg:flex-row lg:items-center lg:justify-between"
            >
              <div class="min-w-0 flex-1 space-y-2">
                <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-sqa-text-muted tabular-nums">
                  <span class="font-mono">#{{ item.id }}</span>
                  <span aria-hidden="true">·</span>
                  <span>{{ formatDate(item.created_at) }}</span>
                  <template v-if="item.submitted_by">
                    <span aria-hidden="true">·</span>
                    <span class="max-w-[180px] truncate">{{ item.submitted_by }}</span>
                  </template>
                  <Badge :variant="statusVariant(item.status)" size="sm">
                    {{ localizeStatus(item.status) }}
                  </Badge>
                  <Badge v-if="item.analysis_status" :variant="statusVariant(item.analysis_status)" size="sm">
                    {{ localizeStatus(item.analysis_status) }}
                  </Badge>
                </div>

                <h2 class="m-0 break-words text-[16px] font-semibold leading-snug text-sqa-text-primary">
                  {{ item.title || item.source_url || '—' }}
                </h2>

                <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <Badge :variant="getTagVariant(item.category || 'uncategorized')" size="sm">
                    {{ item.category ? localizeCategory(item.category) : t('Uncategorized') }}
                  </Badge>
                  <a
                    v-if="item.source_url"
                    :href="item.source_url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex min-h-10 max-w-[260px] items-center gap-1 whitespace-nowrap text-xs font-medium text-accent no-underline transition-colors hover:underline"
                  >
                    <span class="truncate">{{ t('Open Source') }}</span>
                    <ExternalLink class="h-3.5 w-3.5 shrink-0" />
                  </a>
                  <div class="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 sm:w-auto">
                    <span class="text-xs font-medium text-secondary">{{ t('Province') }}</span>
                    <Select
                      :model-value="item.province_code ?? 'none'"
                      @update:model-value="(value) => updateProvince(item, String(value))"
                    >
                      <SelectTrigger
                        class="h-10 w-full min-w-0 max-w-full overflow-hidden rounded-full border border-subtle bg-surface-card px-3.5 text-base md:text-sm whitespace-nowrap [&>span]:min-w-0 [&>span]:block [&>span]:truncate [&>span]:whitespace-nowrap sm:w-[240px] sm:min-w-[200px]"
                        :aria-label="t('Province')"
                      >
                        <SelectValue :placeholder="t('Not specified (country-level)')" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">{{ t('Not specified (country-level)') }}</SelectItem>
                        <SelectItem v-for="province in THAI_PROVINCES" :key="province" :value="province">
                          {{ province }}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <div class="flex shrink-0 flex-wrap items-center gap-2">
                <Button
                  v-if="item.status !== 'approved'"
                  variant="primary"
                  size="sm"
                  :disabled="isUpdatingSubmission"
                  @click="patchSubmission(item, { status: 'approved' })"
                 class="min-h-10">
                  {{ t('Approve') }}
                </Button>
                <Button
                  v-if="item.status !== 'rejected'"
                  variant="danger"
                  size="sm"
                  :disabled="isUpdatingSubmission"
                  @click="patchSubmission(item, { status: 'rejected' })"
                 class="min-h-10">
                  {{ t('Reject') }}
                </Button>
                <Button
                  v-if="item.analysis_status !== 'completed'"
                  variant="outline"
                  size="sm"
                  :disabled="isUpdatingSubmission"
                  @click="patchSubmission(item, { analysis_status: 'completed' })"
                 class="min-h-10">
                  {{ t('Mark Completed') }}
                </Button>
                <Button
                  v-else
                  variant="outline"
                  size="sm"
                  :disabled="isUpdatingSubmission"
                  @click="patchSubmission(item, { analysis_status: 'processing' })"
                 class="min-h-10">
                  {{ t('Set Processing') }}
                </Button>
              </div>
            </div>
          </div>
        </section>

        <section v-else-if="activeTab === 'datasets'" :aria-label="t('Datasets moderation')">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-subtle py-4">
            <span class="text-xs text-sqa-text-muted tabular-nums">
              {{ adminDatasets?.length ?? 0 }} {{ t('records') }}
            </span>
            <Button variant="outline" size="sm" :disabled="isDatasetsFetching" @click="refetchDatasets()" class="min-h-10">
              <RefreshCw class="h-3.5 w-3.5" :class="isDatasetsFetching ? 'animate-spin' : ''" />
              {{ isDatasetsFetching ? t('Refreshing...') : t('Refresh') }}
            </Button>
          </div>

          <div v-if="isDatasetsPending" class="divide-y divide-subtle" aria-busy="true" aria-hidden="true">
            <div v-for="i in 4" :key="i" class="space-y-2 py-5">
              <Skeleton height="h-3" width="w-48" />
              <Skeleton height="h-5" width="w-2/3" />
              <Skeleton height="h-4" width="w-1/3" />
            </div>
          </div>
          <Alert v-else-if="isDatasetsError" variant="danger" class="mt-4" :title="t('Unable to load records')">
            {{ messageOf(datasetsError) }}
          </Alert>
          <div v-else-if="!adminDatasets?.length" class="py-12 text-center">
            <p class="m-0 text-sm font-medium text-secondary">{{ t('No datasets found.') }}</p>
          </div>
          <div v-else class="divide-y divide-subtle">
            <div
              v-for="ds in adminDatasets"
              :key="ds.id"
              class="flex flex-col gap-4 py-5 transition-colors hover:bg-white/[0.02] lg:flex-row lg:items-center lg:justify-between"
            >
              <div class="min-w-0 flex-1 space-y-2">
                <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-sqa-text-muted tabular-nums">
                  <span class="font-mono">#{{ ds.id }}</span>
                  <span aria-hidden="true">·</span>
                  <span>{{ formatDate(ds.updated_at || ds.created_at) }}</span>
                  <span aria-hidden="true">·</span>
                  <span class="max-w-[220px] truncate font-mono">/{{ ds.slug }}</span>
                  <Badge :variant="statusVariant(ds.moderation_status)" size="sm">
                    {{ localizeStatus(ds.moderation_status) }}
                  </Badge>
                  <Badge :variant="getTagVariant(String(ds.visibility || ''))" size="sm">
                    {{ visibilityLabel(ds.visibility) }}
                  </Badge>
                </div>
                <h2 class="m-0 break-words text-[16px] font-semibold leading-snug text-sqa-text-primary">
                  {{ ds.title }}
                </h2>
                <div class="flex flex-wrap items-center gap-2 text-xs text-secondary">
                  <span v-if="ds.owner_name" class="max-w-[220px] truncate">{{ ds.owner_name }}</span>
                  <Badge v-if="ds.domain" :variant="getTagVariant(String(ds.domain))" size="sm">
                    {{ localizeDomain(String(ds.domain)) }}
                  </Badge>
                </div>
              </div>
              <div class="flex shrink-0 flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  :disabled="isModeratingDataset"
                  @click="handleModerateDataset(ds.id, { moderation_status: 'approved', visibility: 'public' })"
                 class="min-h-10">
                  {{ t('Approve') }}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  :disabled="isModeratingDataset"
                  @click="handleModerateDataset(ds.id, { moderation_status: 'hidden' })"
                 class="min-h-10">
                  {{ t('Hide') }}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  :disabled="isModeratingDataset"
                  @click="handleModerateDataset(ds.id, { moderation_status: 'rejected' })"
                 class="min-h-10">
                  {{ t('Reject') }}
                </Button>
              </div>
            </div>
          </div>
        </section>

        <section v-else-if="activeTab === 'models'" :aria-label="t('Models moderation')">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-subtle py-4">
            <span class="text-xs text-sqa-text-muted tabular-nums">
              {{ adminModels?.length ?? 0 }} {{ t('records') }}
            </span>
            <Button variant="outline" size="sm" :disabled="isModelsFetching" @click="refetchModels()" class="min-h-10">
              <RefreshCw class="h-3.5 w-3.5" :class="isModelsFetching ? 'animate-spin' : ''" />
              {{ isModelsFetching ? t('Refreshing...') : t('Refresh') }}
            </Button>
          </div>

          <div v-if="isModelsPending" class="divide-y divide-subtle" aria-busy="true" aria-hidden="true">
            <div v-for="i in 4" :key="i" class="space-y-2 py-5">
              <Skeleton height="h-3" width="w-48" />
              <Skeleton height="h-5" width="w-2/3" />
              <Skeleton height="h-4" width="w-1/3" />
            </div>
          </div>
          <Alert v-else-if="isModelsError" variant="danger" class="mt-4" :title="t('Unable to load records')">
            {{ messageOf(modelsError) }}
          </Alert>
          <div v-else-if="!adminModels?.length" class="py-12 text-center">
            <p class="m-0 text-sm font-medium text-secondary">{{ t('No models found.') }}</p>
          </div>
          <div v-else class="divide-y divide-subtle">
            <div
              v-for="m in adminModels"
              :key="m.id"
              class="flex flex-col gap-4 py-5 transition-colors hover:bg-white/[0.02] lg:flex-row lg:items-center lg:justify-between"
            >
              <div class="min-w-0 flex-1 space-y-2">
                <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-sqa-text-muted tabular-nums">
                  <span class="font-mono">#{{ m.id }}</span>
                  <span aria-hidden="true">·</span>
                  <span>{{ formatDate(m.updated_at || m.created_at) }}</span>
                  <span aria-hidden="true">·</span>
                  <span class="max-w-[220px] truncate font-mono">/{{ m.slug }}</span>
                  <Badge :variant="statusVariant(m.moderation_status || 'pending')" size="sm">
                    {{ localizeStatus(m.moderation_status || 'pending') }}
                  </Badge>
                  <Badge :variant="getTagVariant(String(m.visibility || ''))" size="sm">
                    {{ visibilityLabel(m.visibility) }}
                  </Badge>
                </div>
                <h2 class="m-0 break-words text-[16px] font-semibold leading-snug text-sqa-text-primary">
                  {{ m.title }}
                </h2>
                <div class="flex flex-wrap items-center gap-2 text-xs text-secondary">
                  <span v-if="m.owner_name" class="max-w-[220px] truncate">{{ m.owner_name }}</span>
                  <Badge v-if="m.framework" :variant="getTagVariant(String(m.framework))" size="sm">
                    {{ localizeFramework(String(m.framework)) }}
                  </Badge>
                </div>
              </div>
              <div class="flex shrink-0 flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  :disabled="isModeratingModel"
                  @click="handleModerateModel(m.id, 'approved')"
                 class="min-h-10">
                  {{ t('Approve') }}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  :disabled="isModeratingModel"
                  @click="handleModerateModel(m.id, 'flagged')"
                 class="min-h-10">
                  {{ t('Flag') }}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  :disabled="isModeratingModel"
                  @click="handleModerateModel(m.id, 'rejected')"
                 class="min-h-10">
                  {{ t('Reject') }}
                </Button>
              </div>
            </div>
          </div>
        </section>

        <section v-else-if="activeTab === 'notebooks'" :aria-label="t('Notebooks moderation')">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-subtle py-4">
            <span class="text-xs text-sqa-text-muted tabular-nums">
              {{ adminNotebooks?.length ?? 0 }} {{ t('records') }}
            </span>
            <Button variant="outline" size="sm" :disabled="isNotebooksFetching" @click="refetchNotebooks()" class="min-h-10">
              <RefreshCw class="h-3.5 w-3.5" :class="isNotebooksFetching ? 'animate-spin' : ''" />
              {{ isNotebooksFetching ? t('Refreshing...') : t('Refresh') }}
            </Button>
          </div>

          <div v-if="isNotebooksPending" class="divide-y divide-subtle" aria-busy="true" aria-hidden="true">
            <div v-for="i in 4" :key="i" class="space-y-2 py-5">
              <Skeleton height="h-3" width="w-48" />
              <Skeleton height="h-5" width="w-2/3" />
              <Skeleton height="h-4" width="w-1/3" />
            </div>
          </div>
          <Alert v-else-if="isNotebooksError" variant="danger" class="mt-4" :title="t('Unable to load records')">
            {{ messageOf(notebooksError) }}
          </Alert>
          <div v-else-if="!adminNotebooks?.length" class="py-12 text-center">
            <p class="m-0 text-sm font-medium text-secondary">{{ t('No notebooks found.') }}</p>
          </div>
          <div v-else class="divide-y divide-subtle">
            <div
              v-for="nb in adminNotebooks"
              :key="nb.id"
              class="flex flex-col gap-4 py-5 transition-colors hover:bg-white/[0.02] lg:flex-row lg:items-center lg:justify-between"
            >
              <div class="min-w-0 flex-1 space-y-2">
                <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-sqa-text-muted tabular-nums">
                  <span class="font-mono">#{{ nb.id }}</span>
                  <span aria-hidden="true">·</span>
                  <span>{{ formatDate(nb.updated_at || nb.created_at) }}</span>
                  <span aria-hidden="true">·</span>
                  <span class="max-w-[220px] truncate font-mono">/{{ nb.slug }}</span>
                  <Badge :variant="statusVariant(nb.moderation_status || 'pending')" size="sm">
                    {{ localizeStatus(nb.moderation_status || 'pending') }}
                  </Badge>
                  <Badge :variant="getTagVariant(String(nb.visibility || ''))" size="sm">
                    {{ visibilityLabel(nb.visibility) }}
                  </Badge>
                </div>
                <h2 class="m-0 break-words text-[16px] font-semibold leading-snug text-sqa-text-primary">
                  {{ nb.title }}
                </h2>
                <div class="flex flex-wrap items-center gap-2 text-xs text-secondary">
                  <span v-if="nb.owner_name" class="max-w-[220px] truncate">{{ nb.owner_name }}</span>
                  <Badge v-if="nb.language" :variant="getTagVariant(String(nb.language))" size="sm">
                    {{ localizeLanguage(String(nb.language)) }}
                  </Badge>
                </div>
              </div>
              <div class="flex shrink-0 flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  :disabled="isModeratingNotebook"
                  @click="handleModerateNotebook(nb.id, 'approved')"
                 class="min-h-10">
                  {{ t('Approve') }}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  :disabled="isModeratingNotebook"
                  @click="handleModerateNotebook(nb.id, 'flagged')"
                 class="min-h-10">
                  {{ t('Flag') }}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  :disabled="isModeratingNotebook"
                  @click="handleModerateNotebook(nb.id, 'rejected')"
                 class="min-h-10">
                  {{ t('Reject') }}
                </Button>
              </div>
            </div>
          </div>
        </section>

        <section v-else-if="activeTab === 'benchmarks'" :aria-label="t('Benchmarks moderation')">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-subtle py-4">
            <span class="text-xs text-sqa-text-muted tabular-nums">
              {{ adminBenchmarks?.length ?? 0 }} {{ t('records') }}
            </span>
            <Button variant="outline" size="sm" :disabled="isBenchmarksFetching" @click="refetchBenchmarks()" class="min-h-10">
              <RefreshCw class="h-3.5 w-3.5" :class="isBenchmarksFetching ? 'animate-spin' : ''" />
              {{ isBenchmarksFetching ? t('Refreshing...') : t('Refresh') }}
            </Button>
          </div>

          <div v-if="isBenchmarksPending" class="divide-y divide-subtle" aria-busy="true" aria-hidden="true">
            <div v-for="i in 4" :key="i" class="space-y-2 py-5">
              <Skeleton height="h-3" width="w-48" />
              <Skeleton height="h-5" width="w-2/3" />
              <Skeleton height="h-4" width="w-1/3" />
            </div>
          </div>
          <Alert v-else-if="isBenchmarksError" variant="danger" class="mt-4" :title="t('Unable to load records')">
            {{ messageOf(benchmarksError) }}
          </Alert>
          <div v-else-if="!adminBenchmarks?.length" class="py-12 text-center">
            <p class="m-0 text-sm font-medium text-secondary">{{ t('No benchmarks found.') }}</p>
          </div>
          <div v-else class="divide-y divide-subtle">
            <div
              v-for="bm in adminBenchmarks"
              :key="bm.id"
              class="flex flex-col gap-4 py-5 transition-colors hover:bg-white/[0.02] lg:flex-row lg:items-center lg:justify-between"
            >
              <div class="min-w-0 flex-1 space-y-2">
                <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-sqa-text-muted tabular-nums">
                  <span class="font-mono">#{{ bm.id }}</span>
                  <span aria-hidden="true">·</span>
                  <span>{{ formatDate(bm.updated_at || bm.created_at) }}</span>
                  <span aria-hidden="true">·</span>
                  <span class="max-w-[220px] truncate font-mono">/{{ bm.slug }}</span>
                  <Badge :variant="statusVariant(bm.status)" size="sm">
                    {{ localizeStatus(bm.status) }}
                  </Badge>
                </div>
                <h2 class="m-0 break-words text-[16px] font-semibold leading-snug text-sqa-text-primary">
                  {{ bm.title }}
                </h2>
                <div class="flex flex-wrap items-center gap-2 text-xs text-secondary">
                  <Badge v-if="bm.metric_name" :variant="getTagVariant(String(bm.metric_name))" size="sm">
                    {{ localizeMetric(String(bm.metric_name)) }}
                  </Badge>
                  <span class="tabular-nums text-sqa-text-muted">
                    {{ bm.submission_count ?? 0 }} {{ t('submissions') }}
                  </span>
                </div>
              </div>
              <div class="flex shrink-0 flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  :disabled="isUpdatingBenchmark"
                  @click="handleUpdateBenchmark(bm.id, 'active')"
                 class="min-h-10">
                  {{ t('Activate') }}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  :disabled="isUpdatingBenchmark"
                  @click="handleUpdateBenchmark(bm.id, 'closed')"
                 class="min-h-10">
                  {{ t('Close') }}
                </Button>
              </div>
            </div>
          </div>
        </section>

        <section v-else-if="activeTab === 'benchSubmissions'" :aria-label="t('Benchmark scores moderation')">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-subtle py-4">
            <span class="text-xs text-sqa-text-muted tabular-nums">
              {{ adminBenchSubs?.length ?? 0 }} {{ t('records') }}
            </span>
            <Button variant="outline" size="sm" :disabled="isBenchSubsFetching" @click="refetchBenchSubs()" class="min-h-10">
              <RefreshCw class="h-3.5 w-3.5" :class="isBenchSubsFetching ? 'animate-spin' : ''" />
              {{ isBenchSubsFetching ? t('Refreshing...') : t('Refresh') }}
            </Button>
          </div>

          <div v-if="isBenchSubsPending" class="divide-y divide-subtle" aria-busy="true" aria-hidden="true">
            <div v-for="i in 4" :key="i" class="space-y-2 py-5">
              <Skeleton height="h-3" width="w-48" />
              <Skeleton height="h-5" width="w-2/3" />
              <Skeleton height="h-4" width="w-1/3" />
            </div>
          </div>
          <Alert v-else-if="isBenchSubsError" variant="danger" class="mt-4" :title="t('Unable to load records')">
            {{ messageOf(benchSubsError) }}
          </Alert>
          <div v-else-if="!adminBenchSubs?.length" class="py-12 text-center">
            <p class="m-0 text-sm font-medium text-secondary">{{ t('No benchmark submissions found.') }}</p>
          </div>
          <div v-else class="divide-y divide-subtle">
            <div
              v-for="sub in adminBenchSubs"
              :key="sub.id"
              class="flex flex-col gap-4 py-5 transition-colors hover:bg-white/[0.02] lg:flex-row lg:items-center lg:justify-between"
            >
              <div class="min-w-0 flex-1 space-y-2">
                <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-sqa-text-muted tabular-nums">
                  <span class="font-mono">#{{ sub.id }}</span>
                  <span aria-hidden="true">·</span>
                  <span>{{ formatDate(sub.created_at) }}</span>
                  <template v-if="sub.user_name">
                    <span aria-hidden="true">·</span>
                    <span class="max-w-[180px] truncate">{{ sub.user_name }}</span>
                  </template>
                  <Badge :variant="statusVariant(sub.status)" size="sm">
                    {{ localizeStatus(sub.status) }}
                  </Badge>
                </div>
                <h2 class="m-0 break-words text-[16px] font-semibold leading-snug text-sqa-text-primary">
                  {{ sub.title }}
                </h2>
                <div class="flex flex-wrap items-center gap-2 text-xs text-secondary">
                  <span v-if="sub.benchmark_title" class="max-w-[260px] truncate">{{ sub.benchmark_title }}</span>
                  <span class="tabular-nums text-sqa-text-muted">
                    {{ t('Score') }}: {{ sub.score ?? '—' }}
                  </span>
                  <span v-if="sub.error_text" class="max-w-[260px] truncate text-danger">{{ sub.error_text }}</span>
                </div>
              </div>
              <div class="flex shrink-0 flex-wrap items-center gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  :disabled="isModeratingBenchSub"
                  @click="handleModerateBenchSub(sub.id, 'disqualified')"
                 class="min-h-10">
                  {{ t('Invalidate') }}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  :disabled="isModeratingBenchSub"
                  @click="handleModerateBenchSub(sub.id, 'scored')"
                 class="min-h-10">
                  {{ t('Restore') }}
                </Button>
              </div>
            </div>
          </div>
        </section>

        <section v-else-if="activeTab === 'access'" :aria-label="t('Access control')">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-subtle py-4">
            <div class="flex min-w-0 max-w-full flex-wrap items-center gap-3">
              <div class="relative w-full min-w-0 sm:w-72">
                <Search class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sqa-text-muted" />
                <input
                  v-model="userSearch"
                  type="text"
                  :placeholder="t('Search users by email or name...')"
                  :aria-label="t('Search users by email or name...')"
                  class="h-10 w-full rounded-full border border-subtle bg-surface-card pl-9 pr-3.5 text-base md:text-sm text-primary placeholder:text-muted transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>
              <span class="text-xs text-sqa-text-muted tabular-nums">
                {{ adminUsers?.length ?? 0 }} {{ t('users') }} · {{ adminCount }} {{ t('admins') }}
              </span>
            </div>
            <Button variant="outline" size="sm" :disabled="isUsersFetching" @click="refetchUsers()" class="min-h-10">
              <RefreshCw class="h-3.5 w-3.5" :class="isUsersFetching ? 'animate-spin' : ''" />
              {{ isUsersFetching ? t('Refreshing...') : t('Refresh') }}
            </Button>
          </div>

          <p class="mt-4 mb-0 px-1 text-xs text-secondary">
            {{ t('Admin roles are provisioned directly in the database by an operator and cannot be changed from this page.') }}
          </p>

          <div v-if="isUsersPending" class="divide-y divide-subtle" aria-busy="true" aria-hidden="true">
            <div v-for="i in 4" :key="i" class="space-y-2 py-5">
              <Skeleton height="h-5" width="w-56" />
              <Skeleton height="h-3" width="w-72 max-w-full" />
            </div>
          </div>
          <Alert v-else-if="isUsersError" variant="danger" class="mt-4" :title="t('Unable to load records')">
            {{ messageOf(usersError) }}
          </Alert>
          <div v-else-if="!adminUsers?.length" class="py-12 text-center">
            <p class="m-0 text-sm font-medium text-secondary">{{ t('No users found') }}</p>
          </div>
          <div v-else class="divide-y divide-subtle">
            <div
              v-for="user in adminUsers"
              :key="user.id"
              class="flex flex-col gap-2 py-5 transition-colors hover:bg-white/[0.02] sm:flex-row sm:items-center sm:justify-between"
            >
              <div class="min-w-0 space-y-1">
                <h2 class="m-0 break-words text-[16px] font-semibold leading-snug text-sqa-text-primary">
                  {{ user.display_name || user.email }}
                </h2>
                <p class="m-0 break-all text-[12px] text-sqa-text-muted">{{ user.email }}</p>
              </div>
              <div class="flex shrink-0 flex-wrap items-center gap-2">
                <Badge :variant="getTagVariant(String(user.role || ''))" size="sm">
                  {{ roleLabel(user.role) }}
                </Badge>
                <Badge v-if="user.id === authUser?.id" variant="primary" size="sm">
                  {{ t('You') }}
                </Badge>
              </div>
            </div>
          </div>
        </section>

        <section v-else-if="activeTab === 'audit'" :aria-label="t('Audit log')">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-subtle py-4">
            <span class="text-xs text-sqa-text-muted tabular-nums">
              {{ auditLog?.length ?? 0 }} {{ t('records') }}
            </span>
            <Button variant="outline" size="sm" :disabled="isAuditFetching" @click="refetchAudit()" class="min-h-10">
              <RefreshCw class="h-3.5 w-3.5" :class="isAuditFetching ? 'animate-spin' : ''" />
              {{ isAuditFetching ? t('Refreshing...') : t('Refresh') }}
            </Button>
          </div>

          <div v-if="isAuditPending" class="divide-y divide-subtle" aria-busy="true" aria-hidden="true">
            <div v-for="i in 4" :key="i" class="space-y-2 py-5">
              <Skeleton height="h-4" width="w-44" />
              <Skeleton height="h-3" width="w-64 max-w-full" />
            </div>
          </div>
          <Alert v-else-if="isAuditError" variant="danger" class="mt-4" :title="t('Unable to load records')">
            {{ messageOf(auditError) }}
          </Alert>
          <div v-else-if="!auditLog?.length" class="py-12 text-center">
            <p class="m-0 text-sm font-medium text-secondary">{{ t('No audit events yet.') }}</p>
          </div>
          <div v-else class="divide-y divide-subtle">
            <div
              v-for="event in auditLog"
              :key="event.id"
              class="flex flex-col gap-3 py-5 transition-colors hover:bg-white/[0.02] lg:flex-row lg:items-center lg:justify-between"
            >
              <div class="min-w-0 flex-1 space-y-2">
                <div class="flex flex-wrap items-center gap-2">
                  <Badge variant="neutral" size="sm">{{ event.action }}</Badge>
                  <Badge variant="neutral" size="sm">
                    {{ event.target_type }}{{ event.target_id ? ` #${event.target_id}` : '' }}
                  </Badge>
                </div>
                <p class="m-0 truncate text-[12px] text-sqa-text-muted">
                  {{ event.admin_email || event.admin_user_id }}
                </p>
              </div>
              <span class="shrink-0 text-[12px] text-sqa-text-muted tabular-nums">
                {{ formatDateTime(event.created_at) }}
              </span>
            </div>
          </div>
        </section>
      </template>
    </div>
  </PageShell>
</template>

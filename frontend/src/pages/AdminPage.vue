<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  useAuthUserQuery,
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
  type AdminSubmission,
  type AdminUser,
} from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { t } from '@/composables/useLocale'
import { THAI_PROVINCES } from '@/lib/provinces'

const { data: authUser } = useAuthUserQuery()
const isAdmin = computed(() => authUser.value?.role === 'admin')

const activeTab = ref<'submissions' | 'datasets' | 'benchmarks' | 'benchSubmissions' | 'access' | 'audit'>('submissions')
const status = ref('pending')
const category = ref('all')
const userSearch = ref('')
const actionError = ref('')

const { data: submissions, isPending, isError, error, refetch, isFetching } =
  useAdminSubmissionsQuery(status, category, isAdmin)
const { mutateAsync: patchAdminSubmission, isPending: isUpdating } = useAdminUpdateSubmissionMutation()

const { data: adminUsers, isPending: isUsersPending, refetch: refetchUsers } =
  useAdminUsersQuery(isAdmin, userSearch)

const { data: auditLog, isPending: isAuditPending } = useAdminAuditLogQuery(isAdmin)
const { data: adminDatasets } = useAdminDatasetsQuery(isAdmin)
const { mutateAsync: moderateDataset } = useAdminModerateDatasetMutation()
const { data: adminBenchmarks } = useAdminBenchmarksQuery(isAdmin)
const { mutateAsync: updateBenchmark } = useAdminUpdateBenchmarkMutation()
const { data: adminBenchSubs } = useAdminBenchmarkSubmissionsQuery(isAdmin)
const { mutateAsync: moderateBenchSub } = useAdminModerateSubmissionMutation()

const errorMessage = computed(() => (error.value as Error | null)?.message ?? '')
const adminCount = computed(() => (adminUsers.value ?? []).filter((user) => user.role === 'admin').length)

const statusOptions = [
  { value: 'all', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
]

const categories = [
  'Quantum Computing',
  'Quantum Sensing',
  'Quantum Communications',
  'Quantum Information',
  'Quantum Hardware & Materials',
  'Quantum Education & Policy',
]

const pendingCount = computed(
  () => (submissions.value ?? []).filter((item) => item.status === 'pending').length
)
const submissionCount = computed(() => submissions.value?.length ?? 0)

function statusLabel(item: AdminSubmission) {
  const primary = item.status || 'pending'
  const analysis = item.analysis_status ? ` / ${item.analysis_status}` : ''
  return `${primary}${analysis}`
}

function formatDate(value?: string) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

async function patchSubmission(item: AdminSubmission, patch: Record<string, unknown>) {
  actionError.value = ''
  try {
    await patchAdminSubmission({ id: item.id, patch })
  } catch (err: any) {
    actionError.value = err?.message || t('Failed to update submission')
  }
}

async function updateProvince(item: AdminSubmission, value: string) {
  await patchSubmission(item, { province_code: value === 'none' ? null : value })
}

async function handleModerateDataset(id: number, patch: Record<string, unknown>) {
  actionError.value = ''
  try {
    await moderateDataset({ id, patch })
  } catch (err: any) {
    actionError.value = err?.message || t('Failed to moderate dataset')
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
    const summary = `${t('Fetched')} ${inserted} ${t('new sources')}, ${t('found')} ${data.fetched ?? 0}, YouTube ${data.youtube ?? 0}, GDELT ${data.gdelt ?? 0}, Web ${data.web ?? 0}, ${t('duplicates')} ${data.skipped ?? 0}, ${t('AI filtered')} ${data.filtered ?? 0}`
    if (!inserted && errors.length) {
      fetchError.value = `${summary} — ${errors.join('; ')}`
    } else {
      const errorHint = errors.join('; ')
      fetchMessage.value = errorHint ? `${summary} — ${errorHint}` : summary
    }
  } catch (err: any) {
    fetchError.value = err?.message || t('Failed to fetch new data')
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
    importMessage.value = `${t('Imported')} ${json.data?.imported ?? 0} ${t('records')}, sources ${counts.sources ?? 0}, triplets ${counts.triplets ?? 0}`
  } catch (err: any) {
    importError.value = err?.message || t('Import failed')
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
            variant="secondary"
            size="sm"
            :disabled="isImporting"
            @click="importCorpus"
          >
            <svg class="h-3.5 w-3.5" :class="isImporting ? 'animate-spin' : ''" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 3v12" />
              <path d="m7 10 5 5 5-5" />
              <path d="M5 21h14" />
            </svg>
            {{ isImporting ? t('Importing...') : t('Import old corpus') }}
          </Button>
          <Button
            v-if="isAdmin"
            variant="secondary"
            size="sm"
            :disabled="isFetchingData"
            @click="triggerFetch"
          >
            <svg class="h-3.5 w-3.5" :class="isFetchingData ? 'animate-spin' : ''" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <path d="M21 3v6h-6" />
            </svg>
            {{ isFetchingData ? t('Fetching...') : t('Fetch Now') }}
          </Button>
          <Badge variant="primary" size="md">
            {{ t('Admin') }}
          </Badge>
        </template>
      </PageHeader>

      <Alert v-if="fetchMessage || fetchError" :variant="fetchError ? 'danger' : 'success'">
        {{ fetchError || fetchMessage }}
      </Alert>

      <Alert v-if="importMessage || importError" :variant="importError ? 'danger' : 'success'">
        {{ importError || importMessage }}
      </Alert>

      <!-- Access denied -->
      <EmptyState
        v-if="!isAdmin"
        :title="t('Admin access required')"
        :description="t('Only accounts with the admin role can review submitted research.')"
      >
        <template #action>
          <router-link
            to="/dashboard"
            class="inline-flex h-9 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white no-underline transition-colors hover:bg-accent-hover"
          >
            {{ t('Go to Dashboard') }}
          </router-link>
        </template>
      </EmptyState>

      <template v-else>
        <!-- Tabs -->
        <div class="flex flex-wrap items-center gap-1 border-b border-subtle">
          <button
            v-for="tab in [
              { id: 'submissions', label: t('Submissions') },
              { id: 'datasets', label: t('Datasets') },
              { id: 'benchmarks', label: t('Benchmarks') },
              { id: 'benchSubmissions', label: t('Scores') },
              { id: 'access', label: t('Access Control') },
              { id: 'audit', label: t('Audit Log') },
            ] as const"
            :key="tab.id"
            type="button"
            @click="activeTab = tab.id"
            class="relative px-4 py-2.5 text-xs font-medium transition-colors cursor-pointer"
            :class="activeTab === tab.id ? 'text-primary' : 'text-secondary hover:text-primary'"
          >
            {{ tab.label }}
            <span v-if="activeTab === tab.id" class="absolute -bottom-px left-2 right-2 h-0.5 rounded-full bg-accent" />
          </button>
        </div>

        <Alert v-if="actionError" variant="danger">
          {{ actionError }}
        </Alert>

        <div v-if="activeTab === 'submissions'" class="space-y-5">
          <!-- Filters -->
          <Card padding="compact">
            <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div class="flex flex-wrap items-center gap-3">
                <Select v-model="status">
                  <SelectTrigger class="w-[148px]">
                    <SelectValue :placeholder="t('All Statuses')" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="option in statusOptions" :key="option.value" :value="option.value">
                      {{ t(option.label) }}
                    </SelectItem>
                  </SelectContent>
                </Select>

                <Select v-model="category">
                  <SelectTrigger class="w-[190px]">
                    <SelectValue :placeholder="t('All Categories')" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{{ t('All Categories') }}</SelectItem>
                    <SelectItem v-for="item in categories" :key="item" :value="item">
                      {{ t(item) }}
                    </SelectItem>
                  </SelectContent>
                </Select>

                <Badge variant="neutral">
                  {{ submissionCount }} {{ submissionCount === 1 ? t('submission') : t('submissions') }}
                </Badge>
                <Badge v-if="pendingCount" variant="warning">
                  {{ pendingCount }} {{ t('pending') }}
                </Badge>
              </div>

              <Button
                variant="primary"
                size="sm"
                class="self-start lg:self-auto"
                :disabled="isFetching"
                @click="refetch()"
              >
                <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
                {{ isFetching ? t('Refreshing...') : t('Refresh') }}
              </Button>
            </div>
          </Card>

          <!-- Loading -->
          <div v-if="isPending" class="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <Skeleton v-for="i in 4" :key="i" variant="card" />
          </div>

          <Alert v-else-if="isError" variant="danger" :title="t('Unable to load submissions')">
            {{ errorMessage }}
          </Alert>

          <!-- Empty -->
          <EmptyState
            v-else-if="!submissions?.length"
            :title="t('No submissions match the current filters')"
            :description="t('Try changing the status or category filter.')"
          />

          <!-- Submission list -->
          <div v-else class="grid grid-cols-1 gap-4">
            <Card v-for="item in submissions" :key="item.id">
              <div class="flex flex-col gap-5 lg:flex-row lg:items-stretch lg:justify-between">
                <div class="min-w-0 flex-1 space-y-4">
                  <div class="min-w-0">
                    <p class="m-0 flex flex-wrap gap-x-3 text-xs text-muted tabular-nums">
                      <span>#{{ item.id }}</span>
                      <span>{{ formatDate(item.created_at) }}</span>
                      <span v-if="item.submitted_by">{{ item.submitted_by }}</span>
                    </p>
                    <h2 class="m-0 mt-1.5 break-words text-lg font-semibold leading-snug text-primary sm:text-xl">
                      {{ item.title || item.source_url || '—' }}
                    </h2>
                  </div>

                  <div class="flex flex-wrap items-center gap-2">
                    <Badge variant="neutral">
                      {{ item.category ? t(item.category) : t('Uncategorized') }}
                    </Badge>
                    <a
                      v-if="item.source_url"
                      :href="item.source_url"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="max-w-[320px] truncate rounded-sm border border-subtle bg-page px-2.5 py-1 text-xs font-medium text-accent no-underline transition-colors hover:bg-surface-hover"
                    >
                      {{ t('Open Source') }} ↗
                    </a>
                  </div>

                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-xs font-medium text-secondary">{{ t('Province') }}</span>
                    <Select
                      :model-value="item.province_code ?? 'none'"
                      @update:model-value="(value) => updateProvince(item, String(value))"
                    >
                      <SelectTrigger class="h-8 w-[200px] text-xs">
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

                <div class="flex flex-col gap-3 border-t border-subtle pt-4 lg:w-[260px] lg:flex-none lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
                  <Badge variant="primary" class="self-start">
                    {{ statusLabel(item) }}
                  </Badge>
                  <div class="flex flex-wrap gap-2 lg:flex-col">
                    <Button
                      v-if="item.status !== 'approved'"
                      variant="primary"
                      size="sm"
                      class="lg:w-full"
                      :disabled="isUpdating"
                      @click="patchSubmission(item, { status: 'approved' })"
                    >
                      {{ t('Approve') }}
                    </Button>
                    <Button
                      v-if="item.status !== 'rejected'"
                      variant="danger"
                      size="sm"
                      class="lg:w-full"
                      :disabled="isUpdating"
                      @click="patchSubmission(item, { status: 'rejected' })"
                    >
                      {{ t('Reject') }}
                    </Button>
                    <Button
                      v-if="item.analysis_status !== 'completed'"
                      variant="secondary"
                      size="sm"
                      class="lg:w-full"
                      :disabled="isUpdating"
                      @click="patchSubmission(item, { analysis_status: 'completed' })"
                    >
                      {{ t('Mark Completed') }}
                    </Button>
                    <Button
                      v-else
                      variant="secondary"
                      size="sm"
                      class="lg:w-full"
                      :disabled="isUpdating"
                      @click="patchSubmission(item, { analysis_status: 'processing' })"
                    >
                      {{ t('Set Processing') }}
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>

        <!-- Access control -->
        <div v-else-if="activeTab === 'access'" class="space-y-5">
          <Card padding="compact">
            <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div class="flex flex-wrap items-center gap-3">
                <input
                  v-model="userSearch"
                  type="text"
                  :placeholder="t('Search users by email or name...')"
                  class="h-9 w-full sm:w-72 px-3 rounded-sm border border-subtle bg-page text-xs text-primary placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 transition-colors"
                >
                <Badge variant="neutral">
                  {{ adminUsers?.length ?? 0 }} {{ t('users') }}
                </Badge>
                <Badge variant="primary">
                  {{ adminCount }} {{ t('admins') }}
                </Badge>
              </div>
              <Button
                variant="primary"
                size="sm"
                class="self-start lg:self-auto"
                @click="refetchUsers()"
              >
                {{ t('Refresh') }}
              </Button>
            </div>
          </Card>

          <p class="px-1 text-xs text-secondary m-0">
            {{ t('Admin roles are provisioned directly in the database by an operator and cannot be changed from this page.') }}
          </p>

          <div v-if="isUsersPending" class="grid grid-cols-1 gap-4">
            <Skeleton v-for="i in 4" :key="i" variant="card" />
          </div>

          <EmptyState
            v-else-if="!adminUsers?.length"
            :title="t('No users found')"
          />

          <div v-else class="grid grid-cols-1 gap-4">
            <Card v-for="user in adminUsers" :key="user.id" padding="compact">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div class="min-w-0">
                  <h2 class="text-sm font-semibold text-primary m-0 truncate">{{ user.display_name || user.email }}</h2>
                  <p class="text-xs text-secondary m-0 mt-1 truncate">{{ user.email }}</p>
                  <div class="flex items-center gap-2 mt-2">
                    <Badge variant="neutral">{{ user.role }}</Badge>
                    <Badge v-if="user.id === authUser?.id" variant="primary">{{ t('You') }}</Badge>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>

        <!-- Datasets Moderation Tab (#8) -->
        <div v-if="activeTab === 'datasets'" class="space-y-3">
          <EmptyState v-if="!adminDatasets?.length" title="No datasets found." />
          <Card v-for="ds in adminDatasets" :key="ds.id" padding="compact">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="text-sm font-semibold text-primary truncate">{{ ds.title }}</div>
                <div class="mt-0.5 flex flex-wrap gap-x-3 text-xs text-secondary">
                  <span>/{{ ds.slug }}</span>
                  <span>{{ ds.owner_name }}</span>
                  <span>{{ ds.visibility }}</span>
                  <span>{{ ds.moderation_status }}</span>
                </div>
              </div>
              <div class="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  @click="handleModerateDataset(ds.id, { moderation_status: 'approved', visibility: 'public' })"
                >
                  {{ t('Approve') }}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  @click="handleModerateDataset(ds.id, { moderation_status: 'hidden' })"
                >
                  {{ t('Hide') }}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  @click="handleModerateDataset(ds.id, { moderation_status: 'rejected' })"
                >
                  {{ t('Reject') }}
                </Button>
              </div>
            </div>
          </Card>
        </div>

        <!-- Benchmarks Moderation Tab (#8) -->
        <div v-if="activeTab === 'benchmarks'" class="space-y-3">
          <EmptyState v-if="!adminBenchmarks?.length" title="No benchmarks found." />
          <Card v-for="bm in adminBenchmarks" :key="bm.id" padding="compact">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="text-sm font-semibold text-primary truncate">{{ bm.title }}</div>
                <div class="mt-0.5 flex flex-wrap gap-x-3 text-xs text-secondary">
                  <span>/{{ bm.slug }}</span>
                  <span>{{ bm.metric_name }}</span>
                  <span>status: {{ bm.status }}</span>
                  <span>{{ bm.submission_count }} subs</span>
                </div>
              </div>
              <div class="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  @click="updateBenchmark({ id: bm.id, patch: { status: 'active' } })"
                >
                  Activate
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  @click="updateBenchmark({ id: bm.id, patch: { status: 'closed' } })"
                >
                  Close
                </Button>
              </div>
            </div>
          </Card>
        </div>

        <!-- Benchmark Submissions Moderation Tab (#8) -->
        <div v-if="activeTab === 'benchSubmissions'" class="space-y-3">
          <EmptyState v-if="!adminBenchSubs?.length" title="No benchmark submissions found." />
          <Card v-for="sub in adminBenchSubs" :key="sub.id" padding="compact">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="text-sm font-semibold text-primary truncate">{{ sub.title }} ({{ sub.benchmark_title }})</div>
                <div class="mt-0.5 flex flex-wrap gap-x-3 text-xs text-secondary">
                  <span>{{ sub.user_name }}</span>
                  <span>score: {{ sub.score }}</span>
                  <span>status: {{ sub.status }}</span>
                </div>
              </div>
              <div class="flex flex-wrap gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  @click="moderateBenchSub({ id: sub.id, status: 'disqualified', error_text: 'Invalidated by admin moderation' })"
                >
                  Invalidate
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  @click="moderateBenchSub({ id: sub.id, status: 'scored' })"
                >
                  Restore
                </Button>
              </div>
            </div>
          </Card>
        </div>

        <!-- Audit log -->
        <div v-if="activeTab === 'audit'" class="space-y-5">
          <div v-if="isAuditPending" class="grid grid-cols-1 gap-3">
            <Skeleton v-for="i in 4" :key="i" variant="card" />
          </div>

          <EmptyState v-else-if="!auditLog?.length" :title="t('No audit events yet.')" />

          <div v-else class="space-y-3">
            <Card v-for="event in auditLog" :key="event.id" padding="compact">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="min-w-0 space-y-1.5">
                  <div class="flex flex-wrap items-center gap-2">
                    <Badge variant="primary">{{ event.action }}</Badge>
                    <Badge variant="neutral">{{ event.target_type }} {{ event.target_id ? `#${event.target_id}` : '' }}</Badge>
                  </div>
                  <p class="text-xs text-secondary m-0">
                    {{ event.admin_email || event.admin_user_id }}
                  </p>
                </div>
                <span class="text-xs text-muted flex-shrink-0 tabular-nums">{{ event.created_at }}</span>
              </div>
            </Card>
          </div>
        </div>
      </template>
    </div>
  </PageShell>
</template>

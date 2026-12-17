<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import { Trophy, Search, Calendar, Award, Plus, X } from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useBenchmarksQuery,
  useDatasetsQuery,
  useResearchersLeaderboardQuery,
  type Benchmark,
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

const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()

const { data: authUser, isPending: isAuthPending } = useAuthUserQuery()
const isAdmin = computed(() => authUser.value?.role === 'admin')
const datasetsParams = ref({ page: 1, limit: 50 })
const { data: datasetsData } = useDatasetsQuery(datasetsParams)

const searchQuery = ref('')
const debouncedSearch = ref('')
const selectedStatus = ref('all')
const selectedMetric = ref('all')
const page = ref(1)

let debounceTimer: ReturnType<typeof setTimeout> | undefined
watch(searchQuery, (val) => {
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    debouncedSearch.value = val
    page.value = 1
  }, 250)
})
watch([selectedStatus, selectedMetric], () => {
  page.value = 1
})

const queryParams = computed(() => ({
  q: debouncedSearch.value,
  status: selectedStatus.value,
  metric: selectedMetric.value,
  page: page.value,
  limit: 12,
}))

const { data, isPending, isError, error, refetch } = useBenchmarksQuery(queryParams)
const { data: researchers } = useResearchersLeaderboardQuery()

const benchmarks = computed(() => data.value?.items ?? [])
const total = computed(() => data.value?.total ?? 0)

function benchmarkLink(b: Benchmark) {
  return {
    path: `/benchmarks/${encodeURIComponent(b.slug)}`,
    query: b.owner?.id ? { owner: b.owner.id } : undefined,
  }
}

function formatDate(iso: string | null) {
  if (!iso) return 'Open'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

// Create Benchmark Modal (Admin)
const isCreateOpen = ref(false)
const showSignInPrompt = ref(false)
const showAdminNotice = ref(false)
const isCreating = ref(false)
const formTitle = ref('')
const formSlug = ref('')
const formDescription = ref('')
const formTaskType = ref<'classification' | 'regression' | 'qasm'>('classification')
const formMetricName = ref<'accuracy' | 'f1' | 'rmse' | 'fidelity' | 'gate_count'>('accuracy')
const formDatasetId = ref('')
const formStatus = ref<'active' | 'draft' | 'closed'>('active')
const formRulesText = ref('')
const formError = ref('')

const metricOptionsByTask: Record<'classification' | 'regression' | 'qasm', Array<{ value: 'accuracy' | 'f1' | 'rmse' | 'fidelity' | 'gate_count'; label: string }>> = {
  classification: [
    { value: 'accuracy', label: 'Accuracy (higher is better)' },
    { value: 'f1', label: 'F1 Score (higher is better)' },
  ],
  regression: [
    { value: 'rmse', label: 'RMSE (lower is better)' },
    { value: 'fidelity', label: 'Fidelity (higher is better)' },
  ],
  qasm: [{ value: 'gate_count', label: 'Gate Count (lower is better)' }],
}

watch(formTaskType, (task) => {
  const valid = metricOptionsByTask[task]
  if (!valid.some((m) => m.value === formMetricName.value)) {
    formMetricName.value = valid[0].value
  }
})

function openCreateModal() {
  formError.value = ''
  isCreateOpen.value = true
}

function closeCreateModal() {
  if (isCreating.value) return
  isCreateOpen.value = false
}

function handleCreateQueryParam() {
  if (route.query.create !== '1' || isAuthPending.value) return
  if (!authUser.value) {
    showSignInPrompt.value = true
    showAdminNotice.value = false
  } else if (!isAdmin.value) {
    showSignInPrompt.value = false
    showAdminNotice.value = true
  } else {
    showSignInPrompt.value = false
    showAdminNotice.value = false
    openCreateModal()
  }
  const nextQuery = { ...route.query }
  delete nextQuery.create
  router.replace({ query: nextQuery })
}

onMounted(handleCreateQueryParam)
watch([() => route.query.create, authUser, isAuthPending], handleCreateQueryParam)

async function handleCreateSubmit() {
  formError.value = ''
  if (!formTitle.value.trim()) {
    formError.value = t('Title is required.')
    return
  }
  if (formMetricName.value !== 'gate_count' && !formDatasetId.value) {
    formError.value = t('Select a ground truth dataset for this metric.')
    return
  }

  isCreating.value = true
  try {
    const res = await fetch('/api/benchmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: formTitle.value.trim(),
        slug: formSlug.value.trim() || undefined,
        description: formDescription.value.trim() || undefined,
        task_type: formTaskType.value,
        metric_name: formMetricName.value,
        dataset_id: formDatasetId.value ? Number(formDatasetId.value) : null,
        status: formStatus.value,
        rules_text: formRulesText.value.trim() || undefined,
      }),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Failed to create benchmark.'))
    }
    const created = json.data.benchmark as Benchmark
    formTitle.value = ''
    formSlug.value = ''
    formDescription.value = ''
    formDatasetId.value = ''
    formRulesText.value = ''
    isCreateOpen.value = false
    await queryClient.invalidateQueries({ queryKey: ['benchmarks'] })
    router.push(benchmarkLink(created))
  } catch (err: any) {
    formError.value = err?.message || t('Failed to create benchmark.')
  } finally {
    isCreating.value = false
  }
}
</script>

<template>
  <PageShell>
    <PageHeader
      :title="t('Quantum Benchmarks')"
      :description="t('Deterministic evaluation challenges, competition rules, and live leaderboards')"
    >
      <template #actions>
        <Badge variant="info">{{ total }} {{ t('challenges') }}</Badge>
        <Button
          v-if="isAdmin"
          variant="primary"
          size="sm"
          @click="openCreateModal"
        >
          <Plus class="h-3.5 w-3.5" />
          {{ t('New Benchmark') }}
        </Button>
        <RouterLink
          v-else-if="!authUser"
          :to="{ path: '/login', query: { redirect: '/benchmarks?create=1' } }"
          class="no-underline"
        >
          <Button variant="secondary" size="sm">
            {{ t('Sign in') }}
          </Button>
        </RouterLink>
      </template>
    </PageHeader>

    <div class="space-y-6">
      <Alert v-if="showSignInPrompt && !authUser" variant="warning" :title="t('Sign in required to create a benchmark')">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ t('Please sign in with an administrator account to create a benchmark.') }}</span>
          <RouterLink
            :to="{ path: '/login', query: { redirect: '/benchmarks?create=1' } }"
            class="no-underline"
          >
            <Button variant="primary" size="sm">{{ t('Sign in') }}</Button>
          </RouterLink>
        </div>
      </Alert>

      <Alert v-else-if="showAdminNotice && authUser && !isAdmin" variant="info" :title="t('Administrator access required')">
        <span>{{ t('Only administrators can create new benchmarks.') }}</span>
      </Alert>

      <!-- Filters -->
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div class="relative flex-1">
          <Search class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            v-model="searchQuery"
            type="text"
            :placeholder="t('Search benchmarks by title or description...')"
            class="h-10 w-full rounded-sm border border-subtle bg-surface pl-10 pr-4 text-sm text-primary placeholder-muted transition-colors hover:bg-surface-hover focus:border-accent focus:outline-none"
          />
        </div>
        <div class="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5">
          <Select v-model="selectedStatus">
            <SelectTrigger class="w-full sm:w-[150px] bg-surface border-subtle">
              <SelectValue :placeholder="t('All Statuses')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{{ t('All Statuses') }}</SelectItem>
              <SelectItem value="active">{{ t('Active') }}</SelectItem>
              <SelectItem value="closed">{{ t('Closed') }}</SelectItem>
            </SelectContent>
          </Select>
          <Select v-model="selectedMetric">
            <SelectTrigger class="w-full sm:w-[160px] bg-surface border-subtle">
              <SelectValue :placeholder="t('All Metrics')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{{ t('All Metrics') }}</SelectItem>
              <SelectItem value="accuracy">Accuracy</SelectItem>
              <SelectItem value="f1">F1 Score</SelectItem>
              <SelectItem value="rmse">RMSE</SelectItem>
              <SelectItem value="fidelity">Fidelity</SelectItem>
              <SelectItem value="gate_count">Gate Count</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Alert v-if="isError" variant="danger" :title="t('Failed to load benchmarks')">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ error instanceof Error ? error.message : 'Unknown error' }}</span>
          <Button size="sm" @click="() => refetch()">{{ t('Retry') }}</Button>
        </div>
      </Alert>

      <div v-if="isPending" class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Skeleton v-for="n in 6" :key="n" class="h-48 rounded-md" />
      </div>

      <EmptyState
        v-else-if="benchmarks.length === 0"
        :title="t('No benchmarks match your filters')"
        :description="t('Try clearing filters or check back for new quantum challenges.')"
      />

      <div v-else class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <RouterLink
          v-for="b in benchmarks"
          :key="`${b.owner?.id}-${b.id}`"
          :to="benchmarkLink(b)"
          class="group flex flex-col justify-between rounded-md border border-subtle bg-surface p-5 no-underline transition-colors hover:bg-surface-hover"
        >
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <Badge :variant="b.status === 'active' ? 'success' : 'neutral'">{{ b.status.toUpperCase() }}</Badge>
              <Badge variant="info">{{ b.metric_name.toUpperCase() }} ({{ b.metric_direction.toUpperCase() }})</Badge>
              <Badge variant="neutral">{{ b.task_type.toUpperCase() }}</Badge>
            </div>
            <h2 class="mt-3 text-base font-semibold text-primary group-hover:text-accent transition-colors m-0">{{ b.title }}</h2>
            <p class="mt-1 line-clamp-2 text-xs text-secondary m-0">{{ b.description || 'Deterministic quantum evaluation challenge.' }}</p>
          </div>

          <div class="mt-4 flex items-center justify-between border-t border-subtle pt-3 text-xs text-secondary">
            <span class="flex items-center gap-1.5 tabular-nums">
              <Trophy class="h-3.5 w-3.5 text-muted" />
              {{ b.submission_count }} {{ t('submissions') }}
            </span>
            <span class="flex items-center gap-1.5">
              <Calendar class="h-3.5 w-3.5 text-muted" />
              {{ formatDate(b.ends_at) }}
            </span>
          </div>
        </RouterLink>
      </div>

      <!-- Top Researchers Strip -->
      <Card v-if="researchers && researchers.length > 0" :title="t('Global Researcher Rankings')" :subtitle="t('Aggregated across benchmark placements and published datasets')">
        <div class="grid gap-x-6 divide-y divide-subtle sm:grid-cols-2 lg:grid-cols-4 lg:divide-y-0">
          <RouterLink
            v-for="r in researchers.slice(0, 8)"
            :key="r.user.id"
            :to="`/researchers/${encodeURIComponent(r.user.id)}`"
            class="flex items-center justify-between border-b border-subtle px-1 py-2.5 no-underline transition-colors hover:bg-surface-hover"
          >
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="text-xs font-semibold text-accent tabular-nums">#{{ r.rank }}</span>
              <div class="min-w-0">
                <div class="truncate text-xs font-semibold text-primary">{{ r.user.display_name }}</div>
                <div class="truncate text-[11px] text-muted">{{ r.user.organization || 'Independent' }}</div>
              </div>
            </div>
            <div class="flex items-center gap-1 text-xs font-medium text-accent tabular-nums">
              <Award class="h-3.5 w-3.5" />
              {{ r.points }}
            </div>
          </RouterLink>
        </div>
      </Card>
    </div>

    <!-- Create Benchmark Modal -->
    <Teleport to="body">
      <div
        v-if="isCreateOpen"
        class="fixed inset-0 z-[1500] flex items-center justify-center bg-black/75 p-4"
        role="dialog"
        aria-modal="true"
        :aria-label="t('Create Benchmark')"
        @click.self="closeCreateModal"
      >
        <div class="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border border-subtle bg-surface p-6 text-primary">
          <div class="mb-5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <Trophy class="h-5 w-5 text-accent" />
              <h2 class="m-0 text-lg font-semibold tracking-tight">{{ t('Create Benchmark') }}</h2>
            </div>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Close"
              @click="closeCreateModal"
            >
              <X class="h-4 w-4" />
            </Button>
          </div>

          <Alert v-if="formError" variant="danger" class="mb-4">
            {{ formError }}
          </Alert>

          <form class="space-y-4" @submit.prevent="handleCreateSubmit">
            <div>
              <label class="mb-1.5 block text-xs font-medium text-secondary">
                {{ t('Title') }} *
              </label>
              <input
                v-model="formTitle"
                type="text"
                required
                maxlength="200"
                :placeholder="t('e.g. Quantum Circuit Fidelity Challenge')"
                class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-sm text-primary placeholder-muted focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <label class="mb-1.5 block text-xs font-medium text-secondary">
                {{ t('Slug (optional)') }}
              </label>
              <input
                v-model="formSlug"
                type="text"
                maxlength="80"
                placeholder="quantum-circuit-fidelity"
                class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 font-mono text-sm text-primary placeholder-muted focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <label class="mb-1.5 block text-xs font-medium text-secondary">
                {{ t('Description') }}
              </label>
              <textarea
                v-model="formDescription"
                rows="3"
                maxlength="20000"
                :placeholder="t('Evaluation protocol, scoring notes, and dataset details...')"
                class="w-full rounded-sm border border-subtle bg-page p-3.5 text-sm text-primary placeholder-muted focus:border-accent focus:outline-none"
              />
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block text-xs font-medium text-secondary">
                  {{ t('Task Type') }}
                </label>
                <select
                  v-model="formTaskType"
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-sm text-primary focus:border-accent focus:outline-none"
                >
                  <option value="classification">Classification</option>
                  <option value="regression">Regression</option>
                  <option value="qasm">OpenQASM</option>
                </select>
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-medium text-secondary">
                  {{ t('Metric') }}
                </label>
                <select
                  v-model="formMetricName"
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-sm text-primary focus:border-accent focus:outline-none"
                >
                  <option v-for="opt in metricOptionsByTask[formTaskType]" :key="opt.value" :value="opt.value">
                    {{ opt.label }}
                  </option>
                </select>
              </div>
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block text-xs font-medium text-secondary">
                  {{ formMetricName === 'gate_count' ? t('Ground Truth Dataset (optional)') : t('Ground Truth Dataset *') }}
                </label>
                <select
                  v-model="formDatasetId"
                  :required="formMetricName !== 'gate_count'"
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-sm text-primary focus:border-accent focus:outline-none"
                >
                  <option value="">{{ t('Select dataset...') }}</option>
                  <option v-for="ds in datasetsData?.items ?? []" :key="ds.id" :value="String(ds.id)">
                    {{ ds.title }} (#{{ ds.id }})
                  </option>
                </select>
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-medium text-secondary">
                  {{ t('Status') }}
                </label>
                <select
                  v-model="formStatus"
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-sm text-primary focus:border-accent focus:outline-none"
                >
                  <option value="active">Active</option>
                  <option value="draft">Draft</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
            </div>

            <div>
              <label class="mb-1.5 block text-xs font-medium text-secondary">
                {{ t('Competition Rules (optional)') }}
              </label>
              <textarea
                v-model="formRulesText"
                rows="3"
                maxlength="20000"
                :placeholder="t('Submission format, tie-breakers, and eligibility rules...')"
                class="w-full rounded-sm border border-subtle bg-page p-3.5 text-sm text-primary placeholder-muted focus:border-accent focus:outline-none"
              />
            </div>

            <div class="flex items-center justify-end gap-3 pt-2">
              <Button
                variant="ghost"
                @click="closeCreateModal"
              >
                {{ t('Cancel') }}
              </Button>
              <Button
                type="submit"
                variant="primary"
                :disabled="isCreating"
              >
                {{ isCreating ? t('Creating...') : t('Create Benchmark') }}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>
  </PageShell>
</template>

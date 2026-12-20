<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Plus,
  Search,
  Trophy,
  X,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useBenchmarksQuery,
  useCreateBenchmarkMutation,
  useDatasetsQuery,
  useJoinBenchmarkMutation,
  type Benchmark,
} from '@/api/queries'
import { CompetitionCard, type CompetitionCardItem } from '@/components/cards'
import Alert from '@/components/ui/Alert.vue'
import Button from '@/components/ui/Button.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { CardGridSkeleton, SectionHeader } from '@/components/ui'
import Modal from '@/components/ui/Modal.vue'
import PageHeroBanner from '@/components/ui/PageHeroBanner.vue'
import PageShell from '@/components/ui/PageShell.vue'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { t } from '@/composables/useLocale'

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const route = useRoute()
const router = useRouter()
const { data: currentUser } = useAuthUserQuery()
const isAdmin = computed(() => currentUser.value?.role === 'admin')

const searchQuery = ref('')
const debouncedSearch = ref('')
const selectedStatus = ref('all')
const selectedTaskType = ref('all')
const selectedMetric = ref('all')
const currentPage = ref(1)
const pageSize = 12

const statusOptions = computed(() => [
  { value: 'all', label: t('All Statuses') },
  { value: 'active', label: t('Active') },
  { value: 'closed', label: t('Closed') },
] as const)

let debounceTimer: ReturnType<typeof setTimeout> | undefined
watch(searchQuery, (val) => {
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    debouncedSearch.value = val
    currentPage.value = 1
  }, 250)
})

watch([selectedStatus, selectedTaskType, selectedMetric], () => {
  currentPage.value = 1
})

const queryParams = computed(() => ({
  q: debouncedSearch.value,
  status: selectedStatus.value,
  task_type: selectedTaskType.value,
  metric: selectedMetric.value,
  page: currentPage.value,
  limit: pageSize,
}))

const { data, isPending, isError, error, refetch } = useBenchmarksQuery(queryParams)
const competitions = computed<Benchmark[]>(() => data.value?.items ?? [])
const totalItems = computed(() => data.value?.total ?? 0)
const totalPages = computed(() => Math.max(1, Math.ceil(totalItems.value / pageSize)))

const joinMutation = useJoinBenchmarkMutation()
const joiningSlug = ref<string | null>(null)
const joinError = ref('')

async function handleQuickJoin(c: CompetitionCardItem) {
  joinError.value = ''
  if (!currentUser.value) {
    router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  joiningSlug.value = c.slug
  try {
    await joinMutation.mutateAsync({
      slug: c.slug,
      owner: c.owner?.id ?? c.owner_id ?? undefined,
    })
  } catch (err) {
    joinError.value = err instanceof Error ? err.message : t('Failed to join competition.')
  } finally {
    joiningSlug.value = null
  }
}

// Admin Create Competition Modal
const isCreateOpen = ref(false)
const formTitle = ref('')
const formSlug = ref('')
const formDescription = ref('')
const formTaskType = ref<'classification' | 'regression' | 'qasm'>('classification')
const formMetricName = ref<'accuracy' | 'f1' | 'rmse' | 'fidelity' | 'gate_count'>('accuracy')
const formDatasetId = ref<string>('none')
const formStartsAt = ref('')
const formEndsAt = ref('')
const formRulesText = ref('')
const formUserLimit = ref('')
const formTeamLimit = ref('')
const formStatus = ref<'active' | 'draft'>('active')
const formError = ref('')

const datasetParams = ref({ page: 1, limit: 50 })
const { data: datasetsData } = useDatasetsQuery(datasetParams)
const availableDatasets = computed(() => datasetsData.value?.items ?? [])

const createMutation = useCreateBenchmarkMutation()

watch(formTaskType, (task) => {
  if (task === 'classification' && !['accuracy', 'f1'].includes(formMetricName.value)) {
    formMetricName.value = 'accuracy'
  } else if (task === 'regression' && !['rmse', 'fidelity'].includes(formMetricName.value)) {
    formMetricName.value = 'rmse'
  } else if (task === 'qasm') {
    formMetricName.value = 'gate_count'
  }
})

const metricOptions = computed(() => {
  if (formTaskType.value === 'classification') {
    return [
      { value: 'accuracy', label: t('Accuracy (desc)') },
      { value: 'f1', label: t('F1 Score (desc)') },
    ]
  }
  if (formTaskType.value === 'regression') {
    return [
      { value: 'rmse', label: t('RMSE (asc)') },
      { value: 'fidelity', label: t('Fidelity (desc)') },
    ]
  }
  return [{ value: 'gate_count', label: t('Gate Count (asc)') }]
})

const slugValidationError = computed(() => {
  const raw = formSlug.value.trim()
  if (!raw) return ''
  if (raw.length > 80) return t('Slug must be 80 characters or fewer.')
  if (!SLUG_REGEX.test(raw)) {
    return t('Slug must use lowercase letters, numbers, and hyphens (e.g. qaoa-maxcut-2026).')
  }
  return ''
})

function openCreateModal() {
  if (!isAdmin.value) return
  formError.value = ''
  isCreateOpen.value = true
}

function closeCreateModal() {
  if (createMutation.isPending.value) return
  isCreateOpen.value = false
  if (route.query.create) {
    const nextQuery = { ...route.query }
    delete nextQuery.create
    router.replace({ query: nextQuery })
  }
}

function resetCreateForm() {
  formTitle.value = ''
  formSlug.value = ''
  formDescription.value = ''
  formTaskType.value = 'classification'
  formMetricName.value = 'accuracy'
  formDatasetId.value = 'none'
  formStartsAt.value = ''
  formEndsAt.value = ''
  formRulesText.value = ''
  formUserLimit.value = ''
  formTeamLimit.value = ''
  formStatus.value = 'active'
  formError.value = ''
}

watch(
  [() => route.query.create, isAdmin],
  ([createFlag, admin]) => {
    if (createFlag === '1' && admin) {
      openCreateModal()
    }
  },
  { immediate: true }
)

function toIsoDatetime(localVal: string): string | null {
  const trimmed = localVal.trim()
  if (!trimmed) return null
  const parsed = new Date(trimmed)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

async function handleCreateSubmit() {
  formError.value = ''
  if (!formTitle.value.trim()) {
    formError.value = t('Competition title is required.')
    return
  }
  if (slugValidationError.value) {
    formError.value = slugValidationError.value
    return
  }

  const datasetIdNum = formDatasetId.value !== 'none' ? Number(formDatasetId.value) : null
  if (formMetricName.value !== 'gate_count' && !datasetIdNum) {
    formError.value = t('Select a ground truth dataset for this metric (or use QASM / Gate Count).')
    return
  }

  const userLimitNum = formUserLimit.value.trim() ? Number(formUserLimit.value.trim()) : null
  const teamLimitNum = formTeamLimit.value.trim() ? Number(formTeamLimit.value.trim()) : null
  if (userLimitNum !== null && (!Number.isInteger(userLimitNum) || userLimitNum < 1)) {
    formError.value = t('Submission limit per user must be a positive integer.')
    return
  }
  if (teamLimitNum !== null && (!Number.isInteger(teamLimitNum) || teamLimitNum < 1)) {
    formError.value = t('Submission limit per team must be a positive integer.')
    return
  }

  try {
    const created = await createMutation.mutateAsync({
      title: formTitle.value.trim(),
      slug: formSlug.value.trim() || undefined,
      description: formDescription.value.trim() || undefined,
      task_type: formTaskType.value,
      metric_name: formMetricName.value,
      dataset_id: datasetIdNum,
      status: formStatus.value,
      starts_at: toIsoDatetime(formStartsAt.value),
      ends_at: toIsoDatetime(formEndsAt.value),
      rules_text: formRulesText.value.trim() || undefined,
      submission_limit_per_user: userLimitNum,
      submission_limit_per_team: teamLimitNum,
    })
    resetCreateForm()
    isCreateOpen.value = false
    router.push({
      path: `/competitions/${encodeURIComponent(created.slug)}`,
      query: created.owner?.id ? { owner: created.owner.id } : undefined,
    })
  } catch (err) {
    const e = err as Error & { code?: string; status?: number }
    formError.value = e.message || t('Failed to create competition.')
  }
}
</script>

<template>
  <PageShell>
    <div class="space-y-8">
      <PageHeroBanner
        class="mb-0"
        :title="t('Quantum Competitions')"
        :description="t('Time-boxed quantum challenges with official rules, team limits, and live leaderboards')"
        learn-more-to="/docs/competitions/guide"
        image="/covers/competitions.jpg"
        :image-alt="t('Quantum Competitions')"
      >
        <template #actions>
          <Button
            v-if="isAdmin"
            variant="primary"
            size="md"
            class="w-full justify-center rounded-full sm:w-auto"
            @click="openCreateModal"
          >
            <Plus class="w-4 h-4" />
            {{ t('New Competition') }}
          </Button>
          <router-link
            v-if="currentUser"
            :to="currentUser.handle ? `/u/${encodeURIComponent(currentUser.handle)}?tab=competitions` : '/profile'"
            class="block w-full no-underline sm:w-auto"
          >
            <Button variant="secondary" size="md" class="w-full justify-center rounded-full sm:w-auto">
              {{ t('Your Work') }}
            </Button>
          </router-link>
        </template>
      </PageHeroBanner>

      <!-- Search & Filters -->
      <div>
        <div class="relative w-full">
          <Search
            class="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-white"
            aria-hidden="true"
          />
          <input
            v-model="searchQuery"
            type="search"
            :placeholder="t('Search competitions by title or description...')"
            :aria-label="t('Search competitions')"
            class="w-full h-11 rounded-full border border-subtle bg-surface-card pl-11 text-base md:text-sm text-sqa-text-primary placeholder:text-sqa-text-muted transition-colors focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none min-h-10"
            :class="searchQuery ? 'pr-12' : 'pr-4'"
          />
          <button
            v-if="searchQuery"
            type="button"
            class="absolute right-1 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full text-sqa-text-muted transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
            :aria-label="t('Clear search')"
            @click="searchQuery = ''"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>

        <div class="mt-3.5 flex flex-wrap items-center gap-2">
          <button
            v-for="opt in statusOptions"
            :key="opt.value"
            type="button"
            class="inline-flex min-h-10 items-center rounded-full px-3.5 py-1.5 text-[13px] font-medium border transition-colors cursor-pointer"
            :class="selectedStatus === opt.value
              ? 'bg-accent text-white border-accent'
              : 'bg-surface-card text-secondary border-subtle hover:bg-surface-hover hover:text-primary'"
            @click="selectedStatus = opt.value"
          >
            {{ opt.label }}
          </button>

          <Select v-model="selectedTaskType">
            <SelectTrigger class="h-10 w-auto max-w-full rounded-full border border-subtle bg-surface-card px-3.5 text-base md:text-sm font-sans text-primary hover:bg-surface-hover">
              <SelectValue :placeholder="t('All Tasks')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{{ t('All Tasks') }}</SelectItem>
              <SelectItem value="classification">{{ t('Classification') }}</SelectItem>
              <SelectItem value="regression">{{ t('Regression') }}</SelectItem>
              <SelectItem value="qasm">{{ t('OpenQASM') }}</SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="selectedMetric">
            <SelectTrigger class="h-10 w-auto max-w-full rounded-full border border-subtle bg-surface-card px-3.5 text-base md:text-sm font-sans text-primary hover:bg-surface-hover">
              <SelectValue :placeholder="t('All Metrics')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{{ t('All Metrics') }}</SelectItem>
              <SelectItem value="accuracy">{{ t('Accuracy') }}</SelectItem>
              <SelectItem value="f1">{{ t('F1 Score') }}</SelectItem>
              <SelectItem value="rmse">{{ t('RMSE') }}</SelectItem>
              <SelectItem value="fidelity">{{ t('Fidelity') }}</SelectItem>
              <SelectItem value="gate_count">{{ t('Gate Count') }}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <!-- Section Header + Card Grid -->
      <section>
        <SectionHeader
          :icon="Trophy"
          :title="t('Active Competitions')"
          :description="t('Join time-boxed quantum challenges with official rules and live leaderboards.')"
          :count="isPending ? null : totalItems"
          :loading="isPending"
        />

        <Alert v-if="joinError" variant="danger" class="mb-5" :title="t('Could not join competition')">
          {{ joinError }}
        </Alert>

        <!-- Error State -->
        <Alert v-if="isError" variant="danger" class="mb-5" :title="t('Failed to load competitions')">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <span>{{ error instanceof Error ? error.message : t('Unknown error') }}</span>
            <Button variant="secondary" size="sm" class="min-h-10" @click="() => refetch()">
              {{ t('Retry') }}
            </Button>
          </div>
        </Alert>

        <!-- Loading Skeleton -->
        <CardGridSkeleton v-if="isPending && competitions.length === 0" :count="8" />

        <!-- Empty State -->
        <EmptyState
          v-else-if="!isPending && competitions.length === 0"
          :title="t('No competitions match your filters')"
          :description="t('Try clearing filters or check back for new quantum challenges.')"
        />

        <!-- Competition Cards Grid -->
        <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <CompetitionCard
            v-for="c in competitions"
            :key="`${c.owner?.id ?? 'org'}-${c.id}`"
            :competition="c"
            :joining="joiningSlug === c.slug"
            show-join
            @join="handleQuickJoin"
          />
        </div>

        <!-- Pagination -->
        <div v-if="totalPages > 1" class="mt-6 flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-secondary tabular-nums">
          <span>
            {{ t('Page') }} {{ currentPage }} / {{ totalPages }} ({{ totalItems }} {{ t('competitions') }})
          </span>
          <div class="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              class="min-h-10"
              :disabled="currentPage <= 1"
              @click="currentPage--"
            >
              {{ t('Prev') }}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              class="min-h-10"
              :disabled="currentPage >= totalPages"
              @click="currentPage++"
            >
              {{ t('Next') }}
            </Button>
          </div>
        </div>
      </section>
    </div>

    <!-- Admin Create Competition Modal -->
    <Modal
      :open="isCreateOpen"
      :title="t('Create Competition')"
      size="lg"
      @close="closeCreateModal"
    >
      <template #header>
        <div class="flex items-center gap-2.5">
          <Trophy class="h-5 w-5 shrink-0 text-white" />
          <h2 class="m-0 text-lg font-medium tracking-tight sm:text-xl">{{ t('Create Competition') }}</h2>
        </div>
      </template>

      <form id="create-competition-form" class="space-y-4" @submit.prevent="handleCreateSubmit">
        <Alert v-if="formError" variant="danger" :title="t('Validation error')">
          {{ formError }}
        </Alert>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Title') }} *</label>
            <input
              v-model="formTitle"
              type="text"
              :placeholder="t('e.g. SiamQuantum VQE Challenge 2026')"
              class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </div>
          <div>
            <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Slug (optional)') }}</label>
            <input
              v-model="formSlug"
              type="text"
              placeholder="siamquantum-vqe-2026"
              class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 font-mono text-base md:text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
            />
            <p v-if="slugValidationError" class="mt-1 text-xs text-danger">{{ slugValidationError }}</p>
          </div>
        </div>

        <div>
          <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Description') }}</label>
          <textarea
            v-model="formDescription"
            rows="2"
            :placeholder="t('Competition overview and evaluation objective...')"
            class="w-full rounded-sm border border-subtle bg-page p-3 text-base md:text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>

        <div class="grid gap-4 sm:grid-cols-3">
          <div>
            <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Task Type') }}</label>
            <select
              v-model="formTaskType"
              class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:outline-none focus:ring-1 focus:ring-accent"
            >
              <option value="classification">{{ t('Classification') }}</option>
              <option value="regression">{{ t('Regression') }}</option>
              <option value="qasm">{{ t('QASM Circuit') }}</option>
            </select>
          </div>
          <div>
            <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Scoring Metric') }}</label>
            <select
              v-model="formMetricName"
              class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:outline-none focus:ring-1 focus:ring-accent"
            >
              <option v-for="m in metricOptions" :key="m.value" :value="m.value">{{ m.label }}</option>
            </select>
          </div>
          <div>
            <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Status') }}</label>
            <select
              v-model="formStatus"
              class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:outline-none focus:ring-1 focus:ring-accent"
            >
              <option value="active">{{ t('Active') }}</option>
              <option value="draft">{{ t('Draft') }}</option>
            </select>
          </div>
        </div>

        <div>
          <label class="mb-1 block text-xs font-medium text-secondary">
            {{ t('Ground Truth Dataset') }}
            <span v-if="formMetricName !== 'gate_count'" class="text-danger">*</span>
          </label>
          <select
            v-model="formDatasetId"
            class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:outline-none focus:ring-1 focus:ring-accent"
          >
            <option value="none">{{ t('None (only valid for QASM / gate_count)') }}</option>
            <option v-for="ds in availableDatasets" :key="ds.id" :value="String(ds.id)">
              {{ ds.title }} ({{ ds.latest_version || t('no version') }})
            </option>
          </select>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Starts At (optional)') }}</label>
            <input
              v-model="formStartsAt"
              type="datetime-local"
              class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </div>
          <div>
            <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Deadline / Ends At (optional)') }}</label>
            <input
              v-model="formEndsAt"
              type="datetime-local"
              class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </div>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Submission Limit / User') }}</label>
            <input
              v-model="formUserLimit"
              type="number"
              min="1"
              max="1000"
              :placeholder="t('e.g. 5')"
              class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </div>
          <div>
            <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Submission Limit / Team') }}</label>
            <input
              v-model="formTeamLimit"
              type="number"
              min="1"
              max="1000"
              :placeholder="t('e.g. 10')"
              class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </div>
        </div>

        <div>
          <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Competition Rules') }}</label>
          <textarea
            v-model="formRulesText"
            rows="3"
            :placeholder="t('Eligibility, external data policy, tie-breaking, and submission format rules...')"
            class="w-full rounded-sm border border-subtle bg-page p-3 text-base md:text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>
      </form>

      <template #footer>
        <Button variant="secondary" type="button" @click="closeCreateModal">
          {{ t('Cancel') }}
        </Button>
        <Button
          type="submit"
          form="create-competition-form"
          variant="primary"
          :disabled="createMutation.isPending.value"
        >
          {{ createMutation.isPending.value ? t('Creating...') : t('Create Competition') }}
        </Button>
      </template>
    </Modal>
  </PageShell>
</template>

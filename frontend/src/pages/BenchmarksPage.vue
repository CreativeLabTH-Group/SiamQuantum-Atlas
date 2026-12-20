<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Trophy, Search, Calendar, Award, Plus, X } from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useBenchmarksQuery,
  useCreateBenchmarkMutation,
  useResearchersLeaderboardQuery,
  type Benchmark,
} from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import { getTagVariant } from '@/lib/tagStyle'
import { plainTextSummary } from '@/lib/markdownText'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Input from '@/components/ui/Input.vue'
import { CardGridSkeleton, ListingCard, SectionHeader, SlideOverDrawer } from '@/components/ui'
import PageHeroBanner from '@/components/ui/PageHeroBanner.vue'
import PageShell from '@/components/ui/PageShell.vue'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { t } from '@/composables/useLocale'

const route = useRoute()
const router = useRouter()

const { data: authUser, isPending: isAuthPending } = useAuthUserQuery()

const searchQuery = ref('')
const debouncedSearch = ref('')
const selectedStatus = ref('all')
const selectedTaskType = ref('all')
const selectedMetric = ref('all')
const page = ref(1)

const statusOptions = [
  { value: 'all', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'closed', label: 'Closed' },
] as const

let debounceTimer: ReturnType<typeof setTimeout> | undefined
watch(searchQuery, (val) => {
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    debouncedSearch.value = val
    page.value = 1
  }, 250)
})
watch([selectedStatus, selectedTaskType, selectedMetric], () => {
  page.value = 1
})

const queryParams = computed(() => ({
  q: debouncedSearch.value,
  status: selectedStatus.value,
  task_type: selectedTaskType.value,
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
    query: hostId(b) ? { owner: hostId(b) } : undefined,
  }
}

function hostId(b: Benchmark): string | undefined {
  return b.owner?.id || b.owner_id || undefined
}

function hostName(b: Benchmark): string | null {
  return b.owner?.display_name || b.owner?.organization || null
}

function formatDate(iso: string | null) {
  if (!iso) return t('Open')
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

const createMutation = useCreateBenchmarkMutation()
const isCreateOpen = ref(false)
const showSignInPrompt = ref(false)
const formTitle = ref('')
const formSubtitle = ref('')
const formVisibility = ref<'private' | 'public'>('private')
const formError = ref('')

function openCreateDrawer() {
  formError.value = ''
  isCreateOpen.value = true
}

function closeCreateDrawer() {
  if (createMutation.isPending.value) return
  isCreateOpen.value = false
}

function handleCreateQueryParam() {
  if (route.query.create !== '1' || isAuthPending.value) return
  if (!authUser.value) {
    showSignInPrompt.value = true
  } else {
    showSignInPrompt.value = false
    openCreateDrawer()
  }
  const nextQuery = { ...route.query }
  delete nextQuery.create
  router.replace({ query: nextQuery })
}

onMounted(handleCreateQueryParam)
watch([() => route.query.create, authUser, isAuthPending], handleCreateQueryParam)

async function handleCreateSubmit() {
  formError.value = ''
  const title = formTitle.value.trim()
  if (!title) {
    formError.value = t('Title is required.')
    return
  }

  try {
    const created = await createMutation.mutateAsync({
      title,
      subtitle: formSubtitle.value.trim() || undefined,
      visibility: formVisibility.value,
    })
    const ownerId = created.owner?.id || created.owner_id || undefined
    formTitle.value = ''
    formSubtitle.value = ''
    formVisibility.value = 'private'
    isCreateOpen.value = false
    router.push({
      path: `/benchmarks/${encodeURIComponent(created.slug)}`,
      query: ownerId ? { owner: ownerId } : undefined,
    })
  } catch (err: unknown) {
    formError.value = err instanceof Error ? err.message : t('Failed to create benchmark.')
  }
}
</script>

<template>
  <PageShell>
    <div class="space-y-8">
      <PageHeroBanner
        class="mb-0"
        :title="t('Quantum Benchmarks')"
        :description="t('Deterministic evaluation challenges, competition rules, and live leaderboards')"
        learn-more-to="/docs/competitions/guide"
        image="/covers/competitions.jpg"
      >
        <template #actions>
          <Button
            v-if="authUser"
            variant="primary"
            size="md"
            class="rounded-full"
            @click="openCreateDrawer"
          >
            <Plus class="w-4 h-4" />
            {{ t('New Benchmark') }}
          </Button>
          <RouterLink
            v-else
            :to="{ path: '/login', query: { redirect: '/benchmarks?create=1' } }"
            class="no-underline"
          >
            <Button variant="primary" size="md" class="rounded-full">
              {{ t('Sign in to publish') }}
            </Button>
          </RouterLink>
        </template>
      </PageHeroBanner>

      <Alert v-if="showSignInPrompt && !authUser" variant="warning" :title="t('Sign in required to create a benchmark')">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ t('Sign in to create a benchmark and start adding tasks.') }}</span>
          <RouterLink
            :to="{ path: '/login', query: { redirect: '/benchmarks?create=1' } }"
            class="no-underline"
          >
            <Button variant="primary" size="sm" class="rounded-full">{{ t('Sign in') }}</Button>
          </RouterLink>
        </div>
      </Alert>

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
            :placeholder="t('Search benchmarks by title or description...')"
            :aria-label="t('Search benchmarks')"
            class="w-full h-11 rounded-full border border-subtle bg-surface-card pl-11 text-[14px] text-sqa-text-primary placeholder:text-sqa-text-muted transition-colors focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
            :class="searchQuery ? 'pr-10' : 'pr-4'"
          />
          <button
            v-if="searchQuery"
            type="button"
            class="absolute right-3 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full text-sqa-text-muted transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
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
            class="rounded-full px-3.5 py-1.5 text-[13px] font-medium border transition-colors cursor-pointer"
            :class="selectedStatus === opt.value
              ? 'bg-accent text-white border-accent'
              : 'bg-surface-card text-secondary border-subtle hover:bg-surface-hover hover:text-primary'"
            @click="selectedStatus = opt.value"
          >
            {{ t(opt.label) }}
          </button>

          <Select v-model="selectedTaskType">
            <SelectTrigger class="w-auto h-auto rounded-full border border-subtle bg-surface-card px-3.5 py-1.5 text-[13px] font-sans text-primary hover:bg-surface-hover">
              <SelectValue :placeholder="t('All Tasks')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{{ t('All Tasks') }}</SelectItem>
              <SelectItem value="classification">{{ t('Classification') }}</SelectItem>
              <SelectItem value="regression">{{ t('Regression') }}</SelectItem>
              <SelectItem value="qasm">{{ t('OpenQASM') }}</SelectItem>
              <SelectItem value="suite">{{ t('Suite') }}</SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="selectedMetric">
            <SelectTrigger class="w-auto h-auto rounded-full border border-subtle bg-surface-card px-3.5 py-1.5 text-[13px] font-sans text-primary hover:bg-surface-hover">
              <SelectValue :placeholder="t('All Metrics')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{{ t('All Metrics') }}</SelectItem>
              <SelectItem value="accuracy">{{ t('Accuracy') }}</SelectItem>
              <SelectItem value="f1">{{ t('F1 Score') }}</SelectItem>
              <SelectItem value="rmse">{{ t('RMSE') }}</SelectItem>
              <SelectItem value="fidelity">{{ t('Fidelity') }}</SelectItem>
              <SelectItem value="gate_count">{{ t('Gate Count') }}</SelectItem>
              <SelectItem value="score">{{ t('Score') }}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <!-- Section Header + Card Grid -->
      <section>
        <SectionHeader
          :icon="Trophy"
          :title="t('Explore Benchmarks')"
          :description="t('Deterministic evaluation tasks with standardized metrics and reproducible leaderboards.')"
          :count="isPending ? null : total"
          :loading="isPending"
        />

        <Alert v-if="isError" variant="danger" class="mb-5" :title="t('Failed to load benchmarks')">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <span>{{ error instanceof Error ? error.message : 'Unknown error' }}</span>
            <Button size="sm" @click="() => refetch()">{{ t('Retry') }}</Button>
          </div>
        </Alert>

        <CardGridSkeleton v-if="isPending" :count="8" />

        <EmptyState
          v-else-if="benchmarks.length === 0"
          :title="t('No benchmarks match your filters')"
          :description="t('Try clearing filters or check back for new quantum challenges.')"
        />

        <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <RouterLink
            v-for="b in benchmarks"
            :key="`${b.owner?.id}-${b.id}`"
            :to="benchmarkLink(b)"
            class="group block h-full no-underline"
          >
            <ListingCard>
              <div class="flex flex-nowrap items-center gap-1.5 overflow-hidden">
                <Badge :variant="getTagVariant(b.status)" :tag="b.status" size="sm" class="shrink-0">
                  {{ b.status.toUpperCase() }}
                </Badge>
                <Badge :variant="getTagVariant(b.metric_name)" :tag="b.metric_name" size="sm" class="truncate">
                  {{ b.metric_name.toUpperCase() }} ({{ b.metric_direction.toUpperCase() }})
                </Badge>
              </div>
              <h2 class="mt-3 text-[15px] leading-snug font-semibold text-white m-0 line-clamp-2">{{ b.title }}</h2>
              <p class="mt-1.5 mb-0 line-clamp-2 text-[12.5px] leading-5 text-sqa-text-secondary">
                <span v-if="hostName(b)" class="text-sqa-text-muted">
                  <button
                    v-if="hostId(b)"
                    type="button"
                    class="inline bg-transparent border-0 p-0 text-left text-inherit cursor-pointer hover:text-accent hover:underline transition-colors"
                    @click.prevent.stop="router.push('/researchers/' + encodeURIComponent(hostId(b) ?? ''))"
                  >{{ hostName(b) }}</button>
                  <template v-else>{{ hostName(b) }}</template>
                  ·
                </span>{{ plainTextSummary(b.subtitle || b.description, 160) || t('Deterministic quantum evaluation challenge.') }}</p>

              <template #footer>
                <span class="flex items-center gap-1.5 tabular-nums truncate">
                  <Trophy class="w-3.5 h-3.5 text-white shrink-0" />
                  <span class="truncate">{{ b.submission_count }} {{ t('submissions') }}</span>
                </span>
                <span class="flex items-center gap-1.5 shrink-0">
                  <Calendar class="w-3.5 h-3.5 text-white shrink-0" />
                  {{ formatDate(b.ends_at) }}
                </span>
              </template>
            </ListingCard>
          </RouterLink>
        </div>
      </section>

      <!-- Top Researchers Strip -->
      <Card v-if="researchers && researchers.length > 0" :title="t('Global Researcher Rankings')" :subtitle="t('Aggregated across benchmark placements and published datasets')">
        <div class="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <RouterLink
            v-for="r in researchers.slice(0, 8)"
            :key="r.user.id"
            :to="`/researchers/${encodeURIComponent(r.user.id)}`"
            class="flex items-center justify-between rounded-2xl border border-subtle bg-surface-elevated hover:bg-surface-hover px-3 py-2.5 no-underline transition-colors"
          >
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="text-xs font-semibold text-accent tabular-nums">#{{ r.rank }}</span>
              <div class="min-w-0">
                <div class="truncate text-xs font-semibold text-primary">{{ r.user.display_name }}</div>
                <div class="truncate text-xs text-muted">{{ r.user.organization || t('Independent') }}</div>
              </div>
            </div>
            <div class="flex items-center gap-1 text-xs font-medium text-accent tabular-nums">
              <Award class="w-4 h-4" />
              {{ r.points }}
            </div>
          </RouterLink>
        </div>
      </Card>
    </div>

    <SlideOverDrawer
      :open="isCreateOpen"
      :title="t('New Benchmark')"
      :description="t('Create a benchmark suite. You can attach tasks and record model scores next.')"
      @update:open="isCreateOpen = $event"
      @close="closeCreateDrawer"
    >
      <Alert v-if="formError" variant="danger" class="mb-4">
        {{ formError }}
      </Alert>

      <form id="create-benchmark-form" class="space-y-5" @submit.prevent="handleCreateSubmit">
        <Input
          v-model="formTitle"
          :label="t('Title')"
          :placeholder="t('e.g. Quantum Circuit Evaluation Suite')"
          required
        />
        <Input
          v-model="formSubtitle"
          :label="t('Subtitle')"
          :placeholder="t('Short one-line summary')"
        />
        <div class="flex flex-col gap-1.5">
          <label for="benchmark-visibility" class="text-xs font-medium text-secondary">
            {{ t('Visibility') }}
          </label>
          <select
            id="benchmark-visibility"
            v-model="formVisibility"
            class="h-9 w-full rounded-sm border border-subtle bg-surface-card px-3 text-[14px] text-primary transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          >
            <option value="private">{{ t('Private') }}</option>
            <option value="public">{{ t('Public') }}</option>
          </select>
          <p class="m-0 text-xs text-muted">
            {{ t('Private benchmarks are visible only to you and your collaborators until they are ready to publish.') }}
          </p>
        </div>
      </form>

      <template #footer>
        <Button
          variant="ghost"
          class="rounded-full"
          :disabled="createMutation.isPending.value"
          @click="closeCreateDrawer"
        >
          {{ t('Cancel') }}
        </Button>
        <Button
          type="submit"
          form="create-benchmark-form"
          variant="primary"
          class="rounded-full"
          :disabled="createMutation.isPending.value"
        >
          {{ createMutation.isPending.value ? t('Creating...') : t('Create Benchmark') }}
        </Button>
      </template>
    </SlideOverDrawer>
  </PageShell>
</template>

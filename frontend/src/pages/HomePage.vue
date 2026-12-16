<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  ArrowRight,
  BookOpen,
  Boxes,
  Code2,
  Database,
  Flag,
  LogIn,
  MessageSquare,
  Sparkles,
  Trophy,
  User as UserIcon,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useBenchmarksQuery,
  useCoursesQuery,
  useDatasetsQuery,
  useModelsQuery,
  useNotebooksQuery,
  usePlatformStatsQuery,
  type Benchmark,
  type CourseItem,
  type Dataset,
  type ModelItem,
  type NotebookItem,
} from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import StatItem from '@/components/ui/StatItem.vue'
import { t } from '@/composables/useLocale'

const { data: authUser, isPending: authPending } = useAuthUserQuery()

const datasetsParams = ref({ page: 1, limit: 4 })
const benchmarksParams = ref({ page: 1, limit: 4 })

const {
  data: datasetsData,
  isPending: datasetsPending,
  isError: datasetsError,
} = useDatasetsQuery(datasetsParams)

const {
  data: notebooksData,
  isPending: notebooksPending,
  isError: notebooksError,
} = useNotebooksQuery()

const {
  data: coursesData,
  isPending: coursesPending,
  isError: coursesError,
} = useCoursesQuery()

const {
  data: benchmarksData,
  isPending: benchmarksPending,
  isError: benchmarksError,
} = useBenchmarksQuery(benchmarksParams)

const {
  data: modelsData,
  isPending: modelsPending,
  isError: modelsError,
} = useModelsQuery()

const {
  data: platformStats,
  isPending: platformStatsPending,
  isError: platformStatsError,
} = usePlatformStatsQuery()

const displayName = computed(() => {
  if (!authUser.value) return ''
  return authUser.value.display_name?.trim() || authUser.value.email
})

const publishedCourses = computed<CourseItem[]>(() =>
  (coursesData.value ?? []).filter((c) => c.status === 'published')
)

const recentNotebooks = computed<NotebookItem[]>(() => (notebooksData.value ?? []).slice(0, 4))
const recentDatasets = computed<Dataset[]>(() => (datasetsData.value?.items ?? []).slice(0, 3))
const recentBenchmarks = computed<Benchmark[]>(() => (benchmarksData.value?.items ?? []).slice(0, 3))
const recentModels = computed<ModelItem[]>(() => (modelsData.value ?? []).slice(0, 4))

const statsCards = computed(() => [
  {
    key: 'datasets',
    label: t('Datasets'),
    to: '/datasets',
    icon: Database,
    count: platformStats.value?.datasets ?? 0,
    pending: platformStatsPending.value,
    error: platformStatsError.value,
  },
  {
    key: 'notebooks',
    label: t('Notebooks'),
    to: '/notebooks',
    icon: Code2,
    count: platformStats.value?.notebooks ?? 0,
    pending: platformStatsPending.value,
    error: platformStatsError.value,
  },
  {
    key: 'competitions',
    label: t('Competitions'),
    to: '/competitions',
    icon: Flag,
    count: platformStats.value?.competitions ?? 0,
    pending: platformStatsPending.value,
    error: platformStatsError.value,
  },
  {
    key: 'courses',
    label: t('Courses'),
    to: '/courses',
    icon: BookOpen,
    count: platformStats.value?.courses ?? 0,
    pending: platformStatsPending.value,
    error: platformStatsError.value,
  },
  {
    key: 'discussions',
    label: t('Discussions'),
    to: '/competitions',
    icon: MessageSquare,
    count: platformStats.value?.discussions ?? 0,
    pending: platformStatsPending.value,
    error: platformStatsError.value,
  },
])

const starterCards = [
  {
    title: 'Explore Datasets',
    description: 'Browse versioned quantum research datasets, schemas, and downloadable artifacts.',
    to: '/datasets',
    icon: Database,
    cta: 'Browse Datasets',
  },
  {
    title: 'Join Competitions',
    description: 'Enter time-boxed quantum challenges with official rules, teams, and live leaderboards.',
    to: '/competitions',
    icon: Flag,
    cta: 'View Competitions',
  },
  {
    title: 'Learn with Courses',
    description: 'Follow structured quantum computing tracks with linked datasets and exercises.',
    to: '/courses',
    icon: BookOpen,
    cta: 'Start Learning',
  },
  {
    title: 'Run Notebooks',
    description: 'Inspect and launch Python, QASM, and TypeScript quantum research notebooks.',
    to: '/notebooks',
    icon: Code2,
    cta: 'Open Notebooks',
  },
  {
    title: 'Evaluate Benchmarks',
    description: 'Review deterministic scoring tasks and live researcher leaderboards.',
    to: '/benchmarks',
    icon: Trophy,
    cta: 'View Benchmarks',
  },
  {
    title: 'Discover Models',
    description: 'Explore shared quantum circuits, Qiskit artifacts, and model versions.',
    to: '/models',
    icon: Boxes,
    cta: 'Browse Models',
  },
]

const hasAnyFeedError = computed(
  () =>
    platformStatsError.value ||
    datasetsError.value ||
    notebooksError.value ||
    coursesError.value ||
    benchmarksError.value ||
    modelsError.value
)

function notebookLink(nb: NotebookItem) {
  return {
    path: `/notebooks/${encodeURIComponent(nb.slug)}`,
    query: nb.owner_id ? { owner: nb.owner_id } : undefined,
  }
}

function datasetLink(ds: Dataset) {
  return {
    path: `/datasets/${encodeURIComponent(ds.slug)}`,
    query: ds.owner?.id ? { owner: ds.owner.id } : undefined,
  }
}

function benchmarkLink(bm: Benchmark) {
  return {
    path: `/benchmarks/${encodeURIComponent(bm.slug)}`,
    query: bm.owner?.id ? { owner: bm.owner.id } : undefined,
  }
}

function modelLink(m: ModelItem) {
  return {
    path: `/models/${encodeURIComponent(m.slug)}`,
    query: m.owner_id ? { owner: m.owner_id } : undefined,
  }
}
</script>

<template>
  <PageShell>
    <PageHeader
      :title="authPending ? 'Welcome' : authUser ? `Welcome, ${displayName}` : 'Welcome, Guest'"
      :description="
        authUser
          ? 'Jump back into datasets, notebooks, courses, benchmarks, and models across the SiamQuantum workspace.'
          : 'Sign in to publish datasets, run notebooks, track course progress, and submit benchmark evaluations.'
      "
    >
      <template #actions>
        <RouterLink
          v-if="!authPending && !authUser"
          to="/login?redirect=/home"
          class="no-underline"
        >
          <Button variant="primary" size="sm">
            <LogIn class="h-4 w-4" />
            <span>Sign in</span>
          </Button>
        </RouterLink>
        <RouterLink
          v-else-if="authUser"
          to="/profile"
          class="no-underline"
        >
          <Button variant="secondary" size="sm">
            <UserIcon class="h-4 w-4 text-accent" />
            <span>View Profile</span>
          </Button>
        </RouterLink>
        <RouterLink to="/datasets" class="no-underline">
          <Button variant="secondary" size="sm">
            <Database class="h-4 w-4 text-accent" />
            <span>Explore Datasets</span>
          </Button>
        </RouterLink>
      </template>
    </PageHeader>

    <div class="space-y-6">
      <!-- Live Local Stats Row -->
      <section aria-label="Platform statistics" class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatItem
          v-for="stat in statsCards"
          :key="stat.key"
          :label="stat.label"
          :value="stat.pending ? '—' : stat.error ? '—' : stat.count"
          :icon="stat.icon"
          :to="stat.to"
        />
      </section>

      <Alert v-if="hasAnyFeedError" variant="warning" title="Some live workspace feeds could not be loaded">
        <span>Check that the local API server is running to see all live counts and items.</span>
      </Alert>

      <!-- Starter Navigation Cards -->
      <section class="space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="text-xs font-semibold uppercase tracking-wider text-secondary m-0">
            Get Started
          </h2>
        </div>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <RouterLink
            v-for="card in starterCards"
            :key="card.to"
            :to="card.to"
            class="group flex flex-col justify-between rounded-md border border-subtle bg-surface p-4 no-underline transition-colors hover:bg-surface-hover"
          >
            <div class="space-y-2">
              <div class="flex items-center gap-2.5">
                <div class="flex h-8 w-8 items-center justify-center rounded-sm bg-accent-tint text-accent">
                  <component :is="card.icon" class="h-4 w-4" />
                </div>
                <h3 class="text-sm font-semibold text-primary group-hover:text-accent transition-colors m-0">
                  {{ card.title }}
                </h3>
              </div>
              <p class="text-xs leading-relaxed text-secondary m-0">
                {{ card.description }}
              </p>
            </div>
            <div class="mt-3 inline-flex items-center gap-1 text-xs font-medium text-accent">
              <span>{{ card.cta }}</span>
              <ArrowRight class="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </div>
          </RouterLink>
        </div>
      </section>

      <!-- Live Content Sections -->
      <div class="grid gap-6 lg:grid-cols-2">
        <!-- Courses -->
        <Card>
          <template #header>
            <div class="flex items-center gap-2">
              <BookOpen class="h-4 w-4 text-accent" />
              <h2 class="text-base font-semibold text-primary m-0">Courses</h2>
            </div>
          </template>
          <template #header-right>
            <RouterLink to="/courses" class="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline no-underline">
              <span>All courses</span>
              <ArrowRight class="h-3.5 w-3.5" />
            </RouterLink>
          </template>

          <div v-if="coursesPending" class="space-y-2.5">
            <Skeleton v-for="n in 3" :key="n" class="h-14 w-full" />
          </div>
          <EmptyState v-else-if="publishedCourses.length === 0" title="No published courses yet" />
          <div v-else class="space-y-2">
            <RouterLink
              v-for="course in publishedCourses.slice(0, 4)"
              :key="course.id"
              :to="`/courses/${encodeURIComponent(course.slug)}`"
              class="flex items-center justify-between gap-3 rounded-sm border border-subtle bg-page px-3.5 py-2.5 no-underline transition-colors hover:bg-surface-hover"
            >
              <div class="min-w-0">
                <p class="truncate text-sm font-medium text-primary m-0">{{ course.title }}</p>
                <p class="truncate text-xs text-secondary m-0">{{ course.summary || course.owner_name }}</p>
              </div>
              <Badge variant="neutral" class="shrink-0">
                {{ course.lesson_count }} {{ course.lesson_count === 1 ? 'lesson' : 'lessons' }}
              </Badge>
            </RouterLink>
          </div>
        </Card>

        <!-- Notebooks -->
        <Card>
          <template #header>
            <div class="flex items-center gap-2">
              <Code2 class="h-4 w-4 text-accent" />
              <h2 class="text-base font-semibold text-primary m-0">Recent Notebooks</h2>
            </div>
          </template>
          <template #header-right>
            <RouterLink to="/notebooks" class="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline no-underline">
              <span>All notebooks</span>
              <ArrowRight class="h-3.5 w-3.5" />
            </RouterLink>
          </template>

          <div v-if="notebooksPending" class="space-y-2.5">
            <Skeleton v-for="n in 3" :key="n" class="h-14 w-full" />
          </div>
          <EmptyState v-else-if="recentNotebooks.length === 0" title="No notebooks available yet" />
          <div v-else class="space-y-2">
            <RouterLink
              v-for="nb in recentNotebooks"
              :key="nb.id"
              :to="notebookLink(nb)"
              class="flex items-center justify-between gap-3 rounded-sm border border-subtle bg-page px-3.5 py-2.5 no-underline transition-colors hover:bg-surface-hover"
            >
              <div class="min-w-0">
                <p class="truncate text-sm font-medium text-primary m-0">{{ nb.title }}</p>
                <p class="truncate text-xs text-secondary m-0">{{ nb.owner_name || 'Researcher' }}</p>
              </div>
              <Badge variant="primary" class="shrink-0 uppercase">{{ nb.language }}</Badge>
            </RouterLink>
          </div>
        </Card>

        <!-- Models -->
        <Card>
          <template #header>
            <div class="flex items-center gap-2">
              <Boxes class="h-4 w-4 text-accent" />
              <h2 class="text-base font-semibold text-primary m-0">Models</h2>
            </div>
          </template>
          <template #header-right>
            <RouterLink to="/models" class="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline no-underline">
              <span>All models</span>
              <ArrowRight class="h-3.5 w-3.5" />
            </RouterLink>
          </template>

          <div v-if="modelsPending" class="space-y-2.5">
            <Skeleton v-for="n in 3" :key="n" class="h-14 w-full" />
          </div>
          <EmptyState v-else-if="recentModels.length === 0" title="No models published yet" />
          <div v-else class="space-y-2">
            <RouterLink
              v-for="model in recentModels"
              :key="model.id"
              :to="modelLink(model)"
              class="flex items-center justify-between gap-3 rounded-sm border border-subtle bg-page px-3.5 py-2.5 no-underline transition-colors hover:bg-surface-hover"
            >
              <div class="min-w-0">
                <p class="truncate text-sm font-medium text-primary m-0">{{ model.title }}</p>
                <p class="truncate text-xs text-secondary m-0">{{ model.task_type }} · {{ model.owner_name }}</p>
              </div>
              <Badge variant="info" class="shrink-0">{{ model.framework }}</Badge>
            </RouterLink>
          </div>
        </Card>

        <!-- Datasets & Benchmarks -->
        <Card>
          <template #header>
            <div class="flex items-center gap-2">
              <Database class="h-4 w-4 text-accent" />
              <h2 class="text-base font-semibold text-primary m-0">Datasets &amp; Benchmarks</h2>
            </div>
          </template>
          <template #header-right>
            <div class="flex items-center gap-3 text-xs font-medium">
              <RouterLink to="/datasets" class="text-accent hover:underline no-underline">Datasets</RouterLink>
              <RouterLink to="/benchmarks" class="text-accent hover:underline no-underline">Benchmarks</RouterLink>
            </div>
          </template>

          <div v-if="datasetsPending || benchmarksPending" class="space-y-2.5">
            <Skeleton v-for="n in 2" :key="n" class="h-14 w-full" />
          </div>
          <EmptyState
            v-else-if="recentDatasets.length === 0 && recentBenchmarks.length === 0"
            title="No datasets or benchmarks published yet"
          />
          <div v-else class="space-y-2">
            <RouterLink
              v-for="ds in recentDatasets"
              :key="`ds-${ds.id}`"
              :to="datasetLink(ds)"
              class="flex items-center justify-between gap-3 rounded-sm border border-subtle bg-page px-3.5 py-2.5 no-underline transition-colors hover:bg-surface-hover"
            >
              <div class="min-w-0">
                <p class="truncate text-sm font-medium text-primary m-0">{{ ds.title }}</p>
                <p class="truncate text-xs text-secondary m-0">{{ ds.summary || ds.domain }}</p>
              </div>
              <Badge variant="neutral" class="shrink-0">Dataset</Badge>
            </RouterLink>

            <RouterLink
              v-for="bm in recentBenchmarks"
              :key="`bm-${bm.id}`"
              :to="benchmarkLink(bm)"
              class="flex items-center justify-between gap-3 rounded-sm border border-subtle bg-page px-3.5 py-2.5 no-underline transition-colors hover:bg-surface-hover"
            >
              <div class="min-w-0">
                <p class="truncate text-sm font-medium text-primary m-0">{{ bm.title }}</p>
                <p class="truncate text-xs text-secondary m-0">{{ bm.metric_name }} · {{ bm.submission_count }} submissions</p>
              </div>
              <Badge variant="warning" class="shrink-0">Benchmark</Badge>
            </RouterLink>
          </div>
        </Card>
      </div>
    </div>
  </PageShell>
</template>

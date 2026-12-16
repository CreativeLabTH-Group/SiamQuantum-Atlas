<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  ArrowRight,
  BookOpen,
  Boxes,
  Code2,
  Database,
  Globe,
  LogIn,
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
  type Benchmark,
  type CourseItem,
  type Dataset,
  type ModelItem,
  type NotebookItem,
} from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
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
    count: datasetsData.value?.total ?? 0,
    pending: datasetsPending.value,
    error: datasetsError.value,
    accent: 'text-cyan-300',
  },
  {
    key: 'notebooks',
    label: t('Notebooks'),
    to: '/notebooks',
    icon: Code2,
    count: notebooksData.value?.length ?? 0,
    pending: notebooksPending.value,
    error: notebooksError.value,
    accent: 'text-emerald-300',
  },
  {
    key: 'courses',
    label: t('Courses'),
    to: '/courses',
    icon: BookOpen,
    count: publishedCourses.value.length,
    pending: coursesPending.value,
    error: coursesError.value,
    accent: 'text-amber-300',
  },
  {
    key: 'benchmarks',
    label: t('Benchmarks'),
    to: '/benchmarks',
    icon: Trophy,
    count: benchmarksData.value?.total ?? 0,
    pending: benchmarksPending.value,
    error: benchmarksError.value,
    accent: 'text-sky-300',
  },
  {
    key: 'models',
    label: t('Models'),
    to: '/models',
    icon: Boxes,
    count: modelsData.value?.length ?? 0,
    pending: modelsPending.value,
    error: modelsError.value,
    accent: 'text-violet-300',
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
    title: 'Run Notebooks',
    description: 'Inspect and launch Python, QASM, and TypeScript quantum research notebooks.',
    to: '/notebooks',
    icon: Code2,
    cta: 'Open Notebooks',
  },
  {
    title: 'Learn with Courses',
    description: 'Follow structured quantum computing tracks with linked datasets and exercises.',
    to: '/courses',
    icon: BookOpen,
    cta: 'Start Learning',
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
  {
    title: 'Corpus Database',
    description: 'Search the full SiamQuantum Atlas literature and NLP-indexed record archive.',
    to: '/database',
    icon: Globe,
    cta: 'Open Database',
  },
]

const hasAnyFeedError = computed(
  () =>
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
  <div class="mx-auto w-full max-w-[1440px] space-y-6 pb-20 md:pb-8">
    <!-- Hero Greeting Banner -->
    <Card custom-class="border border-white/10">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="space-y-1.5">
          <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
            <Sparkles class="h-3.5 w-3.5" />
            <span>SiamQuantum Atlas</span>
          </div>

          <Skeleton v-if="authPending" class="h-8 w-64" />
          <h1
            v-else-if="authUser"
            class="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl"
          >
            Welcome, {{ displayName }}
          </h1>
          <h1
            v-else
            class="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl"
          >
            Welcome, Guest
          </h1>

          <p class="max-w-2xl text-xs leading-relaxed text-slate-300 sm:text-sm">
            <template v-if="authUser">
              Jump back into datasets, notebooks, courses, benchmarks, and models across the SiamQuantum workspace.
            </template>
            <template v-else>
              Sign in to publish datasets, run notebooks, track course progress, and submit benchmark evaluations.
            </template>
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <RouterLink
            v-if="!authPending && !authUser"
            to="/login?redirect=/home"
            class="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-cyan-300"
          >
            <LogIn class="h-4 w-4" />
            <span>Sign in</span>
          </RouterLink>
          <RouterLink
            v-else-if="authUser"
            to="/profile"
            class="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition hover:border-cyan-400/50 hover:bg-white/10"
          >
            <UserIcon class="h-4 w-4 text-cyan-300" />
            <span>View Profile</span>
          </RouterLink>
          <RouterLink
            to="/datasets"
            class="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition hover:border-cyan-400/50 hover:bg-white/10"
          >
            <Database class="h-4 w-4 text-cyan-300" />
            <span>Explore Datasets</span>
          </RouterLink>
        </div>
      </div>
    </Card>

    <!-- Live Local Stats Row -->
    <section aria-label="Platform statistics" class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <RouterLink
        v-for="stat in statsCards"
        :key="stat.key"
        :to="stat.to"
        class="group block rounded-2xl border border-white/10 bg-[#0a3a4f]/80 p-4 transition hover:border-cyan-400/50 hover:bg-[#0a3a4f]"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-slate-300">{{ stat.label }}</span>
          <component :is="stat.icon" class="h-4 w-4 transition-transform group-hover:scale-110" :class="stat.accent" />
        </div>
        <div class="mt-2">
          <Skeleton v-if="stat.pending" class="h-7 w-12" />
          <span v-else-if="stat.error" class="text-xl font-bold text-slate-400">—</span>
          <span v-else class="font-display text-2xl font-bold tracking-tight text-white">
            {{ stat.count }}
          </span>
        </div>
      </RouterLink>
    </section>

    <Alert v-if="hasAnyFeedError" variant="warning" title="Some live workspace feeds could not be loaded">
      <span>Check that the local API server is running to see all live counts and items.</span>
    </Alert>

    <!-- Starter Navigation Cards -->
    <section class="space-y-3">
      <div class="flex items-center justify-between">
        <h2 class="text-sm font-bold uppercase tracking-wider text-slate-300">
          Get Started
        </h2>
      </div>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <RouterLink
          v-for="card in starterCards"
          :key="card.to"
          :to="card.to"
          class="group flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0a3a4f]/70 p-4 transition hover:border-cyan-400/50 hover:bg-[#0a3a4f]"
        >
          <div class="space-y-2">
            <div class="flex items-center gap-2.5">
              <div class="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-400/15 text-cyan-300">
                <component :is="card.icon" class="h-4 w-4" />
              </div>
              <h3 class="text-sm font-bold text-white group-hover:text-cyan-200 transition-colors">
                {{ card.title }}
              </h3>
            </div>
            <p class="text-xs leading-relaxed text-slate-300">
              {{ card.description }}
            </p>
          </div>
          <div class="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-cyan-300">
            <span>{{ card.cta }}</span>
            <ArrowRight class="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </RouterLink>
      </div>
    </section>

    <!-- Live Content Sections -->
    <div class="grid gap-6 lg:grid-cols-2">
      <!-- Courses -->
      <Card custom-class="border border-white/10">
        <template #header>
          <div class="flex items-center gap-2">
            <BookOpen class="h-5 w-5 text-amber-300" />
            <h2 class="text-lg font-bold text-white">Courses</h2>
          </div>
        </template>
        <template #header-right>
          <RouterLink to="/courses" class="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 hover:text-cyan-200">
            <span>All courses</span>
            <ArrowRight class="h-3.5 w-3.5" />
          </RouterLink>
        </template>

        <div v-if="coursesPending" class="space-y-2.5">
          <Skeleton v-for="n in 3" :key="n" class="h-14 w-full" />
        </div>
        <EmptyState v-else-if="publishedCourses.length === 0" title="No published courses yet" />
        <div v-else class="space-y-2.5">
          <RouterLink
            v-for="course in publishedCourses.slice(0, 4)"
            :key="course.id"
            :to="`/courses/${encodeURIComponent(course.slug)}`"
            class="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 transition hover:border-cyan-400/50 hover:bg-white/10"
          >
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-white">{{ course.title }}</p>
              <p class="truncate text-xs text-slate-300">{{ course.summary || course.owner_name }}</p>
            </div>
            <Badge variant="neutral" class="shrink-0">
              {{ course.lesson_count }} {{ course.lesson_count === 1 ? 'lesson' : 'lessons' }}
            </Badge>
          </RouterLink>
        </div>
      </Card>

      <!-- Notebooks -->
      <Card custom-class="border border-white/10">
        <template #header>
          <div class="flex items-center gap-2">
            <Code2 class="h-5 w-5 text-emerald-300" />
            <h2 class="text-lg font-bold text-white">Recent Notebooks</h2>
          </div>
        </template>
        <template #header-right>
          <RouterLink to="/notebooks" class="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 hover:text-cyan-200">
            <span>All notebooks</span>
            <ArrowRight class="h-3.5 w-3.5" />
          </RouterLink>
        </template>

        <div v-if="notebooksPending" class="space-y-2.5">
          <Skeleton v-for="n in 3" :key="n" class="h-14 w-full" />
        </div>
        <EmptyState v-else-if="recentNotebooks.length === 0" title="No notebooks available yet" />
        <div v-else class="space-y-2.5">
          <RouterLink
            v-for="nb in recentNotebooks"
            :key="nb.id"
            :to="notebookLink(nb)"
            class="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 transition hover:border-cyan-400/50 hover:bg-white/10"
          >
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-white">{{ nb.title }}</p>
              <p class="truncate text-xs text-slate-300">{{ nb.owner_name || 'Researcher' }}</p>
            </div>
            <Badge variant="primary" class="shrink-0 uppercase">{{ nb.language }}</Badge>
          </RouterLink>
        </div>
      </Card>

      <!-- Models -->
      <Card custom-class="border border-white/10">
        <template #header>
          <div class="flex items-center gap-2">
            <Boxes class="h-5 w-5 text-violet-300" />
            <h2 class="text-lg font-bold text-white">Models</h2>
          </div>
        </template>
        <template #header-right>
          <RouterLink to="/models" class="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 hover:text-cyan-200">
            <span>All models</span>
            <ArrowRight class="h-3.5 w-3.5" />
          </RouterLink>
        </template>

        <div v-if="modelsPending" class="space-y-2.5">
          <Skeleton v-for="n in 3" :key="n" class="h-14 w-full" />
        </div>
        <EmptyState v-else-if="recentModels.length === 0" title="No models published yet" />
        <div v-else class="space-y-2.5">
          <RouterLink
            v-for="model in recentModels"
            :key="model.id"
            :to="modelLink(model)"
            class="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 transition hover:border-cyan-400/50 hover:bg-white/10"
          >
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-white">{{ model.title }}</p>
              <p class="truncate text-xs text-slate-300">{{ model.task_type }} · {{ model.owner_name }}</p>
            </div>
            <Badge variant="info" class="shrink-0">{{ model.framework }}</Badge>
          </RouterLink>
        </div>
      </Card>

      <!-- Datasets & Benchmarks -->
      <Card custom-class="border border-white/10">
        <template #header>
          <div class="flex items-center gap-2">
            <Database class="h-5 w-5 text-cyan-300" />
            <h2 class="text-lg font-bold text-white">Datasets &amp; Benchmarks</h2>
          </div>
        </template>
        <template #header-right>
          <div class="flex items-center gap-3 text-xs font-semibold">
            <RouterLink to="/datasets" class="text-cyan-300 hover:text-cyan-200">Datasets</RouterLink>
            <RouterLink to="/benchmarks" class="text-cyan-300 hover:text-cyan-200">Benchmarks</RouterLink>
          </div>
        </template>

        <div v-if="datasetsPending || benchmarksPending" class="space-y-2.5">
          <Skeleton v-for="n in 2" :key="n" class="h-14 w-full" />
        </div>
        <EmptyState
          v-else-if="recentDatasets.length === 0 && recentBenchmarks.length === 0"
          title="No datasets or benchmarks published yet"
        />
        <div v-else class="space-y-2.5">
          <RouterLink
            v-for="ds in recentDatasets"
            :key="`ds-${ds.id}`"
            :to="datasetLink(ds)"
            class="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 transition hover:border-cyan-400/50 hover:bg-white/10"
          >
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-white">{{ ds.title }}</p>
              <p class="truncate text-xs text-slate-300">{{ ds.summary || ds.domain }}</p>
            </div>
            <Badge variant="neutral" class="shrink-0">Dataset</Badge>
          </RouterLink>

          <RouterLink
            v-for="bm in recentBenchmarks"
            :key="`bm-${bm.id}`"
            :to="benchmarkLink(bm)"
            class="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 transition hover:border-cyan-400/50 hover:bg-white/10"
          >
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-white">{{ bm.title }}</p>
              <p class="truncate text-xs text-slate-300">{{ bm.metric_name }} · {{ bm.submission_count }} submissions</p>
            </div>
            <Badge variant="warning" class="shrink-0">Benchmark</Badge>
          </RouterLink>
        </div>
      </Card>
    </div>
  </div>
</template>

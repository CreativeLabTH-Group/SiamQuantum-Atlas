<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import {
  BookOpen,
  Boxes,
  Code2,
  Compass,
  Database,
  Flag,
  MessageSquare,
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
import CardThumbnail from '@/components/ui/CardThumbnail.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import StatItem from '@/components/ui/StatItem.vue'
import QuantumCat from '@/components/visual/QuantumCat.vue'
import { getTagVariant } from '@/lib/tagStyle'
import { plainTextSummary } from '@/lib/markdownText'
import { t } from '@/composables/useLocale'

const router = useRouter()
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
const recentDatasets = computed<Dataset[]>(() => (datasetsData.value?.items ?? []).slice(0, 2))
const recentBenchmarks = computed<Benchmark[]>(() => (benchmarksData.value?.items ?? []).slice(0, 2))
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

const starterLinks = computed(() => [
  {
    title: t('Explore Datasets'),
    description: t('Browse versioned quantum research datasets, schemas, and downloadable artifacts.'),
    to: '/datasets',
  },
  {
    title: t('Join Competitions'),
    description: t('Enter time-boxed quantum challenges with official rules, teams, and live leaderboards.'),
    to: '/competitions',
  },
  {
    title: t('Learn with Courses'),
    description: t('Follow structured quantum computing tracks with linked datasets and exercises.'),
    to: '/courses',
  },
  {
    title: t('Run Notebooks'),
    description: t('Inspect and launch Python, QASM, and TypeScript quantum research notebooks.'),
    to: '/notebooks',
  },
  {
    title: t('Evaluate Benchmarks'),
    description: t('Review deterministic scoring tasks and live researcher leaderboards.'),
    to: '/benchmarks',
  },
  {
    title: t('Discover Models'),
    description: t('Explore shared quantum circuits, Qiskit artifacts, and model versions.'),
    to: '/models',
  },
])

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
      variant="home"
      :title="authPending ? t('Welcome') : authUser ? t('Welcome, {name}', { name: displayName }) : t('Welcome, Guest')"
      :description="
        authUser
          ? t('Jump back into datasets, notebooks, courses, benchmarks, and models across the SiamQuantum workspace.')
          : t('Sign in to publish datasets, run notebooks, track course progress, and submit benchmark evaluations.')
      "
    >
      <template #actions>
        <RouterLink
          v-if="authUser"
          to="/profile"
          class="no-underline"
        >
          <Button variant="secondary" size="sm">
            <UserIcon class="w-4 h-4 text-white" />
            <span>{{ t('View Profile') }}</span>
          </Button>
        </RouterLink>
        <RouterLink to="/datasets" class="no-underline">
          <Button variant="secondary" size="sm">
            <Database class="w-4 h-4 text-white" />
            <span>{{ t('Explore Datasets') }}</span>
          </Button>
        </RouterLink>
      </template>
    </PageHeader>

    <div class="space-y-11 max-md:space-y-8">
      <!-- Live Local Stats Row -->
      <section :aria-label="t('Platform statistics')" class="grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
        <StatItem
          v-for="stat in statsCards"
          :key="stat.key"
          :label="stat.label"
          :value="stat.pending ? '—' : stat.error ? '—' : stat.count"
          :icon="stat.icon"
          :to="stat.to"
          class="sm:border-l sm:border-subtle sm:pl-5 first:sm:border-l-0 first:sm:pl-0"
        />
      </section>

      <Alert v-if="hasAnyFeedError" variant="warning" :title="t('Some live workspace feeds could not be loaded')">
        <span>{{ t('Check that the local API server is running to see all live counts and items.') }}</span>
      </Alert>

      <!-- Starter Directory -->
      <section class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div class="flex min-w-0 items-center gap-2.5">
            <Compass class="w-5 h-5 shrink-0 text-white" />
            <h2 class="text-[20px] leading-[1.4] font-medium sm:whitespace-nowrap text-sqa-text-primary m-0">
              {{ t('Get started') }}
            </h2>
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-x-8">
          <RouterLink
            v-for="item in starterLinks"
            :key="item.to"
            :to="item.to"
            class="group flex items-baseline justify-between gap-4 border-b border-subtle py-3.5 px-1 hover:bg-surface-card/40 no-underline transition-colors"
          >
            <div class="min-w-0 space-y-0.5">
              <h3 class="text-base font-medium text-sqa-text-primary m-0">
                {{ item.title }}
              </h3>
              <p class="text-xs leading-relaxed text-secondary m-0">
                {{ plainTextSummary(item.description, 160) }}
              </p>
            </div>
            <span class="shrink-0 text-xs font-medium text-accent">{{ t('Open') }}</span>
          </RouterLink>
        </div>
      </section>

      <!-- Live Content Sections -->
      <div class="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <!-- Courses -->
        <section class="min-w-0 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <div class="flex min-w-0 items-center gap-2.5">
              <BookOpen class="w-5 h-5 shrink-0 text-white" />
              <h2 class="text-[20px] leading-[1.4] font-medium sm:whitespace-nowrap text-sqa-text-primary m-0">{{ t('Courses') }}</h2>
            </div>
            <RouterLink to="/courses" class="shrink-0 text-xs font-medium text-accent hover:underline no-underline whitespace-nowrap">
              {{ t('All courses') }}
            </RouterLink>
          </div>

          <div v-if="coursesPending" class="space-y-2.5">
            <Skeleton v-for="n in 3" :key="n" class="h-14 w-full" />
          </div>
          <EmptyState v-else-if="publishedCourses.length === 0" :title="t('No published courses yet')" />
          <div v-else class="rounded-2xl border border-subtle bg-page divide-y divide-subtle overflow-hidden">
            <RouterLink
              v-for="course in publishedCourses.slice(0, 4)"
              :key="course.id"
              :to="`/courses/${encodeURIComponent(course.slug)}`"
              class="group flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-hover no-underline transition-colors"
            >
              <div class="flex min-w-0 items-center gap-3">
                <CardThumbnail
                  kind="course"
                  :src="(course as any).coverImage || (course as any).cover_image_url || (course as any).thumbnail || (course as any).thumbnail_url"
                  :alt="course.title"
                  :seed="course.slug"
                  container-class="w-28 aspect-[16/9] rounded-md border-0 shrink-0"
                />
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium text-primary m-0">{{ course.title }}</p>
                  <p v-if="course.summary" class="truncate text-xs text-secondary m-0">{{ course.summary }}</p>
                  <p v-else-if="course.owner_name" class="truncate text-xs text-secondary m-0">
                    <button
                      v-if="(course as any).owner_id"
                      type="button"
                      class="truncate max-w-full bg-transparent border-0 p-0 text-left text-inherit cursor-pointer hover:text-accent hover:underline transition-colors"
                      @click.prevent.stop="router.push('/researchers/' + encodeURIComponent((course as any).owner_id))"
                    >{{ course.owner_name }}</button>
                    <template v-else>{{ course.owner_name }}</template>
                  </p>
                </div>
              </div>
              <span class="shrink-0 text-xs text-secondary">
                {{ course.lesson_count }} {{ course.lesson_count === 1 ? t('lesson') : t('lessons') }}
              </span>
            </RouterLink>
          </div>
        </section>

        <!-- Notebooks -->
        <section class="min-w-0 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <div class="flex min-w-0 items-center gap-2.5">
              <Code2 class="w-5 h-5 shrink-0 text-white" />
              <h2 class="text-[20px] leading-[1.4] font-medium sm:whitespace-nowrap text-sqa-text-primary m-0">{{ t('Recent Notebooks') }}</h2>
            </div>
            <RouterLink to="/notebooks" class="shrink-0 text-xs font-medium text-accent hover:underline no-underline whitespace-nowrap">
              {{ t('All notebooks') }}
            </RouterLink>
          </div>

          <div v-if="notebooksPending" class="space-y-2.5">
            <Skeleton v-for="n in 3" :key="n" class="h-14 w-full" />
          </div>
          <EmptyState v-else-if="recentNotebooks.length === 0" :title="t('No notebooks available yet')" />
          <div v-else class="rounded-2xl border border-subtle bg-page divide-y divide-subtle overflow-hidden">
            <RouterLink
              v-for="nb in recentNotebooks"
              :key="nb.id"
              :to="notebookLink(nb)"
              class="group flex min-h-[64px] items-center justify-between gap-3 px-4 py-3 hover:bg-surface-hover no-underline transition-colors"
            >
              <div class="flex min-w-0 items-center gap-3">
                <CardThumbnail
                  kind="notebook"
                  :src="(nb as any).coverImage || (nb as any).cover_image_url || (nb as any).thumbnail || (nb as any).thumbnail_url"
                  :alt="nb.title"
                  :seed="nb.slug"
                  container-class="w-28 aspect-[16/9] rounded-md border-0 shrink-0"
                />
                <Badge
                  :variant="getTagVariant(nb.language)"
                  :tag="nb.language"
                  size="sm"
                  class="shrink-0 font-mono"
                >
                  {{ nb.language }}
                </Badge>
                <div class="min-w-0">
                  <p class="truncate text-base font-medium text-sqa-text-primary m-0">{{ nb.title }}</p>
                  <p class="truncate text-xs text-sqa-text-secondary m-0">
                    <button
                      v-if="nb.owner_id"
                      type="button"
                      class="truncate max-w-full bg-transparent border-0 p-0 text-left text-inherit cursor-pointer hover:text-accent hover:underline transition-colors"
                      @click.prevent.stop="router.push('/researchers/' + encodeURIComponent(nb.owner_id))"
                    >{{ nb.owner_name || t('Researcher') }}</button>
                    <template v-else>{{ nb.owner_name || t('Researcher') }}</template>
                  </p>
                </div>
              </div>
              <span class="shrink-0 font-mono text-xs text-sqa-text-muted">{{ t('Open') }}</span>
            </RouterLink>
          </div>
        </section>

        <!-- Models -->
        <section class="min-w-0 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <div class="flex min-w-0 items-center gap-2.5">
              <Boxes class="w-5 h-5 shrink-0 text-white" />
              <h2 class="text-[20px] leading-[1.4] font-medium sm:whitespace-nowrap text-sqa-text-primary m-0">{{ t('Models') }}</h2>
            </div>
            <RouterLink to="/models" class="shrink-0 text-xs font-medium text-accent hover:underline no-underline whitespace-nowrap">
              {{ t('All models') }}
            </RouterLink>
          </div>

          <div v-if="modelsPending" class="space-y-2.5">
            <Skeleton v-for="n in 3" :key="n" class="h-14 w-full" />
          </div>
          <EmptyState v-else-if="recentModels.length === 0" :title="t('No models published yet')" />
          <div v-else class="rounded-2xl border border-subtle bg-page divide-y divide-subtle overflow-hidden">
            <RouterLink
              v-for="model in recentModels"
              :key="model.id"
              :to="modelLink(model)"
              class="group flex items-center gap-3.5 px-4 py-3 hover:bg-surface-hover no-underline transition-colors"
            >
              <CardThumbnail
                kind="model"
                :src="(model as any).coverImage || (model as any).cover_image_url || (model as any).thumbnail || (model as any).thumbnail_url"
                :alt="model.title"
                :seed="model.slug"
                container-class="w-28 aspect-[16/9] rounded-md border-0 shrink-0"
              />
              <div class="min-w-0 flex-1 flex flex-col gap-1.5">
                <div class="flex items-baseline justify-between gap-3">
                  <p class="truncate text-[15px] font-medium text-primary m-0">{{ model.title }}</p>
                  <button
                    v-if="model.owner_id && model.owner_name"
                    type="button"
                    class="shrink-0 text-xs text-sqa-text-muted bg-transparent border-0 p-0 text-left cursor-pointer hover:text-accent hover:underline transition-colors"
                    @click.prevent.stop="router.push('/researchers/' + encodeURIComponent(model.owner_id))"
                  >{{ model.owner_name }}</button>
                  <span v-else class="shrink-0 text-xs text-sqa-text-muted">{{ model.owner_name }}</span>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <Badge
                    :variant="getTagVariant(model.framework)"
                    :tag="model.framework"
                    size="sm"
                    class="font-mono"
                  >
                    {{ model.framework }}
                  </Badge>
                  <Badge
                    :variant="getTagVariant(model.task_type)"
                    :tag="model.task_type"
                    size="sm"
                    class="font-mono"
                  >
                    {{ model.task_type }}
                  </Badge>
                  <Badge
                    v-if="model.latest_version"
                    :variant="getTagVariant('version')"
                    size="sm"
                    class="font-mono"
                  >
                    {{ model.latest_version }}
                  </Badge>
                </div>
              </div>
            </RouterLink>
          </div>
        </section>

        <!-- Datasets & Benchmarks -->
        <section class="min-w-0 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <div class="flex min-w-0 items-center gap-2.5">
              <Database class="w-5 h-5 shrink-0 text-white" />
              <h2 class="text-[20px] leading-[1.4] font-medium sm:whitespace-nowrap text-sqa-text-primary m-0">{{ t('Datasets & Benchmarks') }}</h2>
            </div>
            <div class="flex shrink-0 flex-wrap items-center gap-3 text-xs font-medium">
              <RouterLink to="/datasets" class="text-accent hover:underline no-underline">{{ t('Datasets') }}</RouterLink>
              <RouterLink to="/benchmarks" class="text-accent hover:underline no-underline">{{ t('Benchmarks') }}</RouterLink>
            </div>
          </div>

          <div v-if="datasetsPending || benchmarksPending" class="space-y-2.5">
            <Skeleton v-for="n in 3" :key="n" class="h-14 w-full" />
          </div>
          <EmptyState
            v-else-if="recentDatasets.length === 0 && recentBenchmarks.length === 0"
            :title="t('No datasets or benchmarks published yet')"
          />
          <div v-else class="rounded-2xl border border-subtle bg-page divide-y divide-subtle overflow-hidden">
            <RouterLink
              v-for="ds in recentDatasets"
              :key="`ds-${ds.id}`"
              :to="datasetLink(ds)"
              class="group flex min-h-[64px] items-center justify-between gap-3 px-4 py-3 hover:bg-surface-hover no-underline transition-colors"
            >
              <div class="flex min-w-0 flex-1 items-center gap-3.5">
                <CardThumbnail
                  kind="dataset"
                  :src="(ds as any).coverImage || (ds as any).cover_image_url || (ds as any).thumbnail || (ds as any).thumbnail_url"
                  :alt="ds.title"
                  :seed="ds.slug"
                  container-class="w-28 aspect-[16/9] rounded-md border-0 shrink-0"
                />
                <div class="min-w-0 flex-1 space-y-0.5">
                  <p class="text-base font-medium text-sqa-text-primary m-0 leading-snug">{{ ds.title }}</p>
                  <p class="line-clamp-2 text-xs text-sqa-text-secondary m-0 leading-relaxed">{{ ds.summary || ds.domain }}</p>
                </div>
              </div>
              <Badge :variant="getTagVariant('dataset')" size="sm" class="shrink-0">{{ t('Dataset') }}</Badge>
            </RouterLink>

            <RouterLink
              v-for="bm in recentBenchmarks"
              :key="`bm-${bm.id}`"
              :to="benchmarkLink(bm)"
              class="group flex min-h-[64px] items-center justify-between gap-3 px-4 py-3 hover:bg-surface-hover no-underline transition-colors"
            >
              <div class="flex min-w-0 flex-1 items-center gap-3.5">
                <CardThumbnail
                  kind="competition"
                  :src="(bm as any).coverImage || (bm as any).cover_image_url || (bm as any).thumbnail || (bm as any).thumbnail_url"
                  :alt="bm.title"
                  :seed="bm.slug"
                  container-class="w-28 aspect-[16/9] rounded-md border-0 shrink-0"
                />
                <div class="min-w-0 flex-1 space-y-0.5">
                  <p class="text-base font-medium text-sqa-text-primary m-0 leading-snug">{{ bm.title }}</p>
                  <p class="line-clamp-2 text-xs text-sqa-text-secondary m-0 leading-relaxed">
                    {{ bm.metric_name }} ({{ bm.submission_count }} {{ t('submissions') }}) · {{ bm.task_type }}
                  </p>
                </div>
              </div>
              <Badge :variant="getTagVariant('benchmark')" size="sm" class="shrink-0">{{ t('Benchmark') }}</Badge>
            </RouterLink>
          </div>
        </section>
      </div>
    </div>

    <div class="pointer-events-none fixed bottom-3 right-5 z-20 hidden h-[160px] w-[160px] md:block lg:h-[190px] lg:w-[190px]">
      <QuantumCat height="100%" />
    </div>
  </PageShell>
</template>

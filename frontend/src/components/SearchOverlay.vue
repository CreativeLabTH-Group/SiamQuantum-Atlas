<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import {
  ArrowLeft,
  BookOpen,
  Boxes,
  Database,
  FileText,
  GraduationCap,
  Search,
  Trophy,
  UserRound,
  Users,
  X,
} from 'lucide-vue-next'
import {
  useCoursesQuery,
  useResearchersSearchQuery,
  useTeamsSearchQuery,
} from '@/api/queries'
import { searchDocs } from '@/lib/docs'
import Skeleton from '@/components/ui/Skeleton.vue'
import { lang, t } from '@/composables/useLocale'
import { formatDate } from '@/lib/format'

interface CategoryResult {
  items: any[]
  total: number
}

interface SearchState {
  datasets: CategoryResult
  benchmarks: CategoryResult
  models: CategoryResult
  notebooks: CategoryResult
  courses: CategoryResult
  teams: CategoryResult
  people: CategoryResult
  docs: CategoryResult
}

const props = withDefaults(
  defineProps<{
    open?: boolean
    initialQuery?: string
    mode?: 'overlay' | 'page'
  }>(),
  {
    open: false,
    initialQuery: '',
    mode: 'overlay',
  }
)

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'submit', query: string): void
}>()

const router = useRouter()
const inputRef = ref<HTMLInputElement | null>(null)
const query = ref(props.initialQuery)
const isLoading = ref(false)
const hasLoadedOnce = ref(false)

const emptyState = (): SearchState => ({
  datasets: { items: [], total: 0 },
  benchmarks: { items: [], total: 0 },
  models: { items: [], total: 0 },
  notebooks: { items: [], total: 0 },
  courses: { items: [], total: 0 },
  teams: { items: [], total: 0 },
  people: { items: [], total: 0 },
  docs: { items: [], total: 0 },
})

const results = ref<SearchState>(emptyState())

let debounceTimer: ReturnType<typeof setTimeout> | null = null
let activeController: AbortController | null = null

const isVisible = computed(() => props.mode === 'page' || props.open)
const trimmedQuery = computed(() => query.value.trim())
const serverQuery = ref(props.initialQuery.trim())
const queryEnabled = computed(() => isVisible.value)
const coursesQuery = useCoursesQuery(serverQuery, 5)
const teamsQuery = useTeamsSearchQuery(serverQuery, 5, queryEnabled)
const researchersQuery = useResearchersSearchQuery(serverQuery, 5, queryEnabled)
const serverLoading = computed(
  () => coursesQuery.isFetching.value || teamsQuery.isFetching.value || researchersQuery.isFetching.value
)
const courseItems = computed<any[]>(() => (coursesQuery.data.value ?? []).slice(0, 5))
const teamItems = computed<any[]>(() => (teamsQuery.data.value ?? []).slice(0, 5))
const peopleItems = computed(() => (researchersQuery.data.value ?? []).slice(0, 5).map(normalizePerson))

function extractList(json: any): { items: any[]; total: number } {
  const data = json?.data
  if (Array.isArray(data?.items)) {
    return {
      items: data.items,
      total: typeof data.total === 'number' ? data.total : data.items.length,
    }
  }
  if (Array.isArray(data)) {
    return { items: data, total: data.length }
  }
  if (Array.isArray(json?.items)) {
    return {
      items: json.items,
      total: typeof json.total === 'number' ? json.total : json.items.length,
    }
  }
  return { items: [], total: 0 }
}

function normalizePerson(raw: any) {
  const u = raw?.user ?? raw ?? {}
  return {
    id: u.id ?? raw?.id ?? '',
    display_name: u.display_name || u.username || raw?.display_name || raw?.username || t('Researcher'),
    username: u.username || raw?.username || '',
    affiliation: u.organization || u.affiliation || u.institution || raw?.organization || raw?.affiliation || raw?.institution || '',
    avatar_url: u.avatar_url || raw?.avatar_url || '/default-avatar.svg',
    points: typeof raw?.points === 'number' ? raw.points : null,
  }
}

function formatResultDate(iso?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return formatDate(date, { month: 'short', day: 'numeric', year: 'numeric' })
}

function getAvatar(item: any): string {
  return (
    item?.avatar_url ||
    item?.owner_avatar ||
    item?.owner?.avatar_url ||
    item?.user?.avatar_url ||
    '/default-avatar.svg'
  )
}

function handleAvatarError(event: Event) {
  const img = event.target as HTMLImageElement | null
  if (img && !img.src.endsWith('/default-avatar.svg')) {
    img.src = '/default-avatar.svg'
  }
}

function datasetMeta(item: any): string {
  const parts = [
    item?.owner?.display_name || item?.owner_name,
    item?.domain,
    formatResultDate(item?.updated_at || item?.created_at),
  ].filter(Boolean)
  return parts.join(' · ') || t('Dataset')
}

function benchmarkMeta(item: any): string {
  const parts = [
    item?.owner?.display_name || item?.owner_name,
    item?.task_type,
    item?.metric_name ? `${t('Metric')}: ${item.metric_name}` : '',
    formatResultDate(item?.updated_at || item?.created_at),
  ].filter(Boolean)
  return parts.join(' · ') || t('Benchmark')
}

function modelMeta(item: any): string {
  const parts = [
    item?.owner_name || item?.owner?.display_name,
    item?.framework,
    item?.task_type,
    formatResultDate(item?.updated_at || item?.created_at),
  ].filter(Boolean)
  return parts.join(' · ') || t('Model')
}

function notebookMeta(item: any): string {
  const parts = [
    item?.owner_name || item?.owner?.display_name,
    item?.language,
    formatResultDate(item?.updated_at || item?.created_at),
  ].filter(Boolean)
  return parts.join(' · ') || t('Notebook')
}

function withOwnerQuery(path: string, item: any): string {
  const ownerId = item?.owner?.id ?? item?.owner_id
  if (!ownerId) return path
  return `${path}?owner=${encodeURIComponent(String(ownerId))}`
}

function courseMeta(item: any): string {
  const parts = [
    item?.owner_name || item?.owner?.display_name,
    item?.level,
    typeof item?.lesson_count === 'number' ? `${item.lesson_count} ${item.lesson_count === 1 ? t('lesson') : t('lessons')}` : '',
    formatResultDate(item?.updated_at || item?.created_at),
  ].filter(Boolean)
  return parts.join(' · ') || t('Course')
}

function teamMeta(item: any): string {
  const parts = [
    typeof item?.member_count === 'number' ? `${item.member_count} ${t('members')}` : '',
    formatResultDate(item?.created_at),
  ].filter(Boolean)
  return parts.join(' · ') || t('Team')
}

function personMeta(item: any): string {
  const parts = [
    item.username ? `@${item.username}` : '',
    item.affiliation,
  ].filter(Boolean)
  return parts.join(' · ') || t('Researcher')
}

async function fetchSearchResults(q: string) {
  if (activeController) {
    activeController.abort()
  }
  activeController = new AbortController()
  const signal = activeController.signal
  isLoading.value = true
  serverQuery.value = q

  const qs = encodeURIComponent(q)
  const dsUrl = q ? `/api/datasets?q=${qs}&limit=5` : '/api/datasets?limit=5'
  const bmUrl = q ? `/api/benchmarks?q=${qs}&limit=5` : '/api/benchmarks?limit=5'
  const mdUrl = q ? `/api/models?q=${qs}&limit=5` : '/api/models?limit=5'
  const nbUrl = q ? `/api/notebooks?q=${qs}&limit=5` : '/api/notebooks?limit=5'

  const safeJson = (url: string) =>
    fetch(url, { signal }).then((res) => (res.ok ? res.json() : null))

  try {
    const settled = await Promise.allSettled([
      safeJson(dsUrl),
      safeJson(bmUrl),
      safeJson(mdUrl),
      safeJson(nbUrl),
    ])

    if (signal.aborted) return

    const ds = settled[0].status === 'fulfilled' && settled[0].value ? extractList(settled[0].value) : { items: [], total: 0 }
    const bm = settled[1].status === 'fulfilled' && settled[1].value ? extractList(settled[1].value) : { items: [], total: 0 }
    const md = settled[2].status === 'fulfilled' && settled[2].value ? extractList(settled[2].value) : { items: [], total: 0 }
    const nb = settled[3].status === 'fulfilled' && settled[3].value ? extractList(settled[3].value) : { items: [], total: 0 }
    const docMatches = q ? searchDocs(q, lang.value) : []

    results.value = {
      datasets: { items: ds.items.slice(0, 5), total: ds.total },
      benchmarks: { items: bm.items.slice(0, 5), total: bm.total },
      models: { items: md.items.slice(0, 5), total: md.total },
      notebooks: { items: nb.items.slice(0, 5), total: nb.total },
      docs: { items: docMatches.slice(0, 5), total: docMatches.length },
    }
    hasLoadedOnce.value = true
  } finally {
    if (!signal.aborted) {
      isLoading.value = false
    }
  }
}

function scheduleFetch(q: string) {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    serverQuery.value = q
    void fetchSearchResults(q)
  }, 200)
}

const suggestions = computed<string[]>(() => {
  const q = trimmedQuery.value
  if (!q) return []
  const seen = new Set<string>([q.toLowerCase()])
  const list: string[] = []

  const candidates = [
    ...results.value.datasets.items.map((d) => d.title || d.slug),
    ...results.value.benchmarks.items.map((b) => b.title || b.slug),
    ...results.value.models.items.map((m) => m.title || m.slug),
    ...results.value.notebooks.items.map((n) => n.title || n.slug),
    ...courseItems.value.map((c) => c.title || c.slug),
    ...teamItems.value.map((tm) => tm.name || tm.slug),
    ...peopleItems.value.map((p) => p.display_name),
    ...results.value.docs.items.map((d) => d.title),
  ]

  for (const title of candidates) {
    if (!title) continue
    const clean = String(title).trim()
    const key = clean.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      list.push(clean)
      if (list.length >= 5) break
    }
  }

  return list
})

const hasAnyMatches = computed(
  () =>
    results.value.datasets.items.length > 0 ||
    results.value.benchmarks.items.length > 0 ||
    results.value.models.items.length > 0 ||
    results.value.notebooks.items.length > 0 ||
    courseItems.value.length > 0 ||
    teamItems.value.length > 0 ||
    peopleItems.value.length > 0 ||
    results.value.docs.items.length > 0
)

const sections = computed(() => {
  const list = [
    {
      key: 'datasets',
      label: t('Datasets'),
      icon: Database,
      viewAllTo: '/datasets',
      total: results.value.datasets.total,
      items: results.value.datasets.items.map((item) => ({
        id: item.id ?? item.slug,
        title: item.title || item.slug,
        meta: datasetMeta(item),
        avatar: getAvatar(item),
        to: withOwnerQuery(`/datasets/${item.slug}`, item),
      })),
    },
    {
      key: 'benchmarks',
      label: t('Benchmarks'),
      icon: Trophy,
      viewAllTo: '/benchmarks',
      total: results.value.benchmarks.total,
      items: results.value.benchmarks.items.map((item) => ({
        id: item.id ?? item.slug,
        title: item.title || item.slug,
        meta: benchmarkMeta(item),
        avatar: getAvatar(item),
        to: withOwnerQuery(`/benchmarks/${item.slug}`, item),
      })),
    },
    {
      key: 'models',
      label: t('Models'),
      icon: Boxes,
      viewAllTo: '/models',
      total: results.value.models.total,
      items: results.value.models.items.map((item) => ({
        id: item.id ?? item.slug,
        title: item.title || item.slug,
        meta: modelMeta(item),
        avatar: getAvatar(item),
        to: withOwnerQuery(`/models/${item.slug}`, item),
      })),
    },
    {
      key: 'notebooks',
      label: t('Notebooks'),
      icon: BookOpen,
      viewAllTo: '/notebooks',
      total: results.value.notebooks.total,
      items: results.value.notebooks.items.map((item) => ({
        id: item.id ?? item.slug,
        title: item.title || item.slug,
        meta: notebookMeta(item),
        avatar: getAvatar(item),
        to: withOwnerQuery(`/notebooks/${item.slug}`, item),
      })),
    },
    {
      key: 'courses',
      label: t('Courses'),
      icon: GraduationCap,
      viewAllTo: '/courses',
      total: courseItems.value.length,
      items: courseItems.value.map((item) => ({
        id: item.id ?? item.slug,
        title: item.title || item.slug,
        meta: courseMeta(item),
        avatar: getAvatar(item),
        to: withOwnerQuery(`/courses/${item.slug}`, item),
      })),
    },
    {
      key: 'teams',
      label: t('Teams'),
      icon: UserRound,
      viewAllTo: '/teams',
      total: teamItems.value.length,
      items: teamItems.value.map((item) => ({
        id: item.id ?? item.slug,
        title: item.name || item.slug,
        meta: teamMeta(item),
        avatar: '',
        to: `/teams/${item.id}`,
      })),
    },
    {
      key: 'people',
      label: t('People'),
      icon: Users,
      viewAllTo: '/rankings',
      total: peopleItems.value.length,
      items: peopleItems.value.map((item) => ({
        id: item.id || item.display_name,
        title: item.display_name,
        meta: personMeta(item),
        avatar: item.avatar_url || '/default-avatar.svg',
        to: item.id ? `/researchers/${item.id}` : '/rankings',
      })),
    },
    {
      key: 'docs',
      label: t('Docs'),
      icon: FileText,
      viewAllTo: '/docs',
      total: results.value.docs.total,
      items: results.value.docs.items.map((item) => ({
        id: `${item.section}/${item.slug}`,
        title: item.title,
        meta: item.sectionLabel,
        avatar: '',
        to: `/docs/${item.section}/${item.slug}`,
      })),
    },
  ]

  return list.filter((section) => section.items.length > 0)
})

function handleBack() {
  if (props.mode === 'overlay') {
    emit('close')
  } else {
    router.back()
  }
}

function handleEsc() {
  if (props.mode === 'overlay') {
    emit('close')
  }
}

function clearInput() {
  query.value = ''
  void nextTick(() => {
    inputRef.value?.focus()
  })
}

function submitSearch(targetQuery?: string) {
  const q = (targetQuery ?? query.value).trim()
  emit('submit', q)
  if (q) {
    void router.push({ path: '/search', query: { q } })
  } else {
    void router.push('/search')
  }
  if (props.mode === 'overlay') {
    emit('close')
  }
}

function handleItemNavigate() {
  if (props.mode === 'overlay') {
    emit('close')
  }
}

watch(
  () => props.initialQuery,
  (val) => {
    if (val !== query.value) {
      query.value = val ?? ''
    }
  }
)

watch(trimmedQuery, (val) => {
  if (isVisible.value) {
    scheduleFetch(val)
  }
})

watch(
  () => props.open,
  (isOpen) => {
    if (props.mode === 'overlay' && isOpen) {
      void nextTick(() => {
        inputRef.value?.focus()
      })
      void fetchSearchResults(trimmedQuery.value)
    }
  }
)

onMounted(() => {
  if (isVisible.value) {
    void nextTick(() => {
      inputRef.value?.focus()
    })
    void fetchSearchResults(trimmedQuery.value)
  }
})

onUnmounted(() => {
  if (debounceTimer) clearTimeout(debounceTimer)
  if (activeController) activeController.abort()
})
</script>

<template>
  <div
    v-if="isVisible"
    :class="
      mode === 'overlay'
        ? 'fixed inset-0 z-50 bg-page text-primary overflow-y-auto'
        : 'min-h-screen bg-page text-primary'
    "
    role="dialog"
    :aria-modal="mode === 'overlay' ? 'true' : undefined"
    :aria-label="t('Search SiamQuantum Atlas')"
    @keydown.esc="handleEsc"
  >
    <!-- Sticky Search Header -->
    <header class="sticky top-0 z-10 bg-page border-b border-subtle">
      <div class="mx-auto flex h-14 max-w-4xl items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-10">
        <button
          type="button"
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-0 bg-transparent text-primary hover:bg-surface-hover transition-colors cursor-pointer"
          :aria-label="t('Back')"
          @click="handleBack"
        >
          <ArrowLeft class="w-5 h-5 text-primary" />
        </button>

        <input
          ref="inputRef"
          v-model="query"
          type="text"
          class="min-w-0 flex-1 bg-transparent text-base md:text-sm text-primary placeholder:text-muted focus:outline-none min-h-10"
          :placeholder="t('Search datasets, models, benchmarks, notebooks, courses, or people...')"
          :aria-label="t('Search datasets, models, benchmarks, notebooks, courses, or people')"
          @keydown.enter.prevent="submitSearch()"
        />

        <button
          v-if="query.length > 0"
          type="button"
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-0 bg-transparent text-muted hover:text-primary hover:bg-surface-hover transition-colors cursor-pointer"
          :aria-label="t('Clear search')"
          @click="clearInput"
        >
          <X class="w-5 h-5" />
        </button>

        <button
          type="button"
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-0 bg-transparent text-primary hover:bg-surface-hover transition-colors cursor-pointer"
          :aria-label="t('Submit search')"
          @click="submitSearch()"
        >
          <Search class="w-5 h-5 text-primary" />
        </button>
      </div>
    </header>

    <!-- Results Body -->
    <main class="mx-auto max-w-4xl px-4 pb-16 sm:px-6 lg:px-10">
      <!-- Instant Query & Autocomplete Rows -->
      <div v-if="trimmedQuery.length > 0">
        <button
          type="button"
          class="min-h-11 w-full text-left border-b border-subtle flex items-center gap-3 py-3 px-2 cursor-pointer hover:bg-surface-hover transition-colors"
          @click="submitSearch(trimmedQuery)"
        >
          <Search class="w-4 h-4 shrink-0 text-muted" />
          <span class="text-[14px] text-primary truncate">
            {{ t('View all results for "{query}"', { query: trimmedQuery }) }}
          </span>
        </button>

        <button
          v-for="suggestion in suggestions"
          :key="suggestion"
          type="button"
          class="min-h-11 w-full text-left border-b border-subtle flex items-center gap-3 py-3 px-2 cursor-pointer hover:bg-surface-hover transition-colors"
          @click="submitSearch(suggestion)"
        >
          <Search class="w-4 h-4 shrink-0 text-muted" />
          <span class="text-[14px] text-secondary truncate">{{ suggestion }}</span>
        </button>
      </div>

      <!-- Grouped Live Preview Sections -->
      <section
        v-for="section in sections"
        :key="section.key"
      >
        <div class="flex items-center justify-between gap-3 pt-6 pb-2 border-b border-subtle">
          <div class="flex min-w-0 items-center gap-2.5">
            <component :is="section.icon" class="w-5 h-5 text-primary shrink-0" />
            <h2 class="truncate text-[15px] font-medium text-primary m-0">
              {{ section.label }}
            </h2>
          </div>

          <RouterLink
            :to="section.viewAllTo"
            class="inline-flex min-h-10 shrink-0 items-center text-xs text-secondary underline hover:text-accent transition-colors"
            @click="handleItemNavigate"
          >
            {{ t('View all {count}', { count: section.total }) }}
          </RouterLink>
        </div>

        <div>
          <RouterLink
            v-for="item in section.items"
            :key="item.id"
            :to="item.to"
            class="min-h-[64px] border-b border-subtle py-3 px-2 flex items-center gap-3 hover:bg-surface-hover no-underline transition-colors"
            @click="handleItemNavigate"
          >
            <img
              v-if="item.avatar"
              :src="item.avatar"
              :alt="item.title"
              class="w-8 h-8 rounded-full object-cover shrink-0 bg-surface-card"
              @error="handleAvatarError"
            />
            <div
              v-else
              class="w-8 h-8 rounded-full shrink-0 bg-surface-card flex items-center justify-center"
            >
              <FileText class="w-4 h-4 text-muted" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-[14px] font-medium text-primary truncate">
                {{ item.title }}
              </div>
              <div class="text-xs text-secondary truncate">
                {{ item.meta }}
              </div>
            </div>
          </RouterLink>
        </div>
      </section>

      <div
        v-if="(isLoading || serverLoading) && !hasAnyMatches"
        class="space-y-4 py-6"
        aria-busy="true"
        aria-hidden="true"
      >
        <div v-for="i in 5" :key="i" class="flex items-center gap-3 border-b border-subtle px-2 pb-4">
          <Skeleton variant="circle" width="w-8" height="h-8" />
          <div class="min-w-0 flex-1 space-y-2">
            <Skeleton height="h-4" width="w-2/3" />
            <Skeleton height="h-3" width="w-1/3" />
          </div>
        </div>
      </div>

      <!-- Empty / Loading States -->
      <div
        v-if="!hasAnyMatches && !isLoading && !serverLoading && hasLoadedOnce"
        class="py-12 text-center text-sm text-secondary"
      >
        <template v-if="trimmedQuery">
          {{ t('No matching datasets, models, benchmarks, notebooks, courses, or people found for "{query}".', { query: trimmedQuery }) }}
        </template>
        <template v-else>
          {{ t('Start typing to search datasets, models, benchmarks, notebooks, courses, or people.') }}
        </template>
      </div>
    </main>
  </div>
</template>

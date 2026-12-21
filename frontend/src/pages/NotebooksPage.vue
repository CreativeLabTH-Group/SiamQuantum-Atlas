<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  BookOpen,
  Plus,
  Search,
  Upload,
  X,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useBenchmarksQuery,
  useCreateNotebookMutation,
  useDatasetsQuery,
  useNotebooksQuery,
  type NotebookItem,
} from '@/api/queries'
import { NotebookCard } from '@/components/cards'
import { CardGridSkeleton, SectionHeader } from '@/components/ui'
import Alert from '@/components/ui/Alert.vue'
import Button from '@/components/ui/Button.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Modal from '@/components/ui/Modal.vue'
import PageHeroBanner from '@/components/ui/PageHeroBanner.vue'
import PageShell from '@/components/ui/PageShell.vue'
import { t } from '@/composables/useLocale'
import { parseIpynbToCode } from '@/lib/notebookRuntime'

const route = useRoute()
const router = useRouter()

const searchQuery = ref('')
const debouncedSearch = ref('')
const selectedLanguage = ref<'all' | 'python' | 'qasm' | 'typescript'>('all')
const selectedStatus = ref<'all' | 'completed' | 'queued' | 'failed'>('all')
const sortBy = ref<'recent' | 'title'>('recent')

let debounceTimer: ReturnType<typeof setTimeout> | undefined
watch(searchQuery, (val) => {
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    debouncedSearch.value = val
  }, 250)
})

const { data: authUser, isPending: isAuthPending } = useAuthUserQuery()
const showSignInPrompt = ref(false)
const isMine = computed(() => route.query.mine === '1' || route.query.mine === 'true')
const { data: notebooks, isPending, isError, error, refetch } = useNotebooksQuery(debouncedSearch, isMine)

const datasetsParams = ref({ page: 1, limit: 50 })
const benchmarksParams = ref({ page: 1, limit: 50 })
const { data: datasetsData } = useDatasetsQuery(datasetsParams)
const { data: benchmarksData } = useBenchmarksQuery(benchmarksParams)

const createMutation = useCreateNotebookMutation()

function isAllowedColabUrl(value: string): boolean {
  if (!value.startsWith('https://colab.research.google.com/')) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname === 'colab.research.google.com'
  } catch {
    return false
  }
}

const items = computed(() => notebooks.value ?? [])

const filteredItems = computed(() => {
  let list = items.value
  if (selectedLanguage.value !== 'all') {
    list = list.filter((nb) => nb.language === selectedLanguage.value)
  }
  if (selectedStatus.value !== 'all') {
    list = list.filter((nb) => nb.execution_status === selectedStatus.value)
  }
  if (sortBy.value === 'title') {
    return [...list].sort((a, b) => a.title.localeCompare(b.title))
  }
  return [...list].sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
  )
})

const hasActiveFilters = computed(
  () =>
    isMine.value ||
    searchQuery.value.trim().length > 0 ||
    selectedLanguage.value !== 'all' ||
    selectedStatus.value !== 'all'
)

function clearMine() {
  if (!isMine.value) return
  const nextQuery = { ...route.query }
  delete nextQuery.mine
  void router.replace({ query: nextQuery })
}

function clearFilters() {
  searchQuery.value = ''
  debouncedSearch.value = ''
  selectedLanguage.value = 'all'
  selectedStatus.value = 'all'
  sortBy.value = 'recent'
  clearMine()
}

const languageOptions = computed<Array<{ value: 'all' | 'python' | 'qasm' | 'typescript'; label: string }>>(() => [
  { value: 'all', label: t('All Languages') },
  { value: 'python', label: t('Python') },
  { value: 'qasm', label: t('OpenQASM') },
  { value: 'typescript', label: t('TypeScript') },
])

function notebookLink(nb: NotebookItem) {
  return {
    path: `/notebooks/${encodeURIComponent(nb.slug)}`,
    query: nb.owner_id ? { owner: nb.owner_id } : undefined,
  }
}

// Create Modal State
const isCreateOpen = ref(false)
const formTitle = ref('')
const formSummary = ref('')
const formLanguage = ref<'python' | 'qasm' | 'typescript'>('python')
const formVisibility = ref<'public' | 'private'>('public')
const formDatasetId = ref<string>('')
const formBenchmarkId = ref<string>('')
const formCodeContent = ref('# Quantum notebook\n')
const formColabUrl = ref('')
const formError = ref('')
const importNotice = ref('')
const languageTouched = ref(false)
const ipynbInputRef = ref<HTMLInputElement | null>(null)

function openCreateModal() {
  formError.value = ''
  importNotice.value = ''
  languageTouched.value = false
  isCreateOpen.value = true
}

function triggerIpynbImport() {
  ipynbInputRef.value?.click()
}

async function handleIpynbImport(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  formError.value = ''
  importNotice.value = ''
  try {
    const rawJson = await file.text()
    const parsed = parseIpynbToCode(rawJson)
    formCodeContent.value = parsed.code
    if (!formTitle.value.trim() && parsed.title) {
      formTitle.value = parsed.title
    }
    if (
      !languageTouched.value &&
      parsed.language &&
      (parsed.language === 'python' || parsed.language === 'qasm' || parsed.language === 'typescript')
    ) {
      formLanguage.value = parsed.language
    }
    importNotice.value = file.name
  } catch (err: any) {
    formError.value = err?.message || t('Failed to parse .ipynb file.')
  } finally {
    input.value = ''
  }
}

const signInRedirect = computed(() => {
  const params = new URLSearchParams()
  params.set('new', '1')
  if (formDatasetId.value) params.set('datasetId', formDatasetId.value)
  if (formBenchmarkId.value) params.set('benchmarkId', formBenchmarkId.value)
  return `/notebooks?${params.toString()}`
})

function handleCreateQueryParam() {
  const wantsNew = route.query.new === '1' || route.query.create === '1'
  if (!wantsNew || isAuthPending.value) return

  const dsId = typeof route.query.datasetId === 'string' && route.query.datasetId.trim() ? route.query.datasetId.trim() : ''
  const bmId = typeof route.query.benchmarkId === 'string' && route.query.benchmarkId.trim() ? route.query.benchmarkId.trim() : ''
  if (dsId) formDatasetId.value = dsId
  if (bmId) formBenchmarkId.value = bmId

  if (authUser.value) {
    showSignInPrompt.value = false
    openCreateModal()
  } else {
    showSignInPrompt.value = true
  }
  const nextQuery = { ...route.query }
  delete nextQuery.create
  delete nextQuery.new
  delete nextQuery.datasetId
  delete nextQuery.benchmarkId
  router.replace({ query: nextQuery })
}

onMounted(handleCreateQueryParam)
watch(
  [() => route.query.new, () => route.query.create, () => route.query.datasetId, () => route.query.benchmarkId, authUser, isAuthPending],
  handleCreateQueryParam
)

function closeCreateModal() {
  isCreateOpen.value = false
}

async function handleCreateSubmit() {
  formError.value = ''
  if (!formTitle.value.trim()) {
    formError.value = t('Title is required.')
    return
  }
  if (!formCodeContent.value.trim()) {
    formError.value = t('Code content is required.')
    return
  }
  const trimmedColabUrl = formColabUrl.value.trim()
  if (trimmedColabUrl && !isAllowedColabUrl(trimmedColabUrl)) {
    formError.value = t('Colab URL must start with https://colab.research.google.com/')
    return
  }
  try {
    const created = await createMutation.mutateAsync({
      title: formTitle.value.trim(),
      summary: formSummary.value.trim() || undefined,
      language: formLanguage.value,
      visibility: formVisibility.value,
      dataset_id: formDatasetId.value ? Number(formDatasetId.value) : null,
      benchmark_id: formBenchmarkId.value ? Number(formBenchmarkId.value) : null,
      code_content: formCodeContent.value,
      colab_url: trimmedColabUrl || null,
    })
    formTitle.value = ''
    formSummary.value = ''
    formLanguage.value = 'python'
    formVisibility.value = 'public'
    formDatasetId.value = ''
    formBenchmarkId.value = ''
    formCodeContent.value = '# Quantum notebook\n'
    formColabUrl.value = ''
    importNotice.value = ''
    languageTouched.value = false
    isCreateOpen.value = false
    router.push(notebookLink(created))
  } catch (err: any) {
    formError.value = err?.message || t('Failed to create notebook')
  }
}
</script>

<template>
  <PageShell>
    <div class="space-y-8">
      <PageHeroBanner
        :title="t('Quantum Notebooks')"
        :description="t('Reproducible Python, OpenQASM, and TypeScript notebooks linked to datasets and benchmarks')"
        learn-more-to="/docs/notebooks/guide"
        image="/covers/notebooks.jpg"
        image-position="object-bottom"
        class="!mb-0"
      >
        <template #actions>
          <Button
            v-if="authUser"
            variant="primary"
            size="md"
            class="w-full justify-center rounded-full sm:w-auto"
            @click="openCreateModal"
          >
            <Plus class="w-4 h-4" />
            {{ t('New Notebook') }}
          </Button>
          <Button
            v-else
            variant="primary"
            size="md"
            class="w-full justify-center rounded-full sm:w-auto"
            @click="router.push({ path: '/login', query: { redirect: '/notebooks?create=1' } })"
          >
            <Plus class="w-4 h-4" />
            {{ t('Sign in to publish') }}
          </Button>
          <Button
            v-if="authUser"
            variant="secondary"
            size="md"
            class="w-full justify-center rounded-full sm:w-auto"
            @click="router.push(authUser.handle ? `/u/${encodeURIComponent(authUser.handle)}?tab=notebooks` : '/profile')"
          >
            {{ t('Your Work') }}
          </Button>
        </template>
      </PageHeroBanner>

      <Alert v-if="showSignInPrompt && !authUser" variant="warning" :title="t('Sign in required to create a notebook')">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ t('Please sign in to publish a new notebook.') }}</span>
          <RouterLink
            :to="{ path: '/login', query: { redirect: signInRedirect } }"
            class="inline-flex h-10 min-h-10 items-center rounded-full bg-accent px-4 text-sm font-medium text-white no-underline transition-colors hover:bg-accent-hover"
          >
            {{ t('Sign in') }}
          </RouterLink>
        </div>
      </Alert>

      <!-- Search & Filters -->
      <div>
        <div class="relative flex w-full items-center">
          <Search
            class="pointer-events-none absolute left-4 h-4 w-4 text-sqa-text-muted"
            aria-hidden="true"
          />
          <input
            v-model="searchQuery"
            type="search"
            :placeholder="t('Search notebooks by title, summary, or code...')"
            :aria-label="t('Search notebooks')"
            class="w-full h-11 rounded-full border border-subtle bg-surface-card pl-11 pr-4 text-base md:text-sm text-sqa-text-primary placeholder:text-sqa-text-muted transition-colors focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none min-h-10"
          />
        </div>

        <div class="mt-3.5 flex flex-wrap items-center gap-2">
          <button
            v-if="isMine"
            type="button"
            class="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-accent bg-accent/15 px-3.5 py-1.5 text-[13px] font-medium text-accent transition-colors hover:bg-accent/25 cursor-pointer"
            @click="clearMine"
          >
            {{ t('Your Work') }}
            <X class="w-3.5 h-3.5" />
          </button>

          <button
            v-for="opt in languageOptions"
            :key="opt.value"
            type="button"
            class="inline-flex min-h-10 items-center rounded-full px-3.5 py-1.5 text-[13px] border transition-colors cursor-pointer"
            :class="
              selectedLanguage === opt.value
                ? 'border-accent bg-accent/15 text-accent font-medium'
                : 'border-subtle bg-surface-card text-sqa-text-secondary hover:bg-surface-hover hover:text-sqa-text-primary'
            "
            @click="selectedLanguage = opt.value"
          >
            {{ opt.label }}
          </button>

          <select
            v-model="selectedStatus"
            :aria-label="t('Filter by status')"
            class="h-10 min-h-10 max-w-full rounded-full border border-subtle bg-surface-card px-3.5 py-1.5 text-base md:text-sm text-sqa-text-secondary hover:text-sqa-text-primary transition-colors focus:border-accent focus:outline-none cursor-pointer"
          >
            <option value="all">{{ t('All Statuses') }}</option>
            <option value="completed">{{ t('Completed') }}</option>
            <option value="queued">{{ t('Queued') }}</option>
            <option value="failed">{{ t('Failed') }}</option>
          </select>

          <select
            v-model="sortBy"
            :aria-label="t('Sort notebooks')"
            class="h-10 min-h-10 max-w-full rounded-full border border-subtle bg-surface-card px-3.5 py-1.5 text-base md:text-sm text-sqa-text-secondary hover:text-sqa-text-primary transition-colors focus:border-accent focus:outline-none cursor-pointer"
          >
            <option value="recent">{{ t('Recently Updated') }}</option>
            <option value="title">{{ t('Title A–Z') }}</option>
          </select>

          <button
            v-if="hasActiveFilters"
            type="button"
            class="inline-flex min-h-10 items-center rounded-full border border-subtle bg-transparent px-3.5 py-1.5 text-[13px] text-sqa-text-muted hover:bg-surface-hover hover:text-sqa-text-primary transition-colors cursor-pointer"
            @click="clearFilters"
          >
            {{ t('Clear filters') }}
          </button>
        </div>
      </div>

      <!-- Section Header + Card Grid -->
      <div>
        <SectionHeader
          :icon="BookOpen"
          :title="t('Explore Notebooks')"
          :description="t('Executable quantum circuits, analysis scripts, and experiment logs')"
          :count="isPending ? null : filteredItems.length"
          :loading="isPending"
        />

        <Alert v-if="isError" variant="danger" :title="t('Failed to load notebooks')" class="mb-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <span>{{ error instanceof Error ? error.message : t('Unknown error') }}</span>
            <Button variant="secondary" size="sm" class="min-h-10" @click="() => refetch()">{{ t('Retry') }}</Button>
          </div>
        </Alert>

        <CardGridSkeleton v-if="isPending" :count="8" />

        <EmptyState v-else-if="filteredItems.length === 0" :title="t('No notebooks match your search')" />

        <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <NotebookCard
            v-for="nb in filteredItems"
            :key="`${nb.owner_id}-${nb.id}`"
            :notebook="nb"
          />
        </div>
      </div>
    </div>

    <!-- Create Notebook Modal -->
    <Modal
      :open="isCreateOpen"
      :title="t('Create Notebook')"
      size="lg"
      @close="closeCreateModal"
    >
      <template #header>
        <div class="flex items-center gap-2.5">
          <BookOpen class="h-5 w-5 shrink-0 text-white" />
          <h2 class="m-0 text-lg font-medium tracking-tight sm:text-xl">{{ t('Create Notebook') }}</h2>
        </div>
      </template>

      <Alert v-if="formError" variant="danger" class="mb-4">
        {{ formError }}
      </Alert>

      <form id="create-notebook-form" class="space-y-4" @submit.prevent="handleCreateSubmit">
        <div class="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-subtle bg-page px-3.5 py-2.5">
          <div class="min-w-0">
            <div class="text-xs font-medium text-secondary">{{ t('Import .ipynb (optional)') }}</div>
            <div class="text-[11px] text-muted truncate">
              {{ importNotice ? t('Imported: {name}', { name: importNotice }) : t('Populates code, and title/language if empty') }}
            </div>
          </div>
          <input
            ref="ipynbInputRef"
            type="file"
            accept=".ipynb,application/x-ipynb+json,application/json"
            class="hidden"
            @change="handleIpynbImport"
          />
          <Button type="button" variant="secondary" size="sm" class="min-h-10" @click="triggerIpynbImport">
            <Upload class="h-3.5 w-3.5" />
            {{ t('Choose .ipynb') }}
          </Button>
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-medium text-secondary">
            {{ t('Title') }} *
          </label>
          <input
            v-model="formTitle"
            type="text"
            required
            maxlength="200"
            :placeholder="t('e.g. Bell State Fidelity Sweep')"
            class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-medium text-secondary">
            {{ t('Summary') }}
          </label>
          <input
            v-model="formSummary"
            type="text"
            maxlength="500"
            :placeholder="t('Brief description of the experiment or analysis')"
            class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-medium text-secondary">
            {{ t('Google Colab URL (optional)') }}
          </label>
          <input
            v-model="formColabUrl"
            type="text"
            inputmode="url"
            maxlength="2048"
            placeholder="https://colab.research.google.com/drive/..."
            class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="mb-1.5 block text-xs font-medium text-secondary">
              {{ t('Language') }}
            </label>
            <select
              v-model="formLanguage"
              class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:outline-none focus:ring-1 focus:ring-accent"
              @change="languageTouched = true"
            >
              <option value="python">{{ t('Python') }}</option>
              <option value="qasm">{{ t('OpenQASM') }}</option>
              <option value="typescript">{{ t('TypeScript') }}</option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-xs font-medium text-secondary">
              {{ t('Visibility') }}
            </label>
            <select
              v-model="formVisibility"
              class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:outline-none focus:ring-1 focus:ring-accent"
            >
              <option value="public">{{ t('Public') }}</option>
              <option value="private">{{ t('Private') }}</option>
            </select>
          </div>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="mb-1.5 block text-xs font-medium text-secondary">
              {{ t('Attach Dataset (optional)') }}
            </label>
            <select
              v-model="formDatasetId"
              class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:outline-none focus:ring-1 focus:ring-accent"
            >
              <option value="">{{ t('None') }}</option>
              <option
                v-for="ds in datasetsData?.items ?? []"
                :key="ds.id"
                :value="String(ds.id)"
              >
                {{ ds.title }} (#{{ ds.id }})
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-xs font-medium text-secondary">
              {{ t('Attach Benchmark (optional)') }}
            </label>
            <select
              v-model="formBenchmarkId"
              class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:outline-none focus:ring-1 focus:ring-accent"
            >
              <option value="">{{ t('None') }}</option>
              <option
                v-for="bm in benchmarksData?.items ?? []"
                :key="bm.id"
                :value="String(bm.id)"
              >
                {{ bm.title }} (#{{ bm.id }})
              </option>
            </select>
          </div>
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-medium text-secondary">
            {{ t('Code Content') }} *
          </label>
          <textarea
            v-model="formCodeContent"
            rows="10"
            required
            class="w-full rounded-sm border border-subtle bg-page p-3.5 font-mono text-base md:text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>
      </form>

      <template #footer>
        <Button variant="secondary" type="button" @click="closeCreateModal">
          {{ t('Cancel') }}
        </Button>
        <Button
          type="submit"
          form="create-notebook-form"
          variant="primary"
          :disabled="createMutation.isPending.value"
        >
          {{ createMutation.isPending.value ? t('Creating...') : t('Create Notebook') }}
        </Button>
      </template>
    </Modal>
  </PageShell>
</template>

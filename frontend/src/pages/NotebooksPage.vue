<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  BookOpen,
  Code2,
  Database,
  Lock,
  Globe,
  Plus,
  Search,
  Trophy,
  User,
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
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { t } from '@/composables/useLocale'

const route = useRoute()
const router = useRouter()

const searchQuery = ref('')
const debouncedSearch = ref('')

let debounceTimer: ReturnType<typeof setTimeout> | undefined
watch(searchQuery, (val) => {
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    debouncedSearch.value = val
  }, 250)
})

const { data: authUser, isPending: isAuthPending } = useAuthUserQuery()
const showSignInPrompt = ref(false)
const { data: notebooks, isPending, isError, error, refetch } = useNotebooksQuery(debouncedSearch)

const datasetsParams = ref({ page: 1, limit: 50 })
const benchmarksParams = ref({ page: 1, limit: 50 })
const { data: datasetsData } = useDatasetsQuery(datasetsParams)
const { data: benchmarksData } = useBenchmarksQuery(benchmarksParams)

const createMutation = useCreateNotebookMutation()

const datasetMap = computed(() => {
  const map = new Map<number, string>()
  for (const ds of datasetsData.value?.items ?? []) {
    map.set(ds.id, ds.title)
  }
  return map
})

const benchmarkMap = computed(() => {
  const map = new Map<number, string>()
  for (const bm of benchmarksData.value?.items ?? []) {
    map.set(bm.id, bm.title)
  }
  return map
})

const items = computed(() => notebooks.value ?? [])

function notebookLink(nb: NotebookItem) {
  return {
    path: `/notebooks/${encodeURIComponent(nb.slug)}`,
    query: nb.owner_id ? { owner: nb.owner_id } : undefined,
  }
}

function languageVariant(lang: NotebookItem['language']) {
  if (lang === 'python') return 'primary'
  if (lang === 'qasm') return 'success'
  return 'warning'
}

function statusVariant(status: string) {
  if (status === 'queued') return 'warning'
  if (status === 'completed') return 'success'
  if (status === 'failed') return 'danger'
  return 'neutral'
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
const formError = ref('')

function openCreateModal() {
  formError.value = ''
  isCreateOpen.value = true
}

function handleCreateQueryParam() {
  if (route.query.create !== '1' || isAuthPending.value) return
  if (authUser.value) {
    showSignInPrompt.value = false
    openCreateModal()
  } else {
    showSignInPrompt.value = true
  }
  const nextQuery = { ...route.query }
  delete nextQuery.create
  router.replace({ query: nextQuery })
}

onMounted(handleCreateQueryParam)
watch([() => route.query.create, authUser, isAuthPending], handleCreateQueryParam)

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
  try {
    const created = await createMutation.mutateAsync({
      title: formTitle.value.trim(),
      summary: formSummary.value.trim() || undefined,
      language: formLanguage.value,
      visibility: formVisibility.value,
      dataset_id: formDatasetId.value ? Number(formDatasetId.value) : null,
      benchmark_id: formBenchmarkId.value ? Number(formBenchmarkId.value) : null,
      code_content: formCodeContent.value,
    })
    formTitle.value = ''
    formSummary.value = ''
    formLanguage.value = 'python'
    formVisibility.value = 'public'
    formDatasetId.value = ''
    formBenchmarkId.value = ''
    formCodeContent.value = '# Quantum notebook\n'
    isCreateOpen.value = false
    router.push(notebookLink(created))
  } catch (err: any) {
    formError.value = err?.message || t('Failed to create notebook')
  }
}
</script>

<template>
  <PageShell>
    <PageHeader
      :title="t('Quantum Notebooks')"
      :description="t('Reproducible Python, OpenQASM, and TypeScript notebooks linked to datasets and benchmarks')"
    >
      <template #actions>
        <Badge variant="primary">{{ items.length }} {{ t('notebooks') }}</Badge>
        <Button
          v-if="authUser"
          variant="primary"
          @click="openCreateModal"
        >
          <Plus class="h-4 w-4" />
          {{ t('New Notebook') }}
        </Button>
        <RouterLink
          v-else
          :to="{ path: '/login', query: { redirect: '/notebooks?create=1' } }"
          class="inline-flex h-9 items-center gap-2 rounded-sm border border-subtle bg-surface px-4 text-sm font-medium text-primary no-underline transition-colors hover:bg-surface-hover"
        >
          {{ t('Sign in to publish') }}
        </RouterLink>
      </template>
    </PageHeader>

    <div class="space-y-6">
      <Alert v-if="showSignInPrompt && !authUser" variant="warning" :title="t('Sign in required to create a notebook')">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ t('Please sign in to publish a new notebook.') }}</span>
          <RouterLink
            :to="{ path: '/login', query: { redirect: '/notebooks?create=1' } }"
            class="inline-flex h-8 items-center rounded-sm bg-accent px-3 text-xs font-medium text-white no-underline transition-colors hover:bg-accent-hover"
          >
            {{ t('Sign in') }}
          </RouterLink>
        </div>
      </Alert>

      <!-- Search -->
      <div class="relative">
        <Search class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          v-model="searchQuery"
          type="text"
          :placeholder="t('Search notebooks by title, summary, or code...')"
          class="h-10 w-full rounded-sm border border-subtle bg-surface pl-10 pr-4 text-sm text-primary placeholder:text-muted transition hover:bg-surface-hover focus:bg-surface-hover focus:border-accent focus:outline-none"
        />
      </div>

      <Alert v-if="isError" variant="danger" :title="t('Failed to load notebooks')">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ error instanceof Error ? error.message : 'Unknown error' }}</span>
          <Button variant="secondary" size="sm" @click="() => refetch()">{{ t('Retry') }}</Button>
        </div>
      </Alert>

      <div v-if="isPending" class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Skeleton v-for="n in 6" :key="n" variant="card" />
      </div>

      <EmptyState v-else-if="items.length === 0" :title="t('No notebooks match your search')" />

      <div v-else class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <RouterLink
          v-for="nb in items"
          :key="`${nb.owner_id}-${nb.id}`"
          :to="notebookLink(nb)"
          class="group flex flex-col justify-between rounded-md border border-subtle bg-surface p-5 text-primary no-underline transition-colors hover:bg-surface-hover"
        >
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <Badge :variant="languageVariant(nb.language)">
                <Code2 class="h-3 w-3" />
                {{ nb.language }}
              </Badge>
              <Badge :variant="nb.visibility === 'public' ? 'success' : 'warning'">
                <Globe v-if="nb.visibility === 'public'" class="h-3 w-3" />
                <Lock v-else class="h-3 w-3" />
                {{ nb.visibility }}
              </Badge>
              <Badge :variant="statusVariant(nb.execution_status)">
                {{ nb.execution_status }}
              </Badge>
            </div>

            <h2 class="mt-3 text-base font-semibold text-primary group-hover:text-accent transition-colors m-0">
              {{ nb.title }}
            </h2>
            <p class="mt-1 line-clamp-2 text-xs text-secondary m-0">
              {{ nb.summary || t('No summary provided.') }}
            </p>

            <div v-if="nb.dataset_id || nb.benchmark_id" class="mt-3 flex flex-wrap gap-2 text-xs">
              <span
                v-if="nb.dataset_id"
                class="inline-flex items-center gap-1 rounded-sm border border-subtle bg-page px-2 py-1 text-secondary"
              >
                <Database class="h-3 w-3 text-accent" />
                {{ datasetMap.get(nb.dataset_id) || `Dataset #${nb.dataset_id}` }}
              </span>
              <span
                v-if="nb.benchmark_id"
                class="inline-flex items-center gap-1 rounded-sm border border-subtle bg-page px-2 py-1 text-secondary"
              >
                <Trophy class="h-3 w-3 text-accent" />
                {{ benchmarkMap.get(nb.benchmark_id) || `Benchmark #${nb.benchmark_id}` }}
              </span>
            </div>
          </div>

          <div class="mt-4 flex items-center justify-between border-t border-subtle pt-3 text-xs text-secondary">
            <span class="flex items-center gap-1.5 truncate">
              <User class="h-3.5 w-3.5 text-accent shrink-0" />
              <span class="truncate">{{ nb.owner_name }}</span>
            </span>
            <span class="text-muted tabular-nums">
              {{ new Date(nb.updated_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) }}
            </span>
          </div>
        </RouterLink>
      </div>
    </div>

    <!-- Create Notebook Modal -->
    <Teleport to="body">
      <div
        v-if="isCreateOpen"
        class="fixed inset-0 z-[1500] flex items-center justify-center bg-black/75 p-4"
        role="dialog"
        aria-modal="true"
        :aria-label="t('Create Notebook')"
        @click.self="closeCreateModal"
      >
        <div class="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-subtle bg-surface p-6 text-primary shadow-popover">
          <div class="mb-5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <BookOpen class="h-5 w-5 text-accent" />
              <h2 class="m-0 text-lg font-semibold tracking-tight">{{ t('Create Notebook') }}</h2>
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
                :placeholder="t('e.g. Bell State Fidelity Sweep')"
                class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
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
                class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block text-xs font-medium text-secondary">
                  {{ t('Language') }}
                </label>
                <select
                  v-model="formLanguage"
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-sm text-primary focus:border-accent focus:outline-none"
                >
                  <option value="python">Python</option>
                  <option value="qasm">OpenQASM</option>
                  <option value="typescript">TypeScript</option>
                </select>
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-medium text-secondary">
                  {{ t('Visibility') }}
                </label>
                <select
                  v-model="formVisibility"
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-sm text-primary focus:border-accent focus:outline-none"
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
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-sm text-primary focus:border-accent focus:outline-none"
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
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-sm text-primary focus:border-accent focus:outline-none"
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
                class="w-full rounded-sm border border-subtle bg-page p-3.5 font-mono text-xs text-primary placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </div>

            <div class="flex items-center justify-end gap-3 pt-2">
              <Button variant="secondary" @click="closeCreateModal">
                {{ t('Cancel') }}
              </Button>
              <Button
                type="submit"
                variant="primary"
                :disabled="createMutation.isPending.value"
              >
                {{ createMutation.isPending.value ? t('Creating...') : t('Create Notebook') }}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>
  </PageShell>
</template>

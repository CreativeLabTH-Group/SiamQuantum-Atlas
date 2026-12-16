<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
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
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { t } from '@/composables/useLocale'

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

const { data: authUser } = useAuthUserQuery()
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
  <div class="mx-auto w-full max-w-[1440px] space-y-6 pb-20 md:pb-8">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          {{ t('Quantum Notebooks') }}
        </h1>
        <p class="mt-1 text-xs text-slate-400">
          {{ t('Reproducible Python, OpenQASM, and TypeScript notebooks linked to datasets and benchmarks') }}
        </p>
      </div>
      <div class="flex items-center gap-3">
        <Badge variant="primary">{{ items.length }} {{ t('notebooks') }}</Badge>
        <button
          v-if="authUser"
          type="button"
          class="inline-flex h-9 items-center gap-2 rounded-xl bg-[#ff4c2b] px-4 text-xs font-semibold text-white transition hover:bg-[#ff5e40] cursor-pointer"
          @click="openCreateModal"
        >
          <Plus class="h-3.5 w-3.5" />
          {{ t('New Notebook') }}
        </button>
      </div>
    </div>

    <!-- Search -->
    <div class="relative">
      <Search class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
      <input
        v-model="searchQuery"
        type="text"
        :placeholder="t('Search notebooks by title, summary, or code...')"
        class="h-10 w-full rounded-xl bg-[#0a3a4f] pl-10 pr-4 text-xs text-white placeholder-white/50 transition hover:bg-[#0e4a63] focus:bg-[#0e4a63] focus:outline-none"
      />
    </div>

    <Alert v-if="isError" variant="danger" :title="t('Failed to load notebooks')">
      <span>{{ error instanceof Error ? error.message : 'Unknown error' }}</span>
      <button type="button" class="ml-3 underline" @click="() => refetch()">{{ t('Retry') }}</button>
    </Alert>

    <div v-if="isPending" class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <Skeleton v-for="n in 6" :key="n" variant="card" />
    </div>

    <Card v-else-if="items.length === 0">
      <EmptyState :title="t('No notebooks match your search')" />
    </Card>

    <div v-else class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <RouterLink
        v-for="nb in items"
        :key="`${nb.owner_id}-${nb.id}`"
        :to="notebookLink(nb)"
        class="group flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0a3a4f]/70 p-5 transition hover:border-cyan-400/50 hover:bg-[#0e4a63]/80"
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

          <h2 class="mt-3 text-base font-bold text-white group-hover:text-cyan-200">
            {{ nb.title }}
          </h2>
          <p class="mt-1 line-clamp-2 text-xs text-slate-300">
            {{ nb.summary || t('No summary provided.') }}
          </p>

          <div v-if="nb.dataset_id || nb.benchmark_id" class="mt-3 flex flex-wrap gap-2 text-[11px]">
            <span
              v-if="nb.dataset_id"
              class="inline-flex items-center gap-1 rounded-lg bg-[#082c3d]/80 px-2 py-1 text-cyan-200"
            >
              <Database class="h-3 w-3 text-cyan-400" />
              {{ datasetMap.get(nb.dataset_id) || `Dataset #${nb.dataset_id}` }}
            </span>
            <span
              v-if="nb.benchmark_id"
              class="inline-flex items-center gap-1 rounded-lg bg-[#082c3d]/80 px-2 py-1 text-amber-200"
            >
              <Trophy class="h-3 w-3 text-amber-400" />
              {{ benchmarkMap.get(nb.benchmark_id) || `Benchmark #${nb.benchmark_id}` }}
            </span>
          </div>
        </div>

        <div class="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-[11px] text-slate-300">
          <span class="flex items-center gap-1.5 truncate">
            <User class="h-3.5 w-3.5 text-cyan-300 shrink-0" />
            <span class="truncate">{{ nb.owner_name }}</span>
          </span>
          <span class="font-mono text-[10px] text-slate-400">
            {{ new Date(nb.updated_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) }}
          </span>
        </div>
      </RouterLink>
    </div>

    <!-- Create Notebook Modal -->
    <Teleport to="body">
      <div
        v-if="isCreateOpen"
        class="fixed inset-0 z-[1500] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
        role="dialog"
        aria-modal="true"
        :aria-label="t('Create Notebook')"
        @click.self="closeCreateModal"
      >
        <div class="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[28px] border border-white/[0.12] bg-[#080f1b] p-6 text-white shadow-2xl">
          <div class="mb-5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <BookOpen class="h-5 w-5 text-cyan-300" />
              <h2 class="m-0 text-lg font-bold tracking-tight">{{ t('Create Notebook') }}</h2>
            </div>
            <button
              type="button"
              class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white/70 transition hover:bg-white/20 hover:text-white"
              aria-label="Close"
              @click="closeCreateModal"
            >
              <X class="h-4 w-4" />
            </button>
          </div>

          <Alert v-if="formError" variant="danger" class="mb-4">
            {{ formError }}
          </Alert>

          <form class="space-y-4" @submit.prevent="handleCreateSubmit">
            <div>
              <label class="mb-1.5 block font-mono text-xs uppercase tracking-wider text-slate-300">
                {{ t('Title') }} *
              </label>
              <input
                v-model="formTitle"
                type="text"
                required
                maxlength="200"
                :placeholder="t('e.g. Bell State Fidelity Sweep')"
                class="h-10 w-full rounded-xl bg-[#0a3a4f] px-3.5 text-sm text-white placeholder-white/40 focus:bg-[#0e4a63] focus:outline-none"
              />
            </div>

            <div>
              <label class="mb-1.5 block font-mono text-xs uppercase tracking-wider text-slate-300">
                {{ t('Summary') }}
              </label>
              <input
                v-model="formSummary"
                type="text"
                maxlength="500"
                :placeholder="t('Brief description of the experiment or analysis')"
                class="h-10 w-full rounded-xl bg-[#0a3a4f] px-3.5 text-sm text-white placeholder-white/40 focus:bg-[#0e4a63] focus:outline-none"
              />
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block font-mono text-xs uppercase tracking-wider text-slate-300">
                  {{ t('Language') }}
                </label>
                <select
                  v-model="formLanguage"
                  class="h-10 w-full rounded-xl bg-[#0a3a4f] px-3 text-sm text-white focus:bg-[#0e4a63] focus:outline-none"
                >
                  <option value="python">Python</option>
                  <option value="qasm">OpenQASM</option>
                  <option value="typescript">TypeScript</option>
                </select>
              </div>

              <div>
                <label class="mb-1.5 block font-mono text-xs uppercase tracking-wider text-slate-300">
                  {{ t('Visibility') }}
                </label>
                <select
                  v-model="formVisibility"
                  class="h-10 w-full rounded-xl bg-[#0a3a4f] px-3 text-sm text-white focus:bg-[#0e4a63] focus:outline-none"
                >
                  <option value="public">{{ t('Public') }}</option>
                  <option value="private">{{ t('Private') }}</option>
                </select>
              </div>
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block font-mono text-xs uppercase tracking-wider text-slate-300">
                  {{ t('Attach Dataset (optional)') }}
                </label>
                <select
                  v-model="formDatasetId"
                  class="h-10 w-full rounded-xl bg-[#0a3a4f] px-3 text-sm text-white focus:bg-[#0e4a63] focus:outline-none"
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
                <label class="mb-1.5 block font-mono text-xs uppercase tracking-wider text-slate-300">
                  {{ t('Attach Benchmark (optional)') }}
                </label>
                <select
                  v-model="formBenchmarkId"
                  class="h-10 w-full rounded-xl bg-[#0a3a4f] px-3 text-sm text-white focus:bg-[#0e4a63] focus:outline-none"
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
              <label class="mb-1.5 block font-mono text-xs uppercase tracking-wider text-slate-300">
                {{ t('Code Content') }} *
              </label>
              <textarea
                v-model="formCodeContent"
                rows="10"
                required
                class="w-full rounded-xl bg-[#0a3a4f] p-3.5 font-mono text-xs text-cyan-100 placeholder-white/40 focus:bg-[#0e4a63] focus:outline-none"
              />
            </div>

            <div class="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                class="h-9 rounded-xl bg-white/10 px-4 text-xs font-semibold text-white transition hover:bg-white/20 cursor-pointer"
                @click="closeCreateModal"
              >
                {{ t('Cancel') }}
              </button>
              <button
                type="submit"
                :disabled="createMutation.isPending.value"
                class="h-9 rounded-xl bg-[#ff4c2b] px-5 text-xs font-semibold text-white transition hover:bg-[#ff5e40] disabled:opacity-50 cursor-pointer"
              >
                {{ createMutation.isPending.value ? t('Creating...') : t('Create Notebook') }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>
  </div>
</template>

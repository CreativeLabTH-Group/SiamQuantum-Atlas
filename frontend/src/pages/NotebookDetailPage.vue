<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  Check,
  Code2,
  Download,
  ExternalLink,
  GitFork,
  Globe,
  Loader2,
  Lock,
  Pencil,
  Play,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useDeleteNotebookMutation,
  useForkNotebookMutation,
  useNotebookDetailQuery,
  useUpdateNotebookMutation,
} from '@/api/queries'
import {
  buildIpynbJson,
  downloadIpynb,
  parseIpynbToCode,
  runPythonInBrowser,
  type NotebookExecutionOutput,
} from '@/lib/notebookRuntime'
import DiscussionPanel from '@/components/DiscussionPanel.vue'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import DetailPageLayout, { type DetailLinkItem } from '@/components/ui/DetailPageLayout.vue'
import DetailSection from '@/components/ui/DetailSection.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import EntityLink from '@/components/ui/EntityLink.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import TableOfContents, { type TocItem } from '@/components/ui/TableOfContents.vue'
import { getTagVariant } from '@/lib/tagStyle'
import { t } from '@/composables/useLocale'
import { formatDate, formatDateTime } from '@/lib/format'

type TabId = 'overview' | 'code' | 'discussion'
const VALID_TABS: readonly TabId[] = ['overview', 'code', 'discussion']

function normalizeTab(raw: unknown): TabId {
  if (typeof raw === 'string' && VALID_TABS.includes(raw as TabId)) {
    return raw as TabId
  }
  return 'overview'
}

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

function isAllowedColabUrl(value: string): boolean {
  if (!value.startsWith('https://colab.research.google.com/')) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname === 'colab.research.google.com'
  } catch {
    return false
  }
}

const route = useRoute()
const router = useRouter()
const slug = computed(() => String(route.params.slug ?? ''))
const owner = computed(() => (typeof route.query.owner === 'string' ? route.query.owner : undefined))

const activeTab = ref<TabId>(normalizeTab(route.query.tab))

watch(
  () => route.query.tab,
  (val) => {
    activeTab.value = normalizeTab(val)
  }
)

function handleTabChange(nextTab: string) {
  const normalized = normalizeTab(nextTab)
  activeTab.value = normalized
  router.replace({
    query: {
      ...route.query,
      tab: normalized,
    },
  })
}

const { data: authUser } = useAuthUserQuery()
const { data: notebook, isPending, isError, error } = useNotebookDetailQuery(slug, owner)
const updateMutation = useUpdateNotebookMutation()
const deleteMutation = useDeleteNotebookMutation()
const forkMutation = useForkNotebookMutation()

const isOwner = computed(() =>
  Boolean(
    authUser.value?.id &&
      notebook.value &&
      (notebook.value.owner_id === authUser.value.id || authUser.value.role === 'admin')
  )
)

const isPythonNotebook = computed(() =>
  Boolean(notebook.value?.language?.toLowerCase().includes('python'))
)

// Edit state
const isEditing = ref(false)
const editTitle = ref('')
const editSummary = ref('')
const editLanguage = ref<'python' | 'qasm' | 'typescript'>('python')
const editVisibility = ref<'public' | 'private'>('public')
const editColabUrl = ref('')
const editCode = ref('')
const editError = ref('')
const codeTextareaRef = ref<HTMLTextAreaElement | null>(null)
const ipynbInputRef = ref<HTMLInputElement | null>(null)

// Delete confirmation & notices
const confirmDelete = ref(false)
const actionError = ref('')
const colabNotice = ref('')
let colabTimer: ReturnType<typeof setTimeout> | null = null

function showColabNotice(message: string) {
  colabNotice.value = message
  if (colabTimer) clearTimeout(colabTimer)
  colabTimer = setTimeout(() => {
    colabNotice.value = ''
  }, 8000)
}

onBeforeUnmount(() => {
  if (colabTimer) clearTimeout(colabTimer)
})

// Pyodide execution state
const isRunning = ref(false)
const runStatus = ref('')
const runError = ref('')
const savedOutput = ref<NotebookExecutionOutput | null>(null)
const freshOutput = ref<NotebookExecutionOutput | null>(null)
const outputSavedNotice = ref(false)

const activeOutput = computed(() => freshOutput.value ?? savedOutput.value)

function parseStoredOutput(raw: unknown): NotebookExecutionOutput | null {
  if (!raw || typeof raw !== 'string') return null
  try {
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object') {
      return {
        stdout: typeof parsed.stdout === 'string' ? parsed.stdout : '',
        stderr: typeof parsed.stderr === 'string' ? parsed.stderr : '',
        error: typeof parsed.error === 'string' ? parsed.error : null,
        images: Array.isArray(parsed.images) ? parsed.images.filter((img: unknown) => typeof img === 'string') : [],
        ran_at: typeof parsed.ran_at === 'string' ? parsed.ran_at : '',
      }
    }
  } catch {
    return null
  }
  return null
}

watch(
  notebook,
  (nb) => {
    if (!nb) {
      savedOutput.value = null
      return
    }
    const rawOutputJson = (nb as { output_json?: string | null }).output_json
    savedOutput.value = parseStoredOutput(rawOutputJson)
    if (!isEditing.value) {
      editTitle.value = nb.title
      editSummary.value = nb.summary ?? ''
      editLanguage.value = nb.language
      editVisibility.value = nb.visibility
      editColabUrl.value = nb.colab_url ?? ''
      editCode.value = nb.code_content ?? ''
    }
  },
  { immediate: true }
)

watch(slug, () => {
  isEditing.value = false
  confirmDelete.value = false
  actionError.value = ''
  editError.value = ''
  colabNotice.value = ''
  freshOutput.value = null
  runError.value = ''
  runStatus.value = ''
  outputSavedNotice.value = false
})

const notebookMetaLine = computed(() => {
  if (!notebook.value) return ''
  const visibility = notebook.value.visibility === 'private' ? t('Private') : t('Public')
  return `${notebook.value.language.toUpperCase()} · ${visibility} · ${t('Updated')} ${formatDate(notebook.value.updated_at)}`
})

const tabs = computed(() => [
  { id: 'overview', label: t('Overview') },
  { id: 'code', label: t('Code') },
  { id: 'discussion', label: t('Discussion') },
])

const headerLinks = computed<DetailLinkItem[]>(() => {
  const items: DetailLinkItem[] = [
    { label: t('Code'), icon: 'code', tab: 'code' },
  ]
  if (notebook.value?.dataset) {
    items.push({
      label: notebook.value.dataset.title,
      icon: 'dataset',
      to: `/datasets/${encodeURIComponent(notebook.value.dataset.slug)}`,
    })
  }
  if (notebook.value?.benchmark) {
    items.push({
      label: notebook.value.benchmark.title,
      icon: 'leaderboard',
      to: `/benchmarks/${encodeURIComponent(notebook.value.benchmark.slug)}`,
    })
  }
  return items
})

// Overview Table of Contents + Collapsible Sections
const collapsedSections = ref<Record<string, boolean>>({})

const tocItems = computed<TocItem[]>(() => {
  if (!notebook.value) return []
  return [
    { id: 'overview-summary', label: t('Summary') },
    { id: 'overview-runtime', label: t('Runtime & Export') },
    { id: 'overview-code-preview', label: t('Code Preview') },
  ]
})

const allCollapsed = computed(
  () => tocItems.value.length > 0 && tocItems.value.every((item) => collapsedSections.value[item.id])
)

function toggleSection(id: string) {
  collapsedSections.value = {
    ...collapsedSections.value,
    [id]: !collapsedSections.value[id],
  }
}

function toggleAllSections() {
  const next = !allCollapsed.value
  const updated: Record<string, boolean> = {}
  for (const item of tocItems.value) {
    updated[item.id] = next
  }
  collapsedSections.value = updated
}

function enterEditMode() {
  if (!notebook.value) return
  editTitle.value = notebook.value.title
  editSummary.value = notebook.value.summary ?? ''
  editLanguage.value = notebook.value.language
  editVisibility.value = notebook.value.visibility
  editColabUrl.value = notebook.value.colab_url ?? ''
  editCode.value = notebook.value.code_content ?? ''
  editError.value = ''
  confirmDelete.value = false
  isEditing.value = true
  if (activeTab.value !== 'code') {
    handleTabChange('code')
  }
}

function cancelEditMode() {
  isEditing.value = false
  editError.value = ''
}

async function handleCodeTab(e: KeyboardEvent) {
  const el = codeTextareaRef.value ?? (e.target as HTMLTextAreaElement | null)
  if (!el) return
  const start = el.selectionStart
  const end = el.selectionEnd
  const indent = '    '
  editCode.value = editCode.value.slice(0, start) + indent + editCode.value.slice(end)
  await nextTick()
  el.selectionStart = el.selectionEnd = start + indent.length
}

function triggerIpynbImport() {
  ipynbInputRef.value?.click()
}

async function handleIpynbImport(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  editError.value = ''
  try {
    const rawText = await file.text()
    const parsed = parseIpynbToCode(rawText)
    editCode.value = parsed.code
    if (!editTitle.value.trim() && parsed.title) {
      editTitle.value = parsed.title
    }
    if (
      parsed.language &&
      (parsed.language === 'python' || parsed.language === 'qasm' || parsed.language === 'typescript')
    ) {
      editLanguage.value = parsed.language
    }
  } catch (err: unknown) {
    editError.value = getErrorMessage(err, t('Failed to parse .ipynb file.'))
  } finally {
    input.value = ''
  }
}

async function handleSaveEdit() {
  if (!notebook.value) return
  editError.value = ''
  if (!editTitle.value.trim()) {
    editError.value = t('Title is required.')
    return
  }
  if (!editCode.value.trim()) {
    editError.value = t('Code content is required.')
    return
  }
  const trimmedColabUrl = editColabUrl.value.trim()
  if (trimmedColabUrl && !isAllowedColabUrl(trimmedColabUrl)) {
    editError.value = t('Colab URL must start with https://colab.research.google.com/')
    return
  }
  try {
    await updateMutation.mutateAsync({
      slug: notebook.value.slug,
      title: editTitle.value.trim(),
      summary: editSummary.value.trim() || null,
      language: editLanguage.value,
      visibility: editVisibility.value,
      code_content: editCode.value,
      colab_url: trimmedColabUrl || null,
    })
    isEditing.value = false
  } catch (err: unknown) {
    editError.value = getErrorMessage(err, t('Failed to save notebook.'))
  }
}

async function handleDelete() {
  if (!notebook.value) return
  actionError.value = ''
  try {
    await deleteMutation.mutateAsync(notebook.value.slug)
    router.push('/notebooks')
  } catch (err: unknown) {
    actionError.value = getErrorMessage(err, t('Failed to delete notebook.'))
    confirmDelete.value = false
  }
}

async function handleFork() {
  if (!notebook.value) return
  actionError.value = ''
  try {
    const forked = await forkMutation.mutateAsync(notebook.value.slug)
    router.push({
      path: `/notebooks/${encodeURIComponent(forked.slug)}`,
      query: forked.owner_id ? { owner: forked.owner_id } : undefined,
    })
  } catch (err: unknown) {
    actionError.value = getErrorMessage(err, t('Failed to fork notebook.'))
  }
}

function buildCurrentIpynb(): string {
  if (!notebook.value) return '{}'
  return buildIpynbJson({
    title: isEditing.value ? editTitle.value : notebook.value.title,
    language: isEditing.value ? editLanguage.value : notebook.value.language,
    code: isEditing.value ? editCode.value : (notebook.value.code_content ?? ''),
    output: activeOutput.value,
  })
}

const COLAB_CREATE_URL = 'https://colab.research.google.com/#create=true'

function handleDownloadIpynb() {
  if (!notebook.value) return
  const ipynbJson = buildCurrentIpynb()
  const filename = `${notebook.value.slug || 'notebook'}.ipynb`
  downloadIpynb(filename, ipynbJson)
}

function handleOpenInColab() {
  if (!notebook.value) return
  const colabUrl = notebook.value.colab_url?.trim()
  if (colabUrl) {
    window.open(colabUrl, '_blank', 'noopener,noreferrer')
    return
  }
  handleDownloadIpynb()
  window.open(COLAB_CREATE_URL, '_blank', 'noopener,noreferrer')
  const filename = `${notebook.value.slug || 'notebook'}.ipynb`
  showColabNotice(
    t('Downloaded {filename} — upload it in Google Colab (File → Upload notebook) to run.', {
      filename,
    })
  )
}

async function handleRunInBrowser() {
  if (!notebook.value || isRunning.value) return
  if (activeTab.value !== 'code') {
    handleTabChange('code')
  }
  const codeToRun = isEditing.value ? editCode.value : (notebook.value.code_content ?? '')
  isRunning.value = true
  runStatus.value = t('Loading Python runtime...')
  runError.value = ''
  outputSavedNotice.value = false
  try {
    const result = await runPythonInBrowser(codeToRun, (statusMsg) => {
      runStatus.value = statusMsg
    })
    freshOutput.value = result
  } catch (err: unknown) {
    runError.value = getErrorMessage(err, t('Failed to run Python code in browser.'))
  } finally {
    isRunning.value = false
    runStatus.value = ''
  }
}

async function handleSaveOutput() {
  if (!notebook.value || !freshOutput.value) return
  actionError.value = ''
  outputSavedNotice.value = false
  try {
    await updateMutation.mutateAsync({
      slug: notebook.value.slug,
      output_json: JSON.stringify(freshOutput.value),
      execution_status: freshOutput.value.error ? 'failed' : 'completed',
    })
    savedOutput.value = freshOutput.value
    freshOutput.value = null
    outputSavedNotice.value = true
  } catch (err: unknown) {
    actionError.value = getErrorMessage(err, t('Failed to save execution output.'))
  }
}

function imageSrc(raw: string): string {
  return raw.startsWith('data:') ? raw : `data:image/png;base64,${raw}`
}
</script>

<template>
  <div class="w-full">
    <!-- Loading -->
    <div v-if="isPending" class="mx-auto max-w-7xl px-6 py-8 space-y-4">
      <Skeleton variant="card" />
      <Skeleton variant="card" />
    </div>

    <!-- Error -->
    <div v-else-if="isError" class="mx-auto max-w-7xl px-6 py-8 space-y-4">
      <RouterLink
        to="/notebooks"
        class="inline-flex items-center gap-2 text-xs text-secondary hover:text-primary transition-colors no-underline"
      >
        <ArrowLeft class="h-3.5 w-3.5" />
        {{ t('Back to Notebooks') }}
      </RouterLink>
      <Alert variant="danger" :title="t('Failed to load notebook')">
        {{ error instanceof Error ? error.message : t('Notebook not found') }}
      </Alert>
    </div>

    <!-- Empty -->
    <div v-else-if="!notebook" class="mx-auto max-w-7xl px-6 py-8">
      <EmptyState :title="t('Notebook not found')" />
    </div>

    <!-- Detail Layout -->
    <DetailPageLayout
      v-else
      back-to="/notebooks"
      :back-label="t('Back to Notebooks')"
      :title="notebook.title"
      :description="notebook.summary || undefined"
      :links="headerLinks"
      cover-image="/covers/notebooks.jpg"
      :host-name="notebook.owner_name || t('Researcher')"
      :host-avatar="notebook.owner_avatar ?? null"
      :author-to="notebook.owner_id ? `/researchers/${encodeURIComponent(notebook.owner_id)}` : undefined"
      :meta-line="notebookMetaLine"
      :tabs="tabs"
      :active-tab="activeTab"
      @update:active-tab="handleTabChange"
    >
      <template #actions>
        <Button
          variant="primary"
          size="sm"
          class="rounded-full"
          @click="handleOpenInColab"
        >
          <ExternalLink class="h-3.5 w-3.5" />
          {{ t('Open in Colab') }}
        </Button>

        <Button
          v-if="isPythonNotebook"
          variant="secondary"
          size="sm"
          class="rounded-full"
          :disabled="isRunning"
          @click="handleRunInBrowser"
        >
          <Loader2 v-if="isRunning" class="h-3.5 w-3.5 animate-spin" />
          <Play v-else class="h-3.5 w-3.5" />
          {{ isRunning ? (runStatus || t('Running...')) : t('Run in Browser') }}
        </Button>

        <Button
          variant="secondary"
          size="sm"
          class="rounded-full"
          @click="handleDownloadIpynb"
        >
          <Download class="h-3.5 w-3.5" />
          {{ t('Download .ipynb') }}
        </Button>

        <Button
          v-if="authUser && !isOwner"
          variant="secondary"
          size="sm"
          class="rounded-full"
          :disabled="forkMutation.isPending.value"
          @click="handleFork"
        >
          <GitFork class="h-3.5 w-3.5" />
          {{ forkMutation.isPending.value ? t('Forking...') : t('Fork Notebook') }}
        </Button>

        <template v-if="isOwner && !isEditing">
          <Button
            variant="secondary"
            size="sm"
            class="rounded-full"
            @click="enterEditMode"
          >
            <Pencil class="h-3.5 w-3.5" />
            {{ t('Edit') }}
          </Button>

          <template v-if="!confirmDelete">
            <Button
              variant="danger"
              size="sm"
              class="rounded-full"
              @click="confirmDelete = true"
            >
              <Trash2 class="h-3.5 w-3.5" />
              {{ t('Delete') }}
            </Button>
          </template>
          <template v-else>
            <Button
              variant="danger"
              size="sm"
              class="rounded-full"
              :disabled="deleteMutation.isPending.value"
              @click="handleDelete"
            >
              {{ deleteMutation.isPending.value ? t('Deleting...') : t('Confirm Delete') }}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              class="rounded-full"
              :disabled="deleteMutation.isPending.value"
              @click="confirmDelete = false"
            >
              {{ t('Cancel') }}
            </Button>
          </template>
        </template>
      </template>

      <!-- Main Tab Content -->
      <template #default>
        <Alert v-if="actionError" variant="danger" :title="t('Action failed')" class="mb-6">
          {{ actionError }}
        </Alert>

        <!-- Tab 1: Overview -->
        <div v-if="activeTab === 'overview'">
          <DetailSection
            id="overview-summary"
            :title="t('Summary')"
            :collapsed="Boolean(collapsedSections['overview-summary'])"
            :first="true"
            @toggle="toggleSection('overview-summary')"
          >
            <div class="space-y-4">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-xs font-mono text-muted">/{{ notebook.slug }}</span>
                <Badge :variant="getTagVariant(notebook.language)" :tag="notebook.language">
                  {{ notebook.language }}
                </Badge>
                <Badge :variant="getTagVariant(notebook.visibility)">
                  <template #icon>
                    <Globe v-if="notebook.visibility === 'public'" class="h-3.5 w-3.5" />
                    <Lock v-else class="h-3.5 w-3.5" />
                  </template>
                  {{ notebook.visibility === 'private' ? t('Private') : t('Public') }}
                </Badge>
                <Badge :variant="getTagVariant(notebook.execution_status)">
                  {{ notebook.execution_status }}
                </Badge>
              </div>

              <p class="m-0 text-sm leading-relaxed text-secondary whitespace-pre-line">
                {{ notebook.summary || t('No summary provided.') }}
              </p>

              <div v-if="notebook.dataset || notebook.benchmark" class="flex flex-wrap items-center gap-3 pt-1">
                <EntityLink v-if="notebook.dataset" kind="dataset" :entity="notebook.dataset" />
                <span v-if="notebook.dataset_version?.version" class="text-xs font-mono text-muted">
                  {{ notebook.dataset_version.version }}
                </span>
                <EntityLink v-if="notebook.benchmark" kind="benchmark" :entity="notebook.benchmark" />
              </div>
            </div>
          </DetailSection>

          <DetailSection
            id="overview-runtime"
            :title="t('Runtime & Export')"
            :collapsed="Boolean(collapsedSections['overview-runtime'])"
            @toggle="toggleSection('overview-runtime')"
          >
            <div class="space-y-3 text-sm text-secondary">
              <p class="m-0">
                {{ t('Google Colab is the primary runtime for SiamQuantum Atlas notebooks. Export this notebook as .ipynb or link a saved Google Colab URL to run it there.') }}
              </p>
              <p class="m-0 text-xs text-muted">
                {{ t('Browser preview uses Pyodide (WebAssembly) for lightweight Python checks only; use Google Colab for Qiskit, PennyLane, or GPU workloads.') }}
              </p>
              <div class="flex flex-wrap items-center gap-2 pt-1">
                <Button variant="secondary" size="sm" class="rounded-full" @click="handleTabChange('code')">
                  <Code2 class="h-3.5 w-3.5" />
                  {{ t('Inspect Code & Output') }}
                </Button>
              </div>
            </div>
          </DetailSection>

          <DetailSection
            id="overview-code-preview"
            :title="t('Code Preview')"
            :collapsed="Boolean(collapsedSections['overview-code-preview'])"
            @toggle="toggleSection('overview-code-preview')"
          >
            <pre class="max-h-96 overflow-auto rounded-md border border-subtle bg-page p-4 font-mono text-xs leading-relaxed text-primary select-text m-0"><code>{{ notebook.code_content || '' }}</code></pre>
          </DetailSection>
        </div>

        <!-- Tab 2: Code -->
        <div v-else-if="activeTab === 'code'" class="space-y-6">
          <!-- Edit Mode Card -->
          <Card v-if="isEditing && isOwner" :title="t('Edit Notebook')" :subtitle="t('Modify metadata or code and save changes')">
            <template #header-right>
              <div class="flex items-center gap-2">
                <input
                  ref="ipynbInputRef"
                  type="file"
                  accept=".ipynb,application/x-ipynb+json,application/json"
                  class="hidden"
                  @change="handleIpynbImport"
                />
                <Button variant="secondary" size="sm" class="rounded-full" @click="triggerIpynbImport">
                  <Upload class="h-3.5 w-3.5" />
                  {{ t('Import .ipynb') }}
                </Button>
              </div>
            </template>

            <Alert v-if="editError" variant="danger">
              {{ editError }}
            </Alert>

            <div class="space-y-4">
              <div>
                <label class="mb-1.5 block text-xs font-medium text-secondary">
                  {{ t('Title') }} *
                </label>
                <input
                  v-model="editTitle"
                  type="text"
                  maxlength="200"
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-medium text-secondary">
                  {{ t('Summary') }}
                </label>
                <input
                  v-model="editSummary"
                  type="text"
                  maxlength="500"
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-medium text-secondary">
                  {{ t('Google Colab URL (optional)') }}
                </label>
                <input
                  v-model="editColabUrl"
                  type="text"
                  inputmode="url"
                  maxlength="2048"
                  placeholder="https://colab.research.google.com/drive/..."
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
                />
              </div>

              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label class="mb-1.5 block text-xs font-medium text-secondary">
                    {{ t('Language') }}
                  </label>
                  <select
                    v-model="editLanguage"
                    class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:border-accent focus:outline-none"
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
                    v-model="editVisibility"
                    class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:border-accent focus:outline-none"
                  >
                    <option value="public">{{ t('Public') }}</option>
                    <option value="private">{{ t('Private') }}</option>
                  </select>
                </div>
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-medium text-secondary">
                  {{ t('Code Content') }} * <span class="text-muted">({{ t('Tab inserts 4 spaces') }})</span>
                </label>
                <textarea
                  ref="codeTextareaRef"
                  v-model="editCode"
                  rows="16"
                  spellcheck="false"
                  class="w-full rounded-sm border border-subtle bg-page p-4 font-mono text-base md:text-sm leading-relaxed text-primary placeholder:text-muted focus:border-accent focus:outline-none"
                  @keydown.tab.prevent="handleCodeTab"
                />
              </div>

              <div class="flex items-center justify-end gap-2 pt-1">
                <Button variant="secondary" size="sm" class="rounded-full" :disabled="updateMutation.isPending.value" @click="cancelEditMode">
                  <X class="h-3.5 w-3.5" />
                  {{ t('Cancel') }}
                </Button>
                <Button variant="primary" size="sm" class="rounded-full" :disabled="updateMutation.isPending.value" @click="handleSaveEdit">
                  <Save class="h-3.5 w-3.5" />
                  {{ updateMutation.isPending.value ? t('Saving...') : t('Save') }}
                </Button>
              </div>
            </div>
          </Card>

          <!-- Read-only Code Card -->
          <Card v-else :title="t('Notebook Code')" :subtitle="notebook.language.toUpperCase()">
            <pre class="max-h-[70vh] overflow-auto rounded-md border border-subtle bg-page p-4 font-mono text-xs leading-relaxed text-primary select-text m-0"><code>{{ notebook.code_content || '' }}</code></pre>
          </Card>

          <!-- Output Card -->
          <Card
            v-if="isRunning || runError || activeOutput || outputSavedNotice"
            :title="t('Output')"
            :subtitle="activeOutput?.ran_at ? t('Ran {date}', { date: formatDateTime(activeOutput.ran_at) }) : undefined"
          >
            <template v-if="isOwner && freshOutput && !isRunning" #header-right>
              <Button
                variant="primary"
                size="sm"
                class="rounded-full"
                :disabled="updateMutation.isPending.value"
                @click="handleSaveOutput"
              >
                <Save class="h-3.5 w-3.5" />
                {{ updateMutation.isPending.value ? t('Saving...') : t('Save Output') }}
              </Button>
            </template>

            <div v-if="isRunning" class="flex items-center gap-2.5 rounded-sm border border-subtle bg-page px-3.5 py-3 text-xs text-sqa-text-secondary">
              <Loader2 class="h-4 w-4 animate-spin text-sqa-blue shrink-0" />
              <span>{{ runStatus || t('Running...') }}</span>
            </div>

            <Alert v-if="outputSavedNotice" variant="success">
              <span class="inline-flex items-center gap-1.5">
                <Check class="h-3.5 w-3.5" />
                {{ t('Execution output saved to notebook.') }}
              </span>
            </Alert>

            <Alert v-if="runError" variant="danger" :title="t('Execution failed')">
              {{ runError }}
            </Alert>

            <template v-if="activeOutput">
              <Alert v-if="activeOutput.error" variant="danger" :title="t('Python Error')">
                <pre class="m-0 whitespace-pre-wrap font-mono text-xs">{{ activeOutput.error }}</pre>
              </Alert>

              <div v-if="activeOutput.stdout" class="space-y-1.5">
                <div class="text-[11px] font-medium uppercase tracking-wider text-sqa-text-muted">{{ t('stdout') }}</div>
                <pre class="m-0 max-h-80 overflow-auto rounded-md border border-subtle bg-page p-3.5 font-mono text-xs leading-relaxed text-primary select-text"><code>{{ activeOutput.stdout }}</code></pre>
              </div>

              <div v-if="activeOutput.stderr" class="space-y-1.5">
                <div class="text-[11px] font-medium uppercase tracking-wider text-amber-400">{{ t('stderr') }}</div>
                <pre class="m-0 max-h-60 overflow-auto rounded-md border border-subtle bg-page p-3.5 font-mono text-xs leading-relaxed text-amber-300 select-text"><code>{{ activeOutput.stderr }}</code></pre>
              </div>

              <div v-if="activeOutput.images.length > 0" class="space-y-2">
                <div class="text-[11px] font-medium uppercase tracking-wider text-sqa-text-muted">
                  {{ t('Figures') }} ({{ activeOutput.images.length }})
                </div>
                <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div
                    v-for="(img, idx) in activeOutput.images"
                    :key="idx"
                    class="overflow-hidden rounded-md border border-subtle bg-page p-2"
                  >
                    <img
                      :src="imageSrc(img)"
                      :alt="t('Notebook output figure {n}', { n: idx + 1 })"
                      class="mx-auto max-h-96 w-auto rounded-sm object-contain"
                    />
                  </div>
                </div>
              </div>

              <p
                v-if="!activeOutput.stdout && !activeOutput.stderr && !activeOutput.error && activeOutput.images.length === 0"
                class="m-0 text-xs text-sqa-text-muted"
              >
                {{ t('Execution finished with no output.') }}
              </p>
            </template>
          </Card>
        </div>

        <!-- Tab 3: Discussion -->
        <div v-else-if="activeTab === 'discussion'">
          <DiscussionPanel target-type="notebook" :target-id="notebook.id" />
        </div>
      </template>

      <!-- Right Metadata Rail -->
      <template #sidebar>
        <!-- Host / Author -->
        <section>
          <div class="flex items-center justify-between gap-3">
            <div class="min-w-0">
              <h3 class="text-xs font-medium text-muted m-0">{{ t('Author') }}</h3>
              <RouterLink
                v-if="notebook.owner_id"
                :to="`/researchers/${encodeURIComponent(notebook.owner_id)}`"
                class="mt-1 block text-sm font-semibold text-primary hover:text-accent hover:underline transition-colors truncate no-underline"
              >
                {{ notebook.owner_name || t('Researcher') }}
              </RouterLink>
              <div v-else class="mt-1 text-sm font-semibold text-primary truncate">
                {{ notebook.owner_name || t('Researcher') }}
              </div>
            </div>
            <RouterLink
              v-if="notebook.owner_id"
              :to="`/researchers/${encodeURIComponent(notebook.owner_id)}`"
              class="shrink-0 transition-opacity hover:opacity-85"
            >
              <img
                :src="notebook.owner_avatar || '/default-avatar.svg'"
                :alt="notebook.owner_name || t('Author avatar')"
                class="w-10 h-10 rounded-full object-cover bg-surface-card block"
              />
            </RouterLink>
            <img
              v-else
              :src="notebook.owner_avatar || '/default-avatar.svg'"
              :alt="notebook.owner_name || t('Author avatar')"
              class="w-10 h-10 rounded-full object-cover bg-surface-card shrink-0"
            />
          </div>
        </section>

        <!-- Specs & Stats -->
        <section>
          <h3 class="text-xs font-medium text-muted mb-3">{{ t('Specs') }}</h3>
          <dl class="space-y-2.5 text-xs m-0">
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('Language') }}</dt>
              <dd class="m-0 font-mono text-primary">{{ notebook.language.toUpperCase() }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('Visibility') }}</dt>
              <dd class="m-0 text-primary">{{ notebook.visibility === 'private' ? t('Private') : t('Public') }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('Execution') }}</dt>
              <dd class="m-0 text-primary">{{ notebook.execution_status }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('Updated') }}</dt>
              <dd class="m-0 text-secondary">{{ formatDate(notebook.updated_at) }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('Created') }}</dt>
              <dd class="m-0 text-secondary">{{ formatDate(notebook.created_at) }}</dd>
            </div>
          </dl>
        </section>

        <!-- Linked Entities -->
        <section v-if="notebook.dataset || notebook.benchmark">
          <h3 class="text-xs font-medium text-muted mb-3">{{ t('Linked Resources') }}</h3>
          <div class="flex flex-col gap-2">
            <EntityLink v-if="notebook.dataset" kind="dataset" :entity="notebook.dataset" />
            <EntityLink v-if="notebook.benchmark" kind="benchmark" :entity="notebook.benchmark" />
          </div>
        </section>

        <TableOfContents
          v-if="activeTab === 'overview' && tocItems.length > 0"
          :items="tocItems"
          collapsible
          :all-collapsed="allCollapsed"
          @toggle-all="toggleAllSections"
        />
      </template>
    </DetailPageLayout>

    <!-- Colab Upload Toast Notice -->
    <div
      v-if="colabNotice"
      role="status"
      aria-live="polite"
      class="fixed bottom-5 right-5 z-50 flex max-w-sm items-start gap-3 rounded-lg border border-subtle bg-surface-elevated px-4 py-3 text-xs text-primary shadow-lg"
    >
      <ExternalLink class="mt-0.5 h-4 w-4 shrink-0 text-accent" />
      <p class="m-0 leading-relaxed text-secondary">{{ colabNotice }}</p>
      <button
        type="button"
        :aria-label="t('Dismiss notice')"
        class="ml-auto inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-0 bg-transparent text-muted hover:text-primary cursor-pointer"
        @click="colabNotice = ''"
      >
        <X class="h-3.5 w-3.5" />
      </button>
    </div>
  </div>
</template>

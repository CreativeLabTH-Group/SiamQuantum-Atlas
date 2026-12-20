<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import {
  Check,
  ChevronRight,
  Columns3,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Files,
  Lock,
  Maximize2,
  PanelRightClose,
  PanelRightOpen,
  Rows3,
} from 'lucide-vue-next'
import Badge from '@/components/ui/Badge.vue'
import MarkdownRenderer from '@/components/ui/MarkdownRenderer.vue'
import Modal from '@/components/ui/Modal.vue'
import { getTagVariant } from '@/lib/tagStyle'
import { formatNumber } from '@/lib/format'
import { t } from '@/composables/useLocale'

export interface DataExplorerSchema {
  format?: string
  columns?: string[]
  [key: string]: unknown
}

export interface DataExplorerVersion {
  id?: number
  version_tag: string
  file_name: string
  size_bytes: number | null
  row_count: number | null
  schema: DataExplorerSchema | null
  sha256: string
  download_url: string | null
  content_type?: string | null
  created_at?: string | null
}

type PreviewRow = Record<string, string>

const props = withDefaults(
  defineProps<{
    summary?: string | null
    description?: string | null
    license?: string | null
    domain?: string | null
    visibility?: string | null
    tags?: string[]
    versions: DataExplorerVersion[]
    selectedVersionTag?: string
    owner?: string
    datasetHref?: string
    previewLocked?: boolean
    previewLockedTitle?: string
    previewLockedDescription?: string
    previewLockedCtaLabel?: string
    previewLockedCtaHref?: string
  }>(),
  {
    summary: null,
    description: null,
    license: '—',
    domain: '—',
    visibility: '—',
    tags: () => [],
    selectedVersionTag: '',
    owner: '',
    datasetHref: '',
    previewLocked: false,
    previewLockedCtaHref: '',
  }
)

const previewLockedTitleText = computed(
  () => props.previewLockedTitle ?? t('Preview restricted')
)
const previewLockedDescriptionText = computed(
  () =>
    props.previewLockedDescription ??
    t('Join this competition to view the dataset preview and download the official files.')
)
const previewLockedCtaLabelText = computed(
  () => props.previewLockedCtaLabel ?? t('Join competition')
)

const emit = defineEmits<{
  'update:selectedVersionTag': [tag: string]
}>()

const localSelectedTag = ref(props.selectedVersionTag || props.versions[0]?.version_tag || '')

watch(
  () => props.selectedVersionTag,
  (tag) => {
    if (tag) localSelectedTag.value = tag
  }
)

watch(
  () => props.versions,
  (list) => {
    if (list.length === 0) {
      localSelectedTag.value = ''
      return
    }
    if (!list.some((version) => version.version_tag === localSelectedTag.value)) {
      localSelectedTag.value = list[0].version_tag
    }
  },
  { immediate: true }
)

const selectedVersion = computed<DataExplorerVersion | null>(
  () =>
    props.versions.find((version) => version.version_tag === localSelectedTag.value) ??
    props.versions[0] ??
    null
)

function selectVersion(version: DataExplorerVersion) {
  localSelectedTag.value = version.version_tag
  emit('update:selectedVersionTag', version.version_tag)
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return '—'
  if (bytes < 1024) return `${formatNumber(bytes)} B`
  if (bytes < 1024 * 1024) {
    return `${formatNumber(bytes / 1024, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} KB`
  }
  return `${formatNumber(bytes / (1024 * 1024), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MB`
}

function extensionOf(fileName: string): string {
  const index = fileName.lastIndexOf('.')
  return index >= 0 ? fileName.slice(index + 1).toLowerCase() : ''
}

function fileType(version: DataExplorerVersion | null): string {
  if (!version) return '—'
  const ext = extensionOf(version.file_name)
  if (ext) return ext
  return typeof version.schema?.format === 'string' ? version.schema.format.toLowerCase() : '—'
}

const isQasm = computed(() => fileType(selectedVersion.value) === 'qasm')

const columns = computed<string[]>(() => {
  const raw = selectedVersion.value?.schema?.columns
  if (!Array.isArray(raw)) return []
  return raw.filter((column): column is string => typeof column === 'string' && column.trim().length > 0)
})

function normalizeRow(row: Record<string, unknown>, rowColumns: string[]): PreviewRow {
  const normalized: PreviewRow = {}
  for (const column of rowColumns) {
    const value = row[column]
    normalized[column] =
      value === null || value === undefined
        ? ''
        : typeof value === 'object'
          ? JSON.stringify(value)
          : String(value)
  }
  return normalized
}

const previewRows = computed<PreviewRow[]>(() => {
  const schema = selectedVersion.value?.schema
  if (!schema) return []
  const keys = ['preview_rows', 'previewRows', 'sample_rows', 'sampleRows', 'rows', 'preview', 'sample']
  for (const key of keys) {
    const raw = schema[key]
    if (!Array.isArray(raw)) continue
    const objects = raw.filter(
      (entry): entry is Record<string, unknown> =>
        entry !== null && typeof entry === 'object' && !Array.isArray(entry)
    )
    if (objects.length === 0) continue
    const rowColumns =
      columns.value.length > 0
        ? columns.value
        : Array.from(new Set(objects.flatMap((entry) => Object.keys(entry))))
    return objects.map((entry) => normalizeRow(entry, rowColumns))
  }
  return []
})

const previewColumns = computed<string[]>(() => {
  if (columns.value.length > 0) return columns.value
  const firstRow = previewRows.value[0]
  return firstRow ? Object.keys(firstRow) : []
})

const previewCode = computed<string>(() => {
  const schema = selectedVersion.value?.schema
  if (!schema) return ''
  const keys = ['code', 'preview_code', 'previewCode', 'preview', 'sample']
  for (const key of keys) {
    const raw = schema[key]
    if (typeof raw === 'string' && raw.trim().length > 0) return raw
  }
  return ''
})

const rowCountValue = computed<number | null>(() => {
  if (previewRows.value.length > 0) return previewRows.value.length
  const count = selectedVersion.value?.row_count
  return typeof count === 'number' ? count : null
})

const rowCountLabel = computed(() =>
  rowCountValue.value === null ? '—' : formatNumber(rowCountValue.value)
)

const columnCountLabel = computed(() => formatNumber(previewColumns.value.length))

const fileCountLabel = computed(() => {
  const count = props.versions.length
  return `${formatNumber(count)} ${count === 1 ? t('file') : t('files')}`
})

const totalSize = computed<number | null>(() => {
  const sizes = props.versions
    .map((version) => version.size_bytes ?? 0)
    .filter((size) => size > 0)
  if (sizes.length > 0) return sizes.reduce((sum, size) => sum + size, 0)
  return selectedVersion.value?.size_bytes ?? null
})

const selectedDownloadUrl = computed(() => {
  const url = selectedVersion.value?.download_url
  if (!url) return ''
  if (!props.owner) return url
  const separator = url.includes('?') ? '&' : '?'
  return `${url}${separator}owner=${encodeURIComponent(props.owner)}`
})

const isEmptyPreview = computed(
  () => previewRows.value.length === 0 && !previewCode.value
)

const emptyTitle = computed(() => {
  if (isQasm.value) return t('QASM circuit artifact')
  if (previewColumns.value.length > 0) return t('Preview rows not embedded')
  return t('No preview rows available')
})

const emptyLineOne = computed(() => {
  if (isQasm.value) return t('This QASM artifact does not include tabular preview rows.')
  if (previewColumns.value.length > 0) {
    return t('Schema columns ({columns}) are available, but no inline sample rows are embedded.', {
      columns: previewColumns.value.join(', '),
    })
  }
  return t('This version publishes file metadata without inline preview rows.')
})

const emptyLineTwo = computed(() => {
  if (isQasm.value) return t('Download the file to inspect circuit declarations and gate operations.')
  return t('Download the file to inspect all rows and the complete artifact.')
})

const explorerOpen = ref(true)
const isFullscreenOpen = ref(false)
const copiedSha = ref(false)

watch(selectedVersion, () => {
  copiedSha.value = false
})

async function copySha256() {
  const hash = selectedVersion.value?.sha256
  if (!hash) return
  try {
    await navigator.clipboard.writeText(hash)
    copiedSha.value = true
    setTimeout(() => {
      copiedSha.value = false
    }, 1800)
  } catch {
    copiedSha.value = false
  }
}
</script>

<template>
  <div class="w-full">
    <section>
      <div class="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div class="min-w-0 lg:col-span-9">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <h2 class="mb-4 text-[20px] font-semibold text-primary">{{ t('Dataset Description') }}</h2>
            <RouterLink
              v-if="datasetHref"
              :to="datasetHref"
              class="mb-4 inline-flex h-7 items-center gap-1.5 text-xs font-medium text-accent no-underline transition-colors hover:underline"
            >
              <span>{{ t('Open Dataset') }}</span>
              <ExternalLink class="h-3.5 w-3.5" />
            </RouterLink>
          </div>
          <div v-if="description && description.trim()">
            <MarkdownRenderer :content="description" />
          </div>
          <p
            v-else-if="summary && summary.trim()"
            class="m-0 max-w-3xl text-sm leading-relaxed text-secondary"
          >
            {{ summary }}
          </p>
          <p v-else class="m-0 text-sm italic text-muted">{{ t('No description provided yet') }}</p>
          <div v-if="tags.length > 0" class="mt-5 flex flex-wrap items-center gap-2">
            <Badge
              v-for="tag in tags"
              :key="tag"
              :variant="getTagVariant(tag)"
              :tag="tag"
              size="sm"
            >
              {{ tag }}
            </Badge>
          </div>
        </div>

        <aside class="space-y-4 lg:col-span-3">
          <div>
            <div class="text-xs font-semibold text-primary">{{ t('Files') }}</div>
            <div class="mt-0.5 text-xs text-secondary">{{ fileCountLabel }}</div>
          </div>
          <div>
            <div class="text-xs font-semibold text-primary">{{ t('Size') }}</div>
            <div class="mt-0.5 text-xs text-secondary tabular-nums">
              {{ formatBytes(selectedVersion?.size_bytes ?? null) }}
            </div>
          </div>
          <div>
            <div class="text-xs font-semibold text-primary">{{ t('Type') }}</div>
            <div class="mt-0.5 text-xs text-secondary">{{ fileType(selectedVersion) }}</div>
          </div>
          <div>
            <div class="text-xs font-semibold text-primary">{{ t('License') }}</div>
            <div class="mt-0.5 text-xs text-secondary underline underline-offset-2">
              {{ license || '—' }}
            </div>
          </div>
        </aside>
      </div>
    </section>

    <section class="mt-8 border-t border-subtle pt-8">
      <div class="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div class="min-w-0" :class="explorerOpen ? 'lg:col-span-9' : 'lg:col-span-12'">
          <div class="overflow-hidden rounded-xl border border-subtle bg-[color-mix(in_srgb,var(--sqa-surface)_40%,transparent)]">
            <div class="flex items-center justify-between gap-3 border-b border-subtle px-4 py-3">
              <div class="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-1">
                <span class="truncate text-sm font-semibold text-primary">
                  {{ selectedVersion?.file_name || '—' }}
                </span>
                <span class="text-xs text-muted">
                  {{ t('({rows} rows, {columns} columns)', { rows: rowCountLabel, columns: columnCountLabel }) }}
                </span>
              </div>
              <div class="flex shrink-0 items-center gap-1.5">
                <a
                  v-if="selectedDownloadUrl"
                  :href="selectedDownloadUrl"
                  download
                  class="inline-flex h-10 w-10 items-center justify-center rounded-full border border-subtle bg-page text-secondary no-underline transition-colors hover:bg-surface-hover hover:text-primary"
                  :title="t('Download')"
                  :aria-label="t('Download')"
                >
                  <Download class="h-4 w-4" />
                </a>
                <button
                  type="button"
                  class="inline-flex h-10 w-10 items-center justify-center rounded-full border border-subtle bg-page text-secondary transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer"
                  :title="t('Fullscreen')"
                  :aria-label="t('Fullscreen')"
                  @click="isFullscreenOpen = true"
                >
                  <Maximize2 class="h-4 w-4" />
                </button>
                <button
                  type="button"
                  class="inline-flex h-10 w-10 items-center justify-center rounded-full border border-subtle bg-page text-secondary transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer"
                  :title="t('Toggle Explorer')"
                  :aria-label="t('Toggle Explorer')"
                  :aria-pressed="explorerOpen"
                  @click="explorerOpen = !explorerOpen"
                >
                  <PanelRightClose v-if="explorerOpen" class="h-4 w-4" />
                  <PanelRightOpen v-else class="h-4 w-4" />
                </button>
              </div>
            </div>

            <div class="min-h-[280px] p-4">
              <div
                v-if="previewLocked"
                class="flex min-h-[248px] flex-col items-center justify-center px-4 text-center"
              >
                <svg
                  viewBox="0 0 64 64"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.25"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  class="h-14 w-14 text-muted"
                  aria-hidden="true"
                >
                  <rect x="12" y="18" width="40" height="32" rx="4" />
                  <path d="M24 18v-4a8 8 0 0 1 16 0v4" />
                  <path d="M32 31v6" />
                  <circle cx="32" cy="29" r="1" />
                </svg>
                <p class="m-0 mt-4 text-sm font-medium text-primary">{{ previewLockedTitleText }}</p>
                <p class="m-0 mt-1 max-w-md text-xs leading-relaxed text-muted">
                  {{ previewLockedDescriptionText }}
                </p>
                <a
                  v-if="previewLockedCtaHref"
                  :href="previewLockedCtaHref"
                  class="mt-4 inline-flex h-9 items-center justify-center gap-2 rounded-full bg-accent px-5 text-xs font-medium text-white no-underline transition-colors hover:bg-accent-hover"
                >
                  {{ previewLockedCtaLabelText }}
                </a>
                <span
                  v-else
                  class="mt-4 inline-flex h-9 items-center justify-center gap-2 rounded-full bg-surface-card px-5 text-xs font-medium text-secondary"
                >
                  {{ previewLockedCtaLabelText }}
                </span>
              </div>

              <template v-else>
                <div
                  v-if="previewColumns.length > 0 && previewRows.length === 0"
                  class="mb-3 flex flex-wrap items-center gap-1.5"
                >
                  <span class="text-[11px] font-medium uppercase tracking-wide text-muted">{{ t('Schema') }}</span>
                  <span
                    v-for="column in previewColumns"
                    :key="column"
                    class="rounded-full bg-page px-2.5 py-0.5 font-mono text-[11px] text-secondary"
                  >
                    {{ column }}
                  </span>
                </div>

                <div v-if="previewRows.length > 0" class="overflow-x-auto">
                  <table class="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr class="border-b border-subtle text-muted">
                        <th
                          v-for="column in previewColumns"
                          :key="column"
                          class="whitespace-nowrap px-3 py-2 font-mono font-medium"
                        >
                          {{ column }}
                        </th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-subtle">
                      <tr
                        v-for="(row, rowIndex) in previewRows"
                        :key="rowIndex"
                        class="transition-colors hover:bg-surface-hover/60"
                      >
                        <td
                          v-for="column in previewColumns"
                          :key="column"
                          class="whitespace-nowrap px-3 py-2 font-mono text-secondary"
                        >
                          {{ row[column] }}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <pre
                  v-else-if="previewCode"
                  class="m-0 max-h-[360px] overflow-auto rounded-md bg-page p-3 font-mono text-xs leading-relaxed text-secondary"
                >{{ previewCode }}</pre>

                <div
                  v-else-if="isEmptyPreview"
                  class="flex min-h-[248px] flex-col items-center justify-center px-4 text-center"
                >
                  <svg
                    viewBox="0 0 64 64"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.25"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="h-14 w-14 text-muted"
                    aria-hidden="true"
                  >
                    <rect x="10" y="14" width="44" height="36" rx="4" />
                    <path d="M10 24h44M26 14v36M10 34h44M10 44h44" />
                    <path d="M32 50h14" />
                  </svg>
                  <p class="m-0 mt-4 text-sm font-medium text-primary">{{ emptyTitle }}</p>
                  <p class="m-0 mt-1 max-w-md text-xs leading-relaxed text-muted">{{ emptyLineOne }}</p>
                  <p class="m-0 mt-0.5 max-w-md text-xs leading-relaxed text-muted">{{ emptyLineTwo }}</p>
                  <a
                    v-if="selectedDownloadUrl"
                    :href="selectedDownloadUrl"
                    download
                    class="mt-4 inline-flex h-9 items-center justify-center gap-2 rounded-full bg-accent px-5 text-xs font-medium text-white no-underline transition-colors hover:bg-accent-hover"
                  >
                    <Download class="h-3.5 w-3.5" />
                    {{ t('Download file') }}
                  </a>
                  <span
                    v-else
                    class="mt-4 inline-flex h-9 items-center justify-center gap-2 rounded-full bg-surface-card px-5 text-xs font-medium text-muted"
                  >
                    {{ t('Preview unavailable') }}
                  </span>
                </div>
              </template>
            </div>
          </div>
        </div>

        <aside
          v-if="explorerOpen"
          class="flex flex-col justify-between space-y-6 lg:col-span-3"
        >
          <div class="space-y-4">
            <div class="flex items-baseline justify-between gap-2">
              <h3 class="m-0 text-sm font-semibold text-primary">{{ t('Data Explorer') }}</h3>
              <span class="text-xs text-muted tabular-nums">{{ formatBytes(totalSize) }}</span>
            </div>

            <div class="space-y-1">
              <div v-for="version in versions" :key="version.version_tag">
                <button
                  type="button"
                  class="flex w-full items-center gap-2 rounded-sm border-0 bg-transparent px-2 py-1.5 text-left text-xs transition-colors hover:bg-surface-hover cursor-pointer"
                  :class="
                    version.version_tag === selectedVersion?.version_tag
                      ? 'bg-surface-hover text-primary'
                      : 'text-secondary hover:text-primary'
                  "
                  @click="selectVersion(version)"
                >
                  <ChevronRight
                    class="h-3.5 w-3.5 shrink-0 transition-transform"
                    :class="version.version_tag === selectedVersion?.version_tag ? 'rotate-90' : ''"
                  />
                  <span class="truncate font-mono font-medium">{{ version.version_tag }}</span>
                  <span class="ml-auto shrink-0 text-[11px] text-muted tabular-nums">
                    {{ formatBytes(version.size_bytes) }}
                  </span>
                </button>
                <button
                  v-if="version.version_tag === selectedVersion?.version_tag"
                  type="button"
                  class="flex w-full items-center gap-1.5 rounded-sm border-0 bg-transparent py-1 pl-8 pr-2 text-left text-xs text-secondary transition-colors hover:text-primary cursor-pointer"
                  @click="selectVersion(version)"
                >
                  <FileSpreadsheet
                    v-if="fileType(version) !== 'qasm'"
                    class="h-3.5 w-3.5 shrink-0 text-accent"
                  />
                  <FileCode2 v-else class="h-3.5 w-3.5 shrink-0 text-accent" />
                  <span class="truncate font-mono">{{ version.file_name }}</span>
                </button>
              </div>
            </div>
          </div>

          <div class="space-y-4">
            <div>
              <h3 class="mb-2 text-xs font-semibold text-primary">{{ t('Summary') }}</h3>
              <div class="space-y-1.5">
                <div class="flex items-center justify-between gap-2 text-xs">
                  <span class="inline-flex items-center gap-1.5 text-muted">
                    <Files class="h-3.5 w-3.5" />
                    {{ t('Files') }}
                  </span>
                  <span class="font-medium text-secondary tabular-nums">{{ versions.length }}</span>
                </div>
                <div class="flex items-center justify-between gap-2 text-xs">
                  <span class="inline-flex items-center gap-1.5 text-muted">
                    <Columns3 class="h-3.5 w-3.5" />
                    {{ t('Columns') }}
                  </span>
                  <span class="font-medium text-secondary tabular-nums">{{ columnCountLabel }}</span>
                </div>
                <div class="flex items-center justify-between gap-2 text-xs">
                  <span class="inline-flex items-center gap-1.5 text-muted">
                    <Rows3 class="h-3.5 w-3.5" />
                    {{ t('Rows') }}
                  </span>
                  <span class="font-medium text-secondary tabular-nums">{{ rowCountLabel }}</span>
                </div>
              </div>
            </div>

            <a
              v-if="selectedDownloadUrl"
              :href="selectedDownloadUrl"
              download
              class="inline-flex h-9 w-full items-center justify-center gap-2 rounded-full bg-accent px-4 text-xs font-medium text-white no-underline transition-colors hover:bg-accent-hover"
            >
              <Download class="h-3.5 w-3.5" />
              {{ t('Download All') }}
            </a>
            <span
              v-else
              class="inline-flex h-9 w-full items-center justify-center gap-2 rounded-full bg-surface-card px-4 text-xs font-medium text-muted"
            >
              <Download class="h-3.5 w-3.5" />
              {{ t('Download All') }}
            </span>
          </div>
        </aside>
      </div>
    </section>

    <section class="mt-10">
      <h2 class="flex items-center gap-2 border-b border-subtle pb-3 text-[18px] font-semibold text-primary">
        <FileText class="h-4 w-4 text-accent" />
        {{ t('Metadata') }}
      </h2>
      <dl class="m-0">
        <div class="grid grid-cols-1 gap-1 border-b border-subtle py-4 sm:grid-cols-[220px_minmax(0,1fr)] sm:gap-4">
          <dt class="text-xs font-semibold text-primary">{{ t('License') }}</dt>
          <dd class="m-0 text-sm text-secondary">{{ license || '—' }}</dd>
        </div>
        <div class="grid grid-cols-1 gap-1 border-b border-subtle py-4 sm:grid-cols-[220px_minmax(0,1fr)] sm:gap-4">
          <dt class="text-xs font-semibold text-primary">{{ t('Domain / Visibility') }}</dt>
          <dd class="m-0 text-sm text-secondary">
            <span class="inline-flex flex-wrap items-center gap-2">
              <span>{{ domain || '—' }}</span>
              <span class="text-muted">·</span>
              <span class="inline-flex items-center gap-1.5">
                <Lock v-if="visibility === 'private'" class="h-3.5 w-3.5 text-muted" />
                {{ visibility || '—' }}
              </span>
            </span>
          </dd>
        </div>
        <div class="grid grid-cols-1 gap-1 py-4 sm:grid-cols-[220px_minmax(0,1fr)] sm:gap-4">
          <dt class="text-xs font-semibold text-primary">{{ t('SHA-256 Checksum') }}</dt>
          <dd class="m-0 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <span class="break-all font-mono text-xs text-secondary">
              {{ selectedVersion?.sha256 || '—' }}
            </span>
            <button
              v-if="selectedVersion?.sha256"
              type="button"
              class="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-subtle bg-page px-3.5 text-xs font-medium text-secondary transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer"
              @click="copySha256"
            >
              <Check v-if="copiedSha" class="h-3.5 w-3.5 text-success" />
              <Copy v-else class="h-3.5 w-3.5" />
              {{ copiedSha ? t('Copied') : t('Copy') }}
            </button>
          </dd>
        </div>
      </dl>
    </section>

    <Modal
      v-model:open="isFullscreenOpen"
      :title="selectedVersion?.file_name || t('Data Preview')"
      size="xl"
    >
      <div class="min-h-[420px]">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
            <span class="text-sm font-semibold text-primary">{{ selectedVersion?.file_name || '—' }}</span>
            <span class="text-xs text-muted">
              {{ t('({rows} rows, {columns} columns)', { rows: rowCountLabel, columns: columnCountLabel }) }}
            </span>
          </div>
          <a
            v-if="selectedDownloadUrl"
            :href="selectedDownloadUrl"
            download
            class="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-medium text-white no-underline transition-colors hover:bg-accent-hover"
          >
            <Download class="h-3.5 w-3.5" />
            {{ t('Download') }}
          </a>
        </div>

        <div class="min-h-[360px] rounded-lg border border-subtle bg-page p-4">
          <div v-if="previewRows.length > 0" class="overflow-auto">
            <table class="w-full border-collapse text-left text-xs">
              <thead>
                <tr class="border-b border-subtle text-muted">
                  <th
                    v-for="column in previewColumns"
                    :key="column"
                    class="whitespace-nowrap px-3 py-2 font-mono font-medium"
                  >
                    {{ column }}
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-subtle">
                <tr
                  v-for="(row, rowIndex) in previewRows"
                  :key="rowIndex"
                  class="transition-colors hover:bg-surface-hover/60"
                >
                  <td
                    v-for="column in previewColumns"
                    :key="column"
                    class="whitespace-nowrap px-3 py-2 font-mono text-secondary"
                  >
                    {{ row[column] }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <pre
            v-else-if="previewCode"
            class="m-0 overflow-auto font-mono text-xs leading-relaxed text-secondary"
          >{{ previewCode }}</pre>
          <div
            v-else
            class="flex min-h-[328px] flex-col items-center justify-center px-4 text-center"
          >
            <svg
              viewBox="0 0 64 64"
              fill="none"
              stroke="currentColor"
              stroke-width="1.25"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="h-14 w-14 text-muted"
              aria-hidden="true"
            >
              <rect x="10" y="14" width="44" height="36" rx="4" />
              <path d="M10 24h44M26 14v36M10 34h44M10 44h44" />
              <path d="M32 50h14" />
            </svg>
            <p class="m-0 mt-4 text-sm font-medium text-primary">{{ emptyTitle }}</p>
            <p class="m-0 mt-1 max-w-md text-xs leading-relaxed text-muted">{{ emptyLineOne }}</p>
            <p class="m-0 mt-0.5 max-w-md text-xs leading-relaxed text-muted">{{ emptyLineTwo }}</p>
            <a
              v-if="selectedDownloadUrl"
              :href="selectedDownloadUrl"
              download
              class="mt-4 inline-flex h-9 items-center justify-center gap-2 rounded-full bg-accent px-5 text-xs font-medium text-white no-underline transition-colors hover:bg-accent-hover"
            >
              <Download class="h-3.5 w-3.5" />
              {{ t('Download file') }}
            </a>
          </div>
        </div>
      </div>
    </Modal>
  </div>
</template>

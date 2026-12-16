<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  Lock,
  Sparkles,
  Upload,
  User as UserIcon,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useDatasetDetailQuery,
  usePublishDatasetVersionMutation,
  type DatasetVersion,
} from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import DiscussionPanel from '@/components/DiscussionPanel.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { t } from '@/composables/useLocale'

const SEMVER_TAG_REGEX =
  /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/
const MAX_ARTIFACT_BYTES = 50 * 1024 * 1024
const ALLOWED_EXTENSIONS = new Set(['csv', 'tsv', 'json', 'jsonl', 'qasm', 'parquet', 'txt', 'xlsx'])

const route = useRoute()
const slug = computed(() => String(route.params.slug ?? ''))
const ownerQuery = computed(() => {
  const raw = route.query.owner
  return typeof raw === 'string' && raw.trim() ? raw.trim() : undefined
})

const { data: currentUser } = useAuthUserQuery()
const { data, isPending, isError, error, refetch } = useDatasetDetailQuery(slug, ownerQuery)

const dataset = computed(() => data.value?.dataset ?? null)

function parseSemver(tag: string) {
  const match = tag.match(
    /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/
  )
  if (!match) return null
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  }
}

function compareSemverDesc(a: DatasetVersion, b: DatasetVersion): number {
  const pa = parseSemver(a.version_tag)
  const pb = parseSemver(b.version_tag)
  if (!pa || !pb) return b.id - a.id
  if (pb.major !== pa.major) return pb.major - pa.major
  if (pb.minor !== pa.minor) return pb.minor - pa.minor
  if (pb.patch !== pa.patch) return pb.patch - pa.patch
  if (pa.prerelease.length === 0 && pb.prerelease.length > 0) return -1
  if (pa.prerelease.length > 0 && pb.prerelease.length === 0) return 1
  return b.id - a.id
}

const versions = computed<DatasetVersion[]>(() => {
  const list = [...(data.value?.versions ?? [])]
  return list.sort(compareSemverDesc)
})

const selectedTag = ref('')

watch(
  [versions, dataset],
  ([list, ds]) => {
    if (list.length === 0) {
      selectedTag.value = ''
      return
    }
    if (selectedTag.value && list.some((v) => v.version_tag === selectedTag.value)) return
    if (ds?.latest_version && list.some((v) => v.version_tag === ds.latest_version)) {
      selectedTag.value = ds.latest_version
      return
    }
    selectedTag.value = list[0].version_tag
  },
  { immediate: true }
)

const selectedVersion = computed<DatasetVersion | null>(
  () => versions.value.find((v) => v.version_tag === selectedTag.value) ?? versions.value[0] ?? null
)

const selectedDownloadUrl = computed(() => {
  if (!selectedVersion.value) return '#'
  const base = selectedVersion.value.download_url
  const ownerId = ownerQuery.value || dataset.value?.owner.id
  if (!ownerId) return base
  const sep = base.includes('?') ? '&' : '?'
  return `${base}${sep}owner=${encodeURIComponent(ownerId)}`
})

const canPublish = computed(() => {
  if (!currentUser.value || !dataset.value) return false
  return currentUser.value.id === dataset.value.owner.id || currentUser.value.role === 'admin'
})

// Copy SHA-256
const copiedSha = ref(false)
async function copySha256(hash: string) {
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

// Publish Version Form
const publishMutation = usePublishDatasetVersionMutation()
const versionTagInput = ref('')
const changelogInput = ref('')
const selectedFile = ref<File | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const publishError = ref('')
const publishSuccess = ref('')

const versionTagError = computed(() => {
  const raw = versionTagInput.value.trim()
  if (!raw) return ''
  if (!SEMVER_TAG_REGEX.test(raw)) {
    return 'Version tag must follow strict semver (e.g. v1.0.0 or v1.2.0-rc.1).'
  }
  return ''
})

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  publishError.value = ''
  selectedFile.value = null
  if (!file) return

  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    publishError.value =
      'Unsupported file extension. Allowed: .csv, .tsv, .json, .jsonl, .qasm, .parquet, .txt, .xlsx'
    return
  }
  if (file.size <= 0 || file.size > MAX_ARTIFACT_BYTES) {
    publishError.value = 'Artifact must be between 1 byte and 50 MB.'
    return
  }
  selectedFile.value = file
}

async function handlePublishVersion() {
  publishError.value = ''
  publishSuccess.value = ''

  const tag = versionTagInput.value.trim()
  if (!tag || !SEMVER_TAG_REGEX.test(tag)) {
    publishError.value = 'A valid semver version tag (e.g. v1.0.0) is required.'
    return
  }
  if (!selectedFile.value) {
    publishError.value = 'Please select a dataset artifact file to upload.'
    return
  }

  try {
    const published = await publishMutation.mutateAsync({
      slug: slug.value,
      owner: ownerQuery.value || dataset.value?.owner.id,
      version_tag: tag,
      changelog: changelogInput.value.trim() || undefined,
      file: selectedFile.value,
    })
    selectedTag.value = published.version_tag
    versionTagInput.value = ''
    changelogInput.value = ''
    selectedFile.value = null
    if (fileInputRef.value) fileInputRef.value.value = ''
    publishSuccess.value = `Published ${published.version_tag} (${published.file_name}).`
  } catch (err) {
    const e = err as Error & { code?: string; status?: number }
    if (e.code === 'dataset_version_exists' || e.status === 409) {
      publishError.value = e.message || 'This version tag already exists.'
    } else {
      publishError.value = e.message || 'Failed to publish dataset version.'
    }
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}
</script>

<template>
  <div class="w-full max-w-[1920px] mx-auto space-y-6 select-none">
    <!-- Top Back Bar -->
    <div class="flex items-center justify-between gap-4">
      <router-link
        to="/datasets"
        class="inline-flex items-center gap-2 rounded-full bg-[#0a3a4f] px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider text-white no-underline transition hover:bg-[#0e4a63]"
      >
        <ArrowLeft class="h-4 w-4" />
        {{ t('Back to Datasets') }}
      </router-link>
    </div>

    <!-- Loading -->
    <div v-if="isPending" class="space-y-4">
      <div class="rounded-[30px] bg-[#0a3a4f] p-6 space-y-3">
        <Skeleton height="28px" width="45%" />
        <Skeleton height="16px" width="75%" />
        <Skeleton height="16px" width="35%" />
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Skeleton height="260px" />
        <Skeleton height="260px" class="lg:col-span-2" />
      </div>
    </div>

    <!-- Error -->
    <Alert v-else-if="isError || !dataset" variant="danger" :title="t('Unable to load dataset')">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <span>{{ error instanceof Error ? error.message : 'Dataset not found.' }}</span>
        <button
          type="button"
          @click="() => refetch()"
          class="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white hover:bg-white/25 transition cursor-pointer"
        >
          {{ t('Retry') }}
        </button>
      </div>
    </Alert>

    <!-- Dataset Content -->
    <template v-else>
      <!-- Header Metadata Card -->
      <Card>
        <div class="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div class="space-y-3 min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <Badge v-if="dataset.featured" variant="warning" dot>
                <Sparkles class="h-3 w-3" />
                {{ t('Featured') }}
              </Badge>
              <Badge :variant="dataset.latest_version ? 'success' : 'neutral'" dot>
                {{ dataset.latest_version ?? t('Unpublished') }}
              </Badge>
              <Badge :variant="dataset.visibility === 'private' ? 'danger' : 'primary'" dot>
                <Lock v-if="dataset.visibility === 'private'" class="h-3 w-3" />
                {{ dataset.visibility }}
              </Badge>
              <Badge variant="neutral">{{ dataset.domain }}</Badge>
              <Badge variant="wire">{{ dataset.license }}</Badge>
            </div>

            <div>
              <h1 class="text-2xl sm:text-4xl font-black text-white tracking-tight m-0 uppercase">
                {{ dataset.title }}
              </h1>
              <p class="mt-1 text-xs font-mono text-cyan-300/80 m-0">
                /{{ dataset.slug }}
              </p>
            </div>

            <p v-if="dataset.summary" class="text-sm text-sky-100/90 leading-relaxed m-0">
              {{ dataset.summary }}
            </p>
            <p v-if="dataset.description" class="text-xs text-slate-300/90 leading-relaxed whitespace-pre-line m-0">
              {{ dataset.description }}
            </p>
          </div>

          <!-- Owner & Stats Box -->
          <div class="w-full lg:w-80 flex-shrink-0 rounded-2xl bg-[#080f1b]/65 p-4 border border-white/[0.08] space-y-4">
            <div class="flex items-center gap-3">
              <div class="h-11 w-11 rounded-full bg-[#0a3a4f] overflow-hidden flex items-center justify-center flex-shrink-0">
                <img
                  v-if="dataset.owner.avatar_url"
                  :src="dataset.owner.avatar_url"
                  alt=""
                  class="h-full w-full object-cover"
                />
                <UserIcon v-else class="h-5 w-5 text-cyan-300" />
              </div>
              <div class="min-w-0">
                <RouterLink
                  :to="`/researchers/${encodeURIComponent(dataset.owner.id)}`"
                  class="block text-sm font-bold text-cyan-200 hover:underline truncate m-0"
                >
                  {{ dataset.owner.display_name || 'Researcher' }}
                </RouterLink>
                <p class="text-xs font-mono text-slate-400 truncate m-0">
                  {{ dataset.owner.organization || dataset.owner.id }}
                </p>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.08] text-xs font-mono">
              <div>
                <div class="text-slate-400 uppercase text-[10px]">{{ t('Downloads') }}</div>
                <div class="text-white font-bold text-base">{{ dataset.download_count }}</div>
              </div>
              <div>
                <div class="text-slate-400 uppercase text-[10px]">{{ t('Versions') }}</div>
                <div class="text-white font-bold text-base">{{ versions.length }}</div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      <!-- Version Explorer + Publish Panel -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <!-- Left: Version History List -->
        <Card :title="t('Versions')" :subtitle="t('Sorted by semantic version')">
          <EmptyState v-if="versions.length === 0" :title="t('No versions published yet')" />
          <div v-else class="space-y-2">
            <button
              v-for="v in versions"
              :key="v.id"
              type="button"
              @click="selectedTag = v.version_tag"
              class="w-full text-left rounded-2xl p-3.5 transition border cursor-pointer"
              :class="
                selectedVersion?.version_tag === v.version_tag
                  ? 'bg-white/15 border-cyan-300/60 text-white'
                  : 'bg-[#080f1b]/45 border-white/[0.06] text-slate-300 hover:bg-[#080f1b]/70'
              "
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-mono text-sm font-bold text-white">{{ v.version_tag }}</span>
                <Badge v-if="v.version_tag === dataset.latest_version" variant="success" size="sm">
                  {{ t('Latest') }}
                </Badge>
              </div>
              <div class="mt-1 flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span class="truncate max-w-[60%]">{{ v.file_name }}</span>
                <span>{{ formatBytes(v.size_bytes) }}</span>
              </div>
            </button>
          </div>
        </Card>

        <!-- Right: Selected Version Inspector & Publish Form -->
        <div class="lg:col-span-2 space-y-6">
          <Card v-if="selectedVersion" :title="`${t('Artifact')} · ${selectedVersion.version_tag}`">
            <template #header-right>
              <a
                :href="selectedDownloadUrl"
                download
                class="inline-flex h-9 items-center gap-2 rounded-full bg-[#ff4c2b] px-4 font-mono text-xs font-bold uppercase tracking-[0.08em] text-white no-underline transition hover:bg-[#e84324]"
              >
                <Download class="h-4 w-4" />
                {{ t('Download') }}
              </a>
            </template>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
              <div class="rounded-2xl bg-[#080f1b]/55 p-3 border border-white/[0.06]">
                <div class="text-slate-400 text-[10px] uppercase">{{ t('File Name') }}</div>
                <div class="text-white font-semibold mt-1 truncate">{{ selectedVersion.file_name }}</div>
              </div>
              <div class="rounded-2xl bg-[#080f1b]/55 p-3 border border-white/[0.06]">
                <div class="text-slate-400 text-[10px] uppercase">{{ t('Size / Rows') }}</div>
                <div class="text-white font-semibold mt-1">
                  {{ formatBytes(selectedVersion.size_bytes) }}
                  <span v-if="selectedVersion.row_count !== null" class="text-cyan-300">
                    · {{ selectedVersion.row_count.toLocaleString() }} rows
                  </span>
                </div>
              </div>
              <div class="rounded-2xl bg-[#080f1b]/55 p-3 border border-white/[0.06]">
                <div class="text-slate-400 text-[10px] uppercase">{{ t('Published') }}</div>
                <div class="text-white font-semibold mt-1">{{ formatDate(selectedVersion.created_at) }}</div>
              </div>
            </div>

            <!-- SHA-256 Checksum -->
            <div class="rounded-2xl bg-[#080f1b]/55 p-3.5 border border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="text-[10px] font-mono uppercase text-slate-400">SHA-256</div>
                <div class="text-xs font-mono text-cyan-200 break-all mt-0.5 select-text">
                  {{ selectedVersion.sha256 }}
                </div>
              </div>
              <button
                type="button"
                @click="copySha256(selectedVersion.sha256)"
                class="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-mono text-white hover:bg-white/20 transition flex-shrink-0 cursor-pointer"
              >
                <Check v-if="copiedSha" class="h-3.5 w-3.5 text-emerald-400" />
                <Copy v-else class="h-3.5 w-3.5" />
                {{ copiedSha ? t('Copied') : t('Copy') }}
              </button>
            </div>

            <!-- Changelog -->
            <div v-if="selectedVersion.changelog" class="rounded-2xl bg-[#080f1b]/45 p-3.5 border border-white/[0.06]">
              <div class="text-[10px] font-mono uppercase text-slate-400 mb-1">{{ t('Changelog') }}</div>
              <p class="text-xs text-slate-200 whitespace-pre-line m-0">{{ selectedVersion.changelog }}</p>
            </div>

            <!-- Schema Preview -->
            <div v-if="selectedVersion.schema" class="rounded-2xl bg-[#080f1b]/55 p-4 border border-white/[0.06] space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 text-xs font-mono uppercase text-slate-300 font-bold">
                  <FileSpreadsheet v-if="selectedVersion.schema.format !== 'qasm'" class="h-4 w-4 text-cyan-300" />
                  <FileCode2 v-else class="h-4 w-4 text-cyan-300" />
                  {{ t('Schema Preview') }}
                </div>
                <Badge v-if="selectedVersion.schema.format" variant="primary">
                  {{ selectedVersion.schema.format }}
                </Badge>
              </div>

              <div
                v-if="Array.isArray(selectedVersion.schema.columns) && selectedVersion.schema.columns.length > 0"
                class="flex flex-wrap gap-1.5 pt-1"
              >
                <span
                  v-for="col in selectedVersion.schema.columns"
                  :key="col"
                  class="rounded-lg bg-[#0a3a4f] px-2.5 py-1 font-mono text-xs text-cyan-100 border border-white/[0.08]"
                >
                  {{ col }}
                </span>
              </div>
              <p v-else class="text-xs text-slate-400 m-0">
                {{ t('Format detected; no tabular columns present.') }}
              </p>
            </div>
          </Card>

          <!-- Owner / Admin: Publish New Version -->
          <Card
            v-if="canPublish"
            :title="t('Publish New Version')"
            :subtitle="t('Immutable artifact upload with automatic SHA-256 & schema extraction')"
          >
            <Alert v-if="publishError" variant="danger">{{ publishError }}</Alert>
            <Alert v-if="publishSuccess" variant="success">{{ publishSuccess }}</Alert>

            <form @submit.prevent="handlePublishVersion" class="space-y-4">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label class="block text-xs font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                    {{ t('Version Tag') }} *
                  </label>
                  <input
                    v-model="versionTagInput"
                    type="text"
                    required
                    placeholder="v1.0.0"
                    class="h-10 w-full rounded-xl bg-[#080f1b]/70 px-3.5 text-sm font-mono text-white placeholder-white/40 border border-white/10 focus:border-cyan-400 focus:outline-none"
                  />
                  <p v-if="versionTagError" class="mt-1 text-xs text-rose-400">{{ versionTagError }}</p>
                  <p v-else class="mt-1 text-[11px] text-slate-400">
                    {{ t('Strict semver: vMAJOR.MINOR.PATCH (e.g. v1.0.0)') }}
                  </p>
                </div>

                <div>
                  <label class="block text-xs font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                    {{ t('Artifact File') }} *
                  </label>
                  <input
                    ref="fileInputRef"
                    type="file"
                    accept=".csv,.tsv,.json,.jsonl,.qasm,.parquet,.txt,.xlsx"
                    @change="onFileChange"
                    class="block w-full text-xs text-slate-300 file:mr-3 file:rounded-full file:border-0 file:bg-white/15 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-white/25 cursor-pointer"
                  />
                  <p class="mt-1 text-[11px] text-slate-400">
                    {{ t('Max 50 MB · .csv, .tsv, .json, .jsonl, .qasm, .parquet, .txt, .xlsx') }}
                  </p>
                </div>
              </div>

              <div>
                <label class="block text-xs font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                  {{ t('Changelog (optional)') }}
                </label>
                <textarea
                  v-model="changelogInput"
                  rows="2"
                  :placeholder="t('What changed in this release?')"
                  class="w-full rounded-xl bg-[#080f1b]/70 p-3 text-sm text-white placeholder-white/40 border border-white/10 focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div class="flex justify-end">
                <button
                  type="submit"
                  :disabled="publishMutation.isPending.value || Boolean(versionTagError)"
                  class="inline-flex h-10 items-center gap-2 rounded-full bg-[#ff4c2b] px-5 font-mono text-xs font-bold uppercase tracking-[0.08em] text-white transition hover:bg-[#e84324] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Upload class="h-4 w-4" />
                  {{ publishMutation.isPending.value ? t('Uploading...') : t('Publish Version') }}
                </button>
              </div>
            </form>
          </Card>
        </div>
      </div>

      <DiscussionPanel target-type="dataset" :target-id="dataset.id" />
    </template>
  </div>
</template>

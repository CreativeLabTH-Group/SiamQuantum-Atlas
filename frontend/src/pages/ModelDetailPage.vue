<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Lock,
  MoreHorizontal,
  Pencil,
  Trash2,
  Upload,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useDeleteModelMutation,
  useModelDetailQuery,
  useUpdateModelMutation,
  type ModelVersionItem,
} from '@/api/queries'
import DiscussionPanel from '@/components/DiscussionPanel.vue'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import DetailPageLayout from '@/components/ui/DetailPageLayout.vue'
import DetailSection from '@/components/ui/DetailSection.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Modal from '@/components/ui/Modal.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import TableOfContents, { type TocItem } from '@/components/ui/TableOfContents.vue'
import TechLogo from '@/components/ui/TechLogo.vue'
import { getTagVariant } from '@/lib/tagStyle'
import { t } from '@/composables/useLocale'
import { formatDateTime, formatNumber } from '@/lib/format'

const SEMVER_TAG_REGEX =
  /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/
const MAX_ARTIFACT_BYTES = 50 * 1024 * 1024

type TabId = 'model-card' | 'versions' | 'discussion'
const VALID_TABS: readonly TabId[] = ['model-card', 'versions', 'discussion']

function normalizeTab(raw: unknown): TabId {
  if (typeof raw === 'string' && VALID_TABS.includes(raw as TabId)) {
    return raw as TabId
  }
  return 'model-card'
}

const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const slug = computed(() => String(route.params.slug ?? ''))
const ownerQuery = computed(() => {
  const raw = route.query.owner
  return typeof raw === 'string' && raw.trim() ? raw.trim() : undefined
})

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

const { data: currentUser } = useAuthUserQuery()
const { data, isPending, isError, error, refetch } = useModelDetailQuery(slug, ownerQuery)

const model = computed(() => data.value?.model ?? null)

const canUpload = computed(() => {
  if (!currentUser.value || !model.value) return false
  return currentUser.value.id === model.value.owner_id || currentUser.value.role === 'admin'
})

// Upload Version Modal
const isUploadOpen = ref(false)
const versionTagInput = ref('')
const changelogInput = ref('')
const selectedFile = ref<File | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const uploadError = ref('')
const isUploading = ref(false)

const versionTagError = computed(() => {
  const raw = versionTagInput.value.trim()
  if (!raw) return ''
  if (!SEMVER_TAG_REGEX.test(raw)) {
    return t('Version tag must follow strict semver (e.g. v1.0.0).')
  }
  return ''
})

function openUploadModal() {
  uploadError.value = ''
  isUploadOpen.value = true
}

function closeUploadModal() {
  isUploadOpen.value = false
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  uploadError.value = ''
  selectedFile.value = null
  if (!file) return
  if (file.size <= 0 || file.size > MAX_ARTIFACT_BYTES) {
    uploadError.value = t('Model artifact must be between 1 byte and 50 MB.')
    return
  }
  selectedFile.value = file
}

async function handleUploadVersion() {
  uploadError.value = ''
  const tag = versionTagInput.value.trim()
  if (!tag || !SEMVER_TAG_REGEX.test(tag)) {
    uploadError.value = t('A valid semver version tag (e.g. v1.0.0) is required.')
    return
  }
  if (!selectedFile.value) {
    uploadError.value = t('Please select a model artifact file to upload.')
    return
  }

  isUploading.value = true
  try {
    const formData = new FormData()
    formData.append('version_tag', tag)
    formData.append('file', selectedFile.value)
    if (changelogInput.value.trim()) {
      formData.append('changelog', changelogInput.value.trim())
    }

    const res = await fetch(`/api/models/${encodeURIComponent(slug.value)}/versions`, {
      method: 'POST',
      body: formData,
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Failed to upload model version'))
    }

    const created = json.data.version as ModelVersionItem
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['models', 'detail', slug.value] }),
      queryClient.invalidateQueries({ queryKey: ['models'] }),
    ])
    selectedTag.value = created.version_tag
    versionTagInput.value = ''
    changelogInput.value = ''
    selectedFile.value = null
    if (fileInputRef.value) fileInputRef.value.value = ''
    isUploadOpen.value = false
  } catch (err: any) {
    uploadError.value = err?.message || t('Failed to upload model version')
  } finally {
    isUploading.value = false
  }
}

function parseSemver(tag: string) {
  const match = tag.match(
    /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/
  )
  if (!match) return null
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  }
}

function compareSemverDesc(a: ModelVersionItem, b: ModelVersionItem): number {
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

const versions = computed<ModelVersionItem[]>(() => {
  const list = [...(data.value?.versions ?? [])]
  return list.sort(compareSemverDesc)
})

const selectedTag = ref('')

watch(
  [versions, model],
  ([list, m]) => {
    if (list.length === 0) {
      selectedTag.value = ''
      return
    }
    if (selectedTag.value && list.some((v) => v.version_tag === selectedTag.value)) return
    if (m?.latest_version && list.some((v) => v.version_tag === m.latest_version)) {
      selectedTag.value = m.latest_version
      return
    }
    selectedTag.value = list[0].version_tag
  },
  { immediate: true }
)

const selectedVersion = computed<ModelVersionItem | null>(
  () => versions.value.find((v) => v.version_tag === selectedTag.value) ?? versions.value[0] ?? null
)

function buildDownloadUrl(version: ModelVersionItem): string {
  const base = `/api/models/${encodeURIComponent(slug.value)}/versions/${encodeURIComponent(version.version_tag)}/download`
  const ownerId = ownerQuery.value || model.value?.owner_id
  if (!ownerId) return base
  return `${base}?owner=${encodeURIComponent(ownerId)}`
}

const selectedDownloadUrl = computed(() => {
  if (!selectedVersion.value) return '#'
  return buildDownloadUrl(selectedVersion.value)
})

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

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

const tabs = computed(() => [
  { id: 'model-card', label: t('Model Card') },
  { id: 'versions', label: t('Versions'), count: versions.value.length },
  { id: 'discussion', label: t('Discussion') },
])

const modelMetaLine = computed(() => {
  if (!model.value) return ''
  const parts = [`/${model.value.slug}`, model.value.framework, model.value.task_type]
  if (model.value.latest_version) parts.push(model.value.latest_version)
  return parts.filter(Boolean).join(' · ')
})

const modelTags = computed(() => {
  if (!model.value) return []
  const raw = [model.value.framework, model.value.task_type, model.value.license]
  return Array.from(new Set(raw.map((item) => item?.trim()).filter(Boolean))) as string[]
})

const tocItems = computed<TocItem[]>(() => {
  if (!model.value) return []
  const items: TocItem[] = [{ id: 'model-card', label: t('Model Card') }]
  if (selectedVersion.value) {
    items.push({ id: 'latest-artifact', label: t('Latest Artifact') })
  }
  return items
})

const collapsedSections = ref<Record<string, boolean>>({})

const allCollapsed = computed(
  () => tocItems.value.length > 0 && tocItems.value.every((item) => Boolean(collapsedSections.value[item.id]))
)

function toggleSection(id: string) {
  collapsedSections.value = {
    ...collapsedSections.value,
    [id]: !collapsedSections.value[id],
  }
}

function toggleAllSections() {
  const next = !allCollapsed.value
  const updated: Record<string, boolean> = { ...collapsedSections.value }
  for (const item of tocItems.value) {
    updated[item.id] = next
  }
  collapsedSections.value = updated
}

// Owner / Admin overflow menu
const isMenuOpen = ref(false)
function toggleMenu() {
  isMenuOpen.value = !isMenuOpen.value
}
function closeMenu() {
  isMenuOpen.value = false
}
function handleDocumentClick(event: MouseEvent) {
  if (!isMenuOpen.value) return
  const target = event.target
  if (target instanceof Element && target.closest('[data-model-menu]')) return
  closeMenu()
}
function handleDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isMenuOpen.value) {
    closeMenu()
  }
}
onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  document.addEventListener('keydown', handleDocumentKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
  document.removeEventListener('keydown', handleDocumentKeydown)
})

// Edit Model modal
const updateMutation = useUpdateModelMutation()
const isEditModalOpen = ref(false)
const editError = ref('')
const editForm = reactive({
  title: '',
  summary: '',
  framework: '',
  task_type: '',
  license: '',
  visibility: 'public' as 'public' | 'private',
})

function openEditModal() {
  closeMenu()
  if (!model.value) return
  editError.value = ''
  editForm.title = model.value.title
  editForm.summary = model.value.summary ?? ''
  editForm.framework = model.value.framework ?? ''
  editForm.task_type = model.value.task_type ?? ''
  editForm.license = model.value.license ?? ''
  editForm.visibility = model.value.visibility === 'private' ? 'private' : 'public'
  isEditModalOpen.value = true
}

async function handleSaveModel() {
  if (!model.value || !editForm.title.trim()) return
  editError.value = ''
  try {
    await updateMutation.mutateAsync({
      slug: model.value.slug,
      owner: ownerQuery.value || model.value.owner_id,
      title: editForm.title.trim(),
      summary: editForm.summary.trim() || null,
      framework: editForm.framework.trim() || undefined,
      task_type: editForm.task_type.trim() || undefined,
      license: editForm.license.trim() || undefined,
      visibility: editForm.visibility,
    })
    isEditModalOpen.value = false
    await refetch()
  } catch (err) {
    editError.value = err instanceof Error ? err.message : t('Failed to update model')
  }
}

// Delete Model modal
const deleteMutation = useDeleteModelMutation()
const isDeleteModalOpen = ref(false)
const deleteError = ref('')

function openDeleteModal() {
  closeMenu()
  deleteError.value = ''
  isDeleteModalOpen.value = true
}

async function handleDeleteModel() {
  if (!model.value) return
  deleteError.value = ''
  try {
    await deleteMutation.mutateAsync({
      slug: model.value.slug,
      owner: ownerQuery.value || model.value.owner_id,
    })
    isDeleteModalOpen.value = false
    router.push('/models')
  } catch (err) {
    deleteError.value = err instanceof Error ? err.message : t('Failed to delete model')
  }
}
</script>

<template>
  <div class="min-h-full w-full bg-sqa-canvas text-sqa-text-primary">
    <!-- Loading -->
    <div v-if="isPending" class="py-6">
      <div class="mx-auto w-full max-w-[1120px] px-4 sm:px-6 lg:px-8 space-y-4">
        <div class="rounded-md bg-surface-card p-6 space-y-3">
          <Skeleton height="28px" width="45%" />
          <Skeleton height="16px" width="75%" />
          <Skeleton height="16px" width="35%" />
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Skeleton height="260px" class="lg:col-span-2" />
          <Skeleton height="260px" />
        </div>
      </div>
    </div>

    <!-- Error -->
    <div v-else-if="isError || !model" class="py-6">
      <div class="mx-auto w-full max-w-[1120px] px-4 sm:px-6 lg:px-8 space-y-4">
        <router-link to="/models" class="inline-flex items-center gap-1.5 text-xs text-secondary hover:text-primary no-underline">
          <ArrowLeft class="h-4 w-4" />
          <span>{{ t('Back to Models') }}</span>
        </router-link>
        <Alert variant="danger" :title="t('Unable to load model')">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <span>{{ error instanceof Error ? error.message : t('Model not found.') }}</span>
            <Button size="sm" @click="() => refetch()">
              {{ t('Retry') }}
            </Button>
          </div>
        </Alert>
      </div>
    </div>

    <!-- Detail Layout -->
    <DetailPageLayout
      v-else
      back-to="/models"
      :back-label="t('Back to Models')"
      :title="model.title"
      :description="model.summary || undefined"
      :links="[
        { label: t('Versions'), icon: 'model' as const, tab: 'versions' },
        { label: t('Benchmarks'), icon: 'leaderboard' as const, to: '/benchmarks' },
        { label: t('Datasets'), icon: 'dataset' as const, to: '/datasets' },
        { label: t('Notebooks'), icon: 'code' as const, to: '/notebooks' },
      ]"
      cover-image="/covers/models.jpg"
      :host-name="model.owner_name || t('Researcher')"
      :author-to="model.owner_id ? `/researchers/${encodeURIComponent(model.owner_id)}` : undefined"
      :meta-line="modelMetaLine"
      :tabs="tabs"
      :active-tab="activeTab"
      @update:active-tab="handleTabChange"
    >
      <template #actions>
        <Badge v-if="model.visibility === 'private'" :variant="getTagVariant('private')" size="sm">
          <template #icon><Lock class="h-3.5 w-3.5" /></template>
          {{ model.visibility === 'private' ? t('private') : t('public') }}
        </Badge>
        <Badge v-else :variant="getTagVariant('public')" size="sm">
          {{ model.visibility === 'private' ? t('private') : t('public') }}
        </Badge>
        <a
          v-if="selectedVersion"
          :href="selectedDownloadUrl"
          download
          class="inline-flex h-9 items-center gap-2 rounded-full bg-accent px-4 text-xs font-medium text-white no-underline transition-colors hover:bg-accent-hover"
        >
          <Download class="h-4 w-4" />
          <span>{{ t('Download') }} ({{ selectedVersion.version_tag }})</span>
        </a>
        <Button
          v-if="canUpload"
          variant="secondary"
          size="sm"
          class="rounded-full"
          @click="openUploadModal"
        >
          <Upload class="h-4 w-4" />
          <span>{{ t('Upload Version') }}</span>
        </Button>

        <div v-if="canUpload" data-model-menu class="relative">
          <button
            type="button"
            :aria-label="t('Model actions')"
            :aria-expanded="isMenuOpen"
            class="inline-flex h-10 w-10 items-center justify-center rounded-full border border-subtle bg-transparent text-secondary hover:bg-surface-hover hover:text-primary transition-colors cursor-pointer"
            @click.stop="toggleMenu"
          >
            <MoreHorizontal class="h-4 w-4" />
          </button>

          <div
            v-if="isMenuOpen"
            role="menu"
            class="absolute right-0 mt-2 w-44 rounded-xl border border-subtle bg-surface-elevated p-1.5 shadow-popover z-30"
          >
            <button
              type="button"
              role="menuitem"
              class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-primary hover:bg-surface-hover transition-colors cursor-pointer bg-transparent border-0"
              @click="openEditModal"
            >
              <Pencil class="h-3.5 w-3.5 text-secondary" />
              <span>{{ t('Edit Model') }}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-danger hover:bg-danger/10 transition-colors cursor-pointer bg-transparent border-0"
              @click="openDeleteModal"
            >
              <Trash2 class="h-3.5 w-3.5" />
              <span>{{ t('Delete Model') }}</span>
            </button>
          </div>
        </div>
      </template>

      <!-- Main Tab Content -->
      <template #default>
        <!-- Tab 1: Model Card -->
        <div v-if="activeTab === 'model-card'">
          <DetailSection
            id="model-card"
            :title="t('Model Card')"
            :collapsed="Boolean(collapsedSections['model-card'])"
            :first="true"
            @toggle="toggleSection('model-card')"
          >
            <div class="space-y-5">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-xs font-mono text-muted">/{{ model.slug }}</span>
                <Badge :variant="model.latest_version ? getTagVariant('version') : getTagVariant('unpublished')">
                  {{ model.latest_version ?? t('Unpublished') }}
                </Badge>
                <Badge v-if="model.visibility === 'private'" :variant="getTagVariant('private')" size="sm">
                  <template #icon><Lock class="h-3.5 w-3.5" /></template>
                  {{ model.visibility === 'private' ? t('private') : t('public') }}
                </Badge>
                <Badge v-else :variant="getTagVariant('public')" size="sm">
                  {{ model.visibility === 'private' ? t('private') : t('public') }}
                </Badge>
              </div>

              <p v-if="model.summary" class="text-sm text-secondary leading-relaxed m-0">
                {{ model.summary }}
              </p>
              <p v-else class="text-sm text-muted italic m-0">
                {{ t('No model card summary provided.') }}
              </p>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <div class="text-xs font-medium text-muted">{{ t('Framework') }}</div>
                  <div class="mt-1.5 flex items-center gap-2 text-sm font-medium text-primary">
                    <TechLogo :name="model.framework" variant="icon" />
                    <span>{{ model.framework }}</span>
                  </div>
                </div>
                <div>
                  <div class="text-xs font-medium text-muted">{{ t('Task Type') }}</div>
                  <div class="mt-1.5 text-sm font-medium text-primary">
                    {{ model.task_type }}
                  </div>
                </div>
                <div>
                  <div class="text-xs font-medium text-muted">{{ t('License') }}</div>
                  <div class="mt-1.5 text-sm font-mono text-primary">
                    {{ model.license }}
                  </div>
                </div>
              </div>
            </div>
          </DetailSection>

          <DetailSection
            v-if="selectedVersion"
            id="latest-artifact"
            :title="`${t('Latest Artifact')} (${selectedVersion.version_tag})`"
            :collapsed="Boolean(collapsedSections['latest-artifact'])"
            @toggle="toggleSection('latest-artifact')"
          >
            <div class="space-y-4">
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <div class="text-muted font-medium">{{ t('File Name') }}</div>
                  <div class="text-primary font-mono font-medium mt-1 truncate">{{ selectedVersion.file_name }}</div>
                </div>
                <div>
                  <div class="text-muted font-medium">{{ t('Size') }}</div>
                  <div class="text-primary font-medium mt-1 tabular-nums">
                    {{ formatBytes(selectedVersion.size_bytes) }}
                  </div>
                </div>
                <div>
                  <div class="text-muted font-medium">{{ t('Published') }}</div>
                  <div class="text-primary font-medium mt-1">{{ formatDateTime(selectedVersion.created_at) }}</div>
                </div>
              </div>
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border border-subtle bg-page p-3.5">
                <div class="min-w-0">
                  <div class="text-xs font-medium text-muted">SHA-256</div>
                  <div class="text-xs font-mono text-accent break-all mt-0.5 select-text">
                    {{ selectedVersion.sha256 }}
                  </div>
                </div>
                <Button
                  size="sm"
                  class="flex-shrink-0"
                  @click="copySha256(selectedVersion.sha256)"
                >
                  <Check v-if="copiedSha" class="h-3.5 w-3.5 text-success" />
                  <Copy v-else class="h-3.5 w-3.5" />
                  {{ copiedSha ? t('Copied') : t('Copy') }}
                </Button>
              </div>
            </div>
          </DetailSection>
        </div>

        <!-- Tab 2: Versions -->
        <div v-else-if="activeTab === 'versions'" class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <!-- Left: Version History List -->
          <Card :title="t('Versions')" :subtitle="t('Sorted by semantic version')">
            <template v-if="canUpload" #header-right>
              <Button variant="primary" size="sm" @click="openUploadModal">
                <Upload class="h-3.5 w-3.5" />
                <span>{{ t('Upload') }}</span>
              </Button>
            </template>

            <EmptyState v-if="versions.length === 0" :title="t('No versions published yet')" />
            <div v-else class="space-y-2">
              <button
                v-for="v in versions"
                :key="v.id"
                type="button"
                @click="selectedTag = v.version_tag"
                class="w-full text-left rounded-md border p-3.5 transition-colors cursor-pointer"
                :class="
                  selectedVersion?.version_tag === v.version_tag
                    ? 'border-accent bg-accent-tint text-primary'
                    : 'border-subtle bg-surface-elevated text-secondary hover:bg-surface-hover'
                "
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="font-mono text-sm font-semibold text-primary">{{ v.version_tag }}</span>
                  <Badge v-if="v.version_tag === model.latest_version" variant="success" size="sm">
                    {{ t('Latest') }}
                  </Badge>
                </div>
                <div class="mt-1 flex items-center justify-between text-xs text-muted">
                  <span class="font-mono truncate max-w-[60%]">{{ v.file_name }}</span>
                  <span class="tabular-nums">{{ formatBytes(v.size_bytes) }}</span>
                </div>
                <div class="mt-1.5 font-mono text-[11px] text-accent break-all select-text">
                  SHA-256: {{ v.sha256 }}
                </div>
              </button>
            </div>
          </Card>

          <!-- Right: Selected Version Details -->
          <div class="lg:col-span-2 space-y-6">
            <Card v-if="selectedVersion" :title="`${t('Artifact')} (${selectedVersion.version_tag})`">
              <template #header-right>
                <a
                  :href="selectedDownloadUrl"
                  download
                  class="inline-flex h-8 items-center gap-2 rounded-full bg-accent px-3.5 text-xs font-medium text-white no-underline transition-colors hover:bg-accent-hover"
                >
                  <Download class="h-4 w-4" />
                  {{ t('Download') }}
                </a>
              </template>

              <div class="space-y-5">
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <div class="text-muted text-xs font-medium">{{ t('File Name') }}</div>
                    <div class="text-primary font-mono font-medium mt-1 truncate">{{ selectedVersion.file_name }}</div>
                  </div>
                  <div>
                    <div class="text-muted text-xs font-medium">{{ t('Size') }}</div>
                    <div class="text-primary font-medium mt-1 tabular-nums">
                      {{ formatBytes(selectedVersion.size_bytes) }}
                      <span class="text-muted text-xs">({{ formatNumber(selectedVersion.size_bytes) }} B)</span>
                    </div>
                  </div>
                  <div>
                    <div class="text-muted text-xs font-medium">{{ t('Published') }}</div>
                    <div class="text-primary font-medium mt-1">{{ formatDateTime(selectedVersion.created_at) }}</div>
                  </div>
                </div>

                <!-- SHA-256 Checksum -->
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border border-subtle bg-page p-3.5">
                  <div class="min-w-0">
                    <div class="text-xs font-medium text-muted">SHA-256</div>
                    <div class="text-xs font-mono text-accent break-all mt-0.5 select-text">
                      {{ selectedVersion.sha256 }}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    class="flex-shrink-0"
                    @click="copySha256(selectedVersion.sha256)"
                  >
                    <Check v-if="copiedSha" class="h-3.5 w-3.5 text-success" />
                    <Copy v-else class="h-3.5 w-3.5" />
                    {{ copiedSha ? t('Copied') : t('Copy') }}
                  </Button>
                </div>

                <!-- Changelog -->
                <div v-if="selectedVersion.changelog">
                  <div class="text-xs font-medium text-muted mb-1">{{ t('Changelog') }}</div>
                  <p class="text-xs text-secondary whitespace-pre-line m-0">{{ selectedVersion.changelog }}</p>
                </div>
              </div>
            </Card>

            <Card v-else :title="t('Artifact')">
              <EmptyState :title="t('Select or publish a version to inspect its artifact')" />
            </Card>
          </div>
        </div>

        <!-- Tab 3: Discussion -->
        <div v-else-if="activeTab === 'discussion'" id="discussions" class="scroll-mt-20">
          <DiscussionPanel target-type="model" :target-id="model.id" />
        </div>
      </template>

      <!-- Right Metadata Rail -->
      <template #sidebar>
        <!-- Host / Author -->
        <section>
          <div class="flex items-center justify-between gap-3">
            <div class="min-w-0">
              <h3 class="text-xs font-medium text-muted m-0">{{ t('Host') }}</h3>
              <RouterLink
                v-if="model.owner_id"
                :to="`/researchers/${encodeURIComponent(model.owner_id)}`"
                class="mt-1 block text-sm font-semibold text-primary hover:text-accent hover:underline transition-colors truncate no-underline"
              >
                {{ model.owner_name || t('Researcher') }}
              </RouterLink>
              <div v-else class="mt-1 text-sm font-semibold text-primary truncate">
                {{ model.owner_name || t('Researcher') }}
              </div>
            </div>
            <RouterLink
              v-if="model.owner_id"
              :to="`/researchers/${encodeURIComponent(model.owner_id)}`"
              class="shrink-0 transition-opacity hover:opacity-85"
            >
              <img
                src="/default-avatar.svg"
                :alt="model.owner_name || t('Host avatar')"
                class="w-10 h-10 rounded-full object-cover bg-surface-card block"
              />
            </RouterLink>
            <img
              v-else
              src="/default-avatar.svg"
              :alt="model.owner_name || t('Host avatar')"
              class="w-10 h-10 rounded-full object-cover bg-surface-card shrink-0"
            />
          </div>
        </section>

        <!-- Specs & Stats -->
        <section>
          <h3 class="text-xs font-medium text-muted mb-3">{{ t('Specs') }}</h3>
          <dl class="space-y-2.5 text-xs m-0">
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('Framework') }}</dt>
              <dd class="m-0 flex items-center gap-1.5 text-primary font-medium">
                <TechLogo :name="model.framework" variant="icon" />
                <span>{{ model.framework }}</span>
              </dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('Task Type') }}</dt>
              <dd class="m-0 text-primary font-medium">{{ model.task_type }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('License') }}</dt>
              <dd class="m-0 font-mono text-primary">{{ model.license }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('Downloads') }}</dt>
              <dd class="m-0 font-medium text-primary tabular-nums">{{ model.download_count }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('Versions') }}</dt>
              <dd class="m-0 font-medium text-primary tabular-nums">{{ versions.length }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('Created') }}</dt>
              <dd class="m-0 text-secondary">{{ formatDateTime(model.created_at) }}</dd>
            </div>
          </dl>
        </section>

        <!-- Tags -->
        <section v-if="modelTags.length > 0">
          <h3 class="text-xs font-medium text-muted mb-3">{{ t('Tags') }}</h3>
          <div class="flex flex-wrap gap-2">
            <span
              v-for="tag in modelTags"
              :key="tag"
              class="rounded-full border border-subtle px-3 py-1 text-xs text-secondary"
            >
              {{ tag }}
            </span>
          </div>
        </section>

        <TableOfContents
          v-if="activeTab === 'model-card' && tocItems.length > 0"
          :items="tocItems"
          collapsible
          :all-collapsed="allCollapsed"
          @toggle-all="toggleAllSections"
        />
      </template>
    </DetailPageLayout>

    <!-- Upload Version Modal -->
    <Modal
      :open="isUploadOpen"
      :title="t('Upload Version')"
      @close="closeUploadModal"
    >
      <Alert v-if="uploadError" variant="danger" class="mb-4">
        {{ uploadError }}
      </Alert>

      <form id="upload-version-form" class="space-y-4" @submit.prevent="handleUploadVersion">
        <div>
          <label class="mb-1.5 block text-xs font-medium text-secondary">
            {{ t('Version Tag') }} *
          </label>
          <input
            v-model="versionTagInput"
            type="text"
            required
            placeholder="v1.0.0"
            class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-base md:text-sm font-mono text-primary placeholder:text-muted focus:border-accent focus:bg-surface-elevated focus:outline-none"
          />
          <p v-if="versionTagError" class="mt-1 text-xs text-danger">{{ versionTagError }}</p>
          <p v-else class="mt-1 text-xs text-muted">
            {{ t('Strict semver: vMAJOR.MINOR.PATCH (e.g. v1.0.0)') }}
          </p>
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-medium text-secondary">
            {{ t('Artifact File') }} *
          </label>
          <input
            ref="fileInputRef"
            type="file"
            required
            class="block w-full text-xs text-secondary file:mr-3 file:rounded-sm file:border-0 file:bg-surface-elevated file:px-3.5 file:py-2 file:text-xs file:font-medium file:text-primary file:cursor-pointer"
            @change="onFileChange"
          />
          <p class="mt-1 text-xs text-muted">
            {{ t('Max 50 MB model weights, checkpoint, or archive') }}
          </p>
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-medium text-secondary">
            {{ t('Changelog (optional)') }}
          </label>
          <textarea
            v-model="changelogInput"
            rows="3"
            :placeholder="t('What changed in this release?')"
            class="w-full rounded-sm border border-subtle bg-page p-3 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:bg-surface-elevated focus:outline-none"
          />
        </div>
      </form>

      <template #footer>
        <Button variant="secondary" type="button" @click="closeUploadModal">
          {{ t('Cancel') }}
        </Button>
        <Button
          type="submit"
          form="upload-version-form"
          variant="primary"
          :disabled="isUploading || Boolean(versionTagError)"
        >
          <Upload class="h-4 w-4" />
          {{ isUploading ? t('Uploading...') : t('Upload Version') }}
        </Button>
      </template>
    </Modal>

    <!-- Edit Model Modal -->
    <Modal
      v-model:open="isEditModalOpen"
      :title="t('Edit Model')"
      size="lg"
    >
      <form id="edit-model-form" class="space-y-4" @submit.prevent="handleSaveModel">
        <Alert v-if="editError" variant="danger">{{ editError }}</Alert>

        <div>
          <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Title') }} *</label>
          <input
            v-model="editForm.title"
            type="text"
            required
            maxlength="200"
            class="h-10 w-full rounded-lg border border-subtle bg-page px-3.5 text-base md:text-sm text-primary focus:border-accent focus:outline-none"
          />
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Summary') }}</label>
          <textarea
            v-model="editForm.summary"
            rows="3"
            maxlength="1000"
            class="w-full rounded-lg border border-subtle bg-page p-3 text-base md:text-sm text-primary focus:border-accent focus:outline-none"
          />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Framework') }}</label>
            <input
              v-model="editForm.framework"
              type="text"
              class="h-10 w-full rounded-lg border border-subtle bg-page px-3.5 text-base md:text-sm text-primary focus:border-accent focus:outline-none"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Task Type') }}</label>
            <input
              v-model="editForm.task_type"
              type="text"
              class="h-10 w-full rounded-lg border border-subtle bg-page px-3.5 text-base md:text-sm text-primary focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('License') }}</label>
            <input
              v-model="editForm.license"
              type="text"
              class="h-10 w-full rounded-lg border border-subtle bg-page px-3.5 text-base md:text-sm text-primary focus:border-accent focus:outline-none"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Visibility') }}</label>
            <select
              v-model="editForm.visibility"
              class="h-10 w-full rounded-lg border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:border-accent focus:outline-none"
            >
              <option value="public">{{ t('public') }}</option>
              <option value="private">{{ t('private') }}</option>
            </select>
          </div>
        </div>
      </form>

      <template #footer>
        <Button variant="secondary" size="sm" @click="isEditModalOpen = false">
          {{ t('Cancel') }}
        </Button>
        <Button
          type="submit"
          form="edit-model-form"
          variant="primary"
          size="sm"
          :disabled="updateMutation.isPending.value"
        >
          {{ updateMutation.isPending.value ? t('Saving...') : t('Save Changes') }}
        </Button>
      </template>
    </Modal>

    <!-- Delete Model Confirm Modal -->
    <Modal
      v-model:open="isDeleteModalOpen"
      :title="t('Delete Model')"
      size="sm"
    >
      <div class="space-y-3">
        <Alert v-if="deleteError" variant="danger">{{ deleteError }}</Alert>
        <p class="m-0 text-sm text-secondary">
          {{ t('Are you sure you want to delete this model? This action cannot be undone.') }}
        </p>
      </div>

      <template #footer>
        <Button variant="secondary" size="sm" @click="isDeleteModalOpen = false">
          {{ t('Cancel') }}
        </Button>
        <Button
          variant="danger"
          size="sm"
          :disabled="deleteMutation.isPending.value"
          @click="handleDeleteModel"
        >
          {{ deleteMutation.isPending.value ? t('Deleting...') : t('Delete Model') }}
        </Button>
      </template>
    </Modal>
  </div>
</template>

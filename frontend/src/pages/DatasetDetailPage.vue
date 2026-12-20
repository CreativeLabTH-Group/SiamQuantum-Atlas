<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import {
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  Upload,
  User as UserIcon,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useDatasetDetailQuery,
  useDeleteDatasetMutation,
  usePublishDatasetVersionMutation,
  useUpdateDatasetMutation,
  type DatasetVersion,
  type NotebookItem,
} from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import DataExplorerSection from '@/components/ui/DataExplorerSection.vue'
import DetailPageLayout from '@/components/ui/DetailPageLayout.vue'
import DetailSection from '@/components/ui/DetailSection.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import RelatedList from '@/components/ui/RelatedList.vue'
import Modal from '@/components/ui/Modal.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import TableOfContents, { type TocItem } from '@/components/ui/TableOfContents.vue'
import DiscussionPanel from '@/components/DiscussionPanel.vue'
import { getTagVariant } from '@/lib/tagStyle'
import { t } from '@/composables/useLocale'
import { formatDateTime, formatNumber } from '@/lib/format'

const SEMVER_TAG_REGEX =
  /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/
const MAX_ARTIFACT_BYTES = 50 * 1024 * 1024
const ALLOWED_EXTENSIONS = new Set(['csv', 'tsv', 'json', 'jsonl', 'qasm', 'parquet', 'txt', 'xlsx'])
const VALID_TABS = new Set(['data-card', 'versions', 'code', 'discussion'])

const route = useRoute()
const router = useRouter()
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

const datasetTags = computed(() => {
  const ds = dataset.value
  if (!ds) return []
  const tags: string[] = [ds.domain, ds.license, ds.visibility]
  if (ds.featured) tags.push('featured')
  if (ds.moderation_status && ds.moderation_status !== 'approved') tags.push(ds.moderation_status)
  return Array.from(new Set(tags.filter((tag): tag is string => Boolean(tag))))
})

function handleDataVersionSelect(tag: string) {
  selectedTag.value = tag
}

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

const { data: attachedNotebooks, isPending: isNotebooksPending } = useQuery({
  queryKey: computed(() => ['notebooks', 'dataset', dataset.value?.id ?? null]),
  enabled: computed(() => Boolean(dataset.value?.id)),
  queryFn: async () => {
    const id = dataset.value!.id
    const res = await fetch(`/api/notebooks?dataset_id=${encodeURIComponent(String(id))}&limit=50`)
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.ok) throw new Error(json?.error?.message || t('Failed to load notebooks'))
    return (json.data.items as NotebookItem[]).filter((nb) => nb.dataset_id === id)
  },
})

// Tab state synced with route.query.tab and #discussions hash
const activeTab = ref<string>('data-card')

watch(
  () => [route.query.tab, route.hash] as const,
  () => {
    const qTab = typeof route.query.tab === 'string' ? route.query.tab : ''
    if (VALID_TABS.has(qTab)) {
      activeTab.value = qTab
    } else if (route.hash === '#discussions') {
      activeTab.value = 'discussion'
    } else if (!VALID_TABS.has(activeTab.value)) {
      activeTab.value = 'data-card'
    }
  },
  { immediate: true }
)

function handleTabChange(nextTab: string) {
  if (!VALID_TABS.has(nextTab)) return
  activeTab.value = nextTab
  router.replace({
    query: { ...route.query, tab: nextTab },
    hash: nextTab === 'discussion' ? '#discussions' : '',
  })
}

const tabs = computed(() => [
  { id: 'data-card', label: t('Data Card') },
  { id: 'versions', label: t('Files & Versions'), count: versions.value.length },
  { id: 'code', label: t('Code'), count: attachedNotebooks.value?.length ?? 0 },
  { id: 'discussion', label: t('Discussion') },
])

const metaLine = computed(() => {
  if (!dataset.value) return ''
  return `/${dataset.value.slug} · ${dataset.value.domain} · ${dataset.value.license}`
})

const usedBy = computed(() => data.value?.used_by ?? { benchmarks: [], notebooks_count: 0, courses: [] })
const hasUsedIn = computed(
  () => usedBy.value.benchmarks.length + usedBy.value.courses.length + usedBy.value.notebooks_count > 0
)

const benchmarksLink = computed(() => {
  const list = usedBy.value.benchmarks
  if (list.length === 1) {
    const b = list[0]
    const base = b.kind === 'competition' ? '/competitions/' : '/benchmarks/'
    return {
      path: `${base}${encodeURIComponent(b.slug)}`,
      query: b.owner?.id ? { owner: String(b.owner.id) } : undefined,
    }
  }
  if (list.length > 1) return { query: { tab: 'data-card' }, hash: '#used-in' }
  return '/benchmarks'
})

const tocItems = computed<TocItem[]>(() => {
  if (!dataset.value) return []
  const items: TocItem[] = [{ id: 'data-card', label: t('Data Card') }]
  if (hasUsedIn.value) {
    items.push({ id: 'used-in', label: t('Used in') })
  }
  if (dataset.value.license) {
    items.push({ id: 'license', label: t('License') })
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

// Publish Version Modal & Form
const isPublishModalOpen = ref(false)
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
    return t('Version tag must follow strict semver (e.g. v1.0.0 or v1.2.0-rc.1).')
  }
  return ''
})

function openPublishModal() {
  publishError.value = ''
  publishSuccess.value = ''
  isPublishModalOpen.value = true
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  publishError.value = ''
  selectedFile.value = null
  if (!file) return

  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    publishError.value =
      t('Unsupported file extension. Allowed: .csv, .tsv, .json, .jsonl, .qasm, .parquet, .txt, .xlsx')
    return
  }
  if (file.size <= 0 || file.size > MAX_ARTIFACT_BYTES) {
    publishError.value = t('Artifact must be between 1 byte and 50 MB.')
    return
  }
  selectedFile.value = file
}

async function handlePublishVersion() {
  publishError.value = ''
  publishSuccess.value = ''

  const tag = versionTagInput.value.trim()
  if (!tag || !SEMVER_TAG_REGEX.test(tag)) {
    publishError.value = t('A valid semver version tag (e.g. v1.0.0) is required.')
    return
  }
  if (!selectedFile.value) {
    publishError.value = t('Please select a dataset artifact file to upload.')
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
    publishSuccess.value = t('Published {tag} ({file}).', { tag: published.version_tag, file: published.file_name })
    isPublishModalOpen.value = false
    handleTabChange('versions')
  } catch (err) {
    const e = err as Error & { code?: string; status?: number }
    if (e.code === 'dataset_version_exists' || e.status === 409) {
      publishError.value = e.message || t('This version tag already exists.')
    } else {
      publishError.value = e.message || t('Failed to publish dataset version.')
    }
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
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
  if (target instanceof Element && target.closest('[data-dataset-menu]')) return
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

// Edit Dataset modal
const updateMutation = useUpdateDatasetMutation()
const isEditModalOpen = ref(false)
const editError = ref('')
const editForm = reactive({
  title: '',
  summary: '',
  description: '',
  domain: '',
  license: '',
  visibility: 'public' as 'public' | 'private',
})

function openEditModal() {
  closeMenu()
  if (!dataset.value) return
  editError.value = ''
  editForm.title = dataset.value.title
  editForm.summary = dataset.value.summary ?? ''
  editForm.description = dataset.value.description ?? ''
  editForm.domain = dataset.value.domain ?? ''
  editForm.license = dataset.value.license ?? ''
  editForm.visibility = dataset.value.visibility === 'private' ? 'private' : 'public'
  isEditModalOpen.value = true
}

async function handleSaveDataset() {
  if (!dataset.value || !editForm.title.trim()) return
  editError.value = ''
  try {
    await updateMutation.mutateAsync({
      slug: dataset.value.slug,
      owner: ownerQuery.value || dataset.value.owner.id,
      title: editForm.title.trim(),
      summary: editForm.summary.trim() || null,
      description: editForm.description.trim() || null,
      domain: editForm.domain.trim() || undefined,
      license: editForm.license.trim() || undefined,
      visibility: editForm.visibility,
    })
    isEditModalOpen.value = false
    await refetch()
  } catch (err) {
    editError.value = err instanceof Error ? err.message : t('Failed to update dataset')
  }
}

// Delete Dataset modal
const deleteMutation = useDeleteDatasetMutation()
const isDeleteModalOpen = ref(false)
const deleteError = ref('')

function openDeleteModal() {
  closeMenu()
  deleteError.value = ''
  isDeleteModalOpen.value = true
}

async function handleDeleteDataset() {
  if (!dataset.value) return
  deleteError.value = ''
  try {
    await deleteMutation.mutateAsync({
      slug: dataset.value.slug,
      owner: ownerQuery.value || dataset.value.owner.id,
    })
    isDeleteModalOpen.value = false
    router.push('/datasets')
  } catch (err) {
    deleteError.value = err instanceof Error ? err.message : t('Failed to delete dataset')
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
    <div v-else-if="isError || !dataset" class="py-6">
      <div class="mx-auto w-full max-w-[1120px] px-4 sm:px-6 lg:px-8 space-y-4">
        <router-link to="/datasets" class="no-underline inline-block">
          <Button variant="secondary" size="sm">
            <ArrowLeft class="h-4 w-4" />
            <span>{{ t('Back to Datasets') }}</span>
          </Button>
        </router-link>
        <Alert variant="danger" :title="t('Unable to load dataset')">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <span>{{ error instanceof Error ? error.message : t('Dataset not found.') }}</span>
            <Button size="sm" @click="() => refetch()">
              {{ t('Retry') }}
            </Button>
          </div>
        </Alert>
      </div>
    </div>

    <!-- Dataset Detail Layout -->
    <DetailPageLayout
      v-else
      back-to="/datasets"
      :back-label="t('Back to Datasets')"
      :title="dataset.title"
      :description="dataset.summary || undefined"
      :links="[
        { label: t('Files & Versions'), icon: 'dataset' as const, tab: 'versions' },
        { label: t('Notebooks'), icon: 'code' as const, tab: 'code' },
        { label: t('Discussion'), icon: 'report' as const, tab: 'discussion' },
        { label: t('Benchmarks'), icon: 'leaderboard' as const, to: benchmarksLink },
      ]"
      cover-image="/covers/datasets.jpg"
      :host-name="dataset.owner.display_name || t('Researcher')"
      :host-avatar="dataset.owner.avatar_url || undefined"
      :author-to="dataset.owner?.id ? `/researchers/${encodeURIComponent(dataset.owner.id)}` : undefined"
      :meta-line="metaLine"
      :tabs="tabs"
      :active-tab="activeTab"
      @update:active-tab="handleTabChange"
    >
      <template #actions>
        <a
          v-if="selectedVersion"
          :href="selectedDownloadUrl"
          download
          class="inline-flex h-9 items-center gap-2 rounded-full bg-accent px-4 text-xs font-medium text-white no-underline transition-colors hover:bg-accent-hover"
        >
          <Download class="h-4 w-4" />
          <span>{{ t('Download') }}</span>
        </a>
        <Button v-if="canPublish" variant="secondary" size="sm" @click="openPublishModal">
          <Upload class="h-4 w-4" />
          <span>{{ t('New Version') }}</span>
        </Button>

        <div v-if="canPublish" data-dataset-menu class="relative">
          <button
            type="button"
            :aria-label="t('Dataset actions')"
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
              <span>{{ t('Edit Dataset') }}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-danger hover:bg-danger/10 transition-colors cursor-pointer bg-transparent border-0"
              @click="openDeleteModal"
            >
              <Trash2 class="h-3.5 w-3.5" />
              <span>{{ t('Delete Dataset') }}</span>
            </button>
          </div>
        </div>
      </template>

      <!-- Tab Content -->
      <template #default>
        <!-- Tab 1: Data Card -->
        <div v-if="activeTab === 'data-card'">
          <DetailSection
            id="data-card"
            :title="t('Data Card')"
            :collapsed="Boolean(collapsedSections['data-card'])"
            :first="true"
            @toggle="toggleSection('data-card')"
          >
            <DataExplorerSection
              :summary="dataset.summary"
              :description="dataset.description"
              :license="dataset.license"
              :domain="dataset.domain"
              :visibility="dataset.visibility"
              :tags="datasetTags"
              :versions="versions"
              :selected-version-tag="selectedTag"
              :owner="ownerQuery || dataset.owner.id"
              @update:selected-version-tag="handleDataVersionSelect"
            />
          </DetailSection>

          <DetailSection
            v-if="hasUsedIn"
            id="used-in"
            :title="t('Used in')"
            :collapsed="Boolean(collapsedSections['used-in'])"
            @toggle="toggleSection('used-in')"
          >
            <RelatedList
              v-if="usedBy.benchmarks.length > 0"
              :title="t('Benchmarks & Competitions')"
              kind="benchmark"
              :items="usedBy.benchmarks"
              first
            />
            <RelatedList
              v-if="usedBy.courses.length > 0"
              :title="t('Courses')"
              kind="course"
              :items="usedBy.courses"
              :first="usedBy.benchmarks.length === 0"
            />
            <p v-if="usedBy.notebooks_count > 0" class="m-0 mt-6 text-sm text-secondary">
              <RouterLink
                :to="{ query: { ...route.query, tab: 'code' } }"
                class="text-primary hover:text-accent no-underline"
              >
                {{ usedBy.notebooks_count }} {{ t('public notebooks') }}
              </RouterLink>
            </p>
          </DetailSection>

          <DetailSection
            v-if="dataset.license"
            id="license"
            :title="t('License')"
            :collapsed="Boolean(collapsedSections['license'])"
            @toggle="toggleSection('license')"
          >
            <dl class="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs m-0">
              <div>
                <dt class="text-muted font-medium">{{ t('License') }}</dt>
                <dd class="m-0 mt-1 font-mono text-primary">{{ dataset.license }}</dd>
              </div>
              <div>
                <dt class="text-muted font-medium">{{ t('Domain') }}</dt>
                <dd class="m-0 mt-1 text-primary">{{ dataset.domain }}</dd>
              </div>
              <div>
                <dt class="text-muted font-medium">{{ t('Visibility') }}</dt>
                <dd class="m-0 mt-1 text-primary">{{ dataset.visibility === 'private' ? t('Private') : t('Public') }}</dd>
              </div>
            </dl>
          </DetailSection>
        </div>

        <!-- Tab 2: Files & Versions -->
        <div v-else-if="activeTab === 'versions'" class="space-y-6">
          <Alert v-if="publishSuccess" variant="success">{{ publishSuccess }}</Alert>

          <div v-if="canPublish" class="flex justify-end">
            <Button variant="primary" size="sm" @click="openPublishModal">
              <Upload class="h-4 w-4" />
              <span>{{ t('Publish New Version') }}</span>
            </Button>
          </div>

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
                  class="w-full text-left rounded-md border p-3.5 transition-colors cursor-pointer"
                  :class="
                    selectedVersion?.version_tag === v.version_tag
                      ? 'border-accent bg-accent-tint text-primary'
                      : 'border-subtle bg-surface-elevated text-secondary hover:bg-surface-hover'
                  "
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-mono text-sm font-semibold text-primary">{{ v.version_tag }}</span>
                    <Badge v-if="v.version_tag === dataset.latest_version" variant="success" size="sm">
                      {{ t('Latest') }}
                    </Badge>
                  </div>
                  <div class="mt-1 flex items-center justify-between text-xs text-muted">
                    <span class="font-mono truncate max-w-[60%]">{{ v.file_name }}</span>
                    <span class="tabular-nums">{{ formatBytes(v.size_bytes) }}</span>
                  </div>
                </button>
              </div>
            </Card>

            <!-- Right: Selected Version Inspector -->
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
                      <div class="text-muted text-xs font-medium">{{ t('Size / Rows') }}</div>
                      <div class="text-primary font-medium mt-1 tabular-nums flex flex-wrap items-center gap-x-3">
                        <span>{{ formatBytes(selectedVersion.size_bytes) }}</span>
                        <span v-if="selectedVersion.row_count !== null" class="text-accent">
                          {{ formatNumber(selectedVersion.row_count) }} {{ t('rows') }}
                        </span>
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

                  <!-- Schema Preview -->
                  <div v-if="selectedVersion.schema" class="space-y-2.5 rounded-md border border-subtle bg-page p-4">
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex items-center gap-2 text-xs font-semibold text-primary">
                        <FileSpreadsheet v-if="selectedVersion.schema.format !== 'qasm'" class="h-4 w-4 text-accent" />
                        <FileCode2 v-else class="h-4 w-4 text-accent" />
                        {{ t('Schema Preview') }}
                      </div>
                      <Badge v-if="selectedVersion.schema.format" :variant="getTagVariant(selectedVersion.schema.format)">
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
                        class="rounded-sm border border-subtle bg-surface-elevated px-2.5 py-1 font-mono text-xs text-primary"
                      >
                        {{ col }}
                      </span>
                    </div>
                    <p v-else class="text-xs text-muted m-0">
                      {{ t('Format detected; no tabular columns present.') }}
                    </p>
                  </div>
                </div>
              </Card>

              <Card v-else>
                <EmptyState :title="t('No artifact selected')" />
              </Card>
            </div>
          </div>
        </div>

        <!-- Tab 3: Code (Attached Notebooks) -->
        <div v-else-if="activeTab === 'code'">
          <Card :title="t('Attached Notebooks')" :subtitle="t('Reproducible notebooks linked to this dataset')">
            <template #header-right>
              <router-link
                :to="{ path: '/notebooks', query: { new: '1', datasetId: String(dataset.id) } }"
                class="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-medium text-white no-underline transition-colors hover:bg-accent-hover"
              >
                <Plus class="h-3.5 w-3.5 text-white" />
                <span>{{ t('New Notebook') }}</span>
              </router-link>
            </template>

            <div v-if="isNotebooksPending" class="space-y-2">
              <Skeleton v-for="n in 2" :key="n" height="56px" />
            </div>
            <EmptyState
              v-else-if="!attachedNotebooks || attachedNotebooks.length === 0"
              :title="t('No notebooks attached to this dataset yet')"
            />
            <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <router-link
                v-for="nb in attachedNotebooks"
                :key="`${nb.owner_id}-${nb.id}`"
                :to="{
                  path: `/notebooks/${encodeURIComponent(nb.slug)}`,
                  query: nb.owner_id ? { owner: nb.owner_id } : undefined,
                }"
                class="group flex flex-col justify-between gap-2 rounded-md border border-subtle bg-surface-elevated p-4 text-primary no-underline transition-colors hover:bg-surface-hover"
              >
                <div class="flex items-start justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <BookOpen class="h-4 w-4 shrink-0 text-accent" />
                    <span class="font-medium text-sm text-primary truncate">{{ nb.title }}</span>
                  </div>
                  <Badge
                    :variant="getTagVariant(nb.language)"
                    :tag="nb.language"
                    size="sm"
                    class="font-mono shrink-0"
                  >
                    {{ nb.language }}
                  </Badge>
                </div>
                <p v-if="nb.summary" class="text-xs text-secondary line-clamp-2 m-0">
                  {{ nb.summary }}
                </p>
                <div class="flex items-center justify-between text-xs text-muted pt-1">
                  <span class="truncate">{{ nb.owner_name }}</span>
                  <span class="tabular-nums shrink-0">{{ formatDateTime(nb.updated_at) }}</span>
                </div>
              </router-link>
            </div>
          </Card>
        </div>

        <!-- Tab 4: Discussion -->
        <div v-else-if="activeTab === 'discussion'" id="discussions" class="scroll-mt-20">
          <DiscussionPanel target-type="dataset" :target-id="dataset.id" />
        </div>
      </template>

      <!-- Right Metadata Rail -->
      <template #sidebar>
        <div class="space-y-6">
          <!-- Host / Author -->
          <div class="flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="text-xs font-medium text-muted">{{ t('Host') }}</div>
              <RouterLink
                v-if="dataset.owner?.id"
                :to="`/researchers/${encodeURIComponent(dataset.owner.id)}`"
                class="mt-1 block text-sm font-semibold text-primary hover:text-accent hover:underline transition-colors truncate no-underline"
              >
                {{ dataset.owner.display_name || t('Researcher') }}
              </RouterLink>
              <div v-else class="mt-1 text-sm font-semibold text-primary truncate">
                {{ dataset.owner?.display_name || t('Researcher') }}
              </div>
              <p v-if="dataset.owner.organization" class="text-xs text-muted truncate m-0 mt-0.5">
                {{ dataset.owner.organization }}
              </p>
            </div>
            <RouterLink
              v-if="dataset.owner?.id"
              :to="`/researchers/${encodeURIComponent(dataset.owner.id)}`"
              class="shrink-0 transition-opacity hover:opacity-85"
            >
              <img
                v-if="dataset.owner.avatar_url"
                :src="dataset.owner.avatar_url"
                :alt="dataset.owner.display_name || t('Host')"
                class="w-10 h-10 rounded-full object-cover bg-surface-card block"
              />
              <div
                v-else
                class="w-10 h-10 rounded-full bg-surface-card flex items-center justify-center"
              >
                <UserIcon class="h-5 w-5 text-muted" />
              </div>
            </RouterLink>
            <template v-else>
              <img
                v-if="dataset.owner.avatar_url"
                :src="dataset.owner.avatar_url"
                :alt="dataset.owner.display_name || t('Host')"
                class="w-10 h-10 rounded-full object-cover bg-surface-card shrink-0"
              />
              <div
                v-else
                class="w-10 h-10 rounded-full bg-surface-card flex items-center justify-center shrink-0"
              >
                <UserIcon class="h-5 w-5 text-muted" />
              </div>
            </template>
          </div>

          <!-- Stats -->
          <div>
            <div class="text-xs font-medium text-muted mb-2">{{ t('Stats') }}</div>
            <div class="space-y-1.5 text-sm text-muted">
              <div class="tabular-nums">
                {{ dataset.download_count }} {{ dataset.download_count === 1 ? t('Download') : t('Downloads') }}
              </div>
              <div class="tabular-nums">
                {{ versions.length }} {{ versions.length === 1 ? t('Version') : t('Versions') }}
              </div>
              <div class="font-mono text-xs">
                {{ t('Latest') }} {{ dataset.latest_version ?? t('Unpublished') }}
              </div>
            </div>
          </div>

          <!-- Tags -->
          <div>
            <div class="text-xs font-medium text-muted mb-2">{{ t('Tags') }}</div>
            <div class="flex flex-wrap gap-2">
              <span
                v-for="tag in datasetTags"
                :key="tag"
                class="inline-flex items-center gap-1 rounded-full border border-subtle px-3 py-1 text-xs text-secondary"
              >
                <Lock v-if="tag === 'private'" class="h-3 w-3" />
                {{ tag === 'featured' ? t('Featured') : tag === 'private' ? t('Private') : tag === 'public' ? t('Public') : tag }}
              </span>
            </div>
          </div>
        </div>

        <TableOfContents
          v-if="activeTab === 'data-card' && tocItems.length > 0"
          :items="tocItems"
          collapsible
          :all-collapsed="allCollapsed"
          @toggle-all="toggleAllSections"
        />
      </template>
    </DetailPageLayout>

    <!-- Publish New Version Modal -->
    <Modal
      v-model:open="isPublishModalOpen"
      :title="t('Publish New Version')"
      :description="t('Immutable artifact upload with automatic SHA-256 & schema extraction')"
      size="lg"
    >
      <div class="space-y-4">
        <Alert v-if="publishError" variant="danger">{{ publishError }}</Alert>

        <form id="publish-version-form" @submit.prevent="handlePublishVersion" class="space-y-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-medium text-secondary mb-1.5">
                {{ t('Version Tag') }} *
              </label>
              <input
                v-model="versionTagInput"
                type="text"
                required
                placeholder="v1.0.0"
                class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-base md:text-sm font-mono text-primary placeholder-muted focus:border-accent focus:bg-surface-elevated focus:outline-none"
              />
              <p v-if="versionTagError" class="mt-1 text-xs text-danger">{{ versionTagError }}</p>
              <p v-else class="mt-1 text-xs text-muted">
                {{ t('Strict semver: vMAJOR.MINOR.PATCH (e.g. v1.0.0)') }}
              </p>
            </div>

            <div>
              <label class="block text-xs font-medium text-secondary mb-1.5">
                {{ t('Artifact File') }} *
              </label>
              <input
                ref="fileInputRef"
                type="file"
                accept=".csv,.tsv,.json,.jsonl,.qasm,.parquet,.txt,.xlsx"
                @change="onFileChange"
                class="block w-full text-xs text-secondary file:mr-3 file:rounded-sm file:border-0 file:bg-surface-hover file:px-3.5 file:py-2 file:text-xs file:font-medium file:text-primary cursor-pointer"
              />
              <p class="mt-1 text-xs text-muted">
                {{ t('Max 50 MB (.csv, .tsv, .json, .jsonl, .qasm, .parquet, .txt, .xlsx)') }}
              </p>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-secondary mb-1.5">
              {{ t('Changelog (optional)') }}
            </label>
            <textarea
              v-model="changelogInput"
              rows="3"
              :placeholder="t('What changed in this release?')"
              class="w-full rounded-sm border border-subtle bg-page p-3 text-base md:text-sm text-primary placeholder-muted focus:border-accent focus:bg-surface-elevated focus:outline-none"
            />
          </div>
        </form>
      </div>

      <template #footer>
        <Button variant="secondary" size="sm" @click="isPublishModalOpen = false">
          {{ t('Cancel') }}
        </Button>
        <Button
          type="submit"
          form="publish-version-form"
          variant="primary"
          size="sm"
          :disabled="publishMutation.isPending.value || Boolean(versionTagError)"
        >
          <Upload class="h-4 w-4" />
          {{ publishMutation.isPending.value ? t('Uploading...') : t('Publish Version') }}
        </Button>
      </template>
    </Modal>

    <!-- Edit Dataset Modal -->
    <Modal
      v-model:open="isEditModalOpen"
      :title="t('Edit Dataset')"
      size="lg"
    >
      <form id="edit-dataset-form" class="space-y-4" @submit.prevent="handleSaveDataset">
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
          <input
            v-model="editForm.summary"
            type="text"
            maxlength="500"
            class="h-10 w-full rounded-lg border border-subtle bg-page px-3.5 text-base md:text-sm text-primary focus:border-accent focus:outline-none"
          />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Domain') }}</label>
            <input
              v-model="editForm.domain"
              type="text"
              class="h-10 w-full rounded-lg border border-subtle bg-page px-3.5 text-base md:text-sm text-primary focus:border-accent focus:outline-none"
            />
          </div>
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

        <div>
          <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Description') }}</label>
          <textarea
            v-model="editForm.description"
            rows="4"
            class="w-full rounded-lg border border-subtle bg-page p-3 text-base md:text-sm text-primary focus:border-accent focus:outline-none"
          />
        </div>
      </form>

      <template #footer>
        <Button variant="secondary" size="sm" @click="isEditModalOpen = false">
          {{ t('Cancel') }}
        </Button>
        <Button
          type="submit"
          form="edit-dataset-form"
          variant="primary"
          size="sm"
          :disabled="updateMutation.isPending.value"
        >
          {{ updateMutation.isPending.value ? t('Saving...') : t('Save Changes') }}
        </Button>
      </template>
    </Modal>

    <!-- Delete Dataset Confirm Modal -->
    <Modal
      v-model:open="isDeleteModalOpen"
      :title="t('Delete Dataset')"
      size="sm"
    >
      <div class="space-y-3">
        <Alert v-if="deleteError" variant="danger">{{ deleteError }}</Alert>
        <p class="m-0 text-sm text-secondary">
          {{ t('Are you sure you want to delete this dataset? This action cannot be undone.') }}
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
          @click="handleDeleteDataset"
        >
          {{ deleteMutation.isPending.value ? t('Deleting...') : t('Delete Dataset') }}
        </Button>
      </template>
    </Modal>
  </div>
</template>

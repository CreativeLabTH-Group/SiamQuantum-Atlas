<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import {
  BookOpen,
  Calendar,
  Check,
  Copy,
  Database,
  ExternalLink,
  Lock,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-vue-next'
import {
  useAddBenchmarkCollaboratorMutation,
  useAttachBenchmarkTaskMutation,
  useAuthUserQuery,
  useBenchmarkDetailQuery,
  useBenchmarkLeaderboardQuery,
  useBenchmarkTasksQuery,
  useDatasetDetailQuery,
  useDatasetsQuery,
  useDeleteBenchmarkMutation,
  useDiscussionsQuery,
  useModelsQuery,
  useMyTeamsQuery,
  useRemoveBenchmarkCollaboratorMutation,
  useSubmitBenchmarkMutation,
  useUpdateBenchmarkMutation,
  useUpsertModelScoreMutation,
  type BenchmarkDescriptionSection,
  type BenchmarkProvenanceLink,
  type BenchmarkSubmission,
  type BenchmarkTask,
  type BenchmarkTaskInputType,
  type NotebookItem,
  type SuiteModelEntry,
  type SuiteTask,
} from '@/api/queries'
import DiscussionPanel from '@/components/DiscussionPanel.vue'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import DataExplorerSection from '@/components/ui/DataExplorerSection.vue'
import DetailPageLayout, {
  type DetailLinkItem,
  type DetailTabItem,
} from '@/components/ui/DetailPageLayout.vue'
import DetailSection from '@/components/ui/DetailSection.vue'
import EntityLink from '@/components/ui/EntityLink.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import HexBadge from '@/components/ui/HexBadge.vue'
import Input from '@/components/ui/Input.vue'
import MarkdownRenderer from '@/components/ui/MarkdownRenderer.vue'
import Modal from '@/components/ui/Modal.vue'
import SearchInput from '@/components/ui/SearchInput.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import SlideOverDrawer from '@/components/ui/SlideOverDrawer.vue'
import TableOfContents, { type TocItem } from '@/components/ui/TableOfContents.vue'
import { SegmentedToggle } from '@/components/ui'
import { plainTextSummary } from '@/lib/markdownText'
import { getTagVariant } from '@/lib/tagStyle'
import { t } from '@/composables/useLocale'
import { formatDate, formatDateTime } from '@/lib/format'

const VALID_LEGACY_TABS = new Set(['overview', 'data', 'code', 'discussion', 'leaderboard', 'rules'])
const SUITE_BASE_TABS = new Set(['leaderboard', 'discussion'])
const SUITE_EDIT_TABS = new Set(['leaderboard', 'discussion', 'settings'])

type CollaboratorRow = {
  user_id: string
  display_name: string
  handle: string | null
  avatar_url: string | null
  role: string
}

type LinkedExplorerVersion = {
  id?: number
  version_tag: string
  file_name: string
  size_bytes: number | null
  row_count: number | null
  schema: { format?: string; columns?: string[]; [key: string]: unknown } | null
  sha256: string
  download_url: string | null
  content_type?: string | null
  created_at?: string | null
}

const route = useRoute()
const router = useRouter()
const slug = computed(() => String(route.params.slug ?? ''))
const owner = computed(() => (typeof route.query.owner === 'string' ? route.query.owner : undefined))

const { data: authUser } = useAuthUserQuery()
const isSignedIn = computed(() => Boolean(authUser.value))
const { data: myTeams } = useMyTeamsQuery(isSignedIn)
const acceptedTeams = computed(() => (myTeams.value ?? []).filter((m) => m.status === 'accepted'))
const selectedTeamId = ref<number | null>(null)

const { data: benchmark, isPending, isError, error } = useBenchmarkDetailQuery(slug, owner)
const { data: leaderboardData, isPending: isLbPending } = useBenchmarkLeaderboardQuery(slug, owner)
const submitMutation = useSubmitBenchmarkMutation()

const benchmarkId = computed<number | undefined>(() => benchmark.value?.id)
const { data: discussionData } = useDiscussionsQuery('benchmark', benchmarkId)
const discussionThreadCount = computed(() => discussionData.value?.threads.length ?? 0)

const isSuite = computed(() => benchmark.value?.task_type === 'suite')
const isAdmin = computed(() => authUser.value?.role === 'admin')
const isBenchmarkOwner = computed(() => {
  const current = benchmark.value
  const user = authUser.value
  if (!current || !user) return false
  return user.id === current.owner_id || user.id === current.owner?.id
})
const canManageCollaborators = computed(
  () => Boolean(authUser.value) && (isAdmin.value || isBenchmarkOwner.value)
)
const canEdit = computed(() => {
  const current = benchmark.value
  const user = authUser.value
  if (!current || !user) return false
  if (isAdmin.value || isBenchmarkOwner.value) return true
  return (current.collaborators ?? []).some(
    (member) => member.user_id === user.id || member.user?.id === user.id
  )
})

function allowedTabs(): Set<string> {
  if (isSuite.value) return canEdit.value ? SUITE_EDIT_TABS : SUITE_BASE_TABS
  return VALID_LEGACY_TABS
}

const defaultTab = computed(() => (isSuite.value ? 'leaderboard' : 'overview'))
const activeTab = ref<string>(
  typeof route.query.tab === 'string' ? route.query.tab : 'overview'
)
const showSubmitDrawer = ref(false)

watch(
  [benchmark, canEdit, () => route.query.tab, () => route.hash],
  () => {
    if (!benchmark.value) return
    const allowed = allowedTabs()
    const qTab = typeof route.query.tab === 'string' ? route.query.tab : ''
    if (qTab && allowed.has(qTab)) {
      activeTab.value = qTab
      return
    }
    if (route.hash === '#discussions' && allowed.has('discussion')) {
      activeTab.value = 'discussion'
      return
    }
    if (!qTab || !allowed.has(activeTab.value)) {
      activeTab.value = defaultTab.value
    }
  },
  { immediate: true }
)

function setActiveTab(tabId: string) {
  const allowed = allowedTabs()
  const next = allowed.has(tabId) ? tabId : defaultTab.value
  activeTab.value = next
  router.replace({
    query: {
      ...route.query,
      tab: next === defaultTab.value ? undefined : next,
    },
  })
}

function openSubmitPanel() {
  showSubmitDrawer.value = true
  setActiveTab('leaderboard')
}

const linkedDatasetSlug = computed(() => benchmark.value?.dataset?.slug ?? '')
const { data: linkedDatasetDetail } = useDatasetDetailQuery(linkedDatasetSlug)
const linkedDataset = computed(() => linkedDatasetDetail.value?.dataset ?? null)
const linkedDatasetHref = computed(() =>
  linkedDatasetSlug.value ? `/datasets/${encodeURIComponent(linkedDatasetSlug.value)}` : ''
)
const fallbackLinkedVersion = computed<LinkedExplorerVersion | null>(() => {
  const dataset = benchmark.value?.dataset
  if (!dataset?.slug) return null
  const version = benchmark.value?.dataset_version
  const tag = version?.version_tag || dataset.latest_version || 'latest'
  return {
    version_tag: tag,
    file_name: version?.file_name || 'dataset-artifact',
    size_bytes: null,
    row_count: null,
    schema: null,
    sha256: version?.sha256 || '',
    download_url: `/api/datasets/${encodeURIComponent(dataset.slug)}/versions/${encodeURIComponent(tag)}/download`,
    content_type: null,
  }
})
const linkedExplorerVersions = computed<LinkedExplorerVersion[]>(() => {
  const real = linkedDatasetDetail.value?.versions ?? []
  if (real.length > 0) return real
  return fallbackLinkedVersion.value ? [fallbackLinkedVersion.value] : []
})
const selectedDataVersionTag = ref('')
watch(
  [
    linkedExplorerVersions,
    () => benchmark.value?.dataset_version?.version_tag ?? '',
    () => benchmark.value?.dataset?.latest_version ?? '',
  ],
  ([list, pinned, latest]) => {
    if (list.length === 0) {
      selectedDataVersionTag.value = ''
      return
    }
    if (
      selectedDataVersionTag.value &&
      list.some((version) => version.version_tag === selectedDataVersionTag.value)
    ) {
      return
    }
    const preferred = pinned || latest
    if (preferred && list.some((version) => version.version_tag === preferred)) {
      selectedDataVersionTag.value = preferred
      return
    }
    selectedDataVersionTag.value = list[0].version_tag
  },
  { immediate: true }
)
const dataExplorerDescription = computed(() => linkedDataset.value?.description || '')
const dataExplorerSummary = computed(
  () => linkedDataset.value?.summary || benchmark.value?.description || null
)
const dataExplorerTags = computed(() => {
  const ds = linkedDataset.value
  if (!ds) return []
  return Array.from(new Set([ds.domain, ds.license, ds.visibility].filter(Boolean)))
})

function handleDataVersionSelect(tag: string) {
  selectedDataVersionTag.value = tag
}

const subTitle = ref('')
const subNotes = ref('')
const subFile = ref<File | null>(null)
const submitError = ref('')
const lastSubmission = ref<BenchmarkSubmission | null>(null)

const deadlinePassed = computed(() => {
  if (!benchmark.value?.ends_at) return false
  const ts = Date.parse(benchmark.value.ends_at)
  return !Number.isNaN(ts) && ts < Date.now()
})

const notStartedYet = computed(() => {
  if (!benchmark.value?.starts_at) return false
  const ts = Date.parse(benchmark.value.starts_at)
  return !Number.isNaN(ts) && ts > Date.now()
})

const usedInCourses = computed(() => benchmark.value?.used_in_courses ?? [])

const tocItems = computed<TocItem[]>(() => {
  if (!benchmark.value) return []
  const items: TocItem[] = [
    { id: 'overview', label: t('Overview') },
    { id: 'evaluation', label: t('Evaluation') },
  ]
  if (benchmark.value.dataset?.slug) {
    items.push({ id: 'dataset', label: t('Benchmark Dataset') })
  }
  if (benchmark.value.starts_at || benchmark.value.ends_at) {
    items.push({ id: 'timeline', label: t('Timeline') })
  }
  if (usedInCourses.value.length > 0) {
    items.push({ id: 'used-in-courses', label: t('Used in courses') })
  }
  items.push({ id: 'submit', label: t('Submit your solution') })
  return items
})

const collapsedSections = ref<Record<string, boolean>>({})

const allCollapsed = computed(
  () =>
    tocItems.value.length > 0 &&
    tocItems.value.every((item) => Boolean(collapsedSections.value[item.id]))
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

function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  subFile.value = input.files?.[0] ?? null
}

async function handleSubmit() {
  submitError.value = ''
  lastSubmission.value = null
  if (!subTitle.value.trim()) {
    submitError.value = t('Submission title is required.')
    return
  }
  if (!subFile.value) {
    submitError.value = t('Please select a submission file (CSV, TSV, JSON, JSONL, or QASM).')
    return
  }
  try {
    lastSubmission.value = await submitMutation.mutateAsync({
      slug: slug.value,
      owner: owner.value,
      title: subTitle.value,
      notes: subNotes.value,
      team_id: selectedTeamId.value,
      file: subFile.value,
    })
    subTitle.value = ''
    subNotes.value = ''
    subFile.value = null
  } catch (err: unknown) {
    submitError.value = err instanceof Error ? err.message : t('Submission failed.')
  }
}

const entries = computed(() => leaderboardData.value?.items ?? [])

const { data: attachedNotebooks, isPending: isNotebooksPending } = useQuery({
  queryKey: computed(() => ['notebooks', 'benchmark', benchmark.value?.id ?? null]),
  enabled: computed(() => Boolean(benchmark.value?.id)),
  queryFn: async () => {
    const id = benchmark.value!.id
    const res = await fetch(`/api/notebooks?benchmark_id=${encodeURIComponent(String(id))}&limit=50`)
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.ok) throw new Error(json?.error?.message || t('Failed to load notebooks'))
    return (json.data.items as NotebookItem[]).filter((nb) => nb.benchmark_id === id)
  },
})

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message
  return fallback
}

function errorCode(err: unknown): string | null {
  if (!err || typeof err !== 'object' || !('code' in err)) return null
  const code = (err as { code?: unknown }).code
  return typeof code === 'string' ? code : null
}

function initials(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return '?'
  const parts = trimmed.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0]?.charAt(0) ?? ''}${parts[1]?.charAt(0) ?? ''}`.toUpperCase()
  }
  return trimmed.slice(0, 2).toUpperCase()
}

function roleVariant(role: string): 'coral' | 'blue' | 'neutral' {
  if (role === 'owner') return 'coral'
  if (role === 'editor') return 'blue'
  return 'neutral'
}

function safeExternalUrl(url: string): string | null {
  const trimmed = url.trim()
  return /^https?:\/\//i.test(trimmed) ? trimmed : null
}

function formatScore(score: number | undefined | null): string {
  if (score === undefined || score === null || !Number.isFinite(score)) return '—'
  return Number.isInteger(score) ? String(score) : String(Number(score.toFixed(4)))
}

function formatAvgRank(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return value.toFixed(2)
}

function taskScore(entry: SuiteModelEntry, taskId: number) {
  return entry.scores[String(taskId)]
}

const ownerDisplayName = computed(
  () =>
    benchmark.value?.owner?.display_name ||
    benchmark.value?.owner?.organization ||
    benchmark.value?.owner_id ||
    'SiamQuantum'
)

const hostName = computed(() => {
  const current = benchmark.value
  if (!current) return 'SiamQuantum'
  if (current.owner_handle) return `@${current.owner_handle}`
  return ownerDisplayName.value
})

const hostAvatar = computed(
  () => benchmark.value?.owner?.avatar || benchmark.value?.owner?.avatar_url || undefined
)

const headerDescription = computed(() => {
  const current = benchmark.value
  if (!current) return ''
  return (
    current.subtitle?.trim() ||
    plainTextSummary(current.description, 180) ||
    (isSuite.value
      ? t('A collection of tasks used to measure and compare model performance.')
      : t('Deterministic quantum benchmark challenge.'))
  )
})

const metaLine = computed(() => {
  const current = benchmark.value
  if (!current) return ''
  const updated = `${t('Updated')} ${formatDate(current.updated_at)}`
  if (isSuite.value) {
    return `${updated} · v${current.version}`
  }
  const parts = [
    current.task_type.toUpperCase(),
    `${current.metric_name.toUpperCase()} (${current.metric_direction.toUpperCase()})`,
    `${current.submission_count} ${t('submissions')}`,
  ]
  if (typeof current.participant_count === 'number') {
    parts.push(`${current.participant_count} ${t('participants')}`)
  }
  parts.push(updated, `v${current.version}`)
  return parts.join(' · ')
})

const headerLinks = computed<DetailLinkItem[]>(() => {
  if (isSuite.value) {
    const links: DetailLinkItem[] = [
      { label: t('Leaderboard'), icon: 'leaderboard', tab: 'leaderboard' },
    ]
    if (canEdit.value) {
      links.push({ label: t('Settings'), icon: 'report', tab: 'settings' })
    }
    return links
  }
  const links: DetailLinkItem[] = []
  if (linkedDatasetHref.value) {
    links.push({ label: t('Dataset'), icon: 'dataset', to: linkedDatasetHref.value })
  }
  links.push({ label: t('Notebooks'), icon: 'code', tab: 'code' })
  links.push({ label: t('Leaderboard'), icon: 'leaderboard', tab: 'leaderboard' })
  links.push({ label: t('Rules'), icon: 'report', tab: 'rules' })
  return links
})

const tabs = computed<DetailTabItem[]>(() => {
  if (isSuite.value) {
    const items: DetailTabItem[] = [
      { id: 'leaderboard', label: t('Leaderboard') },
      { id: 'discussion', label: t('Discussion'), count: discussionThreadCount.value },
    ]
    if (canEdit.value) {
      items.push({ id: 'settings', label: t('Settings') })
    }
    return items
  }
  return [
    { id: 'overview', label: t('Overview') },
    { id: 'data', label: t('Data') },
    { id: 'code', label: t('Code'), count: attachedNotebooks.value?.length },
    { id: 'discussion', label: t('Discussion') },
    { id: 'leaderboard', label: t('Leaderboard'), count: entries.value.length },
    { id: 'rules', label: t('Rules') },
  ]
})

const newNotebookQuery = computed(() => {
  const query: Record<string, string> = { new: '1' }
  if (benchmark.value?.id) query.benchmarkId = String(benchmark.value.id)
  if (benchmark.value?.dataset?.id) query.datasetId = String(benchmark.value.dataset.id)
  return query
})

const updateMutation = useUpdateBenchmarkMutation()
const deleteMutation = useDeleteBenchmarkMutation()
const attachTaskMutation = useAttachBenchmarkTaskMutation()
const upsertScoreMutation = useUpsertModelScoreMutation()
const addCollaboratorMutation = useAddBenchmarkCollaboratorMutation()
const removeCollaboratorMutation = useRemoveBenchmarkCollaboratorMutation()

const isEditingHeader = ref(false)
const headerTitleDraft = ref('')
const headerSubtitleDraft = ref('')
const headerEditError = ref('')
const savingHeader = ref(false)

function startHeaderEdit() {
  const current = benchmark.value
  if (!current) return
  headerTitleDraft.value = current.title
  headerSubtitleDraft.value = current.subtitle ?? ''
  headerEditError.value = ''
  isEditingHeader.value = true
}

function cancelHeaderEdit() {
  isEditingHeader.value = false
  headerEditError.value = ''
}

async function saveHeaderEdit() {
  const title = headerTitleDraft.value.trim()
  if (!title) {
    headerEditError.value = t('Title is required.')
    return
  }
  savingHeader.value = true
  headerEditError.value = ''
  try {
    await updateMutation.mutateAsync({
      slug: slug.value,
      owner: owner.value,
      title,
      subtitle: headerSubtitleDraft.value.trim(),
    })
    isEditingHeader.value = false
  } catch (err: unknown) {
    headerEditError.value = errorMessage(err, t('Failed to update benchmark.'))
  } finally {
    savingHeader.value = false
  }
}

const suiteTasks = computed<SuiteTask[]>(() => {
  const suite = leaderboardData.value?.suite
  if (suite) return suite.tasks
  return (benchmark.value?.tasks ?? []).map((task) => ({
    id: task.id,
    slug: task.slug,
    title: task.title,
    description: task.description,
    task_type: task.task_type,
    metric_name: task.metric_name,
    metric_direction: task.metric_direction,
    sort_order: task.sort_order ?? 0,
  }))
})

const suiteModels = computed<SuiteModelEntry[]>(() => leaderboardData.value?.suite?.models ?? [])
const attachedTaskIds = computed(() => new Set(suiteTasks.value.map((task) => task.id)))

const isEditingDescription = ref(false)
const descriptionDraft = ref('')
const descriptionError = ref('')
const savingDescription = ref(false)

function startDescriptionEdit() {
  descriptionDraft.value = benchmark.value?.description ?? ''
  descriptionError.value = ''
  isEditingDescription.value = true
}

function cancelDescriptionEdit() {
  isEditingDescription.value = false
  descriptionError.value = ''
}

async function saveDescription() {
  savingDescription.value = true
  descriptionError.value = ''
  try {
    await updateMutation.mutateAsync({
      slug: slug.value,
      owner: owner.value,
      description: descriptionDraft.value.trim() || null,
    })
    isEditingDescription.value = false
  } catch (err: unknown) {
    descriptionError.value = errorMessage(err, t('Failed to update description.'))
  } finally {
    savingDescription.value = false
  }
}

const descriptionSections = computed<BenchmarkDescriptionSection[]>(() =>
  (benchmark.value?.description_sections ?? []).map((section, index) => ({
    id: section.id || `section-${index}`,
    title: section.title,
    body: section.body,
  }))
)

const sectionEditorOpen = ref(false)
const sectionEditorId = ref<string | null>(null)
const sectionTitleDraft = ref('')
const sectionBodyDraft = ref('')
const sectionError = ref('')
const savingSections = ref(false)

function newSectionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `section-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function startAddSection() {
  sectionEditorId.value = null
  sectionTitleDraft.value = ''
  sectionBodyDraft.value = ''
  sectionError.value = ''
  sectionEditorOpen.value = true
}

function startEditSection(section: BenchmarkDescriptionSection) {
  sectionEditorId.value = section.id
  sectionTitleDraft.value = section.title
  sectionBodyDraft.value = section.body
  sectionError.value = ''
  sectionEditorOpen.value = true
}

function cancelSectionEditor() {
  sectionEditorOpen.value = false
  sectionEditorId.value = null
  sectionError.value = ''
}

async function persistSections(next: BenchmarkDescriptionSection[]): Promise<boolean> {
  savingSections.value = true
  sectionError.value = ''
  try {
    await updateMutation.mutateAsync({
      slug: slug.value,
      owner: owner.value,
      description_sections: next,
    })
    return true
  } catch (err: unknown) {
    sectionError.value = errorMessage(err, t('Failed to update sections.'))
    return false
  } finally {
    savingSections.value = false
  }
}

async function saveSectionEditor() {
  const title = sectionTitleDraft.value.trim()
  const body = sectionBodyDraft.value.trim()
  if (!title || !body) {
    sectionError.value = t('Section title and body are required.')
    return
  }
  const current = descriptionSections.value
  const next: BenchmarkDescriptionSection[] = sectionEditorId.value
    ? current.map((section) =>
        section.id === sectionEditorId.value ? { id: section.id, title, body } : section
      )
    : [...current, { id: newSectionId(), title, body }]
  const ok = await persistSections(next)
  if (ok) {
    sectionEditorOpen.value = false
    sectionEditorId.value = null
  }
}

async function removeSection(sectionId: string) {
  const next = descriptionSections.value.filter((section) => section.id !== sectionId)
  const ok = await persistSections(next)
  if (ok && sectionEditorId.value === sectionId) {
    sectionEditorOpen.value = false
    sectionEditorId.value = null
  }
}

const collaboratorRows = computed<CollaboratorRow[]>(() => {
  const current = benchmark.value
  if (!current) return []
  const ownerId = current.owner_id || current.owner?.id || ''
  const rows: CollaboratorRow[] = []
  const seen = new Set<string>()
  for (const member of current.collaborators ?? []) {
    if (!member.user_id || seen.has(member.user_id)) continue
    const isOwnerRow = member.role === 'owner' || (Boolean(ownerId) && member.user_id === ownerId)
    seen.add(member.user_id)
    rows.push({
      user_id: member.user_id,
      display_name: isOwnerRow
        ? current.owner?.display_name || member.user.display_name || member.user_id
        : member.user.display_name || member.user_id,
      handle: isOwnerRow
        ? current.owner_handle ?? member.user.handle ?? null
        : member.user.handle ?? null,
      avatar_url: isOwnerRow
        ? current.owner?.avatar || current.owner?.avatar_url || member.user.avatar_url || null
        : member.user.avatar_url,
      role: isOwnerRow ? 'owner' : member.role || 'editor',
    })
  }
  if (ownerId && !seen.has(ownerId)) {
    rows.unshift({
      user_id: ownerId,
      display_name: current.owner?.display_name || ownerId,
      handle: current.owner_handle ?? null,
      avatar_url: current.owner?.avatar || current.owner?.avatar_url || null,
      role: 'owner',
    })
  }
  rows.sort((a, b) => (a.role === 'owner' ? 0 : 1) - (b.role === 'owner' ? 0 : 1))
  return rows
})

const collaboratorsDrawerOpen = ref(false)
const newCollaboratorIdentifier = ref('')
const newCollaboratorRole = ref<'editor' | 'viewer'>('editor')
const collaboratorError = ref('')
const savingCollaborator = ref(false)
const removingCollaboratorId = ref<string | null>(null)

function openCollaboratorsDrawer() {
  newCollaboratorIdentifier.value = ''
  newCollaboratorRole.value = 'editor'
  collaboratorError.value = ''
  collaboratorsDrawerOpen.value = true
}

function closeCollaboratorsDrawer() {
  if (savingCollaborator.value || removingCollaboratorId.value !== null) return
  collaboratorsDrawerOpen.value = false
}

async function addCollaborator() {
  const identifier = newCollaboratorIdentifier.value.trim()
  if (!identifier) {
    collaboratorError.value = t('Enter a handle or email address.')
    return
  }
  savingCollaborator.value = true
  collaboratorError.value = ''
  try {
    await addCollaboratorMutation.mutateAsync({
      slug: slug.value,
      owner: owner.value,
      identifier,
      role: newCollaboratorRole.value,
    })
    newCollaboratorIdentifier.value = ''
    newCollaboratorRole.value = 'editor'
  } catch (err: unknown) {
    collaboratorError.value = errorMessage(err, t('Failed to add collaborator.'))
  } finally {
    savingCollaborator.value = false
  }
}

async function removeCollaborator(userId: string) {
  removingCollaboratorId.value = userId
  collaboratorError.value = ''
  try {
    await removeCollaboratorMutation.mutateAsync({
      slug: slug.value,
      owner: owner.value,
      userId,
    })
  } catch (err: unknown) {
    collaboratorError.value = errorMessage(err, t('Failed to remove collaborator.'))
  } finally {
    removingCollaboratorId.value = null
  }
}

const citationUrl = computed(() => {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/benchmarks/${slug.value}`
})

const citationOwner = computed(() => {
  const current = benchmark.value
  if (!current) return ''
  if (current.owner_handle) return `@${current.owner_handle}`
  return current.owner?.display_name || current.owner?.organization || current.owner_id || 'SiamQuantum'
})

const citationYear = computed(() => {
  const created = benchmark.value?.created_at
  const date = created ? new Date(created) : null
  if (date && !Number.isNaN(date.getTime())) return date.getFullYear()
  return new Date().getFullYear()
})

const autoCitation = computed(() => {
  const current = benchmark.value
  if (!current) return ''
  return `${citationOwner.value}. ${current.title}. ${citationUrl.value}, ${citationYear.value}.`
})

const displayCitation = computed(
  () => benchmark.value?.citation_text?.trim() || autoCitation.value
)

const isEditingCitation = ref(false)
const citationDraft = ref('')
const citationError = ref('')
const savingCitation = ref(false)

function startCitationEdit() {
  citationDraft.value = benchmark.value?.citation_text ?? ''
  citationError.value = ''
  isEditingCitation.value = true
}

function cancelCitationEdit() {
  isEditingCitation.value = false
  citationError.value = ''
}

async function saveCitation() {
  savingCitation.value = true
  citationError.value = ''
  try {
    await updateMutation.mutateAsync({
      slug: slug.value,
      owner: owner.value,
      citation_text: citationDraft.value.trim(),
    })
    isEditingCitation.value = false
  } catch (err: unknown) {
    citationError.value = errorMessage(err, t('Failed to update citation.'))
  } finally {
    savingCitation.value = false
  }
}

const bibtexOpen = ref(false)
const bibtexCopied = ref(false)
const bibtexError = ref('')

const bibtexText = computed(() => {
  const current = benchmark.value
  if (!current) return ''
  const author = current.owner?.display_name || current.owner?.organization || current.owner_id || 'SiamQuantum'
  return [
    `@misc{benchmark_${current.slug},`,
    `  author = {${author}},`,
    `  title = {${current.title}},`,
    `  year = {${citationYear.value}},`,
    `  howpublished = {\\url{${citationUrl.value}}}`,
    '}',
  ].join('\n')
})

function openBibtexModal() {
  bibtexCopied.value = false
  bibtexError.value = ''
  bibtexOpen.value = true
}

function closeBibtexModal() {
  bibtexOpen.value = false
  bibtexCopied.value = false
  bibtexError.value = ''
}

async function copyBibtex() {
  bibtexError.value = ''
  try {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      throw new Error(t('Clipboard is not available in this browser.'))
    }
    await navigator.clipboard.writeText(bibtexText.value)
    bibtexCopied.value = true
  } catch (err: unknown) {
    bibtexCopied.value = false
    bibtexError.value = errorMessage(
      err,
      t('Could not copy to clipboard. Select the text and copy it manually.')
    )
  }
}

const provenanceDrawerOpen = ref(false)
const sourcesDraft = ref<BenchmarkProvenanceLink[]>([])
const citationsDraft = ref<BenchmarkProvenanceLink[]>([])
const provenanceError = ref('')
const savingProvenance = ref(false)

function cloneLinks(links: BenchmarkProvenanceLink[] | undefined): BenchmarkProvenanceLink[] {
  return (links ?? []).map((link) => ({ label: link.label, url: link.url }))
}

function openProvenanceDrawer() {
  const current = benchmark.value
  sourcesDraft.value = cloneLinks(current?.provenance_sources)
  citationsDraft.value = cloneLinks(current?.provenance_citations)
  provenanceError.value = ''
  provenanceDrawerOpen.value = true
}

function closeProvenanceDrawer() {
  if (savingProvenance.value) return
  provenanceDrawerOpen.value = false
}

function addSourceRow() {
  sourcesDraft.value.push({ label: '', url: '' })
}

function addCitationRow() {
  citationsDraft.value.push({ label: '', url: '' })
}

function removeSourceRow(index: number) {
  sourcesDraft.value.splice(index, 1)
}

function removeCitationRow(index: number) {
  citationsDraft.value.splice(index, 1)
}

function normalizeProvenanceLinks(rows: BenchmarkProvenanceLink[]): BenchmarkProvenanceLink[] | null {
  const cleaned: BenchmarkProvenanceLink[] = []
  for (const row of rows) {
    const label = row.label.trim()
    const url = row.url.trim()
    if (!label && !url) continue
    if (!label || !url) {
      provenanceError.value = t('Each entry needs both a label and a URL.')
      return null
    }
    cleaned.push({ label, url })
  }
  return cleaned
}

async function saveProvenance() {
  provenanceError.value = ''
  const sources = normalizeProvenanceLinks(sourcesDraft.value)
  if (!sources) return
  const citations = normalizeProvenanceLinks(citationsDraft.value)
  if (!citations) return
  savingProvenance.value = true
  try {
    await updateMutation.mutateAsync({
      slug: slug.value,
      owner: owner.value,
      provenance_sources: sources,
      provenance_citations: citations,
    })
    provenanceDrawerOpen.value = false
  } catch (err: unknown) {
    provenanceError.value = errorMessage(err, t('Failed to update provenance.'))
  } finally {
    savingProvenance.value = false
  }
}

const visibilitySaving = ref(false)
const settingsError = ref('')
const settingsErrorIsNotReady = ref(false)
const visibilityOptions = computed(() => [
  { value: 'private', label: t('Private') },
  { value: 'public', label: t('Public') },
])

const publishBlockerHint = computed(() => {
  const current = benchmark.value
  if (!current || current.visibility === 'public') return ''
  if (suiteTasks.value.length === 0 && !current.dataset) {
    return t('Attach at least one task before publishing this benchmark.')
  }
  return ''
})

async function updateVisibility(next: string) {
  const current = benchmark.value
  if (!current || visibilitySaving.value) return
  const visibility = next === 'public' ? 'public' : 'private'
  if (visibility === current.visibility) return
  settingsError.value = ''
  settingsErrorIsNotReady.value = false
  visibilitySaving.value = true
  try {
    await updateMutation.mutateAsync({
      slug: slug.value,
      owner: owner.value,
      visibility,
    })
  } catch (err: unknown) {
    settingsErrorIsNotReady.value = errorCode(err) === 'benchmark_not_ready'
    settingsError.value = errorMessage(err, t('Failed to update visibility.'))
  } finally {
    visibilitySaving.value = false
  }
}

const deleteModalOpen = ref(false)
const deleteError = ref('')
const deleting = ref(false)

function openDeleteModal() {
  deleteError.value = ''
  deleteModalOpen.value = true
}

function closeDeleteModal() {
  if (deleting.value) return
  deleteModalOpen.value = false
  deleteError.value = ''
}

function handleDeleteModalOpen(value: boolean) {
  if (value) {
    deleteModalOpen.value = true
  } else {
    closeDeleteModal()
  }
}

async function confirmDelete() {
  deleting.value = true
  deleteError.value = ''
  try {
    await deleteMutation.mutateAsync({
      slug: slug.value,
      owner: owner.value,
    })
    deleteModalOpen.value = false
    await router.push('/benchmarks')
  } catch (err: unknown) {
    deleteError.value = errorMessage(err, t('Failed to delete benchmark.'))
  } finally {
    deleting.value = false
  }
}

const newTaskDrawerOpen = ref(false)
const newTaskTitle = ref('')
const newTaskDescription = ref('')
const newTaskType = ref<BenchmarkTaskInputType>('classification')
const newTaskMetricName = ref('accuracy')
const newTaskDirection = ref<'asc' | 'desc'>('desc')
const newTaskDatasetId = ref('')
const newTaskVisibility = ref<'private' | 'public'>('private')
const newTaskError = ref('')
const savingNewTask = ref(false)

const taskTypeOptions = computed<Array<{ value: BenchmarkTaskInputType; label: string }>>(() => [
  { value: 'classification', label: t('Classification') },
  { value: 'regression', label: t('Regression') },
  { value: 'qasm', label: t('OpenQASM') },
  { value: 'other', label: t('Other') },
])

const taskMetricDefaults: Record<BenchmarkTaskInputType, string> = {
  classification: 'accuracy',
  regression: 'rmse',
  qasm: 'gate_count',
  other: 'score',
}

watch(newTaskType, (next, prev) => {
  if (!newTaskMetricName.value.trim() || newTaskMetricName.value === taskMetricDefaults[prev]) {
    newTaskMetricName.value = taskMetricDefaults[next]
  }
})

const datasetParams = ref({ page: 1, limit: 50 })
const {
  data: datasetsData,
  isPending: isDatasetsPending,
  isError: isDatasetsError,
  error: datasetsError,
} = useDatasetsQuery(datasetParams, computed(() => newTaskDrawerOpen.value))

function resetNewTaskForm() {
  newTaskTitle.value = ''
  newTaskDescription.value = ''
  newTaskType.value = 'classification'
  newTaskMetricName.value = 'accuracy'
  newTaskDirection.value = 'desc'
  newTaskDatasetId.value = ''
  newTaskVisibility.value = 'private'
  newTaskError.value = ''
}

function openNewTaskDrawer() {
  resetNewTaskForm()
  newTaskDrawerOpen.value = true
}

function closeNewTaskDrawer() {
  if (savingNewTask.value) return
  newTaskDrawerOpen.value = false
}

async function submitNewTask() {
  newTaskError.value = ''
  const title = newTaskTitle.value.trim()
  const metricName = newTaskMetricName.value.trim()
  if (!title) {
    newTaskError.value = t('Task title is required.')
    return
  }
  if (!metricName) {
    newTaskError.value = t('Metric name is required.')
    return
  }
  savingNewTask.value = true
  try {
    await attachTaskMutation.mutateAsync({
      slug: slug.value,
      owner: owner.value,
      title,
      description: newTaskDescription.value.trim(),
      task_type: newTaskType.value,
      metric_name: metricName,
      metric_direction: newTaskDirection.value,
      dataset_id: newTaskDatasetId.value ? Number(newTaskDatasetId.value) : null,
      visibility: newTaskVisibility.value,
    })
    newTaskDrawerOpen.value = false
    resetNewTaskForm()
  } catch (err: unknown) {
    newTaskError.value = errorMessage(err, t('Failed to create task.'))
  } finally {
    savingNewTask.value = false
  }
}

const tasksDrawerOpen = ref(false)
const tasksDrawerScope = ref<'mine' | 'community'>('mine')
const tasksSearch = ref('')
const tasksDrawerError = ref('')
const attachingTaskId = ref<number | null>(null)
const tasksQueryParams = computed(() => ({
  scope: tasksDrawerScope.value,
  q: tasksSearch.value,
}))
const {
  data: tasksData,
  isPending: isTasksPending,
  isError: isTasksError,
  error: tasksQueryError,
  refetch: refetchTasks,
} = useBenchmarkTasksQuery(tasksQueryParams, computed(() => tasksDrawerOpen.value))

const tasksDrawerTitle = computed(() =>
  tasksDrawerScope.value === 'mine' ? t('Your Tasks') : t('Community Tasks')
)
const tasksDrawerDescription = computed(() =>
  tasksDrawerScope.value === 'mine'
    ? t('Select tasks you created to attach to this benchmark.')
    : t('Select a public task from the community to attach. Already attached tasks are marked.')
)
const tasksListError = computed(() => {
  if (tasksDrawerError.value) return tasksDrawerError.value
  if (isTasksError.value) {
    return tasksQueryError.value instanceof Error
      ? tasksQueryError.value.message
      : t('Failed to load tasks.')
  }
  return ''
})

function openTasksDrawer(scope: 'mine' | 'community') {
  tasksDrawerScope.value = scope
  tasksSearch.value = ''
  tasksDrawerError.value = ''
  tasksDrawerOpen.value = true
}

function closeTasksDrawer() {
  if (attachingTaskId.value !== null) return
  tasksDrawerOpen.value = false
}

function isTaskAttached(taskId: number): boolean {
  return attachedTaskIds.value.has(taskId)
}

async function attachExistingTask(task: BenchmarkTask) {
  if (isTaskAttached(task.id) || attachingTaskId.value !== null) return
  tasksDrawerError.value = ''
  attachingTaskId.value = task.id
  try {
    await attachTaskMutation.mutateAsync({
      slug: slug.value,
      owner: owner.value,
      task_id: task.id,
    })
  } catch (err: unknown) {
    tasksDrawerError.value = errorMessage(err, t('Failed to attach task.'))
  } finally {
    attachingTaskId.value = null
  }
}

const addScoreDrawerOpen = ref(false)
const scoreModelId = ref('')
const scoreTaskId = ref('')
const scoreValue = ref('')
const scoreNotes = ref('')
const scoreError = ref('')
const savingScore = ref(false)
const {
  data: modelsData,
  isPending: isModelsPending,
  isError: isModelsError,
  error: modelsError,
} = useModelsQuery()

function resetAddScoreForm() {
  scoreModelId.value = ''
  scoreTaskId.value = ''
  scoreValue.value = ''
  scoreNotes.value = ''
  scoreError.value = ''
}

function openAddScoreDrawer() {
  resetAddScoreForm()
  if (suiteTasks.value.length > 0) {
    scoreTaskId.value = String(suiteTasks.value[0]?.id ?? '')
  }
  addScoreDrawerOpen.value = true
}

function closeAddScoreDrawer() {
  if (savingScore.value) return
  addScoreDrawerOpen.value = false
}

async function submitModelScore() {
  scoreError.value = ''
  const modelId = Number(scoreModelId.value)
  const taskId = Number(scoreTaskId.value)
  const rawScore = scoreValue.value.trim()
  const score = rawScore === '' ? Number.NaN : Number(rawScore)
  if (!Number.isInteger(modelId) || modelId <= 0) {
    scoreError.value = t('Select a model.')
    return
  }
  if (!Number.isInteger(taskId) || taskId <= 0) {
    scoreError.value = t('Select a task.')
    return
  }
  if (!Number.isFinite(score)) {
    scoreError.value = t('Enter a numeric score.')
    return
  }
  savingScore.value = true
  try {
    await upsertScoreMutation.mutateAsync({
      slug: slug.value,
      owner: owner.value,
      task_id: taskId,
      model_id: modelId,
      score,
      notes: scoreNotes.value.trim(),
    })
    addScoreDrawerOpen.value = false
    resetAddScoreForm()
  } catch (err: unknown) {
    scoreError.value = errorMessage(err, t('Failed to record model score.'))
  } finally {
    savingScore.value = false
  }
}
</script>

<template>
  <div class="min-h-full w-full bg-sqa-canvas text-sqa-text-primary">
    <div v-if="isPending" class="py-6">
      <div class="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10 space-y-4">
        <Skeleton class="h-36 rounded-md" />
        <Skeleton class="h-80 rounded-md" />
      </div>
    </div>

    <div v-else-if="isError || !benchmark" class="py-6">
      <div class="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10">
        <Alert variant="danger" :title="t('Failed to load benchmark')">
          {{ error instanceof Error ? error.message : t('Benchmark not found') }}
        </Alert>
      </div>
    </div>

    <DetailPageLayout
      v-else
      back-to="/benchmarks"
      :back-label="t('Back to Benchmarks')"
      :title="benchmark.title"
      :description="headerDescription"
      :links="headerLinks"
      cover-image="/covers/competitions.jpg"
      :host-name="hostName"
      :host-avatar="hostAvatar"
      :author-to="benchmark.owner?.id ? `/researchers/${encodeURIComponent(benchmark.owner.id)}` : undefined"
      :meta-line="metaLine"
      :tabs="tabs"
      :active-tab="activeTab"
      :full-width="activeTab === 'data'"
      @update:active-tab="setActiveTab"
    >
      <template #title-actions>
        <Button
          v-if="canEdit && !isEditingHeader"
          variant="ghost"
          size="icon"
          class="rounded-full text-sqa-text-secondary"
          :aria-label="t('Edit title and subtitle')"
          :title="t('Edit title and subtitle')"
          @click="startHeaderEdit"
        >
          <Pencil class="h-4 w-4" />
        </Button>
      </template>

      <template #description>
        <div v-if="isEditingHeader" class="mt-3 max-w-2xl space-y-3">
          <Input
            v-model="headerTitleDraft"
            :label="t('Title')"
            required
          />
          <Input
            v-model="headerSubtitleDraft"
            :label="t('Subtitle')"
            :placeholder="t('Short one-line summary')"
          />
          <Alert v-if="headerEditError" variant="danger">{{ headerEditError }}</Alert>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              class="rounded-full min-h-10"
              :disabled="savingHeader"
              @click="saveHeaderEdit"
            >
              {{ savingHeader ? t('Saving...') : t('Save') }}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              class="rounded-full min-h-10"
              :disabled="savingHeader"
              @click="cancelHeaderEdit"
            >
              {{ t('Cancel') }}
            </Button>
          </div>
        </div>
        <p v-else-if="headerDescription" class="text-sm text-secondary mt-1.5 mb-0">
          {{ headerDescription }}
        </p>
      </template>

      <template #actions>
        <Badge :variant="getTagVariant(benchmark.visibility)" size="md">
          {{ benchmark.visibility === 'private' ? t('Private') : t('Public') }}
        </Badge>
        <Button
          v-if="!isSuite"
          variant="primary"
          size="sm"
          class="rounded-full min-h-10"
          @click="openSubmitPanel"
        >
          <Upload class="h-3.5 w-3.5" />
          {{ t('Submit Entry') }}
        </Button>
      </template>

      <template #default>
        <div
          v-if="benchmark.visibility === 'private'"
          class="mb-8 flex flex-wrap items-start justify-between gap-3 rounded-lg border border-subtle bg-sqa-surface px-4 py-3"
        >
          <div class="flex items-start gap-2.5">
            <Lock class="mt-0.5 h-4 w-4 shrink-0 text-sqa-text-primary" />
            <div>
              <p class="m-0 text-sm font-medium text-sqa-text-primary">
                {{ t('This benchmark version is Private') }}
              </p>
              <p class="m-0 mt-0.5 text-xs text-sqa-text-secondary">
                {{ t('Attach at least one task and record model scores before publishing.') }}
              </p>
            </div>
          </div>
          <Button
            v-if="isSuite && canEdit"
            variant="secondary"
            size="sm"
            class="rounded-full min-h-10"
            @click="setActiveTab('settings')"
          >
            {{ t('Open Settings') }}
          </Button>
        </div>

        <template v-if="isSuite">
          <div v-if="activeTab === 'leaderboard'">
            <section class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 class="m-0 mb-1 text-[20px] font-semibold text-primary">{{ t('Leaderboard') }}</h2>
                <p class="m-0 text-sm text-secondary">
                  {{ t('Compare models across every task in this benchmark.') }}
                </p>
              </div>
              <div v-if="suiteTasks.length > 0 && canEdit" class="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" class="rounded-full min-h-10" @click="openAddScoreDrawer">
                  <Plus class="h-3.5 w-3.5" />
                  {{ t('Add Model Score') }}
                </Button>
                <Button variant="secondary" size="sm" class="rounded-full min-h-10" @click="openNewTaskDrawer">
                  <Plus class="h-3.5 w-3.5" />
                  {{ t('Add Task') }}
                </Button>
              </div>
            </section>

            <EmptyState
              v-if="suiteTasks.length === 0"
              class="mt-6"
              :title="t('Build your benchmark')"
              :description="t('A benchmark is a collection of tasks used to measure and compare model performance. Add tasks and record model scores to build the leaderboard.')"
            >
              <template #action>
                <div class="flex flex-wrap items-center justify-center gap-2">
                  <Button variant="primary" size="sm" class="rounded-full min-h-10" @click="openNewTaskDrawer">
                    <Plus class="h-3.5 w-3.5" />
                    {{ t('New Task') }}
                  </Button>
                  <Button variant="secondary" size="sm" class="rounded-full min-h-10" @click="openTasksDrawer('mine')">
                    {{ t('Your Tasks') }}
                  </Button>
                  <Button variant="secondary" size="sm" class="rounded-full min-h-10" @click="openTasksDrawer('community')">
                    {{ t('Community Tasks') }}
                  </Button>
                </div>
              </template>
            </EmptyState>

            <section v-else class="mt-6">
              <div v-if="isLbPending" class="space-y-2">
                <Skeleton v-for="n in 3" :key="n" class="h-10 rounded-md" />
              </div>
              <EmptyState
                v-else-if="suiteModels.length === 0"
                :title="t('No model scores yet')"
                :description="t('Record model scores on attached tasks to compare models side by side.')"
              />
              <div v-else class="relative">
                <div class="overflow-x-auto border-t border-subtle">
                  <table class="w-full min-w-[640px] border-collapse text-left text-xs">
                    <thead class="border-b border-subtle">
                      <tr class="text-xs font-medium text-muted">
                        <th class="py-2.5 pl-0 pr-3 align-bottom">{{ t('Rank') }}</th>
                        <th class="py-2.5 pr-3 align-bottom">{{ t('Model') }}</th>
                        <th
                          v-for="task in suiteTasks"
                          :key="task.id"
                          class="min-w-[140px] px-3 py-2.5 align-bottom"
                        >
                          <div class="whitespace-normal font-medium text-primary">{{ task.title }}</div>
                          <div class="mt-0.5 whitespace-nowrap text-[11px] font-normal text-muted">
                            {{ task.metric_name }} ·
                            {{ task.metric_direction === 'asc' ? t('Lower is better') : t('Higher is better') }}
                          </div>
                        </th>
                        <th class="whitespace-nowrap px-3 py-2.5 align-bottom">{{ t('Tasks scored') }}</th>
                        <th class="whitespace-nowrap px-3 py-2.5 align-bottom">{{ t('Avg Rank') }}</th>
                        <th class="whitespace-nowrap py-2.5 pl-3 pr-0 align-bottom">{{ t('Wins') }}</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-subtle">
                      <tr
                        v-for="entry in suiteModels"
                        :key="entry.model.id"
                        class="transition-colors hover:bg-surface-hover"
                      >
                        <td class="py-3 pl-0 pr-3 font-semibold text-accent tabular-nums">
                          #{{ entry.rank }}
                        </td>
                        <td class="py-3 pr-3">
                          <RouterLink
                            v-if="entry.model.slug"
                            :to="{
                              path: `/models/${encodeURIComponent(entry.model.slug)}`,
                              query: entry.model.owner?.id ? { owner: entry.model.owner.id } : undefined,
                            }"
                            class="font-medium text-primary hover:text-accent hover:underline transition-colors no-underline"
                          >
                            {{ entry.model.title }}
                          </RouterLink>
                          <span v-else class="font-medium text-primary">{{ entry.model.title }}</span>
                          <div class="mt-0.5 text-[11px] text-muted">
                            {{ entry.model.owner?.display_name || t('Independent') }}
                          </div>
                        </td>
                        <td
                          v-for="task in suiteTasks"
                          :key="task.id"
                          class="px-3 py-3 tabular-nums text-primary"
                        >
                          <span :title="taskScore(entry, task.id)?.notes || undefined">
                            {{ formatScore(taskScore(entry, task.id)?.score) }}
                          </span>
                        </td>
                        <td class="px-3 py-3 tabular-nums text-secondary">
                          {{ entry.scored_tasks }}<span class="text-muted"> / {{ suiteTasks.length }}</span>
                        </td>
                        <td class="px-3 py-3 tabular-nums text-secondary">
                          {{ formatAvgRank(entry.avg_rank) }}
                        </td>
                        <td class="py-3 pl-3 pr-0 tabular-nums text-secondary">{{ entry.wins }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div
                  aria-hidden="true"
                  class="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-page to-transparent lg:hidden"
                />
              </div>
            </section>

            <section class="mt-10 border-t border-subtle pt-8">
              <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 class="m-0 text-[20px] font-semibold text-primary">{{ t('Description') }}</h2>
                <div v-if="canEdit" class="flex flex-wrap items-center gap-2">
                  <Button
                    v-if="!isEditingDescription"
                    variant="ghost"
                    size="sm"
                    class="rounded-full min-h-10"
                    @click="startDescriptionEdit"
                  >
                    <Pencil class="h-3.5 w-3.5" />
                    {{ t('Edit') }}
                  </Button>
                  <Button
                    v-if="!isEditingDescription && !sectionEditorOpen"
                    variant="secondary"
                    size="sm"
                    class="rounded-full min-h-10"
                    @click="startAddSection"
                  >
                    <Plus class="h-3.5 w-3.5" />
                    {{ t('Add Section') }}
                  </Button>
                </div>
              </div>

              <Alert v-if="descriptionError" variant="danger" class="mb-3">
                {{ descriptionError }}
              </Alert>

              <div v-if="isEditingDescription" class="max-w-3xl space-y-3">
                <textarea
                  v-model="descriptionDraft"
                  rows="6"
                  maxlength="20000"
                  :placeholder="t('Describe the benchmark, evaluation protocol, and intended use...')"
                  class="w-full rounded-md border border-subtle bg-sqa-surface-card p-3 text-base md:text-sm text-sqa-text-primary placeholder:text-sqa-text-muted transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <div class="flex flex-wrap items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    class="rounded-full min-h-10"
                    :disabled="savingDescription"
                    @click="saveDescription"
                  >
                    {{ savingDescription ? t('Saving...') : t('Save') }}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    class="rounded-full min-h-10"
                    :disabled="savingDescription"
                    @click="cancelDescriptionEdit"
                  >
                    {{ t('Cancel') }}
                  </Button>
                </div>
              </div>
              <div v-else>
                <MarkdownRenderer v-if="benchmark.description" :content="benchmark.description" />
                <p v-else class="m-0 text-sm text-secondary">{{ t('No description yet.') }}</p>
              </div>

              <Alert v-if="sectionError" variant="danger" class="mt-4 mb-3">
                {{ sectionError }}
              </Alert>

              <div v-if="sectionEditorOpen" class="mt-6 max-w-3xl space-y-3">
                <h3 class="m-0 text-sm font-semibold text-primary">
                  {{ sectionEditorId ? t('Edit section') : t('Add section') }}
                </h3>
                <Input
                  v-model="sectionTitleDraft"
                  :label="t('Section title')"
                  required
                />
                <div class="flex flex-col gap-1.5">
                  <label for="section-body-editor" class="text-xs font-medium text-secondary">
                    {{ t('Section body') }}
                  </label>
                  <textarea
                    id="section-body-editor"
                    v-model="sectionBodyDraft"
                    rows="5"
                    maxlength="20000"
                    :placeholder="t('Markdown content for this section')"
                    class="w-full rounded-md border border-subtle bg-sqa-surface-card p-3 text-base md:text-sm text-sqa-text-primary placeholder:text-sqa-text-muted transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    class="rounded-full min-h-10"
                    :disabled="savingSections"
                    @click="saveSectionEditor"
                  >
                    {{ savingSections ? t('Saving...') : t('Save section') }}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    class="rounded-full min-h-10"
                    :disabled="savingSections"
                    @click="cancelSectionEditor"
                  >
                    {{ t('Cancel') }}
                  </Button>
                </div>
              </div>

              <div v-if="descriptionSections.length > 0" class="mt-8 space-y-8">
                <div v-for="section in descriptionSections" :key="section.id">
                  <div class="mb-2 flex flex-wrap items-center justify-between gap-3">
                    <h3 class="m-0 text-[16px] font-semibold text-primary">{{ section.title }}</h3>
                    <div v-if="canEdit" class="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        class="rounded-full min-h-10"
                        :aria-label="t('Edit section')"
                        @click="startEditSection(section)"
                      >
                        <Pencil class="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        class="rounded-full text-danger min-h-10"
                        :aria-label="t('Remove section')"
                        :disabled="savingSections"
                        @click="removeSection(section.id)"
                      >
                        <Trash2 class="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  <MarkdownRenderer
                    v-if="!(sectionEditorOpen && sectionEditorId === section.id)"
                    :content="section.body"
                  />
                  <p v-else class="m-0 text-xs text-muted">
                    {{ t('Editing this section above.') }}
                  </p>
                </div>
              </div>
            </section>

            <section class="mt-8 space-y-8 border-t border-subtle pt-8">
              <h2 class="m-0 text-[20px] font-semibold text-primary">{{ t('Metadata') }}</h2>

              <div>
                <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <h3 class="m-0 text-[16px] font-semibold text-primary">
                    {{ t('Collaborators') }} ({{ collaboratorRows.length }})
                  </h3>
                  <Button
                    v-if="canManageCollaborators"
                    variant="secondary"
                    size="sm"
                    class="rounded-full min-h-10"
                    @click="openCollaboratorsDrawer"
                  >
                    <Pencil class="h-3.5 w-3.5" />
                    {{ t('Edit') }}
                  </Button>
                </div>
                <ul class="m-0 list-none divide-y divide-subtle border-t border-subtle p-0">
                  <li
                    v-for="member in collaboratorRows"
                    :key="member.user_id"
                    class="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div class="flex min-w-0 items-center gap-3">
                      <img
                        v-if="member.avatar_url"
                        :src="member.avatar_url"
                        :alt="member.display_name"
                        class="h-9 w-9 shrink-0 rounded-full bg-surface-card object-cover"
                      />
                      <div
                        v-else
                        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-card text-xs font-semibold text-sqa-text-primary"
                      >
                        {{ initials(member.display_name) }}
                      </div>
                      <div class="min-w-0">
                        <div class="truncate text-sm font-medium text-primary">
                          {{ member.display_name }}
                        </div>
                        <div v-if="member.handle" class="truncate text-xs text-muted">
                          @{{ member.handle }}
                        </div>
                      </div>
                    </div>
                    <Badge :variant="roleVariant(member.role)" size="sm">{{ member.role }}</Badge>
                  </li>
                </ul>
              </div>

              <div class="border-t border-subtle pt-6">
                <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <h3 class="m-0 text-[16px] font-semibold text-primary">{{ t('Citation') }}</h3>
                  <div class="flex flex-wrap items-center gap-2">
                    <Button variant="secondary" size="sm" class="rounded-full min-h-10" @click="openBibtexModal">
                      {{ t('Cite BibTeX') }}
                    </Button>
                    <Button
                      v-if="canEdit && !isEditingCitation"
                      variant="ghost"
                      size="sm"
                      class="rounded-full min-h-10"
                      @click="startCitationEdit"
                    >
                      <Pencil class="h-3.5 w-3.5" />
                      {{ t('Edit') }}
                    </Button>
                  </div>
                </div>
                <Alert v-if="citationError" variant="danger" class="mb-3">
                  {{ citationError }}
                </Alert>
                <div v-if="isEditingCitation" class="max-w-3xl space-y-3">
                  <textarea
                    v-model="citationDraft"
                    rows="3"
                    maxlength="20000"
                    :placeholder="t('Custom citation text')"
                    class="w-full rounded-md border border-subtle bg-sqa-surface-card p-3 text-base md:text-sm text-sqa-text-primary placeholder:text-sqa-text-muted transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                  <p class="m-0 text-xs text-muted">
                    {{ t('Leave blank to use the automatic citation.') }}
                  </p>
                  <div class="flex flex-wrap items-center gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      class="rounded-full min-h-10"
                      :disabled="savingCitation"
                      @click="saveCitation"
                    >
                      {{ savingCitation ? t('Saving...') : t('Save') }}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      class="rounded-full min-h-10"
                      :disabled="savingCitation"
                      @click="cancelCitationEdit"
                    >
                      {{ t('Cancel') }}
                    </Button>
                  </div>
                </div>
                <p
                  v-else
                  class="m-0 whitespace-pre-wrap break-words text-sm leading-relaxed text-secondary"
                >
                  {{ displayCitation }}
                </p>
              </div>

              <div class="border-t border-subtle pt-6">
                <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <h3 class="m-0 text-[16px] font-semibold text-primary">{{ t('Provenance') }}</h3>
                  <Button
                    v-if="canEdit"
                    variant="ghost"
                    size="sm"
                    class="rounded-full min-h-10"
                    @click="openProvenanceDrawer"
                  >
                    <Pencil class="h-3.5 w-3.5" />
                    {{ t('Edit') }}
                  </Button>
                </div>
                <div class="grid gap-6 sm:grid-cols-2">
                  <div>
                    <h4 class="m-0 mb-2 text-xs font-medium text-secondary">{{ t('Sources') }}</h4>
                    <ul
                      v-if="(benchmark.provenance_sources ?? []).length > 0"
                      class="m-0 list-none space-y-2 p-0"
                    >
                      <li
                        v-for="(link, index) in benchmark.provenance_sources ?? []"
                        :key="`source-${index}`"
                        class="text-sm"
                      >
                        <a
                          v-if="safeExternalUrl(link.url)"
                          :href="safeExternalUrl(link.url) ?? undefined"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="inline-flex items-start gap-1.5 break-all text-accent hover:underline no-underline transition-colors"
                        >
                          <span>{{ link.label }}</span>
                          <ExternalLink class="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        </a>
                        <span v-else class="break-all text-secondary">{{ link.label }} — {{ link.url }}</span>
                      </li>
                    </ul>
                    <p v-else class="m-0 text-sm text-secondary">{{ t('No sources listed.') }}</p>
                  </div>
                  <div>
                    <h4 class="m-0 mb-2 text-xs font-medium text-secondary">{{ t('Citations') }}</h4>
                    <ul
                      v-if="(benchmark.provenance_citations ?? []).length > 0"
                      class="m-0 list-none space-y-2 p-0"
                    >
                      <li
                        v-for="(link, index) in benchmark.provenance_citations ?? []"
                        :key="`citation-${index}`"
                        class="text-sm"
                      >
                        <a
                          v-if="safeExternalUrl(link.url)"
                          :href="safeExternalUrl(link.url) ?? undefined"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="inline-flex items-start gap-1.5 break-all text-accent hover:underline no-underline transition-colors"
                        >
                          <span>{{ link.label }}</span>
                          <ExternalLink class="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        </a>
                        <span v-else class="break-all text-secondary">{{ link.label }} — {{ link.url }}</span>
                      </li>
                    </ul>
                    <p v-else class="m-0 text-sm text-secondary">{{ t('No citations listed.') }}</p>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <div v-else-if="activeTab === 'discussion'">
            <div id="discussions" class="scroll-mt-20">
              <DiscussionPanel target-type="benchmark" :target-id="benchmark.id" />
            </div>
          </div>

          <div v-else-if="activeTab === 'settings'">
            <Alert v-if="!canEdit" variant="warning" :title="t('Permission required')">
              {{ t('Only the benchmark owner, a collaborator, or an admin can edit these settings.') }}
            </Alert>
            <template v-else>
              <section>
                <h2 class="m-0 mb-1 text-[20px] font-semibold text-primary">{{ t('Visibility') }}</h2>
                <p class="m-0 text-sm text-secondary">
                  {{ t('Private benchmarks are visible only to you and your collaborators. Public benchmarks appear in the benchmark directory and leaderboards.') }}
                </p>
                <div class="mt-4 flex flex-wrap items-center gap-3">
                  <SegmentedToggle
                    :model-value="benchmark.visibility"
                    :options="visibilityOptions"
                    :aria-label="t('Benchmark visibility')"
                    @update:model-value="updateVisibility"
                  />
                  <span v-if="visibilitySaving" class="text-xs text-muted">
                    {{ t('Updating...') }}
                  </span>
                </div>
                <p v-if="publishBlockerHint" class="m-0 mt-3 text-xs text-muted">
                  {{ publishBlockerHint }}
                </p>
                <Alert
                  v-if="settingsError"
                  :variant="settingsErrorIsNotReady ? 'warning' : 'danger'"
                  class="mt-4"
                  :title="settingsErrorIsNotReady ? t('Benchmark not ready to publish') : t('Failed to update visibility')"
                >
                  <div class="space-y-1">
                    <p class="m-0">{{ settingsError }}</p>
                    <p v-if="settingsErrorIsNotReady" class="m-0">
                      {{ t('Attach at least one task and record model scores before publishing.') }}
                    </p>
                  </div>
                </Alert>
              </section>

              <section class="mt-8 border-t border-subtle pt-8">
                <h3 class="m-0 text-[16px] font-semibold text-primary">{{ t('Version') }}</h3>
                <dl class="m-0 mt-4 grid gap-4 text-sm sm:grid-cols-3">
                  <div>
                    <dt class="text-xs text-muted">{{ t('Version') }}</dt>
                    <dd class="m-0 mt-0.5 font-medium text-primary tabular-nums">v{{ benchmark.version }}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-muted">{{ t('Created') }}</dt>
                    <dd class="m-0 mt-0.5 font-medium text-primary tabular-nums">
                      {{ formatDate(benchmark.created_at) }}
                    </dd>
                  </div>
                  <div>
                    <dt class="text-xs text-muted">{{ t('Updated') }}</dt>
                    <dd class="m-0 mt-0.5 font-medium text-primary tabular-nums">
                      {{ formatDate(benchmark.updated_at) }}
                    </dd>
                  </div>
                </dl>
              </section>

              <section class="mt-8 border-t border-subtle pt-8">
                <h3 class="m-0 text-[16px] font-semibold text-primary">{{ t('Danger zone') }}</h3>
                <p class="m-0 mb-4 mt-2 text-sm text-secondary">
                  {{ t('Deleting this benchmark permanently removes its task links, model scores, and metadata.') }}
                </p>
                <Button
                  v-if="canManageCollaborators"
                  variant="danger"
                  size="sm"
                  class="rounded-full min-h-10"
                  @click="openDeleteModal"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                  {{ t('Delete benchmark') }}
                </Button>
                <p v-else class="m-0 text-xs text-muted">
                  {{ t('Only the benchmark owner or an admin can delete this benchmark.') }}
                </p>
              </section>
            </template>
          </div>
        </template>

        <template v-else>
        <!-- Overview Tab -->
        <div v-if="activeTab === 'overview'">
          <div
            v-if="deadlinePassed"
            class="rounded-lg bg-surface-card px-4 py-3 text-sm text-secondary mb-6"
          >
            <strong class="font-medium text-primary">{{ t('Deadline passed') }}:</strong>
            {{ t('This benchmark ended on {date}. New submissions will be rejected.', { date: formatDateTime(benchmark.ends_at!) }) }}
          </div>
          <div
            v-else-if="notStartedYet"
            class="rounded-lg bg-surface-card px-4 py-3 text-sm text-secondary mb-6"
          >
            <strong class="font-medium text-primary">{{ t('Not started yet') }}:</strong>
            {{ t('Submissions open on {date}.', { date: formatDateTime(benchmark.starts_at!) }) }}
          </div>
          <div
            v-else-if="benchmark.status !== 'active'"
            class="rounded-lg bg-surface-card px-4 py-3 text-sm text-secondary mb-6"
          >
            <strong class="font-medium text-primary">{{ t('Benchmark closed') }}:</strong>
            {{ t('This benchmark is currently {status} and not accepting new entries.', { status: benchmark.status }) }}
          </div>
          <div
            v-else
            class="rounded-lg bg-surface-card px-4 py-3 text-sm text-secondary mb-6"
          >
            <strong class="font-medium text-primary">{{ t('Benchmark Active') }}:</strong>
            {{ t('Evaluated by') }} <strong class="text-primary">{{ benchmark.metric_name.toUpperCase() }}</strong> ({{ benchmark.metric_direction.toUpperCase() }}).
            <span v-if="benchmark.ends_at">
              {{ t('Deadline') }}: {{ formatDateTime(benchmark.ends_at) }}.
            </span>
          </div>

          <DetailSection
            id="overview"
            :title="t('Overview')"
            :collapsed="Boolean(collapsedSections.overview)"
            :first="true"
            @toggle="toggleSection('overview')"
          >
            <MarkdownRenderer
              :content="benchmark.description || t('Deterministic quantum benchmark challenge.')"
            />
          </DetailSection>

          <DetailSection
            id="evaluation"
            :title="t('Evaluation')"
            :collapsed="Boolean(collapsedSections.evaluation)"
            @toggle="toggleSection('evaluation')"
          >
            <dl class="grid gap-4 sm:grid-cols-2 m-0 text-sm">
              <div>
                <dt class="text-xs text-muted">{{ t('Metric') }}</dt>
                <dd class="mt-0.5 font-medium text-primary m-0">
                  {{ benchmark.metric_name.toUpperCase() }} ({{ benchmark.metric_direction.toUpperCase() }})
                </dd>
              </div>
              <div>
                <dt class="text-xs text-muted">{{ t('Task') }}</dt>
                <dd class="mt-0.5 font-medium text-primary m-0">
                  {{ benchmark.task_type.toUpperCase() }}
                </dd>
              </div>
              <div>
                <dt class="text-xs text-muted">{{ t('Per-User Limit') }}</dt>
                <dd class="mt-0.5 font-medium text-primary tabular-nums m-0">
                  {{ benchmark.submission_limit_per_user ?? t('Unlimited') }}
                </dd>
              </div>
              <div>
                <dt class="text-xs text-muted">{{ t('Per-Team Limit') }}</dt>
                <dd class="mt-0.5 font-medium text-primary tabular-nums m-0">
                  {{ benchmark.submission_limit_per_team ?? t('Unlimited') }}
                </dd>
              </div>
            </dl>
          </DetailSection>

          <DetailSection
            v-if="benchmark.dataset?.slug"
            id="dataset"
            :title="t('Benchmark Dataset')"
            :collapsed="Boolean(collapsedSections.dataset)"
            @toggle="toggleSection('dataset')"
          >
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-2.5 text-sm text-secondary">
                <Database class="h-4 w-4 text-accent shrink-0" />
                <span class="font-medium text-primary">
                  {{ benchmark.dataset.title || benchmark.dataset.slug }}
                </span>
                <Badge v-if="benchmark.dataset_version?.version_tag" :variant="getTagVariant('version')">
                  {{ benchmark.dataset_version.version_tag }}
                </Badge>
              </div>
              <RouterLink
                :to="`/datasets/${encodeURIComponent(benchmark.dataset.slug)}`"
                class="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline no-underline"
              >
                <span>{{ t('Inspect Dataset') }}</span>
                <ExternalLink class="h-3.5 w-3.5" />
              </RouterLink>
            </div>
          </DetailSection>

          <DetailSection
            v-if="benchmark.starts_at || benchmark.ends_at"
            id="timeline"
            :title="t('Timeline')"
            :collapsed="Boolean(collapsedSections.timeline)"
            @toggle="toggleSection('timeline')"
          >
            <dl class="grid gap-4 sm:grid-cols-2 m-0 text-sm">
              <div v-if="benchmark.starts_at">
                <dt class="text-xs text-muted">{{ t('Starts At') }}</dt>
                <dd class="mt-0.5 font-medium text-primary tabular-nums m-0">
                  {{ formatDateTime(benchmark.starts_at) }}
                </dd>
              </div>
              <div v-if="benchmark.ends_at">
                <dt class="text-xs text-muted">{{ t('Deadline') }}</dt>
                <dd class="mt-0.5 font-medium text-primary tabular-nums m-0">
                  {{ formatDateTime(benchmark.ends_at) }}
                  <span v-if="deadlinePassed" class="text-danger font-semibold ml-1">({{ t('Ended') }})</span>
                </dd>
              </div>
            </dl>
          </DetailSection>

          <DetailSection
            v-if="usedInCourses.length > 0"
            id="used-in-courses"
            :title="t('Used in courses')"
            :collapsed="Boolean(collapsedSections['used-in-courses'])"
            @toggle="toggleSection('used-in-courses')"
          >
            <ul class="m-0 flex list-none flex-col gap-2 p-0">
              <li v-for="course in usedInCourses" :key="course.id ?? course.slug">
                <EntityLink kind="course" :entity="course" />
              </li>
            </ul>
          </DetailSection>

          <DetailSection
            id="submit"
            :title="t('Submit your solution')"
            :collapsed="Boolean(collapsedSections.submit)"
            @toggle="toggleSection('submit')"
          >
            <div class="flex flex-wrap items-center justify-between gap-4">
              <p class="text-sm text-secondary m-0">
                {{ t('Upload predictions or QASM circuits and appear on the live leaderboard.') }}
              </p>
              <Button variant="secondary" size="sm" @click="openSubmitPanel" class="min-h-10">
                <Upload class="h-3.5 w-3.5" />
                {{ t('Submit Entry') }}
              </Button>
            </div>
          </DetailSection>
        </div>

        <!-- Data Tab -->
        <div v-else-if="activeTab === 'data'">
          <EmptyState
            v-if="!benchmark.dataset?.slug"
            :title="t('No dataset linked to this benchmark')"
          />
          <DataExplorerSection
            v-else
            :summary="dataExplorerSummary"
            :description="dataExplorerDescription"
            :license="linkedDataset?.license || '—'"
            :domain="linkedDataset?.domain || '—'"
            :visibility="linkedDataset?.visibility || '—'"
            :tags="dataExplorerTags"
            :versions="linkedExplorerVersions"
            :selected-version-tag="selectedDataVersionTag"
            :owner="linkedDataset?.owner.id || ''"
            :dataset-href="linkedDatasetHref"
            @update:selected-version-tag="handleDataVersionSelect"
          />
        </div>

        <!-- Code Tab -->
        <div v-else-if="activeTab === 'code'">
          <section class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-[20px] font-semibold text-primary mb-3">{{ t('Attached Notebooks') }}</h2>
              <p class="text-sm text-secondary m-0">
                {{ t('Reproducible notebooks linked to this benchmark') }}
              </p>
            </div>
            <RouterLink
              :to="{ path: '/notebooks', query: newNotebookQuery }"
              class="inline-flex h-10 min-h-10 items-center gap-1.5 rounded-full bg-accent px-4 text-xs font-medium text-white no-underline transition-colors hover:bg-accent-hover"
            >
              <Plus class="h-3.5 w-3.5" />
              <span>{{ t('New Notebook') }}</span>
            </RouterLink>
          </section>

          <section v-if="isNotebooksPending" class="space-y-2 mt-6">
            <Skeleton v-for="n in 2" :key="n" class="h-14 rounded-md" />
          </section>
          <EmptyState
            v-else-if="!attachedNotebooks || attachedNotebooks.length === 0"
            :title="t('No notebooks attached to this benchmark yet')"
            class="mt-6"
          />
          <section v-else class="space-y-3 mt-6">
            <RouterLink
              v-for="nb in attachedNotebooks"
              :key="`${nb.owner_id}-${nb.id}`"
              :to="{
                path: `/notebooks/${encodeURIComponent(nb.slug)}`,
                query: nb.owner_id ? { owner: nb.owner_id } : undefined,
              }"
              class="group flex flex-col gap-1.5 rounded-md border border-subtle bg-surface-card p-4 text-primary no-underline transition-colors hover:bg-surface-hover"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <BookOpen class="h-4 w-4 shrink-0 text-accent" />
                  <span class="font-medium text-sm text-primary group-hover:text-accent truncate">
                    {{ nb.title }}
                  </span>
                </div>
                <Badge
                  :variant="getTagVariant(nb.language)"
                  :tag="nb.language"
                  class="font-mono shrink-0"
                >
                  {{ nb.language }}
                </Badge>
              </div>
              <p v-if="nb.summary" class="text-xs text-secondary line-clamp-2 m-0">
                {{ nb.summary }}
              </p>
              <div class="flex items-center justify-between text-xs text-muted">
                <span class="truncate">{{ nb.owner_name }}</span>
                <span class="tabular-nums shrink-0">{{ formatDate(nb.updated_at) }}</span>
              </div>
            </RouterLink>
          </section>
        </div>

        <!-- Discussion Tab -->
        <div v-else-if="activeTab === 'discussion'">
          <div id="discussions" class="scroll-mt-20">
            <DiscussionPanel target-type="benchmark" :target-id="benchmark.id" />
          </div>
        </div>

        <!-- Leaderboard Tab -->
        <div v-else-if="activeTab === 'leaderboard'">
          <section class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-[20px] font-semibold text-primary mb-3">{{ t('Live Leaderboard') }}</h2>
              <p class="text-sm text-secondary m-0">
                {{ t('Ranked by') }} {{ benchmark.metric_name }} ({{ benchmark.metric_direction.toUpperCase() }})
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              @click="showSubmitDrawer = !showSubmitDrawer"
             class="min-h-10">
              <Upload v-if="!showSubmitDrawer" class="h-3.5 w-3.5" />
              <X v-else class="h-3.5 w-3.5" />
              {{ showSubmitDrawer ? t('Close Submit Panel') : t('Submit Entry') }}
            </Button>
          </section>

          <!-- Inline Submit Entry Drawer/Panel -->
          <section v-if="showSubmitDrawer" class="mt-8 space-y-4">
            <div>
              <h3 class="text-[20px] font-semibold text-primary mb-3">{{ t('Submit Prediction') }}</h3>
              <p class="text-sm text-secondary m-0">{{ t('Deterministic server-side scoring') }}</p>
            </div>

            <div v-if="!authUser" class="space-y-3 text-xs text-secondary">
              <div class="flex items-center gap-2 text-accent font-medium">
                <Lock class="h-4 w-4" />
                <span>{{ t('Sign in required to submit') }}</span>
              </div>
              <p class="m-0">
                {{ t('Sign in with your SiamQuantum researcher account to upload predictions or QASM circuits and appear on the live leaderboard.') }}
              </p>
              <RouterLink
                :to="{ path: '/login', query: { redirect: route.fullPath } }"
                class="no-underline inline-block"
              >
                <Button variant="primary" size="sm" class="min-h-10">
                  {{ t('Sign in to Submit') }}
                </Button>
              </RouterLink>
            </div>

            <form v-else class="space-y-3" @submit.prevent="handleSubmit">
              <Alert v-if="deadlinePassed" variant="warning" :title="t('Deadline passed')">
                {{ t('This benchmark ended on {date}. New submissions will be rejected.', { date: formatDateTime(benchmark.ends_at!) }) }}
              </Alert>
              <Alert v-else-if="notStartedYet" variant="warning" :title="t('Not started yet')">
                {{ t('Submissions open on {date}.', { date: formatDateTime(benchmark.starts_at!) }) }}
              </Alert>
              <Alert v-else-if="benchmark.status !== 'active'" variant="warning" :title="t('Benchmark closed')">
                {{ t('This benchmark is currently {status} and not accepting new entries.', { status: benchmark.status }) }}
              </Alert>

              <Alert v-if="submitError" variant="danger" :title="t('Submission failed')">
                {{ submitError }}
              </Alert>

              <Alert v-if="lastSubmission" variant="success" :title="t('Submission scored')">
                {{ t('Score') }}: <strong class="tabular-nums">{{ lastSubmission.score }}</strong> (<span class="font-mono">{{ lastSubmission.sha256.slice(0, 12) }}…</span>)
              </Alert>

              <div class="grid gap-3 sm:grid-cols-2">
                <div>
                  <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Submission Title') }}</label>
                  <input
                    v-model="subTitle"
                    type="text"
                    :placeholder="t('e.g. VQE Ansatz v2')"
                    class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary placeholder-muted focus:border-accent focus:bg-surface-elevated focus:outline-none"
                  />
                </div>

                <div>
                  <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Artifact File (CSV/TSV/JSON/JSONL/QASM)') }}</label>
                  <input
                    type="file"
                    accept=".csv,.tsv,.json,.jsonl,.qasm"
                    class="block min-h-10 w-full text-base md:text-sm text-secondary file:mr-3 file:min-h-10 file:rounded-sm file:border-0 file:bg-surface-hover file:px-3 file:py-1.5 file:text-base md:file:text-sm file:font-medium file:text-primary file:cursor-pointer"
                    @change="onFileChange"
                  />
                </div>
              </div>

              <div v-if="acceptedTeams.length > 0">
                <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Submit As Team (optional)') }}</label>
                <select
                  v-model="selectedTeamId"
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:border-accent focus:bg-surface-elevated focus:outline-none"
                >
                  <option :value="null">{{ t('Individual') }} ({{ authUser?.display_name }})</option>
                  <option v-for="team in acceptedTeams" :key="team.id" :value="team.id">
                    {{ team.name }}
                  </option>
                </select>
              </div>

              <div>
                <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Notes (optional)') }}</label>
                <textarea
                  v-model="subNotes"
                  rows="2"
                  :placeholder="t('Model or circuit notes...')"
                  class="min-h-10 w-full rounded-sm border border-subtle bg-page p-2.5 text-base md:text-sm text-primary placeholder-muted focus:border-accent focus:bg-surface-elevated focus:outline-none"
                />
              </div>

              <div class="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  :disabled="submitMutation.isPending.value || benchmark.status !== 'active'"
                 class="min-h-10">
                  <Upload class="h-3.5 w-3.5" />
                  {{ submitMutation.isPending.value ? t('Scoring...') : t('Submit & Evaluate') }}
                </Button>
              </div>
            </form>
          </section>

          <!-- Leaderboard Table -->
          <section class="mt-8">
            <div v-if="isLbPending" class="space-y-2">
              <Skeleton v-for="n in 4" :key="n" class="h-12 rounded-md" />
            </div>
            <EmptyState
              v-else-if="entries.length === 0"
              :title="t('No scored submissions yet. Be the first to submit!')"
            />
            <div v-else class="relative">
              <div class="overflow-x-auto">
                <table class="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead class="border-b border-subtle">
                    <tr class="text-xs font-medium text-muted">
                      <th class="py-2 pl-3 pr-3">{{ t('Rank') }}</th>
                      <th class="py-2 pr-3">{{ t('Researcher / Team') }}</th>
                      <th class="py-2 pr-3">{{ t('Submission') }}</th>
                      <th class="py-2 pr-3">{{ t('Score') }}</th>
                      <th class="py-2 pr-3">SHA-256</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-subtle">
                    <tr v-for="entry in entries" :key="entry.submission_id" class="hover:bg-surface-hover transition-colors">
                      <td class="py-2.5 pl-3 pr-3 font-semibold text-accent tabular-nums">
                        <div class="inline-flex items-center gap-2">
                          <HexBadge
                            v-if="entry.rank >= 1 && entry.rank <= 3"
                            size="xs"
                            icon="trophy"
                            :variant="entry.rank === 1 ? 'amber' : entry.rank === 2 ? 'siam' : 'bronze'"
                            :label="entry.rank === 1 ? t('1st Place') : entry.rank === 2 ? t('2nd Place') : t('3rd Place')"
                          />
                          <span>#{{ entry.rank }}</span>
                        </div>
                      </td>
                      <td class="py-2.5 pr-3">
                        <div class="flex flex-wrap items-baseline gap-x-1">
                          <template v-if="entry.team">
                            <RouterLink
                              :to="'/teams/' + encodeURIComponent(String(entry.team.id))"
                              class="font-medium text-primary hover:text-accent hover:underline transition-colors no-underline"
                            >
                              {{ entry.team.name }}
                            </RouterLink>
                            <span class="text-muted">(</span>
                          </template>
                          <RouterLink
                            v-if="entry.user?.id"
                            :to="'/researchers/' + encodeURIComponent(entry.user.id)"
                            class="font-medium text-primary hover:text-accent hover:underline transition-colors no-underline"
                          >
                            {{ entry.user.display_name }}
                          </RouterLink>
                          <span v-else class="font-medium text-primary">{{ entry.user?.display_name || t('Researcher') }}</span>
                          <span v-if="entry.team" class="text-muted">)</span>
                        </div>
                        <div class="text-xs text-muted">{{ entry.user.organization || t('Independent') }}</div>
                      </td>
                      <td class="py-2.5 pr-3 text-primary">{{ entry.title }}</td>
                      <td class="py-2.5 pr-3 font-semibold text-success tabular-nums">{{ entry.score }}</td>
                      <td class="py-2.5 font-mono text-xs text-muted">{{ entry.sha256.slice(0, 12) }}…</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div
                aria-hidden="true"
                class="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-page to-transparent lg:hidden"
              />
            </div>
          </section>
        </div>

        <!-- Rules Tab -->
        <div v-else-if="activeTab === 'rules'">
          <section>
            <h2 class="text-[20px] font-semibold text-primary mb-3">{{ t('Evaluation Metric') }}</h2>
            <div class="grid gap-4 sm:grid-cols-3 text-sm">
              <div>
                <div class="text-xs text-muted">{{ t('Task Type') }}</div>
                <div class="mt-0.5 font-medium text-primary">{{ benchmark.task_type.toUpperCase() }}</div>
              </div>
              <div>
                <div class="text-xs text-muted">{{ t('Metric') }}</div>
                <div class="mt-0.5 font-medium text-primary">{{ benchmark.metric_name.toUpperCase() }}</div>
              </div>
              <div>
                <div class="text-xs text-muted">{{ t('Optimization Direction') }}</div>
                <div class="mt-0.5 font-medium text-primary">{{ benchmark.metric_direction.toUpperCase() }}</div>
              </div>
            </div>
          </section>

          <section class="mt-8">
            <h2 class="text-[20px] font-semibold text-primary mb-3 flex items-center gap-2">
              <ShieldCheck class="h-5 w-5 text-accent" />
              {{ t('Competition Rules') }}
            </h2>
            <p v-if="benchmark.rules_text" class="whitespace-pre-wrap text-sm leading-relaxed text-secondary m-0">
              {{ benchmark.rules_text }}
            </p>
            <p v-else class="text-sm text-secondary m-0">
              {{ t('Standard deterministic server-side scoring rules apply.') }}
            </p>
          </section>

          <section class="mt-8">
            <h2 class="text-[20px] font-semibold text-primary mb-3">{{ t('Deadlines & Submission Limits') }}</h2>
            <div class="grid gap-4 sm:grid-cols-2 text-sm">
              <div v-if="benchmark.starts_at">
                <div class="text-xs text-muted">{{ t('Starts At') }}</div>
                <div class="mt-0.5 text-primary tabular-nums">{{ formatDateTime(benchmark.starts_at) }}</div>
              </div>
              <div v-if="benchmark.ends_at">
                <div class="text-xs text-muted">{{ t('Deadline') }}</div>
                <div class="mt-0.5 text-primary tabular-nums">
                  {{ formatDateTime(benchmark.ends_at) }}
                  <span v-if="deadlinePassed" class="text-danger font-semibold ml-1">({{ t('Ended') }})</span>
                </div>
              </div>
              <div>
                <div class="text-xs text-muted">{{ t('Per-User Limit') }}</div>
                <div class="mt-0.5 text-primary tabular-nums">
                  {{ benchmark.submission_limit_per_user ?? t('Unlimited') }}
                </div>
              </div>
              <div>
                <div class="text-xs text-muted">{{ t('Per-Team Limit') }}</div>
                <div class="mt-0.5 text-primary tabular-nums">
                  {{ benchmark.submission_limit_per_team ?? t('Unlimited') }}
                </div>
              </div>
            </div>
          </section>
        </div>
        </template>
      </template>

      <template #sidebar>
        <div class="lg:sticky lg:top-32 space-y-6 bg-page">
          <!-- Host -->
          <div class="flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="text-xs font-medium text-secondary">{{ t('Host') }}</div>
              <RouterLink
                v-if="benchmark.owner?.id"
                :to="`/researchers/${encodeURIComponent(benchmark.owner.id)}`"
                class="mt-0.5 block text-sm font-medium text-primary hover:text-accent hover:underline transition-colors truncate no-underline"
              >
                {{ ownerDisplayName }}
              </RouterLink>
              <div v-else class="mt-0.5 text-sm font-medium text-primary truncate">{{ ownerDisplayName }}</div>
              <div v-if="benchmark.owner?.organization" class="text-xs text-secondary truncate">
                {{ benchmark.owner.organization }}
              </div>
            </div>
            <RouterLink
              v-if="benchmark.owner?.id"
              :to="`/researchers/${encodeURIComponent(benchmark.owner.id)}`"
              class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
            >
              <img
                v-if="hostAvatar"
                :src="hostAvatar"
                :alt="hostName"
                class="w-10 h-10 rounded-full object-cover bg-surface-card block"
              />
              <div
                v-else
                class="flex w-10 h-10 items-center justify-center rounded-full bg-surface-card text-xs font-semibold text-primary"
              >
                {{ initials(ownerDisplayName) }}
              </div>
            </RouterLink>
            <template v-else>
              <img
                v-if="hostAvatar"
                :src="hostAvatar"
                :alt="hostName"
                class="w-10 h-10 rounded-full object-cover bg-surface-card shrink-0"
              />
              <div
                v-else
                class="flex w-10 h-10 items-center justify-center rounded-full bg-surface-card text-xs font-semibold text-primary shrink-0"
              >
                {{ initials(ownerDisplayName) }}
              </div>
            </template>
          </div>

          <!-- Evaluation -->
          <div class="space-y-2">
            <div class="text-xs font-medium text-secondary">{{ t('Evaluation') }}</div>
            <dl class="space-y-1.5 m-0 text-sm">
              <div class="flex items-center justify-between gap-2">
                <dt class="text-secondary">{{ t('Metric') }}</dt>
                <dd class="font-medium text-primary m-0">
                  {{ benchmark.metric_name.toUpperCase() }} ({{ benchmark.metric_direction.toUpperCase() }})
                </dd>
              </div>
              <div class="flex items-center justify-between gap-2">
                <dt class="text-secondary">{{ t('Task') }}</dt>
                <dd class="font-medium text-primary m-0">{{ benchmark.task_type.toUpperCase() }}</dd>
              </div>
            </dl>
          </div>

          <!-- Participation -->
          <div class="space-y-2">
            <div class="text-xs font-medium text-secondary">{{ t('Participation') }}</div>
            <div class="space-y-1.5 text-sm text-secondary tabular-nums">
              <div class="flex items-center justify-between gap-2">
                <span class="inline-flex items-center gap-1.5 text-secondary">
                  <Trophy class="h-3.5 w-3.5 text-accent" />
                  {{ t('Submissions') }}
                </span>
                <span class="font-medium text-primary">{{ benchmark.submission_count }}</span>
              </div>
              <div v-if="typeof benchmark.participant_count === 'number'" class="flex items-center justify-between gap-2">
                <span class="inline-flex items-center gap-1.5 text-secondary">
                  <Users class="h-3.5 w-3.5 text-accent" />
                  {{ t('Participants') }}
                </span>
                <span class="font-medium text-primary">{{ benchmark.participant_count }}</span>
              </div>
              <div v-if="benchmark.ends_at" class="flex items-center justify-between gap-2">
                <span class="inline-flex items-center gap-1.5 text-secondary">
                  <Calendar class="h-3.5 w-3.5 text-accent" />
                  {{ t('Deadline') }}
                </span>
                <span class="font-medium" :class="deadlinePassed ? 'text-danger' : 'text-primary'">
                  {{ formatDate(benchmark.ends_at) }}
                </span>
              </div>
            </div>
          </div>

          <!-- Tags -->
          <div class="space-y-2">
            <div class="text-xs font-medium text-secondary">{{ t('Tags') }}</div>
            <div class="flex flex-wrap gap-2">
              <span class="rounded-full border border-subtle px-3 py-1 text-xs text-secondary">
                {{ benchmark.status.toUpperCase() }}
              </span>
              <span class="rounded-full border border-subtle px-3 py-1 text-xs text-secondary">
                {{ benchmark.task_type.toUpperCase() }}
              </span>
              <span class="rounded-full border border-subtle px-3 py-1 text-xs text-secondary">
                {{ benchmark.metric_name.toUpperCase() }}
              </span>
            </div>
          </div>

          <TableOfContents
            v-if="activeTab === 'overview' && tocItems.length > 0"
            :items="tocItems"
            collapsible
            :all-collapsed="allCollapsed"
            @toggle-all="toggleAllSections"
          />
        </div>
      </template>
    </DetailPageLayout>

    <template v-if="benchmark">
      <SlideOverDrawer
        :open="newTaskDrawerOpen"
        :title="t('New Task')"
        :description="t('Create a task and attach it to this benchmark.')"
        @update:open="newTaskDrawerOpen = $event"
        @close="closeNewTaskDrawer"
      >
        <Alert v-if="newTaskError" variant="danger" class="mb-4">
          {{ newTaskError }}
        </Alert>
        <form id="new-task-form" class="space-y-5" @submit.prevent="submitNewTask">
          <Input
            v-model="newTaskTitle"
            :label="t('Title')"
            :placeholder="t('e.g. Circuit fidelity classification')"
            required
          />
          <div class="flex flex-col gap-1.5">
            <label for="new-task-description" class="text-xs font-medium text-secondary">
              {{ t('Description') }}
            </label>
            <textarea
              id="new-task-description"
              v-model="newTaskDescription"
              rows="3"
              maxlength="5000"
              :placeholder="t('Describe the task input, expected output, and scoring.')"
              class="w-full rounded-md border border-subtle bg-sqa-surface p-3 text-base md:text-sm text-sqa-text-primary placeholder:text-sqa-text-muted transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label for="new-task-type" class="text-xs font-medium text-secondary">
                {{ t('Task Type') }}
              </label>
              <select
                id="new-task-type"
                v-model="newTaskType"
                class="h-10 w-full rounded-md border border-subtle bg-sqa-surface px-3 text-base md:text-sm text-sqa-text-primary transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              >
                <option
                  v-for="option in taskTypeOptions"
                  :key="option.value"
                  :value="option.value"
                >
                  {{ option.label }}
                </option>
              </select>
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="new-task-direction" class="text-xs font-medium text-secondary">
                {{ t('Direction') }}
              </label>
              <select
                id="new-task-direction"
                v-model="newTaskDirection"
                class="h-10 w-full rounded-md border border-subtle bg-sqa-surface px-3 text-base md:text-sm text-sqa-text-primary transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              >
                <option value="asc">{{ t('Lower is better') }}</option>
                <option value="desc">{{ t('Higher is better') }}</option>
              </select>
            </div>
          </div>
          <Input
            v-model="newTaskMetricName"
            :label="t('Metric Name')"
            :placeholder="t('e.g. accuracy, rmse, gate_count')"
            :hint="t('Use a short metric identifier.')"
            required
          />
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label for="new-task-dataset" class="text-xs font-medium text-secondary">
                {{ t('Dataset (optional)') }}
              </label>
              <select
                id="new-task-dataset"
                v-model="newTaskDatasetId"
                class="h-10 w-full rounded-md border border-subtle bg-sqa-surface px-3 text-base md:text-sm text-sqa-text-primary transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                :disabled="isDatasetsPending"
              >
                <option value="">
                  {{ isDatasetsPending ? t('Loading datasets...') : t('No dataset') }}
                </option>
                <option
                  v-for="dataset in datasetsData?.items ?? []"
                  :key="dataset.id"
                  :value="String(dataset.id)"
                >
                  {{ dataset.title }}
                </option>
              </select>
              <Alert v-if="isDatasetsError" variant="warning">
                {{ datasetsError instanceof Error ? datasetsError.message : t('Failed to load datasets.') }}
              </Alert>
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="new-task-visibility" class="text-xs font-medium text-secondary">
                {{ t('Visibility') }}
              </label>
              <select
                id="new-task-visibility"
                v-model="newTaskVisibility"
                class="h-10 w-full rounded-md border border-subtle bg-sqa-surface px-3 text-base md:text-sm text-sqa-text-primary transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              >
                <option value="private">{{ t('Private') }}</option>
                <option value="public">{{ t('Public') }}</option>
              </select>
            </div>
          </div>
        </form>
        <template #footer>
          <Button
            variant="ghost"
            class="rounded-full"
            :disabled="savingNewTask"
            @click="closeNewTaskDrawer"
          >
            {{ t('Cancel') }}
          </Button>
          <Button
            type="submit"
            form="new-task-form"
            variant="primary"
            class="rounded-full"
            :disabled="savingNewTask"
          >
            {{ savingNewTask ? t('Creating...') : t('Create & Attach') }}
          </Button>
        </template>
      </SlideOverDrawer>

      <SlideOverDrawer
        :open="tasksDrawerOpen"
        :title="tasksDrawerTitle"
        :description="tasksDrawerDescription"
        @update:open="tasksDrawerOpen = $event"
        @close="closeTasksDrawer"
      >
        <div class="space-y-4">
          <SearchInput
            v-model="tasksSearch"
            :placeholder="tasksDrawerScope === 'mine' ? t('Search your tasks') : t('Search public tasks')"
            :aria-label="t('Search tasks')"
          />
          <Alert v-if="tasksListError" variant="danger">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <span>{{ tasksListError }}</span>
              <Button
                v-if="isTasksError && !tasksDrawerError"
                variant="secondary"
                size="sm"
                class="rounded-full min-h-10"
                @click="() => refetchTasks()"
              >
                {{ t('Retry') }}
              </Button>
            </div>
          </Alert>
          <div v-if="isTasksPending" class="space-y-2">
            <Skeleton v-for="n in 3" :key="n" class="h-16 rounded-md" />
          </div>
          <EmptyState
            v-else-if="(tasksData?.items ?? []).length === 0 && !tasksListError"
            :title="tasksDrawerScope === 'mine' ? t('No tasks found') : t('No public tasks found')"
            :description="
              tasksDrawerScope === 'mine'
                ? t('Create a new task to attach it to this benchmark.')
                : t('Search for another keyword or create your own task.')
            "
          />
          <ul
            v-else-if="(tasksData?.items ?? []).length > 0"
            class="m-0 list-none divide-y divide-subtle border-t border-subtle p-0"
          >
            <li
              v-for="task in tasksData?.items ?? []"
              :key="task.id"
              class="flex flex-wrap items-start justify-between gap-3 py-3"
            >
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-sm font-medium text-primary">{{ task.title }}</span>
                  <Badge :variant="getTagVariant(task.task_type)" size="sm">
                    {{ task.task_type }}
                  </Badge>
                  <Badge :variant="getTagVariant(task.visibility)" size="sm">
                    {{ task.visibility }}
                  </Badge>
                </div>
                <p v-if="task.description" class="m-0 mt-1 line-clamp-2 text-xs text-secondary">
                  {{ task.description }}
                </p>
                <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                  <span class="tabular-nums">
                    {{ task.metric_name }} ·
                    {{ task.metric_direction === 'asc' ? t('Lower is better') : t('Higher is better') }}
                  </span>
                  <span v-if="task.owner">{{ task.owner.display_name }}</span>
                  <span v-if="task.dataset?.title">{{ task.dataset.title }}</span>
                </div>
              </div>
              <div class="shrink-0">
                <Button
                  v-if="isTaskAttached(task.id)"
                  variant="secondary"
                  size="sm"
                  class="rounded-full min-h-10"
                  disabled
                >
                  {{ t('Attached') }}
                </Button>
                <Button
                  v-else
                  variant="primary"
                  size="sm"
                  class="rounded-full min-h-10"
                  :disabled="attachingTaskId !== null"
                  @click="attachExistingTask(task)"
                >
                  {{ attachingTaskId === task.id ? t('Attaching...') : t('Attach') }}
                </Button>
              </div>
            </li>
          </ul>
        </div>
      </SlideOverDrawer>

      <SlideOverDrawer
        :open="addScoreDrawerOpen"
        :title="t('Add Model Score')"
        :description="t('Record or update a score for a model on an attached task.')"
        @update:open="addScoreDrawerOpen = $event"
        @close="closeAddScoreDrawer"
      >
        <Alert v-if="scoreError" variant="danger" class="mb-4">
          {{ scoreError }}
        </Alert>
        <form id="model-score-form" class="space-y-5" @submit.prevent="submitModelScore">
          <div class="flex flex-col gap-1.5">
            <label for="score-model" class="text-xs font-medium text-secondary">
              {{ t('Model') }}
            </label>
            <select
              id="score-model"
              v-model="scoreModelId"
              class="h-10 w-full rounded-md border border-subtle bg-sqa-surface px-3 text-base md:text-sm text-sqa-text-primary transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              :disabled="isModelsPending"
            >
              <option value="">
                {{ isModelsPending ? t('Loading models...') : t('Select model') }}
              </option>
              <option
                v-for="model in modelsData ?? []"
                :key="model.id"
                :value="String(model.id)"
              >
                {{ model.title }} — {{ model.framework }}
              </option>
            </select>
            <Alert v-if="isModelsError" variant="warning">
              {{ modelsError instanceof Error ? modelsError.message : t('Failed to load models.') }}
            </Alert>
          </div>
          <div class="flex flex-col gap-1.5">
            <label for="score-task" class="text-xs font-medium text-secondary">
              {{ t('Task') }}
            </label>
            <select
              id="score-task"
              v-model="scoreTaskId"
              class="h-10 w-full rounded-md border border-subtle bg-sqa-surface px-3 text-base md:text-sm text-sqa-text-primary transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
            >
              <option value="">{{ t('Select task') }}</option>
              <option v-for="task in suiteTasks" :key="task.id" :value="String(task.id)">
                {{ task.title }}
              </option>
            </select>
          </div>
          <Input
            v-model="scoreValue"
            type="number"
            :label="t('Score')"
            placeholder="0.0"
            required
          />
          <div class="flex flex-col gap-1.5">
            <label for="score-notes" class="text-xs font-medium text-secondary">
              {{ t('Notes (optional)') }}
            </label>
            <textarea
              id="score-notes"
              v-model="scoreNotes"
              rows="2"
              maxlength="2000"
              :placeholder="t('Evaluation setup or notes...')"
              class="w-full rounded-md border border-subtle bg-sqa-surface p-3 text-base md:text-sm text-sqa-text-primary placeholder:text-sqa-text-muted transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </div>
        </form>
        <template #footer>
          <Button
            variant="ghost"
            class="rounded-full"
            :disabled="savingScore"
            @click="closeAddScoreDrawer"
          >
            {{ t('Cancel') }}
          </Button>
          <Button
            type="submit"
            form="model-score-form"
            variant="primary"
            class="rounded-full"
            :disabled="savingScore"
          >
            {{ savingScore ? t('Saving...') : t('Save Score') }}
          </Button>
        </template>
      </SlideOverDrawer>

      <SlideOverDrawer
        :open="collaboratorsDrawerOpen"
        :title="t('Edit Collaborators')"
        :description="t('Add collaborators by handle or email, or remove existing collaborators.')"
        @update:open="collaboratorsDrawerOpen = $event"
        @close="closeCollaboratorsDrawer"
      >
        <Alert v-if="collaboratorError" variant="danger" class="mb-4">
          {{ collaboratorError }}
        </Alert>
        <form class="space-y-4" @submit.prevent="addCollaborator">
          <Input
            v-model="newCollaboratorIdentifier"
            :label="t('Handle or email')"
            :placeholder="t('@handle or name@example.com')"
            required
          />
          <div class="flex flex-col gap-1.5">
            <label for="collaborator-role" class="text-xs font-medium text-secondary">
              {{ t('Role') }}
            </label>
            <select
              id="collaborator-role"
              v-model="newCollaboratorRole"
              class="h-10 w-full rounded-md border border-subtle bg-sqa-surface px-3 text-base md:text-sm text-sqa-text-primary transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
            >
              <option value="editor">{{ t('Editor') }}</option>
              <option value="viewer">{{ t('Viewer') }}</option>
            </select>
          </div>
          <div class="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              class="rounded-full min-h-10"
              :disabled="savingCollaborator"
            >
              <Plus class="h-3.5 w-3.5" />
              {{ savingCollaborator ? t('Adding...') : t('Add collaborator') }}
            </Button>
          </div>
        </form>
        <div class="mt-6">
          <h3 class="m-0 mb-2 text-xs font-medium text-secondary">
            {{ t('Current collaborators') }}
          </h3>
          <ul class="m-0 list-none divide-y divide-subtle border-t border-subtle p-0">
            <li
              v-for="member in collaboratorRows"
              :key="member.user_id"
              class="flex items-center justify-between gap-3 py-3"
            >
              <div class="flex min-w-0 items-center gap-2.5">
                <img
                  v-if="member.avatar_url"
                  :src="member.avatar_url"
                  :alt="member.display_name"
                  class="h-8 w-8 shrink-0 rounded-full bg-surface-card object-cover"
                />
                <div
                  v-else
                  class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-card text-[11px] font-semibold text-sqa-text-primary"
                >
                  {{ initials(member.display_name) }}
                </div>
                <div class="min-w-0">
                  <div class="truncate text-sm font-medium text-primary">
                    {{ member.display_name }}
                  </div>
                  <div v-if="member.handle" class="truncate text-xs text-muted">
                    @{{ member.handle }}
                  </div>
                </div>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                <Badge :variant="roleVariant(member.role)" size="sm">{{ member.role }}</Badge>
                <Button
                  v-if="member.role !== 'owner'"
                  variant="ghost"
                  size="sm"
                  class="rounded-full text-danger min-h-10"
                  :disabled="removingCollaboratorId !== null"
                  :aria-label="t('Remove collaborator')"
                  @click="removeCollaborator(member.user_id)"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                </Button>
              </div>
            </li>
          </ul>
        </div>
      </SlideOverDrawer>

      <SlideOverDrawer
        :open="provenanceDrawerOpen"
        :title="t('Edit Provenance')"
        :description="t('Add sources and citations as label and URL pairs.')"
        @update:open="provenanceDrawerOpen = $event"
        @close="closeProvenanceDrawer"
      >
        <Alert v-if="provenanceError" variant="danger" class="mb-4">
          {{ provenanceError }}
        </Alert>
        <form id="provenance-form" class="space-y-8" @submit.prevent="saveProvenance">
          <div>
            <div class="mb-3 flex items-center justify-between gap-3">
              <h3 class="m-0 text-sm font-semibold text-primary">{{ t('Sources') }}</h3>
              <Button variant="secondary" size="sm" class="rounded-full min-h-10" @click="addSourceRow">
                <Plus class="h-3.5 w-3.5" />
                {{ t('Add source') }}
              </Button>
            </div>
            <p v-if="sourcesDraft.length === 0" class="m-0 text-xs text-muted">
              {{ t('No sources yet.') }}
            </p>
            <div v-else class="space-y-3">
              <div
                v-for="(row, index) in sourcesDraft"
                :key="`source-row-${index}`"
                class="flex items-start gap-2"
              >
                <div class="grid flex-1 gap-3 sm:grid-cols-2">
                  <Input
                    v-model="row.label"
                    :label="t('Label')"
                    :placeholder="t('e.g. Dataset paper')"
                  />
                  <Input
                    v-model="row.url"
                    :label="t('URL')"
                    placeholder="https://..."
                  />
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  class="mt-6 shrink-0 rounded-full text-danger min-h-10"
                  :aria-label="t('Remove source')"
                  @click="removeSourceRow(index)"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>

          <div class="border-t border-subtle pt-6">
            <div class="mb-3 flex items-center justify-between gap-3">
              <h3 class="m-0 text-sm font-semibold text-primary">{{ t('Citations') }}</h3>
              <Button variant="secondary" size="sm" class="rounded-full min-h-10" @click="addCitationRow">
                <Plus class="h-3.5 w-3.5" />
                {{ t('Add citation') }}
              </Button>
            </div>
            <p v-if="citationsDraft.length === 0" class="m-0 text-xs text-muted">
              {{ t('No citations yet.') }}
            </p>
            <div v-else class="space-y-3">
              <div
                v-for="(row, index) in citationsDraft"
                :key="`citation-row-${index}`"
                class="flex items-start gap-2"
              >
                <div class="grid flex-1 gap-3 sm:grid-cols-2">
                  <Input
                    v-model="row.label"
                    :label="t('Label')"
                    :placeholder="t('e.g. Benchmark paper')"
                  />
                  <Input
                    v-model="row.url"
                    :label="t('URL')"
                    placeholder="https://..."
                  />
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  class="mt-6 shrink-0 rounded-full text-danger min-h-10"
                  :aria-label="t('Remove citation')"
                  @click="removeCitationRow(index)"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </form>
        <template #footer>
          <Button
            variant="ghost"
            class="rounded-full"
            :disabled="savingProvenance"
            @click="closeProvenanceDrawer"
          >
            {{ t('Cancel') }}
          </Button>
          <Button
            type="submit"
            form="provenance-form"
            variant="primary"
            class="rounded-full"
            :disabled="savingProvenance"
          >
            {{ savingProvenance ? t('Saving...') : t('Save') }}
          </Button>
        </template>
      </SlideOverDrawer>

      <Modal
        :open="bibtexOpen"
        :title="t('Cite BibTeX')"
        :description="t('Copy the BibTeX entry for this benchmark.')"
        size="lg"
        @update:open="bibtexOpen = $event"
        @close="closeBibtexModal"
      >
        <Alert v-if="bibtexError" variant="danger" class="mb-3">
          {{ bibtexError }}
        </Alert>
        <pre class="m-0 max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-md border border-subtle bg-sqa-surface p-4 font-mono text-xs leading-relaxed text-sqa-text-primary">{{ bibtexText }}</pre>
        <template #footer>
          <Button variant="ghost" size="sm" class="rounded-full min-h-10" @click="closeBibtexModal">
            {{ t('Close') }}
          </Button>
          <Button variant="primary" size="sm" class="rounded-full min-h-10" @click="copyBibtex">
            <Check v-if="bibtexCopied" class="h-3.5 w-3.5" />
            <Copy v-else class="h-3.5 w-3.5" />
            {{ bibtexCopied ? t('Copied') : t('Copy') }}
          </Button>
        </template>
      </Modal>

      <Modal
        :open="deleteModalOpen"
        :title="t('Delete benchmark')"
        :description="t('This action cannot be undone.')"
        size="sm"
        @update:open="handleDeleteModalOpen"
        @close="closeDeleteModal"
      >
        <Alert v-if="deleteError" variant="danger" class="mb-3">
          {{ deleteError }}
        </Alert>
        <p class="m-0 text-sm text-secondary">
          {{ t('Deleting this benchmark permanently removes its task links, model scores, and metadata.') }}
        </p>
        <template #footer>
          <Button
            variant="ghost"
            size="sm"
            class="rounded-full min-h-10"
            :disabled="deleting"
            @click="closeDeleteModal"
          >
            {{ t('Cancel') }}
          </Button>
          <Button
            variant="danger"
            size="sm"
            class="rounded-full min-h-10"
            :disabled="deleting"
            @click="confirmDelete"
          >
            <Trash2 class="h-3.5 w-3.5" />
            {{ deleting ? t('Deleting...') : t('Delete benchmark') }}
          </Button>
        </template>
      </Modal>
    </template>
  </div>
</template>

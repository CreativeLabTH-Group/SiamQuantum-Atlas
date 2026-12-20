<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import {
  BookOpen,
  Calendar,
  Database,
  ExternalLink,
  Lock,
  Plus,
  ShieldCheck,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useBenchmarkDetailQuery,
  useBenchmarkLeaderboardQuery,
  useDatasetDetailQuery,
  useJoinBenchmarkMutation,
  useMyTeamsQuery,
  useSubmitBenchmarkMutation,
  type BenchmarkSubmission,
  type NotebookItem,
} from '@/api/queries'
import DiscussionPanel from '@/components/DiscussionPanel.vue'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import DataExplorerSection from '@/components/ui/DataExplorerSection.vue'
import DetailPageLayout from '@/components/ui/DetailPageLayout.vue'
import DetailSection from '@/components/ui/DetailSection.vue'
import EntityLink from '@/components/ui/EntityLink.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import HexBadge from '@/components/ui/HexBadge.vue'
import MarkdownRenderer from '@/components/ui/MarkdownRenderer.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import TableOfContents, { type TocItem } from '@/components/ui/TableOfContents.vue'
import { plainTextSummary } from '@/lib/markdownText'
import { getTagVariant } from '@/lib/tagStyle'
import { t } from '@/composables/useLocale'
import { formatDate, formatDateTime } from '@/lib/format'

const VALID_TABS = new Set(['overview', 'data', 'code', 'discussion', 'leaderboard', 'rules'])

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

function resolveInitialTab(): string {
  const qTab = typeof route.query.tab === 'string' ? route.query.tab : ''
  if (VALID_TABS.has(qTab)) return qTab
  if (route.hash === '#discussions') return 'discussion'
  return 'overview'
}

const activeTab = ref<string>(resolveInitialTab())
const showSubmitDrawer = ref(false)

watch(
  () => [route.query.tab, route.hash] as const,
  ([qTab, hash]) => {
    if (typeof qTab === 'string' && VALID_TABS.has(qTab)) {
      activeTab.value = qTab
    } else if (hash === '#discussions') {
      activeTab.value = 'discussion'
    } else if (!qTab) {
      activeTab.value = 'overview'
    }
  }
)

function setActiveTab(tabId: string) {
  const next = VALID_TABS.has(tabId) ? tabId : 'overview'
  activeTab.value = next
  router.replace({
    query: {
      ...route.query,
      tab: next === 'overview' ? undefined : next,
    },
  })
}

function openSubmitPanel() {
  showSubmitDrawer.value = true
  setActiveTab('leaderboard')
}

const { data: authUser } = useAuthUserQuery()
const isSignedIn = computed(() => Boolean(authUser.value))
const { data: myTeams } = useMyTeamsQuery(isSignedIn)
const acceptedTeams = computed(() => (myTeams.value ?? []).filter((m) => m.status === 'accepted'))
const selectedTeamId = ref<number | null>(null)

const { data: benchmark, isPending, isError, error } = useBenchmarkDetailQuery(slug, owner)
const { data: leaderboardData, isPending: isLbPending } = useBenchmarkLeaderboardQuery(slug, owner)
const joinMutation = useJoinBenchmarkMutation()
const submitMutation = useSubmitBenchmarkMutation()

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

const joinError = ref('')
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
    items.push({ id: 'dataset', label: t('Competition Dataset') })
  }
  if (benchmark.value.starts_at || benchmark.value.ends_at) {
    items.push({ id: 'timeline', label: t('Timeline') })
  }
  if (usedInCourses.value.length > 0) {
    items.push({ id: 'used-in-courses', label: t('Used in courses') })
  }
  items.push({ id: 'participate', label: t('Ready to compete?') })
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

const entries = computed(() => leaderboardData.value?.items ?? [])

const hostName = computed(
  () => benchmark.value?.owner?.display_name || benchmark.value?.owner?.organization || 'SiamQuantum'
)

const metaLine = computed(() => {
  if (!benchmark.value) return ''
  const parts = [
    benchmark.value.task_type.toUpperCase(),
    `${benchmark.value.metric_name.toUpperCase()} (${benchmark.value.metric_direction.toUpperCase()})`,
    `${benchmark.value.submission_count} ${t('submissions')}`,
  ]
  if (typeof benchmark.value.participant_count === 'number') {
    parts.push(`${benchmark.value.participant_count} ${t('participants')}`)
  }
  return parts.join(' · ')
})

const tabs = computed(() => [
  { id: 'overview', label: t('Overview') },
  { id: 'data', label: t('Data') },
  { id: 'code', label: t('Code'), count: attachedNotebooks.value?.length },
  { id: 'discussion', label: t('Discussion') },
  { id: 'leaderboard', label: t('Leaderboard'), count: entries.value.length },
  { id: 'rules', label: t('Rules') },
])

const newNotebookQuery = computed(() => {
  const query: Record<string, string> = { new: '1' }
  if (benchmark.value?.id) query.benchmarkId = String(benchmark.value.id)
  if (benchmark.value?.dataset?.id) query.datasetId = String(benchmark.value.dataset.id)
  return query
})

async function handleJoin() {
  joinError.value = ''
  if (!authUser.value) {
    router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  try {
    await joinMutation.mutateAsync({ slug: slug.value, owner: owner.value })
  } catch (err) {
    joinError.value = err instanceof Error ? err.message : t('Failed to join competition.')
  }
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
</script>

<template>
  <div class="min-h-full w-full bg-sqa-canvas text-sqa-text-primary">
    <div v-if="isPending" class="py-6">
      <div class="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10 space-y-4">
        <Skeleton variant="card" />
        <Skeleton variant="card" />
      </div>
    </div>

    <div v-else-if="isError || !benchmark" class="py-6">
      <div class="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10">
        <Alert variant="danger" :title="t('Failed to load competition')">
          {{ error instanceof Error ? error.message : t('Competition not found') }}
        </Alert>
      </div>
    </div>

    <DetailPageLayout
      v-else
      back-to="/competitions"
      :back-label="t('Back to Competitions')"
      :title="benchmark.title"
      :description="plainTextSummary(benchmark.description, 180) || t('Deterministic quantum competition challenge.')"
      :links="[
        ...(linkedDatasetHref ? [{ label: t('Dataset'), icon: 'dataset' as const, to: linkedDatasetHref }] : []),
        { label: t('Notebooks'), icon: 'code' as const, tab: 'code' },
        { label: t('Leaderboard'), icon: 'leaderboard' as const, tab: 'leaderboard' },
        { label: t('Rules'), icon: 'report' as const, tab: 'rules' },
      ]"
      cover-image="/covers/competitions.jpg"
      :host-name="hostName"
      :host-avatar="benchmark.owner?.avatar_url || undefined"
      :author-to="benchmark.owner?.id ? `/researchers/${encodeURIComponent(benchmark.owner.id)}` : undefined"
      :meta-line="metaLine"
      :tabs="tabs"
      :active-tab="activeTab"
      :full-width="activeTab === 'data'"
      @update:active-tab="setActiveTab"
    >
      <template #actions>
        <Button
          v-if="!benchmark.joined"
          variant="primary"
          size="sm"
          class="rounded-full min-h-10"
          :disabled="joinMutation.isPending.value || benchmark.status !== 'active'"
          @click="handleJoin"
        >
          {{ joinMutation.isPending.value ? t('Joining...') : t('Join Competition') }}
        </Button>
        <Button v-else variant="primary" size="sm" class="rounded-full min-h-10" @click="openSubmitPanel">
          <Upload class="h-3.5 w-3.5" />
          {{ t('Submit Entry') }}
        </Button>
      </template>

      <template #default>
        <div v-if="joinError" class="rounded-lg bg-surface-card px-4 py-3 text-sm text-danger mb-6">
          <span class="font-medium">{{ t('Could not join') }}:</span> {{ joinError }}
        </div>

        <!-- Overview Tab -->
        <div v-if="activeTab === 'overview'">
          <div
            v-if="deadlinePassed"
            class="rounded-lg bg-surface-card px-4 py-3 text-sm text-secondary mb-6"
          >
            <strong class="font-medium text-primary">{{ t('Deadline passed') }}:</strong>
            {{ t('This competition ended on {date}. New submissions will be rejected.', { date: formatDateTime(benchmark.ends_at!) }) }}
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
            <strong class="font-medium text-primary">{{ t('Competition closed') }}:</strong>
            {{ t('This competition is currently {status} and not accepting new entries.', { status: benchmark.status }) }}
          </div>
          <div
            v-else
            class="rounded-lg bg-surface-card px-4 py-3 text-sm text-secondary mb-6"
          >
            <strong class="font-medium text-primary">{{ t('Competition Active') }}:</strong>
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
              :content="benchmark.description || t('Deterministic quantum competition challenge.')"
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
            :title="t('Competition Dataset')"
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
            id="participate"
            :title="t('Ready to compete?')"
            :collapsed="Boolean(collapsedSections.participate)"
            @toggle="toggleSection('participate')"
          >
            <div class="flex flex-wrap items-center justify-between gap-4">
              <p class="text-sm text-secondary m-0">
                {{ t('Upload your predictions or QASM circuits for deterministic server-side scoring.') }}
              </p>
              <div class="flex flex-wrap items-center gap-2">
                <Button
                  v-if="!benchmark.joined"
                  variant="secondary"
                  size="sm"
                  :disabled="joinMutation.isPending.value || benchmark.status !== 'active'"
                  @click="handleJoin"
                 class="min-h-10">
                  {{ joinMutation.isPending.value ? t('Joining...') : t('Join Competition') }}
                </Button>
                <Button variant="secondary" size="sm" @click="openSubmitPanel" class="min-h-10">
                  <Upload class="h-3.5 w-3.5" />
                  {{ t('Submit Entry') }}
                </Button>
              </div>
            </div>
          </DetailSection>
        </div>

        <!-- Data Tab -->
        <div v-else-if="activeTab === 'data'">
          <EmptyState
            v-if="!benchmark.dataset?.slug"
            :title="t('No dataset linked to this competition')"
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
                {{ t('Reproducible notebooks linked to this competition') }}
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
            :title="t('No notebooks attached to this competition yet')"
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
            <div class="flex items-center justify-between">
              <div>
                <h3 class="text-[20px] font-semibold text-primary mb-3">{{ t('Submit Entry') }}</h3>
                <p class="text-sm text-secondary m-0">{{ t('Deterministic server-side scoring') }}</p>
              </div>
            </div>

            <div v-if="!authUser" class="space-y-3 text-xs text-secondary">
              <div class="flex items-center gap-2 text-primary font-medium">
                <Lock class="h-4 w-4 text-accent" />
                <span>{{ t('Sign in required to submit') }}</span>
              </div>
              <p class="m-0">
                {{ t('Sign in with your SiamQuantum researcher account to join and submit predictions or QASM circuits.') }}
              </p>
              <RouterLink
                :to="{ path: '/login', query: { redirect: route.fullPath } }"
                class="inline-flex h-10 min-h-10 items-center justify-center rounded-full bg-accent px-4 text-base md:text-sm font-medium text-white no-underline transition-colors hover:bg-accent-hover"
              >
                {{ t('Sign in to Submit') }}
              </RouterLink>
            </div>

            <div v-else-if="!benchmark.joined" class="space-y-3 text-xs text-secondary">
              <div class="flex items-center gap-2 text-primary font-medium">
                <Lock class="h-4 w-4 text-accent" />
                <span>{{ t('Join to submit') }}</span>
              </div>
              <p class="m-0">
                {{ t('Join this competition before uploading predictions or QASM circuits.') }}
              </p>
              <Alert v-if="joinError" variant="danger" :title="t('Unable to join')">
                {{ joinError }}
              </Alert>
              <Button
                variant="primary"
                size="sm"
                class="rounded-full min-h-10"
                :disabled="joinMutation.isPending.value || benchmark.status !== 'active'"
                @click="handleJoin"
              >
                {{ joinMutation.isPending.value ? t('Joining...') : t('Join to submit') }}
              </Button>
            </div>

            <form v-else class="space-y-3" @submit.prevent="handleSubmit">
              <Alert v-if="deadlinePassed" variant="warning" :title="t('Deadline passed')">
                {{ t('This competition ended on {date}. New submissions will be rejected.', { date: formatDateTime(benchmark.ends_at!) }) }}
              </Alert>
              <Alert v-else-if="notStartedYet" variant="warning" :title="t('Not started yet')">
                {{ t('Submissions open on {date}.', { date: formatDateTime(benchmark.starts_at!) }) }}
              </Alert>
              <Alert v-else-if="benchmark.status !== 'active'" variant="warning" :title="t('Competition closed')">
                {{ t('This competition is currently {status} and not accepting new entries.', { status: benchmark.status }) }}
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
                    :placeholder="t('e.g. QAOA Depth-4 Run')"
                    class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:bg-surface-elevated focus:outline-none"
                  />
                </div>

                <div>
                  <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Artifact File (CSV/TSV/JSON/JSONL/QASM)') }}</label>
                  <input
                    type="file"
                    accept=".csv,.tsv,.json,.jsonl,.qasm"
                    class="block min-h-10 w-full text-base md:text-sm text-secondary file:mr-3 file:min-h-10 file:rounded-sm file:border-0 file:bg-surface-hover file:px-3 file:py-1.5 file:text-base md:file:text-sm file:font-medium file:text-primary hover:file:bg-surface-elevated cursor-pointer"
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
                  class="min-h-10 w-full rounded-sm border border-subtle bg-page p-2.5 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:bg-surface-elevated focus:outline-none"
                />
              </div>

              <div class="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  :disabled="submitMutation.isPending.value"
                 class="min-h-10">
                  <Upload class="h-3.5 w-3.5" />
                  {{ submitMutation.isPending.value ? t('Scoring...') : t('Submit Prediction') }}
                </Button>
              </div>
            </form>
          </section>

          <!-- Leaderboard Table -->
          <section class="mt-8">
            <div v-if="isLbPending" class="space-y-2">
              <Skeleton v-for="n in 4" :key="n" height="h-12" />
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
                              class="font-semibold text-primary hover:text-accent hover:underline transition-colors no-underline"
                            >
                              {{ entry.team.name }}
                            </RouterLink>
                            <span class="text-muted">(</span>
                          </template>
                          <RouterLink
                            v-if="entry.user?.id"
                            :to="'/researchers/' + encodeURIComponent(entry.user.id)"
                            class="font-semibold text-primary hover:text-accent hover:underline transition-colors no-underline"
                          >
                            {{ entry.user.display_name }}
                          </RouterLink>
                          <span v-else class="font-semibold text-primary">{{ entry.user?.display_name || t('Researcher') }}</span>
                          <span v-if="entry.team" class="text-muted">)</span>
                        </div>
                        <div class="text-xs text-muted">{{ entry.user.organization || t('Independent') }}</div>
                      </td>
                      <td class="py-2.5 pr-3 text-secondary">{{ entry.title }}</td>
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
                {{ hostName }}
              </RouterLink>
              <div v-else class="mt-0.5 text-sm font-medium text-primary truncate">{{ hostName }}</div>
              <div v-if="benchmark.owner?.organization" class="text-xs text-secondary truncate">
                {{ benchmark.owner.organization }}
              </div>
            </div>
            <RouterLink
              v-if="benchmark.owner?.id"
              :to="`/researchers/${encodeURIComponent(benchmark.owner.id)}`"
              class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-opacity hover:opacity-85"
            >
              <img
                v-if="benchmark.owner?.avatar_url"
                :src="benchmark.owner.avatar_url"
                :alt="hostName"
                class="w-10 h-10 rounded-full object-cover bg-surface-card block"
              />
              <div
                v-else
                class="flex w-10 h-10 items-center justify-center rounded-full bg-surface-card text-xs font-semibold text-primary"
              >
                {{ hostName.slice(0, 2).toUpperCase() }}
              </div>
            </RouterLink>
            <template v-else>
              <img
                v-if="benchmark.owner?.avatar_url"
                :src="benchmark.owner.avatar_url"
                :alt="hostName"
                class="w-10 h-10 rounded-full object-cover bg-surface-card shrink-0"
              />
              <div
                v-else
                class="flex w-10 h-10 items-center justify-center rounded-full bg-surface-card text-xs font-semibold text-primary shrink-0"
              >
                {{ hostName.slice(0, 2).toUpperCase() }}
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
              <span v-if="benchmark.joined" class="rounded-full border border-subtle px-3 py-1 text-xs text-secondary">
                {{ t('Joined') }}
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
  </div>
</template>

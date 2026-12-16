<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Database,
  Lock,
  ShieldCheck,
  Trophy,
  Upload,
  Users,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useBenchmarkDetailQuery,
  useBenchmarkLeaderboardQuery,
  useJoinBenchmarkMutation,
  useMyTeamsQuery,
  useSubmitBenchmarkMutation,
  type BenchmarkSubmission,
} from '@/api/queries'
import DiscussionPanel from '@/components/DiscussionPanel.vue'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { t } from '@/composables/useLocale'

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
const joinMutation = useJoinBenchmarkMutation()
const submitMutation = useSubmitBenchmarkMutation()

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

const entries = computed(() => leaderboardData.value?.items ?? [])

async function handleJoin() {
  joinError.value = ''
  if (!authUser.value) {
    router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  try {
    await joinMutation.mutateAsync({ slug: slug.value, owner: owner.value })
  } catch (err) {
    joinError.value = err instanceof Error ? err.message : 'Failed to join competition.'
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
    submitError.value = 'Submission title is required.'
    return
  }
  if (!subFile.value) {
    submitError.value = 'Please select a submission file (CSV, TSV, JSON, JSONL, or QASM).'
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
    submitError.value = err instanceof Error ? err.message : 'Submission failed.'
  }
}
</script>

<template>
  <PageShell>
    <RouterLink to="/competitions" class="mb-4 inline-flex items-center gap-2 text-xs text-accent hover:underline no-underline">
      <ArrowLeft class="h-3.5 w-3.5" />
      {{ t('Back to Competitions') }}
    </RouterLink>

    <div v-if="isPending" class="space-y-4">
      <Skeleton variant="card" />
      <Skeleton variant="card" />
    </div>

    <Alert v-else-if="isError || !benchmark" variant="danger" :title="t('Failed to load competition')">
      {{ error instanceof Error ? error.message : 'Competition not found' }}
    </Alert>

    <template v-else>
      <PageHeader
        :title="benchmark.title"
        :description="benchmark.description || 'Deterministic quantum competition challenge.'"
      >
        <template #actions>
          <Button
            v-if="!benchmark.joined"
            variant="primary"
            :disabled="joinMutation.isPending.value || benchmark.status !== 'active'"
            @click="handleJoin"
          >
            {{ joinMutation.isPending.value ? t('Joining...') : t('Join Competition') }}
          </Button>
          <Badge v-else variant="success" size="md" dot>
            <CheckCircle2 class="h-3.5 w-3.5" />
            {{ t('Joined Competition') }}
          </Badge>
        </template>
      </PageHeader>

      <div class="space-y-6">
        <!-- Competition Overview Card -->
        <Card>
          <div class="flex flex-wrap items-center gap-2">
            <Badge :variant="benchmark.status === 'active' ? 'success' : 'neutral'" dot>
              {{ benchmark.status.toUpperCase() }}
            </Badge>
            <Badge variant="primary">
              {{ benchmark.metric_name.toUpperCase() }} ({{ benchmark.metric_direction.toUpperCase() }})
            </Badge>
            <Badge variant="neutral">{{ benchmark.task_type.toUpperCase() }}</Badge>
            <Badge v-if="benchmark.joined" variant="primary" dot>
              <CheckCircle2 class="h-3 w-3" />
              {{ t('Joined') }}
            </Badge>
          </div>

          <div class="flex flex-wrap items-center gap-4 text-xs text-secondary tabular-nums">
            <span class="inline-flex items-center gap-1.5">
              <Trophy class="h-3.5 w-3.5 text-accent" />
              {{ benchmark.submission_count }} {{ t('submissions') }}
            </span>
            <span v-if="typeof benchmark.participant_count === 'number'" class="inline-flex items-center gap-1.5">
              <Users class="h-3.5 w-3.5 text-accent" />
              {{ benchmark.participant_count }} {{ t('participants') }}
            </span>
            <span v-if="benchmark.ends_at" class="inline-flex items-center gap-1.5">
              <Calendar class="h-3.5 w-3.5 text-accent" />
              Deadline: {{ new Date(benchmark.ends_at).toLocaleString() }}
              <span v-if="deadlinePassed" class="text-danger font-semibold">(Ended)</span>
            </span>
            <span v-if="benchmark.submission_limit_per_user">
              User limit: {{ benchmark.submission_limit_per_user }}
            </span>
            <span v-if="benchmark.submission_limit_per_team">
              Team limit: {{ benchmark.submission_limit_per_team }}
            </span>
            <RouterLink
              v-if="benchmark.dataset?.slug"
              :to="`/datasets/${encodeURIComponent(benchmark.dataset.slug)}`"
              class="inline-flex items-center gap-1 text-accent underline hover:text-accent-hover"
            >
              <Database class="h-3.5 w-3.5" />
              {{ benchmark.dataset.title || benchmark.dataset.slug }}
              <span v-if="benchmark.dataset_version?.version_tag">({{ benchmark.dataset_version.version_tag }})</span>
            </RouterLink>
          </div>

          <Alert v-if="joinError" variant="danger" :title="t('Could not join')">
            {{ joinError }}
          </Alert>

          <div v-if="benchmark.rules_text" class="rounded-md border border-subtle bg-page p-4 text-xs text-secondary">
            <div class="mb-1.5 flex items-center gap-1.5 font-semibold text-primary">
              <ShieldCheck class="h-4 w-4 text-accent" />
              {{ t('Competition Rules') }}
            </div>
            <p class="whitespace-pre-wrap leading-relaxed m-0">{{ benchmark.rules_text }}</p>
          </div>
        </Card>

        <div class="grid gap-6 lg:grid-cols-3">
          <!-- Live Leaderboard -->
          <div class="lg:col-span-2">
            <Card :title="t('Live Leaderboard')" :subtitle="`Ranked by ${benchmark.metric_name} (${benchmark.metric_direction.toUpperCase()})`">
              <div v-if="isLbPending" class="space-y-2">
                <Skeleton v-for="n in 4" :key="n" height="h-12" />
              </div>
              <EmptyState
                v-else-if="entries.length === 0"
                :title="t('No scored submissions yet. Be the first to submit!')"
              />
              <div v-else class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead>
                    <tr class="border-b border-subtle text-xs font-medium text-muted">
                      <th class="py-2 pr-3">Rank</th>
                      <th class="py-2 pr-3">Researcher / Team</th>
                      <th class="py-2 pr-3">Submission</th>
                      <th class="py-2 pr-3">Score</th>
                      <th class="py-2">SHA-256</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-subtle">
                    <tr v-for="entry in entries" :key="entry.submission_id" class="hover:bg-surface-hover transition-colors">
                      <td class="py-2.5 pr-3 font-semibold text-accent tabular-nums">#{{ entry.rank }}</td>
                      <td class="py-2.5 pr-3">
                        <RouterLink
                          :to="`/researchers/${encodeURIComponent(entry.user.id)}`"
                          class="font-semibold text-primary hover:text-accent hover:underline no-underline"
                        >
                          {{ entry.team ? `${entry.team.name} (${entry.user.display_name})` : entry.user.display_name }}
                        </RouterLink>
                        <div class="text-xs text-muted">{{ entry.user.organization || 'Independent' }}</div>
                      </td>
                      <td class="py-2.5 pr-3 text-secondary">{{ entry.title }}</td>
                      <td class="py-2.5 pr-3 font-semibold text-success tabular-nums">{{ entry.score }}</td>
                      <td class="py-2.5 font-mono text-xs text-muted">{{ entry.sha256.slice(0, 12) }}…</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <!-- Submission Upload Form -->
          <div>
            <Card :title="t('Submit Entry')" :subtitle="t('Deterministic server-side scoring')">
              <div v-if="!authUser" class="space-y-3 text-xs text-secondary">
                <div class="flex items-center gap-2 text-primary font-medium">
                  <Lock class="h-4 w-4 text-accent" />
                  <span>{{ t('Sign in required to submit') }}</span>
                </div>
                <p class="m-0">{{ t('Sign in with your SiamQuantum researcher account to join and submit predictions or QASM circuits.') }}</p>
                <RouterLink
                  :to="{ path: '/login', query: { redirect: route.fullPath } }"
                  class="inline-flex h-9 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white no-underline transition-colors hover:bg-accent-hover"
                >
                  {{ t('Sign in to Submit') }}
                </RouterLink>
              </div>

              <form v-else class="space-y-3" @submit.prevent="handleSubmit">
                <Alert v-if="deadlinePassed" variant="warning" :title="t('Deadline passed')">
                  This competition ended on {{ new Date(benchmark.ends_at!).toLocaleString() }}. New submissions will be rejected.
                </Alert>
                <Alert v-else-if="notStartedYet" variant="warning" :title="t('Not started yet')">
                  Submissions open on {{ new Date(benchmark.starts_at!).toLocaleString() }}.
                </Alert>
                <Alert v-else-if="benchmark.status !== 'active'" variant="warning" :title="t('Competition closed')">
                  This competition is currently {{ benchmark.status }} and not accepting new entries.
                </Alert>

                <Alert v-if="submitError" variant="danger" :title="t('Submission failed')">
                  {{ submitError }}
                </Alert>

                <Alert v-if="lastSubmission" variant="success" :title="t('Submission scored')">
                  Score: <strong class="tabular-nums">{{ lastSubmission.score }}</strong> (<span class="font-mono">{{ lastSubmission.sha256.slice(0, 12) }}…</span>)
                </Alert>

                <div>
                  <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Submission Title') }}</label>
                  <input
                    v-model="subTitle"
                    type="text"
                    placeholder="e.g. QAOA Depth-4 Run"
                    class="h-9 w-full rounded-sm border border-subtle bg-page px-3 text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Artifact File (CSV/TSV/JSON/JSONL/QASM)') }}</label>
                  <input
                    type="file"
                    accept=".csv,.tsv,.json,.jsonl,.qasm"
                    class="block w-full text-xs text-secondary file:mr-3 file:rounded-sm file:border file:border-subtle file:bg-surface-hover file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primary hover:file:bg-surface cursor-pointer"
                    @change="onFileChange"
                  />
                </div>

                <div v-if="acceptedTeams.length > 0">
                  <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Submit As Team (optional)') }}</label>
                  <select
                    v-model="selectedTeamId"
                    class="h-9 w-full rounded-sm border border-subtle bg-page px-3 text-sm text-primary focus:border-accent focus:outline-none"
                  >
                    <option :value="null">Individual ({{ authUser?.display_name }})</option>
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
                    placeholder="Model or circuit notes..."
                    class="w-full rounded-sm border border-subtle bg-page p-2.5 text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  class="w-full"
                  :disabled="submitMutation.isPending.value"
                >
                  <Upload class="h-3.5 w-3.5" />
                  {{ submitMutation.isPending.value ? t('Scoring...') : t('Submit Prediction') }}
                </Button>
              </form>
            </Card>
          </div>
        </div>

        <!-- Discussions -->
        <DiscussionPanel target-type="benchmark" :target-id="benchmark.id" />
      </div>
    </template>
  </PageShell>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { ArrowLeft, Trophy, Upload, ShieldCheck, Calendar, FileCode, Lock } from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useBenchmarkDetailQuery,
  useBenchmarkLeaderboardQuery,
  useSubmitBenchmarkMutation,
  useMyTeamsQuery,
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

const subTitle = ref('')
const subNotes = ref('')
const subFile = ref<File | null>(null)
const submitError = ref('')
const lastSubmission = ref<BenchmarkSubmission | null>(null)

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
  } catch (err: any) {
    submitError.value = err?.message || 'Submission failed.'
  }
}

const entries = computed(() => leaderboardData.value?.items ?? [])
</script>

<template>
  <PageShell>
    <PageHeader
      :title="benchmark ? benchmark.title : t('Benchmark')"
      :description="benchmark?.description || 'Deterministic quantum benchmark challenge.'"
    >
      <template #actions>
        <RouterLink to="/benchmarks" class="no-underline">
          <Button variant="secondary" size="sm">
            <ArrowLeft class="h-3.5 w-3.5" />
            <span>{{ t('Back to Benchmarks') }}</span>
          </Button>
        </RouterLink>
      </template>
    </PageHeader>

    <div class="space-y-6">
      <div v-if="isPending" class="space-y-4">
        <Skeleton class="h-36 rounded-md" />
        <Skeleton class="h-80 rounded-md" />
      </div>

      <Alert v-else-if="isError || !benchmark" variant="danger" :title="t('Failed to load benchmark')">
        {{ error instanceof Error ? error.message : 'Benchmark not found' }}
      </Alert>

      <template v-else>
        <!-- Header Card -->
        <Card>
          <div class="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div class="space-y-2">
              <div class="flex flex-wrap items-center gap-2">
                <Badge :variant="benchmark.status === 'active' ? 'success' : 'neutral'">{{ benchmark.status.toUpperCase() }}</Badge>
                <Badge variant="info">{{ benchmark.metric_name.toUpperCase() }} ({{ benchmark.metric_direction.toUpperCase() }})</Badge>
                <Badge variant="neutral">{{ benchmark.task_type.toUpperCase() }}</Badge>
              </div>
              <div class="flex flex-wrap items-center gap-4 pt-1 text-xs text-muted">
                <span>{{ benchmark.submission_count }} {{ t('submissions') }}</span>
                <span v-if="benchmark.ends_at" class="flex items-center gap-1">
                  <Calendar class="h-3.5 w-3.5 text-accent" />
                  Deadline: {{ new Date(benchmark.ends_at).toLocaleString() }}
                </span>
                <span v-if="benchmark.submission_limit_per_user">
                  Limit: {{ benchmark.submission_limit_per_user }} / user
                </span>
                <RouterLink
                  v-if="benchmark.dataset?.slug"
                  :to="`/datasets/${encodeURIComponent(benchmark.dataset.slug)}`"
                  class="text-accent underline hover:text-accent-hover"
                >
                  Data: {{ benchmark.dataset.title || benchmark.dataset.slug }}
                  <span v-if="benchmark.dataset_version?.version_tag">({{ benchmark.dataset_version.version_tag }})</span>
                </RouterLink>
              </div>
            </div>
          </div>

          <div v-if="benchmark.rules_text" class="mt-2 rounded-md border border-subtle bg-page p-3 text-xs text-secondary">
            <div class="mb-1 flex items-center gap-1.5 font-semibold text-accent">
              <ShieldCheck class="h-4 w-4" />
              {{ t('Competition Rules') }}
            </div>
            <p class="whitespace-pre-wrap m-0">{{ benchmark.rules_text }}</p>
          </div>
        </Card>

        <div class="grid gap-6 lg:grid-cols-3">
          <!-- Left 2 cols: Live Leaderboard -->
          <div class="lg:col-span-2">
            <Card :title="t('Live Leaderboard')" :subtitle="`Ranked by ${benchmark.metric_name} (${benchmark.metric_direction.toUpperCase()})`">
              <div v-if="isLbPending" class="space-y-2">
                <Skeleton v-for="n in 4" :key="n" class="h-12 rounded-md" />
              </div>
              <EmptyState
                v-else-if="entries.length === 0"
                :title="t('No scored submissions yet. Be the first to submit!')"
              />
              <div v-else class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead>
                    <tr class="border-b border-subtle text-[11px] font-medium uppercase text-muted">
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
                          class="font-medium text-accent hover:underline no-underline"
                        >
                          {{ entry.team ? `${entry.team.name} (${entry.user.display_name})` : entry.user.display_name }}
                        </RouterLink>
                        <div class="text-[11px] text-muted">{{ entry.user.organization || 'Independent' }}</div>
                      </td>
                      <td class="py-2.5 pr-3 text-primary">{{ entry.title }}</td>
                      <td class="py-2.5 pr-3 font-semibold text-success tabular-nums">{{ entry.score }}</td>
                      <td class="py-2.5 font-mono text-[11px] text-muted">{{ entry.sha256.slice(0, 12) }}…</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <!-- Right col: Submit Artifact or Sign-in Prompt -->
          <div>
            <Card :title="t('Submit Prediction')" :subtitle="t('Deterministic server-side scoring')">
              <div v-if="!authUser" class="space-y-3 text-xs text-secondary">
                <div class="flex items-center gap-2 text-accent font-medium">
                  <Lock class="h-4 w-4" />
                  <span>{{ t('Sign in required to submit') }}</span>
                </div>
                <p class="m-0">{{ t('Sign in with your SiamQuantum researcher account to upload predictions or QASM circuits and appear on the live leaderboard.') }}</p>
                <RouterLink
                  :to="{ path: '/login', query: { redirect: route.fullPath } }"
                  class="no-underline inline-block"
                >
                  <Button variant="primary" size="sm">
                    {{ t('Sign in to Submit') }}
                  </Button>
                </RouterLink>
              </div>

              <form v-else class="space-y-3" @submit.prevent="handleSubmit">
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
                    placeholder="e.g. VQE Ansatz v2"
                    class="h-9 w-full rounded-sm border border-subtle bg-page px-3 text-xs text-primary placeholder-muted focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Artifact File (CSV/TSV/JSON/JSONL/QASM)') }}</label>
                  <input
                    type="file"
                    accept=".csv,.tsv,.json,.jsonl,.qasm"
                    class="block w-full text-xs text-secondary file:mr-3 file:rounded-sm file:border file:border-subtle file:bg-surface-hover file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primary file:cursor-pointer"
                    @change="onFileChange"
                  />
                </div>

                <div v-if="acceptedTeams.length > 0">
                  <label class="mb-1 block text-xs font-medium text-secondary">{{ t('Submit As Team (optional)') }}</label>
                  <select
                    v-model="selectedTeamId"
                    class="h-9 w-full rounded-sm border border-subtle bg-page px-3 text-xs text-primary focus:border-accent focus:outline-none"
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
                    class="w-full rounded-sm border border-subtle bg-page p-2.5 text-xs text-primary placeholder-muted focus:border-accent focus:outline-none"
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  class="w-full"
                  :disabled="submitMutation.isPending.value || benchmark.status !== 'active'"
                >
                  <Upload class="h-3.5 w-3.5" />
                  {{ submitMutation.isPending.value ? t('Scoring...') : t('Submit & Evaluate') }}
                </Button>
              </form>
            </Card>
          </div>
        </div>

        <DiscussionPanel target-type="benchmark" :target-id="benchmark.id" />
      </template>
    </div>
  </PageShell>
</template>

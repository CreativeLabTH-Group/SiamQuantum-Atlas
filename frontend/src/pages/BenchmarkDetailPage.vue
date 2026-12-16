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
import Card from '@/components/ui/Card.vue'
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
  <div class="mx-auto w-full max-w-[1440px] space-y-6 pb-20 md:pb-8">
    <RouterLink to="/benchmarks" class="inline-flex items-center gap-2 text-xs text-cyan-300 hover:text-cyan-200">
      <ArrowLeft class="h-3.5 w-3.5" />
      {{ t('Back to Benchmarks') }}
    </RouterLink>

    <div v-if="isPending" class="space-y-4">
      <Skeleton class="h-36 rounded-2xl" />
      <Skeleton class="h-80 rounded-2xl" />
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
            <h1 class="font-display text-2xl font-bold text-white">{{ benchmark.title }}</h1>
            <p class="text-xs text-slate-300">{{ benchmark.description || 'Deterministic quantum benchmark challenge.' }}</p>
            <div class="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-400">
              <span>{{ benchmark.submission_count }} {{ t('submissions') }}</span>
              <span v-if="benchmark.ends_at" class="flex items-center gap-1">
                <Calendar class="h-3.5 w-3.5 text-cyan-300" />
                Deadline: {{ new Date(benchmark.ends_at).toLocaleString() }}
              </span>
              <span v-if="benchmark.submission_limit_per_user">
                Limit: {{ benchmark.submission_limit_per_user }} / user
              </span>
              <RouterLink
                v-if="benchmark.dataset?.slug"
                :to="`/datasets/${encodeURIComponent(benchmark.dataset.slug)}`"
                class="text-cyan-300 underline hover:text-cyan-200"
              >
                Data: {{ benchmark.dataset.title || benchmark.dataset.slug }}
                <span v-if="benchmark.dataset_version?.version_tag">({{ benchmark.dataset_version.version_tag }})</span>
              </RouterLink>
            </div>
          </div>
        </div>

        <div v-if="benchmark.rules_text" class="mt-4 rounded-xl border border-white/10 bg-[#082c3d]/70 p-3 text-xs text-slate-200">
          <div class="mb-1 flex items-center gap-1.5 font-semibold text-cyan-300">
            <ShieldCheck class="h-4 w-4" />
            {{ t('Competition Rules') }}
          </div>
          <p class="whitespace-pre-wrap">{{ benchmark.rules_text }}</p>
        </div>
      </Card>

      <div class="grid gap-6 lg:grid-cols-3">
        <!-- Left 2 cols: Live Leaderboard -->
        <div class="lg:col-span-2">
          <Card :title="t('Live Leaderboard')" :subtitle="`Ranked by ${benchmark.metric_name} (${benchmark.metric_direction.toUpperCase()})`">
            <div v-if="isLbPending" class="space-y-2">
              <Skeleton v-for="n in 4" :key="n" class="h-12 rounded-xl" />
            </div>
            <div v-else-if="entries.length === 0" class="py-8 text-center text-xs text-slate-400">
              {{ t('No scored submissions yet. Be the first to submit!') }}
            </div>
            <div v-else class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead>
                  <tr class="border-b border-white/10 text-[10px] uppercase text-slate-400">
                    <th class="py-2 pr-3">Rank</th>
                    <th class="py-2 pr-3">Researcher / Team</th>
                    <th class="py-2 pr-3">Submission</th>
                    <th class="py-2 pr-3">Score</th>
                    <th class="py-2">SHA-256</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-white/5">
                  <tr v-for="entry in entries" :key="entry.submission_id" class="hover:bg-white/[0.03]">
                    <td class="py-2.5 pr-3 font-mono font-bold text-amber-300">#{{ entry.rank }}</td>
                    <td class="py-2.5 pr-3">
                      <RouterLink
                        :to="`/researchers/${encodeURIComponent(entry.user.id)}`"
                        class="font-semibold text-cyan-300 hover:underline"
                      >
                        {{ entry.team ? `${entry.team.name} (${entry.user.display_name})` : entry.user.display_name }}
                      </RouterLink>
                      <div class="text-[10px] text-slate-400">{{ entry.user.organization || 'Independent' }}</div>
                    </td>
                    <td class="py-2.5 pr-3 text-slate-200">{{ entry.title }}</td>
                    <td class="py-2.5 pr-3 font-mono font-bold text-emerald-300">{{ entry.score }}</td>
                    <td class="py-2.5 font-mono text-[10px] text-slate-400">{{ entry.sha256.slice(0, 12) }}…</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <!-- Right col: Submit Artifact or Sign-in Prompt -->
        <div>
          <Card :title="t('Submit Prediction')" :subtitle="t('Deterministic server-side scoring')">
            <div v-if="!authUser" class="space-y-3 text-xs text-slate-300">
              <div class="flex items-center gap-2 text-amber-300">
                <Lock class="h-4 w-4" />
                <span>{{ t('Sign in required to submit') }}</span>
              </div>
              <p>{{ t('Sign in with your SiamQuantum researcher account to upload predictions or QASM circuits and appear on the live leaderboard.') }}</p>
              <RouterLink
                :to="{ path: '/login', query: { redirect: route.fullPath } }"
                class="inline-flex h-9 items-center justify-center rounded-xl bg-[#ff4c2b] px-4 text-xs font-semibold text-white hover:bg-[#ff5e40]"
              >
                {{ t('Sign in to Submit') }}
              </RouterLink>
            </div>

            <form v-else class="space-y-3" @submit.prevent="handleSubmit">
              <Alert v-if="submitError" variant="danger" :title="t('Submission failed')">
                {{ submitError }}
              </Alert>

              <Alert v-if="lastSubmission" variant="success" :title="t('Submission scored')">
                Score: <strong class="font-mono">{{ lastSubmission.score }}</strong> ({{ lastSubmission.sha256.slice(0, 12) }}…)
              </Alert>

              <div>
                <label class="mb-1 block text-[11px] font-medium text-slate-300">{{ t('Submission Title') }}</label>
                <input
                  v-model="subTitle"
                  type="text"
                  placeholder="e.g. VQE Ansatz v2"
                  class="h-9 w-full rounded-xl bg-[#082c3d] px-3 text-xs text-white placeholder-white/40 focus:outline-none"
                />
              </div>

              <div>
                <label class="mb-1 block text-[11px] font-medium text-slate-300">{{ t('Artifact File (CSV/TSV/JSON/JSONL/QASM)') }}</label>
                <input
                  type="file"
                  accept=".csv,.tsv,.json,.jsonl,.qasm"
                  class="block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-[#0e4a63] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                  @change="onFileChange"
                />
              </div>

              <div v-if="acceptedTeams.length > 0">
                <label class="mb-1 block text-[11px] font-medium text-slate-300">{{ t('Submit As Team (optional)') }}</label>
                <select
                  v-model="selectedTeamId"
                  class="h-9 w-full rounded-xl bg-[#082c3d] px-3 text-xs text-white focus:outline-none"
                >
                  <option :value="null">Individual ({{ authUser?.display_name }})</option>
                  <option v-for="team in acceptedTeams" :key="team.id" :value="team.id">
                    {{ team.name }}
                  </option>
                </select>
              </div>

              <div>
                <label class="mb-1 block text-[11px] font-medium text-slate-300">{{ t('Notes (optional)') }}</label>
                <textarea
                  v-model="subNotes"
                  rows="2"
                  placeholder="Model or circuit notes..."
                  class="w-full rounded-xl bg-[#082c3d] p-2.5 text-xs text-white placeholder-white/40 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                :disabled="submitMutation.isPending.value || benchmark.status !== 'active'"
                class="inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-[#ff4c2b] px-4 text-xs font-semibold text-white transition hover:bg-[#ff5e40] disabled:opacity-50"
              >
                <Upload class="h-3.5 w-3.5" />
                {{ submitMutation.isPending.value ? t('Scoring...') : t('Submit & Evaluate') }}
              </button>
            </form>
          </Card>
        </div>
      </div>

      <DiscussionPanel target-type="benchmark" :target-id="benchmark.id" />
    </template>
  </div>
</template>

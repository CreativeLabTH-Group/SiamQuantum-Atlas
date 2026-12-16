<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { Trophy, Search, Users, Calendar, ArrowUpDown, Award } from 'lucide-vue-next'
import {
  useBenchmarksQuery,
  useResearchersLeaderboardQuery,
  type Benchmark,
} from '@/api/queries'
import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'
import Alert from '@/components/ui/Alert.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { t } from '@/composables/useLocale'

const searchQuery = ref('')
const debouncedSearch = ref('')
const selectedStatus = ref('all')
const selectedMetric = ref('all')
const page = ref(1)

let debounceTimer: ReturnType<typeof setTimeout> | undefined
watch(searchQuery, (val) => {
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    debouncedSearch.value = val
    page.value = 1
  }, 250)
})
watch([selectedStatus, selectedMetric], () => {
  page.value = 1
})

const queryParams = computed(() => ({
  q: debouncedSearch.value,
  status: selectedStatus.value,
  metric: selectedMetric.value,
  page: page.value,
  limit: 12,
}))

const { data, isPending, isError, error, refetch } = useBenchmarksQuery(queryParams)
const { data: researchers } = useResearchersLeaderboardQuery()

const benchmarks = computed(() => data.value?.items ?? [])
const total = computed(() => data.value?.total ?? 0)

function benchmarkLink(b: Benchmark) {
  return {
    path: `/benchmarks/${encodeURIComponent(b.slug)}`,
    query: b.owner?.id ? { owner: b.owner.id } : undefined,
  }
}

function formatDate(iso: string | null) {
  if (!iso) return 'Open'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}
</script>

<template>
  <div class="mx-auto w-full max-w-[1440px] space-y-6 pb-20 md:pb-8">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          {{ t('Quantum Benchmarks') }}
        </h1>
        <p class="mt-1 text-xs text-slate-400">
          {{ t('Deterministic evaluation challenges, competition rules, and live leaderboards') }}
        </p>
      </div>
      <Badge variant="info">{{ total }} {{ t('challenges') }}</Badge>
    </div>

    <!-- Filters -->
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div class="relative flex-1">
        <Search class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
        <input
          v-model="searchQuery"
          type="text"
          :placeholder="t('Search benchmarks by title or description...')"
          class="h-10 w-full rounded-xl bg-[#0a3a4f] pl-10 pr-4 text-xs text-white placeholder-white/50 transition hover:bg-[#0e4a63] focus:bg-[#0e4a63] focus:outline-none"
        />
      </div>
      <div class="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5">
        <Select v-model="selectedStatus">
          <SelectTrigger class="w-full sm:w-[150px] bg-[#0a3a4f]">
            <SelectValue :placeholder="t('All Statuses')" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{{ t('All Statuses') }}</SelectItem>
            <SelectItem value="active">{{ t('Active') }}</SelectItem>
            <SelectItem value="closed">{{ t('Closed') }}</SelectItem>
          </SelectContent>
        </Select>
        <Select v-model="selectedMetric">
          <SelectTrigger class="w-full sm:w-[160px] bg-[#0a3a4f]">
            <SelectValue :placeholder="t('All Metrics')" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{{ t('All Metrics') }}</SelectItem>
            <SelectItem value="accuracy">Accuracy</SelectItem>
            <SelectItem value="f1">F1 Score</SelectItem>
            <SelectItem value="rmse">RMSE</SelectItem>
            <SelectItem value="fidelity">Fidelity</SelectItem>
            <SelectItem value="gate_count">Gate Count</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>

    <Alert v-if="isError" variant="danger" :title="t('Failed to load benchmarks')">
      <span>{{ error instanceof Error ? error.message : 'Unknown error' }}</span>
      <button type="button" class="ml-3 underline" @click="() => refetch()">Retry</button>
    </Alert>

    <div v-if="isPending" class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <Skeleton v-for="n in 6" :key="n" class="h-48 rounded-2xl" />
    </div>

    <EmptyState
      v-else-if="benchmarks.length === 0"
      :title="t('No benchmarks match your filters')"
      :description="t('Try clearing filters or check back for new quantum challenges.')"
    />

    <div v-else class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <RouterLink
        v-for="b in benchmarks"
        :key="`${b.owner?.id}-${b.id}`"
        :to="benchmarkLink(b)"
        class="group flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0a3a4f]/70 p-5 transition hover:border-cyan-400/50 hover:bg-[#0e4a63]/80"
      >
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <Badge :variant="b.status === 'active' ? 'success' : 'neutral'">{{ b.status.toUpperCase() }}</Badge>
            <Badge variant="info">{{ b.metric_name.toUpperCase() }} ({{ b.metric_direction.toUpperCase() }})</Badge>
            <Badge variant="neutral">{{ b.task_type.toUpperCase() }}</Badge>
          </div>
          <h2 class="mt-3 text-base font-bold text-white group-hover:text-cyan-200">{{ b.title }}</h2>
          <p class="mt-1 line-clamp-2 text-xs text-slate-300">{{ b.description || 'Deterministic quantum evaluation challenge.' }}</p>
        </div>

        <div class="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-[11px] text-slate-300">
          <span class="flex items-center gap-1.5">
            <Trophy class="h-3.5 w-3.5 text-amber-300" />
            {{ b.submission_count }} {{ t('submissions') }}
          </span>
          <span class="flex items-center gap-1.5">
            <Calendar class="h-3.5 w-3.5 text-cyan-300" />
            {{ formatDate(b.ends_at) }}
          </span>
        </div>
      </RouterLink>
    </div>

    <!-- Top Researchers Strip -->
    <Card v-if="researchers && researchers.length > 0" :title="t('Global Researcher Rankings')" :subtitle="t('Aggregated across benchmark placements and published datasets')">
      <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <RouterLink
          v-for="r in researchers.slice(0, 8)"
          :key="r.user.id"
          :to="`/researchers/${encodeURIComponent(r.user.id)}`"
          class="flex items-center justify-between rounded-xl border border-white/10 bg-[#082c3d]/70 px-3 py-2.5 transition hover:border-cyan-400/40"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="font-mono text-xs font-bold text-amber-300">#{{ r.rank }}</span>
            <div class="min-w-0">
              <div class="truncate text-xs font-semibold text-white">{{ r.user.display_name }}</div>
              <div class="truncate text-[10px] text-slate-400">{{ r.user.organization || 'Independent' }}</div>
            </div>
          </div>
          <div class="flex items-center gap-1 text-xs font-mono text-cyan-300">
            <Award class="h-3.5 w-3.5" />
            {{ r.points }}
          </div>
        </RouterLink>
      </div>
    </Card>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { Database, Trophy, Award, Building2, FileText } from 'lucide-vue-next'
import { useResearcherProfileQuery } from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { t } from '@/composables/useLocale'

const route = useRoute()
const researcherId = computed(() => String(route.params.id ?? ''))
const { data, isPending, isError, error } = useResearcherProfileQuery(researcherId)
</script>

<template>
  <div class="mx-auto w-full max-w-[1440px] space-y-6 pb-20 md:pb-8">
    <div v-if="isPending" class="space-y-4">
      <Skeleton class="h-36 rounded-2xl" />
      <Skeleton class="h-64 rounded-2xl" />
    </div>

    <Alert v-else-if="isError || !data" variant="danger" :title="t('Researcher not found')">
      {{ error instanceof Error ? error.message : 'Profile unavailable' }}
    </Alert>

    <template v-else>
      <Card>
        <div class="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div class="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-cyan-400/40 bg-[#082c3d] text-xl font-bold text-cyan-200">
            <img
              v-if="data.researcher.avatar_url"
              :src="data.researcher.avatar_url"
              :alt="data.researcher.display_name"
              class="h-full w-full object-cover"
            />
            <span v-else>{{ data.researcher.display_name.slice(0, 2).toUpperCase() }}</span>
          </div>
          <div>
            <h1 class="font-display text-2xl font-bold text-white">{{ data.researcher.display_name }}</h1>
            <div class="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-300">
              <span class="flex items-center gap-1">
                <Building2 class="h-3.5 w-3.5 text-cyan-300" />
                {{ data.researcher.organization || 'Independent Researcher' }}
              </span>
              <Badge v-if="data.researcher.focus" variant="info">{{ data.researcher.focus }}</Badge>
            </div>
          </div>
        </div>
      </Card>

      <div class="grid gap-6 lg:grid-cols-2">
        <Card :title="t('Published Datasets')" :subtitle="`${data.datasets.length} public datasets`">
          <div v-if="data.datasets.length === 0" class="py-6 text-xs text-slate-400">No public datasets yet.</div>
          <div v-else class="space-y-2.5">
            <RouterLink
              v-for="ds in data.datasets"
              :key="ds.id"
              :to="{ path: `/datasets/${encodeURIComponent(ds.slug)}`, query: { owner: data.researcher.id } }"
              class="flex items-center justify-between rounded-xl border border-white/10 bg-[#082c3d]/70 p-3 transition hover:border-cyan-400/40"
            >
              <div>
                <div class="text-xs font-semibold text-white">{{ ds.title }}</div>
                <div class="mt-0.5 text-[10px] text-slate-400">{{ ds.domain }} · {{ ds.license }}</div>
              </div>
              <Badge variant="info">{{ ds.latest_version || 'no versions' }}</Badge>
            </RouterLink>
          </div>
        </Card>

        <Card :title="t('Benchmark Placements')" :subtitle="`${data.leaderboard_placements.length} ranked challenges`">
          <div v-if="data.leaderboard_placements.length === 0" class="py-6 text-xs text-slate-400">No benchmark placements yet.</div>
          <div v-else class="space-y-2.5">
            <RouterLink
              v-for="p in data.leaderboard_placements"
              :key="p.benchmark_id"
              :to="`/benchmarks/${encodeURIComponent(p.benchmark_slug)}`"
              class="flex items-center justify-between rounded-xl border border-white/10 bg-[#082c3d]/70 p-3 transition hover:border-cyan-400/40"
            >
              <div>
                <div class="text-xs font-semibold text-white">{{ p.benchmark_title }}</div>
                <div class="mt-0.5 text-[10px] text-slate-400">{{ p.metric_name }} · score {{ p.score }}</div>
              </div>
              <Badge variant="success">#{{ p.placement }}</Badge>
            </RouterLink>
          </div>
        </Card>
      </div>

      <Card v-if="data.medals.length > 0" :title="t('Medals')">
        <div class="flex flex-wrap gap-2">
          <Badge v-for="m in data.medals" :key="m.id" variant="info">
            <Award class="mr-1 h-3 w-3" /> {{ m.tier.toUpperCase() }} · {{ m.title }}
          </Badge>
        </div>
      </Card>

      <Card v-if="data.corpus_submissions.length > 0" :title="t('Approved Corpus Contributions')">
        <div class="space-y-2">
          <div
            v-for="sub in data.corpus_submissions"
            :key="sub.id"
            class="flex items-center justify-between rounded-xl border border-white/10 bg-[#082c3d]/60 px-3 py-2 text-xs"
          >
            <span class="font-medium text-white">{{ sub.title }}</span>
            <Badge variant="neutral">{{ sub.category }}</Badge>
          </div>
        </div>
      </Card>
    </template>
  </div>
</template>

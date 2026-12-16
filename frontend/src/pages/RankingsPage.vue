<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Trophy, Award, Database, Building2 } from 'lucide-vue-next'
import { useUserRankingsQuery } from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'

const { data, isPending, isError, error, refetch } = useUserRankingsQuery()
const rankings = computed(() => data.value ?? [])

function initials(name: string) {
  return name.trim().slice(0, 2).toUpperCase() || 'QA'
}
</script>

<template>
  <div class="mx-auto w-full max-w-[1440px] space-y-6 pb-20 md:pb-8">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Researcher Rankings
        </h1>
        <p class="mt-1 text-xs text-slate-400">
          Public community standings based on benchmark medals, published datasets, and points.
        </p>
      </div>
      <Badge variant="primary">{{ rankings.length }} ranked researchers</Badge>
    </div>

    <Alert v-if="isError" variant="danger" title="Failed to load rankings">
      <span>{{ error instanceof Error ? error.message : 'Unknown error' }}</span>
      <button type="button" class="ml-3 underline" @click="() => refetch()">Retry</button>
    </Alert>

    <Card title="Leaderboard" subtitle="Top contributors across QAtlas benchmarks and datasets">
      <template #icon>
        <Trophy class="h-5 w-5 text-amber-300" />
      </template>

      <div v-if="isPending" class="space-y-3">
        <Skeleton v-for="n in 6" :key="n" height="h-12" />
      </div>

      <EmptyState v-else-if="rankings.length === 0" title="No Ranked Researchers Yet" />

      <div v-else class="overflow-x-auto">
        <table class="w-full min-w-[720px] border-collapse text-left text-xs">
          <thead>
            <tr class="border-b border-white/10 font-mono text-[10px] uppercase tracking-wider text-slate-400">
              <th class="py-3 pr-4">Rank</th>
              <th class="py-3 pr-4">Researcher</th>
              <th class="py-3 pr-4">Organization</th>
              <th class="py-3 pr-4 text-center">Gold</th>
              <th class="py-3 pr-4 text-center">Silver</th>
              <th class="py-3 pr-4 text-center">Bronze</th>
              <th class="py-3 pr-4 text-right">Datasets</th>
              <th class="py-3 text-right">Points</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/10">
            <tr
              v-for="row in rankings"
              :key="row.user.id"
              class="transition hover:bg-white/[0.03]"
            >
              <td class="py-3.5 pr-4 font-mono font-bold text-white">
                <Badge v-if="row.rank <= 3" :variant="row.rank === 1 ? 'warning' : 'primary'" dot>
                  #{{ row.rank }}
                </Badge>
                <span v-else class="text-slate-300">#{{ row.rank }}</span>
              </td>

              <td class="py-3.5 pr-4">
                <RouterLink
                  :to="`/researchers/${encodeURIComponent(row.user.id)}`"
                  class="group inline-flex items-center gap-2.5 text-white transition hover:text-cyan-300"
                >
                  <span class="flex h-8 w-8 flex-none items-center justify-center overflow-hidden rounded-full border border-cyan-400/30 bg-[#082c3d] text-[10px] font-bold text-cyan-200">
                    <img
                      v-if="row.user.avatar_url"
                      :src="row.user.avatar_url"
                      :alt="row.user.display_name"
                      class="h-full w-full object-cover"
                    />
                    <span v-else>{{ initials(row.user.display_name) }}</span>
                  </span>
                  <span class="font-semibold group-hover:underline">{{ row.user.display_name }}</span>
                </RouterLink>
              </td>

              <td class="py-3.5 pr-4 text-slate-300">
                <span class="inline-flex items-center gap-1.5">
                  <Building2 class="h-3.5 w-3.5 text-cyan-300/80" />
                  {{ row.user.organization || 'Independent' }}
                </span>
              </td>

              <td class="py-3.5 pr-4 text-center font-mono">
                <span class="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-amber-300">
                  <Award class="h-3 w-3" />
                  {{ row.gold_medals }}
                </span>
              </td>

              <td class="py-3.5 pr-4 text-center font-mono">
                <span class="inline-flex items-center gap-1 rounded-full bg-slate-300/15 px-2 py-0.5 text-slate-200">
                  <Award class="h-3 w-3" />
                  {{ row.silver_medals }}
                </span>
              </td>

              <td class="py-3.5 pr-4 text-center font-mono">
                <span class="inline-flex items-center gap-1 rounded-full bg-orange-400/15 px-2 py-0.5 text-orange-300">
                  <Award class="h-3 w-3" />
                  {{ row.bronze_medals }}
                </span>
              </td>

              <td class="py-3.5 pr-4 text-right font-mono text-slate-200">
                <span class="inline-flex items-center justify-end gap-1">
                  <Database class="h-3.5 w-3.5 text-cyan-300/80" />
                  {{ row.dataset_count }}
                </span>
              </td>

              <td class="py-3.5 text-right font-mono text-sm font-bold text-cyan-300">
                {{ row.points }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  </div>
</template>

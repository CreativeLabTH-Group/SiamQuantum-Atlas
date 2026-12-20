<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Database, Building2 } from 'lucide-vue-next'
import { useUserRankingsQuery } from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import HexBadge from '@/components/ui/HexBadge.vue'
import PageHeroBanner from '@/components/ui/PageHeroBanner.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'

const { data, isPending, isError, error, refetch } = useUserRankingsQuery()
const rankings = computed(() => data.value ?? [])

function initials(name: string) {
  return name.trim().slice(0, 2).toUpperCase() || 'QA'
}
</script>

<template>
  <PageShell>
    <PageHeroBanner
      title="Researcher Rankings"
      description="Public community standings based on benchmark medals, published datasets, and points."
      image="/covers/competitions.jpg"
      image-alt="Researcher Rankings"
    />

    <div class="space-y-6">
      <Alert v-if="isError" variant="danger" title="Failed to load rankings">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ error instanceof Error ? error.message : 'Unknown error' }}</span>
          <Button variant="secondary" size="sm" @click="() => refetch()">Retry</Button>
        </div>
      </Alert>

      <Card title="Leaderboard" subtitle="Top contributors across QAtlas benchmarks and datasets">
        <template #header-right>
          <span class="text-[14px] font-normal text-sqa-text-muted tabular-nums">
            {{ rankings.length }} ranked researchers
          </span>
        </template>
        <div v-if="isPending" class="space-y-3">
          <Skeleton v-for="n in 6" :key="n" height="h-12" />
        </div>

        <EmptyState v-else-if="rankings.length === 0" title="No Ranked Researchers Yet" />

        <div v-else class="overflow-x-auto">
          <table class="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead class="border-b border-subtle">
              <tr class="text-xs font-medium text-muted">
                <th class="py-2 pl-3 pr-4">Rank</th>
                <th class="py-2 pr-4">Researcher</th>
                <th class="py-2 pr-4">Organization</th>
                <th class="py-2 pr-4 text-center">Gold</th>
                <th class="py-2 pr-4 text-center">Silver</th>
                <th class="py-2 pr-4 text-center">Bronze</th>
                <th class="py-2 pr-4 text-right">Datasets</th>
                <th class="py-2 pr-3 text-right">Points</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in rankings"
                :key="row.user.id"
                class="border-b border-subtle transition-colors hover:bg-surface-hover"
              >
                <td class="py-3.5 pl-3 pr-4 font-semibold text-primary tabular-nums">
                  <Badge v-if="row.rank <= 3" :variant="row.rank === 1 ? 'warning' : 'primary'" dot>
                    #{{ row.rank }}
                  </Badge>
                  <span v-else class="text-secondary">#{{ row.rank }}</span>
                </td>

                <td class="py-3.5 pr-4">
                  <RouterLink
                    :to="`/researchers/${encodeURIComponent(row.user.id)}`"
                    class="group inline-flex items-center gap-2.5 text-primary no-underline hover:underline"
                  >
                    <span class="flex h-8 w-8 flex-none items-center justify-center overflow-hidden rounded-full border border-subtle bg-page text-xs font-semibold text-accent">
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

                <td class="py-3.5 pr-4 text-secondary">
                  <span class="inline-flex items-center gap-1.5">
                    <Building2 class="w-4 h-4 text-accent" />
                    {{ row.user.organization || 'Independent' }}
                  </span>
                </td>

                <td class="py-3.5 pr-4 text-center tabular-nums">
                  <div class="inline-flex items-center justify-center">
                    <HexBadge
                      :variant="row.gold_medals > 0 ? 'amber' : 'locked'"
                      icon="medal"
                      size="sm"
                      :count="row.gold_medals > 0 ? row.gold_medals : undefined"
                      :label="`${row.gold_medals} Gold Medal${row.gold_medals === 1 ? '' : 's'}`"
                    />
                  </div>
                </td>

                <td class="py-3.5 pr-4 text-center tabular-nums">
                  <div class="inline-flex items-center justify-center">
                    <HexBadge
                      :variant="row.silver_medals > 0 ? 'siam' : 'locked'"
                      icon="medal"
                      size="sm"
                      :count="row.silver_medals > 0 ? row.silver_medals : undefined"
                      :label="`${row.silver_medals} Silver Medal${row.silver_medals === 1 ? '' : 's'}`"
                    />
                  </div>
                </td>

                <td class="py-3.5 pr-4 text-center tabular-nums">
                  <div class="inline-flex items-center justify-center">
                    <HexBadge
                      :variant="row.bronze_medals > 0 ? 'bronze' : 'locked'"
                      icon="medal"
                      size="sm"
                      :count="row.bronze_medals > 0 ? row.bronze_medals : undefined"
                      :label="`${row.bronze_medals} Bronze Medal${row.bronze_medals === 1 ? '' : 's'}`"
                    />
                  </div>
                </td>

                <td class="py-3.5 pr-4 text-right text-secondary tabular-nums">
                  <span class="inline-flex items-center justify-end gap-1">
                    <Database class="w-4 h-4 text-accent" />
                    {{ row.dataset_count }}
                  </span>
                </td>

                <td class="py-3.5 pr-3 text-right text-sm font-semibold text-accent tabular-nums">
                  {{ row.points }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  </PageShell>
</template>

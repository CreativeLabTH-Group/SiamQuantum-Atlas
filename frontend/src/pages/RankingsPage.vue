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
import { t } from '@/composables/useLocale'

const { data, isPending, isError, error, refetch } = useUserRankingsQuery()
const rankings = computed(() => data.value ?? [])

function initials(name: string) {
  return name.trim().slice(0, 2).toUpperCase() || 'QA'
}
</script>

<template>
  <PageShell>
    <PageHeroBanner
      :title="t('Researcher Rankings')"
      :description="t('Public community standings based on benchmark medals, published datasets, and points.')"
      image="/covers/competitions.jpg"
      :image-alt="t('Researcher Rankings')"
    />

    <div class="space-y-6">
      <Alert v-if="isError" variant="danger" :title="t('Failed to load rankings')">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ error instanceof Error ? error.message : t('Unknown error') }}</span>
          <Button variant="secondary" size="sm" @click="() => refetch()" class="min-h-10">{{ t('Retry') }}</Button>
        </div>
      </Alert>

      <Card :title="t('Leaderboard')" :subtitle="t('Top contributors across QAtlas benchmarks and datasets')">
        <template #header-right>
          <span class="text-[14px] font-normal text-sqa-text-muted tabular-nums">
            {{ t('{n} ranked researchers', { n: rankings.length }) }}
          </span>
        </template>
        <div v-if="isPending" class="space-y-3">
          <Skeleton v-for="n in 6" :key="n" height="h-12" />
        </div>

        <EmptyState v-else-if="rankings.length === 0" :title="t('No Ranked Researchers Yet')" />

        <div v-else class="relative">
          <div class="overflow-x-auto">
            <table class="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead class="border-b border-subtle">
                <tr class="text-xs font-medium text-muted">
                  <th class="py-2 pl-3 pr-4">{{ t('Rank') }}</th>
                  <th class="py-2 pr-4">{{ t('Researcher') }}</th>
                  <th class="py-2 pr-4">{{ t('Organization') }}</th>
                  <th class="py-2 pr-4 text-center">{{ t('Gold') }}</th>
                  <th class="py-2 pr-4 text-center">{{ t('Silver') }}</th>
                  <th class="py-2 pr-4 text-center">{{ t('Bronze') }}</th>
                  <th class="py-2 pr-4 text-right">{{ t('Datasets') }}</th>
                  <th class="py-2 pr-3 text-right">{{ t('Points') }}</th>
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
                      class="group inline-flex min-h-10 items-center gap-2.5 text-primary no-underline hover:underline"
                    >
                      <span class="flex h-10 w-10 flex-none items-center justify-center overflow-hidden rounded-full border border-subtle bg-page text-xs font-semibold text-accent">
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
                      <Building2 class="w-4 h-4 shrink-0 text-accent" />
                      {{ row.user.organization || t('Independent') }}
                    </span>
                  </td>

                  <td class="py-3.5 pr-4 text-center tabular-nums">
                    <div class="inline-flex items-center justify-center">
                      <HexBadge
                        :variant="row.gold_medals > 0 ? 'amber' : 'locked'"
                        icon="medal"
                        size="sm"
                        :count="row.gold_medals > 0 ? row.gold_medals : undefined"
                        :label="row.gold_medals === 1 ? t('1 Gold Medal') : t('{n} Gold Medals', { n: row.gold_medals })"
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
                        :label="row.silver_medals === 1 ? t('1 Silver Medal') : t('{n} Silver Medals', { n: row.silver_medals })"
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
                        :label="row.bronze_medals === 1 ? t('1 Bronze Medal') : t('{n} Bronze Medals', { n: row.bronze_medals })"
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
          <div
            aria-hidden="true"
            class="pointer-events-none absolute inset-y-0 right-0 w-8 rounded-r-lg bg-gradient-to-l from-page to-transparent lg:hidden"
          />
        </div>
      </Card>
    </div>
  </PageShell>
</template>

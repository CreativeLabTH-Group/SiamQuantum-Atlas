<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { Award, Building2 } from 'lucide-vue-next'
import { useResearcherProfileQuery } from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { t } from '@/composables/useLocale'

const route = useRoute()
const researcherId = computed(() => String(route.params.id ?? ''))
const { data, isPending, isError, error } = useResearcherProfileQuery(researcherId)
</script>

<template>
  <PageShell>
    <div v-if="isPending" class="space-y-4">
      <Skeleton variant="card" />
      <Skeleton variant="card" />
    </div>

    <Alert v-else-if="isError || !data" variant="danger" :title="t('Researcher not found')">
      {{ error instanceof Error ? error.message : 'Profile unavailable' }}
    </Alert>

    <div v-else class="space-y-6 pb-12 md:pb-6">
      <PageHeader
        :title="data.researcher.display_name"
        :description="data.researcher.organization || 'Independent Researcher'"
      >
        <template #actions>
          <Badge v-if="data.researcher.focus" variant="primary">{{ data.researcher.focus }}</Badge>
        </template>
      </PageHeader>

      <Card>
        <div class="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div class="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-subtle bg-surface-hover text-xl font-semibold text-accent">
            <img
              v-if="data.researcher.avatar_url"
              :src="data.researcher.avatar_url"
              :alt="data.researcher.display_name"
              class="h-full w-full object-cover"
            />
            <span v-else>{{ data.researcher.display_name.slice(0, 2).toUpperCase() }}</span>
          </div>
          <div class="min-w-0">
            <h2 class="text-lg font-semibold text-primary m-0">{{ data.researcher.display_name }}</h2>
            <div class="mt-1 flex flex-wrap items-center gap-3 text-xs text-secondary">
              <span class="flex items-center gap-1.5">
                <Building2 class="h-3.5 w-3.5 text-accent" />
                {{ data.researcher.organization || 'Independent Researcher' }}
              </span>
              <Badge v-if="data.researcher.focus" variant="primary">{{ data.researcher.focus }}</Badge>
            </div>
          </div>
        </div>
      </Card>

      <div class="grid gap-6 lg:grid-cols-2">
        <Card :title="t('Published Datasets')" :subtitle="`${data.datasets.length} public datasets`">
          <EmptyState
            v-if="data.datasets.length === 0"
            title="No public datasets yet."
          />
          <div v-else class="divide-y divide-subtle">
            <RouterLink
              v-for="ds in data.datasets"
              :key="ds.id"
              :to="{ path: `/datasets/${encodeURIComponent(ds.slug)}`, query: { owner: data.researcher.id } }"
              class="flex items-center justify-between py-2.5 first:pt-0 last:pb-0 no-underline transition-colors hover:bg-surface-hover"
            >
              <div class="min-w-0 pr-3">
                <div class="text-xs font-semibold text-primary truncate">{{ ds.title }}</div>
                <div class="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted">
                  <span>{{ ds.domain }}</span>
                  <span>{{ ds.license }}</span>
                </div>
              </div>
              <Badge variant="primary">{{ ds.latest_version || 'no versions' }}</Badge>
            </RouterLink>
          </div>
        </Card>

        <Card :title="t('Benchmark Placements')" :subtitle="`${data.leaderboard_placements.length} ranked challenges`">
          <EmptyState
            v-if="data.leaderboard_placements.length === 0"
            title="No benchmark placements yet."
          />
          <div v-else class="divide-y divide-subtle">
            <RouterLink
              v-for="p in data.leaderboard_placements"
              :key="p.benchmark_id"
              :to="`/benchmarks/${encodeURIComponent(p.benchmark_slug)}`"
              class="flex items-center justify-between py-2.5 first:pt-0 last:pb-0 no-underline transition-colors hover:bg-surface-hover"
            >
              <div class="min-w-0 pr-3">
                <div class="text-xs font-semibold text-primary truncate">{{ p.benchmark_title }}</div>
                <div class="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted">
                  <span>{{ p.metric_name }}</span>
                  <span>score {{ p.score }}</span>
                </div>
              </div>
              <Badge variant="success">#{{ p.placement }}</Badge>
            </RouterLink>
          </div>
        </Card>
      </div>

      <Card v-if="data.medals.length > 0" :title="t('Medals')">
        <div class="flex flex-wrap gap-2">
          <Badge v-for="m in data.medals" :key="m.id" variant="primary">
            <Award class="h-3 w-3" />
            <span>{{ m.tier.toUpperCase() }}</span>
            <span>{{ m.title }}</span>
          </Badge>
        </div>
      </Card>

      <Card v-if="data.corpus_submissions.length > 0" :title="t('Approved Corpus Contributions')">
        <div class="divide-y divide-subtle">
          <div
            v-for="sub in data.corpus_submissions"
            :key="sub.id"
            class="flex items-center justify-between py-2.5 first:pt-0 last:pb-0 text-xs"
          >
            <span class="font-medium text-primary">{{ sub.title }}</span>
            <Badge variant="neutral">{{ sub.category }}</Badge>
          </div>
        </div>
      </Card>
    </div>
  </PageShell>
</template>

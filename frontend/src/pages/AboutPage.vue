<script setup lang="ts">
import { computed } from 'vue'
import Card from '@/components/ui/Card.vue'
import CountTo from '@/components/ui/CountTo.vue'
import PageHeroBanner from '@/components/ui/PageHeroBanner.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useStatsSummaryQuery } from '@/api/queries'
import { t } from '@/composables/useLocale'

const { data: stats, isPending: statsPending } = useStatsSummaryQuery()
const yearRange = computed(() => {
  const range = stats.value?.year_range
  return range ? `${range[0]}—${range[1]}` : '—'
})

const copy = computed(() => ({
  title: t('A living map of Thai quantum intelligence'),
  titleLines: [t('A living map of Thai'), t('quantum intelligence')],
  secondary: t('Enter Dashboard'),
  stats: {
    sources: t('Sources'),
    triplets: t('SRO sets'),
    sites: t('Geolocated sites'),
    span: t('Time span'),
  },
  principlesTitle: t('Why we built this Atlas'),
  principlesLead: t(
    'Thai quantum signals are scattered across media, universities, government, and video. Seeing the bigger picture starts with structured collection and a traceable record of where every signal came from.'
  ),
  principles: [
    {
      title: t('Provenance first'),
      description: t('Every claim and relationship links back to a source you can inspect.'),
    },
    {
      title: t('Thai context'),
      description: t('Built around the places, institutions, and dynamics of the Thai quantum ecosystem.'),
    },
    {
      title: t('Multiple lenses'),
      description: t('Move between maps, networks, trends, and the source library from one corpus.'),
    },
  ],
  methodTitle: t('From source to signal'),
  steps: [
    { title: t('Collect'), description: t('Gather news, research, videos, and announcements across channels.') },
    { title: t('Extract'), description: t('Extract subject–relation–object triplets and classify quantum domains.') },
    { title: t('Explore'), description: t('Move through maps, networks, trends, and the source library with evidence intact.') },
  ],
  ctaTitle: t('Start with the source.'),
  ctaLead: t('Open the Atlas and choose the lens you need.'),
}))
</script>

<template>
  <PageShell>
    <div class="w-full space-y-8 pb-10">
      <PageHeroBanner
        :title="copy.title"
        :description="copy.principlesLead"
        image="/covers/models.jpg"
        :image-alt="copy.title"
      />

      <Card padding="none" custom-class="relative overflow-hidden">
        <div class="relative flex min-h-[320px] flex-col justify-between gap-8 p-6 sm:p-8">
          <div class="relative z-10 grid gap-6 lg:grid-cols-2">
            <div>
              <h2 class="text-xl font-medium text-primary m-0">{{ copy.principlesTitle }}</h2>
              <p class="mt-2 text-sm leading-6 text-secondary m-0">{{ copy.principlesLead }}</p>
            </div>
            <div class="space-y-3">
              <div v-for="principle in copy.principles" :key="principle.title">
                <h3 class="text-base font-medium text-primary m-0">{{ principle.title }}</h3>
                <p class="mt-1 text-xs leading-5 text-secondary m-0">{{ principle.description }}</p>
              </div>
            </div>
          </div>

          <div class="relative z-10 max-w-xl">
            <p class="text-xl font-semibold text-primary m-0">
              <span v-for="(line, index) in copy.titleLines" :key="index" class="block">{{ line }}</span>
            </p>
          </div>
        </div>
      </Card>

      <section class="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card padding="compact" custom-class="items-center justify-center text-center min-h-[112px]">
          <strong class="text-3xl font-semibold text-primary tabular-nums leading-none">
            <Skeleton v-if="statsPending" height="h-8" width="w-24" />
            <CountTo v-else-if="stats" :value="stats.total_sources" :duration="1000" />
            <span v-else>—</span>
          </strong>
          <span class="text-xs font-medium text-secondary">{{ copy.stats.sources }}</span>
        </Card>
        <Card padding="compact" custom-class="items-center justify-center text-center min-h-[112px]">
          <strong class="text-3xl font-semibold text-primary tabular-nums leading-none">
            <Skeleton v-if="statsPending" height="h-8" width="w-24" />
            <CountTo v-else-if="stats" :value="stats.total_triplets" format :duration="1200" />
            <span v-else>—</span>
          </strong>
          <span class="text-xs font-medium text-secondary">{{ copy.stats.triplets }}</span>
        </Card>
        <Card padding="compact" custom-class="items-center justify-center text-center min-h-[112px]">
          <strong class="text-3xl font-semibold text-primary tabular-nums leading-none">
            <Skeleton v-if="statsPending" height="h-8" width="w-24" />
            <CountTo v-else-if="stats" :value="stats.geo_count" :duration="900" />
            <span v-else>—</span>
          </strong>
          <span class="text-xs font-medium text-secondary">{{ copy.stats.sites }}</span>
        </Card>
        <Card padding="compact" custom-class="items-center justify-center text-center min-h-[112px]">
          <strong class="text-2xl font-semibold text-primary tabular-nums leading-none">
            <Skeleton v-if="statsPending" height="h-7" width="w-28" />
            <template v-else>{{ yearRange }}</template>
          </strong>
          <span class="text-xs font-medium text-secondary">{{ copy.stats.span }}</span>
        </Card>
      </section>

      <Card :title="copy.methodTitle">
        <template #header-right>
          <router-link to="/database" class="text-xs font-medium text-accent no-underline transition-colors hover:text-accent-hover">
            {{ t('Browse source library') }} ↗
          </router-link>
        </template>
        <div class="grid gap-4 md:grid-cols-3">
          <div v-for="step in copy.steps" :key="step.title" class="rounded-md border border-subtle bg-page p-4">
            <h3 class="text-base font-medium text-primary m-0">{{ step.title }}</h3>
            <p class="mt-1.5 text-xs leading-5 text-secondary m-0">{{ step.description }}</p>
          </div>
        </div>
      </Card>

      <Card>
        <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 class="text-xl font-medium text-primary m-0">{{ copy.ctaTitle }}</h2>
            <p class="mt-1 text-sm text-secondary m-0">{{ copy.ctaLead }}</p>
          </div>
          <router-link
            to="/dashboard"
            class="inline-flex h-9 flex-none items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white no-underline transition-colors hover:bg-accent-hover"
          >
            {{ copy.secondary }}
          </router-link>
        </div>
      </Card>

      <p class="px-2 flex flex-wrap justify-center gap-x-3 text-xs text-muted m-0">
        <span>{{ t('Boundaries: Natural Earth') }}</span>
        <span>{{ t('GeoThai / OCHA COD-AB (CC BY 3.0 IGO)') }}</span>
        <span>{{ t('Cat model: Vuena (CC0)') }}</span>
      </p>
    </div>
  </PageShell>
</template>

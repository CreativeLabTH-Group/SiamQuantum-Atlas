<script setup lang="ts">
import { computed, ref } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { useCorpusCoverageQuery, useStatsSummaryQuery, type AnalyticsFilters } from '@/api/queries'
import DonutBreakdown from '@/components/analytics/DonutBreakdown.vue'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import CountTo from '@/components/ui/CountTo.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import FilterFab from '@/components/ui/FilterFab.vue'
import PageHeroBanner from '@/components/ui/PageHeroBanner.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import {
  Select as UiSelect,
  SelectContent as UiSelectContent,
  SelectItem as UiSelectItem,
  SelectTrigger as UiSelectTrigger,
  SelectValue as UiSelectValue,
} from '@/components/ui/select'
import { t } from '@/composables/useLocale'

const selectedYear = ref('all')
const selectedPlatform = ref('all')
const selectedDomain = ref('all')
const filtersOpen = ref(false)

function toggleFilters() {
  filtersOpen.value = !filtersOpen.value
}
const activeFilters = computed<AnalyticsFilters>(() => ({
  year: selectedYear.value === 'all' ? undefined : selectedYear.value,
  platform: selectedPlatform.value === 'all' ? undefined : selectedPlatform.value,
  domain: selectedDomain.value === 'all' ? undefined : selectedDomain.value,
}))
const { data: stats, isPending: statsPending, isError: statsError, refetch: refetchStats } = useStatsSummaryQuery(activeFilters)
const { data: coverage, isPending: coveragePending, isError: coverageError, refetch: refetchCoverage } = useCorpusCoverageQuery(activeFilters)

const platformColors: Record<string, string> = {
  youtube: 'var(--sqa-text-primary)',
  gdelt: 'var(--sqa-success)',
  manual_seed: 'var(--sqa-blue)',
  web: 'var(--sqa-orange)',
}

const platformKeys = ['youtube', 'gdelt', 'manual_seed', 'web'] as const

function segmentWidth(count: number, total: number): string {
  return total > 0 ? `${(count / total) * 100}%` : '0%'
}

function platformName(platform: string) {
  switch (platform.toLowerCase()) {
    case 'youtube':
      return t('YouTube')
    case 'gdelt':
      return t('GDELT')
    case 'manual_seed':
      return t('Manual Seed')
    case 'web':
      return t('Web')
    default:
      return platform
  }
}

const years = computed(() => coverage.value?.years ?? [])

const yearRows = computed(() =>
  years.value.map((year) => {
    const counts = coverage.value?.by_year?.[year] ?? {}
    const segments = platformKeys
      .map((key) => ({
        key,
        count: counts[key] ?? 0,
        color: platformColors[key],
      }))
      .filter((segment) => segment.count > 0)
    return {
      year,
      total: segments.reduce((sum, segment) => sum + segment.count, 0),
      segments,
    }
  })
)

const maxYearTotal = computed(() =>
  Math.max(...yearRows.value.map((row) => row.total), 1)
)

function barHeight(total: number) {
  return `${Math.max((total / maxYearTotal.value) * 100, 2)}%`
}

function segmentHeight(count: number, total: number) {
  return `${total > 0 ? (count / total) * 100 : 0}%`
}

const peakYear = computed(() => {
  if (selectedYear.value !== 'all') {
    const row = yearRows.value.find((item) => item.year === selectedYear.value)
    return row ? { year: row.year, total: row.total } : { year: '—', total: 0 }
  }
  let best = { year: '—', total: 0 }
  for (const row of yearRows.value) {
    if (row.total > best.total) best = { year: row.year, total: row.total }
  }
  return best
})

const coveredYears = computed(() =>
  selectedYear.value === 'all' ? years.value.length : yearRows.value.some((row) => row.year === selectedYear.value) ? 1 : 0
)

const totalDocuments = computed(() => coverage.value?.total ?? stats.value?.total_sources ?? 0)

const domains = computed(() => coverage.value?.by_domain ?? [])
const maxDomain = computed(() => Math.max(...domains.value.map((item) => item.count), 1))

const domainColors = [
  'var(--sqa-text-primary)',
  'var(--sqa-blue)',
  'var(--sqa-success)',
  'var(--sqa-warning)',
  'var(--sqa-orange)',
  'var(--sqa-danger)',
  'var(--sqa-text-secondary)',
]

function domainColor(index: number) {
  return domainColors[index % domainColors.length]
}

const domainOptions = [
  'quantum_computing',
  'quantum_fundamentals',
  'quantum_education',
  'quantum_policy_industry',
  'quantum_communication',
  'quantum_materials',
  'quantum_sensing',
]

const platformFilterOptions = computed(() => [
  { value: 'all', label: t('All platforms') },
  { value: 'youtube', label: t('YouTube') },
  { value: 'gdelt', label: t('GDELT') },
  { value: 'manual_seed', label: t('Manual Seed') },
  { value: 'web', label: t('Web') },
])
const domainFilterOptions = computed(() => [
  { value: 'all', label: t('All domains') },
  ...domainOptions.map((domain) => ({ value: domain, label: domainName(domain) })),
])
const yearFilterOptions = computed(() => [
  { value: 'all', label: t('All years') },
  ...[...years.value].reverse().map((year) => ({ value: year, label: year })),
])

function domainName(domain: string) {
  switch (domain) {
    case 'quantum_computing':
      return t('Quantum Computing')
    case 'quantum_fundamentals':
      return t('Quantum Fundamentals')
    case 'quantum_education':
      return t('Quantum Education')
    case 'quantum_policy_industry':
      return t('Policy & Industry')
    case 'quantum_communication':
      return t('Communication & Security')
    case 'quantum_materials':
      return t('Materials & Sensing')
    case 'quantum_sensing':
      return t('Quantum Sensing')
    case 'not_applicable':
      return t('Not applicable')
    default:
      return domain.replace(/_/g, ' ')
  }
}

function domainWidth(count: number) {
  return `${Math.max((count / maxDomain.value) * 100, 2)}%`
}

const platformItems = computed(() =>
  (stats.value?.platforms ?? []).map((item) => ({
    key: item.platform,
    name: platformName(item.platform),
    count: item.count,
    color: platformColors[item.platform.toLowerCase()] ?? 'var(--sqa-text-secondary)',
  }))
)

const platformTotal = computed(() =>
  platformItems.value.reduce((sum, item) => sum + item.count, 0)
)

const analyticsLoading = computed(() => statsPending.value || coveragePending.value)
const analyticsError = computed(() => statsError.value || coverageError.value)

const domainSection = ref<HTMLElement | null>(null)
const annualSection = ref<HTMLElement | null>(null)

const domainInView = ref(false)
const annualInView = ref(false)

const { stop: stopDomainObserver } = useIntersectionObserver(
  domainSection,
  (entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return
    domainInView.value = true
    stopDomainObserver()
  },
  { threshold: 0.2 }
)

const { stop: stopAnnualObserver } = useIntersectionObserver(
  annualSection,
  (entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return
    annualInView.value = true
    stopAnnualObserver()
  },
  { threshold: 0.2 }
)

function retryAnalytics() {
  void refetchStats()
  void refetchCoverage()
}
</script>

<template>
  <PageShell>
    <div class="w-full select-none pb-6 space-y-6" :aria-busy="analyticsLoading">
      <PageHeroBanner
        :title="t('Trends & Analytics')"
        :description="t('Quantitative Analytics & Trend Modeling')"
        image="/covers/models.jpg"
        :image-alt="t('Trends & Analytics')"
      />

      <div
        class="grid w-full grid-cols-2 gap-2 lg:flex lg:w-full lg:flex-nowrap lg:items-center lg:justify-end"
        :class="filtersOpen ? '' : 'hidden lg:flex'"
      >
        <UiSelect v-model="selectedPlatform">
          <UiSelectTrigger class="w-full lg:w-[178px]">
            <UiSelectValue />
          </UiSelectTrigger>
          <UiSelectContent>
            <UiSelectItem v-for="option in platformFilterOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </UiSelectItem>
          </UiSelectContent>
        </UiSelect>

        <UiSelect v-model="selectedYear">
          <UiSelectTrigger class="w-full lg:w-[130px]">
            <UiSelectValue />
          </UiSelectTrigger>
          <UiSelectContent>
            <UiSelectItem v-for="option in yearFilterOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </UiSelectItem>
          </UiSelectContent>
        </UiSelect>

        <div class="col-span-2 lg:col-span-1">
          <UiSelect v-model="selectedDomain">
            <UiSelectTrigger class="w-full lg:w-[178px]">
              <UiSelectValue />
            </UiSelectTrigger>
            <UiSelectContent>
              <UiSelectItem v-for="option in domainFilterOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </UiSelectItem>
            </UiSelectContent>
          </UiSelect>
        </div>
      </div>

      <Alert v-if="analyticsError" variant="danger" :title="t('Unable to load analytics data')">
        <div class="mt-2">
          <Button variant="primary" size="sm" @click="retryAnalytics">
            {{ t('Retry') }}
          </Button>
        </div>
      </Alert>

      <!-- KPI cards + domain coverage -->
      <div class="grid grid-cols-1 xl:grid-cols-[1.05fr_0.95fr] gap-4 items-stretch">
        <div class="grid grid-cols-2 gap-3 sm:gap-4">
          <Card padding="compact" custom-class="items-center justify-center text-center min-h-[116px]">
            <strong class="flex min-h-[2rem] items-center justify-center text-3xl sm:text-4xl font-semibold text-primary tabular-nums leading-none">
              <Skeleton v-if="analyticsLoading" height="h-9" width="w-24" />
              <CountTo v-else :value="totalDocuments" :duration="1100" />
            </strong>
            <span class="text-xs font-medium text-secondary">{{ t('Corpus Sources') }}</span>
          </Card>
          <Card padding="compact" custom-class="items-center justify-center text-center min-h-[116px]">
            <strong class="flex min-h-[2rem] items-center justify-center text-3xl sm:text-4xl font-semibold text-primary tabular-nums leading-none">
              <Skeleton v-if="analyticsLoading" height="h-9" width="w-24" />
              <CountTo v-else :value="stats?.total_triplets ?? 0" format :duration="1200" />
            </strong>
            <span class="text-xs font-medium text-secondary">{{ t('SRO Triplets') }}</span>
          </Card>
          <Card padding="compact" custom-class="items-center justify-center text-center min-h-[116px]">
            <strong class="flex min-h-[2rem] items-center justify-center text-3xl sm:text-4xl font-semibold text-primary tabular-nums leading-none">
              <Skeleton v-if="analyticsLoading" height="h-9" width="w-20" />
              <CountTo v-else :value="coveredYears" :duration="900" />
            </strong>
            <span class="text-xs font-medium text-secondary">{{ t('Years Covered') }}</span>
          </Card>
          <Card padding="compact" custom-class="items-center justify-center text-center min-h-[116px]">
            <strong class="flex min-h-[2rem] items-center justify-center text-3xl sm:text-4xl font-semibold text-primary tabular-nums leading-none">
              <Skeleton v-if="analyticsLoading" height="h-9" width="w-16" />
              <template v-else>{{ peakYear.year }}</template>
            </strong>
            <span class="text-xs font-medium text-secondary">{{ t('Peak Year') }}</span>
          </Card>
        </div>

        <!-- Domain coverage -->
        <div ref="domainSection" class="h-full">
          <Card
            :title="t('Quantum Domain Coverage')"
            :subtitle="t('Document distribution across quantum domains in the current corpus.')"
            custom-class="h-full"
          >
            <div v-if="analyticsLoading" class="space-y-3" aria-hidden="true">
              <Skeleton v-for="i in 7" :key="i" height="h-5" />
            </div>
            <EmptyState v-else-if="domains.length === 0" :title="t('No domain data available')" />
            <div v-else class="space-y-3">
              <div v-for="(domain, index) in domains" :key="domain.domain" class="space-y-1.5">
                <div class="flex items-center justify-between gap-3 text-xs">
                  <span class="font-medium text-primary truncate">{{ domainName(domain.domain) }}</span>
                  <span class="text-secondary tabular-nums flex-shrink-0"><CountTo :value="domain.count" :duration="900" /></span>
                </div>
                <div class="h-2 rounded-full bg-page border border-subtle overflow-hidden">
                  <div
                    class="h-full rounded-full transition-all duration-700"
                    :class="{ 'domain-grow': domainInView }"
                    :style="{ width: domainWidth(domain.count), background: domainColor(index) }"
                  />
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <!-- Annual volume + platform split -->
      <div class="grid grid-cols-1 xl:grid-cols-[1.6fr_0.9fr] gap-4">
        <!-- Annual volume -->
        <div ref="annualSection">
          <Card :title="t('Annual Corpus Volume')" :subtitle="t('By platform, 2016–2026')">
            <template #header-right>
              <Badge variant="neutral">{{ t('Yearly') }}</Badge>
            </template>

            <div v-if="analyticsLoading" class="space-y-4" aria-hidden="true">
              <div class="flex h-[180px] items-end gap-2 sm:h-[220px]">
                <div
                  v-for="(barHeight, index) in [45, 65, 55, 75, 60, 85, 70, 95]"
                  :key="index"
                  class="flex flex-1 items-end"
                  :style="{ height: `${barHeight}%` }"
                >
                  <Skeleton height="h-full" width="w-full" />
                </div>
              </div>
              <div class="flex flex-wrap gap-4">
                <Skeleton v-for="i in 4" :key="i" height="h-3" width="w-16" />
              </div>
            </div>

            <template v-else>
            <div class="space-y-2 sm:hidden">
              <div
                v-for="row in yearRows"
                :key="`mobile-${row.year}`"
                class="grid grid-cols-[42px_minmax(0,1fr)_32px] items-center gap-2 transition-opacity"
                :class="selectedYear !== 'all' && row.year !== selectedYear ? 'opacity-30' : ''"
              >
                <span class="text-xs text-muted tabular-nums">{{ row.year }}</span>
                <div class="flex h-2.5 overflow-hidden rounded-full bg-surface-hover">
                  <div
                    v-for="segment in row.segments"
                    :key="segment.key"
                    :style="{ width: segmentWidth(segment.count, row.total), background: segment.color }"
                    :title="`${platformName(segment.key)}: ${segment.count}`"
                  />
                </div>
                <span class="text-right text-xs text-secondary tabular-nums">{{ row.total }}</span>
              </div>
            </div>

            <div class="hidden items-end gap-2 pt-2 sm:flex sm:h-[220px]">
              <div
                v-for="row in yearRows"
                :key="row.year"
                class="flex-1 min-w-0 h-full flex flex-col items-center gap-2 transition-opacity"
                :class="selectedYear !== 'all' && row.year !== selectedYear ? 'opacity-30' : ''"
              >
                <div class="w-full flex-1 flex items-end">
                  <div
                    class="w-full rounded-t-sm overflow-hidden flex flex-col-reverse bg-surface-hover"
                    :class="{ 'bar-grow': annualInView }"
                    :style="{ height: barHeight(row.total) }"
                  >
                    <div
                      v-for="segment in row.segments"
                      :key="segment.key"
                      :style="{ height: segmentHeight(segment.count, row.total), background: segment.color }"
                      :title="`${platformName(segment.key)}: ${segment.count}`"
                    />
                  </div>
                </div>
                <span class="text-xs text-muted tabular-nums">{{ row.year }}</span>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span v-for="key in platformKeys" :key="key" class="inline-flex items-center gap-1.5 text-xs text-secondary">
                <span class="w-2 h-2 rounded-full" :style="{ background: platformColors[key] }" />
                {{ platformName(key) }}
              </span>
            </div>
            </template>
          </Card>
        </div>

        <!-- Platform split -->
        <Card
          :title="t('Platforms & Corpus Signals')"
          :subtitle="t('Corpus volume segmented by channel of origin')"
          custom-class="h-full"
        >
          <div v-if="analyticsLoading" class="flex flex-1 flex-col items-center justify-center gap-5 py-2" aria-hidden="true">
            <Skeleton variant="circle" width="w-36" height="h-36" />
            <div class="w-full space-y-2">
              <Skeleton v-for="i in 4" :key="i" height="h-4" width="w-full" />
            </div>
          </div>
          <DonutBreakdown v-else class="flex-1" :items="platformItems" :total="platformTotal" :unit="t('sources')" />
        </Card>
      </div>

      <FilterFab @toggle="toggleFilters" />
    </div>
  </PageShell>
</template>

<style scoped>
.bar-grow {
  transform-origin: bottom;
  animation: bar-grow 700ms cubic-bezier(0.2, 0, 0, 1) both;
}

@keyframes bar-grow {
  from {
    transform: scaleY(0);
    opacity: 0.35;
  }
  to {
    transform: scaleY(1);
    opacity: 1;
  }
}

.domain-grow {
  transform-origin: left;
  animation: domain-grow 700ms cubic-bezier(0.2, 0, 0, 1) both;
}

@keyframes domain-grow {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}
</style>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useGeoListQuery, type GeoItem } from '@/api/queries'
import QuantumGlobe from '@/components/globe/QuantumGlobe.vue'
import GeoMap from '@/components/map/GeoMap.vue'
import NetworkPage from '@/pages/NetworkPage.vue'
import AppTooltip from '@/components/ui/AppTooltip.vue'
import FilterFab from '@/components/ui/FilterFab.vue'
import {
  Select as UiSelect,
  SelectContent as UiSelectContent,
  SelectItem as UiSelectItem,
  SelectTrigger as UiSelectTrigger,
  SelectValue as UiSelectValue,
} from '@/components/ui/select'
import { t } from '@/composables/useLocale'
import {
  DOMAIN_ORDER,
  aggregateGeoClusters,
  countryLabel,
  domainLabel,
  filterGeoItems,
  nearestPlaceLabel,
  platformLabel,
  type GeoCluster,
  type GeoFilters,
} from '@/lib/geo'

type AtlasMode = 'globe' | 'network'

const route = useRoute()
const router = useRouter()
const { data: geoData, isError, error, refetch } = useGeoListQuery('strict')

const mode = ref<AtlasMode>(route.query.view === 'network' ? 'network' : 'globe')
const isGlobe = computed(() => mode.value === 'globe')
const filters = reactive<GeoFilters>({
  query: '',
  platform: 'all',
  domain: 'all',
  year: 'all',
})
const filtersOpen = ref(false)
const selectedKey = ref<string | null>(null)
const globeRef = ref<InstanceType<typeof QuantumGlobe> | null>(null)
const webglAvailable = ref(canUseWebGL())

const filteredItems = computed(() => filterGeoItems(geoData.value ?? [], filters))
const clusters = computed(() => aggregateGeoClusters(filteredItems.value))
const selectedCluster = computed(() =>
  clusters.value.find((cluster) => cluster.key === selectedKey.value) ?? null
)
const selectedItems = computed(() => selectedCluster.value?.items ?? [])
const selectedSource = ref<GeoItem | null>(null)
const panelRef = ref<HTMLElement | null>(null)
let panelHeightTimer: number | null = null

const panelState = computed(() =>
  selectedSource.value ? 'source' : selectedCluster.value ? 'cluster' : 'clusters'
)

watch(panelState, async () => {
  const panel = panelRef.value
  if (!panel) return

  const startHeight = panel.getBoundingClientRect().height
  await nextTick()

  const next = panelRef.value
  if (!next) return

  if (panelHeightTimer !== null) window.clearTimeout(panelHeightTimer)
  next.style.transition = 'none'
  next.style.height = `${startHeight}px`
  next.style.height = 'auto'
  const endHeight = next.getBoundingClientRect().height
  next.style.height = `${startHeight}px`
  void next.offsetHeight
  next.style.transition = 'height 280ms cubic-bezier(0.2, 0, 0, 1)'
  next.style.height = `${endHeight}px`

  panelHeightTimer = window.setTimeout(() => {
    next.style.transition = ''
    next.style.height = ''
    panelHeightTimer = null
  }, 300)
})

onUnmounted(() => {
  if (panelHeightTimer !== null) window.clearTimeout(panelHeightTimer)
})

const sourceCode = computed(() =>
  selectedSource.value ? `SQA-${selectedSource.value.source_id}` : ''
)
const sourceLocationLabel = computed(() =>
  selectedSource.value ? sourceLocation(selectedSource.value) : ''
)
const sourceFocusTags = computed(() => {
  const item = selectedSource.value
  if (!item) return []
  return [
    item.quantum_domain ? t(domainLabel(item.quantum_domain)) : t('Unclassified'),
    platformLabel(item.platform).toUpperCase(),
    item.city ?? item.region ?? item.channel_country ?? '',
    item.isp ?? item.asn_org ?? '',
  ].filter((value, index, values) => value && values.indexOf(value) === index)
})
const sourceFetchedAgo = computed(() => {
  const fetchedAt = selectedSource.value?.fetched_at
  if (!fetchedAt) return '—'
  const time = new Date(fetchedAt).getTime()
  if (!Number.isFinite(time)) return '—'
  const days = Math.max(0, Math.floor((Date.now() - time) / 86_400_000))
  return `${days}d`
})
const activeFilterCount = computed(() => {
  let count = 0
  if (filters.query.trim()) count += 1
  if (filters.platform !== 'all') count += 1
  if (filters.domain !== 'all') count += 1
  if (filters.year !== 'all') count += 1
  return count
})

const platforms = computed(() => {
  const values = new Set((geoData.value ?? []).map((item) => item.platform).filter(Boolean))
  return [...values].sort()
})

const domains = computed(() => {
  const values = new Set(
    (geoData.value ?? [])
      .map((item) => item.quantum_domain)
      .filter((value): value is string => Boolean(value))
  )
  return DOMAIN_ORDER.filter((domain) => values.has(domain)).concat(
    [...values].filter((domain) => !DOMAIN_ORDER.includes(domain))
  )
})

const years = computed(() => {
  const values = new Set(
    (geoData.value ?? [])
      .map((item) => item.published_year)
      .filter((value): value is number => typeof value === 'number')
  )
  return [...values].sort((a, b) => b - a)
})

function setMode(nextMode: AtlasMode) {
  mode.value = nextMode
  router.replace({
    path: '/atlas',
    query: { ...route.query, view: nextMode },
  })
}

function selectCluster(cluster: GeoCluster) {
  selectedKey.value = cluster.key
  selectedSource.value = null
}

function clearSelection() {
  selectedKey.value = null
  selectedSource.value = null
}

function selectSource(item: GeoItem) {
  selectedSource.value = item
}

function clearSelectedSource() {
  selectedSource.value = null
}

function sourceLocation(item: GeoItem) {
  if (item.is_approximate) {
    return item.channel_country
      ? `${countryLabel(item.channel_country)} · ${t('Approximate centroid')}`
      : t('Approximate country centroid')
  }
  const places = [...new Set([item.city, item.region].filter(Boolean))]
  return (
    places.join(', ') ||
    nearestPlaceLabel(item.lat, item.lng) ||
    item.isp ||
    t('Unknown location')
  )
}

function sourceDomain(item: GeoItem) {
  return item.quantum_domain ? t(domainLabel(item.quantum_domain)) : t('Unclassified')
}

function onGeoPointSelect(item: GeoItem) {
  const cluster = clusters.value.find((entry) =>
    entry.items.some((source) => source.source_id === item.source_id)
  )
  if (cluster) selectCluster(cluster)
}

function onGeoSourceSelect(item: GeoItem) {
  const cluster = clusters.value.find((entry) =>
    entry.items.some((source) => source.source_id === item.source_id)
  )
  if (!cluster) return
  selectCluster(cluster)
  selectedSource.value = item
}

function canUseWebGL() {
  if (typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    )
  } catch {
    return false
  }
}

watch(
  () => route.query.view,
  (view) => {
    mode.value = view === 'network' ? 'network' : 'globe'
  }
)

watch(clusters, (nextClusters) => {
  if (selectedKey.value && !nextClusters.some((cluster) => cluster.key === selectedKey.value)) {
    selectedKey.value = null
    selectedSource.value = null
  }
  if (
    selectedSource.value &&
    !nextClusters.some((cluster) =>
      cluster.items.some((item) => item.source_id === selectedSource.value?.source_id)
    )
  ) {
    selectedSource.value = null
  }
})

watch(mode, () => {
  selectedKey.value = null
  selectedSource.value = null
})
</script>

<template>
  <div class="relative h-full w-full overflow-hidden bg-page text-primary">
    <template v-if="isGlobe">
      <QuantumGlobe
        v-if="webglAvailable"
        ref="globeRef"
        :clusters="clusters"
        :selected-key="selectedKey"
        class="absolute inset-0"
        @select-cluster="selectCluster"
      />
      <GeoMap
        v-else
        :points="filteredItems"
        :selected-id="selectedCluster?.primary.source_id ?? null"
        height="100%"
        class="absolute inset-0"
        @select-point="onGeoPointSelect"
        @select-source="onGeoSourceSelect"
      />

      <div class="pointer-events-none absolute inset-0 z-20">
        <header class="flex flex-wrap items-start justify-between gap-3 p-5 md:p-7">
          <div class="pointer-events-auto flex w-full items-center justify-between gap-3 lg:w-auto lg:justify-start">
            <h1 class="pointer-events-auto whitespace-nowrap text-xl font-semibold tracking-tight text-primary sm:text-2xl leading-tight m-0 lg:ml-6">SIAM QUANTUM ATLAS</h1>
          </div>

          <div class="pointer-events-auto flex w-full items-center gap-1 overflow-hidden atlas-ci-bar rounded-md p-1 sm:w-auto">
            <button
              type="button"
              class="min-h-[36px] flex-1 justify-center rounded-sm px-4 py-1.5 text-sm font-medium transition-colors sm:flex-none cursor-pointer"
              :class="isGlobe ? 'bg-accent text-white' : 'text-secondary hover:text-primary hover:bg-surface-hover'"
              @click="setMode('globe')"
            >
              {{ t('Globe') }}
            </button>
            <button
              type="button"
              class="min-h-[36px] flex-1 justify-center rounded-sm px-4 py-1.5 text-sm font-medium transition-colors sm:flex-none cursor-pointer"
              :class="!isGlobe ? 'bg-accent text-white' : 'text-secondary hover:text-primary hover:bg-surface-hover'"
              @click="setMode('network')"
            >
              {{ t('Network') }}
            </button>
          </div>
        </header>

        <div class="pointer-events-auto absolute bottom-24 right-5 z-40 hidden md:block lg:hidden">
          <FilterFab :count="activeFilterCount" @toggle="filtersOpen = !filtersOpen" />
        </div>

        <aside
          class="pointer-events-auto absolute left-5 right-5 top-32 w-auto max-w-none atlas-ci-panel rounded-md p-4 text-primary md:left-7 md:right-auto md:top-24 md:max-w-[19rem] lg:ml-6"
          :class="filtersOpen ? 'block' : 'hidden lg:block'"
        >
          <div class="flex items-center justify-between gap-3">
            <h2 class="text-xs font-semibold text-secondary m-0">{{ t('Filters') }}</h2>
            <div class="flex items-center gap-3">
              <button
                type="button"
                class="flex h-6 w-6 items-center justify-center rounded-sm border border-subtle bg-surface-hover text-xs text-secondary transition-colors hover:text-primary lg:hidden cursor-pointer"
                :aria-label="t('Close')"
                @click="filtersOpen = false"
              >
                ✕
              </button>
            </div>
          </div>

          <label class="mt-3 block">
            <input
              v-model="filters.query"
              type="search"
              :placeholder="t('Search sources, cities, channels...')"
              class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-accent"
            />
          </label>

          <div class="mt-3 grid grid-cols-1 gap-3">
            <label class="block">
              <UiSelect v-model="filters.platform">
                <UiSelectTrigger class="h-10 text-sm">
                  <UiSelectValue />
                </UiSelectTrigger>
                <UiSelectContent>
                  <UiSelectItem value="all" class="text-sm">{{ t('All platforms') }}</UiSelectItem>
                  <UiSelectItem v-for="platform in platforms" :key="platform" :value="platform" class="text-sm">
                    {{ t(platformLabel(platform)) }}
                  </UiSelectItem>
                </UiSelectContent>
              </UiSelect>
            </label>

            <label class="block">
              <UiSelect v-model="filters.domain">
                <UiSelectTrigger class="h-10 text-sm">
                  <UiSelectValue />
                </UiSelectTrigger>
                <UiSelectContent>
                  <UiSelectItem value="all" class="text-sm">{{ t('All domains') }}</UiSelectItem>
                  <UiSelectItem v-for="domain in domains" :key="domain" :value="domain" class="text-sm">
                    {{ t(domainLabel(domain)) }}
                  </UiSelectItem>
                </UiSelectContent>
              </UiSelect>
            </label>

            <label class="block">
              <UiSelect v-model="filters.year">
                <UiSelectTrigger class="h-10 text-sm">
                  <UiSelectValue />
                </UiSelectTrigger>
                <UiSelectContent>
                  <UiSelectItem value="all" class="text-sm">{{ t('All years') }}</UiSelectItem>
                  <UiSelectItem v-for="year in years" :key="year" :value="String(year)" class="text-sm">
                    {{ year }}
                  </UiSelectItem>
                </UiSelectContent>
              </UiSelect>
            </label>
          </div>
        </aside>

        <section
          ref="panelRef"
          class="pointer-events-auto absolute bottom-[calc(env(safe-area-inset-bottom)+92px)] left-4 right-4 z-30 max-h-[42%] flex-col overflow-hidden atlas-ci-panel rounded-md text-primary md:bottom-auto md:right-7 md:left-auto md:top-24 md:max-h-[calc(100%-9rem)] md:w-[22rem]"
          :class="selectedCluster ? 'flex' : 'hidden md:flex'"
        >
          <template v-if="selectedCluster && selectedSource">
            <div class="flex items-center justify-between gap-2 border-b border-subtle px-3 py-2.5">
              <button
                type="button"
                class="rounded-sm px-3 py-1.5 text-xs font-medium text-secondary transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer"
                @click="clearSelectedSource"
              >
                ← {{ t('Back to sources') }}
              </button>
              <button
                type="button"
                class="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-sm border border-subtle bg-surface-hover text-xs text-secondary transition-colors hover:text-primary cursor-pointer"
                :aria-label="t('Close')"
                @click="clearSelection"
              >
                ✕
              </button>
            </div>

            <div class="no-scrollbar scrollbar-hide min-h-0 flex-1 overflow-y-auto p-4">
              <h2 class="m-0 text-base font-semibold leading-snug text-primary">{{ selectedSource.title }}</h2>
              <p class="mt-1.5 text-xs text-muted">{{ sourceLocationLabel }}</p>

              <div
                v-if="selectedSource.is_approximate"
                class="mt-3 rounded-sm border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs leading-relaxed text-amber-200"
              >
                {{ t('Country-level location only') }}
              </div>

              <section class="mt-4">
                <p class="text-xs font-medium text-secondary m-0">{{ t('Domain Focus') }}</p>
                <div class="mt-2 flex flex-wrap gap-1.5">
                  <span
                    v-for="tag in sourceFocusTags"
                    :key="tag"
                    class="rounded-sm px-2 py-0.5 text-xs font-medium"
                    :class="tag.toUpperCase() === 'YOUTUBE' ? 'bg-danger/15 text-danger border border-danger/30' : 'bg-page border border-subtle text-secondary'"
                  >
                    {{ tag }}
                  </span>
                </div>
              </section>

              <section class="mt-4">
                <p class="text-xs font-medium text-secondary m-0">{{ t('Live Telemetry') }}</p>
                <div class="mt-2 grid grid-cols-3 gap-2">
                  <div class="flex aspect-square items-center justify-center rounded-sm border border-subtle bg-page px-2.5 py-2 text-center">
                    <p class="text-xs font-semibold text-primary m-0">{{ sourceCode }}</p>
                  </div>
                  <div class="flex aspect-square items-center justify-center rounded-sm border border-subtle bg-page px-2.5 py-2 text-center">
                    <p class="text-xs font-semibold text-primary tabular-nums m-0">{{ selectedSource.published_year ?? '—' }}</p>
                  </div>
                  <div class="flex aspect-square items-center justify-center rounded-sm border border-subtle bg-page px-2.5 py-2 text-center">
                    <p class="text-xs font-semibold text-success m-0">{{ sourceFetchedAgo }}</p>
                  </div>
                </div>
              </section>

              <div class="mt-4 grid grid-cols-2 gap-2 pb-1">
                <a
                  :href="selectedSource.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex min-h-[36px] items-center justify-center rounded-sm bg-accent px-2.5 py-2 text-center text-xs font-medium text-white no-underline transition-colors hover:bg-accent-hover"
                >
                  {{ t('Open Source') }}
                </a>
                <router-link
                  :to="{ path: '/database', query: { q: selectedSource.title } }"
                  class="inline-flex min-h-[36px] items-center justify-center rounded-sm border border-subtle bg-surface px-2.5 py-2 text-center text-xs font-medium text-primary no-underline transition-colors hover:bg-surface-hover"
                >
                  {{ t('View Library') }}
                </router-link>
              </div>
            </div>
          </template>

          <template v-else-if="selectedCluster">
            <div class="flex items-start justify-between gap-3 border-b border-subtle p-4">
              <div class="min-w-0">
                <div class="flex min-w-0 items-baseline gap-2">
                  <h2 class="m-0 min-w-0 truncate text-base font-semibold text-primary">{{ selectedCluster.label }}</h2>
                  <AppTooltip :content="t('Total sources in this cluster')" side="bottom">
                    <p class="shrink-0 cursor-help whitespace-nowrap text-xs text-muted m-0 tabular-nums">
                      {{ selectedCluster.items.length }} {{ selectedCluster.items.length === 1 ? t('source') : t('sources') }}
                      <span v-if="selectedCluster.exact && selectedCluster.approximateCount">
                        · {{ selectedCluster.approximateCount }} {{ t('approximate') }}
                      </span>
                    </p>
                  </AppTooltip>
                </div>
                <p
                  v-if="selectedCluster.approximateCount === selectedCluster.items.length"
                  class="mt-2 rounded-sm border border-amber-500/30 bg-amber-500/10 px-2 py-1.5 text-xs leading-relaxed text-amber-200 m-0"
                >
                  {{ t('All sources in this cluster share the same country centroid.') }}
                </p>
              </div>
              <button
                type="button"
                class="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-sm border border-subtle bg-surface-hover text-xs text-secondary transition-colors hover:text-primary cursor-pointer"
                :aria-label="t('Close')"
                @click="clearSelection"
              >
                ✕
              </button>
            </div>

            <div class="no-scrollbar scrollbar-hide min-h-0 flex-1 overflow-y-auto p-3">
              <div class="space-y-2">
                <button
                  v-for="item in selectedItems"
                  :key="item.source_id"
                  type="button"
                  class="group flex w-full items-start gap-2 rounded-md border border-subtle bg-page p-3 text-left transition-colors hover:bg-surface-hover cursor-pointer"
                  @click="selectSource(item)"
                >
                  <span class="min-w-0 flex-1">
                    <span class="line-clamp-2 block text-sm font-medium leading-snug text-primary">{{ item.title }}</span>
                    <span class="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      <span
                        class="rounded-sm px-1.5 py-0.5 font-medium"
                        :class="item.platform.toLowerCase() === 'youtube' ? 'bg-danger/15 text-danger' : 'bg-surface text-secondary border border-subtle'"
                      >
                        {{ t(platformLabel(item.platform)) }}
                      </span>
                      <span class="tabular-nums">{{ item.published_year ?? '—' }}</span>
                      <span class="truncate">{{ sourceLocation(item) }}</span>
                      <AppTooltip
                        v-if="item.is_approximate"
                        :content="t('Country-level location only')"
                        side="top"
                      >
                        <span class="cursor-help rounded-sm border border-subtle bg-surface px-1.5 py-0.5 text-secondary">{{ t('approximate') }}</span>
                      </AppTooltip>
                    </span>
                    <span class="mt-1.5 block truncate text-xs text-accent">{{ sourceDomain(item) }}</span>
                  </span>
                  <span class="mt-0.5 flex-shrink-0 text-sm text-muted transition-colors group-hover:text-accent">→</span>
                </button>
              </div>
            </div>
          </template>

          <template v-else>
            <div class="no-scrollbar scrollbar-hide min-h-0 flex-1 overflow-y-auto p-3">
              <div class="mb-2 flex items-center justify-between px-1">
                <div class="flex items-center gap-2">
                  <p class="text-xs font-semibold text-secondary m-0">{{ t('Source clusters') }}</p>
                  <AppTooltip :content="t('Click a cluster to inspect its sources.')" side="bottom">
                    <button
                      type="button"
                      class="flex h-5 w-5 items-center justify-center rounded-sm bg-surface-hover text-secondary transition-colors hover:text-primary cursor-pointer"
                      :aria-label="t('More information')"
                    >
                      <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 11v5" />
                        <circle cx="12" cy="7.5" r="0.8" fill="currentColor" stroke="none" />
                      </svg>
                    </button>
                  </AppTooltip>
                </div>
                <span class="rounded-sm border border-subtle bg-page px-2 py-0.5 text-xs text-secondary tabular-nums">{{ clusters.length }}</span>
              </div>

              <div v-if="clusters.length" class="space-y-2">
                <button
                  v-for="cluster in clusters"
                  :key="cluster.key"
                  type="button"
                  class="flex w-full items-center gap-3 rounded-md border border-subtle bg-page p-3 text-left transition-colors hover:bg-surface-hover cursor-pointer"
                  @click="selectCluster(cluster)"
                >
                  <span class="min-w-0 flex-1 truncate text-sm font-medium text-primary">{{ cluster.label }}</span>
                  <span class="flex flex-shrink-0 items-center gap-2 text-xs text-muted tabular-nums">
                    <span class="whitespace-nowrap">
                      {{ cluster.items.length }} {{ cluster.items.length === 1 ? t('source') : t('sources') }}
                      <span v-if="cluster.approximateCount"> · {{ cluster.approximateCount }} {{ t('approximate') }}</span>
                    </span>
                    <span class="text-accent">→</span>
                  </span>
                </button>
              </div>

              <div v-else class="flex flex-col items-center justify-center px-4 py-10 text-center">
                <span class="flex h-10 w-10 items-center justify-center rounded-md bg-accent-tint text-accent">
                  <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.8">
                    <circle cx="12" cy="10" r="3" />
                    <path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" />
                  </svg>
                </span>
                <p class="mt-3 text-sm font-medium text-secondary m-0">{{ t('No source clusters match these filters') }}</p>
              </div>
            </div>
          </template>
        </section>

        <div class="pointer-events-auto absolute bottom-5 left-5 z-30 hidden items-center gap-1 atlas-ci-panel rounded-md p-1 md:left-7 md:flex lg:ml-6">
          <button
            type="button"
            class="rounded-sm px-3 py-1.5 text-xs font-medium text-secondary transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer"
            @click="globeRef?.resetView()"
          >
            {{ t('Reset view') }}
          </button>
        </div>

        <div
          class="pointer-events-auto absolute right-4 z-40 flex flex-col items-end gap-2 md:hidden"
          :class="selectedCluster ? 'bottom-[calc(42%+calc(env(safe-area-inset-bottom)+92px)+0.75rem)]' : 'bottom-[calc(env(safe-area-inset-bottom)+92px)]'"
        >
          <div class="flex items-center gap-1 atlas-ci-panel rounded-md p-1">
            <button
              type="button"
              class="rounded-sm px-3 py-1.5 text-xs font-medium text-secondary transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer"
              @click="globeRef?.resetView()"
            >
              {{ t('Reset view') }}
            </button>
          </div>
          <FilterFab :count="activeFilterCount" @toggle="filtersOpen = !filtersOpen" />
        </div>

        <div
          v-if="isError"
          class="pointer-events-auto absolute left-1/2 top-1/2 z-40 w-[min(90vw,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-md border border-danger/30 bg-surface p-5 text-center shadow-popover"
        >
          <p class="text-sm font-semibold text-primary m-0">{{ t('Could not load geospatial sources') }}</p>
          <p class="mt-1 text-xs text-secondary m-0">{{ error?.message }}</p>
          <button
            type="button"
            class="mt-4 rounded-sm bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover cursor-pointer"
            @click="() => refetch()"
          >
            {{ t('Retry') }}
          </button>
        </div>
      </div>
    </template>

    <template v-else>
      <div class="absolute inset-0">
        <NetworkPage />
      </div>
      <div class="pointer-events-none absolute inset-x-0 top-0 z-40 flex flex-wrap items-start justify-between gap-3 p-5 md:p-7">
        <h1 class="pointer-events-auto whitespace-nowrap text-xl font-semibold tracking-tight text-primary sm:text-2xl leading-tight m-0 lg:ml-6">
          SIAM QUANTUM ATLAS
        </h1>
        <div class="pointer-events-auto flex w-full flex-shrink-0 items-center gap-1 overflow-hidden atlas-ci-bar rounded-md p-1 sm:w-auto">
          <button
            type="button"
            class="min-h-[36px] flex-1 justify-center whitespace-nowrap rounded-sm px-4 py-1.5 text-sm font-medium transition-colors text-secondary hover:text-primary hover:bg-surface-hover sm:flex-none cursor-pointer"
            @click="setMode('globe')"
          >
            {{ t('Globe') }}
          </button>
          <button
            type="button"
            class="min-h-[36px] flex-1 justify-center whitespace-nowrap rounded-sm bg-accent px-4 py-1.5 text-sm font-medium text-white sm:flex-none cursor-pointer"
          >
            {{ t('Network') }}
          </button>
        </div>
      </div>
    </template>
  </div>
</template>


<style scoped>
.atlas-ci-panel {
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  box-shadow: var(--shadow-popover);
}

.atlas-ci-bar {
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  box-shadow: var(--shadow-popover);
}

.scrollbar-hide {
  scrollbar-width: none !important;
  -ms-overflow-style: none !important;
  scrollbar-color: transparent transparent !important;
}

.scrollbar-hide::-webkit-scrollbar,
.scrollbar-hide::-webkit-scrollbar-track,
.scrollbar-hide::-webkit-scrollbar-thumb {
  display: none !important;
  width: 0 !important;
  height: 0 !important;
  background: transparent !important;
}
</style>

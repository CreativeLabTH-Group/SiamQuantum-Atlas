<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useApprovedSubmissionsQuery, useSourcesQuery, type AdminSubmission, type SourceItem } from '@/api/queries'
import AppTooltip from '@/components/ui/AppTooltip.vue'
import Button from '@/components/ui/Button.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import FilterFab from '@/components/ui/FilterFab.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
import SegmentedToggle from '@/components/ui/SegmentedToggle.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { t } from '@/composables/useLocale'

const route = useRoute()
const { data: sources, isPending, isError, error: sourcesError, refetch } = useSourcesQuery()
const { data: approvedSubmissions } = useApprovedSubmissionsQuery()

const searchQuery = ref(String(route.query.q ?? ''))
const selectedPlatform = ref('all')
const selectedYear = ref('all')
const filtersOpen = ref(false)

function toggleFilters() {
  filtersOpen.value = !filtersOpen.value
}
const currentPage = ref(1)
const pageSize = 16

type ViewMode = 'table' | 'card'
const isMobileViewport = ref(false)
const viewMode = ref<ViewMode>(
  typeof localStorage !== 'undefined' && localStorage.getItem('sq_db_view') === 'card' ? 'card' : 'table'
)
watch(viewMode, (mode) => localStorage.setItem('sq_db_view', mode))

function syncViewport() {
  isMobileViewport.value = window.innerWidth < 768
  if (isMobileViewport.value) viewMode.value = 'card'
}

onMounted(() => {
  syncViewport()
  window.addEventListener('resize', syncViewport)
})

onUnmounted(() => {
  window.removeEventListener('resize', syncViewport)
})

const viewOptions = computed(() => [
  { value: 'table', label: t('Table') },
  { value: 'card', label: t('Card') },
])

function setViewMode(value: string) {
  if (value === 'table' || value === 'card') viewMode.value = value
}

function submissionToSource(item: AdminSubmission): SourceItem | null {
  if (!item.source_url) return null
  const parsedYear = item.created_at ? new Date(item.created_at).getFullYear() : new Date().getFullYear()
  return {
    id: 1_000_000 + item.id,
    display_id: `C${item.id}`,
    title: item.title,
    url: item.source_url,
    platform: 'community',
    published_year: Number.isFinite(parsedYear) ? parsedYear : new Date().getFullYear(),
    raw_text: item.description,
    channel_title: item.submitted_by,
  }
}

const allSources = computed(() => {
  const base = sources.value ?? []
  const seen = new Set(base.map((item) => item.url))
  const community = (approvedSubmissions.value ?? [])
    .map(submissionToSource)
    .filter((item): item is SourceItem => {
      if (!item || seen.has(item.url)) return false
      seen.add(item.url)
      return true
    })
  return [...base, ...community].sort(
    (a, b) => (b.published_year ?? 0) - (a.published_year ?? 0) || b.id - a.id
  )
})

const filteredSources = computed(() => {
  return allSources.value.filter((item: SourceItem) => {
    const matchSearch =
      !searchQuery.value ||
      item.title?.toLowerCase().includes(searchQuery.value.toLowerCase()) ||
      item.url?.toLowerCase().includes(searchQuery.value.toLowerCase()) ||
      item.raw_text?.toLowerCase().includes(searchQuery.value.toLowerCase())

    const matchPlatform = selectedPlatform.value === 'all' || item.platform === selectedPlatform.value
    const matchYear = selectedYear.value === 'all' || String(item.published_year) === selectedYear.value

    return matchSearch && matchPlatform && matchYear
  })
})

const totalPages = computed(() => Math.ceil(filteredSources.value.length / pageSize) || 1)

const paginatedSources = computed(() => {
  const start = (currentPage.value - 1) * pageSize
  return filteredSources.value.slice(start, start + pageSize)
})

const shownStart = computed(() =>
  filteredSources.value.length === 0 ? 0 : (currentPage.value - 1) * pageSize + 1
)
const shownEnd = computed(() => Math.min(currentPage.value * pageSize, filteredSources.value.length))

watch([searchQuery, selectedPlatform, selectedYear], () => {
  currentPage.value = 1
})

watch(
  () => route.query.q,
  (value) => {
    const next = String(value ?? '')
    if (next !== searchQuery.value) {
      searchQuery.value = next
      currentPage.value = 1
    }
  }
)

watch(totalPages, (pages) => {
  if (currentPage.value > pages) currentPage.value = pages
})

const platformNames: Record<string, string> = {
  youtube: 'YouTube',
  gdelt: 'GDELT',
  manual_seed: 'Manual Seed',
  web: 'Web',
  community: 'Community',
}

const failedThumbs = ref<Set<number>>(new Set())

function platformName(platform: string): string {
  return t(platformNames[platform] ?? platform)
}

function youtubeThumb(url: string): string | null {
  const match = url.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  )
  return match ? `https://img.youtube.com/vi/${match[1]}/hqdefault.jpg` : null
}

function thumbnailFor(item: SourceItem): string | null {
  if (failedThumbs.value.has(item.id)) return null
  if (item.platform !== 'youtube') return null
  return youtubeThumb(item.url)
}

const cardSources = computed(() =>
  paginatedSources.value.map((item) => ({ ...item, thumb: thumbnailFor(item) }))
)

function markThumbFailed(id: number): void {
  failedThumbs.value.add(id)
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function formatCount(value?: number): string {
  if (!value) return ''
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}
</script>

<template>
  <PageShell>
    <PageHeader
      :title="t('Quantum Corpus Database')"
      :description="t('Raw Archive & NLP Records — Raw archive and NLP ingested records from academic journals, news, and official press releases')"
    >
      <template #actions>
        <SegmentedToggle
          class="hidden md:flex [&>button]:flex-1 md:w-auto md:[&>button]:flex-none"
          :model-value="viewMode"
          :options="viewOptions"
          :aria-label="t('View mode')"
          @update:model-value="setViewMode"
        />
        <router-link to="/submit-data" class="no-underline">
          <Button variant="primary" size="sm">
            <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
            <span>{{ t('Research Input') }}</span>
          </Button>
        </router-link>
        <AppTooltip :content="t('Download XLSX')" side="bottom">
          <a
            href="/api/export/xlsx"
            target="_blank"
            class="inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-sm border border-subtle bg-surface text-primary no-underline transition-colors hover:bg-surface-hover"
            :aria-label="t('Download XLSX')"
          >
            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 3v12" />
              <path d="m7 10 5 5 5-5" />
              <path d="M5 21h14" />
            </svg>
          </a>
        </AppTooltip>
      </template>
    </PageHeader>

    <div class="space-y-4">
      <!-- Filters Bar -->
      <div
        class="flex flex-col gap-3 w-full sm:flex-row sm:items-center sm:justify-end"
        :class="filtersOpen ? '' : 'hidden lg:flex'"
      >
        <div class="relative order-1 w-full max-w-[420px] sm:order-1">
          <svg
            class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            v-model="searchQuery"
            type="text"
            :placeholder="t('Search by keywords, title, author, URL...')"
            class="h-10 w-full rounded-sm border border-subtle bg-surface pl-10 pr-4 text-sm text-primary placeholder-muted transition-colors hover:bg-surface-hover focus:border-accent focus:outline-none"
          />
        </div>

        <div class="order-2 grid w-full grid-cols-2 gap-2 sm:contents">
          <div class="order-2 min-w-0 w-full sm:w-auto">
            <Select v-model="selectedPlatform">
              <SelectTrigger class="w-full sm:w-[178px] bg-surface border-subtle hover:bg-surface-hover">
                <SelectValue :placeholder="t('All Platforms')" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{{ t('All Platforms') }}</SelectItem>
                <SelectItem value="youtube">YouTube</SelectItem>
                <SelectItem value="gdelt">GDELT</SelectItem>
                <SelectItem value="manual_seed">{{ t('Manual Seed') }}</SelectItem>
                <SelectItem value="web">{{ t('Web') }}</SelectItem>
                <SelectItem value="community">{{ t('Community') }}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="order-3 min-w-0 w-full sm:w-auto">
            <Select v-model="selectedYear">
              <SelectTrigger class="w-full sm:w-[130px] bg-surface border-subtle hover:bg-surface-hover">
                <SelectValue :placeholder="t('All Years')" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{{ t('All Years') }}</SelectItem>
                <SelectItem v-for="year in ['2026','2025','2024','2023','2022','2021','2020']" :key="year" :value="year">
                  {{ year }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <!-- Table Viewport -->
      <div class="w-full">
        <div v-if="viewMode === 'table' && !isMobileViewport" class="overflow-x-auto w-full rounded-md border border-subtle bg-surface">
          <table class="w-full table-fixed border-collapse text-left text-xs">
            <colgroup>
              <col style="width: 96px">
              <col>
              <col style="width: 120px">
              <col style="width: 70px">
              <col style="width: 112px">
            </colgroup>
            <thead class="border-b border-subtle bg-page/60 text-muted uppercase text-[11px] font-medium">
              <tr>
                <th class="p-3.5 pl-5">{{ t('ID') }}</th>
                <th class="p-3.5">{{ t('Title / Subject') }}</th>
                <th class="p-3.5">{{ t('Platform') }}</th>
                <th class="p-3.5">{{ t('Year') }}</th>
                <th class="p-3.5 text-right pr-5">{{ t('Provenance') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-subtle">
              <tr v-if="isPending">
                <td colspan="5" class="p-8 text-center text-muted">
                  <div class="space-y-3 max-w-md mx-auto">
                    <Skeleton v-for="i in 5" :key="i" variant="text" />
                  </div>
                </td>
              </tr>
              <tr v-else-if="isError">
                <td colspan="5" class="p-8 text-center text-xs text-danger">
                  <p class="font-semibold m-0">{{ t('Unable to load source data') }}</p>
                  <p class="mt-1 text-muted">{{ sourcesError?.message }}</p>
                  <Button size="sm" variant="danger" class="mt-3" @click="refetch()">{{ t('Retry') }}</Button>
                </td>
              </tr>
              <tr v-else-if="!paginatedSources.length">
                <td colspan="5" class="p-8">
                  <EmptyState :title="t('No Data Here')" />
                </td>
              </tr>
              <tr
                v-for="item in paginatedSources"
                :key="item.id"
                class="transition-colors hover:bg-surface-hover group"
              >
                <td class="p-3.5 pl-5 font-mono text-accent text-xs whitespace-nowrap">#{{ item.display_id ?? item.id }}</td>
                <td class="p-3.5">
                  <div class="line-clamp-2 break-words font-medium text-primary group-hover:text-accent transition-colors text-[13px] leading-snug">
                    {{ item.title || item.url }}
                  </div>
                  <div v-if="item.raw_text" class="text-xs text-secondary line-clamp-1 mt-0.5">
                    {{ item.raw_text }}
                  </div>
                </td>
                <td class="p-3.5 whitespace-nowrap">
                  <span
                    class="inline-flex w-24 items-center justify-center whitespace-nowrap px-2.5 py-0.5 rounded-sm text-[11px] font-medium"
                    :class="
                      item.platform.toLowerCase() === 'youtube'
                        ? 'bg-danger/15 text-danger border border-danger/30'
                        : 'bg-page text-secondary border border-subtle'
                    "
                  >
                    {{ platformName(item.platform) }}
                  </span>
                </td>
                <td class="p-3.5 text-secondary tabular-nums whitespace-nowrap">{{ item.published_year }}</td>
                <td class="p-3.5 text-right pr-5 whitespace-nowrap">
                  <a
                    :href="item.url"
                    target="_blank"
                    class="text-accent hover:underline text-xs font-medium no-underline"
                  >
                    {{ t('Source') }} ↗
                  </a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Card Viewport -->
        <div v-else class="p-0">
          <div v-if="isPending" class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
            <div
              v-for="i in 8"
              :key="i"
              class="rounded-md border border-subtle bg-surface overflow-hidden"
            >
              <div class="aspect-video bg-surface-hover" />
              <div class="p-4 space-y-2">
                <div class="h-3 w-3/4 rounded bg-surface-hover" />
                <div class="h-3 w-1/2 rounded bg-surface-hover" />
              </div>
            </div>
          </div>

          <div v-else-if="isError" class="rounded-md border border-danger/30 bg-danger/10 p-6 text-center text-xs text-danger">
            <p class="font-semibold m-0">{{ t('Unable to load source data') }}</p>
            <p class="mt-1 text-secondary">{{ sourcesError?.message }}</p>
            <Button size="sm" variant="danger" class="mt-3" @click="refetch()">{{ t('Retry') }}</Button>
          </div>

          <div v-else-if="!paginatedSources.length" class="py-6">
            <EmptyState :title="t('No Data Here')" />
          </div>

          <div v-else class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
            <a
              v-for="item in cardSources"
              :key="item.id"
              :href="item.url"
              target="_blank"
              rel="noopener noreferrer"
              class="group flex flex-col overflow-hidden rounded-md border border-subtle bg-surface no-underline transition-colors hover:bg-surface-hover"
            >
              <div class="relative aspect-video overflow-hidden bg-page">
                <img
                  v-if="item.thumb"
                  :src="item.thumb ?? ''"
                  :alt="item.title || t('Source thumbnail')"
                  loading="lazy"
                  decoding="async"
                  class="h-full w-full object-cover"
                  @error="markThumbFailed(item.id)"
                />
                <div v-else class="h-full w-full bg-page" />
                <span
                  class="absolute left-2.5 top-2.5 rounded-sm px-2 py-0.5 text-[11px] font-medium"
                  :class="
                    item.platform.toLowerCase() === 'youtube'
                      ? 'bg-danger text-white'
                      : 'bg-surface/95 border border-subtle text-primary'
                  "
                >
                  {{ platformName(item.platform) }}
                </span>
                <span class="absolute right-2.5 top-2.5 rounded-sm border border-subtle bg-surface/95 px-2 py-0.5 text-[11px] tabular-nums text-primary">
                  {{ item.published_year }}
                </span>
              </div>

              <div class="flex flex-1 flex-col gap-2 p-4">
                <h3 class="m-0 line-clamp-2 text-sm font-semibold leading-snug text-primary transition-colors group-hover:text-accent">
                  {{ item.title || item.url }}
                </h3>
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-secondary">
                  <span class="truncate">{{ item.channel_title || hostOf(item.url) }}</span>
                  <span v-if="item.view_count" class="inline-flex items-center gap-1 text-muted tabular-nums">
                    {{ formatCount(item.view_count) }}
                    <svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-label="views">
                      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
                      <circle cx="12" cy="12" r="2.5" />
                    </svg>
                  </span>
                </div>
                <div class="mt-auto flex items-center justify-between pt-3 border-t border-subtle">
                  <span class="font-mono text-xs text-muted">#{{ item.display_id ?? item.id }}</span>
                  <span class="inline-flex items-center gap-1 text-xs font-medium text-accent">
                    {{ t('Source') }} <span aria-hidden="true">↗</span>
                  </span>
                </div>
              </div>
            </a>
          </div>
        </div>

        <!-- Pagination Footer -->
        <div class="py-4 flex flex-col items-center gap-3 text-xs text-secondary sm:flex-row sm:justify-between">
          <div class="w-full text-center sm:w-auto sm:text-left tabular-nums">
            {{ t('Showing') }} {{ shownStart }}–{{ shownEnd }} {{ t('of') }} {{ filteredSources.length }} {{ t('records') }}
          </div>

          <div class="flex w-full flex-nowrap items-center gap-2 sm:w-auto">
            <Button
              size="sm"
              class="flex-1 sm:flex-none sm:w-[112px]"
              :disabled="currentPage === 1"
              @click="currentPage--"
            >
              {{ t('Previous') }}
            </Button>
            <span class="shrink-0 whitespace-nowrap text-xs text-primary tabular-nums">{{ t('Page') }} {{ currentPage }} / {{ totalPages }}</span>
            <Button
              size="sm"
              class="flex-1 sm:flex-none sm:w-[112px]"
              :disabled="currentPage >= totalPages"
              @click="currentPage++"
            >
              {{ t('Next') }}
            </Button>
          </div>
        </div>
      </div>
    </div>

    <FilterFab @toggle="toggleFilters" />
  </PageShell>
</template>

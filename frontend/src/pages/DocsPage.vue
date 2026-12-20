<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ArrowRight, FileQuestion, Search, X } from 'lucide-vue-next'
import DocsLayout from '@/components/docs/DocsLayout.vue'
import Card from '@/components/ui/Card.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { lang, t } from '@/composables/useLocale'
import {
  getDocPage,
  getDocsManifest,
  getFirstDocPage,
  searchDocs,
  type DocLocale,
  type DocPage,
  type DocSearchResult,
} from '@/lib/docs'

const route = useRoute()
const router = useRouter()

const docLocale = computed<DocLocale>(() => (lang.value === 'th' ? 'th' : 'en'))
const manifest = computed(() => getDocsManifest(docLocale.value))
const firstPage = computed(() => getFirstDocPage(docLocale.value))

const isLanding = computed(() => route.name === 'docs')

const currentPage = computed<DocPage | null>(() => {
  if (isLanding.value) return null
  const section = typeof route.params.section === 'string' ? route.params.section : ''
  const slug = typeof route.params.slug === 'string' ? route.params.slug : ''
  if (!section || !slug) return null
  return getDocPage(section, slug, docLocale.value)
})

const isNotFound = computed(() => !isLanding.value && currentPage.value === null)

const apiReferencePage = computed(() =>
  getDocPage('api', 'reference', docLocale.value)
)

const searchQuery = ref('')
const isSearchFocused = ref(false)
const activeResultIndex = ref(0)

const searchResults = computed<DocSearchResult[]>(() => {
  const q = searchQuery.value.trim()
  if (!q) return []
  return searchDocs(q, docLocale.value).slice(0, 8)
})

const showSearchPanel = computed(
  () => searchQuery.value.trim().length > 0 && isSearchFocused.value
)

watch(searchResults, (items) => {
  activeResultIndex.value = items.length > 0 ? 0 : -1
})

function clearSearch() {
  searchQuery.value = ''
  activeResultIndex.value = 0
}

function navigateToResult(url: string) {
  clearSearch()
  isSearchFocused.value = false
  void router.push(url)
}

function handleSearchKeydown(event: KeyboardEvent) {
  const items = searchResults.value
  if (event.key === 'Escape') {
    if (searchQuery.value) {
      event.preventDefault()
      clearSearch()
    }
    return
  }
  if (items.length === 0) return
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    activeResultIndex.value = (activeResultIndex.value + 1) % items.length
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeResultIndex.value = (activeResultIndex.value - 1 + items.length) % items.length
  } else if (event.key === 'Enter') {
    const target = items[activeResultIndex.value] ?? items[0]
    if (target) {
      event.preventDefault()
      navigateToResult(target.url)
    }
  }
}

watch(
  () => [route.fullPath, docLocale.value] as const,
  async () => {
    await nextTick()
    if (route.hash) {
      const targetId = route.hash.slice(1)
      const target = targetId ? document.getElementById(targetId) : null
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' })
        return
      }
    }
    const mainEl = document.querySelector('main')
    if (mainEl instanceof HTMLElement) {
      mainEl.scrollTo({ top: 0 })
    }
  },
  { immediate: true }
)
</script>

<template>
  <DocsLayout :page="currentPage">
    <!-- Landing Overview (/docs) -->
    <div v-if="isLanding" class="space-y-8">
      <PageHeader
        :title="t('SiamQuantum Atlas Documentation')"
        :description="t('Guides, platform workflows, and API reference for datasets, competitions, notebooks, models, courses, and the quantum corpus.')"
      >
        <template #actions>
          <RouterLink
            v-if="firstPage"
            :to="firstPage.url"
            class="inline-flex items-center gap-2 h-10 px-6 rounded-full bg-accent text-white text-[14px] font-medium hover:bg-accent-hover transition-colors no-underline"
          >
            <span>{{ t('Get started') }}</span>
            <ArrowRight class="w-4 h-4" />
          </RouterLink>
          <RouterLink
            v-if="apiReferencePage"
            :to="apiReferencePage.url"
            class="inline-flex items-center gap-2 h-10 px-6 rounded-full bg-surface-card border border-subtle text-sqa-text-primary text-[14px] font-medium hover:bg-surface-hover transition-colors no-underline"
          >
            <span>{{ t('API Reference') }}</span>
          </RouterLink>
        </template>
      </PageHeader>

      <div class="relative max-w-xl">
        <div class="relative flex items-center">
          <Search class="w-4 h-4 text-sqa-text-muted absolute left-3.5 pointer-events-none" />
          <input
            v-model="searchQuery"
            type="text"
            role="combobox"
            aria-autocomplete="list"
            :aria-expanded="showSearchPanel"
            :aria-label="t('Search docs...')"
            :placeholder="t('Search docs...')"
            class="w-full h-10 pl-9 pr-9 rounded-full border border-subtle bg-surface-card text-[13.5px] text-sqa-text-primary placeholder:text-sqa-text-muted focus:outline-none focus:border-accent transition-colors text-base md:text-sm"
            @focus="isSearchFocused = true"
            @blur="isSearchFocused = false"
            @keydown="handleSearchKeydown"
          />
          <button
            v-if="searchQuery"
            type="button"
            :aria-label="t('Clear search')"
            class="absolute right-3 p-0.5 rounded-full text-sqa-text-muted hover:text-sqa-text-primary bg-transparent border-0 cursor-pointer"
            @mousedown.prevent="clearSearch"
          >
            <X class="w-3.5 h-3.5" />
          </button>
        </div>

        <div
          v-if="showSearchPanel"
          role="listbox"
          class="absolute left-0 right-0 top-12 z-30 rounded-xl border border-subtle bg-surface-elevated p-1.5 shadow-overlay max-h-[320px] overflow-y-auto space-y-0.5"
        >
          <template v-if="searchResults.length > 0">
            <button
              v-for="(result, idx) in searchResults"
              :key="result.url"
              type="button"
              role="option"
              :aria-selected="idx === activeResultIndex"
              class="w-full text-left rounded-lg px-2.5 py-2 transition-colors border-0 cursor-pointer"
              :class="
                idx === activeResultIndex
                  ? 'bg-surface-hover text-sqa-text-primary'
                  : 'bg-transparent text-sqa-text-secondary hover:bg-surface-hover hover:text-sqa-text-primary'
              "
              @mouseenter="activeResultIndex = idx"
              @mousedown.prevent="navigateToResult(result.url)"
            >
              <div class="text-[11px] font-medium text-sqa-text-muted">
                {{ result.sectionLabel }}
              </div>
              <div class="text-[13px] font-medium text-sqa-text-primary truncate">
                {{ result.title }}
              </div>
              <div
                v-if="result.snippet"
                class="mt-0.5 text-[11.5px] leading-snug text-sqa-text-secondary line-clamp-2 sqa-doc-snippet"
                v-html="result.snippet"
              />
            </button>
          </template>
          <div v-else class="px-3 py-3 text-[12px] text-sqa-text-muted text-center">
            {{ t('No matching documentation found.') }}
          </div>
        </div>
      </div>

      <section :aria-label="t('Documentation sections')">
        <h2 class="text-[18px] font-semibold text-sqa-text-primary mb-4">
          {{ t('Browse by section') }}
        </h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 auto-rows-fr gap-8">
          <Card
            v-for="section in manifest.sections"
            :key="section.id"
            class="justify-between"
          >
            <div>
              <h3 class="text-[15px] font-semibold text-sqa-text-primary">
                {{ section.label }}
              </h3>
              <ul class="mt-3 space-y-2 list-none p-0 m-0">
                <li v-for="doc in section.pages" :key="doc.url">
                  <RouterLink
                    :to="doc.url"
                    class="group flex items-start justify-between gap-2 text-[14px] text-sqa-text-secondary hover:text-sqa-text-primary transition-colors no-underline"
                  >
                    <span>{{ doc.title }}</span>
                    <ArrowRight class="w-3.5 h-3.5 mt-1 shrink-0 text-sqa-text-muted group-hover:text-sqa-text-primary transition-colors" />
                  </RouterLink>
                </li>
              </ul>
            </div>
          </Card>
        </div>
      </section>
    </div>

    <!-- Friendly 404 for unknown /docs/... paths -->
    <div
      v-else-if="isNotFound"
      class="rounded-2xl border border-subtle bg-surface-card px-6 py-12 text-center"
    >
      <div class="mx-auto w-11 h-11 rounded-full bg-surface-elevated border border-subtle flex items-center justify-center text-sqa-text-muted mb-4">
        <FileQuestion class="w-5 h-5" />
      </div>
      <h1 class="text-[24px] font-semibold text-sqa-text-primary">
        {{ t('Documentation page not found') }}
      </h1>
      <p class="mt-2 text-[14px] text-sqa-text-secondary max-w-md mx-auto">
        {{ t('The requested documentation page does not exist or has moved. Use the Docs index search or go back to Docs.') }}
      </p>
      <div class="mt-6">
        <RouterLink
          to="/docs"
          class="inline-flex items-center gap-2 h-10 px-6 rounded-full bg-accent text-white text-[14px] font-medium hover:bg-accent-hover transition-colors no-underline"
        >
          <span>{{ t('Back to Docs') }}</span>
        </RouterLink>
      </div>
    </div>
  </DocsLayout>
</template>

<style scoped>
.sqa-doc-snippet :deep(.sqa-doc-match) {
  background: transparent;
  color: inherit;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
}
</style>

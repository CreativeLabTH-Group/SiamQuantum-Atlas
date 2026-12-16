<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Bell, Globe, LogIn, Search, X } from 'lucide-vue-next'
import { useNotificationsQuery } from '@/api/queries'
import AppTooltip from '@/components/ui/AppTooltip.vue'
import { lang, t, toggleLang } from '@/composables/useLocale'

interface SearchHit {
  title: string
  slug: string
  subtitle?: string
}

interface SearchResults {
  datasets: SearchHit[]
  benchmarks: SearchHit[]
  models: SearchHit[]
  notebooks: SearchHit[]
}

const props = defineProps<{
  isSignedIn: boolean
  profileName: string
  profileAvatar: string
  isProfilePopupOpen: boolean
}>()

const emit = defineEmits<{
  (e: 'open-profile'): void
}>()

const router = useRouter()

const signedInRef = computed(() => props.isSignedIn)
const { data: notificationsData } = useNotificationsQuery(signedInRef)
const unreadCount = computed(
  () => (notificationsData.value ?? []).filter((item) => item.is_read === 0).length
)

const searchInput = ref('')
const isSearchFocused = ref(false)
const isSearching = ref(false)
const searchContainerRef = ref<HTMLElement | null>(null)
const results = ref<SearchResults>({
  datasets: [],
  benchmarks: [],
  models: [],
  notebooks: [],
})

let debounceTimer: ReturnType<typeof setTimeout> | null = null
let activeController: AbortController | null = null

const trimmedQuery = computed(() => searchInput.value.trim())
const showDropdown = computed(() => isSearchFocused.value && trimmedQuery.value.length >= 2)
const hasAnyResults = computed(
  () =>
    results.value.datasets.length > 0 ||
    results.value.benchmarks.length > 0 ||
    results.value.models.length > 0 ||
    results.value.notebooks.length > 0
)

async function runSearch(query: string) {
  if (activeController) {
    activeController.abort()
  }
  activeController = new AbortController()
  const signal = activeController.signal
  const qs = encodeURIComponent(query)
  isSearching.value = true

  try {
    const [dsRes, bmRes, mdRes, nbRes] = await Promise.all([
      fetch(`/api/datasets?q=${qs}&limit=3`, { signal }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`/api/benchmarks?q=${qs}&limit=3`, { signal }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`/api/models?q=${qs}`, { signal }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`/api/notebooks?q=${qs}`, { signal }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ])

    if (signal.aborted) return

    results.value = {
      datasets: (dsRes?.data?.items ?? []).slice(0, 3).map((d: any) => ({
        title: d.title || d.slug,
        slug: d.slug,
        subtitle: d.domain || 'Dataset',
      })),
      benchmarks: (bmRes?.data?.items ?? []).slice(0, 3).map((b: any) => ({
        title: b.title || b.slug,
        slug: b.slug,
        subtitle: b.task_type || 'Benchmark',
      })),
      models: (mdRes?.data?.items ?? []).slice(0, 3).map((m: any) => ({
        title: m.title || m.slug,
        slug: m.slug,
        subtitle: m.framework || 'Model',
      })),
      notebooks: (nbRes?.data?.items ?? []).slice(0, 3).map((n: any) => ({
        title: n.title || n.slug,
        slug: n.slug,
        subtitle: n.language || 'Notebook',
      })),
    }
  } finally {
    if (!signal.aborted) {
      isSearching.value = false
    }
  }
}

watch(trimmedQuery, (val) => {
  if (debounceTimer) clearTimeout(debounceTimer)
  if (val.length < 2) {
    if (activeController) activeController.abort()
    results.value = { datasets: [], benchmarks: [], models: [], notebooks: [] }
    isSearching.value = false
    return
  }
  debounceTimer = setTimeout(() => {
    void runSearch(val)
  }, 220)
})

function submitSearch() {
  const q = trimmedQuery.value
  isSearchFocused.value = false
  if (!q) {
    void router.push('/database')
    return
  }
  void router.push({ path: '/database', query: { q } })
}

function navigateResult(path: string) {
  isSearchFocused.value = false
  void router.push(path)
}

function clearSearch() {
  searchInput.value = ''
  results.value = { datasets: [], benchmarks: [], models: [], notebooks: [] }
}

function handleDocumentClick(event: MouseEvent) {
  if (!searchContainerRef.value) return
  if (!searchContainerRef.value.contains(event.target as Node)) {
    isSearchFocused.value = false
  }
}

onMounted(() => {
  document.addEventListener('mousedown', handleDocumentClick)
})

onUnmounted(() => {
  document.removeEventListener('mousedown', handleDocumentClick)
  if (debounceTimer) clearTimeout(debounceTimer)
  if (activeController) activeController.abort()
})
</script>

<template>
  <header
    class="sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#080f1b]/95 px-4 backdrop-blur-md md:px-7 lg:pl-12"
  >
    <!-- Left: Mobile Brand + Search -->
    <div class="flex min-w-0 flex-1 items-center gap-3">
      <router-link
        to="/home"
        class="flex shrink-0 items-center gap-2 no-underline lg:hidden"
        aria-label="SiamQuantum Atlas Home"
      >
        <img
          src="/SQAlogo.png"
          alt="SiamQuantum Atlas"
          class="h-8 w-8 object-contain"
          width="32"
          height="32"
        />
      </router-link>

      <div ref="searchContainerRef" class="relative min-w-0 flex-1 max-w-xl">
        <form @submit.prevent="submitSearch" class="relative flex items-center">
          <Search
            class="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            v-model="searchInput"
            type="search"
            :placeholder="t('Search datasets, models, benchmarks, or corpus...')"
            :aria-label="t('Search')"
            class="h-10 w-full rounded-full border border-white/[0.1] bg-white/[0.04] pl-10 pr-9 text-sm text-white placeholder:text-slate-400 transition focus:border-cyan-400/50 focus:bg-white/[0.07] focus:outline-none"
            @focus="isSearchFocused = true"
            @keydown.escape="isSearchFocused = false"
          />
          <button
            v-if="searchInput"
            type="button"
            class="absolute right-2.5 flex h-6 w-6 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/10 hover:text-white"
            :aria-label="t('Clear search')"
            @click="clearSearch"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </form>

        <!-- Live Search Dropdown -->
        <div
          v-if="showDropdown"
          class="absolute left-0 right-0 top-12 z-50 max-h-[70vh] overflow-y-auto rounded-2xl border border-white/[0.12] bg-[#0b1526] p-2 shadow-2xl"
        >
          <div v-if="isSearching && !hasAnyResults" class="px-3 py-4 text-xs text-slate-400">
            {{ t('Searching...') }}
          </div>

          <template v-else-if="hasAnyResults">
            <div v-if="results.datasets.length" class="mb-2">
              <div class="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {{ t('Datasets') }}
              </div>
              <button
                v-for="item in results.datasets"
                :key="`ds-${item.slug}`"
                type="button"
                class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-slate-200 transition hover:bg-white/[0.06] hover:text-white"
                @click="navigateResult(`/datasets/${item.slug}`)"
              >
                <span class="truncate font-medium">{{ item.title }}</span>
                <span class="ml-2 shrink-0 text-xs text-slate-400">{{ item.subtitle }}</span>
              </button>
            </div>

            <div v-if="results.models.length" class="mb-2">
              <div class="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {{ t('Models') }}
              </div>
              <button
                v-for="item in results.models"
                :key="`md-${item.slug}`"
                type="button"
                class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-slate-200 transition hover:bg-white/[0.06] hover:text-white"
                @click="navigateResult(`/models/${item.slug}`)"
              >
                <span class="truncate font-medium">{{ item.title }}</span>
                <span class="ml-2 shrink-0 text-xs text-slate-400">{{ item.subtitle }}</span>
              </button>
            </div>

            <div v-if="results.benchmarks.length" class="mb-2">
              <div class="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {{ t('Benchmarks') }}
              </div>
              <button
                v-for="item in results.benchmarks"
                :key="`bm-${item.slug}`"
                type="button"
                class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-slate-200 transition hover:bg-white/[0.06] hover:text-white"
                @click="navigateResult(`/benchmarks/${item.slug}`)"
              >
                <span class="truncate font-medium">{{ item.title }}</span>
                <span class="ml-2 shrink-0 text-xs text-slate-400">{{ item.subtitle }}</span>
              </button>
            </div>

            <div v-if="results.notebooks.length" class="mb-2">
              <div class="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {{ t('Notebooks') }}
              </div>
              <button
                v-for="item in results.notebooks"
                :key="`nb-${item.slug}`"
                type="button"
                class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-slate-200 transition hover:bg-white/[0.06] hover:text-white"
                @click="navigateResult(`/notebooks/${item.slug}`)"
              >
                <span class="truncate font-medium">{{ item.title }}</span>
                <span class="ml-2 shrink-0 text-xs text-slate-400">{{ item.subtitle }}</span>
              </button>
            </div>
          </template>

          <div v-else class="px-3 py-3 text-xs text-slate-400">
            {{ t('No matching datasets, models, benchmarks, or notebooks.') }}
          </div>

          <button
            type="button"
            class="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-white/[0.06] px-3 py-2.5 text-left text-xs font-medium text-cyan-300 transition hover:bg-white/[0.06]"
            @click="submitSearch"
          >
            <Search class="h-3.5 w-3.5 shrink-0" />
            <span class="truncate">
              {{ t('Search Corpus Database for') }} "{{ trimmedQuery }}"
            </span>
          </button>
        </div>
      </div>
    </div>

    <!-- Right: Utility Area (Language, Notifications, Profile) -->
    <div class="flex shrink-0 items-center gap-2">
      <!-- Language Switcher -->
      <AppTooltip :content="t('Switch language')" side="bottom">
        <button
          type="button"
          class="flex h-10 items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 text-xs font-medium text-slate-300 transition hover:bg-white/[0.08] hover:text-white cursor-pointer"
          :aria-label="t('Switch language')"
          @click="toggleLang"
        >
          <Globe class="h-4 w-4 shrink-0 text-slate-400" />
          <span class="uppercase">{{ lang === 'th' ? 'TH' : 'EN' }}</span>
        </button>
      </AppTooltip>

      <!-- Notifications -->
      <AppTooltip :content="t('Notifications')" side="bottom">
        <router-link
          to="/notifications"
          class="relative flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04] text-slate-300 transition hover:bg-white/[0.08] hover:text-white no-underline"
          :aria-label="t('Notifications')"
        >
          <Bell class="h-4 w-4" />
          <span
            v-if="isSignedIn && unreadCount > 0"
            class="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-cyan-400 px-1 text-[10px] font-bold text-slate-950"
          >
            {{ unreadCount > 9 ? '9+' : unreadCount }}
          </span>
        </router-link>
      </AppTooltip>

      <!-- Profile / Sign In -->
      <AppTooltip
        :content="isSignedIn ? t('User Profile & Research Workspace') : t('Sign in to access your profile')"
        side="bottom"
      >
        <button
          type="button"
          class="flex h-10 items-center gap-2.5 rounded-full border border-white/[0.08] px-2 pr-2.5 transition cursor-pointer"
          :class="
            isProfilePopupOpen
              ? 'bg-white/15 text-white'
              : 'bg-white/[0.04] text-slate-200 hover:bg-white/[0.08] hover:text-white'
          "
          :aria-label="isSignedIn ? profileName : t('Sign in')"
          @click="emit('open-profile')"
        >
          <template v-if="isSignedIn">
            <span class="h-7 w-7 shrink-0 overflow-hidden rounded-full bg-[#080f1b]">
              <img v-if="profileAvatar" :src="profileAvatar" alt="" class="h-full w-full object-cover" />
              <img v-else src="/default-avatar.svg" alt="" class="h-full w-full object-cover" />
            </span>
            <span class="hidden max-w-[140px] truncate text-sm font-medium md:inline">
              {{ profileName }}
            </span>
          </template>
          <template v-else>
            <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-cyan-300">
              <LogIn class="h-4 w-4" />
            </span>
            <span class="hidden text-sm font-medium sm:inline">
              {{ t('Sign in') }}
            </span>
          </template>
        </button>
      </AppTooltip>
    </div>
  </header>
</template>

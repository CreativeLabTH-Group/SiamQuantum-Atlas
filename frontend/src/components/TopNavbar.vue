<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import {
  Bell,
  Globe,
  KeyRound,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  User,
} from 'lucide-vue-next'
import { useLocalLogoutMutation, useNotificationsQuery } from '@/api/queries'
import AppTooltip from '@/components/ui/AppTooltip.vue'
import Button from '@/components/ui/Button.vue'
import SearchInput from '@/components/ui/SearchInput.vue'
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

const props = withDefaults(
  defineProps<{
    isSignedIn: boolean
    isAdmin?: boolean
    profileName: string
    profileRole?: string
    profileAvatar: string
    isDrawerOpen?: boolean
    isScrolled?: boolean
  }>(),
  {
    isAdmin: false,
    profileRole: '',
    isDrawerOpen: false,
    isScrolled: false,
  }
)

const emit = defineEmits<{
  (e: 'open-profile'): void
  (e: 'open-drawer'): void
  (e: 'open-search'): void
}>()

const router = useRouter()
const queryClient = useQueryClient()
const logoutMutation = useLocalLogoutMutation()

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

const isProfileMenuOpen = ref(false)
const profileMenuContainerRef = ref<HTMLElement | null>(null)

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
        subtitle: d.domain || t('Dataset'),
      })),
      benchmarks: (bmRes?.data?.items ?? []).slice(0, 3).map((b: any) => ({
        title: b.title || b.slug,
        slug: b.slug,
        subtitle: b.task_type || t('Benchmark'),
      })),
      models: (mdRes?.data?.items ?? []).slice(0, 3).map((m: any) => ({
        title: m.title || m.slug,
        slug: m.slug,
        subtitle: m.framework || t('Model'),
      })),
      notebooks: (nbRes?.data?.items ?? []).slice(0, 3).map((n: any) => ({
        title: n.title || n.slug,
        slug: n.slug,
        subtitle: n.language || t('Notebook'),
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

function toggleProfileMenu() {
  isProfileMenuOpen.value = !isProfileMenuOpen.value
}

function closeProfileMenu() {
  isProfileMenuOpen.value = false
}

function handleOpenProfileFromMenu() {
  closeProfileMenu()
  emit('open-profile')
}

function navigateFromProfileMenu(path: string) {
  closeProfileMenu()
  void router.push(path)
}

async function handleSignOut() {
  closeProfileMenu()
  try {
    await logoutMutation.mutateAsync()
    queryClient.setQueryData(['auth', 'me'], null)
    await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
  } finally {
    void router.push('/home')
  }
}

function handleDocumentClick(event: MouseEvent) {
  const target = event.target as Node
  if (searchContainerRef.value && !searchContainerRef.value.contains(target)) {
    isSearchFocused.value = false
  }
  if (profileMenuContainerRef.value && !profileMenuContainerRef.value.contains(target)) {
    isProfileMenuOpen.value = false
  }
}

function handleEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    isSearchFocused.value = false
    isProfileMenuOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('mousedown', handleDocumentClick)
  window.addEventListener('keydown', handleEscape)
})

onUnmounted(() => {
  document.removeEventListener('mousedown', handleDocumentClick)
  window.removeEventListener('keydown', handleEscape)
  if (debounceTimer) clearTimeout(debounceTimer)
  if (activeController) activeController.abort()
})
</script>

<template>
  <header
    class="sticky top-0 z-30 flex h-14 shrink-0 items-center bg-sidebar"
  >
    <div class="mx-auto flex w-full max-w-[1280px] items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6 lg:px-10">
    <!-- Left: Mobile Drawer Toggle + Mobile Search Trigger -->
    <div class="flex shrink-0 items-center gap-1.5 sm:gap-2 md:hidden">
      <button
        type="button"
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-subtle bg-surface-card text-sqa-text-secondary transition-colors hover:bg-surface-hover hover:text-sqa-text-primary cursor-pointer"
        :aria-label="t('Open navigation menu')"
        :aria-expanded="isDrawerOpen"
        @click="emit('open-drawer')"
      >
        <Menu class="h-4 w-4 text-white" />
      </button>
      <button
        type="button"
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-subtle bg-surface-card text-sqa-text-secondary transition-colors hover:bg-surface-hover hover:text-sqa-text-primary cursor-pointer sm:hidden"
        :aria-label="t('Search')"
        @click="emit('open-search')"
      >
        <Search class="h-4 w-4 text-white" />
      </button>
    </div>

    <!-- Full-Width Pill Search Bar -->
    <div ref="searchContainerRef" class="relative hidden min-w-0 flex-1 sm:block">
        <form @submit.prevent="submitSearch" class="relative flex w-full min-w-0 items-center">
          <SearchInput
            v-model="searchInput"
            :placeholder="t('Search datasets, models, benchmarks...')"
            :aria-label="t('Search')"
            class="[&_input]:h-11 [&_input]:rounded-full [&_input]:border [&_input]:border-subtle [&_input]:bg-surface-card [&_input]:hover:bg-surface-hover [&_input]:focus:bg-surface-hover"
            @focus="isSearchFocused = true"
            @escape="isSearchFocused = false"
            @clear="clearSearch"
          />
        </form>

        <!-- Live Search Dropdown -->
        <div
          v-if="showDropdown"
          class="fixed left-4 right-4 top-[3.75rem] z-50 max-h-[70vh] overflow-y-auto rounded-sqa-md border border-subtle bg-surface-elevated p-2 shadow-overlay sm:absolute sm:left-0 sm:right-0 sm:top-11"
        >
          <div v-if="isSearching && !hasAnyResults" class="px-3 py-4 text-xs text-sqa-text-secondary">
            {{ t('Searching...') }}
          </div>

          <template v-else-if="hasAnyResults">
            <div v-if="results.datasets.length" class="mb-2">
              <div class="px-3 py-1 text-xs font-medium text-sqa-text-muted">
                {{ t('Datasets') }}
              </div>
              <button
                v-for="item in results.datasets"
                :key="`ds-${item.slug}`"
                type="button"
                class="flex w-full items-center justify-between rounded-sqa-sm px-3 py-2 text-left text-[14px] text-sqa-text-primary transition-colors hover:bg-sqa-surface-hover cursor-pointer border-0 bg-transparent"
                @click="navigateResult(`/datasets/${item.slug}`)"
              >
                <span class="truncate font-medium">{{ item.title }}</span>
                <span class="ml-2 shrink-0 text-xs text-sqa-text-secondary">{{ item.subtitle }}</span>
              </button>
            </div>

            <div v-if="results.models.length" class="mb-2">
              <div class="px-3 py-1 text-xs font-medium text-sqa-text-muted">
                {{ t('Models') }}
              </div>
              <button
                v-for="item in results.models"
                :key="`md-${item.slug}`"
                type="button"
                class="flex w-full items-center justify-between rounded-sqa-sm px-3 py-2 text-left text-[14px] text-sqa-text-primary transition-colors hover:bg-sqa-surface-hover cursor-pointer border-0 bg-transparent"
                @click="navigateResult(`/models/${item.slug}`)"
              >
                <span class="truncate font-medium">{{ item.title }}</span>
                <span class="ml-2 shrink-0 text-xs text-sqa-text-secondary">{{ item.subtitle }}</span>
              </button>
            </div>

            <div v-if="results.benchmarks.length" class="mb-2">
              <div class="px-3 py-1 text-xs font-medium text-sqa-text-muted">
                {{ t('Benchmarks') }}
              </div>
              <button
                v-for="item in results.benchmarks"
                :key="`bm-${item.slug}`"
                type="button"
                class="flex w-full items-center justify-between rounded-sqa-sm px-3 py-2 text-left text-[14px] text-sqa-text-primary transition-colors hover:bg-sqa-surface-hover cursor-pointer border-0 bg-transparent"
                @click="navigateResult(`/benchmarks/${item.slug}`)"
              >
                <span class="truncate font-medium">{{ item.title }}</span>
                <span class="ml-2 shrink-0 text-xs text-sqa-text-secondary">{{ item.subtitle }}</span>
              </button>
            </div>

            <div v-if="results.notebooks.length" class="mb-2">
              <div class="px-3 py-1 text-xs font-medium text-sqa-text-muted">
                {{ t('Notebooks') }}
              </div>
              <button
                v-for="item in results.notebooks"
                :key="`nb-${item.slug}`"
                type="button"
                class="flex w-full items-center justify-between rounded-sqa-sm px-3 py-2 text-left text-[14px] text-sqa-text-primary transition-colors hover:bg-sqa-surface-hover cursor-pointer border-0 bg-transparent"
                @click="navigateResult(`/notebooks/${item.slug}`)"
              >
                <span class="truncate font-medium">{{ item.title }}</span>
                <span class="ml-2 shrink-0 text-xs text-sqa-text-secondary">{{ item.subtitle }}</span>
              </button>
            </div>
          </template>

          <div v-else class="px-3 py-3 text-xs text-sqa-text-secondary">
            {{ t('No matching datasets, models, benchmarks, or notebooks.') }}
          </div>

          <button
            type="button"
            class="mt-1 flex w-full items-center gap-2 rounded-sqa-sm px-3 py-2.5 text-left text-xs font-medium text-sqa-blue transition-colors hover:bg-sqa-surface-hover cursor-pointer border-0 bg-transparent"
            @click="submitSearch"
          >
            <Search class="h-3.5 w-3.5 shrink-0" />
            <span class="truncate">
              {{ t('Search Corpus Database for') }} "{{ trimmedQuery }}"
            </span>
          </button>
        </div>
      </div>

    <!-- Right: Utility Area (Language, Notifications, Auth/Profile) -->
    <div class="flex shrink-0 items-center justify-end gap-1 sm:gap-2">
      <!-- Language Switcher -->
      <AppTooltip :content="t('Switch language')" side="bottom">
        <button
          type="button"
          class="flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 rounded-full border border-subtle bg-surface-card p-0 text-xs font-medium text-sqa-text-secondary transition-colors hover:bg-surface-hover hover:text-sqa-text-primary cursor-pointer sm:w-auto sm:px-3"
          :aria-label="t('Switch language')"
          @click="toggleLang"
        >
          <Globe class="h-4 w-4 shrink-0 text-white" />
          <span class="hidden uppercase sm:inline">{{ lang === 'th' ? 'TH' : 'EN' }}</span>
        </button>
      </AppTooltip>

      <!-- Notifications -->
      <AppTooltip :content="t('Notifications')" side="bottom">
        <router-link
          to="/notifications"
          class="relative flex h-10 w-10 items-center justify-center rounded-full border border-subtle bg-surface-card text-sqa-text-secondary transition-colors hover:bg-surface-hover hover:text-sqa-text-primary no-underline"
          :aria-label="unreadCount > 0 ? `${t('Notifications')} (${unreadCount})` : t('Notifications')"
        >
          <Bell class="h-4 w-4 text-white" />
          <span
            v-if="isSignedIn && unreadCount > 0"
            class="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-sqa-orange ring-2 ring-sqa-surface"
            aria-hidden="true"
          />
        </router-link>
      </AppTooltip>

      <!-- Signed-in: Profile Avatar + Dropdown -->
      <div v-if="isSignedIn" ref="profileMenuContainerRef" class="relative">
        <button
          type="button"
          class="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-subtle p-0 transition-colors cursor-pointer"
          :class="
            isProfileMenuOpen
              ? 'bg-surface-hover text-sqa-text-primary'
              : 'bg-surface-card text-sqa-text-primary hover:bg-surface-hover'
          "
          :aria-label="profileName"
          aria-haspopup="menu"
          :aria-expanded="isProfileMenuOpen"
          @click="toggleProfileMenu"
        >
          <img v-if="profileAvatar" :src="profileAvatar" alt="" class="h-full w-full object-cover" />
          <img v-else src="/default-avatar.svg" alt="" class="h-full w-full object-cover" />
        </button>

        <div
          v-if="isProfileMenuOpen"
          role="menu"
          :aria-label="t('Account menu')"
          class="absolute right-0 top-11 z-50 w-56 rounded-sqa-md border border-subtle bg-surface-elevated p-1.5 shadow-overlay"
        >
          <div class="mb-1 border-b border-subtle px-3 py-2">
            <p class="m-0 truncate text-[14px] font-medium text-sqa-text-primary">
              {{ profileName }}
            </p>
            <p v-if="profileRole" class="m-0 truncate text-xs text-sqa-text-muted">
              {{ profileRole }}
            </p>
          </div>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2.5 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
            @click="handleOpenProfileFromMenu"
          >
            <User class="h-4 w-4 shrink-0" />
            <span class="truncate">{{ t('Profile') }}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2.5 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
            @click="navigateFromProfileMenu('/notifications')"
          >
            <Bell class="h-4 w-4 shrink-0" />
            <span class="truncate">{{ t('Notifications') }}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2.5 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
            @click="navigateFromProfileMenu('/settings/api-tokens')"
          >
            <KeyRound class="h-4 w-4 shrink-0" />
            <span class="truncate">{{ t('API Tokens') }}</span>
          </button>

          <button
            v-if="isAdmin"
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2.5 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
            @click="navigateFromProfileMenu('/admin')"
          >
            <ShieldCheck class="h-4 w-4 shrink-0" />
            <span class="truncate">{{ t('Admin Panel') }}</span>
          </button>

          <div class="my-1" />

          <button
            type="button"
            role="menuitem"
            :disabled="logoutMutation.isPending.value"
            class="flex w-full items-center gap-2.5 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium text-sqa-danger transition-colors hover:bg-sqa-danger/10 cursor-pointer border-0 bg-transparent disabled:opacity-50"
            @click="handleSignOut"
          >
            <LogOut class="h-4 w-4 shrink-0" />
            <span class="truncate">{{ t('Sign out') }}</span>
          </button>
        </div>
      </div>

      <!-- Signed-out: Sign in (Ghost) + Sign Up (Primary Siam Blue) -->
      <div v-else class="flex shrink-0 items-center gap-1 sm:gap-1.5">
        <router-link to="/login" class="hidden sm:inline-block no-underline shrink-0">
          <Button variant="ghost" size="md" class="min-h-10 rounded-full whitespace-nowrap px-4 lg:px-6">
            {{ t('Sign in') }}
          </Button>
        </router-link>
        <router-link to="/login?mode=register" class="no-underline shrink-0">
          <Button variant="primary" size="md" class="min-h-10 rounded-full whitespace-nowrap px-4 sm:px-5 lg:px-6">
            {{ t('Sign Up') }}
          </Button>
        </router-link>
      </div>
    </div>
    </div>
  </header>
</template>

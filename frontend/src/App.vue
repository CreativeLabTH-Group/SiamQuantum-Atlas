<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthUserQuery } from '@/api/queries'
import TopNavbar from '@/components/TopNavbar.vue'
import AppTooltip from '@/components/ui/AppTooltip.vue'
import { TooltipProvider } from '@/components/ui/tooltip'
import { t } from '@/composables/useLocale'
import ProfilePage from '@/pages/ProfilePage.vue'


const route = useRoute()
const router = useRouter()
const { data: currentUser } = useAuthUserQuery()

// Reactive Researcher Profile in Sidebar Dock
const profileName = ref('Guest Researcher')
const profileRole = ref('Not signed in')
const profileInitials = ref('?')
const profileAvatar = ref('')

function loadProfile() {
  const user = currentUser.value
  if (!user) {
    profileName.value = 'Guest Researcher'
    profileRole.value = 'Not signed in'
    profileInitials.value = '?'
    profileAvatar.value = ''
    return
  }

  let data: Record<string, string> = {}
  const saved = localStorage.getItem('sq_profile_data')
  if (saved) {
    try {
      data = JSON.parse(saved)
    } catch {
      data = {}
    }
  }

  const name = data.displayName || user.display_name || user.email?.split('@')[0] || 'Researcher'
  profileName.value = name
  profileRole.value = data.role || (user.role === 'admin' ? 'Administrator' : user.role) || 'Researcher'
  profileInitials.value = data.initials || name.slice(0, 2).toUpperCase() || 'SQ'
  profileAvatar.value = user.avatar_url || data.avatarUrl || ''
}

watch(currentUser, loadProfile, { immediate: true })

onMounted(() => {
  loadProfile()
  window.addEventListener('sq_profile_updated', loadProfile)
  window.addEventListener('keydown', onEscape)
  document.addEventListener('mousedown', onDocumentClick)
  desktopMediaQuery = window.matchMedia('(min-width: 1024px)')
  desktopMediaQuery.addEventListener('change', syncProfileRoute)
})

onUnmounted(() => {
  window.removeEventListener('sq_profile_updated', loadProfile)
  window.removeEventListener('keydown', onEscape)
  document.removeEventListener('mousedown', onDocumentClick)
  desktopMediaQuery?.removeEventListener('change', syncProfileRoute)
})

// Expandable sidebar dock state (desktop)
const isExpanded = ref(true)
function toggleSidebar() {
  isExpanded.value = !isExpanded.value
}

const expandedView = computed(() => isExpanded.value)

const isProfilePopupOpen = ref(false)
let desktopMediaQuery: MediaQueryList | null = null

function openProfilePopup() {
  isProfilePopupOpen.value = true
}

function closeProfilePopup() {
  isProfilePopupOpen.value = false
}

function isDesktopViewport() {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
}

function syncProfileRoute() {
  if (route.path === '/profile' && isDesktopViewport()) {
    isProfilePopupOpen.value = true
    router.replace('/dashboard')
    return
  }
  if (!isDesktopViewport() && isProfilePopupOpen.value) {
    isProfilePopupOpen.value = false
    router.push('/profile')
  }
}

function handleOpenProfile() {
  if (isDesktopViewport()) {
    openProfilePopup()
  } else {
    void router.push('/profile')
  }
}

const isMoreMenuOpen = ref(false)
const moreButtonRef = ref<HTMLElement | null>(null)
const moreMenuRef = ref<HTMLElement | null>(null)
const moreMenuPos = ref({ top: 0, left: 0 })

function toggleMoreMenu() {
  if (isMoreMenuOpen.value) {
    isMoreMenuOpen.value = false
    return
  }
  const rect = moreButtonRef.value?.getBoundingClientRect()
  if (rect) {
    moreMenuPos.value = {
      top: Math.max(16, Math.min(rect.top, window.innerHeight - 280)),
      left: rect.right + 12,
    }
  }
  isMoreMenuOpen.value = true
}

function closeMoreMenu() {
  isMoreMenuOpen.value = false
}

function onDocumentClick(event: MouseEvent) {
  if (!isMoreMenuOpen.value) return
  const target = event.target as Node
  if (moreButtonRef.value?.contains(target) || moreMenuRef.value?.contains(target)) return
  closeMoreMenu()
}

function onEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    closeProfilePopup()
    closeMoreMenu()
  }
}

watch(() => route.path, (path) => {
  syncProfileRoute()
  closeMoreMenu()
  if (path !== '/dashboard' && path !== '/profile' && isProfilePopupOpen.value) {
    closeProfilePopup()
  }
}, { immediate: true })

const primaryNavItems = [
  { name: 'Home', path: '/home', icon: 'home' },
  { name: 'Datasets', path: '/datasets', icon: 'datasets' },
  { name: 'Models', path: '/models', icon: 'models' },
  { name: 'Benchmarks', path: '/benchmarks', icon: 'benchmarks' },
  { name: 'Notebooks', path: '/notebooks', icon: 'notebooks' },
  { name: 'Courses', path: '/courses', icon: 'courses' },
  { name: 'Database', path: '/database', icon: 'database' },
  { name: 'Analytics', path: '/dashboard', icon: 'analytics' },
  { name: 'Atlas', path: '/atlas', icon: 'atlas' },
]

const moreNavItems = computed(() => {
  const items = [
    { name: 'Research Input', path: '/submit-data', icon: 'submit' },
    { name: 'Teams', path: '/teams', icon: 'teams' },
    { name: 'Rankings', path: '/rankings', icon: 'rankings' },
    { name: 'About', path: '/about', icon: 'about' },
  ]
  if (currentUser.value?.role === 'admin') {
    items.push({ name: 'Admin Panel', path: '/admin', icon: 'admin' })
  }
  return items
})

const isMoreActive = computed(() =>
  moreNavItems.value.some((item) => route.path === item.path || route.path.startsWith(`${item.path}/`))
)

const mobileTabs = [
  { name: 'Home', shortName: 'Home', path: '/home', icon: 'home' },
  { name: 'Database', shortName: 'Database', path: '/database', icon: 'database' },
  { name: 'Analytics', shortName: 'Analytics', path: '/dashboard', icon: 'analytics' },
  { name: 'Atlas', shortName: 'Atlas', path: '/atlas', icon: 'atlas' },
  { name: 'Profile', shortName: 'Profile', path: '/profile', icon: 'profile' },
]

const dockOffsetStyle = computed(() => ({
  '--dock-offset': isExpanded.value ? '322px' : '100px',
} as Record<string, string>))
</script>

<template>
  <TooltipProvider>
    <div class="relative h-dvh w-full bg-[#080f1b] text-zinc-100 flex flex-col lg:flex-row overflow-hidden font-sans antialiased">
      <!-- ── EXPANDABLE SIDEBAR / DOCK (w-[108px] collapsed, w-[330px] expanded) ────────────────── -->
      <div
        class="hidden lg:flex h-full flex-col flex-shrink-0 relative transition-all duration-300 ease-[cubic-bezier(0.2,0,0,1)]"
        :class="isExpanded ? 'w-[310px]' : 'w-[88px]'"
      >
      <aside
        class="flex-1 min-h-0 w-full bg-[#080f1b] flex flex-col justify-between py-5 shadow-2xl z-50 select-none border-r border-white/[0.08] relative overflow-hidden"
        :class="expandedView ? 'px-4' : 'px-3'"
      >
        <!-- Top: Brand Logo / Toggle Button (Smooth Accordion Transition) -->
        <div class="flex flex-col flex-1 min-h-0 w-full">
          <!-- Smooth Sliding Brand Logo (Animates max-height & opacity instead of DOM jump) -->
          <div
            class="flex flex-col items-center shrink-0 overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.2,0,0,1)]"
            :class="expandedView ? 'max-h-40 opacity-100 mb-3' : 'max-h-0 opacity-0 mb-0 pointer-events-none'"
          >
            <router-link
              to="/home"
              class="sidebar-brand flex flex-col items-center justify-center no-underline group pt-1"
              aria-label="SiamQuantum Atlas"
            >
              <div style="width:7.25rem;height:7.25rem;flex-shrink:0;display:flex;align-items:center;justify-content:center">
                <img class="sidebar-logo object-contain group-hover:scale-105 transition duration-300" src="/SQAlogo.png" alt="SiamQuantum Atlas Logo" width="116" height="116" decoding="async">
              </div>
            </router-link>
          </div>

          <!-- Navigation Icon Stack (Fixed icon container, zero layout jump) -->
          <nav class="flex flex-col gap-1.5 w-full flex-1 min-h-0 overflow-y-auto overflow-x-hidden" aria-label="Main navigation">
            <AppTooltip
              v-for="item in primaryNavItems"
              :key="item.path"
              :content="t(item.name)"
              side="right"
              :disabled="route.path === item.path || expandedView"
            >
            <router-link
              :to="item.path"
              class="h-[46px] shrink-0 rounded-[16px] flex items-center transition-colors duration-200 group relative w-full"
              :class="[
                expandedView ? 'px-2.5 justify-start' : 'px-0 justify-center',
                route.path === item.path ||
                (item.path === '/datasets' && route.path.startsWith('/datasets')) ||
                (item.path === '/benchmarks' && route.path.startsWith('/benchmarks')) ||
                (item.path === '/notebooks' && route.path.startsWith('/notebooks')) ||
                (item.path === '/models' && route.path.startsWith('/models')) ||
                (item.path === '/courses' && route.path.startsWith('/courses'))
                  ? 'bg-white text-slate-950 font-bold shadow-lg shadow-white/10'
                  : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
              ]"
            >
              <!-- Fixed Icon Box (46px) -->
              <div class="w-[46px] min-w-[46px] h-[46px] flex-shrink-0 flex items-center justify-center transform-gpu">
                <!-- Home Icon -->
                <svg v-if="item.icon === 'home'" class="w-6 h-6 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M3 10.5L12 3l9 7.5" />
                  <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
                </svg>

                <!-- Dashboard Icon -->
                <svg v-else-if="item.icon === 'dashboard'" class="w-6 h-6 flex-shrink-0" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="3" y="3" width="7" height="7" rx="2" />
                  <rect x="14" y="3" width="7" height="7" rx="2" />
                  <rect x="3" y="14" width="7" height="7" rx="2" />
                  <rect x="14" y="14" width="7" height="7" rx="2" />
                </svg>

                <!-- Atlas Globe Icon -->
                <svg v-else-if="item.icon === 'atlas'" class="w-7 h-7 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="9"/>
                  <path d="M3.5 9h17M3.5 15h17M12 3c2.4 2.4 3.7 5.3 3.7 9S14.4 18.6 12 21M12 3C9.6 5.4 8.3 8.3 8.3 12s1.3 6.6 3.7 9"/>
                </svg>

                <!-- Database Icon -->
                <svg v-else-if="item.icon === 'database'" class="w-7 h-7 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <ellipse cx="12" cy="6.5" rx="7" ry="3"/><path d="M5 6.5v5c0 1.66 3.13 3 7 3s7-1.34 7-3v-5"/><path d="M5 11.5v5c0 1.66 3.13 3 7 3s7-1.34 7-3v-5"/>
                </svg>

                <!-- Datasets Icon -->
                <svg v-else-if="item.icon === 'datasets'" class="w-7 h-7 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
                  <path d="M8 13h8M8 16h5" />
                </svg>

                <!-- Benchmarks Icon -->
                <svg v-else-if="item.icon === 'benchmarks'" class="w-7 h-7 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" />
                  <path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" />
                </svg>

                <!-- Expansion Icons (#20-#25) -->
                <svg v-else-if="item.icon === 'notebooks'" class="w-7 h-7 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" /><path d="M9 8h6M9 12h4" />
                </svg>
                <svg v-else-if="item.icon === 'models'" class="w-7 h-7 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                </svg>
                <svg v-else-if="item.icon === 'courses'" class="w-7 h-7 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M22 10v6M2 10l10-5 10 5-10 5z" /><path d="M6 12v5c3 3 9 3 12 0v-5" />
                </svg>
                <svg v-else-if="item.icon === 'teams'" class="w-7 h-7 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
                <svg v-else-if="item.icon === 'rankings'" class="w-7 h-7 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="8" r="6" /><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" />
                </svg>
                <svg v-else-if="item.icon === 'notifications'" class="w-7 h-7 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>

                <!-- Analytics Icon -->
                <svg v-else-if="item.icon === 'analytics'" class="w-7 h-7 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M4 18l5-6 4 3 7-9" />
                  <path d="M4 4v14h16" />
                </svg>


                <!-- About Icon -->
                <svg v-else-if="item.icon === 'about'" class="w-7 h-7 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 11v5" />
                  <circle cx="12" cy="7.5" r="0.8" fill="currentColor" stroke="none" />
                </svg>

                <!-- Research Input Icon -->
                <svg v-else-if="item.icon === 'submit'" class="w-7 h-7 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>

                <!-- Admin Icon -->
                <svg v-else-if="item.icon === 'admin'" class="w-7 h-7 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                  <path d="M9 12l2 2 4-4" />
                </svg>
              </div>

              <!-- Smooth Sliding Label -->
              <span
                class="text-sm font-medium whitespace-nowrap overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.2,0,0,1)] select-none"
                :class="expandedView ? 'opacity-100 max-w-[200px] pr-2' : 'opacity-0 max-w-0 pointer-events-none'"
              >
                {{ t(item.name) }}
              </span>
            </router-link>
            </AppTooltip>

            <!-- More Menu Trigger -->
            <AppTooltip
              :content="t('More')"
              side="right"
              :disabled="expandedView || isMoreMenuOpen"
            >
              <button
                ref="moreButtonRef"
                type="button"
                class="h-[46px] shrink-0 rounded-[16px] flex items-center transition-colors duration-200 group relative w-full cursor-pointer border-0"
                :class="[
                  expandedView ? 'px-2.5 justify-start' : 'px-0 justify-center',
                  isMoreActive || isMoreMenuOpen
                    ? 'bg-white/15 text-white font-semibold'
                    : 'bg-transparent text-slate-400 hover:text-white hover:bg-white/[0.06]'
                ]"
                :aria-expanded="isMoreMenuOpen"
                :aria-label="t('More')"
                @click="toggleMoreMenu"
              >
                <div class="w-[46px] min-w-[46px] h-[46px] flex-shrink-0 flex items-center justify-center">
                  <svg class="w-6 h-6 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="1.5" fill="currentColor" />
                    <circle cx="19" cy="12" r="1.5" fill="currentColor" />
                    <circle cx="5" cy="12" r="1.5" fill="currentColor" />
                  </svg>
                </div>
                <span
                  class="text-sm font-medium whitespace-nowrap overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.2,0,0,1)] select-none"
                  :class="expandedView ? 'opacity-100 max-w-[200px] pr-2' : 'opacity-0 max-w-0 pointer-events-none'"
                >
                  {{ t('More') }}
                </span>
              </button>
            </AppTooltip>
          </nav>
        </div>
      </aside>

      <!-- Sidebar Toggle Tab (top-right edge, fully outside the sidebar) -->
      <AppTooltip
        :content="isExpanded ? t('Collapse Sidebar') : t('Expand Sidebar')"
        side="right"
      >
        <button
          @click="toggleSidebar"
          :aria-label="isExpanded ? t('Collapse Sidebar') : t('Expand Sidebar')"
          class="hidden lg:flex absolute top-4 left-full z-[60] w-8 h-16 rounded-r-2xl border border-white/[0.08] bg-[#080f1b] text-zinc-400 hover:text-white hover:bg-white/[0.10] items-center justify-center transition cursor-pointer shadow-lg"
        >
          <svg
            class="w-4 h-4 transition-transform duration-300 ease-out"
            :class="isExpanded ? 'rotate-180' : ''"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.5"
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </AppTooltip>
      </div>

      <!-- ── MAIN VIEWPORT (Zero-Scroll on Dashboard Desktop, Natural Scroll on Mobile/Tablet) ───── -->
      <div class="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
        <TopNavbar
          :is-signed-in="Boolean(currentUser)"
          :profile-name="profileName"
          :profile-avatar="profileAvatar"
          :is-profile-popup-open="isProfilePopupOpen"
          @open-profile="handleOpenProfile"
        />
        <main
          class="flex-1 min-h-0 min-w-0 mx-0 overflow-hidden flex flex-col [scrollbar-gutter:stable_both-edges]"

          :class="[
            route.path === '/atlas' || route.path === '/map' || route.path === '/network'
              ? 'p-0 overflow-hidden'
              : route.path === '/dashboard'
                ? 'overflow-y-auto px-4 pt-5 pb-24 md:p-7 md:pb-24 lg:pb-7 lg:pl-12'
                : route.path === '/database'
                  ? 'overflow-y-auto px-0 pt-5 pb-24 md:p-7 md:pb-24 lg:pb-7 lg:pl-12'
                  : route.path === '/profile'
                    ? 'overflow-y-auto px-4 pt-5 pb-24 md:p-7 md:pb-24 lg:overflow-hidden lg:pb-7 lg:pl-12'
                    : 'overflow-y-auto px-4 pt-5 pb-24 md:p-7 md:pb-24 lg:pb-7 lg:pl-12'
          ]"
        >
          <router-view />
        </main>
      </div>

      <!-- ── MOBILE TABS ───────────────────────────────────────────────── -->
      <nav
        class="lg:hidden absolute inset-x-0 bottom-0 z-50 px-3 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] pt-1 pointer-events-none"
        aria-label="Mobile navigation"
      >
        <div class="pointer-events-auto flex w-full items-stretch justify-around gap-0.5 rounded-[26px] border border-white/[0.08] bg-white/[0.07] px-1.5 py-1.5 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.55)] backdrop-blur-2xl">
          <router-link
            v-for="tab in mobileTabs"
            :key="tab.path"
            :to="tab.path"
            class="group relative flex flex-1 flex-col items-center justify-center min-h-[54px] px-0.5 py-1 rounded-[20px] transition-all duration-300 no-underline"
            :class="route.path === tab.path ? 'text-white' : 'text-white/40 hover:text-white/75'"
          >
            <span
              class="flex h-11 w-14 items-center justify-center rounded-full transition-all duration-300"
              :class="route.path === tab.path
                ? 'bg-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_4px_14px_rgba(0,0,0,0.25)]'
                : 'bg-transparent group-hover:bg-white/[0.05]'"
            >
              <svg v-if="tab.icon === 'home'" class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 10.5L12 3l9 7.5" />
                <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
              </svg>
              <svg v-else-if="tab.icon === 'dashboard'" class="w-6 h-6" viewBox="0 0 24 24" fill="currentColor">
                <rect x="3" y="3" width="7" height="7" rx="2" />
                <rect x="14" y="3" width="7" height="7" rx="2" />
                <rect x="3" y="14" width="7" height="7" rx="2" />
                <rect x="14" y="14" width="7" height="7" rx="2" />
              </svg>
              <svg v-else-if="tab.icon === 'atlas'" class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="9" />
                <path d="M3.5 9h17M3.5 15h17M12 3c2.4 2.4 3.7 5.3 3.7 9S14.4 18.6 12 21M12 3C9.6 5.4 8.3 8.3 8.3 12s1.3 6.6 3.7 9" />
              </svg>
              <svg v-else-if="tab.icon === 'analytics'" class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M4 18l5-6 4 3 7-9" />
                <path d="M4 4v14h16" />
              </svg>
              <svg v-else-if="tab.icon === 'database'" class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <ellipse cx="12" cy="6.5" rx="7" ry="3" />
                <path d="M5 6.5v5c0 1.66 3.13 3 7 3s7-1.34 7-3v-5" />
                <path d="M5 11.5v5c0 1.66 3.13 3 7 3s7-1.34 7-3v-5" />
              </svg>
              <svg v-else-if="tab.icon === 'about'" class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 11v5" />
                <circle cx="12" cy="7.5" r="0.8" fill="currentColor" stroke="none" />
              </svg>
              <svg v-else-if="tab.icon === 'profile'" class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21a8 8 0 0 1 16 0" />
              </svg>
            </span>
          </router-link>
        </div>
      </nav>

      <!-- ── SIDEBAR "MORE" POPOVER ────────────────────────────────────── -->
      <Teleport to="body">
        <div
          v-if="isMoreMenuOpen"
          ref="moreMenuRef"
          class="fixed z-[1200] w-56 rounded-2xl border border-white/[0.12] bg-[#0b1526] p-2 shadow-2xl"
          :style="{ top: `${moreMenuPos.top}px`, left: `${moreMenuPos.left}px` }"
          role="menu"
          aria-label="More destinations"
        >
          <router-link
            v-for="item in moreNavItems"
            :key="item.path"
            :to="item.path"
            role="menuitem"
            class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition no-underline"
            :class="
              route.path === item.path || route.path.startsWith(`${item.path}/`)
                ? 'bg-white text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
            "
            @click="closeMoreMenu"
          >
            <svg v-if="item.icon === 'submit'" class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
            <svg v-else-if="item.icon === 'teams'" class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            <svg v-else-if="item.icon === 'rankings'" class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="8" r="6" />
              <path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" />
            </svg>
            <svg v-else-if="item.icon === 'about'" class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v5" />
              <circle cx="12" cy="7.5" r="0.8" fill="currentColor" stroke="none" />
            </svg>
            <svg v-else-if="item.icon === 'admin'" class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
              <path d="M9 12l2 2 4-4" />
            </svg>
            <span class="truncate">{{ t(item.name) }}</span>
          </router-link>
        </div>
      </Teleport>

      <!-- ── DESKTOP PROFILE POPUP ─────────────────────────────────────── -->
      <Teleport to="body">
        <Transition
          enter-active-class="transition duration-300 ease-out"
          enter-from-class="opacity-0 [&>div]:translate-y-24 [&>div]:scale-[0.98]"
          enter-to-class="opacity-100 [&>div]:translate-y-0 [&>div]:scale-100"
          leave-active-class="transition duration-200 ease-in"
          leave-from-class="opacity-100 [&>div]:translate-y-0 [&>div]:scale-100"
          leave-to-class="opacity-0 [&>div]:translate-y-24 [&>div]:scale-[0.98]"
        >
          <div
            v-if="isProfilePopupOpen"
            class="fixed inset-0 z-[1500] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 lg:p-8"
            role="dialog"
            aria-modal="true"
            aria-label="Profile"
            @click.self="closeProfilePopup"
          >
            <div class="relative w-full max-w-[1200px]">
              <button
                type="button"
                @click="closeProfilePopup"
                class="absolute -right-2 -top-2 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#080f1b] text-white/70 shadow-lg transition hover:bg-white/10 hover:text-white sm:-right-3 sm:-top-3"
                aria-label="Close profile"
              >
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
              <div class="max-h-[calc(100vh-2rem)] w-full overflow-hidden rounded-[28px] border border-white/[0.12] bg-[#080f1b] shadow-2xl transition-all duration-300 ease-out">
                <div class="max-h-[calc(100vh-2rem)] overflow-hidden p-4 sm:p-6 lg:p-7">
                  <ProfilePage />
                </div>
              </div>
            </div>
          </div>
        </Transition>
      </Teleport>
    </div>
  </TooltipProvider>
</template>

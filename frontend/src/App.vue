<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, type Component } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Award,
  BookOpen,
  Box,
  ChevronRight,
  Database,
  Flag,
  Folder,
  Globe,
  GraduationCap,
  Home,
  Info,
  LineChart,
  MoreHorizontal,
  Plus,
  ShieldCheck,
  Trophy,
  Upload,
  User,
  Users,
  X,
} from 'lucide-vue-next'
import { useAuthUserQuery } from '@/api/queries'
import TopNavbar from '@/components/TopNavbar.vue'
import AppTooltip from '@/components/ui/AppTooltip.vue'
import SidebarItem from '@/components/ui/SidebarItem.vue'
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
  closeMoreMenu()
  closeCreateMenu()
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

const isCreateMenuOpen = ref(false)
const activeCreateSubmenu = ref<'competition' | 'benchmark' | null>(null)
const createButtonRef = ref<HTMLElement | null>(null)
const createMenuRef = ref<HTMLElement | null>(null)
const createMenuPos = ref({ top: 0, left: 0 })

const isAdmin = computed(() => currentUser.value?.role === 'admin')

function closeCreateMenu() {
  isCreateMenuOpen.value = false
  activeCreateSubmenu.value = null
}

function handleCreateClick() {
  if (!currentUser.value) {
    closeCreateMenu()
    if (isDesktopViewport()) {
      openProfilePopup()
    } else {
      void router.push('/login')
    }
    return
  }
  if (isCreateMenuOpen.value) {
    closeCreateMenu()
    return
  }
  closeMoreMenu()
  const rect = createButtonRef.value?.getBoundingClientRect()
  if (rect) {
    if (expandedView.value) {
      createMenuPos.value = {
        top: Math.min(rect.bottom + 8, window.innerHeight - 240),
        left: rect.left,
      }
    } else {
      createMenuPos.value = {
        top: Math.max(16, Math.min(rect.top, window.innerHeight - 240)),
        left: rect.right + 12,
      }
    }
  }
  isCreateMenuOpen.value = true
}

function navigateFromCreate(path: string) {
  closeCreateMenu()
  void router.push(path)
}

function toggleMoreMenu() {
  if (isMoreMenuOpen.value) {
    isMoreMenuOpen.value = false
    return
  }
  closeCreateMenu()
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
  const target = event.target as Node
  if (
    isMoreMenuOpen.value &&
    !moreButtonRef.value?.contains(target) &&
    !moreMenuRef.value?.contains(target)
  ) {
    closeMoreMenu()
  }
  if (
    isCreateMenuOpen.value &&
    !createButtonRef.value?.contains(target) &&
    !createMenuRef.value?.contains(target)
  ) {
    closeCreateMenu()
  }
}

function onEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    closeProfilePopup()
    closeMoreMenu()
    closeCreateMenu()
  }
}

watch(() => route.path, (path) => {
  syncProfileRoute()
  closeMoreMenu()
  closeCreateMenu()
  if (path !== '/dashboard' && path !== '/profile' && isProfilePopupOpen.value) {
    closeProfilePopup()
  }
}, { immediate: true })

const primaryNavItems: Array<{ name: string; path: string; icon: Component }> = [
  { name: 'Home', path: '/home', icon: Home },
  { name: 'Datasets', path: '/datasets', icon: Folder },
  { name: 'Competitions', path: '/competitions', icon: Flag },
  { name: 'Benchmarks', path: '/benchmarks', icon: Trophy },
  { name: 'Notebooks', path: '/notebooks', icon: BookOpen },
  { name: 'Models', path: '/models', icon: Box },
  { name: 'Courses', path: '/courses', icon: GraduationCap },
  { name: 'Database', path: '/database', icon: Database },
  { name: 'Analytics', path: '/dashboard', icon: LineChart },
  { name: 'Atlas', path: '/atlas', icon: Globe },
]

function isPrimaryNavActive(path: string): boolean {
  if (route.path === path) return true
  return (
    (path === '/datasets' && route.path.startsWith('/datasets')) ||
    (path === '/competitions' && route.path.startsWith('/competitions')) ||
    (path === '/benchmarks' && route.path.startsWith('/benchmarks')) ||
    (path === '/notebooks' && route.path.startsWith('/notebooks')) ||
    (path === '/models' && route.path.startsWith('/models')) ||
    (path === '/courses' && route.path.startsWith('/courses'))
  )
}

const moreNavItems = computed<Array<{ name: string; path: string; icon: Component }>>(() => {
  const items: Array<{ name: string; path: string; icon: Component }> = [
    { name: 'Research Input', path: '/submit-data', icon: Upload },
    { name: 'Teams', path: '/teams', icon: Users },
    { name: 'Rankings', path: '/rankings', icon: Award },
    { name: 'About', path: '/about', icon: Info },
  ]
  if (currentUser.value?.role === 'admin') {
    items.push({ name: 'Admin Panel', path: '/admin', icon: ShieldCheck })
  }
  return items
})

const isMoreActive = computed(() =>
  moreNavItems.value.some((item) => route.path === item.path || route.path.startsWith(`${item.path}/`))
)

const mobileTabs: Array<{ name: string; shortName: string; path: string; icon: Component }> = [
  { name: 'Home', shortName: 'Home', path: '/home', icon: Home },
  { name: 'Database', shortName: 'Database', path: '/database', icon: Database },
  { name: 'Analytics', shortName: 'Analytics', path: '/dashboard', icon: LineChart },
  { name: 'Atlas', shortName: 'Atlas', path: '/atlas', icon: Globe },
  { name: 'Profile', shortName: 'Profile', path: '/profile', icon: User },
]

const dockOffsetStyle = computed(() => ({
  '--dock-offset': isExpanded.value ? '322px' : '100px',
} as Record<string, string>))
</script>

<template>
  <TooltipProvider>
    <div class="relative h-dvh w-full bg-page text-primary flex flex-col lg:flex-row overflow-hidden font-sans antialiased">
      <!-- ── EXPANDABLE SIDEBAR ──────────────────────────────────── -->
      <div
        class="hidden lg:flex h-full flex-col flex-shrink-0 relative transition-all duration-300 ease-[cubic-bezier(0.2,0,0,1)]"
        :class="isExpanded ? 'w-[252px]' : 'w-[72px]'"
      >
      <aside
        class="flex-1 min-h-0 w-full bg-page flex flex-col justify-between py-4 z-50 select-none border-r border-subtle relative overflow-hidden"
        :class="expandedView ? 'px-3' : 'px-2.5'"
      >
        <!-- Top: Brand Logo / Create / Nav -->
        <div class="flex flex-col flex-1 min-h-0 w-full">
          <div
            class="flex flex-col items-center shrink-0 overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.2,0,0,1)]"
            :class="expandedView ? 'max-h-36 opacity-100 mb-3' : 'max-h-0 opacity-0 mb-0 pointer-events-none'"
          >
            <router-link
              to="/home"
              class="sidebar-brand flex flex-col items-center justify-center no-underline group pt-1"
              aria-label="SiamQuantum Atlas"
            >
              <div class="h-24 w-24 shrink-0 flex items-center justify-center">
                <img class="sidebar-logo object-contain transition-transform duration-200 group-hover:scale-105" src="/SQAlogo.png" alt="SiamQuantum Atlas Logo" width="96" height="96" decoding="async">
              </div>
            </router-link>
          </div>

          <!-- Create Button (above nav items) -->
          <div class="mb-3 shrink-0 w-full">
            <AppTooltip
              :content="t('Create')"
              side="right"
              :disabled="expandedView || isCreateMenuOpen"
            >
              <button
                ref="createButtonRef"
                type="button"
                class="flex h-10 w-full items-center rounded-md border border-subtle bg-surface text-sm font-medium text-primary transition-colors hover:bg-surface-hover cursor-pointer"
                :class="expandedView ? 'gap-3 px-3 justify-start' : 'px-0 justify-center'"
                :aria-expanded="isCreateMenuOpen"
                :aria-label="t('Create')"
                @click="handleCreateClick"
              >
                <Plus class="h-5 w-5 shrink-0 text-accent" />
                <span
                  v-if="expandedView"
                  class="truncate whitespace-nowrap select-none"
                >
                  {{ t('Create') }}
                </span>
              </button>
            </AppTooltip>
          </div>

          <!-- Navigation Stack -->
          <nav class="flex flex-col gap-1 w-full flex-1 min-h-0 overflow-y-auto overflow-x-hidden" aria-label="Main navigation">
            <SidebarItem
              v-for="item in primaryNavItems"
              :key="item.path"
              :label="t(item.name)"
              :to="item.path"
              :icon="item.icon"
              :active="isPrimaryNavActive(item.path)"
              :collapsed="!expandedView"
            />

            <!-- More Menu Trigger -->
            <div ref="moreButtonRef" class="w-full shrink-0">
              <SidebarItem
                :label="t('More')"
                :icon="MoreHorizontal"
                :active="isMoreActive || isMoreMenuOpen"
                :collapsed="!expandedView"
                :aria-expanded="isMoreMenuOpen"
                :aria-label="t('More')"
                @click="toggleMoreMenu"
              />
            </div>
          </nav>
        </div>
      </aside>

      <!-- Sidebar Toggle Tab -->
      <AppTooltip
        :content="isExpanded ? t('Collapse Sidebar') : t('Expand Sidebar')"
        side="right"
      >
        <button
          @click="toggleSidebar"
          :aria-label="isExpanded ? t('Collapse Sidebar') : t('Expand Sidebar')"
          class="hidden lg:flex absolute top-4 left-full z-[60] w-7 h-12 rounded-r-md border border-l-0 border-subtle bg-page text-secondary hover:text-primary hover:bg-surface-hover items-center justify-center transition-colors cursor-pointer"
        >
          <ChevronRight
            class="w-4 h-4 transition-transform duration-200"
            :class="isExpanded ? 'rotate-180' : ''"
          />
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
        <div class="pointer-events-auto flex w-full items-stretch justify-around gap-1 rounded-lg border border-subtle bg-surface px-1.5 py-1.5 shadow-popover">
          <router-link
            v-for="tab in mobileTabs"
            :key="tab.path"
            :to="tab.path"
            class="flex flex-1 flex-col items-center justify-center min-h-[48px] px-1 py-1 rounded-md transition-colors no-underline"
            :class="route.path === tab.path ? 'bg-accent-tint text-primary' : 'text-secondary hover:bg-surface-hover hover:text-primary'"
          >
            <component
              :is="tab.icon"
              class="h-5 w-5 shrink-0"
              :class="route.path === tab.path ? 'text-accent' : 'text-secondary'"
            />
          </router-link>
        </div>
      </nav>

      <!-- ── SIDEBAR "CREATE" POPOVER ──────────────────────────────────── -->
      <Teleport to="body">
        <div
          v-if="isCreateMenuOpen"
          ref="createMenuRef"
          class="fixed z-[1250] w-56 rounded-md border border-subtle bg-surface p-1.5 shadow-popover"
          :style="{ top: `${createMenuPos.top}px`, left: `${createMenuPos.left}px` }"
          role="menu"
          aria-label="Create"
        >
          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-3 rounded-sm px-3 py-2 text-left text-sm font-medium text-secondary transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer border-0 bg-transparent"
            @mouseenter="activeCreateSubmenu = null"
            @click="navigateFromCreate('/notebooks?create=1')"
          >
            <BookOpen class="w-4 h-4 shrink-0" />
            <span class="truncate">{{ t('Notebook') }}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-3 rounded-sm px-3 py-2 text-left text-sm font-medium text-secondary transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer border-0 bg-transparent"
            @mouseenter="activeCreateSubmenu = null"
            @click="navigateFromCreate('/datasets?create=1')"
          >
            <Folder class="w-4 h-4 shrink-0" />
            <span class="truncate">{{ t('Dataset') }}</span>
          </button>

          <!-- Competition Submenu Trigger -->
          <div
            class="relative"
            @mouseenter="activeCreateSubmenu = 'competition'"
            @mouseleave="activeCreateSubmenu = null"
          >
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              :aria-expanded="activeCreateSubmenu === 'competition'"
              class="flex w-full items-center justify-between gap-2 rounded-sm px-3 py-2 text-left text-sm font-medium transition-colors cursor-pointer border-0"
              :class="activeCreateSubmenu === 'competition' ? 'bg-surface-hover text-primary' : 'bg-transparent text-secondary hover:bg-surface-hover hover:text-primary'"
              @click="activeCreateSubmenu = activeCreateSubmenu === 'competition' ? null : 'competition'"
            >
              <span class="flex items-center gap-3 min-w-0">
                <Flag class="w-4 h-4 shrink-0" />
                <span class="truncate">{{ t('Competition') }}</span>
              </span>
              <ChevronRight class="w-4 h-4 shrink-0 text-muted" />
            </button>

            <div
              v-if="activeCreateSubmenu === 'competition'"
              class="absolute left-full top-0 z-[1260] pl-1.5"
            >
              <div
                class="w-52 rounded-md border border-subtle bg-surface p-1.5 shadow-popover"
                role="menu"
                aria-label="Competition options"
              >
                <button
                  v-if="isAdmin"
                  type="button"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-sm px-3 py-2 text-left text-sm font-medium text-secondary transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer border-0 bg-transparent"
                  @click="navigateFromCreate('/competitions?create=1')"
                >
                  <span class="truncate">{{ t('New competition') }}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-sm px-3 py-2 text-left text-sm font-medium text-secondary transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer border-0 bg-transparent"
                  @click="navigateFromCreate('/competitions')"
                >
                  <span class="truncate">{{ t('Join a competition') }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Benchmark Submenu Trigger -->
          <div
            class="relative"
            @mouseenter="activeCreateSubmenu = 'benchmark'"
            @mouseleave="activeCreateSubmenu = null"
          >
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              :aria-expanded="activeCreateSubmenu === 'benchmark'"
              class="flex w-full items-center justify-between gap-2 rounded-sm px-3 py-2 text-left text-sm font-medium transition-colors cursor-pointer border-0"
              :class="activeCreateSubmenu === 'benchmark' ? 'bg-surface-hover text-primary' : 'bg-transparent text-secondary hover:bg-surface-hover hover:text-primary'"
              @click="activeCreateSubmenu = activeCreateSubmenu === 'benchmark' ? null : 'benchmark'"
            >
              <span class="flex items-center gap-3 min-w-0">
                <Trophy class="w-4 h-4 shrink-0" />
                <span class="truncate">{{ t('Benchmark') }}</span>
              </span>
              <ChevronRight class="w-4 h-4 shrink-0 text-muted" />
            </button>

            <div
              v-if="activeCreateSubmenu === 'benchmark'"
              class="absolute left-full top-0 z-[1260] pl-1.5"
            >
              <div
                class="w-52 rounded-md border border-subtle bg-surface p-1.5 shadow-popover"
                role="menu"
                aria-label="Benchmark options"
              >
                <button
                  type="button"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-sm px-3 py-2 text-left text-sm font-medium text-secondary transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer border-0 bg-transparent"
                  @click="navigateFromCreate('/benchmarks')"
                >
                  <span class="truncate">{{ t('Submit to a benchmark') }}</span>
                </button>
                <button
                  v-if="isAdmin"
                  type="button"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-sm px-3 py-2 text-left text-sm font-medium text-secondary transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer border-0 bg-transparent"
                  @click="navigateFromCreate('/benchmarks?create=1')"
                >
                  <span class="truncate">{{ t('New benchmark') }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </Teleport>

      <!-- ── SIDEBAR "MORE" POPOVER ────────────────────────────────────── -->
      <Teleport to="body">
        <div
          v-if="isMoreMenuOpen"
          ref="moreMenuRef"
          class="fixed z-[1200] w-56 rounded-md border border-subtle bg-surface p-1.5 shadow-popover"
          :style="{ top: `${moreMenuPos.top}px`, left: `${moreMenuPos.left}px` }"
          role="menu"
          aria-label="More destinations"
        >
          <router-link
            v-for="item in moreNavItems"
            :key="item.path"
            :to="item.path"
            role="menuitem"
            class="flex items-center gap-3 rounded-sm px-3 py-2 text-sm font-medium transition-colors no-underline"
            :class="
              route.path === item.path || route.path.startsWith(`${item.path}/`)
                ? 'bg-accent-tint text-primary'
                : 'text-secondary hover:bg-surface-hover hover:text-primary'
            "
            @click="closeMoreMenu"
          >
            <component
              :is="item.icon"
              class="w-4 h-4 shrink-0"
              :class="route.path === item.path || route.path.startsWith(`${item.path}/`) ? 'text-accent' : 'text-secondary'"
            />
            <span class="truncate">{{ t(item.name) }}</span>
          </router-link>
        </div>
      </Teleport>

      <!-- ── DESKTOP PROFILE POPUP ─────────────────────────────────────── -->
      <Teleport to="body">
        <Transition
          enter-active-class="transition duration-200 ease-out"
          enter-from-class="opacity-0 [&>div]:scale-[0.98]"
          enter-to-class="opacity-100 [&>div]:scale-100"
          leave-active-class="transition duration-150 ease-in"
          leave-from-class="opacity-100 [&>div]:scale-100"
          leave-to-class="opacity-0 [&>div]:scale-[0.98]"
        >
          <div
            v-if="isProfilePopupOpen"
            class="fixed inset-0 z-[1500] bg-black/75 flex items-center justify-center p-3 sm:p-6 lg:p-8"
            role="dialog"
            aria-modal="true"
            aria-label="Profile"
            @click.self="closeProfilePopup"
          >
            <div class="relative w-full max-w-[1140px]">
              <button
                type="button"
                @click="closeProfilePopup"
                class="absolute -right-2 -top-2 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-subtle bg-surface text-secondary shadow-popover transition-colors hover:bg-surface-hover hover:text-primary sm:-right-3 sm:-top-3 cursor-pointer"
                aria-label="Close profile"
              >
                <X class="w-4 h-4" />
              </button>
              <div class="max-h-[calc(100vh-2rem)] w-full overflow-y-auto rounded-lg border border-subtle bg-page shadow-popover">
                <ProfilePage />
              </div>
            </div>
          </div>
        </Transition>
      </Teleport>
    </div>
  </TooltipProvider>
</template>

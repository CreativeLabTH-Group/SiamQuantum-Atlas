<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, type Component } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  Award,
  BookOpen,
  Box,
  Briefcase,
  ChevronDown,
  ChevronRight,
  Database,
  FileText,
  Flag,
  Folder,
  Globe,
  GraduationCap,
  Home,
  Info,
  LineChart,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ShieldCheck,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-vue-next'
import { useAuthUserQuery } from '@/api/queries'
import TopNavbar from '@/components/TopNavbar.vue'
import SearchOverlay from '@/components/SearchOverlay.vue'
import AppTooltip from '@/components/ui/AppTooltip.vue'
import { TooltipProvider } from '@/components/ui/tooltip'
import { lang, t } from '@/composables/useLocale'
import { updateDocumentTitle } from '@/lib/pageTitle'

const SIDEBAR_STORAGE_KEY = 'sqa_sidebar_expanded'
const SIDEBAR_MORE_STORAGE_KEY = 'sqa_sidebar_more_open'

function readSidebarExpanded(): boolean {
  if (typeof localStorage === 'undefined') return true
  const stored = localStorage.getItem(SIDEBAR_STORAGE_KEY)
  return stored === null ? true : stored !== 'false'
}

function readSidebarMoreOpen(): boolean {
  if (typeof localStorage === 'undefined') return false
  return localStorage.getItem(SIDEBAR_MORE_STORAGE_KEY) === 'true'
}

const route = useRoute()
const router = useRouter()
const { data: currentUser } = useAuthUserQuery()

// Profile state passed to TopNavbar
const profileNameRaw = ref('')
const profileRoleRaw = ref('')
const profileAvatar = ref('')

function loadProfile() {
  const user = currentUser.value
  if (!user) {
    profileNameRaw.value = ''
    profileRoleRaw.value = ''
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

  profileNameRaw.value = data.displayName || user.display_name || user.email?.split('@')[0] || ''
  profileRoleRaw.value = data.role || (user.role === 'admin' ? 'Administrator' : user.role) || 'Researcher'
  profileAvatar.value = user.avatar_url || data.avatarUrl || ''
}

const profileName = computed(() => {
  if (!currentUser.value) return t('Guest Researcher')
  return profileNameRaw.value || t('Researcher')
})

const profileRole = computed(() => {
  if (!currentUser.value) return t('Not signed in')
  const role = profileRoleRaw.value
  if (!role || role === 'Researcher' || role === 'user') return t('Researcher')
  if (role === 'Administrator' || role === 'admin') return t('Administrator')
  if (role === 'Guest Researcher') return t('Guest Researcher')
  return role
})

watch(currentUser, loadProfile, { immediate: true })

onMounted(() => {
  loadProfile()
  window.addEventListener('sq_profile_updated', loadProfile)
  window.addEventListener('keydown', onEscape)
  document.addEventListener('mousedown', onDocumentClick)
})

onUnmounted(() => {
  window.removeEventListener('sq_profile_updated', loadProfile)
  window.removeEventListener('keydown', onEscape)
  document.removeEventListener('mousedown', onDocumentClick)
})

// Expandable sidebar dock state (desktop >= 768px)
const isExpanded = ref(readSidebarExpanded())
function toggleSidebar() {
  closeMoreMenu()
  closeYourWorkMenu()
  closeCreateMenu()
  isExpanded.value = !isExpanded.value
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, String(isExpanded.value))
  }
}

const expandedView = computed(() => isExpanded.value)

// Mobile slide-over drawer state (< 768px)
const isMobileDrawerOpen = ref(false)
function openMobileDrawer() {
  closeMoreMenu()
  closeYourWorkMenu()
  closeCreateMenu()
  isMobileDrawerOpen.value = true
}
function closeMobileDrawer() {
  isMobileDrawerOpen.value = false
  closeCreateMenu()
}

const isSearchOverlayOpen = ref(false)
const searchOverlayInitialQuery = ref('')

function openSearchOverlay(initialQuery = '') {
  if (route.path === '/search') return
  searchOverlayInitialQuery.value = initialQuery
  isSearchOverlayOpen.value = true
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName.toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true
  return target.isContentEditable || Boolean(target.closest('[contenteditable="true"]'))
}

function handleTopNavbarSearchTrigger(event: Event) {
  const target = event.target
  if (!(target instanceof HTMLInputElement) || target.type !== 'search') return
  if (route.path === '/search') return
  openSearchOverlay(target.value)
  target.blur()
}

function handleOpenProfile() {
  void router.push('/profile')
}

const isMoreExpanded = ref(readSidebarMoreOpen())
const isMoreMenuOpen = ref(false)
const moreButtonRef = ref<HTMLElement | null>(null)
const moreMenuRef = ref<HTMLElement | null>(null)
const moreMenuPos = ref({ top: 0, left: 0 })

const isYourWorkExpanded = ref(false)
const isYourWorkMenuOpen = ref(false)
const yourWorkButtonRef = ref<HTMLElement | null>(null)
const yourWorkMenuRef = ref<HTMLElement | null>(null)
const yourWorkMenuPos = ref({ top: 0, left: 0 })

const mainRef = ref<HTMLElement | null>(null)
const isMainScrolled = ref(false)

function handleMainScroll() {
  isMainScrolled.value = (mainRef.value?.scrollTop ?? 0) > 4
}

const isCreateMenuOpen = ref(false)
const activeCreateSubmenu = ref<'competition' | 'benchmark' | null>(null)
const createButtonRef = ref<HTMLElement | null>(null)
const mobileCreateButtonRef = ref<HTMLElement | null>(null)
const createMenuRef = ref<HTMLElement | null>(null)
const createMenuPos = ref({ top: 0, left: 0 })

const isAdmin = computed(() => currentUser.value?.role === 'admin')

const isDetailRoute = computed(
  () =>
    route.name === 'competition-detail' ||
    route.name === 'benchmark-detail' ||
    route.name === 'dataset-detail' ||
    route.name === 'model-detail' ||
    route.name === 'notebook-detail' ||
    route.name === 'team-detail' ||
    route.name === 'course-detail' ||
    route.name === 'course-lesson' ||
    route.name === 'user-profile' ||
    route.name === 'researcher-profile' ||
    route.name === 'docs' ||
    route.name === 'docs-page' ||
    route.name === 'docs-not-found'
)

function closeCreateMenu() {
  isCreateMenuOpen.value = false
  activeCreateSubmenu.value = null
}

function handleCreateClick(event: MouseEvent, fromDrawer = false) {
  if (!currentUser.value) {
    closeCreateMenu()
    if (fromDrawer) {
      closeMobileDrawer()
    }
    void router.push('/login')
    return
  }
  if (isCreateMenuOpen.value) {
    closeCreateMenu()
    return
  }
  closeMoreMenu()
  closeYourWorkMenu()
  const triggerEl = (event.currentTarget as HTMLElement | null) ?? createButtonRef.value
  const rect = triggerEl?.getBoundingClientRect()
  if (rect) {
    if (fromDrawer || expandedView.value) {
      createMenuPos.value = {
        top: Math.min(rect.bottom + 8, window.innerHeight - 340),
        left: rect.left,
      }
    } else {
      createMenuPos.value = {
        top: Math.max(16, Math.min(rect.top, window.innerHeight - 340)),
        left: rect.right + 12,
      }
    }
  }
  isCreateMenuOpen.value = true
}

function navigateFromCreate(path: string) {
  closeCreateMenu()
  closeMobileDrawer()
  void router.push(path)
}

function toggleMoreGroup() {
  isMoreExpanded.value = !isMoreExpanded.value
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SIDEBAR_MORE_STORAGE_KEY, String(isMoreExpanded.value))
  }
}

function toggleMoreMenu() {
  if (expandedView.value) {
    toggleMoreGroup()
    return
  }
  if (isMoreMenuOpen.value) {
    isMoreMenuOpen.value = false
    return
  }
  closeCreateMenu()
  closeYourWorkMenu()
  const rect = moreButtonRef.value?.getBoundingClientRect()
  if (rect) {
    moreMenuPos.value = {
      top: Math.max(16, Math.min(rect.top, window.innerHeight - 360)),
      left: rect.right + 12,
    }
  }
  isMoreMenuOpen.value = true
}

function closeMoreMenu() {
  isMoreMenuOpen.value = false
}

function toggleYourWorkGroup() {
  isYourWorkExpanded.value = !isYourWorkExpanded.value
}

function toggleYourWorkMenu() {
  if (expandedView.value) {
    toggleYourWorkGroup()
    return
  }
  if (isYourWorkMenuOpen.value) {
    isYourWorkMenuOpen.value = false
    return
  }
  closeCreateMenu()
  closeMoreMenu()
  const rect = yourWorkButtonRef.value?.getBoundingClientRect()
  if (rect) {
    yourWorkMenuPos.value = {
      top: Math.max(16, Math.min(rect.top, window.innerHeight - 240)),
      left: rect.right + 12,
    }
  }
  isYourWorkMenuOpen.value = true
}

function closeYourWorkMenu() {
  isYourWorkMenuOpen.value = false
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
    isYourWorkMenuOpen.value &&
    !yourWorkButtonRef.value?.contains(target) &&
    !yourWorkMenuRef.value?.contains(target)
  ) {
    closeYourWorkMenu()
  }
  if (
    isCreateMenuOpen.value &&
    !createButtonRef.value?.contains(target) &&
    !mobileCreateButtonRef.value?.contains(target) &&
    !createMenuRef.value?.contains(target)
  ) {
    closeCreateMenu()
  }
}

function onEscape(event: KeyboardEvent) {
  if (
    event.key === '/' &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    !isEditableTarget(event.target)
  ) {
    if (route.path !== '/search') {
      event.preventDefault()
      openSearchOverlay('')
    }
    return
  }
  if (event.key === 'Escape') {
    if (activeCreateSubmenu.value) {
      activeCreateSubmenu.value = null
      return
    }
    isSearchOverlayOpen.value = false
    closeMoreMenu()
    closeYourWorkMenu()
    closeCreateMenu()
    closeMobileDrawer()
  }
}

watch([() => route.name, lang], ([name]) => {
  updateDocumentTitle(name)
}, { immediate: true })

watch(() => route.path, (path) => {
  isSearchOverlayOpen.value = false
  closeMoreMenu()
  closeYourWorkMenu()
  closeCreateMenu()
  closeMobileDrawer()
  isMainScrolled.value = (mainRef.value?.scrollTop ?? 0) > 4
}, { immediate: true })

const primaryNavItems = computed<Array<{ label: string; path: string; icon: Component }>>(() => [
  { label: t('Home'), path: '/home', icon: Home },
  { label: t('Competitions'), path: '/competitions', icon: Flag },
  { label: t('Datasets'), path: '/datasets', icon: Folder },
  { label: t('Models'), path: '/models', icon: Box },
  { label: t('Notebooks'), path: '/notebooks', icon: BookOpen },
  { label: t('Courses'), path: '/courses', icon: GraduationCap },
  { label: t('Benchmarks'), path: '/benchmarks', icon: Trophy },
])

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

const moreNavItems = computed<Array<{ label: string; path: string; icon: Component }>>(() => [
  { label: t('Database'), path: '/database', icon: Database },
  { label: t('Analytics'), path: '/dashboard', icon: LineChart },
  { label: t('Map'), path: '/atlas', icon: Globe },
  { label: t('Rankings'), path: '/rankings', icon: Award },
  { label: t('Teams'), path: '/teams', icon: Users },
])

const aboutNavItems = computed<Array<{ label: string; path: string; icon: Component }>>(() => {
  const items: Array<{ label: string; path: string; icon: Component }> = [
    { label: t('About'), path: '/about', icon: Info },
  ]
  if (isAdmin.value) {
    items.push({ label: t('Admin Panel'), path: '/admin', icon: ShieldCheck })
  }
  return items
})

const yourWorkNavItems = computed<Array<{ label: string; path: string }>>(() => [
  { label: t('My Datasets'), path: '/datasets?mine=1' },
  { label: t('My Models'), path: '/models?mine=1' },
  { label: t('My Notebooks'), path: '/notebooks?mine=1' },
  { label: t('My Submissions'), path: '/profile' },
  { label: t('API Tokens'), path: '/settings/api-tokens' },
])

function isYourWorkItemActive(path: string): boolean {
  if (path.includes('?')) {
    return route.fullPath === path
  }
  return route.path === path || route.path.startsWith(`${path}/`)
}

const isMoreActive = computed(() =>
  moreNavItems.value.some((item) => route.path === item.path || route.path.startsWith(`${item.path}/`))
)

const isDocumentationActive = computed(
  () =>
    route.path === '/docs' ||
    (route.path.startsWith('/docs/') && !route.path.startsWith('/docs/api/reference'))
)

const isApiReferenceActive = computed(() => route.path === '/docs/api/reference')

watch(
  isMoreActive,
  (active) => {
    if (active && !isMoreExpanded.value) {
      isMoreExpanded.value = true
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SIDEBAR_MORE_STORAGE_KEY, 'true')
      }
    }
  },
  { immediate: true }
)
</script>

<template>
  <TooltipProvider>
    <div class="relative h-dvh w-full bg-page text-sqa-text-primary flex flex-col md:flex-row overflow-hidden font-sans antialiased">
      <!-- ── DESKTOP EXPANDABLE SIDEBAR (>= 768px) ───────────────────────── -->
      <div
        class="hidden md:flex h-full flex-col flex-shrink-0 relative transition-[width] duration-300 ease-[cubic-bezier(0.2,0,0,1)]"
        :class="isExpanded ? 'w-[256px]' : 'w-[72px]'"
      >
        <aside
          class="flex-1 min-h-0 w-full bg-sidebar border-r border-subtle flex flex-col z-30 select-none relative overflow-hidden"
        >
          <!-- Header / Brand Logo (fixed at top of aside, outside scroll) -->
          <div
            v-if="expandedView"
            class="relative pt-4 pb-2 px-3 flex items-center justify-center shrink-0"
          >
            <AppTooltip
              :content="t('Collapse sidebar')"
              side="bottom"
            >
              <button
                type="button"
                class="absolute top-3 right-3 z-20 w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/[0.06] text-sqa-text-secondary hover:text-sqa-text-primary transition-colors cursor-pointer border-0 bg-transparent"
                :aria-label="t('Collapse sidebar')"
                :aria-expanded="expandedView"
                @click="toggleSidebar"
              >
                <PanelLeftClose class="w-5 h-5" />
              </button>
            </AppTooltip>

            <RouterLink
              to="/home"
              class="group flex items-center justify-center no-underline"
              :aria-label="t('SiamQuantum Atlas')"
            >
              <img
                src="/SQAlogo.png"
                :alt="t('SiamQuantum Atlas')"
                class="h-[136px] w-[136px] object-contain transition-opacity duration-150 group-hover:opacity-90"
              />
            </RouterLink>
          </div>
          <div
            v-else
            class="h-16 flex items-center justify-center shrink-0"
          >
            <AppTooltip
              :content="t('Expand sidebar')"
              side="right"
            >
              <button
                type="button"
                class="w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/[0.06] text-sqa-text-secondary hover:text-sqa-text-primary transition-colors cursor-pointer border-0 bg-transparent"
                :aria-label="t('Expand sidebar')"
                :aria-expanded="expandedView"
                @click="toggleSidebar"
              >
                <PanelLeftOpen class="w-5 h-5" />
              </button>
            </AppTooltip>
          </div>

          <!-- + Create Button (fixed below header, outside scroll) -->
          <AppTooltip
            :content="t('Create')"
            side="right"
            :disabled="expandedView || isCreateMenuOpen"
          >
            <button
              ref="createButtonRef"
              type="button"
              :class="
                expandedView
                  ? 'mx-3 mt-1 mb-4 h-11 pl-1.5 pr-5 rounded-full bg-sqa-text-primary text-page font-medium text-[14px] flex items-center gap-3 hover:bg-white/90 transition-colors cursor-pointer border-0 w-fit shrink-0'
                  : 'w-11 h-11 mx-auto mt-1 mb-4 rounded-full bg-sqa-text-primary text-page flex items-center justify-center hover:bg-white/90 transition-colors cursor-pointer border-0 shrink-0'
              "
              aria-haspopup="menu"
              :aria-expanded="isCreateMenuOpen"
              :aria-label="t('Create')"
              @click="handleCreateClick($event, false)"
            >
              <span
                v-if="expandedView"
                class="w-8 h-8 rounded-full bg-black/10 flex items-center justify-center shrink-0"
              >
                <Plus stroke="var(--sqa-canvas)" class="w-4 h-4 [stroke:var(--sqa-canvas)]" />
              </span>
              <Plus v-else stroke="var(--sqa-canvas)" class="w-5 h-5 [stroke:var(--sqa-canvas)]" />
              <span v-if="expandedView" class="whitespace-nowrap select-none">{{ t('Create') }}</span>
            </button>
          </AppTooltip>

          <!-- Navigation Stack (independent scroll) -->
          <nav
            class="flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col gap-0.5 px-2 pb-4 no-scrollbar"
            :aria-label="t('Main navigation')"
          >
            <!-- Group 1: Main -->
            <AppTooltip
              v-for="item in primaryNavItems"
              :key="item.path"
              :content="!expandedView ? item.label : ''"
              side="right"
            >
              <RouterLink
                :to="item.path"
                class="flex items-center transition-colors no-underline shrink-0"
                :class="[
                  expandedView
                    ? 'h-10 mx-1 px-3 gap-4 rounded-full text-[14px]'
                    : 'w-10 h-10 mx-auto justify-center px-0 rounded-full',
                  isPrimaryNavActive(item.path)
                    ? 'bg-white/[0.08] text-sqa-text-primary font-medium'
                    : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary',
                ]"
              >
                <component :is="item.icon" class="w-5 h-5 shrink-0" />
                <span v-if="expandedView" class="truncate whitespace-nowrap">{{ item.label }}</span>
              </RouterLink>
            </AppTooltip>

            <hr class="my-3 mx-4 border-subtle" />

            <!-- Group 2: More (Expanded: inline collapsible; Collapsed: right-side flyout) -->
            <div ref="moreButtonRef" class="w-full shrink-0">
              <AppTooltip
                :content="t('More')"
                side="right"
                :disabled="expandedView || isMoreMenuOpen"
              >
                <button
                  type="button"
                  class="flex items-center transition-colors cursor-pointer border-0 bg-transparent focus:outline-none"
                  :class="[
                    expandedView
                      ? 'h-10 mx-1 px-3 gap-4 rounded-full text-[14px] w-[calc(100%-0.5rem)]'
                      : 'w-10 h-10 mx-auto justify-center px-0 rounded-full',
                    (expandedView ? isMoreActive && !isMoreExpanded : isMoreActive || isMoreMenuOpen)
                      ? 'bg-white/[0.08] text-sqa-text-primary font-medium'
                      : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary',
                  ]"
                  :aria-haspopup="!expandedView ? 'menu' : undefined"
                  :aria-expanded="expandedView ? isMoreExpanded : isMoreMenuOpen"
                  :aria-label="t('More')"
                  @click="toggleMoreMenu"
                >
                  <MoreHorizontal class="w-5 h-5 shrink-0" />
                  <span v-if="expandedView" class="truncate whitespace-nowrap">{{ t('More') }}</span>
                  <ChevronDown
                    v-if="expandedView"
                    class="ml-auto w-4 h-4 shrink-0 transition-transform duration-200"
                    :class="isMoreExpanded ? 'rotate-180' : ''"
                  />
                </button>
              </AppTooltip>

              <div
                v-if="expandedView && isMoreExpanded"
                class="mt-0.5 flex flex-col gap-0.5"
              >
                <RouterLink
                  v-for="item in moreNavItems"
                  :key="item.path"
                  :to="item.path"
                  class="pl-11 pr-3 h-9 rounded-full text-[13.5px] mx-1 flex items-center transition-colors no-underline"
                  :class="
                    route.path === item.path || route.path.startsWith(`${item.path}/`)
                      ? 'bg-white/[0.08] text-sqa-text-primary font-medium'
                      : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary'
                  "
                >
                  <span class="truncate whitespace-nowrap">{{ item.label }}</span>
                </RouterLink>
              </div>
            </div>

            <hr class="my-3 mx-4 border-subtle" />

            <!-- Group 3: About & Admin -->
            <AppTooltip
              v-for="item in aboutNavItems"
              :key="item.path"
              :content="!expandedView ? item.label : ''"
              side="right"
            >
              <RouterLink
                :to="item.path"
                class="flex items-center transition-colors no-underline shrink-0"
                :class="[
                  expandedView
                    ? 'h-10 mx-1 px-3 gap-4 rounded-full text-[14px]'
                    : 'w-10 h-10 mx-auto justify-center px-0 rounded-full',
                  route.path === item.path || route.path.startsWith(`${item.path}/`)
                    ? 'bg-white/[0.08] text-sqa-text-primary font-medium'
                    : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary',
                ]"
              >
                <component :is="item.icon" class="w-5 h-5 shrink-0" />
                <span v-if="expandedView" class="truncate whitespace-nowrap">{{ item.label }}</span>
              </RouterLink>
            </AppTooltip>

            <!-- Signed-in only: Your Work -->
            <template v-if="currentUser">
              <hr class="my-3 mx-4 border-subtle" />

              <div ref="yourWorkButtonRef" class="w-full shrink-0">
                <AppTooltip
                  :content="t('Your Work')"
                  side="right"
                  :disabled="expandedView || isYourWorkMenuOpen"
                >
                  <button
                    type="button"
                    class="flex items-center transition-colors cursor-pointer border-0 bg-transparent focus:outline-none"
                    :class="[
                      expandedView
                        ? 'h-10 mx-1 px-3 gap-4 rounded-full text-[14px] w-[calc(100%-0.5rem)]'
                        : 'w-10 h-10 mx-auto justify-center px-0 rounded-full',
                      !expandedView && isYourWorkMenuOpen
                        ? 'bg-white/[0.08] text-sqa-text-primary font-medium'
                        : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary',
                    ]"
                    :aria-haspopup="!expandedView ? 'menu' : undefined"
                    :aria-expanded="expandedView ? isYourWorkExpanded : isYourWorkMenuOpen"
                    :aria-label="t('Your Work')"
                    @click="toggleYourWorkMenu"
                  >
                    <Briefcase class="w-5 h-5 shrink-0" />
                    <span v-if="expandedView" class="truncate whitespace-nowrap">{{ t('Your Work') }}</span>
                    <ChevronDown
                      v-if="expandedView"
                      class="ml-auto w-4 h-4 shrink-0 transition-transform duration-200"
                      :class="isYourWorkExpanded ? 'rotate-180' : ''"
                    />
                  </button>
                </AppTooltip>

                <div
                  v-if="expandedView && isYourWorkExpanded"
                  class="mt-0.5 flex flex-col gap-0.5"
                >
                  <RouterLink
                    v-for="item in yourWorkNavItems"
                    :key="item.path"
                    :to="item.path"
                    class="pl-11 pr-3 h-9 rounded-full text-[13.5px] mx-1 flex items-center transition-colors no-underline"
                    :class="
                      isYourWorkItemActive(item.path)
                        ? 'bg-white/[0.08] text-sqa-text-primary font-medium'
                        : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary'
                    "
                  >
                    <span class="truncate whitespace-nowrap">{{ item.label }}</span>
                  </RouterLink>
                </div>
              </div>
            </template>
          </nav>

          <!-- Sidebar Footer: Documentation, API Reference & Legal -->
          <div class="border-t border-subtle px-2 py-3 shrink-0">
            <div v-if="expandedView" class="flex flex-col gap-0.5">
              <RouterLink
                to="/docs"
                class="h-10 mx-1 px-3 gap-4 rounded-full text-[14px] flex items-center transition-colors no-underline shrink-0 focus:outline-none"
                :class="
                  isDocumentationActive
                    ? 'bg-white/[0.08] text-sqa-text-primary font-medium'
                    : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary'
                "
              >
                <BookOpen class="w-5 h-5 shrink-0" />
                <span class="truncate whitespace-nowrap">{{ t('Documentation') }}</span>
              </RouterLink>
              <RouterLink
                to="/docs/api/reference"
                class="h-10 mx-1 px-3 gap-4 rounded-full text-[14px] flex items-center transition-colors no-underline shrink-0 focus:outline-none"
                :class="
                  isApiReferenceActive
                    ? 'bg-white/[0.08] text-sqa-text-primary font-medium'
                    : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary'
                "
              >
                <FileText class="w-5 h-5 shrink-0" />
                <span class="truncate whitespace-nowrap">{{ t('API Reference') }}</span>
              </RouterLink>
              <div class="mt-2 pt-2 px-3 border-t border-subtle flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-sqa-text-muted">
                <RouterLink to="/guidelines" class="hover:text-sqa-text-primary transition-colors no-underline text-sqa-text-muted">
                  {{ t('Community Guidelines') }}
                </RouterLink>
                <RouterLink to="/terms" class="hover:text-sqa-text-primary transition-colors no-underline text-sqa-text-muted">
                  {{ t('Terms') }}
                </RouterLink>
                <RouterLink to="/privacy" class="hover:text-sqa-text-primary transition-colors no-underline text-sqa-text-muted">
                  {{ t('Privacy') }}
                </RouterLink>
                <RouterLink to="/about" class="hover:text-sqa-text-primary transition-colors no-underline text-sqa-text-muted">
                  {{ t('About') }}
                </RouterLink>
                <span class="w-full text-[11px] text-sqa-text-muted/80 mt-0.5">© 2026 SiamQuantum Atlas</span>
              </div>
            </div>
            <AppTooltip
              v-else
              :content="t('Documentation')"
              side="right"
            >
              <RouterLink
                to="/docs"
                class="w-10 h-10 mx-auto rounded-full flex items-center justify-center transition-colors no-underline"
                :class="
                  isDocumentationActive
                    ? 'bg-white/[0.08] text-sqa-text-primary'
                    : 'text-sqa-text-muted hover:bg-white/[0.05] hover:text-sqa-text-primary'
                "
                :aria-label="t('Documentation')"
              >
                <BookOpen class="w-5 h-5 shrink-0" />
              </RouterLink>
            </AppTooltip>
          </div>
        </aside>
      </div>

      <!-- ── MOBILE SLIDE-OVER SIDEBAR DRAWER (< 768px) ───────────────────── -->
      <Teleport to="body">
        <Transition
          enter-active-class="transition-opacity duration-200 ease-out"
          enter-from-class="opacity-0"
          enter-to-class="opacity-100"
          leave-active-class="transition-opacity duration-150 ease-in"
          leave-from-class="opacity-100"
          leave-to-class="opacity-0"
        >
          <div
            v-if="isMobileDrawerOpen"
            class="fixed inset-0 z-40 bg-black/60 md:hidden"
            aria-hidden="true"
            @click="closeMobileDrawer"
          />
        </Transition>

        <Transition
          enter-active-class="transition-transform duration-200 ease-out"
          enter-from-class="-translate-x-full"
          enter-to-class="translate-x-0"
          leave-active-class="transition-transform duration-150 ease-in"
          leave-from-class="translate-x-0"
          leave-to-class="-translate-x-full"
        >
          <aside
            v-if="isMobileDrawerOpen"
            class="fixed inset-y-0 left-0 z-50 flex w-[256px] flex-col bg-sidebar border-r border-subtle select-none md:hidden"
            role="dialog"
            aria-modal="true"
            :aria-label="t('Mobile navigation')"
          >
            <div class="relative pt-4 pb-2 px-3 flex items-center justify-center shrink-0">
              <RouterLink
                to="/home"
                class="flex items-center justify-center no-underline"
                :aria-label="t('SiamQuantum Atlas')"
                @click="closeMobileDrawer"
              >
                <img
                  src="/SQAlogo.png"
                  :alt="t('SiamQuantum Atlas')"
                  class="h-[112px] w-[112px] object-contain"
                />
              </RouterLink>
              <button
                type="button"
                class="absolute top-3 right-3 w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/[0.06] text-sqa-text-secondary hover:text-sqa-text-primary transition-colors cursor-pointer border-0 bg-transparent"
                :aria-label="t('Close navigation menu')"
                @click="closeMobileDrawer"
              >
                <X class="w-5 h-5" />
              </button>
            </div>

            <!-- + Create Button -->
            <button
              ref="mobileCreateButtonRef"
              type="button"
              class="mx-3 mt-1 mb-4 h-11 pl-1.5 pr-5 rounded-full bg-sqa-text-primary text-page font-medium text-[14px] flex items-center gap-3 hover:bg-white/90 transition-colors cursor-pointer border-0 w-fit shrink-0"
              aria-haspopup="menu"
              :aria-expanded="isCreateMenuOpen"
              :aria-label="t('Create')"
              @click="handleCreateClick($event, true)"
            >
              <span class="w-8 h-8 rounded-full bg-black/10 flex items-center justify-center shrink-0">
                <Plus stroke="var(--sqa-canvas)" class="w-4 h-4 [stroke:var(--sqa-canvas)]" />
              </span>
              <span class="whitespace-nowrap select-none">{{ t('Create') }}</span>
            </button>

            <!-- Drawer Navigation -->
            <nav
              class="flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col gap-0.5 px-2 pb-4 no-scrollbar"
              :aria-label="t('Mobile main navigation')"
            >
              <RouterLink
                v-for="item in primaryNavItems"
                :key="`mobile-${item.path}`"
                :to="item.path"
                class="h-10 mx-1 px-3 gap-4 rounded-full text-[14px] flex items-center transition-colors no-underline shrink-0"
                :class="
                  isPrimaryNavActive(item.path)
                    ? 'bg-white/[0.08] text-sqa-text-primary font-medium'
                    : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary'
                "
                @click="closeMobileDrawer"
              >
                <component :is="item.icon" class="w-5 h-5 shrink-0" />
                <span class="truncate whitespace-nowrap">{{ item.label }}</span>
              </RouterLink>

              <hr class="my-3 mx-4 border-subtle" />

              <button
                type="button"
                class="h-10 mx-1 px-3 gap-4 rounded-full text-[14px] flex items-center transition-colors cursor-pointer border-0 bg-transparent w-[calc(100%-0.5rem)]"
                :class="
                  isMoreActive && !isMoreExpanded
                    ? 'bg-white/[0.08] text-sqa-text-primary font-medium'
                    : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary'
                "
                :aria-expanded="isMoreExpanded"
                :aria-label="t('More')"
                @click="toggleMoreGroup"
              >
                <MoreHorizontal class="w-5 h-5 shrink-0" />
                <span class="truncate whitespace-nowrap">{{ t('More') }}</span>
                <ChevronDown
                  class="ml-auto w-4 h-4 shrink-0 transition-transform duration-200"
                  :class="isMoreExpanded ? 'rotate-180' : ''"
                />
              </button>

              <div v-if="isMoreExpanded" class="mt-0.5 flex flex-col gap-0.5">
                <RouterLink
                  v-for="item in moreNavItems"
                  :key="`mobile-more-${item.path}`"
                  :to="item.path"
                  class="pl-11 pr-3 h-9 rounded-full text-[13.5px] mx-1 flex items-center transition-colors no-underline"
                  :class="
                    route.path === item.path || route.path.startsWith(`${item.path}/`)
                      ? 'bg-white/[0.08] text-sqa-text-primary font-medium'
                      : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary'
                  "
                  @click="closeMobileDrawer"
                >
                  <span class="truncate whitespace-nowrap">{{ item.label }}</span>
                </RouterLink>
              </div>

              <hr class="my-3 mx-4 border-subtle" />

              <RouterLink
                v-for="item in aboutNavItems"
                :key="`mobile-about-${item.path}`"
                :to="item.path"
                class="h-10 mx-1 px-3 gap-4 rounded-full text-[14px] flex items-center transition-colors no-underline shrink-0"
                :class="
                  route.path === item.path || route.path.startsWith(`${item.path}/`)
                    ? 'bg-white/[0.08] text-sqa-text-primary font-medium'
                    : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary'
                "
                @click="closeMobileDrawer"
              >
                <component :is="item.icon" class="w-5 h-5 shrink-0" />
                <span class="truncate whitespace-nowrap">{{ item.label }}</span>
              </RouterLink>

              <template v-if="currentUser">
                <hr class="my-3 mx-4 border-subtle" />

                <button
                  type="button"
                  class="h-10 mx-1 px-3 gap-4 rounded-full text-[14px] flex items-center transition-colors cursor-pointer border-0 bg-transparent w-[calc(100%-0.5rem)] text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary"
                  :aria-expanded="isYourWorkExpanded"
                  :aria-label="t('Your Work')"
                  @click="toggleYourWorkGroup"
                >
                  <Briefcase class="w-5 h-5 shrink-0" />
                  <span class="truncate whitespace-nowrap">{{ t('Your Work') }}</span>
                  <ChevronDown
                    class="ml-auto w-4 h-4 shrink-0 transition-transform duration-200"
                    :class="isYourWorkExpanded ? 'rotate-180' : ''"
                  />
                </button>

                <div v-if="isYourWorkExpanded" class="mt-0.5 flex flex-col gap-0.5">
                  <RouterLink
                    v-for="item in yourWorkNavItems"
                    :key="`mobile-work-${item.path}`"
                    :to="item.path"
                    class="pl-11 pr-3 h-9 rounded-full text-[13.5px] mx-1 flex items-center transition-colors no-underline"
                    :class="
                      isYourWorkItemActive(item.path)
                        ? 'bg-white/[0.08] text-sqa-text-primary font-medium'
                        : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary'
                    "
                    @click="closeMobileDrawer"
                  >
                    <span class="truncate whitespace-nowrap">{{ item.label }}</span>
                  </RouterLink>
                </div>
              </template>
            </nav>

            <!-- Mobile Drawer Footer: Documentation, API Reference & Legal -->
            <div class="border-t border-subtle px-2 py-3 shrink-0 flex flex-col gap-0.5">
              <RouterLink
                to="/docs"
                class="h-10 mx-1 px-3 gap-4 rounded-full text-[14px] flex items-center transition-colors no-underline shrink-0 focus:outline-none"
                :class="
                  isDocumentationActive
                    ? 'bg-white/[0.08] text-sqa-text-primary font-medium'
                    : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary'
                "
                @click="closeMobileDrawer"
              >
                <BookOpen class="w-5 h-5 shrink-0" />
                <span class="truncate whitespace-nowrap">{{ t('Documentation') }}</span>
              </RouterLink>
              <RouterLink
                to="/docs/api/reference"
                class="h-10 mx-1 px-3 gap-4 rounded-full text-[14px] flex items-center transition-colors no-underline shrink-0 focus:outline-none"
                :class="
                  isApiReferenceActive
                    ? 'bg-white/[0.08] text-sqa-text-primary font-medium'
                    : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary'
                "
                @click="closeMobileDrawer"
              >
                <FileText class="w-5 h-5 shrink-0" />
                <span class="truncate whitespace-nowrap">{{ t('API Reference') }}</span>
              </RouterLink>
              <div class="mt-2 pt-2 px-3 border-t border-subtle flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-sqa-text-muted">
                <RouterLink to="/guidelines" class="hover:text-sqa-text-primary transition-colors no-underline text-sqa-text-muted" @click="closeMobileDrawer">
                  {{ t('Community Guidelines') }}
                </RouterLink>
                <RouterLink to="/terms" class="hover:text-sqa-text-primary transition-colors no-underline text-sqa-text-muted" @click="closeMobileDrawer">
                  {{ t('Terms') }}
                </RouterLink>
                <RouterLink to="/privacy" class="hover:text-sqa-text-primary transition-colors no-underline text-sqa-text-muted" @click="closeMobileDrawer">
                  {{ t('Privacy') }}
                </RouterLink>
                <RouterLink to="/about" class="hover:text-sqa-text-primary transition-colors no-underline text-sqa-text-muted" @click="closeMobileDrawer">
                  {{ t('About') }}
                </RouterLink>
                <span class="w-full text-[11px] text-sqa-text-muted/80 mt-0.5">© 2026 SiamQuantum Atlas</span>
              </div>
            </div>
          </aside>
        </Transition>
      </Teleport>

      <!-- ── MAIN VIEWPORT ────────────────────────────────────────────────── -->
      <div class="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
        <TopNavbar
          :is-signed-in="Boolean(currentUser)"
          :is-admin="isAdmin"
          :profile-name="profileName"
          :profile-role="profileRole"
          :profile-avatar="profileAvatar"
          :is-drawer-open="isMobileDrawerOpen"
          :is-scrolled="isMainScrolled"
          @open-profile="handleOpenProfile"
          @open-drawer="openMobileDrawer"
          @open-search="openSearchOverlay()"
          @click="handleTopNavbarSearchTrigger"
          @focusin="handleTopNavbarSearchTrigger"
        />
        <main
          ref="mainRef"
          @scroll="handleMainScroll"
          class="flex-1 min-h-0 min-w-0 mx-0 bg-page overflow-hidden flex flex-col [scrollbar-gutter:stable]"
          :class="[
            route.path === '/atlas' || route.path === '/map' || route.path === '/network'
              ? 'p-0 overflow-hidden'
              : isDetailRoute || route.path === '/search'
                ? 'overflow-y-auto p-0'
                : 'overflow-y-auto pt-5 pb-6'
          ]"
        >
          <router-view />
        </main>
      </div>

      <!-- ── SIDEBAR "CREATE" POPOVER ──────────────────────────────────── -->
      <Teleport to="body">
        <div
          v-if="isCreateMenuOpen"
          ref="createMenuRef"
          class="fixed z-[1250] w-56 rounded-sqa-md border border-subtle bg-surface-elevated p-1.5 shadow-overlay"
          :style="{ top: `${createMenuPos.top}px`, left: `${createMenuPos.left}px` }"
          role="menu"
          :aria-label="t('Create')"
        >
          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-3 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
            @mouseenter="activeCreateSubmenu = null"
            @click="navigateFromCreate('/notebooks?create=1')"
          >
            <BookOpen class="w-4 h-4 shrink-0" />
            <span class="truncate">{{ t('Notebook') }}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-3 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
            @mouseenter="activeCreateSubmenu = null"
            @click="navigateFromCreate('/datasets?create=1')"
          >
            <Folder class="w-4 h-4 shrink-0" />
            <span class="truncate">{{ t('Dataset') }}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-3 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
            @mouseenter="activeCreateSubmenu = null"
            @click="navigateFromCreate('/models')"
          >
            <Box class="w-4 h-4 shrink-0" />
            <span class="truncate">{{ t('Model') }}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-3 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
            @mouseenter="activeCreateSubmenu = null"
            @click="navigateFromCreate('/teams')"
          >
            <Users class="w-4 h-4 shrink-0" />
            <span class="truncate">{{ t('Team') }}</span>
          </button>

          <button
            v-if="isAdmin"
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-3 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
            @mouseenter="activeCreateSubmenu = null"
            @click="navigateFromCreate('/courses')"
          >
            <GraduationCap class="w-4 h-4 shrink-0" />
            <span class="truncate">{{ t('Course') }}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-3 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
            @mouseenter="activeCreateSubmenu = null"
            @click="navigateFromCreate('/submit-data')"
          >
            <Upload class="w-4 h-4 shrink-0" />
            <span class="truncate">{{ t('Import Research Data') }}</span>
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
              class="flex w-full items-center justify-between gap-2 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium transition-colors cursor-pointer border-0"
              :class="activeCreateSubmenu === 'competition' ? 'bg-sqa-surface-hover text-sqa-text-primary' : 'bg-transparent text-sqa-text-secondary hover:bg-sqa-surface-hover hover:text-sqa-text-primary'"
              @click="activeCreateSubmenu = activeCreateSubmenu === 'competition' ? null : 'competition'"
            >
              <span class="flex items-center gap-3 min-w-0">
                <Flag class="w-4 h-4 shrink-0" />
                <span class="truncate">{{ t('Competition') }}</span>
              </span>
              <ChevronRight class="w-4 h-4 shrink-0 text-white" />
            </button>

            <div
              v-if="activeCreateSubmenu === 'competition'"
              class="absolute left-full top-0 z-[1260] pl-1.5"
            >
              <div
                class="w-52 rounded-sqa-md border border-subtle bg-surface-elevated p-1.5 shadow-overlay"
                role="menu"
                :aria-label="t('Competition options')"
              >
                <button
                  v-if="isAdmin"
                  type="button"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
                  @click="navigateFromCreate('/competitions?create=1')"
                >
                  <span class="truncate">{{ t('New competition') }}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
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
              class="flex w-full items-center justify-between gap-2 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium transition-colors cursor-pointer border-0"
              :class="activeCreateSubmenu === 'benchmark' ? 'bg-sqa-surface-hover text-sqa-text-primary' : 'bg-transparent text-sqa-text-secondary hover:bg-sqa-surface-hover hover:text-sqa-text-primary'"
              @click="activeCreateSubmenu = activeCreateSubmenu === 'benchmark' ? null : 'benchmark'"
            >
              <span class="flex items-center gap-3 min-w-0">
                <Trophy class="w-4 h-4 shrink-0" />
                <span class="truncate">{{ t('Benchmark') }}</span>
              </span>
              <ChevronRight class="w-4 h-4 shrink-0 text-white" />
            </button>

            <div
              v-if="activeCreateSubmenu === 'benchmark'"
              class="absolute left-full top-0 z-[1260] pl-1.5"
            >
              <div
                class="w-52 rounded-sqa-md border border-subtle bg-surface-elevated p-1.5 shadow-overlay"
                role="menu"
                :aria-label="t('Benchmark options')"
              >
                <button
                  type="button"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
                  @click="navigateFromCreate('/benchmarks')"
                >
                  <span class="truncate">{{ t('Submit to a benchmark') }}</span>
                </button>
                <button
                  v-if="isAdmin"
                  type="button"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-sqa-sm px-3 py-2 text-left text-[14px] font-medium text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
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
          class="fixed z-[1200] w-56 rounded-sqa-md border border-subtle bg-surface-elevated p-1.5 shadow-overlay"
          :style="{ top: `${moreMenuPos.top}px`, left: `${moreMenuPos.left}px` }"
          role="menu"
          :aria-label="t('More destinations')"
        >
          <RouterLink
            v-for="item in moreNavItems"
            :key="item.path"
            :to="item.path"
            role="menuitem"
            class="flex items-center gap-3 rounded-full px-3 py-2 text-[14px] font-medium transition-colors no-underline"
            :class="
              route.path === item.path || route.path.startsWith(`${item.path}/`)
                ? 'bg-white/[0.08] text-sqa-text-primary'
                : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary'
            "
            @click="closeMoreMenu"
          >
            <component
              :is="item.icon"
              class="w-4 h-4 shrink-0"
            />
            <span class="truncate">{{ item.label }}</span>
          </RouterLink>
        </div>
      </Teleport>

      <!-- ── SIDEBAR "YOUR WORK" POPOVER ───────────────────────────────── -->
      <Teleport to="body">
        <div
          v-if="isYourWorkMenuOpen && currentUser"
          ref="yourWorkMenuRef"
          class="fixed z-[1200] w-56 rounded-sqa-md border border-subtle bg-surface-elevated p-1.5 shadow-overlay"
          :style="{ top: `${yourWorkMenuPos.top}px`, left: `${yourWorkMenuPos.left}px` }"
          role="menu"
          :aria-label="t('Your Work')"
        >
          <RouterLink
            v-for="item in yourWorkNavItems"
            :key="item.path"
            :to="item.path"
            role="menuitem"
            class="flex items-center rounded-full px-3 py-2 text-[14px] font-medium transition-colors no-underline"
            :class="
              isYourWorkItemActive(item.path)
                ? 'bg-white/[0.08] text-sqa-text-primary'
                : 'text-sqa-text-secondary hover:bg-white/[0.05] hover:text-sqa-text-primary'
            "
            @click="closeYourWorkMenu"
          >
            <span class="truncate">{{ item.label }}</span>
          </RouterLink>
        </div>
      </Teleport>

      <SearchOverlay
        v-if="route.path !== '/search'"
        :open="isSearchOverlayOpen"
        :initial-query="searchOverlayInitialQuery"
        @close="isSearchOverlayOpen = false"
      />
    </div>
  </TooltipProvider>
</template>

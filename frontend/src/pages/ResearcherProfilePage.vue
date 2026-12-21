<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  Award,
  Briefcase,
  Building2,
  Calendar,
  ExternalLink,
  KeyRound,
  Mail,
  MoreHorizontal,
  Pencil,
  Settings,
  UserCheck,
  UserPlus,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useFollowResearcherMutation,
  useResearcherProfileQuery,
  useUnfollowResearcherMutation,
} from '@/api/queries'
import ResearcherWorkSections from '@/components/ResearcherWorkSections.vue'
import Alert from '@/components/ui/Alert.vue'
import AppTooltip from '@/components/ui/AppTooltip.vue'
import Button from '@/components/ui/Button.vue'
import EntityLink from '@/components/ui/EntityLink.vue'
import type { EntityLinkKind, EntityLinkRef } from '@/components/ui/index'
import HexBadge, { type HexBadgeVariant } from '@/components/ui/HexBadge.vue'
import MarkdownRenderer from '@/components/ui/MarkdownRenderer.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { t } from '@/composables/useLocale'
import { formatDate } from '@/lib/format'
import { getProfileBannerTheme, getProfileCoverImage } from '@/lib/profileBanner'

type ProfileTabId =
  | 'about'
  | 'datasets'
  | 'models'
  | 'notebooks'
  | 'competitions'
  | 'courses'
  | 'teams'

const route = useRoute()
const router = useRouter()

const handleOrId = computed(() => String(route.params.handle || route.params.id || '').trim())
const { data, isPending, isError, error } = useResearcherProfileQuery(handleOrId)
const { data: authUser } = useAuthUserQuery()

const followMutation = useFollowResearcherMutation()
const unfollowMutation = useUnfollowResearcherMutation()

const activeTab = ref<ProfileTabId>('about')
const mobileMenuOpen = ref(false)

watch(handleOrId, () => {
  activeTab.value = 'about'
  mobileMenuOpen.value = false
})

const profileId = computed(() => data.value?.id ?? data.value?.researcher.id ?? '')
const profileHandle = computed(() => data.value?.handle ?? data.value?.researcher.handle ?? null)
const displayName = computed(
  () => data.value?.display_name ?? data.value?.researcher.display_name ?? ''
)
const avatarUrl = computed(() => data.value?.avatar_url ?? data.value?.researcher.avatar_url ?? null)
const bannerTheme = computed(() => getProfileBannerTheme(data.value?.banner_variant))
const bannerCoverImage = computed(() => getProfileCoverImage(data.value?.banner_variant))
const organization = computed(
  () => data.value?.organization ?? data.value?.researcher.organization ?? null
)
const focus = computed(() => data.value?.focus ?? data.value?.researcher.focus ?? null)
const bio = computed(() => data.value?.bio ?? null)
const joinedAt = computed(() => data.value?.joined_at ?? data.value?.researcher.created_at ?? '')
function localizeLastSeen(value: string | null | undefined): string {
  switch ((value ?? '').trim()) {
    case 'today':
      return t('today')
    case 'yesterday':
      return t('yesterday')
    case 'this week':
      return t('this week')
    case 'this month':
      return t('this month')
    case 'a while ago':
      return t('a while ago')
    case 'recently':
      return t('recently')
    default:
      return value?.trim() || t('a while ago')
  }
}

const lastSeenBucket = computed(() => localizeLastSeen(data.value?.last_seen_bucket))
const isMe = computed(() => Boolean(data.value?.is_me))
const isFollowing = computed(() => Boolean(data.value?.is_following))
const followersCount = computed(() => data.value?.followers_count ?? 0)
const followingCount = computed(() => data.value?.following_count ?? 0)

const safeWebsiteUrl = computed(() => {
  const raw = data.value?.website_url?.trim()
  if (!raw) return null
  return /^https?:\/\//i.test(raw) ? raw : null
})

watch(
  [() => route.name, profileHandle],
  ([routeName, handle]) => {
    if (routeName === 'researcher-profile' && handle) {
      router.replace('/u/' + encodeURIComponent(handle))
    }
  },
  { immediate: true }
)

const initials = computed(() => {
  const parts = displayName.value.trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return (displayName.value.slice(0, 2) || 'R').toUpperCase()
})

const joinedAgo = computed(() => {
  if (!joinedAt.value) return t('recently')
  const ts = Date.parse(joinedAt.value)
  if (Number.isNaN(ts)) return t('recently')
  const diffDays = Math.max(0, Math.floor((Date.now() - ts) / 86_400_000))
  if (diffDays === 0) return t('today')
  if (diffDays === 1) return t('yesterday')
  if (diffDays < 30) return t('{n} days ago', { n: diffDays })
  const months = Math.floor(diffDays / 30)
  if (months < 12) return months === 1 ? t('1 month ago') : t('{n} months ago', { n: months })
  const years = Math.floor(diffDays / 365)
  return years === 1 ? t('1 year ago') : t('{n} years ago', { n: years })
})

const counts = computed(() => ({
  datasets: data.value?.counts?.datasets ?? data.value?.datasets.length ?? 0,
  models: data.value?.counts?.models ?? data.value?.models?.length ?? 0,
  notebooks: data.value?.counts?.notebooks ?? data.value?.notebooks?.length ?? 0,
  competitions: data.value?.counts?.competitions ?? data.value?.competitions?.length ?? 0,
  courses: data.value?.counts?.courses ?? data.value?.courses?.length ?? 0,
  teams: data.value?.counts?.teams ?? data.value?.teams?.length ?? 0,
}))

interface TabDef {
  id: ProfileTabId
  label: string
  count?: number
}

const visibleTabs = computed<TabDef[]>(() => {
  const workTabs: TabDef[] = [
    { id: 'datasets', label: t('Datasets'), count: counts.value.datasets },
    { id: 'models', label: t('Models'), count: counts.value.models },
    { id: 'notebooks', label: t('Notebooks'), count: counts.value.notebooks },
    { id: 'competitions', label: t('Competitions'), count: counts.value.competitions },
    { id: 'courses', label: t('Courses'), count: counts.value.courses },
    { id: 'teams', label: t('Teams'), count: counts.value.teams },
  ]
  const filtered = isMe.value ? workTabs : workTabs.filter((tab) => (tab.count ?? 0) > 0)
  return [{ id: 'about', label: t('About') }, ...filtered]
})

watch(visibleTabs, (tabs) => {
  if (!tabs.some((tab) => tab.id === activeTab.value)) {
    activeTab.value = 'about'
  }
})

function medalVariant(tier: string): HexBadgeVariant {
  const lower = tier.toLowerCase()
  if (lower === 'gold') return 'amber'
  if (lower === 'silver') return 'siam'
  return 'bronze'
}

interface RecentActivityItem {
  key: string
  kind: EntityLinkKind
  entity: EntityLinkRef
  timestamp: string
  meta: string
}

const recentActivity = computed<RecentActivityItem[]>(() => {
  const profile = data.value
  if (!profile) return []
  const owner = { id: profileId.value, handle: profileHandle.value }
  const items: RecentActivityItem[] = []

  for (const d of profile.datasets ?? []) {
    items.push({
      key: `dataset-${d.id}`,
      kind: 'dataset',
      entity: { ...d, owner },
      timestamp: d.created_at,
      meta: d.domain,
    })
  }
  for (const m of profile.models ?? []) {
    items.push({
      key: `model-${m.id}`,
      kind: 'model',
      entity: { ...m, owner },
      timestamp: m.created_at,
      meta: m.framework,
    })
  }
  for (const n of profile.notebooks ?? []) {
    items.push({
      key: `notebook-${n.id}`,
      kind: 'notebook',
      entity: { ...n, owner },
      timestamp: n.updated_at || n.created_at,
      meta: n.language,
    })
  }
  for (const c of profile.competitions ?? []) {
    items.push({
      key: `competition-${c.id}`,
      kind: 'competition',
      entity: c,
      timestamp: c.joined_at,
      meta: c.status,
    })
  }
  for (const c of profile.courses ?? []) {
    items.push({
      key: `course-${c.id}`,
      kind: 'course',
      entity: c,
      timestamp: c.created_at,
      meta: c.level,
    })
  }
  for (const tm of profile.teams ?? []) {
    items.push({
      key: `team-${tm.id}`,
      kind: 'team',
      entity: tm,
      timestamp: tm.joined_at,
      meta: tm.role,
    })
  }

  return items
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, 5)
})

const isFollowPending = computed(
  () => followMutation.isPending.value || unfollowMutation.isPending.value
)

function handleToggleFollow() {
  if (!profileId.value) return
  if (!authUser.value) {
    router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  if (isFollowing.value) {
    unfollowMutation.mutate(profileId.value)
  } else {
    followMutation.mutate(profileId.value)
  }
}

function handleContact() {
  if (!safeWebsiteUrl.value) return
  window.open(safeWebsiteUrl.value, '_blank', 'noopener,noreferrer')
}

async function scrollToBadges() {
  mobileMenuOpen.value = false
  if (activeTab.value !== 'about') {
    activeTab.value = 'about'
    await nextTick()
  }
  const el = document.getElementById('badges')
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function switchToWork() {
  mobileMenuOpen.value = false
  activeTab.value = 'datasets'
}
</script>

<template>
  <div class="min-h-full">
    <div v-if="isPending" class="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10 py-6 space-y-4">
      <Skeleton variant="card" />
      <Skeleton variant="card" />
    </div>

    <div
      v-else-if="isError || !data"
      class="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10 py-6"
    >
      <Alert variant="danger" :title="t('Researcher not found')">
        {{ error instanceof Error ? error.message : t('Profile unavailable') }}
      </Alert>
    </div>

    <template v-else>
      <div class="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10 pt-6 pb-6">
        <div v-if="isMe" class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <Button
            variant="primary"
            size="md"
            class="min-w-0 max-w-full"
            @click="router.push('/settings/profile')"
          >
            <Pencil class="h-4 w-4 shrink-0" />
            <span class="min-w-0 break-words">{{ t('Edit your public profile') }}</span>
          </Button>

          <div class="hidden min-w-0 sm:flex sm:flex-wrap items-center gap-x-5 gap-y-1 text-sm font-medium text-sqa-text-secondary">
            <RouterLink
              to="/settings/profile"
              class="inline-flex min-h-10 items-center gap-1.5 hover:text-white transition-colors"
            >
              <Settings class="h-4 w-4" />
              <span>{{ t('Settings') }}</span>
            </RouterLink>
            <RouterLink
              to="/settings/api-tokens"
              class="inline-flex min-h-10 items-center gap-1.5 hover:text-white transition-colors"
            >
              <KeyRound class="h-4 w-4" />
              <span>{{ t('API Tokens') }}</span>
            </RouterLink>
            <button
              type="button"
              class="inline-flex min-h-10 items-center gap-1.5 bg-transparent border-0 p-0 text-sm font-medium text-sqa-text-secondary hover:text-white transition-colors cursor-pointer"
              @click="switchToWork"
            >
              <Briefcase class="h-4 w-4" />
              <span>{{ t('Your Work') }}</span>
            </button>
            <button
              type="button"
              class="inline-flex min-h-10 items-center gap-1.5 bg-transparent border-0 p-0 text-sm font-medium text-sqa-text-secondary hover:text-white transition-colors cursor-pointer"
              @click="scrollToBadges"
            >
              <Award class="h-4 w-4" />
              <span>{{ t('Progression') }}</span>
            </button>
          </div>

          <div class="relative sm:hidden">
            <Button
              variant="ghost"
              size="icon"
              :aria-label="t('Profile actions')"
              @click="mobileMenuOpen = !mobileMenuOpen"
            >
              <MoreHorizontal class="h-5 w-5" />
            </Button>
            <div
              v-if="mobileMenuOpen"
              class="absolute right-0 mt-2 w-48 rounded-xl border border-subtle bg-surface-elevated p-1.5 shadow-lg z-30"
            >
              <RouterLink
                to="/settings/profile"
                class="flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm text-primary hover:bg-surface-hover"
                @click="mobileMenuOpen = false"
              >
                <Settings class="h-4 w-4" />
                <span>{{ t('Settings') }}</span>
              </RouterLink>
              <RouterLink
                to="/settings/api-tokens"
                class="flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm text-primary hover:bg-surface-hover"
                @click="mobileMenuOpen = false"
              >
                <KeyRound class="h-4 w-4" />
                <span>{{ t('API Tokens') }}</span>
              </RouterLink>
              <button
                type="button"
                class="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-primary hover:bg-surface-hover bg-transparent border-0 text-left cursor-pointer"
                @click="switchToWork"
              >
                <Briefcase class="h-4 w-4" />
                <span>{{ t('Your Work') }}</span>
              </button>
              <button
                type="button"
                class="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-primary hover:bg-surface-hover bg-transparent border-0 text-left cursor-pointer"
                @click="scrollToBadges"
              >
                <Award class="h-4 w-4" />
                <span>{{ t('Progression') }}</span>
              </button>
            </div>
          </div>
        </div>

        <section
          class="relative rounded-2xl border border-subtle overflow-hidden min-h-[180px] sm:min-h-[220px]"
          :style="bannerTheme.style"
        >
          <div
            v-if="bannerCoverImage"
            aria-hidden="true"
            class="pointer-events-none select-none absolute inset-y-0 right-0 w-full sm:w-[46%] overflow-hidden [mask-image:linear-gradient(to_right,transparent_0%,rgba(0,0,0,0.45)_45%,black_90%)] [-webkit-mask-image:linear-gradient(to_right,transparent_0%,rgba(0,0,0,0.45)_45%,black_90%)]"
          >
            <img
              :src="bannerCoverImage"
              alt=""
              class="h-full w-full object-cover opacity-45"
            />
          </div>

          <div
            class="relative px-5 py-6 sm:px-10 sm:py-10 flex flex-col sm:flex-row items-start sm:items-center gap-5 sm:gap-12"
          >
            <div
              class="w-20 h-20 sm:w-[150px] sm:h-[150px] rounded-full ring-4 ring-white/15 p-1 bg-surface-card shrink-0 overflow-hidden"
            >
              <img
                v-if="avatarUrl"
                :src="avatarUrl"
                :alt="displayName"
                class="h-full w-full rounded-full object-cover"
              />
              <div
                v-else
                class="h-full w-full rounded-full bg-surface-hover flex items-center justify-center text-2xl sm:text-4xl font-semibold text-primary"
              >
                {{ initials }}
              </div>
            </div>

            <div class="min-w-0 max-w-full space-y-2">
              <p v-if="profileHandle" class="text-[14px] text-sqa-text-secondary m-0 break-all">
                @{{ profileHandle }}
              </p>
              <h1 class="text-[28px] sm:text-[36px] font-semibold tracking-tight text-white leading-tight m-0 break-words">
                {{ displayName }}
              </h1>
              <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-sqa-text-secondary pt-1">
                <span class="inline-flex min-w-0 items-center gap-1.5">
                  <Calendar class="h-3.5 w-3.5 shrink-0 text-sqa-text-muted" />
                  <span class="min-w-0 break-words">{{ t('Joined {joined} · last seen {lastSeen}', { joined: joinedAgo, lastSeen: lastSeenBucket }) }}</span>
                </span>
                <span v-if="organization || focus" class="inline-flex min-w-0 items-center gap-1.5">
                  <Building2 class="h-3.5 w-3.5 shrink-0 text-sqa-text-muted" />
                  <span class="min-w-0 break-words">{{ [organization, focus].filter(Boolean).join(' · ') }}</span>
                </span>
                <AppTooltip v-if="safeWebsiteUrl" :content="safeWebsiteUrl">
                  <a
                    :href="safeWebsiteUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex h-10 w-10 items-center justify-center rounded-full text-sqa-text-secondary hover:text-white transition-colors"
                    :aria-label="t('Website')"
                  >
                    <ExternalLink class="h-4 w-4" />
                  </a>
                </AppTooltip>
              </div>
            </div>
          </div>
        </section>
      </div>

      <nav class="sticky top-0 z-20 w-full bg-page border-b border-white/[0.10]">
        <div class="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10">
          <div role="tablist" :aria-label="t('Profile sections')" class="flex items-center gap-4 overflow-x-auto no-scrollbar sm:gap-7">
            <button
              v-for="tab in visibleTabs"
              :key="tab.id"
              type="button"
              role="tab"
              :aria-selected="activeTab === tab.id"
              class="relative min-h-10 shrink-0 pb-3.5 pt-2 text-[14px] leading-5 whitespace-nowrap transition-colors duration-150 cursor-pointer flex items-center gap-1.5 bg-transparent border-0"
              :class="
                activeTab === tab.id
                  ? 'font-semibold text-white'
                  : 'font-normal text-sqa-text-secondary hover:text-white'
              "
              @click="activeTab = tab.id"
            >
              <span>{{ tab.label }}</span>
              <span
                v-if="typeof tab.count === 'number'"
                class="text-[13px] font-normal text-sqa-text-muted tabular-nums"
              >
                {{ tab.count }}
              </span>
              <span
                v-if="activeTab === tab.id"
                class="absolute left-0 right-0 bottom-0 h-[3px] rounded-t-full bg-white"
              />
            </button>
          </div>
        </div>
      </nav>

      <div class="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10 py-8 pb-14">
        <div v-if="activeTab === 'about'" class="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-8 lg:gap-10">
          <div class="min-w-0">
            <section>
              <h2 class="text-[22px] font-semibold text-white m-0 mb-3">{{ t('Bio') }}</h2>
              <MarkdownRenderer v-if="bio" :content="bio" />
              <p v-else class="text-sm text-sqa-text-secondary m-0">{{ t('No bio yet.') }}</p>
            </section>

            <hr class="border-subtle my-6" />

            <section id="badges">
              <h2 class="text-[22px] font-semibold text-white m-0 mb-4">{{ t('Badges') }}</h2>
              <div v-if="data.medals.length > 0" class="flex flex-wrap items-center gap-3">
                <AppTooltip v-for="medal in data.medals" :key="medal.id" :content="medal.title">
                  <RouterLink
                    v-if="medal.benchmark"
                    :to="
                      medal.benchmark.kind === 'competition'
                        ? `/competitions/${medal.benchmark.slug}`
                        : `/benchmarks/${medal.benchmark.slug}`
                    "
                    class="inline-flex items-center justify-center rounded-full focus:outline-none focus:ring-2 focus:ring-accent/40"
                    :aria-label="medal.title"
                  >
                    <HexBadge
                      :variant="medalVariant(medal.tier)"
                      icon="medal"
                      size="sm"
                      :label="medal.title"
                      class="w-10 h-10"
                    />
                  </RouterLink>
                  <span v-else class="inline-flex items-center justify-center">
                    <HexBadge
                      :variant="medalVariant(medal.tier)"
                      icon="medal"
                      size="sm"
                      :label="medal.title"
                      class="w-10 h-10"
                    />
                  </span>
                </AppTooltip>
              </div>
              <p v-else class="text-sm text-sqa-text-secondary m-0">{{ t('No badges earned yet.') }}</p>
            </section>

            <hr class="border-subtle my-6" />

            <section>
              <h2 class="text-[22px] font-semibold text-white m-0 mb-4">{{ t('Recent activity') }}</h2>
              <div v-if="recentActivity.length > 0" class="divide-y divide-subtle">
                <div
                  v-for="item in recentActivity"
                  :key="item.key"
                  class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0"
                >
                  <div class="min-w-0 flex items-center gap-2">
                    <EntityLink :kind="item.kind" :entity="item.entity" />
                  </div>
                  <div class="shrink-0 flex items-center gap-3 text-xs text-sqa-text-muted tabular-nums">
                    <span v-if="item.meta" class="hidden sm:inline">{{ item.meta }}</span>
                    <span>{{ formatDate(item.timestamp) }}</span>
                  </div>
                </div>
              </div>
              <p v-else class="text-sm text-sqa-text-secondary m-0">{{ t('No recent activity yet.') }}</p>
            </section>
          </div>

          <aside class="min-w-0 space-y-5">
            <div v-if="!isMe" class="flex flex-col gap-3">
              <Button
                :variant="isFollowing ? 'outline' : 'primary'"
                size="md"
                :disabled="isFollowPending"
                class="w-full"
                @click="handleToggleFollow"
              >
                <UserCheck v-if="isFollowing" class="h-4 w-4" />
                <UserPlus v-else class="h-4 w-4" />
                <span>{{ isFollowing ? t('Following') : t('Follow') }}</span>
              </Button>

              <AppTooltip
                :content="safeWebsiteUrl ? '' : t('No public contact')"
                :disabled="Boolean(safeWebsiteUrl)"
              >
                <span class="block">
                  <Button
                    variant="outline"
                    size="md"
                    :disabled="!safeWebsiteUrl"
                    class="w-full"
                    @click="handleContact"
                  >
                    <Mail class="h-4 w-4" />
                    <span>{{ t('Contact') }}</span>
                  </Button>
                </span>
              </AppTooltip>
            </div>

            <div class="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-sqa-text-secondary">
              <div>
                <span class="font-semibold text-white tabular-nums">{{ followersCount }}</span>
                <span class="ml-1.5">{{ t('Followers') }}</span>
              </div>
              <div>
                <span class="font-semibold text-white tabular-nums">{{ followingCount }}</span>
                <span class="ml-1.5">{{ t('Following') }}</span>
              </div>
            </div>
          </aside>
        </div>

        <ResearcherWorkSections v-else :profile="data" :active-tab="activeTab" hide-tabs />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { useAuthUserQuery, useLocalLogoutMutation, useMySubmissionsQuery, type MySubmission } from '@/api/queries'
import AuthMenu from '@/components/auth/AuthMenu.vue'
import Alert from '@/components/ui/Alert.vue'
import AppTooltip from '@/components/ui/AppTooltip.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
import StatItem from '@/components/ui/StatItem.vue'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { lang, toggleLang, t } from '@/composables/useLocale'

const queryClient = useQueryClient()
const { data: authUser, refetch: refetchAuthUser } = useAuthUserQuery()
const { data: mySubmissions } = useMySubmissionsQuery(computed(() => Boolean(authUser.value)))
const logoutMutation = useLocalLogoutMutation()
const isLoggingOut = computed(() => logoutMutation.isPending.value)

async function handleLogout() {
  await logoutMutation.mutateAsync()
  queryClient.setQueryData(['auth', 'me'], null)
  await refetchAuthUser()
}

interface ProfileData {
  displayName: string
  role: string
  bio: string
  email: string
  organization: string
  initials: string
  focus: string
  citation: string
  avatarUrl: string
}

const guestProfile: ProfileData = {
  displayName: 'Guest Researcher',
  role: 'Not signed in',
  bio: '',
  email: '',
  organization: '—',
  initials: '?',
  focus: '—',
  citation: '—',
  avatarUrl: '',
}

const defaultProfile: ProfileData = {
  displayName: 'Researcher',
  role: 'Researcher',
  bio: '',
  email: '',
  organization: '',
  initials: 'SQ',
  focus: '',
  citation: 'IEEE / BibTeX Standard',
  avatarUrl: '',
}

const profile = ref<ProfileData>({ ...guestProfile })

function hydrateProfile() {
  const user = authUser.value
  if (!user) {
    profile.value = { ...guestProfile }
    return
  }

  let saved: Partial<ProfileData> = {}
  const raw = localStorage.getItem('sq_profile_data')
  if (raw) {
    try {
      saved = JSON.parse(raw) as Partial<ProfileData>
    } catch {
      saved = {}
    }
  }

  const name = saved.displayName || user.display_name || user.email?.split('@')[0] || 'Researcher'
  profile.value = {
    ...defaultProfile,
    displayName: name,
    email: saved.email || user.email || '',
    role: saved.role || (user.role === 'admin' ? 'Administrator' : user.role || 'Researcher'),
    bio: saved.bio || '',
    initials: saved.initials || name.slice(0, 2).toUpperCase() || 'SQ',
    organization: saved.organization || '',
    focus: saved.focus || '',
    citation: saved.citation || defaultProfile.citation,
    avatarUrl: user.avatar_url || saved.avatarUrl || '',
  }
}

watch(authUser, hydrateProfile, { immediate: true })

const activeTab = ref<'overview' | 'apis'>('overview')

const personalStats = computed(() => {
  const items = mySubmissions.value ?? []
  let pending = 0
  let approved = 0
  let rejected = 0
  for (const item of items) {
    if (item.status === 'approved') approved += 1
    else if (item.status === 'rejected') rejected += 1
    else pending += 1
  }
  return { total: items.length, pending, approved, rejected }
})

const submitCards = computed(() => [
  {
    label: 'My Submissions',
    hint: 'Total submissions from this account',
    value: personalStats.value.total,
  },
  {
    label: 'Pending Review',
    hint: 'Waiting for admin review',
    value: personalStats.value.pending,
  },
  {
    label: 'Approved',
    hint: 'Approved by admin',
    value: personalStats.value.approved,
  },
  {
    label: 'Rejected',
    hint: 'Not accepted',
    value: personalStats.value.rejected,
  },
])

const apiEndpoints = [
  { name: 'Graph API', method: 'GET', path: '/api/graph', desc: 'Subject-relation-object knowledge graph' },
  { name: 'Sources API', method: 'GET', path: '/api/sources', desc: 'Searchable source corpus' },
  { name: 'Stats API', method: 'GET', path: '/api/stats/summary', desc: 'Aggregate corpus metrics' },
  { name: 'Export API', method: 'GET', path: '/api/export/xlsx', desc: 'Download XLSX corpus export' },
]

const isEditOpen = ref(false)
const editForm = ref<ProfileData>({ ...profile.value })
const saveSuccess = ref(false)
const saveError = ref('')
const isDeleteConfirmOpen = ref(false)
const isDeletingAccount = ref(false)
const deleteError = ref('')
const avatarInput = ref<HTMLInputElement | null>(null)
const isUploadingAvatar = ref(false)
const avatarError = ref('')

const copiedEndpoint = ref('')

async function copyEndpoint(path: string) {
  try {
    await navigator.clipboard.writeText(`${window.location.origin}${path}`)
    copiedEndpoint.value = path
    window.setTimeout(() => {
      if (copiedEndpoint.value === path) copiedEndpoint.value = ''
    }, 1800)
  } catch {
    copiedEndpoint.value = ''
  }
}

function openEditModal() {
  editForm.value = { ...profile.value }
  isDeleteConfirmOpen.value = false
  deleteError.value = ''
  avatarError.value = ''
  isEditOpen.value = true
}

function closeEditModal() {
  isEditOpen.value = false
  isDeleteConfirmOpen.value = false
  deleteError.value = ''
  avatarError.value = ''
}

async function uploadAvatar(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || isUploadingAvatar.value) return

  avatarError.value = ''
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    avatarError.value = t('Avatar must be a PNG, JPEG, or WebP image.')
    input.value = ''
    return
  }
  if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
    avatarError.value = t('Avatar must be between 1 byte and 5 MB.')
    input.value = ''
    return
  }

  isUploadingAvatar.value = true
  try {
    const form = new FormData()
    form.append('avatar', file)
    const response = await fetch('/api/profile/avatar', { method: 'POST', body: form })
    const json = await response.json().catch(() => null)
    if (!response.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Failed to upload profile picture'))
    }

    const avatarUrl = json?.data?.profile?.avatar_url
    if (!avatarUrl) throw new Error(t('Failed to upload profile picture'))

    profile.value.avatarUrl = avatarUrl
    editForm.value.avatarUrl = avatarUrl
    localStorage.setItem('sq_profile_data', JSON.stringify(profile.value))
    window.dispatchEvent(new Event('sq_profile_updated'))
    await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
  } catch (err: any) {
    avatarError.value = err?.message || t('Failed to upload profile picture')
  } finally {
    isUploadingAvatar.value = false
    input.value = ''
  }
}

async function deleteAccount() {
  if (!authUser.value || isDeletingAccount.value) return
  isDeletingAccount.value = true
  deleteError.value = ''
  try {
    const response = await fetch('/api/auth/account', { method: 'DELETE' })
    const json = await response.json().catch(() => null)
    if (!response.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Failed to delete account'))
    }
    localStorage.removeItem('sq_profile_data')
    localStorage.removeItem('sq_profile_initials')
    queryClient.setQueryData(['auth', 'me'], null)
    isEditOpen.value = false
    window.location.assign('/dashboard')
  } catch (err: any) {
    deleteError.value = err?.message || t('Failed to delete account')
    isDeletingAccount.value = false
  }
}

async function saveProfile() {
  if (!authUser.value) return
  profile.value = { ...editForm.value }
  if (!profile.value.initials) {
    profile.value.initials = profile.value.displayName.slice(0, 2).toUpperCase() || 'SQ'
  }
  saveError.value = ''
  try {
    const response = await fetch('/api/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        display_name: profile.value.displayName,
        bio: profile.value.bio || profile.value.role,
        organization: profile.value.organization || null,
        focus: profile.value.focus || null,
        citation: profile.value.citation || null,
        avatar_url: profile.value.avatarUrl || null,
      }),
    })
    const json = await response.json().catch(() => null)
    if (!response.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Failed to save profile'))
    }
  } catch (err: any) {
    saveError.value = err?.message || t('Failed to save profile')
    return
  }

  localStorage.setItem('sq_profile_data', JSON.stringify(profile.value))
  localStorage.setItem('sq_profile_initials', profile.value.initials)
  window.dispatchEvent(new Event('sq_profile_updated'))
  await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
  isEditOpen.value = false
  saveSuccess.value = true
  setTimeout(() => {
    saveSuccess.value = false
  }, 3500)
}

const profileIngestions = computed(() => (authUser.value ? mySubmissions.value ?? [] : []))

const platformNames: Record<string, string> = {
  YOUTUBE: 'YouTube',
  WEB: 'Web',
  GDELT: 'GDELT',
  MANUAL_SEED: 'Manual Seed',
}

function submissionPlatform(item: MySubmission): string {
  const raw = String((item.metadata as Record<string, unknown> | undefined)?.platform ?? '').toUpperCase()
  if (raw) return raw
  const url = String(item.source_url ?? '').toLowerCase()
  if (url.includes('youtube.com') || url.includes('youtu.be')) return 'YOUTUBE'
  if (url.includes('gdelt')) return 'GDELT'
  return 'WEB'
}

function platformLabel(platform: string) {
  return t(platformNames[platform] ?? platform)
}

function timeAgo(value?: string): string {
  if (!value) return ''
  const created = new Date(value).getTime()
  if (Number.isNaN(created)) return ''
  const days = Math.max(0, Math.floor((Date.now() - created) / 86_400_000))
  if (days === 0) return t('Today')
  if (days === 1) return t('Yesterday')
  return `${days} ${t('days ago')}`
}
</script>

<template>
  <PageShell>
    <PageHeader
      :title="t('Researcher Profile')"
      :description="t('Manage your account details, submission stats, and recent ingestions.')"
    >
      <template #actions>
        <Button type="button" variant="secondary" size="sm" @click="toggleLang" :aria-label="t('Switch language')">
          <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
          </svg>
          <span>{{ lang === 'th' ? 'TH' : 'EN' }}</span>
        </Button>

        <Button
          v-if="authUser"
          type="button"
          variant="secondary"
          size="sm"
          @click="handleLogout"
          :disabled="isLoggingOut"
          :aria-label="t('Sign Out')"
        >
          <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          <span>{{ isLoggingOut ? t('Signing out...') : t('Sign Out') }}</span>
        </Button>
      </template>
    </PageHeader>

    <div class="w-full space-y-4">
      <Alert v-if="saveError" variant="danger" :title="t('Failed to save profile')">
        {{ saveError }}
      </Alert>

      <Alert v-if="saveSuccess" variant="success" :title="t('Profile updated')">
        <div class="flex items-center justify-between gap-3">
          <span>{{ t('Profile and research workspace updated successfully!') }}</span>
          <Button type="button" variant="ghost" size="sm" @click="saveSuccess = false">✕</Button>
        </div>
      </Alert>

      <!-- Not signed in: never expose profile data, prompt login instead -->
      <Card v-if="authUser === null">
        <EmptyState
          :title="t('Sign in to view your profile')"
          :description="t('Your submissions, workspace, and recent ingestions are private to your account.')"
        >
          <template #action>
            <AuthMenu variant="profile" auto-open />
          </template>
        </EmptyState>
      </Card>

      <div v-if="authUser" class="grid grid-cols-1 lg:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.85fr)] gap-5 items-start">
        <!-- ── LEFT: identity + tabs ─────────────────────────────────────── -->
        <Card>
          <!-- Identity header -->
          <header class="flex flex-col sm:flex-row sm:items-center gap-4 pb-2 border-b border-subtle">
            <div class="h-20 w-20 rounded-full bg-surface-hover border border-subtle flex items-center justify-center text-2xl font-semibold text-accent flex-shrink-0 overflow-hidden">
              <img v-if="profile.avatarUrl" :src="profile.avatarUrl" alt="" class="h-full w-full object-cover">
              <img v-else src="/default-avatar.svg" alt="" class="h-full w-full object-cover">
            </div>

            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="min-w-0 text-xl font-semibold tracking-tight text-primary m-0 break-words">
                  {{ profile.displayName }}
                </h2>
                <AppTooltip v-if="authUser" :content="t('Edit profile')" side="top">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    @click="openEditModal"
                    :aria-label="t('Edit profile')"
                  >
                    <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M12 20h9" />
                      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                    </svg>
                    <span>{{ t('Edit') }}</span>
                  </Button>
                </AppTooltip>
                <router-link
                  v-if="authUser?.role === 'admin'"
                  to="/admin"
                  class="inline-flex h-8 items-center whitespace-nowrap px-3 rounded-sm bg-accent-tint border border-accent/30 text-xs font-medium text-accent no-underline hover:bg-accent/20 transition-colors flex-shrink-0"
                >
                  {{ t('Admin Panel') }}
                </router-link>
              </div>
              <p class="text-xs font-medium text-accent m-0 mt-1 truncate">
                {{ profile.role }}
              </p>
              <p class="text-xs text-secondary m-0 mt-0.5 truncate">
                {{ profile.email || '—' }}
              </p>
            </div>
          </header>

          <!-- Tabs -->
          <div class="flex items-center gap-1 border-b border-subtle">
            <button
              type="button"
              @click="activeTab = 'overview'"
              class="relative px-4 py-2.5 text-xs font-medium transition-colors cursor-pointer bg-transparent border-0"
              :class="activeTab === 'overview' ? 'text-primary' : 'text-secondary hover:text-primary'"
            >
              {{ t('Overview') }}
              <span v-if="activeTab === 'overview'" class="absolute -bottom-px left-2 right-2 h-0.5 rounded-full bg-accent" />
            </button>
            <button
              type="button"
              @click="activeTab = 'apis'"
              class="relative px-4 py-2.5 text-xs font-medium transition-colors cursor-pointer bg-transparent border-0"
              :class="activeTab === 'apis' ? 'text-primary' : 'text-secondary hover:text-primary'"
            >
              {{ t('APIs') }}
              <span v-if="activeTab === 'apis'" class="absolute -bottom-px left-2 right-2 h-0.5 rounded-full bg-accent" />
            </button>
          </div>

          <!-- ── OVERVIEW TAB ── -->
          <div v-if="activeTab === 'overview'" class="grid grid-cols-2 gap-3 sm:gap-4">
            <StatItem
              v-for="card in submitCards"
              :key="card.label"
              :label="t(card.label)"
              :value="card.value"
              :caption="t(card.hint)"
            />
          </div>

          <!-- ── APIS TAB ── -->
          <div v-else class="space-y-4">
            <div class="rounded-md border border-subtle bg-page p-4 space-y-1.5">
              <h3 class="text-sm font-semibold text-primary m-0">{{ t('API Access') }}</h3>
              <p class="text-xs leading-relaxed text-secondary m-0">
                {{ t('Public read endpoints are available below. Authenticated writes use the current local session; personal API tokens are not issued in local mode.') }}
              </p>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <article
                v-for="endpoint in apiEndpoints"
                :key="endpoint.path"
                class="flex flex-col gap-2.5 rounded-md border border-subtle bg-page p-4"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-primary">{{ endpoint.name }}</span>
                  <span class="px-2 py-0.5 rounded-sm bg-surface border border-subtle text-secondary font-mono text-[10px] font-semibold">
                    {{ endpoint.method }}
                  </span>
                </div>
                <code class="block text-xs font-mono text-accent break-all">{{ endpoint.path }}</code>
                <p class="text-xs text-secondary m-0 leading-relaxed">{{ t(endpoint.desc) }}</p>
                <div class="mt-auto flex items-center gap-2 pt-1">
                  <a
                    :href="endpoint.path"
                    target="_blank"
                    rel="noreferrer"
                    class="inline-flex h-8 items-center gap-1 rounded-sm border border-subtle bg-surface px-3 text-xs font-medium text-primary no-underline transition-colors hover:bg-surface-hover"
                  >
                    {{ t('Open') }}
                    <svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                      <polyline points="15 3 21 3 21 9" />
                      <line x1="10" y1="14" x2="21" y2="3" />
                    </svg>
                  </a>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    @click="copyEndpoint(endpoint.path)"
                  >
                    {{ copiedEndpoint === endpoint.path ? t('Copied') : t('Copy URL') }}
                  </Button>
                </div>
              </article>
            </div>
          </div>
        </Card>

        <!-- ── RIGHT: activity feed ──────────────────────────────────────── -->
        <Card :title="t('Recent Ingestions')">
          <!-- Not signed in: no data is exposed -->
          <EmptyState
            v-if="!authUser"
            :title="t('Sign in to view your recent ingestions.')"
            :description="t('Recent ingestions are private and only visible to the account owner.')"
          >
            <template #action>
              <AuthMenu variant="profile" />
            </template>
          </EmptyState>

          <!-- Signed in: this account's own ingestions only -->
          <div v-else-if="profileIngestions.length" class="flex flex-col divide-y divide-subtle">
            <div
              v-for="item in profileIngestions.slice(0, 6)"
              :key="item.id"
              class="py-3 first:pt-0 last:pb-0 flex items-center gap-3"
            >
              <AppTooltip :content="platformLabel(submissionPlatform(item))" side="right">
                <div class="w-10 h-10 rounded-md bg-surface-hover border border-subtle text-secondary flex items-center justify-center flex-shrink-0">
                  <svg v-if="submissionPlatform(item) === 'YOUTUBE'" class="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
                  </svg>
                  <svg v-else-if="submissionPlatform(item) === 'WEB'" class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="10"/>
                    <line x1="2" y1="12" x2="22" y2="12"/>
                    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
                  </svg>
                  <svg v-else-if="submissionPlatform(item) === 'GDELT'" class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/>
                    <path d="M18 14h-8M15 18h-5M10 6h8v4h-8V6Z"/>
                  </svg>
                  <svg v-else class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                  </svg>
                </div>
              </AppTooltip>

              <div class="min-w-0 flex-1">
                <p class="text-sm font-medium text-primary line-clamp-2 leading-snug m-0">
                  {{ item.title || item.source_url || '—' }}
                </p>
                <p class="flex items-center gap-x-3 text-xs text-muted mt-0.5 m-0">
                  <span class="font-mono">#{{ item.id }}</span>
                  <span>{{ timeAgo(item.created_at) }}</span>
                </p>
              </div>
            </div>
          </div>

          <EmptyState
            v-else
            :title="t('No submissions yet.')"
            :description="t('Submit a source to see it here.')"
          />
        </Card>
      </div>
    </div>

    <!-- ── EDIT PROFILE MODAL ─────────────────────────────────────────── -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 scale-95"
      enter-to-class="opacity-100 scale-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 scale-100"
      leave-to-class="opacity-0 scale-95"
    >
      <div
        v-if="isEditOpen"
        class="fixed inset-0 z-[2000] bg-black/75 flex items-start justify-center p-5 sm:p-6 overflow-y-auto"
        @click.self="closeEditModal"
      >
        <div class="my-auto w-full max-w-2xl rounded-lg border border-subtle bg-surface p-6 sm:p-8 text-primary space-y-6 shadow-popover">
          <div class="flex items-center justify-between gap-3">
            <div>
              <h3 class="text-lg font-semibold tracking-tight text-primary m-0">{{ t('Edit Researcher Profile') }}</h3>
              <span class="text-xs text-secondary">{{ t('Researcher Profile & Workspace') }}</span>
            </div>
          </div>

          <div class="flex items-center gap-4 rounded-md border border-subtle bg-page p-3">
            <div class="flex h-14 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-hover text-lg font-semibold text-accent">
              <img v-if="editForm.avatarUrl" :src="editForm.avatarUrl" alt="" class="h-full w-full object-cover">
              <img v-else src="/default-avatar.svg" alt="" class="h-full w-full object-cover">
            </div>
            <div class="min-w-0">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                :disabled="isUploadingAvatar"
                @click="avatarInput?.click()"
              >
                {{ isUploadingAvatar ? t('Uploading...') : t('Change profile picture') }}
              </Button>
              <input
                ref="avatarInput"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                class="hidden"
                @change="uploadAvatar"
              >
              <p class="mt-1 text-xs text-muted m-0">{{ t('JPG, PNG or WebP up to 5 MB') }}</p>
              <p v-if="avatarError" class="mt-1 text-xs text-danger m-0">{{ avatarError }}</p>
            </div>
          </div>

          <form @submit.prevent="saveProfile" class="space-y-4 text-sm">
            <div class="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4">
              <div class="space-y-1.5">
                <label class="text-xs font-medium text-secondary block">{{ t('Display Name') }}</label>
                <input
                  v-model="editForm.displayName"
                  type="text"
                  required
                  :placeholder="t('e.g. Dr. Taechasith')"
                  class="w-full px-3.5 py-2 rounded-sm bg-page border border-subtle text-sm text-primary placeholder:text-muted focus:outline-none focus:border-accent transition-colors"
                >
              </div>
              <div class="space-y-1.5">
                <label class="text-xs font-medium text-secondary block">{{ t('Initials') }}</label>
                <input
                  v-model="editForm.initials"
                  type="text"
                  maxlength="3"
                  placeholder="SQ"
                  class="w-full px-3.5 py-2 rounded-sm bg-page border border-subtle text-sm text-primary placeholder:text-muted text-center font-semibold uppercase focus:outline-none focus:border-accent transition-colors"
                >
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div class="space-y-1.5">
                <label class="text-xs font-medium text-secondary block">{{ t('Role / Academic Title') }}</label>
                <input
                  v-model="editForm.role"
                  type="text"
                  required
                  :placeholder="t('e.g. Principal Quantum NLP Investigator')"
                  class="w-full px-3.5 py-2 rounded-sm bg-page border border-subtle text-sm text-primary placeholder:text-muted focus:outline-none focus:border-accent transition-colors"
                >
              </div>
              <div class="space-y-1.5">
                <label class="text-xs font-medium text-secondary block">{{ t('Contact Email') }}</label>
                <input
                  v-model="editForm.email"
                  type="email"
                  required
                  placeholder="analyst@siamquantum.org"
                  class="w-full px-3.5 py-2 rounded-sm bg-page border border-subtle text-sm text-primary placeholder:text-muted focus:outline-none focus:border-accent transition-colors"
                >
              </div>
            </div>

            <div class="space-y-1.5">
              <label class="text-xs font-medium text-secondary block">{{ t('Affiliation / Organization') }}</label>
              <input
                v-model="editForm.organization"
                type="text"
                :placeholder="t('e.g. SiamQuantum Consortium / Chulalongkorn Univ.')"
                class="w-full px-3.5 py-2 rounded-sm bg-page border border-subtle text-sm text-primary placeholder:text-muted focus:outline-none focus:border-accent transition-colors"
              >
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div class="space-y-1.5">
                <label class="text-xs font-medium text-secondary block">{{ t('Primary Research Focus') }}</label>
                <input
                  v-model="editForm.focus"
                  type="text"
                  :placeholder="t('e.g. QKD & Computing')"
                  class="w-full px-3.5 py-2 rounded-sm bg-page border border-subtle text-sm text-primary placeholder:text-muted focus:outline-none focus:border-accent transition-colors"
                >
              </div>
              <div class="space-y-1.5">
                <label class="text-xs font-medium text-secondary block">{{ t('Citation Standard') }}</label>
                <Select v-model="editForm.citation">
                  <SelectTrigger class="h-10 border border-subtle bg-page">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="IEEE / BibTeX Standard">IEEE / BibTeX Standard</SelectItem>
                    <SelectItem value="APA 7th Edition">APA 7th Edition</SelectItem>
                    <SelectItem value="Nature Standard">Nature Standard</SelectItem>
                    <SelectItem value="ACM Digital Library">ACM Digital Library</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div class="pt-2 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div v-if="authUser && !isDeleteConfirmOpen" class="flex w-full items-center justify-center sm:w-auto sm:justify-start">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  @click="isDeleteConfirmOpen = true"
                  class="text-danger hover:text-danger"
                >
                  {{ t('Delete Account') }}
                </Button>
              </div>
              <div
                class="flex w-full items-center justify-end gap-2 sm:w-auto sm:gap-3"
                :class="isDeleteConfirmOpen ? 'sm:ml-auto' : ''"
              >
                <span v-if="deleteError" class="text-xs text-danger">{{ deleteError }}</span>
                <template v-if="isDeleteConfirmOpen">
                  <Button
                    type="button"
                    variant="secondary"
                    :disabled="isDeletingAccount"
                    @click="isDeleteConfirmOpen = false"
                  >
                    {{ t('Cancel') }}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    :disabled="isDeletingAccount"
                    @click="deleteAccount"
                  >
                    {{ isDeletingAccount ? t('Deleting...') : t('Delete') }}
                  </Button>
                </template>
                <template v-else>
                  <Button
                    type="button"
                    variant="secondary"
                    @click="closeEditModal"
                  >
                    {{ t('Cancel') }}
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                  >
                    {{ t('Save Profile') }}
                  </Button>
                </template>
              </div>
            </div>
          </form>
        </div>
      </div>
    </Transition>
  </PageShell>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { Check, RotateCcw, Trash2, Upload } from 'lucide-vue-next'
import { useAuthUserQuery, type AuthUser } from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import Input from '@/components/ui/Input.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import SettingsPageLayout from '@/components/SettingsPageLayout.vue'
import { t } from '@/composables/useLocale'
import {
  PROFILE_BANNER_THEMES,
  getProfileBannerTheme,
  type ProfileBannerId,
} from '@/lib/profileBanner'

const HANDLE_RE = /^[a-z0-9_-]{3,30}$/

const bannerLabels = computed<Record<ProfileBannerId, string>>(() => ({
  default: t('Default'),
  aurora: t('Aurora'),
  quantum: t('Quantum'),
  midnight: t('Midnight'),
}))

const queryClient = useQueryClient()
const { data: authUser, isPending: isAuthPending } = useAuthUserQuery()

function extractString(obj: Record<string, unknown> | null | undefined, key: string): string {
  const val = obj?.[key]
  return typeof val === 'string' ? val : ''
}

function getUserHandle(user: AuthUser | null | undefined): string {
  if (!user) return ''
  const top = (user as AuthUser & { handle?: string | null }).handle
  if (typeof top === 'string' && top) return top
  return extractString(user.profile, 'handle')
}

const form = ref({
  handle: '',
  displayName: '',
  bio: '',
  organization: '',
  focus: '',
  websiteUrl: '',
  bannerVariant: 'default',
  avatarUrl: '',
})

const selectedBannerTheme = computed(() => getProfileBannerTheme(form.value.bannerVariant))
const previewDisplayName = computed(() => form.value.displayName.trim() || t('Your Name'))
const previewHandle = computed(() => form.value.handle.trim().replace(/^@+/, ''))

const isSaving = ref(false)
const saveSuccess = ref(false)
const saveError = ref('')
const handleError = ref('')

const avatarInput = ref<HTMLInputElement | null>(null)
const isUploadingAvatar = ref(false)
const avatarError = ref('')

const isDeleteConfirmOpen = ref(false)
const isDeletingAccount = ref(false)
const deleteError = ref('')

function hydrateForm(user: AuthUser | null | undefined) {
  if (!user) return
  const profile = user.profile
  form.value = {
    handle: getUserHandle(user),
    displayName:
      extractString(profile, 'display_name') ||
      user.display_name ||
      user.email?.split('@')[0] ||
      '',
    bio: extractString(profile, 'bio'),
    organization: extractString(profile, 'organization'),
    focus: extractString(profile, 'focus'),
    websiteUrl: extractString(profile, 'website_url'),
    bannerVariant: extractString(profile, 'banner_variant') || 'default',
    avatarUrl: extractString(profile, 'avatar_url') || user.avatar_url || '',
  }
}

watch(authUser, hydrateForm, { immediate: true })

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
    const body = new FormData()
    body.append('avatar', file)
    const response = await fetch('/api/profile/avatar', { method: 'POST', body })
    const json = await response.json().catch(() => null)
    if (!response.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Failed to upload profile picture'))
    }
    const avatarUrl = json?.data?.profile?.avatar_url
    if (typeof avatarUrl !== 'string' || !avatarUrl) {
      throw new Error(t('Failed to upload profile picture'))
    }
    form.value.avatarUrl = avatarUrl
    window.dispatchEvent(new Event('sq_profile_updated'))
    await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
    await queryClient.invalidateQueries({ queryKey: ['researcher-profile'] })
  } catch (err: unknown) {
    avatarError.value = err instanceof Error ? err.message : t('Failed to upload profile picture')
  } finally {
    isUploadingAvatar.value = false
    input.value = ''
  }
}

function resetAvatarPreset() {
  avatarError.value = ''
  form.value.avatarUrl = ''
}

function validateHandle(): boolean {
  const normalized = form.value.handle.trim().toLowerCase()
  form.value.handle = normalized
  if (!normalized) {
    handleError.value = t('Handle is required.')
    return false
  }
  if (!HANDLE_RE.test(normalized)) {
    handleError.value = t('Handle must be 3–30 characters using lowercase letters, numbers, _ or -.')
    return false
  }
  handleError.value = ''
  return true
}

async function saveProfile() {
  if (!authUser.value || isSaving.value) return
  saveError.value = ''
  saveSuccess.value = false

  if (!validateHandle()) return

  isSaving.value = true
  try {
    const response = await fetch('/api/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        handle: form.value.handle,
        display_name: form.value.displayName.trim() || null,
        bio: form.value.bio.trim() || null,
        organization: form.value.organization.trim() || null,
        focus: form.value.focus.trim() || null,
        website_url: form.value.websiteUrl.trim() || null,
        banner_variant: form.value.bannerVariant === 'default' ? null : form.value.bannerVariant,
        avatar_url: form.value.avatarUrl || null,
      }),
    })
    const json = await response.json().catch(() => null)
    if (response.status === 409 || json?.error?.code === 'handle_taken') {
      handleError.value = json?.error?.message || t('That handle is already taken.')
      return
    }
    if (!response.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Failed to save profile'))
    }

    const initials = (form.value.displayName.trim() || form.value.handle || 'SQ').slice(0, 2).toUpperCase()
    localStorage.setItem('sq_profile_initials', initials)
    window.dispatchEvent(new Event('sq_profile_updated'))
    await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
    await queryClient.invalidateQueries({ queryKey: ['researcher-profile'] })
    saveSuccess.value = true
    window.setTimeout(() => {
      saveSuccess.value = false
    }, 3500)
  } catch (err: unknown) {
    saveError.value = err instanceof Error ? err.message : t('Failed to save profile')
  } finally {
    isSaving.value = false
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
    window.location.assign('/dashboard')
  } catch (err: unknown) {
    deleteError.value = err instanceof Error ? err.message : t('Failed to delete account')
    isDeletingAccount.value = false
  }
}
</script>

<template>
  <SettingsPageLayout
    active="profile"
    :title="t('Profile Settings')"
    :description="t('Manage your public researcher profile, appearance, and account settings.')"
  >
    <div v-if="isAuthPending" class="space-y-6" aria-busy="true" aria-hidden="true">
      <Skeleton class="h-72 w-full rounded-2xl" />
      <Skeleton class="h-32 w-full rounded-2xl" />
    </div>
    <template v-else>
      <Alert v-if="saveError" variant="danger" :title="t('Failed to save profile')">
        {{ saveError }}
      </Alert>

      <Alert v-if="saveSuccess" variant="success" :title="t('Profile updated')">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span class="min-w-0 break-words">{{ t('Your public profile has been updated.') }}</span>
          <Button type="button" variant="ghost" size="sm" class="min-h-10" @click="saveSuccess = false">
            {{ t('Dismiss') }}
          </Button>
        </div>
      </Alert>

      <Card :title="t('Public Profile')">
        <form @submit.prevent="saveProfile" class="space-y-6">
          <!-- Avatar upload & preset -->
          <div class="flex flex-col sm:flex-row sm:items-center gap-4 pb-6 border-b border-subtle">
            <div class="h-20 w-20 rounded-full bg-surface-hover border border-subtle flex items-center justify-center flex-shrink-0 overflow-hidden">
              <img v-if="form.avatarUrl" :src="form.avatarUrl" alt="" class="h-full w-full object-cover" />
              <img v-else src="/default-avatar.svg" alt="" class="h-full w-full object-cover" />
            </div>
            <div class="min-w-0 space-y-2">
              <div class="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  :disabled="isUploadingAvatar"
                  @click="avatarInput?.click()"
                 class="min-h-10">
                  <Upload class="w-3.5 h-3.5" />
                  <span>{{ isUploadingAvatar ? t('Uploading...') : t('Upload photo') }}</span>
                </Button>
                <Button
                  v-if="form.avatarUrl"
                  type="button"
                  variant="ghost"
                  size="sm"
                  :disabled="isUploadingAvatar"
                  @click="resetAvatarPreset"
                 class="min-h-10">
                  <RotateCcw class="w-3.5 h-3.5" />
                  <span>{{ t('Use default avatar') }}</span>
                </Button>
              </div>
              <input
                ref="avatarInput"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                class="hidden"
                @change="uploadAvatar"
              />
              <p class="text-xs text-muted m-0">{{ t('JPG, PNG or WebP up to 5 MB.') }}</p>
              <p v-if="avatarError" class="text-xs text-danger m-0">{{ avatarError }}</p>
            </div>
          </div>

          <!-- Handle & Display Name -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              v-model="form.handle"
              :label="t('Handle')"
              :placeholder="t('researcher_name')"
              required
              :error="handleError"
              :hint="t('Lowercase letters, numbers, _ or - (3–30 chars).')"
              @input="handleError = ''"
            />
            <Input
              v-model="form.displayName"
              :label="t('Display Name')"
              :placeholder="t('e.g. Dr. Taechasith')"
              required
            />
          </div>

          <!-- Bio -->
          <div class="space-y-1.5">
            <label for="profile-bio" class="block text-xs font-medium text-secondary">
              {{ t('Bio') }}
            </label>
            <textarea
              id="profile-bio"
              v-model="form.bio"
              rows="4"
              maxlength="1000"
              :placeholder="t('Describe your research interests, background, and current work.')"
              class="w-full min-h-[112px] px-3.5 py-2.5 rounded-lg bg-page border border-subtle text-base md:text-sm text-primary placeholder:text-muted focus:outline-none focus:border-accent transition-colors resize-y"
            />
            <p class="text-xs text-muted m-0">{{ form.bio.length }} / 1000</p>
          </div>

          <!-- Organization & Focus -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              v-model="form.organization"
              :label="t('Affiliation / Organization')"
              :placeholder="t('e.g. SiamQuantum Consortium')"
            />
            <Input
              v-model="form.focus"
              :label="t('Primary Research Focus')"
              :placeholder="t('e.g. QKD & Quantum Error Correction')"
            />
          </div>

          <!-- Website URL -->
          <Input
            v-model="form.websiteUrl"
            type="url"
            :label="t('Website URL')"
            placeholder="https://example.org"
          />

          <!-- Banner Variant -->
          <div class="space-y-2 pt-2 border-t border-subtle">
            <span class="block text-xs font-medium text-secondary">
              {{ t('Profile Banner Theme') }}
            </span>
            <div class="space-y-1.5">
              <span class="block text-xs font-medium text-secondary">
                {{ t('Live Banner Preview') }}
              </span>
              <div
                class="relative flex min-h-[96px] sm:min-h-[112px] items-center gap-4 overflow-hidden rounded-xl border border-subtle px-4 py-4 sm:px-6"
                :style="selectedBannerTheme.style"
              >
                <img
                  :src="form.avatarUrl || '/default-avatar.svg'"
                  alt=""
                  class="h-14 w-14 sm:h-16 sm:w-16 shrink-0 rounded-full border-2 border-white/30 bg-surface-card object-cover"
                />
                <div class="min-w-0 space-y-0.5">
                  <p v-if="previewHandle" class="m-0 break-all text-xs font-medium text-white/75">@{{ previewHandle }}</p>
                  <p class="m-0 truncate text-lg font-semibold text-white sm:text-xl">{{ previewDisplayName }}</p>
                </div>
              </div>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <button
                v-for="variant in PROFILE_BANNER_THEMES"
                :key="variant.id"
                type="button"
                @click="form.bannerVariant = variant.id"
                class="group flex min-h-10 w-full min-w-0 flex-col items-start gap-2 rounded-xl border p-2.5 text-left transition-colors cursor-pointer bg-page"
                :class="form.bannerVariant === variant.id ? 'border-accent' : 'border-subtle hover:border-primary/30'"
              >
                <div class="h-10 w-full rounded-lg border border-subtle" :style="variant.style" />
                <div class="flex w-full items-center justify-between gap-1 text-xs font-medium text-primary">
                  <span class="min-w-0 break-words">{{ bannerLabels[variant.id] }}</span>
                  <Check v-if="form.bannerVariant === variant.id" class="h-3.5 w-3.5 shrink-0 text-accent" />
                </div>
              </button>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-subtle">
            <Button type="submit" variant="primary" :disabled="isSaving">
              {{ isSaving ? t('Saving...') : t('Save Profile') }}
            </Button>
          </div>
        </form>
      </Card>

      <!-- Account Section -->
      <Card :title="t('Account')">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div class="space-y-1 min-w-0">
            <p class="text-sm font-medium text-primary m-0">{{ t('Delete Account') }}</p>
            <p class="text-xs text-secondary m-0 break-words">
              {{ t('Permanently remove your account and profile data. This action cannot be undone.') }}
            </p>
            <p v-if="deleteError" class="text-xs text-danger m-0 pt-1 break-words">{{ deleteError }}</p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <template v-if="isDeleteConfirmOpen">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                :disabled="isDeletingAccount"
                @click="isDeleteConfirmOpen = false"
               class="min-h-10">
                {{ t('Cancel') }}
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                :disabled="isDeletingAccount"
                @click="deleteAccount"
               class="min-h-10">
                <Trash2 class="w-3.5 h-3.5" />
                <span>{{ isDeletingAccount ? t('Deleting...') : t('Confirm Delete') }}</span>
              </Button>
            </template>
            <Button
              v-else
              type="button"
              variant="danger"
              size="sm"
              @click="isDeleteConfirmOpen = true"
             class="min-h-10">
              <Trash2 class="w-3.5 h-3.5" />
              <span>{{ t('Delete Account') }}</span>
            </Button>
          </div>
        </div>
      </Card>
    </template>
  </SettingsPageLayout>
</template>

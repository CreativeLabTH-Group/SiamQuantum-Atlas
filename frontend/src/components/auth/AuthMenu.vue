<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import {
  useAuthConfigQuery,
  useAuthUserQuery,
  useLocalLoginMutation,
  useLocalLogoutMutation,
  useLocalRegisterMutation,
} from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Button from '@/components/ui/Button.vue'
import { t } from '@/composables/useLocale'

const props = withDefaults(defineProps<{ variant?: 'default' | 'profile' | 'cta'; autoOpen?: boolean; hideTrigger?: boolean }>(), {
  variant: 'default',
  autoOpen: false,
  hideTrigger: false,
})

const emit = defineEmits<{ (e: 'close'): void }>()

const queryClient = useQueryClient()
const { data: user, refetch } = useAuthUserQuery()
const { data: authConfig } = useAuthConfigQuery()
const loginMutation = useLocalLoginMutation()
const registerMutation = useLocalRegisterMutation()
const logoutMutation = useLocalLogoutMutation()

const storedEmail =
  typeof localStorage !== 'undefined' ? localStorage.getItem('sq_remember_email') ?? '' : ''

const showLoginModal = ref(false)
const mode = ref<'login' | 'register'>('login')
const loginEmail = ref(storedEmail)
const rememberEmail = ref(Boolean(storedEmail))
const loginPassword = ref('')
const confirmPassword = ref('')
const fullName = ref('')
const username = ref('')
const loginError = ref('')
const isLoggingIn = ref(false)
const showPassword = ref(false)
const showConfirmPassword = ref(false)

onMounted(() => {
  if (props.autoOpen) showLoginModal.value = true
})

const googleButton = ref<HTMLElement | null>(null)
const googleClientId = ref('')
let googleScriptPromise: Promise<void> | null = null

function loadGoogleScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if ((window as any).google?.accounts?.id) return Promise.resolve()
  if (!googleScriptPromise) {
    googleScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.defer = true
      script.onload = () => resolve()
      script.onerror = () => reject(new Error('Failed to load Google Identity Services'))
      document.head.appendChild(script)
    })
  }
  return googleScriptPromise
}

async function renderGoogleButton() {
  if (!googleClientId.value || !googleButton.value) return
  try {
    await loadGoogleScript()
    const google = (window as any).google
    if (!google?.accounts?.id) return
    google.accounts.id.initialize({
      client_id: googleClientId.value,
      callback: handleGoogleCredential,
      ux_mode: 'popup',
    })
    google.accounts.id.renderButton(googleButton.value, {
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      text: 'continue_with',
      width: 320,
    })
  } catch {
    // Fall back to email sign-in when Google Identity Services is unavailable.
  }
}

watch(
  [authConfig, showLoginModal],
  () => {
    googleClientId.value = (authConfig.value as { google_client_id?: string } | undefined)?.google_client_id ?? ''
    if (showLoginModal.value) {
      void nextTick(() => renderGoogleButton())
    }
  },
  { immediate: true }
)

async function handleGoogleCredential(response: { credential?: string }) {
  if (!response?.credential) return
  isLoggingIn.value = true
  loginError.value = ''
  try {
    const res = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: response.credential }),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Google sign-in failed'))
    }
    if (rememberEmail.value) localStorage.setItem('sq_remember_email', json?.data?.user?.email ?? '')
    await refetch()
    showLoginModal.value = false
  } catch (err: any) {
    loginError.value = err.message || t('Google sign-in failed')
  } finally {
    isLoggingIn.value = false
  }
}

const displayName = computed(
  () => user.value?.display_name || user.value?.email?.split('@')[0] || 'Researcher'
)

async function handleLogin() {
  if (!loginEmail.value) return
  if (loginPassword.value !== confirmPassword.value) {
    loginError.value = t('Passwords do not match')
    return
  }
  isLoggingIn.value = true
  loginError.value = ''
  try {
    if (mode.value === 'register') {
      await registerMutation.mutateAsync({
        email: loginEmail.value,
        password: loginPassword.value,
        display_name: fullName.value.trim(),
        username: username.value.trim(),
      })
    } else {
      await loginMutation.mutateAsync({
        email: loginEmail.value,
        password: loginPassword.value,
      })
    }
    if (rememberEmail.value) localStorage.setItem('sq_remember_email', loginEmail.value)
    else localStorage.removeItem('sq_remember_email')
    await refetch()
    showLoginModal.value = false
  } catch (err: any) {
    loginError.value = err.message || t('Login failed')
  } finally {
    isLoggingIn.value = false
  }
}

function handleForgotPassword() {
  loginError.value = t('Password reset is not available yet.')
}

function closeModal() {
  showLoginModal.value = false
  emit('close')
}

function openAuth() {
  mode.value = 'login'
  loginError.value = ''
  showPassword.value = false
  showConfirmPassword.value = false
  showLoginModal.value = true
}

function switchMode() {
  mode.value = mode.value === 'login' ? 'register' : 'login'
  loginError.value = ''
  loginEmail.value = ''
  loginPassword.value = ''
  confirmPassword.value = ''
  fullName.value = ''
  username.value = ''
  showPassword.value = false
  showConfirmPassword.value = false
}

async function handleLogout() {
  await logoutMutation.mutateAsync()
  queryClient.setQueryData(['auth', 'me'], null)
  await refetch()
}
</script>

<template>
  <div class="flex items-center gap-2" :class="hideTrigger ? 'hidden' : ''">
    <template v-if="user">
      <span class="hidden max-w-[160px] truncate text-xs text-secondary sm:inline">
        {{ t('Welcome ') }}<span class="font-semibold text-primary">{{ displayName }}</span>
      </span>
      <button
        type="button"
        class="flex h-8 w-8 items-center justify-center rounded-sm border border-subtle bg-surface text-secondary transition-colors hover:border-danger/40 hover:bg-danger/15 hover:text-danger cursor-pointer"
        :aria-label="t('Sign Out')"
        :title="t('Sign Out')"
        @click="handleLogout"
      >
        <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      </button>
    </template>
    <template v-else>
      <Button
        v-if="variant === 'profile'"
        type="button"
        variant="primary"
        @click="openAuth"
      >
        {{ t('Login') }}
      </Button>
      <Button
        v-else-if="variant === 'cta'"
        type="button"
        variant="primary"
        @click="openAuth"
      >
        {{ t('Sign In') }}
      </Button>
      <Button
        v-else
        type="button"
        variant="primary"
        @click="openAuth"
      >
        {{ t('Sign In') }}
      </Button>
    </template>

    <Teleport to="body">
      <div
        v-if="showLoginModal"
        class="fixed inset-0 z-[3000] flex items-center justify-center bg-black/75 p-4"
        @click.self="closeModal"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="login-modal-title"
          class="relative grid max-h-[92dvh] w-full max-w-4xl overflow-hidden rounded-lg border border-subtle bg-surface text-primary shadow-popover lg:grid-cols-[0.95fr_1.05fr]"
        >
          <button
            type="button"
            :aria-label="t('Close')"
            class="absolute right-4 top-4 z-30 flex h-9 w-9 items-center justify-center rounded-sm border border-subtle bg-page text-secondary transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer"
            @click="closeModal"
          >
            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>

          <div class="relative hidden h-full min-h-0 flex-col justify-between overflow-hidden border-r border-subtle bg-page p-8 text-primary lg:flex xl:p-10">
            <div class="relative z-10">
              <img
                src="/SQAlogo.png"
                alt="SiamQuantum Atlas"
                class="h-12 w-auto object-contain"
                width="1614"
                height="1030"
                decoding="async"
              />
            </div>

            <div class="relative z-10 mt-auto space-y-2">
              <h3 class="max-w-[420px] text-3xl font-semibold leading-tight tracking-tight text-primary xl:text-4xl m-0">
                <span class="block">{{ t('See every quantum signal.') }}</span>
                <span class="block text-accent">{{ t('Decide with confidence.') }}</span>
              </h3>
            </div>
          </div>

          <div class="flex h-full flex-col overflow-y-auto bg-surface p-6 sm:p-9 lg:p-10">
            <div class="mx-auto my-auto w-full max-w-[360px]">
              <img
                src="/SQAlogo.png"
                alt="SiamQuantum Atlas"
                class="mb-6 h-10 w-auto object-contain lg:hidden"
                width="1614"
                height="1030"
                decoding="async"
              />

              <h2 id="login-modal-title" class="m-0 text-2xl font-semibold tracking-tight text-primary sm:text-3xl">
                {{ mode === 'register' ? t('Sign up') : t('Sign In') }}
              </h2>
              <p class="mt-2 text-sm leading-6 text-secondary">
                {{ mode === 'register' ? t('Free signup and workspace setup in under 2 minutes.') : t('Sign in to access your corpus and AI quality workspace.') }}
              </p>

              <Alert v-if="loginError" variant="danger" class="mt-5">
                {{ loginError }}
              </Alert>

              <div v-if="googleClientId" class="mt-6">
                <div ref="googleButton" class="flex w-full justify-center overflow-hidden rounded-md" />
                <div class="mt-5 flex items-center gap-3 text-xs font-medium text-muted">
                  <span class="h-px flex-1 bg-subtle" />
                  {{ t('or continue with email') }}
                  <span class="h-px flex-1 bg-subtle" />
                </div>
              </div>

              <form @submit.prevent="handleLogin" class="mt-6 space-y-4">
                <template v-if="mode === 'register'">
                  <div>
                    <label for="login-fullname" class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Full name') }}</label>
                    <input
                      id="login-fullname"
                      v-model="fullName"
                      type="text"
                      name="name"
                      autocomplete="name"
                      class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-accent"
                      :placeholder="t('e.g. Kamol Theeraphat')"
                    />
                  </div>
                  <div>
                    <label for="login-username" class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Username') }}</label>
                    <input
                      id="login-username"
                      v-model="username"
                      type="text"
                      name="username"
                      autocomplete="username"
                      class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-accent"
                      :placeholder="t('e.g. phim_thira')"
                    />
                  </div>
                </template>

                <div>
                  <label for="login-email" class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Email') }}</label>
                  <input
                    id="login-email"
                    v-model="loginEmail"
                    type="email"
                    name="email"
                    autocomplete="email"
                    required
                    class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-accent"
                    placeholder="you@company.com"
                  />
                </div>
                <div>
                  <label for="login-password" class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Password') }}</label>
                  <div class="relative">
                    <input
                      id="login-password"
                      v-model="loginPassword"
                      :type="showPassword ? 'text' : 'password'"
                      name="password"
                      :autocomplete="mode === 'register' ? 'new-password' : 'current-password'"
                      required
                      class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 pr-11 text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-accent"
                      :placeholder="t('At least 8 characters')"
                    />
                    <button
                      type="button"
                      class="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-sm text-muted transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer"
                      :aria-label="showPassword ? t('Hide password') : t('Show password')"
                      @click="showPassword = !showPassword"
                    >
                      <svg v-if="!showPassword" class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
                        <circle cx="12" cy="12" r="2.5" />
                      </svg>
                      <svg v-else class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="m3 3 18 18" />
                        <path d="M10.6 6.2A10.8 10.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.1 3.8" />
                        <path d="M6.2 6.7A17.4 17.4 0 0 0 2 12s3.5 6 10 6a10.7 10.7 0 0 0 4.4-.9" />
                      </svg>
                    </button>
                  </div>
                </div>
                <div>
                  <label for="login-confirm-password" class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Confirm password') }}</label>
                  <div class="relative">
                    <input
                      id="login-confirm-password"
                      v-model="confirmPassword"
                      :type="showConfirmPassword ? 'text' : 'password'"
                      name="confirm-password"
                      autocomplete="new-password"
                      required
                      class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 pr-11 text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-accent"
                      :placeholder="t('Re-enter your password')"
                    />
                    <button
                      type="button"
                      class="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-sm text-muted transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer"
                      :aria-label="showConfirmPassword ? t('Hide password') : t('Show password')"
                      @click="showConfirmPassword = !showConfirmPassword"
                    >
                      <svg v-if="!showConfirmPassword" class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
                        <circle cx="12" cy="12" r="2.5" />
                      </svg>
                      <svg v-else class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="m3 3 18 18" />
                        <path d="M10.6 6.2A10.8 10.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.1 3.8" />
                        <path d="M6.2 6.7A17.4 17.4 0 0 0 2 12s3.5 6 10 6a10.7 10.7 0 0 0 4.4-.9" />
                      </svg>
                    </button>
                  </div>
                </div>

                <div class="flex items-center justify-between gap-3">
                  <label class="flex cursor-pointer items-center gap-2 text-xs text-secondary">
                    <input
                      v-model="rememberEmail"
                      type="checkbox"
                      class="h-4 w-4 rounded border-subtle accent-accent"
                    />
                    {{ t('Remember me') }}
                  </label>
                  <button
                    v-if="mode === 'login'"
                    type="button"
                    class="text-xs font-medium text-accent transition-colors hover:text-accent-hover cursor-pointer"
                    @click="handleForgotPassword"
                  >
                    {{ t('Forgot password?') }}
                  </button>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  class="w-full h-10"
                  :disabled="isLoggingIn"
                >
                  <span v-if="isLoggingIn" class="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  <span>{{ isLoggingIn ? t('Signing in...') : mode === 'register' ? t('Sign up free') : t('Sign In') }}</span>
                </Button>

                <div class="pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    class="w-full"
                    @click="switchMode"
                  >
                    {{ mode === 'register' ? t('Already have an account? Sign in') : t('Don’t have an account? Sign up free') }}
                  </Button>
                </div>
              </form>

              <p class="mt-6 flex items-center justify-center gap-2 text-[11px] text-muted">
                <span>© 2026 SiamQuantum</span>
                <span>{{ t('All rights reserved') }}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

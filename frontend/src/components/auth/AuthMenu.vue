<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import {
  useAuthConfigQuery,
  useAuthUserQuery,
  useForgotPasswordMutation,
  useLocalLoginMutation,
  useLocalLogoutMutation,
  useLocalRegisterMutation,
  useResetPasswordMutation,
} from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Button from '@/components/ui/Button.vue'
import GoogleSignInButton from '@/components/auth/GoogleSignInButton.vue'
import { t } from '@/composables/useLocale'

type AuthMode = 'login' | 'register' | 'forgot' | 'reset'

const props = withDefaults(
  defineProps<{
    variant?: 'default' | 'profile' | 'cta'
    autoOpen?: boolean
    hideTrigger?: boolean
    initialMode?: AuthMode
    initialToken?: string
  }>(),
  {
    variant: 'default',
    autoOpen: false,
    hideTrigger: false,
    initialMode: 'login',
    initialToken: '',
  }
)

const emit = defineEmits<{ (e: 'close'): void }>()

const queryClient = useQueryClient()
const { data: user, refetch } = useAuthUserQuery()
const { data: authConfig } = useAuthConfigQuery()
const loginMutation = useLocalLoginMutation()
const registerMutation = useLocalRegisterMutation()
const logoutMutation = useLocalLogoutMutation()
const forgotMutation = useForgotPasswordMutation()
const resetMutation = useResetPasswordMutation()

const storedEmail =
  typeof localStorage !== 'undefined' ? localStorage.getItem('sq_remember_email') ?? '' : ''

const showLoginModal = ref(false)
const mode = ref<AuthMode>(props.initialMode)
const resetToken = ref(props.initialToken)
const hasPrefilledToken = ref(Boolean(props.initialToken))

watch(
  () => props.initialMode,
  (nextMode) => {
    mode.value = nextMode
  }
)

watch(
  () => props.initialToken,
  (nextToken) => {
    resetToken.value = nextToken ?? ''
    hasPrefilledToken.value = Boolean(nextToken)
  }
)
const loginEmail = ref(storedEmail)
const rememberEmail = ref(Boolean(storedEmail))
const loginPassword = ref('')
const confirmPassword = ref('')
const fullName = ref('')
const username = ref('')
const loginError = ref('')
const infoMessage = ref('')
const successMessage = ref('')
const isLoggingIn = ref(false)
const showPassword = ref(false)
const showConfirmPassword = ref(false)

onMounted(() => {
  if (props.autoOpen) showLoginModal.value = true
})

const googleClientId = computed(() => authConfig.value?.google_client_id ?? '')

async function handleGoogleCredential(credential: string) {
  if (!credential) return
  isLoggingIn.value = true
  loginError.value = ''
  try {
    const res = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential }),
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
  () => user.value?.display_name || user.value?.email?.split('@')[0] || t('Researcher')
)

async function handleForgotSubmit() {
  const email = loginEmail.value.trim()
  if (!email) return
  isLoggingIn.value = true
  loginError.value = ''
  infoMessage.value = ''
  successMessage.value = ''
  try {
    const res = await forgotMutation.mutateAsync({ email })
    if (res.reset_token) {
      resetToken.value = res.reset_token
      hasPrefilledToken.value = true
      mode.value = 'reset'
    } else {
      hasPrefilledToken.value = false
      infoMessage.value = t('Check your email for a reset link.')
    }
  } catch (err: unknown) {
    loginError.value = err instanceof Error ? err.message : t('Failed to send reset instructions')
  } finally {
    isLoggingIn.value = false
  }
}

async function handleResetSubmit() {
  const token = resetToken.value.trim()
  if (!token) {
    loginError.value = t('Reset token is required')
    return
  }
  if (loginPassword.value.length < 6) {
    loginError.value = t('Password must be at least 6 characters')
    return
  }
  if (loginPassword.value !== confirmPassword.value) {
    loginError.value = t('Passwords do not match')
    return
  }
  isLoggingIn.value = true
  loginError.value = ''
  infoMessage.value = ''
  successMessage.value = ''
  try {
    await resetMutation.mutateAsync({
      token,
      password: loginPassword.value,
    })
    mode.value = 'login'
    loginPassword.value = ''
    confirmPassword.value = ''
    resetToken.value = ''
    showPassword.value = false
    showConfirmPassword.value = false
    successMessage.value = t('Password updated. Sign in with your new password.')
  } catch (err: unknown) {
    loginError.value = err instanceof Error ? err.message : t('Failed to reset password')
  } finally {
    isLoggingIn.value = false
  }
}

async function handleLogin() {
  if (mode.value === 'forgot') {
    await handleForgotSubmit()
    return
  }
  if (mode.value === 'reset') {
    await handleResetSubmit()
    return
  }
  if (!loginEmail.value) return
  if (mode.value === 'register' && loginPassword.value !== confirmPassword.value) {
    loginError.value = t('Passwords do not match')
    return
  }
  isLoggingIn.value = true
  loginError.value = ''
  infoMessage.value = ''
  successMessage.value = ''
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
  mode.value = 'forgot'
  loginError.value = ''
  infoMessage.value = ''
  successMessage.value = ''
}

function goToResetMode() {
  mode.value = 'reset'
  hasPrefilledToken.value = Boolean(resetToken.value.trim())
  loginError.value = ''
  infoMessage.value = ''
  successMessage.value = ''
}

function backToSignIn() {
  mode.value = 'login'
  loginError.value = ''
  infoMessage.value = ''
  successMessage.value = ''
  loginPassword.value = ''
  confirmPassword.value = ''
  showPassword.value = false
  showConfirmPassword.value = false
}

function closeModal() {
  showLoginModal.value = false
  emit('close')
}

function openAuth() {
  mode.value = props.initialMode
  resetToken.value = props.initialToken ?? ''
  hasPrefilledToken.value = Boolean(props.initialToken)
  loginError.value = ''
  infoMessage.value = ''
  successMessage.value = ''
  showPassword.value = false
  showConfirmPassword.value = false
  showLoginModal.value = true
}

function switchMode() {
  mode.value = mode.value === 'login' ? 'register' : 'login'
  loginError.value = ''
  infoMessage.value = ''
  successMessage.value = ''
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
      <RouterLink
        :to="user.handle ? '/u/' + encodeURIComponent(user.handle) : '/profile'"
        class="inline-flex min-h-10 items-center rounded-sm border border-subtle bg-surface px-3 py-1 text-xs font-medium text-secondary transition-colors hover:border-accent/40 hover:text-primary"
      >
        {{ t('Your profile') }}
      </RouterLink>
      <RouterLink
        to="/settings/profile"
        class="inline-flex min-h-10 items-center rounded-sm border border-subtle bg-surface px-3 py-1 text-xs font-medium text-secondary transition-colors hover:border-accent/40 hover:text-primary"
      >
        {{ t('Settings') }}
      </RouterLink>
      <button
        type="button"
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-subtle bg-surface text-secondary transition-colors hover:border-danger/40 hover:bg-danger/15 hover:text-danger cursor-pointer"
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
        class="fixed inset-0 z-[3000] flex items-center justify-center overflow-y-auto bg-black/75 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1rem,env(safe-area-inset-top))]"
        @click.self="closeModal"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="login-modal-title"
          class="relative flex max-h-[90dvh] w-full max-w-4xl min-w-0 flex-col overflow-hidden rounded-lg border border-subtle bg-surface text-primary shadow-popover lg:flex-row"
        >
          <button
            type="button"
            :aria-label="t('Close')"
            class="absolute right-4 top-4 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-subtle bg-page text-secondary transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer"
            @click="closeModal"
          >
            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>

          <div class="relative hidden min-h-0 w-[47%] shrink-0 flex-col justify-between overflow-hidden border-r border-subtle bg-page p-8 text-primary lg:flex xl:p-10">
            <img
              src="/hero-aurora-1200.webp"
              srcset="/hero-aurora-1200.webp 1x, /hero-aurora-2400.webp 2x"
              alt=""
              aria-hidden="true"
              class="absolute inset-0 h-full w-full object-cover object-center pointer-events-none select-none"
              width="1200"
              height="900"
              decoding="async"
            />
            <div class="absolute inset-0 auth-hero-scrim" aria-hidden="true" />

            <div class="relative z-10">
              <img
                src="/SQAlogo.png"
                :alt="t('SiamQuantum Atlas')"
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

          <div class="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-surface p-5 sm:p-9 lg:p-10">
            <div class="mx-auto my-auto w-full min-w-0 max-w-[360px]">
              <img
                src="/SQAlogo.png"
                :alt="t('SiamQuantum Atlas')"
                class="mb-6 h-10 w-auto object-contain lg:hidden"
                width="1614"
                height="1030"
                decoding="async"
              />

              <h2 id="login-modal-title" class="m-0 text-2xl font-semibold tracking-tight text-primary sm:text-3xl">
                {{
                  mode === 'register'
                    ? t('Sign up')
                    : mode === 'forgot'
                      ? t('Forgot password')
                      : mode === 'reset'
                        ? t('Reset password')
                        : t('Sign In')
                }}
              </h2>
              <p class="mt-2 text-sm leading-6 text-secondary">
                {{
                  mode === 'register'
                    ? t('Free signup and workspace setup in under 2 minutes.')
                    : mode === 'forgot'
                      ? t('Enter your email to receive password reset instructions.')
                      : mode === 'reset'
                        ? t('Enter your reset token and choose a new password.')
                        : t('Sign in to access your corpus and AI quality workspace.')
                }}
              </p>

              <Alert v-if="loginError" variant="danger" class="mt-5">
                {{ loginError }}
              </Alert>
              <Alert v-if="successMessage" variant="success" class="mt-5">
                {{ successMessage }}
              </Alert>
              <Alert v-if="infoMessage" variant="info" class="mt-5">
                {{ infoMessage }}
              </Alert>

              <div v-if="googleClientId && (mode === 'login' || mode === 'register')" class="mt-6">
                <GoogleSignInButton
                  :client-id="googleClientId"
                  class="mx-auto"
                  @credential="handleGoogleCredential"
                />
                <div class="mt-5 flex items-center gap-3 text-xs font-medium text-muted">
                  <span class="h-px flex-1 bg-subtle" />
                  {{ t('or continue with email') }}
                  <span class="h-px flex-1 bg-subtle" />
                </div>
              </div>

              <form @submit.prevent="handleLogin" class="mt-6 space-y-4">
                <template v-if="mode === 'forgot'">
                  <div>
                    <label for="forgot-email" class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Email') }}</label>
                    <input
                      id="forgot-email"
                      v-model="loginEmail"
                      type="email"
                      name="email"
                      autocomplete="email"
                      required
                      class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-accent"
                      :placeholder="t('you@company.com')"
                    />
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    class="h-10 w-full min-h-10"
                    :disabled="isLoggingIn"
                  >
                    <span v-if="isLoggingIn" class="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>{{ isLoggingIn ? t('Sending...') : t('Send reset instructions') }}</span>
                  </Button>

                  <div class="flex flex-col gap-2 pt-1">
                    <Button
                      type="button"
                      variant="ghost"
                      class="w-full"
                      @click="goToResetMode"
                    >
                      {{ t('Have a reset token? Enter it') }}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      class="w-full"
                      @click="backToSignIn"
                    >
                      {{ t('Back to sign in') }}
                    </Button>
                  </div>
                </template>

                <template v-else-if="mode === 'reset'">
                  <div v-if="!hasPrefilledToken">
                    <label for="reset-token" class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Reset token') }}</label>
                    <input
                      id="reset-token"
                      v-model="resetToken"
                      type="text"
                      name="reset-token"
                      autocomplete="one-time-code"
                      required
                      class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-accent"
                      :placeholder="t('Paste reset token')"
                    />
                  </div>
                  <div>
                    <label for="reset-password" class="mb-1.5 block text-xs font-medium text-secondary">{{ t('New password') }}</label>
                    <div class="relative">
                      <input
                        id="reset-password"
                        v-model="loginPassword"
                        :type="showPassword ? 'text' : 'password'"
                        name="new-password"
                        autocomplete="new-password"
                        minlength="6"
                        required
                        class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 pr-11 text-base md:text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-accent"
                        :placeholder="t('At least 6 characters')"
                      />
                      <button
                        type="button"
                        class="absolute right-0 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border-0 bg-transparent text-muted transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer"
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
                    <label for="reset-confirm-password" class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Confirm new password') }}</label>
                    <div class="relative">
                      <input
                        id="reset-confirm-password"
                        v-model="confirmPassword"
                        :type="showConfirmPassword ? 'text' : 'password'"
                        name="confirm-new-password"
                        autocomplete="new-password"
                        minlength="6"
                        required
                        class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 pr-11 text-base md:text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-accent"
                        :placeholder="t('Re-enter your new password')"
                      />
                      <button
                        type="button"
                        class="absolute right-0 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border-0 bg-transparent text-muted transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer"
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

                  <Button
                    type="submit"
                    variant="primary"
                    class="h-10 w-full min-h-10"
                    :disabled="isLoggingIn"
                  >
                    <span v-if="isLoggingIn" class="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>{{ isLoggingIn ? t('Updating password...') : t('Reset password') }}</span>
                  </Button>

                  <div class="flex flex-col gap-2 pt-1">
                    <Button
                      type="button"
                      variant="ghost"
                      class="w-full"
                      @click="backToSignIn"
                    >
                      {{ t('Back to sign in') }}
                    </Button>
                  </div>
                </template>

                <template v-else>
                <template v-if="mode === 'register'">
                  <div>
                    <label for="login-fullname" class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Full name') }}</label>
                    <input
                      id="login-fullname"
                      v-model="fullName"
                      type="text"
                      name="name"
                      autocomplete="name"
                      class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-accent"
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
                      class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-accent"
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
                    class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-accent"
                    :placeholder="t('you@company.com')"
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
                      class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 pr-11 text-base md:text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-accent"
                      :placeholder="t('At least 8 characters')"
                    />
                    <button
                      type="button"
                      class="absolute right-0 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border-0 bg-transparent text-muted transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer"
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
                <div v-if="mode === 'register'">
                  <label for="login-confirm-password" class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Confirm password') }}</label>
                  <div class="relative">
                    <input
                      id="login-confirm-password"
                      v-model="confirmPassword"
                      :type="showConfirmPassword ? 'text' : 'password'"
                      name="confirm-password"
                      autocomplete="new-password"
                      required
                      class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 pr-11 text-base md:text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-accent"
                      :placeholder="t('Re-enter your password')"
                    />
                    <button
                      type="button"
                      class="absolute right-0 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border-0 bg-transparent text-muted transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer"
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
                  <label class="flex min-h-10 cursor-pointer items-center gap-2 text-xs text-secondary">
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
                    class="inline-flex min-h-10 shrink-0 items-center text-xs font-medium text-accent transition-colors hover:text-accent-hover cursor-pointer"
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

                <div class="flex flex-col gap-2 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    class="w-full"
                    @click="switchMode"
                  >
                    {{ mode === 'register' ? t('Already have an account? Sign in') : t('Don’t have an account? Sign up free') }}
                  </Button>
                </div>
                </template>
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

<style scoped>
.auth-hero-scrim {
  background:
    radial-gradient(
      120% 90% at 0% 50%,
      color-mix(in srgb, var(--sqa-canvas) 55%, transparent),
      transparent 62%
    ),
    linear-gradient(
      to bottom,
      color-mix(in srgb, var(--sqa-canvas) 92%, transparent) 0%,
      color-mix(in srgb, var(--sqa-canvas) 32%, transparent) 30%,
      color-mix(in srgb, var(--sqa-canvas) 10%, transparent) 52%,
      color-mix(in srgb, var(--sqa-canvas) 82%, transparent) 78%,
      color-mix(in srgb, var(--sqa-canvas) 100%, transparent) 100%
    );
}
</style>

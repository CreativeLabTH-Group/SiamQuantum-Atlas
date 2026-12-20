<script lang="ts">
import { t } from '@/composables/useLocale'
interface GoogleCredentialResponse {
  credential?: string
}

interface GoogleAccountsId {
  initialize: (options: {
    client_id: string
    callback: (response: GoogleCredentialResponse) => void
    ux_mode: 'popup'
  }) => void
  renderButton: (
    parent: HTMLElement,
    options: {
      theme: 'filled_black'
      shape: 'pill'
      size: 'large'
      text: 'continue_with'
      width: number
    }
  ) => void
}

interface GoogleGlobal {
  accounts?: {
    id?: GoogleAccountsId
  }
}

let googleScriptPromise: Promise<void> | null = null

function loadGoogleScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if ((window as unknown as { google?: GoogleGlobal }).google?.accounts?.id) {
    return Promise.resolve()
  }
  if (!googleScriptPromise) {
    googleScriptPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.defer = true
      script.onload = () => resolve()
      script.onerror = () => {
        googleScriptPromise = null
        script.remove()
        reject(new Error(t('Failed to load Google Identity Services')))
      }
      document.head.appendChild(script)
    })
  }
  return googleScriptPromise
}
</script>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'

const props = defineProps<{ clientId: string }>()
const emit = defineEmits<{ (e: 'credential', credential: string): void }>()

const rootRef = ref<HTMLElement | null>(null)
const buttonRef = ref<HTMLElement | null>(null)

let resizeObserver: ResizeObserver | null = null
let lastWidth = 0
let renderToken = 0

function measureWidth(): number {
  const width = rootRef.value?.clientWidth ?? 0
  if (width <= 0) return 320
  return Math.min(400, Math.max(200, Math.floor(width)))
}

async function renderButton(): Promise<void> {
  const token = ++renderToken
  const target = buttonRef.value
  if (!target) return
  if (!props.clientId) {
    target.replaceChildren()
    lastWidth = 0
    return
  }
  const width = measureWidth()
  lastWidth = width
  try {
    await loadGoogleScript()
    if (token !== renderToken) return
    const google = (window as unknown as { google?: GoogleGlobal }).google
    if (!google?.accounts?.id) return
    google.accounts.id.initialize({
      client_id: props.clientId,
      callback: (response) => {
        if (response?.credential) emit('credential', response.credential)
      },
      ux_mode: 'popup',
    })
    target.replaceChildren()
    google.accounts.id.renderButton(target, {
      theme: 'filled_black',
      shape: 'pill',
      size: 'large',
      text: 'continue_with',
      width,
    })
  } catch (err) {
    console.warn('Google Identity Services unavailable; falling back to email sign-in.', err)
  }
}

watch(
  () => props.clientId,
  () => {
    void renderButton()
  }
)

onMounted(() => {
  void renderButton()
  const root = rootRef.value
  if (!root || typeof ResizeObserver === 'undefined') return
  resizeObserver = new ResizeObserver(() => {
    if (!props.clientId) return
    const width = measureWidth()
    if (Math.abs(width - lastWidth) > 1) {
      void renderButton()
    }
  })
  resizeObserver.observe(root)
})

onUnmounted(() => {
  renderToken += 1
  resizeObserver?.disconnect()
  resizeObserver = null
})
</script>

<template>
  <div ref="rootRef" class="sqa-google-signin">
    <div ref="buttonRef" class="sqa-google-signin__mount" />
  </div>
</template>

<style scoped>
.sqa-google-signin {
  --sqa-gsi-surface: #202124;
  position: relative;
  z-index: 0;
  isolation: isolate;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  max-width: 360px;
  height: 40px;
  border-radius: 9999px;
  overflow: hidden;
  background-color: var(--sqa-gsi-surface);
  color-scheme: light;
}

.sqa-google-signin__mount {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
}

.sqa-google-signin :deep(iframe) {
  border: 0 !important;
  border-radius: 9999px !important;
  display: block;
  margin: 0 auto;
  background: transparent !important;
  color-scheme: light;
}
</style>

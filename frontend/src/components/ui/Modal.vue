<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { t } from '@/composables/useLocale'

const props = withDefaults(
  defineProps<{
    open?: boolean
    modelValue?: boolean
    title?: string
    description?: string
    size?: 'sm' | 'md' | 'lg' | 'xl'
    closeOnBackdrop?: boolean
    closeOnEsc?: boolean
  }>(),
  {
    open: undefined,
    modelValue: undefined,
    title: '',
    description: '',
    size: 'md',
    closeOnBackdrop: true,
    closeOnEsc: true,
  }
)

const emit = defineEmits<{
  'update:open': [value: boolean]
  'update:modelValue': [value: boolean]
  close: []
}>()

const isOpen = computed(() => Boolean(props.open ?? props.modelValue))

const sizeClasses = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
} as const

function closeModal() {
  emit('update:open', false)
  emit('update:modelValue', false)
  emit('close')
}

function handleBackdropClick() {
  if (props.closeOnBackdrop) {
    closeModal()
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.closeOnEsc && isOpen.value) {
    closeModal()
  }
}

watch(
  isOpen,
  (active) => {
    if (typeof window === 'undefined') return
    if (active) {
      window.addEventListener('keydown', handleKeydown)
    } else {
      window.removeEventListener('keydown', handleKeydown)
    }
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeydown)
  }
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="isOpen"
      class="fixed inset-0 z-50 flex items-end justify-center bg-page/80 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      :aria-label="title || undefined"
      @click.self="handleBackdropClick"
    >
      <div
        class="w-full rounded-t-2xl sm:rounded-lg border border-subtle bg-surface-card text-primary shadow-overlay flex flex-col max-h-[90dvh]"
        :class="sizeClasses[size]"
      >
        <header
          v-if="title || description || $slots.header"
          class="flex items-start justify-between gap-4 border-b border-subtle px-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-4 sm:px-5"
        >
          <div class="min-w-0">
            <slot name="header">
              <h2 v-if="title" class="text-base font-medium text-primary m-0">
                {{ title }}
              </h2>
              <p v-if="description" class="mt-1 text-xs text-secondary m-0">
                {{ description }}
              </p>
            </slot>
          </div>
          <button
            type="button"
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-secondary transition-colors hover:bg-surface-hover hover:text-primary cursor-pointer border-0 bg-transparent"
            :aria-label="t('Close modal')"
            @click="closeModal"
          >
            <X class="h-4 w-4" />
          </button>
        </header>

        <div class="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <slot />
        </div>

        <footer
          v-if="$slots.footer"
          class="flex flex-col-reverse gap-2 border-t border-subtle px-4 py-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-5 [&>*]:w-full sm:[&>*]:w-auto [&_button]:min-h-10"
        >
          <slot name="footer" />
        </footer>
      </div>
    </div>
  </Teleport>
</template>

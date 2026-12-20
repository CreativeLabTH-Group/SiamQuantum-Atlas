<script setup lang="ts">
import { computed, onBeforeUnmount, useId, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { t } from '@/composables/useLocale'

const props = withDefaults(
  defineProps<{
    open?: boolean
    modelValue?: boolean
    title?: string
    description?: string
    size?: 'sm' | 'md' | 'lg'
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
const titleId = `slide-over-title-${useId()}`

const sizeClasses = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
} as const

function closeDrawer() {
  emit('update:open', false)
  emit('update:modelValue', false)
  emit('close')
}

function handleBackdropClick() {
  if (props.closeOnBackdrop) {
    closeDrawer()
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.closeOnEsc && isOpen.value) {
    closeDrawer()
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
    <div v-if="isOpen" class="fixed inset-0 z-[1500]">
      <div
        class="absolute inset-0 bg-sqa-canvas/80 backdrop-blur-sm"
        aria-hidden="true"
        @click="handleBackdropClick"
      />
      <aside
        class="absolute inset-y-0 right-0 z-[1600] flex w-full flex-col border-l border-sqa-border bg-sqa-surface-card text-sqa-text-primary shadow-overlay"
        :class="sizeClasses[size]"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="title ? titleId : undefined"
        :aria-label="title ? undefined : t('Drawer')"
      >
        <header
          v-if="title || description || $slots.header"
          class="flex shrink-0 items-start justify-between gap-4 border-b border-sqa-border px-5 py-4"
        >
          <div class="min-w-0">
            <slot name="header">
              <h2
                v-if="title"
                :id="titleId"
                class="m-0 text-base font-semibold tracking-tight text-sqa-text-primary"
              >
                {{ title }}
              </h2>
              <p v-if="description" class="mt-1 mb-0 text-xs leading-relaxed text-sqa-text-secondary">
                {{ description }}
              </p>
            </slot>
          </div>
          <button
            type="button"
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-0 bg-transparent text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer focus:outline-none focus:ring-2 focus:ring-sqa-blue/40"
            :aria-label="t('Close drawer')"
            @click="closeDrawer"
          >
            <X class="h-4 w-4" />
          </button>
        </header>

        <div class="flex-1 overflow-y-auto px-5 py-5">
          <slot />
        </div>

        <footer
          v-if="$slots.footer"
          class="flex shrink-0 items-center justify-end gap-2 border-t border-sqa-border px-5 py-4"
        >
          <slot name="footer" />
        </footer>
      </aside>
    </div>
  </Teleport>
</template>

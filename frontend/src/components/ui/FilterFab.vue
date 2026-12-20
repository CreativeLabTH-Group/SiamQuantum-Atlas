<script setup lang="ts">
import { t } from '@/composables/useLocale'

defineProps<{ count?: number }>()
const emit = defineEmits<{ (e: 'toggle'): void }>()
</script>

<template>
  <button
    type="button"
    class="pointer-events-auto relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-subtle bg-surface text-secondary shadow-popover transition-colors hover:bg-surface-hover hover:text-primary lg:hidden"
    :aria-label="t('Filters')"
    @click="emit('toggle')"
  >
    <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4 6h16M7 12h10M10 18h4" />
    </svg>
    <span v-if="count" class="absolute right-2 top-2 h-2 w-2 rounded-full bg-accent" />
  </button>
</template>

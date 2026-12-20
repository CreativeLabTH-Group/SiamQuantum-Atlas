<script setup lang="ts">
import { t } from '@/composables/useLocale'

withDefaults(
  defineProps<{
    title?: string
    description?: string
  }>(),
  {
    title: '',
    description: '',
  }
)
</script>

<template>
  <div class="flex flex-col items-center justify-center rounded-md border border-subtle bg-surface px-4 py-10 text-center">
    <p class="text-sm font-medium text-secondary m-0">{{ title || t('No data available') }}</p>
    <p v-if="description" class="mt-1 text-xs text-muted m-0 max-w-md">{{ description }}</p>
    <div v-if="$slots.action" class="mt-4">
      <slot name="action" />
    </div>
  </div>
</template>

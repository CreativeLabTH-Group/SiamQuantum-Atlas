<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: 'text' | 'card' | 'circle'
    width?: string
    height?: string
  }>(),
  {
    variant: 'text',
    width: 'w-full',
    height: 'h-4',
  }
)
</script>

<template>
  <div
    v-if="variant === 'text'"
    :class="[width, height]"
    class="animate-pulse bg-surface-hover rounded-sm"
  />
  <div
    v-else-if="variant === 'circle'"
    :class="[width || 'w-10', height || 'h-10']"
    class="animate-pulse bg-surface-hover rounded-full"
  />
  <div
    v-else
    class="animate-pulse w-full h-32 rounded-md border border-subtle bg-surface p-4 space-y-3"
  >
    <div class="w-1/3 h-4 bg-surface-hover rounded-sm" />
    <div class="w-2/3 h-8 bg-surface-hover rounded-sm" />
    <div class="w-1/2 h-3 bg-surface-hover rounded-sm" />
  </div>
</template>

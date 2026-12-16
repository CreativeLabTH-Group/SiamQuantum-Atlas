<script setup lang="ts">
withDefaults(
  defineProps<{
    maxWidth?: 'default' | 'wide'
  }>(),
  {
    maxWidth: 'default',
  }
)
</script>

<template>
  <div class="min-h-full w-full bg-page text-primary">
    <div
      class="mx-auto w-full px-4 py-6 sm:px-6 lg:px-8"
      :class="maxWidth === 'wide' ? 'max-w-[1280px]' : 'max-w-[1100px]'"
    >
      <slot />
    </div>
  </div>
</template>

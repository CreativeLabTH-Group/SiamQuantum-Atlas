<script setup lang="ts">
withDefaults(
  defineProps<{
    maxWidth?: 'default' | 'wide' | 'full'
  }>(),
  {
    maxWidth: 'default',
  }
)
</script>

<template>
  <div class="min-h-full w-full bg-page text-sqa-text-primary">
    <div
      class="w-full px-4 sm:px-6 lg:px-10 py-8"
      :class="
        maxWidth === 'full'
          ? 'max-w-none'
          : maxWidth === 'wide'
            ? 'mx-auto max-w-[1280px]'
            : 'mx-auto max-w-[1280px]'
      "
    >
      <slot />
    </div>
  </div>
</template>

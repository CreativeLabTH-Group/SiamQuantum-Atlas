<script setup lang="ts">
withDefaults(
  defineProps<{
    title?: string
    subtitle?: string
    hoverable?: boolean
    padding?: 'default' | 'compact' | 'none'
    customClass?: string
  }>(),
  {
    title: '',
    subtitle: '',
    hoverable: false,
    padding: 'default',
    customClass: '',
  }
)
</script>

<template>
  <div
    class="rounded-md border border-subtle bg-surface text-primary flex flex-col gap-4"
    :class="[
      padding === 'default' ? 'p-4 sm:p-5' : padding === 'compact' ? 'p-3.5' : 'p-0',
      hoverable ? 'transition-colors hover:bg-surface-hover' : '',
      customClass,
    ]"
  >
    <header v-if="title || $slots.header || $slots['header-right']" class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <slot name="header">
          <h2 class="text-base font-semibold text-primary m-0 truncate">
            {{ title }}
          </h2>
          <p v-if="subtitle" class="mt-1 text-xs text-secondary m-0">
            {{ subtitle }}
          </p>
        </slot>
      </div>
      <div v-if="$slots['header-right']" class="shrink-0">
        <slot name="header-right" />
      </div>
    </header>
    <slot />
  </div>
</template>

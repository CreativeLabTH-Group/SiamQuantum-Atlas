<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: 'info' | 'success' | 'warning' | 'danger'
    title?: string
    dismissible?: boolean
  }>(),
  {
    variant: 'info',
    dismissible: false,
  }
)

const variants = {
  info: 'bg-sqa-surface border-sqa-blue/40 text-sqa-text-primary border-[color-mix(in_srgb,var(--sqa-blue)_40%,transparent)]',
  success: 'bg-sqa-surface border-sqa-success/40 text-sqa-text-primary border-[color-mix(in_srgb,var(--sqa-success)_40%,transparent)]',
  warning: 'bg-sqa-surface border-sqa-warning/40 text-sqa-text-primary border-[color-mix(in_srgb,var(--sqa-warning)_40%,transparent)]',
  danger: 'bg-sqa-surface border-sqa-danger/40 text-sqa-text-primary border-[color-mix(in_srgb,var(--sqa-danger)_40%,transparent)]',
}
</script>

<template>
  <div
    class="px-3.5 py-2.5 text-xs rounded-md border w-full transition-colors"
    :class="variants[variant]"
  >
    <div class="flex items-start justify-between gap-3">
      <div class="space-y-1">
        <h5 v-if="title" class="font-semibold text-sqa-text-primary flex items-center gap-2 m-0">
          <span class="w-2 h-2 rounded-full shrink-0" :class="{
            'bg-sqa-blue': variant === 'info',
            'bg-sqa-success': variant === 'success',
            'bg-sqa-warning': variant === 'warning',
            'bg-sqa-danger': variant === 'danger'
          }" />
          {{ title }}
        </h5>
        <div class="leading-relaxed text-sqa-text-secondary">
          <slot />
        </div>
      </div>
    </div>
  </div>
</template>

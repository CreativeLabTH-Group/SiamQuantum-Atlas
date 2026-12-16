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
  info: 'bg-surface border-accent/30 text-primary',
  success: 'bg-surface border-success/30 text-primary',
  warning: 'bg-surface border-amber-500/30 text-primary',
  danger: 'bg-surface border-danger/30 text-primary',
}
</script>

<template>
  <div
    class="p-4 text-xs rounded-md border w-full transition-colors"
    :class="variants[variant]"
  >
    <div class="flex items-start justify-between gap-3">
      <div class="space-y-1">
        <h5 v-if="title" class="font-semibold text-primary flex items-center gap-2 m-0">
          <span class="w-2 h-2 rounded-full shrink-0" :class="{
            'bg-accent': variant === 'info',
            'bg-success': variant === 'success',
            'bg-amber-400': variant === 'warning',
            'bg-danger': variant === 'danger'
          }" />
          {{ title }}
        </h5>
        <div class="leading-relaxed text-secondary">
          <slot />
        </div>
      </div>
    </div>
  </div>
</template>

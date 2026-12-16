<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'wire'
    size?: 'sm' | 'md'
    dot?: boolean
  }>(),
  {
    variant: 'neutral',
    size: 'sm',
    dot: false,
  }
)

const variants = {
  neutral: 'bg-surface text-secondary border border-subtle',
  primary: 'bg-accent-tint text-accent border border-accent/30',
  success: 'bg-success/15 text-success border border-success/30',
  warning: 'bg-amber-500/15 text-amber-300 border border-amber-500/30',
  danger: 'bg-danger/15 text-danger border border-danger/30',
  wire: 'bg-surface text-secondary border border-subtle hover:bg-surface-hover hover:text-primary',
}

const sizes = {
  sm: 'text-[11px] px-2 py-0.5 rounded-sm',
  md: 'text-xs px-2.5 py-1 rounded-sm',
}
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 font-medium transition-colors"
    :class="[variants[variant], sizes[size]]"
  >
    <span
      v-if="dot"
      class="w-1.5 h-1.5 rounded-full"
      :class="{
        'bg-muted': variant === 'neutral' || variant === 'wire',
        'bg-accent': variant === 'primary',
        'bg-success': variant === 'success',
        'bg-amber-400': variant === 'warning',
        'bg-danger': variant === 'danger',
      }"
    />
    <slot />
  </span>
</template>

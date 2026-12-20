<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'orange'
    size?: 'sm' | 'md' | 'lg' | 'icon'
    type?: 'button' | 'submit' | 'reset'
    disabled?: boolean
  }>(),
  {
    variant: 'secondary',
    size: 'md',
    type: 'button',
    disabled: false,
  }
)

const sizeClasses = {
  sm: 'h-9 px-4 py-1.5 text-[13px]',
  md: 'h-10 px-6 py-2 text-[14px]',
  lg: 'h-12 px-7 py-2.5 text-[15px]',
  icon: 'w-10 h-10 p-0',
} as const

const variantClasses = {
  primary: 'bg-accent text-white hover:bg-accent-hover active:bg-sqa-blue-active border border-transparent',
  secondary: 'bg-surface-card text-primary border border-subtle hover:bg-surface-hover',
  outline: 'bg-surface-card text-primary border border-subtle hover:bg-surface-hover',
  ghost: 'bg-transparent text-secondary hover:bg-surface-hover hover:text-primary border border-transparent',
  danger: 'bg-[var(--sqa-danger-subtle)] text-danger border border-[var(--sqa-danger-border)] hover:bg-[var(--sqa-danger-hover)]',
  orange: 'bg-sqa-orange text-white hover:bg-sqa-orange-hover active:bg-sqa-orange-active border border-transparent',
} as const
</script>

<template>
  <button
    :type="type"
    :disabled="disabled"
    class="inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-accent/40 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
    :class="[sizeClasses[size], variantClasses[variant]]"
  >
    <slot />
  </button>
</template>

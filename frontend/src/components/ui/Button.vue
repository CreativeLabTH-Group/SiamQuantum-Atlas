<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
    size?: 'sm' | 'md'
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
</script>

<template>
  <button
    :type="type"
    :disabled="disabled"
    class="inline-flex items-center justify-center gap-2 rounded-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-accent/40 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
    :class="[
      size === 'sm' ? 'h-8 px-3 text-xs' : 'h-9 px-4 text-sm',
      variant === 'primary'
        ? 'bg-accent text-white hover:bg-accent-hover border border-transparent'
        : variant === 'danger'
          ? 'bg-danger/15 text-danger border border-danger/30 hover:bg-danger/25'
          : variant === 'ghost'
            ? 'bg-transparent text-secondary hover:bg-surface-hover hover:text-primary border border-transparent'
            : 'bg-surface text-primary border border-subtle hover:bg-surface-hover',
    ]"
  >
    <slot />
  </button>
</template>

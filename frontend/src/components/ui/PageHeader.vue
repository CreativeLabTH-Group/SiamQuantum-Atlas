<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string
    description?: string
    variant?: 'default' | 'home'
  }>(),
  {
    description: undefined,
    variant: 'default',
  }
)
</script>

<template>
  <header class="mb-6 flex flex-col gap-3 border-b border-subtle pb-5 sm:flex-row sm:items-end sm:justify-between">
    <div class="min-w-0">
      <h1
        class="m-0 font-normal text-primary"
        :class="
          variant === 'home'
            ? 'text-[44px] max-md:text-[32px] leading-[1.1] tracking-[-0.02em]'
            : 'text-[36px] max-md:text-[28px] leading-[1.12] tracking-[-0.01em]'
        "
      >
        {{ title }}
      </h1>
      <p v-if="description" class="mt-1.5 text-sm text-secondary m-0 max-w-2xl">
        {{ description }}
      </p>
    </div>
    <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2 shrink-0">
      <slot name="actions" />
    </div>
  </header>
</template>

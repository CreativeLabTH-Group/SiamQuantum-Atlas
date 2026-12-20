<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { SelectIcon, SelectTrigger, type SelectTriggerProps } from 'reka-ui'
import { ChevronDown } from 'lucide-vue-next'
import { cn } from '@/lib/utils'

const props = defineProps<SelectTriggerProps & { class?: HTMLAttributes['class'] }>()
</script>

<template>
  <SelectTrigger
    v-bind="props"
    :class="cn(
      'flex h-10 min-h-10 w-full items-center justify-between gap-2 rounded-xl border border-subtle bg-surface-card px-3.5 text-base md:text-sm font-mono text-primary outline-none transition hover:bg-surface-hover focus:border-accent focus:ring-1 focus:ring-accent disabled:cursor-not-allowed disabled:opacity-50 data-[placeholder]:text-muted',
      props.class
    )"
  >
    <slot />
    <SelectIcon as-child>
      <ChevronDown class="h-3.5 w-3.5 flex-shrink-0 opacity-60" />
    </SelectIcon>
  </SelectTrigger>
</template>

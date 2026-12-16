<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{
  label: string
  value: string | number
  caption?: string
  icon?: Component
  to?: string
}>()
</script>

<template>
  <component
    :is="to ? 'router-link' : 'div'"
    :to="to"
    class="flex flex-col gap-2 rounded-md border border-subtle bg-surface p-4 no-underline transition-colors"
    :class="to ? 'hover:bg-surface-hover' : ''"
  >
    <div class="flex items-center justify-between gap-2 text-secondary">
      <span class="text-xs font-medium">{{ label }}</span>
      <component :is="icon" v-if="icon" class="h-5 w-5 text-muted shrink-0" />
    </div>
    <div class="text-2xl font-semibold tracking-tight text-primary tabular-nums">
      {{ value }}
    </div>
    <div v-if="caption" class="text-xs text-muted">
      {{ caption }}
    </div>
  </component>
</template>

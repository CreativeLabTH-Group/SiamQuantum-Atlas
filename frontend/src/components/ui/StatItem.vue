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
    class="sqa-stat-item flex flex-col gap-1.5 no-underline transition-opacity"
    :class="to ? 'hover:opacity-85 cursor-pointer' : ''"
  >
    <div class="flex items-center gap-2 text-sqa-text-secondary">
      <component :is="icon" v-if="icon" class="h-[18px] w-[18px] text-white shrink-0" />
      <span class="text-[14px] font-normal leading-[1.4] text-sqa-text-secondary">{{ label }}</span>
    </div>
    <div class="text-[24px] font-normal leading-tight text-sqa-text-primary tabular-nums">
      {{ value }}
    </div>
    <div v-if="caption" class="text-xs leading-[1.4] text-sqa-text-muted">
      {{ caption }}
    </div>
  </component>
</template>

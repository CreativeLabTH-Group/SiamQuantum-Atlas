<script setup lang="ts">
import type { Component } from 'vue'
import AppTooltip from './AppTooltip.vue'

withDefaults(
  defineProps<{
    label: string
    to?: string
    icon: Component
    active?: boolean
    collapsed?: boolean
  }>(),
  {
    to: undefined,
    active: false,
    collapsed: false,
  }
)

defineEmits<{
  click: [event: MouseEvent]
}>()
</script>

<template>
  <AppTooltip :content="collapsed ? label : ''" placement="right">
    <component
      :is="to ? 'router-link' : 'button'"
      :to="to"
      :type="to ? undefined : 'button'"
      @click="$emit('click', $event)"
      class="flex h-10 w-full items-center justify-start px-6 rounded-none text-[14px] font-medium no-underline transition-colors cursor-pointer border-0 focus:outline-none"
      :class="[
        collapsed ? 'gap-0' : 'gap-3',
        active
          ? 'bg-sqa-blue-subtle text-sqa-text-primary'
          : 'bg-transparent text-sqa-text-secondary hover:bg-sqa-surface hover:text-sqa-text-primary',
      ]"
    >
      <component
        :is="icon"
        class="w-5 h-5 shrink-0 text-white"
      />
      <span
        class="truncate whitespace-nowrap overflow-hidden transition-opacity duration-150"
        :class="collapsed ? 'opacity-0 w-0 pointer-events-none' : 'opacity-100'"
      >{{ label }}</span>
    </component>
  </AppTooltip>
</template>

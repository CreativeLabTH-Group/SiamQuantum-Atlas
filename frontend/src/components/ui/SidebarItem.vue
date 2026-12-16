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
      class="flex h-10 w-full items-center rounded-md text-sm font-medium no-underline transition-colors cursor-pointer border-0"
      :class="[
        collapsed ? 'justify-center px-0' : 'gap-3 px-3',
        active
          ? 'bg-accent-tint text-primary'
          : 'bg-transparent text-secondary hover:bg-surface-hover hover:text-primary',
      ]"
    >
      <component
        :is="icon"
        class="h-5 w-5 shrink-0"
        :class="active ? 'text-accent' : 'text-secondary'"
      />
      <span v-if="!collapsed" class="truncate">{{ label }}</span>
    </component>
  </AppTooltip>
</template>

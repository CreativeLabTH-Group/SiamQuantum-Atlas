<script setup lang="ts">
import { t } from '@/composables/useLocale'

export interface TabItem {
  value: string
  label: string
  count?: number
  disabled?: boolean
}

withDefaults(
  defineProps<{
    modelValue: string
    tabs: TabItem[]
    variant?: 'underline' | 'pill'
    ariaLabel?: string
  }>(),
  {
    variant: 'underline',
    ariaLabel: undefined,
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()
</script>

<template>
  <div
    role="tablist"
    :aria-label="ariaLabel ?? t('Tabs')"
    :class="
      variant === 'underline'
        ? 'flex items-center gap-7 border-b border-white/[0.10] overflow-x-auto no-scrollbar'
        : 'inline-flex items-center gap-1 rounded-md border border-subtle bg-surface p-1 overflow-x-auto no-scrollbar'
    "
  >
    <button
      v-for="tab in tabs"
      :key="tab.value"
      type="button"
      role="tab"
      :aria-selected="modelValue === tab.value"
      :disabled="tab.disabled"
      :class="
        variant === 'underline'
          ? [
              'relative pb-3.5 pt-2 text-[14px] leading-5 whitespace-nowrap transition-colors duration-150 cursor-pointer flex items-center gap-1.5 bg-transparent border-0 disabled:opacity-50 disabled:pointer-events-none',
              modelValue === tab.value
                ? 'font-semibold text-white'
                : 'font-normal text-sqa-text-secondary hover:text-white',
            ]
          : [
              'inline-flex items-center gap-2 whitespace-nowrap text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none px-3 py-1.5 rounded-sm border-0',
              modelValue === tab.value
                ? 'bg-surface-elevated text-primary'
                : 'bg-transparent text-secondary hover:text-primary hover:bg-surface-hover',
            ]
      "
      @click="emit('update:modelValue', tab.value)"
    >
      <span>{{ tab.label }}</span>
      <span
        v-if="tab.count !== undefined"
        :class="
          variant === 'underline'
            ? 'text-[13px] font-normal text-sqa-text-muted tabular-nums'
            : [
                'rounded-sm px-1.5 py-0.5 text-[11px] font-mono tabular-nums',
                modelValue === tab.value
                  ? 'bg-accent-tint text-accent'
                  : 'bg-surface-card text-muted',
              ]
        "
      >
        {{ tab.count }}
      </span>
      <span
        v-if="variant === 'underline' && modelValue === tab.value"
        class="absolute left-0 right-0 bottom-0 h-[3px] rounded-t-full bg-white"
      />
    </button>
  </div>
</template>

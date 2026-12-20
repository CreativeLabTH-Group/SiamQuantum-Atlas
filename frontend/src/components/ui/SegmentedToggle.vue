<script setup lang="ts">
interface SegmentOption {
  value: string
  label: string
}

defineProps<{
  modelValue: string
  options: SegmentOption[]
  ariaLabel?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()
</script>

<template>
  <div
    class="flex items-center overflow-hidden rounded-full border border-sqa-border bg-sqa-surface"
    role="group"
    :aria-label="ariaLabel"
  >
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :aria-pressed="modelValue === option.value"
      class="whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
      :class="modelValue === option.value ? 'bg-sqa-blue text-white' : 'text-sqa-text-secondary hover:text-sqa-text-primary'"
      @click="emit('update:modelValue', option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>

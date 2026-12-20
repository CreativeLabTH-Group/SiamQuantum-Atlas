<script setup lang="ts">
interface ChipOption {
  value: string
  label: string
}

defineProps<{
  modelValue: string
  options: ChipOption[]
}>()

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
</script>

<template>
  <div class="flex flex-wrap gap-2">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      class="rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
      :class="modelValue === option.value
        ? 'bg-sqa-blue text-white'
        : 'border border-sqa-border bg-sqa-surface text-sqa-text-secondary hover:bg-sqa-surface-hover hover:text-sqa-text-primary'"
      @click="emit('update:modelValue', option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>

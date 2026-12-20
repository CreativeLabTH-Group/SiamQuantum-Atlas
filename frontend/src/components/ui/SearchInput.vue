<script setup lang="ts">
import { Search, X } from 'lucide-vue-next'

withDefaults(
  defineProps<{
    modelValue: string
    placeholder?: string
    ariaLabel?: string
    clearable?: boolean
  }>(),
  {
    placeholder: 'Search...',
    ariaLabel: 'Search',
    clearable: true,
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  focus: [event: FocusEvent]
  blur: [event: FocusEvent]
  escape: [event: KeyboardEvent]
  clear: []
}>()

function onInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).value)
}

function handleClear() {
  emit('update:modelValue', '')
  emit('clear')
}
</script>

<template>
  <div class="relative flex min-w-0 w-full items-center">
    <Search
      class="pointer-events-none absolute left-4 h-4 w-4 text-white"
      aria-hidden="true"
    />
    <input
      :value="modelValue"
      type="search"
      :placeholder="placeholder"
      :aria-label="ariaLabel"
      class="h-11 w-full min-w-0 rounded-full border border-subtle bg-surface-card pl-11 text-[14px] text-sqa-text-primary placeholder:text-sqa-text-muted transition-colors focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
      :class="clearable && modelValue ? 'pr-10' : 'pr-4'"
      @input="onInput"
      @focus="emit('focus', $event)"
      @blur="emit('blur', $event)"
      @keydown.escape="emit('escape', $event)"
    />
    <button
      v-if="clearable && modelValue"
      type="button"
      class="absolute right-3 flex h-6 w-6 items-center justify-center rounded-full text-sqa-text-muted transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
      aria-label="Clear search"
      @click="handleClear"
    >
      <X class="h-3.5 w-3.5" />
    </button>
  </div>
</template>

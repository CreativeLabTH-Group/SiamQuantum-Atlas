<script setup lang="ts">
import { Search, X } from 'lucide-vue-next'
import { t } from '@/composables/useLocale'

withDefaults(
  defineProps<{
    modelValue: string
    placeholder?: string
    ariaLabel?: string
    clearable?: boolean
  }>(),
  {
    placeholder: '',
    ariaLabel: '',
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
      :placeholder="placeholder || t('Search...')"
      :aria-label="ariaLabel || t('Search')"
      class="h-11 w-full min-w-0 rounded-full border border-subtle bg-surface-card pl-11 text-base md:text-sm text-sqa-text-primary placeholder:text-sqa-text-muted transition-colors focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none min-h-10"
      :class="clearable && modelValue ? 'pr-12' : 'pr-4'"
      @input="onInput"
      @focus="emit('focus', $event)"
      @blur="emit('blur', $event)"
      @keydown.escape="emit('escape', $event)"
    />
    <button
      v-if="clearable && modelValue"
      type="button"
      class="absolute right-1 flex h-10 w-10 items-center justify-center rounded-full text-sqa-text-muted transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer border-0 bg-transparent"
      :aria-label="t('Clear search')"
      @click="handleClear"
    >
      <X class="h-3.5 w-3.5" />
    </button>
  </div>
</template>

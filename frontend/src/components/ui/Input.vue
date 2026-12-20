<script setup lang="ts">
import { computed, useId } from 'vue'

const props = withDefaults(
  defineProps<{
    modelValue?: string | number | null
    type?: string
    label?: string
    placeholder?: string
    hint?: string
    error?: string
    disabled?: boolean
    required?: boolean
    id?: string
    size?: 'sm' | 'md' | 'lg'
  }>(),
  {
    modelValue: '',
    type: 'text',
    label: '',
    placeholder: '',
    hint: '',
    error: '',
    disabled: false,
    required: false,
    id: undefined,
    size: 'md',
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  focus: [event: FocusEvent]
  blur: [event: FocusEvent]
}>()

const generatedId = useId()
const inputId = computed(() => props.id || generatedId)

const sizeClasses = {
  sm: 'h-10 md:h-8 px-2.5 text-base md:text-xs',
  md: 'h-10 md:h-9 px-3 text-base md:text-sm',
  lg: 'h-11 px-3.5 text-base',
} as const

function onInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).value)
}
</script>

<template>
  <div class="flex flex-col gap-1.5 w-full">
    <label
      v-if="label"
      :for="inputId"
      class="text-xs font-medium text-secondary"
    >
      {{ label }}
      <span v-if="required" class="text-danger ml-0.5">*</span>
    </label>

    <div class="relative flex items-center w-full">
      <span
        v-if="$slots.prefix"
        class="pointer-events-none absolute left-3 flex items-center text-muted"
      >
        <slot name="prefix" />
      </span>

      <input
        :id="inputId"
        :type="type"
        :value="modelValue ?? ''"
        :placeholder="placeholder"
        :disabled="disabled"
        :required="required"
        class="w-full rounded-sm border bg-surface-card text-primary placeholder:text-muted transition-colors focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
        :class="[
          sizeClasses[size],
          error
            ? 'border-danger ring-1 ring-danger focus:border-danger focus:ring-1 focus:ring-danger'
            : 'border-subtle focus:border-accent focus:ring-1 focus:ring-accent',
          $slots.prefix ? 'pl-9' : '',
          $slots.suffix ? 'pr-9' : '',
        ]"
        @input="onInput"
        @focus="emit('focus', $event)"
        @blur="emit('blur', $event)"
      />

      <span
        v-if="$slots.suffix"
        class="absolute right-3 flex items-center text-muted"
      >
        <slot name="suffix" />
      </span>
    </div>

    <p v-if="error" class="text-xs text-danger m-0">
      {{ error }}
    </p>
    <p v-else-if="hint" class="text-xs text-muted m-0">
      {{ hint }}
    </p>
  </div>
</template>

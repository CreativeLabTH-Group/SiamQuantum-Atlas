<script setup lang="ts">
import { computed } from 'vue'
import TechLogo from '@/components/ui/TechLogo.vue'
import { getTagVariant, type TagVariant } from '@/lib/tagStyle'

type BadgeVariant =
  | TagVariant
  | 'primary'
  | 'info'
  | 'purple'
  | 'magenta'
  | 'orange'
  | 'success'
  | 'warning'
  | 'wire'

const props = withDefaults(
  defineProps<{
    variant?: BadgeVariant
    size?: 'sm' | 'md' | 'lg'
    dot?: boolean
    tag?: string
  }>(),
  {
    variant: undefined,
    size: 'sm',
    dot: false,
    tag: '',
  }
)

const VARIANT_ALIASES: Record<BadgeVariant, TagVariant> = {
  blue: 'blue',
  primary: 'blue',
  info: 'blue',
  violet: 'violet',
  purple: 'violet',
  pink: 'pink',
  magenta: 'pink',
  yellow: 'yellow',
  warning: 'yellow',
  coral: 'coral',
  orange: 'coral',
  emerald: 'emerald',
  success: 'emerald',
  danger: 'danger',
  neutral: 'neutral',
  wire: 'neutral',
}

const variants: Record<TagVariant, string> = {
  blue: 'bg-[#3B9EFF] text-white border border-subtle',
  violet: 'bg-[#AB9FF2] text-white border border-subtle',
  pink: 'bg-[#FC52C6] text-white border border-subtle',
  yellow: 'bg-[#FFE649] text-[#0B1220] border border-subtle',
  coral: 'bg-[#FF7A45] text-white border border-subtle',
  emerald: 'bg-[#34C77B] text-[#0B1220] border border-subtle',
  danger: 'bg-[#F04452] text-white border border-sqa-orange/40',
  neutral: 'bg-surface-elevated text-secondary border border-subtle',
}

const sizes: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'px-2.5 py-1 text-[11px]',
  md: 'px-3 py-1.5 text-[12px]',
  lg: 'px-3.5 py-1.5 text-[13px]',
}

const resolvedVariant = computed<TagVariant>(() => {
  if (props.variant) return VARIANT_ALIASES[props.variant] ?? 'neutral'
  if (props.tag) return getTagVariant(props.tag)
  return 'neutral'
})

const resolvedLogoName = computed(() => props.tag.trim())
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 rounded-full font-semibold tracking-tight leading-none select-none [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:shrink-0"
    :class="[variants[resolvedVariant], sizes[size]]"
  >
    <span
      v-if="dot"
      class="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-80"
      aria-hidden="true"
    />
    <span
      v-if="$slots.icon"
      class="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center [&_svg]:h-full [&_svg]:w-full [&_svg]:shrink-0"
    >
      <slot name="icon" />
    </span>
    <TechLogo
      v-else-if="resolvedLogoName"
      :name="resolvedLogoName"
      variant="mono"
    />
    <slot />
  </span>
</template>

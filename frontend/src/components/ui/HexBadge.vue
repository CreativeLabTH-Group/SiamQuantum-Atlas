<script setup lang="ts">
import { computed, useId } from 'vue'

export type HexBadgeVariant =
  | 'amber'
  | 'rose'
  | 'emerald'
  | 'indigo'
  | 'siam'
  | 'bronze'
  | 'locked'

export type HexBadgeIcon =
  | 'trophy'
  | 'medal'
  | 'dataset'
  | 'model'
  | 'notebook'
  | 'course'
  | 'qubit'
  | 'benchmark'
  | 'team'
  | 'star'

export type HexBadgeSize = 'xs' | 'sm' | 'md' | 'lg'

type PatternType = 'rays' | 'grid' | 'waves'

interface VariantConfig {
  fill: string
  tint: string
  glow: string | null
  pattern: PatternType
}

const VARIANT_CONFIG: Record<HexBadgeVariant, VariantConfig> = {
  amber: {
    fill: '#F5923E',
    tint: '#FFE0BD',
    glow: 'rgba(245,146,62,0.45)',
    pattern: 'rays',
  },
  rose: {
    fill: '#E05A97',
    tint: '#F9C9DF',
    glow: 'rgba(224,90,151,0.45)',
    pattern: 'waves',
  },
  emerald: {
    fill: '#72B438',
    tint: '#D6F0B8',
    glow: 'rgba(114,180,56,0.45)',
    pattern: 'grid',
  },
  indigo: {
    fill: '#7C8DF0',
    tint: '#D5DCFF',
    glow: 'rgba(124,141,240,0.45)',
    pattern: 'rays',
  },
  siam: {
    fill: '#329DD2',
    tint: '#C8ECFF',
    glow: 'rgba(50,157,210,0.45)',
    pattern: 'grid',
  },
  bronze: {
    fill: '#C87A4B',
    tint: '#F4D3BE',
    glow: 'rgba(200,122,75,0.40)',
    pattern: 'waves',
  },
  locked: {
    fill: '#162238',
    tint: '#4B6280',
    glow: null,
    pattern: 'grid',
  },
}

const SIZE_PX: Record<HexBadgeSize, number> = {
  xs: 28,
  sm: 36,
  md: 48,
  lg: 64,
}

const HEX_PATH =
  'M32 4 C33.8 4 35.5 4.6 37 5.5 L53 14.7 C55.8 16.3 57.5 19.3 57.5 22.5 L57.5 41.5 C57.5 44.7 55.8 47.7 53 49.3 L37 58.5 C34 60.2 30 60.2 27 58.5 L11 49.3 C8.2 47.7 6.5 44.7 6.5 41.5 L6.5 22.5 C6.5 19.3 8.2 16.3 11 14.7 L27 5.5 C28.5 4.6 30.2 4 32 4 Z'

const props = withDefaults(
  defineProps<{
    variant?: HexBadgeVariant
    icon?: HexBadgeIcon
    size?: HexBadgeSize
    label?: string
    count?: number
  }>(),
  {
    variant: 'siam',
    icon: 'star',
    size: 'md',
    label: undefined,
    count: undefined,
  }
)

const clipId = `hex-badge-clip-${useId()}`

const config = computed(() => VARIANT_CONFIG[props.variant])
const px = computed(() => SIZE_PX[props.size])
const svgStyle = computed(() =>
  config.value.glow
    ? { filter: `drop-shadow(0 6px 14px ${config.value.glow})` }
    : undefined
)
</script>

<template>
  <span
    class="relative inline-flex shrink-0 select-none items-center justify-center"
    :style="{ width: `${px}px`, height: `${px}px` }"
    :title="label"
    :aria-label="label || `${variant} ${icon} badge`"
    role="img"
  >
    <svg
      viewBox="0 0 64 64"
      :width="px"
      :height="px"
      :style="svgStyle"
      class="overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <clipPath :id="clipId">
          <path :d="HEX_PATH" />
        </clipPath>
      </defs>

      <!-- Base hexagon fill -->
      <path :d="HEX_PATH" :fill="config.fill" />

      <!-- Subtle clipped inner geometric pattern -->
      <g
        :clip-path="`url(#${clipId})`"
        stroke="#FFFFFF"
        stroke-width="2"
        stroke-linecap="round"
        fill="none"
        opacity="0.24"
      >
        <template v-if="config.pattern === 'rays'">
          <path d="M32 32 L32 2" />
          <path d="M32 32 L54 10" />
          <path d="M32 32 L62 32" />
          <path d="M32 32 L54 54" />
          <path d="M32 32 L32 62" />
          <path d="M32 32 L10 54" />
          <path d="M32 32 L2 32" />
          <path d="M32 32 L10 10" />
        </template>

        <template v-else-if="config.pattern === 'grid'">
          <path d="M4 20 Q32 26 60 20" />
          <path d="M4 32 Q32 38 60 32" />
          <path d="M4 44 Q32 50 60 44" />
          <path d="M20 4 Q26 32 20 60" />
          <path d="M32 4 L32 60" />
          <path d="M44 4 Q38 32 44 60" />
        </template>

        <template v-else>
          <path d="M2 18 Q18 10 34 18 T62 18" />
          <path d="M2 30 Q18 22 34 30 T62 30" />
          <path d="M2 42 Q18 34 34 42 T62 42" />
          <path d="M2 54 Q18 46 34 54 T62 54" />
        </template>
      </g>

      <!-- Bold dark outer hexagon outline -->
      <path
        :d="HEX_PATH"
        fill="none"
        stroke="#FFFFFF"
        stroke-width="3"
        stroke-linejoin="round"
      />

      <!-- Centered bold-outlined two-tone icon -->
      <g
        :fill="config.tint"
        stroke="#FFFFFF"
        stroke-width="2.6"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <template v-if="icon === 'trophy'">
          <path
            d="M23 21 H19 C17.5 21 17 22 17 24 C17 26.5 18.5 28.5 21 29 L23 29"
            fill="none"
          />
          <path
            d="M41 21 H45 C46.5 21 47 22 47 24 C47 26.5 45.5 28.5 43 29 L41 29"
            fill="none"
          />
          <path d="M32 36 V42" fill="none" />
          <path d="M23 19 H41 V27 C41 32 37 36 32 36 C27 36 23 32 23 27 Z" />
          <path d="M25 42 H39 L40 46 H24 Z" />
        </template>

        <template v-else-if="icon === 'medal'">
          <path d="M23 17 H28 L32 26 L27 26 Z" />
          <path d="M41 17 H36 L32 26 L37 26 Z" />
          <circle cx="32" cy="36" r="10" />
          <circle cx="32" cy="36" r="3.5" fill="none" />
        </template>

        <template v-else-if="icon === 'dataset'">
          <path d="M21 23 V41 C21 43.8 25.9 46 32 46 C38.1 46 43 43.8 43 41 V23 Z" />
          <ellipse cx="32" cy="23" rx="11" ry="4.5" />
          <path d="M21 30 C21 32.8 25.9 35 32 35 C38.1 35 43 32.8 43 30" fill="none" />
          <path d="M21 36 C21 38.8 25.9 41 32 41 C38.1 41 43 38.8 43 36" fill="none" />
        </template>

        <template v-else-if="icon === 'model'">
          <path d="M32 18 L44 25 V39 L32 46 L20 39 V25 Z" />
          <path d="M32 32 L20 25 M32 32 L44 25 M32 32 V46" fill="none" />
        </template>

        <template v-else-if="icon === 'notebook'">
          <path d="M23 18 H41 C42.7 18 44 19.3 44 21 V43 C44 44.7 42.7 46 41 46 H23 C21.3 46 20 44.7 20 43 V21 C20 19.3 21.3 18 23 18 Z" />
          <path d="M18 24 H22 M18 32 H22 M18 40 H22" fill="none" />
          <path d="M27 26 H38 M27 32 H38 M27 38 H34" fill="none" />
        </template>

        <template v-else-if="icon === 'course'">
          <path d="M23 30 V39 C23 41.5 27 44 32 44 C37 44 41 41.5 41 39 V30" />
          <path d="M32 19 L47 26.5 L32 34 L17 26.5 Z" />
          <path d="M45 27.5 V38" fill="none" />
          <circle cx="45" cy="39" r="1.5" />
        </template>

        <template v-else-if="icon === 'qubit'">
          <ellipse
            cx="32"
            cy="32"
            rx="14"
            ry="5.5"
            transform="rotate(45 32 32)"
            fill="none"
          />
          <ellipse
            cx="32"
            cy="32"
            rx="14"
            ry="5.5"
            transform="rotate(-45 32 32)"
            fill="none"
          />
          <circle cx="32" cy="32" r="4.5" />
        </template>

        <template v-else-if="icon === 'benchmark'">
          <path d="M20 34 H26 V44 H20 Z" />
          <path d="M29 22 H35 V44 H29 Z" />
          <path d="M38 28 H44 V44 H38 Z" />
          <path d="M17 44 H47" fill="none" />
        </template>

        <template v-else-if="icon === 'team'">
          <circle cx="38" cy="25" r="4" />
          <path d="M35 43 H45 C45 38 42.5 34.5 38 34.5 C36.5 34.5 35.2 34.9 34 35.5" />
          <circle cx="27" cy="24" r="4.8" />
          <path d="M18 44 C18 38.5 22 34.5 27 34.5 C32 34.5 36 38.5 36 44 Z" />
        </template>

        <template v-else>
          <path d="M32 17 L36.4 25.9 L46.2 27.3 L39.1 34.2 L40.8 44 L32 39.4 L23.2 44 L24.9 34.2 L17.8 27.3 L27.6 25.9 Z" />
        </template>
      </g>
    </svg>

    <span
      v-if="count && count > 0"
      class="pointer-events-none absolute -bottom-1 -right-1 rounded-full border border-white/25 bg-[#090F1A] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white shadow-sm"
    >
      ×{{ count }}
    </span>
  </span>
</template>

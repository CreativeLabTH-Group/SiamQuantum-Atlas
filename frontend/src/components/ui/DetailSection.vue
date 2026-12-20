<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { Check, ChevronDown, ChevronUp, Link2 } from 'lucide-vue-next'
import { t } from '@/composables/useLocale'

const props = withDefaults(
  defineProps<{
    id: string
    title: string
    collapsed?: boolean
    first?: boolean
  }>(),
  {
    collapsed: false,
    first: false,
  }
)

const emit = defineEmits<{
  toggle: []
}>()

const copied = ref(false)
let copyTimer: number | null = null

async function copyPermalink() {
  const relativeHashUrl = `${window.location.pathname}${window.location.search}#${props.id}`
  window.history.replaceState(null, '', relativeHashUrl)

  const fullUrl = `${window.location.origin}${relativeHashUrl}`
  try {
    await navigator.clipboard.writeText(fullUrl)
    copied.value = true
    if (copyTimer !== null) {
      window.clearTimeout(copyTimer)
    }
    copyTimer = window.setTimeout(() => {
      copied.value = false
      copyTimer = null
    }, 1800)
  } catch (err) {
    console.warn('Failed to copy section permalink:', err)
  }
}

onBeforeUnmount(() => {
  if (copyTimer !== null) {
    window.clearTimeout(copyTimer)
    copyTimer = null
  }
})
</script>

<template>
  <section
    :id="id"
    class="scroll-mt-32"
    :class="first ? '' : 'border-t border-white/[0.08] pt-6 mt-6'"
  >
    <div class="flex items-center justify-between gap-3 mb-3">
      <h2 class="text-[22px] font-semibold text-white m-0">{{ title }}</h2>

      <div class="flex items-center gap-1 shrink-0">
        <span
          v-if="copied"
          role="status"
          class="text-[11px] text-sqa-text-secondary mr-1 select-none"
        >
          {{ t('Copied') }}
        </span>
        <button
          type="button"
          :aria-label="copied ? t('Copied section link') : t('Copy section link')"
          :title="copied ? t('Copied') : t('Copy section link')"
          class="w-10 h-10 rounded-full flex items-center justify-center bg-transparent border-0 text-sqa-text-muted hover:text-white hover:bg-white/[0.06] transition-colors duration-150 cursor-pointer"
          @click="copyPermalink"
        >
          <Check v-if="copied" class="w-4 h-4" />
          <Link2 v-else class="w-4 h-4" />
        </button>

        <button
          type="button"
          :aria-expanded="!collapsed"
          :aria-label="collapsed ? t('Expand section') : t('Collapse section')"
          :title="collapsed ? t('Expand section') : t('Collapse section')"
          class="w-10 h-10 rounded-full flex items-center justify-center bg-transparent border-0 text-sqa-text-muted hover:text-white hover:bg-white/[0.06] transition-colors duration-150 cursor-pointer"
          @click="emit('toggle')"
        >
          <ChevronDown v-if="collapsed" class="w-4 h-4" />
          <ChevronUp v-else class="w-4 h-4" />
        </button>
      </div>
    </div>

    <div v-show="!collapsed">
      <slot />
    </div>
  </section>
</template>

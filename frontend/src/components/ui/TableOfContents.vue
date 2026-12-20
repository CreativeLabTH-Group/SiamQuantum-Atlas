<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ChevronsDownUp, ChevronsUpDown } from 'lucide-vue-next'
import { t } from '@/composables/useLocale'

export interface TocItem {
  id: string
  label: string
  level?: 1 | 2
}

const props = withDefaults(
  defineProps<{
    items: TocItem[]
    activeId?: string
    collapsible?: boolean
    allCollapsed?: boolean
  }>(),
  {
    activeId: undefined,
    collapsible: false,
    allCollapsed: false,
  }
)

const emit = defineEmits<{
  'toggle-all': []
  select: [id: string]
}>()

const navRef = ref<HTMLElement | null>(null)
const internalActiveId = ref<string>(props.items[0]?.id ?? '')

const currentActiveId = computed(() => props.activeId ?? internalActiveId.value)

let observer: IntersectionObserver | null = null
let activeScrollContainer: HTMLElement | Window | null = null
let rafId: number | null = null

function findScrollContainer(el: HTMLElement | null): HTMLElement | Window {
  let current = el?.parentElement ?? null
  while (current) {
    const overflowY = window.getComputedStyle(current).overflowY
    if (overflowY === 'auto' || overflowY === 'scroll') {
      return current
    }
    current = current.parentElement
  }
  const mainEl = document.querySelector('main')
  if (mainEl instanceof HTMLElement) {
    const overflowY = window.getComputedStyle(mainEl).overflowY
    if (overflowY === 'auto' || overflowY === 'scroll') {
      return mainEl
    }
  }
  return window
}

function updateActiveFromScroll() {
  if (props.activeId !== undefined || props.items.length === 0) return

  const container = activeScrollContainer ?? window
  const isAtBottom =
    container === window
      ? window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      : container.scrollTop + container.clientHeight >= container.scrollHeight - 4

  if (isAtBottom) {
    internalActiveId.value = props.items[props.items.length - 1].id
    return
  }

  const containerTop = container === window ? 0 : container.getBoundingClientRect().top
  const threshold = containerTop + 136
  let active = props.items[0].id

  for (const item of props.items) {
    const target = document.getElementById(item.id)
    if (!target) continue
    if (target.getBoundingClientRect().top <= threshold) {
      active = item.id
    }
  }

  internalActiveId.value = active
}

function onScroll() {
  if (rafId !== null) return
  rafId = window.requestAnimationFrame(() => {
    rafId = null
    updateActiveFromScroll()
  })
}

function cleanupScrollSpy() {
  if (observer) {
    observer.disconnect()
    observer = null
  }
  if (activeScrollContainer) {
    activeScrollContainer.removeEventListener('scroll', onScroll)
    activeScrollContainer = null
  }
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId)
    rafId = null
  }
}

function setupScrollSpy() {
  cleanupScrollSpy()
  if (props.items.length === 0) return

  if (!internalActiveId.value || !props.items.some((item) => item.id === internalActiveId.value)) {
    internalActiveId.value = props.items[0].id
  }

  const container = findScrollContainer(navRef.value)
  activeScrollContainer = container

  observer = new IntersectionObserver(
    () => {
      updateActiveFromScroll()
    },
    {
      root: container === window ? null : container,
      rootMargin: '-128px 0px -55% 0px',
    }
  )

  for (const item of props.items) {
    const target = document.getElementById(item.id)
    if (target) {
      observer.observe(target)
    }
  }

  container.addEventListener('scroll', onScroll, { passive: true })
  updateActiveFromScroll()
}

function handleSelect(id: string) {
  emit('select', id)
  if (props.activeId === undefined) {
    internalActiveId.value = id
  }
  const target = document.getElementById(id)
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

onMounted(() => {
  setupScrollSpy()
})

watch(
  () => props.items,
  async () => {
    await nextTick()
    setupScrollSpy()
  },
  { deep: true }
)

onBeforeUnmount(() => {
  cleanupScrollSpy()
})
</script>

<template>
  <nav ref="navRef" :aria-label="t('Table of Contents')" class="sticky top-32 self-start w-full">
    <div class="flex items-center justify-between mb-3">
      <span class="text-[13px] font-semibold text-white">{{ t('Table of Contents') }}</span>
      <button
        v-if="collapsible"
        type="button"
        :aria-label="allCollapsed ? t('Expand all sections') : t('Collapse all sections')"
        :title="allCollapsed ? t('Expand all sections') : t('Collapse all sections')"
        class="w-6 h-6 rounded flex items-center justify-center bg-transparent border-0 hover:bg-white/[0.06] text-sqa-text-muted hover:text-white transition-colors duration-150 cursor-pointer"
        @click="emit('toggle-all')"
      >
        <ChevronsUpDown v-if="allCollapsed" class="w-4 h-4" />
        <ChevronsDownUp v-else class="w-4 h-4" />
      </button>
    </div>

    <div class="relative border-l border-white/[0.12] space-y-0.5">
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        :aria-current="currentActiveId === item.id ? 'location' : undefined"
        class="relative block w-full text-left py-1.5 text-[13px] leading-5 transition-colors duration-150 cursor-pointer bg-transparent border-0"
        :class="[
          item.level === 2 ? 'pl-7' : 'pl-4',
          currentActiveId === item.id
            ? 'text-white font-medium'
            : 'text-sqa-text-secondary hover:text-white',
        ]"
        @click="handleSelect(item.id)"
      >
        <span
          v-if="currentActiveId === item.id"
          class="absolute -left-[1.5px] top-1 bottom-1 w-[3px] rounded-full bg-white"
        />
        {{ item.label }}
      </button>
    </div>
  </nav>
</template>

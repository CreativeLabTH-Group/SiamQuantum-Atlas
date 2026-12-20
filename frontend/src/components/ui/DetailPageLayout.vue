<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ArrowLeft, BookOpen, Boxes, Code2, Database, FileText, Globe, Trophy } from 'lucide-vue-next'
import { t } from '@/composables/useLocale'

export interface DetailTabItem {
  id: string
  label: string
  count?: number
}

export interface DetailLinkItem {
  label: string
  icon?: 'website' | 'code' | 'report' | 'leaderboard' | 'dataset' | 'model' | 'guide'
  to?: string | Record<string, unknown>
  href?: string
  tab?: string
}

const linkIcons = {
  website: Globe,
  code: Code2,
  report: FileText,
  leaderboard: Trophy,
  dataset: Database,
  model: Boxes,
  guide: BookOpen,
} as const

withDefaults(
  defineProps<{
    backTo: string
    backLabel: string
    title: string
    description?: string
    links?: DetailLinkItem[]
    coverImage?: string
    hostName?: string
    hostAvatar?: string | null
    authorTo?: string
    metaLine?: string
    tabs?: DetailTabItem[]
    activeTab?: string
    fullWidth?: boolean
  }>(),
  {
    description: undefined,
    links: () => [],
    coverImage: undefined,
    hostName: undefined,
    hostAvatar: undefined,
    authorTo: undefined,
    metaLine: undefined,
    tabs: () => [],
    activeTab: '',
    fullWidth: false,
  }
)

const emit = defineEmits<{
  'update:activeTab': [tabId: string]
}>()

const route = useRoute()
const router = useRouter()

const sentinelRef = ref<HTMLElement | null>(null)
const isCompactVisible = ref(false)
let observer: IntersectionObserver | null = null
let scrollRoot: HTMLElement | null = null

onMounted(() => {
  const el = sentinelRef.value
  if (!el) return
  scrollRoot = (el.closest('main') as HTMLElement | null) ?? document.querySelector('main')
  observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[0]
      if (!entry) return
      isCompactVisible.value =
        !entry.isIntersecting &&
        entry.boundingClientRect.top <= (entry.rootBounds?.top ?? 0) + 1
    },
    {
      root: scrollRoot,
      threshold: 0,
    }
  )
  observer.observe(el)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
})

function selectTab(id: string) {
  emit('update:activeTab', id)
  if (route.query.tab !== id) {
    router.replace({ query: { ...route.query, tab: id } })
  }
  if (isCompactVisible.value && sentinelRef.value) {
    const container =
      scrollRoot ??
      (sentinelRef.value.closest('main') as HTMLElement | null) ??
      document.querySelector('main')
    container?.scrollTo({
      top: sentinelRef.value.offsetTop,
      behavior: 'smooth',
    })
  }
}

function onAvatarError(event: Event) {
  const img = event.target as HTMLImageElement | null
  if (img && !img.src.endsWith('/default-avatar.svg')) {
    img.src = '/default-avatar.svg'
  }
}
</script>

<template>
  <div class="w-full">
    <!-- Open Top Header -->
    <header class="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10 pt-6">
      <RouterLink
        :to="backTo"
        class="mb-3 inline-flex items-center gap-1.5 text-xs text-secondary hover:text-primary no-underline"
      >
        <ArrowLeft class="w-4 h-4 shrink-0" />
        <span>{{ backLabel }}</span>
      </RouterLink>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex min-w-0 max-w-full flex-wrap items-center gap-2.5 text-xs text-secondary">
          <RouterLink
            v-if="(hostName || hostAvatar !== undefined) && authorTo"
            :to="authorTo"
            class="inline-flex min-h-10 min-w-0 items-center gap-2 text-secondary hover:text-accent hover:underline transition-colors no-underline"
          >
            <img
              :src="hostAvatar || '/default-avatar.svg'"
              :alt="hostName || t('Host avatar')"
              class="w-5 h-5 rounded-full object-cover shrink-0 bg-surface"
              @error="onAvatarError"
            />
            <span v-if="hostName" class="truncate">{{ hostName }}</span>
          </RouterLink>
          <div
            v-else-if="hostName || hostAvatar !== undefined"
            class="inline-flex min-h-10 items-center gap-1.5 min-w-0"
          >
            <img
              :src="hostAvatar || '/default-avatar.svg'"
              :alt="hostName || t('Host avatar')"
              class="w-5 h-5 rounded-full object-cover shrink-0 bg-surface"
              @error="onAvatarError"
            />
            <span v-if="hostName" class="text-secondary truncate">{{ hostName }}</span>
          </div>

          <span
            v-if="metaLine && (hostName || hostAvatar !== undefined)"
            class="text-muted"
            aria-hidden="true"
          >·</span>
          <span v-if="metaLine" class="min-w-0 truncate text-muted">{{ metaLine }}</span>
        </div>

        <div
          v-if="$slots.actions"
          class="flex min-w-0 max-w-full flex-wrap items-center gap-2 sm:shrink-0"
        >
          <slot name="actions" />
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-12 gap-6 items-start mt-3">
          <div :class="coverImage ? 'md:col-span-8 min-w-0' : 'md:col-span-12 min-w-0'">
            <div class="flex items-start gap-2.5">
              <div class="min-w-0 flex-1">
                <slot name="title">
                  <h1 class="text-[28px] sm:text-[32px] font-semibold text-primary tracking-tight leading-tight m-0 break-words">
                    {{ title }}
                  </h1>
                </slot>
              </div>
              <div v-if="$slots['title-actions']" class="shrink-0 pt-1">
                <slot name="title-actions" />
              </div>
            </div>
            <slot name="description">
              <p v-if="description" class="text-sm text-secondary mt-1.5 mb-0 break-words">
                {{ description }}
              </p>
            </slot>
            <div v-if="links && links.length > 0" class="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
              <template v-for="item in links" :key="item.label">
                <a
                  v-if="item.href"
                  :href="item.href"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex min-h-10 items-center gap-1.5 text-[13px] font-medium text-sqa-text-secondary hover:text-white transition-colors duration-150 no-underline"
                >
                  <component :is="linkIcons[item.icon ?? 'website']" class="w-4 h-4 shrink-0" />
                  <span>{{ item.label }}</span>
                </a>
                <RouterLink
                  v-else-if="item.to"
                  :to="item.to"
                  class="inline-flex min-h-10 items-center gap-1.5 text-[13px] font-medium text-sqa-text-secondary hover:text-white transition-colors duration-150 no-underline"
                >
                  <component :is="linkIcons[item.icon ?? 'website']" class="w-4 h-4 shrink-0" />
                  <span>{{ item.label }}</span>
                </RouterLink>
                <button
                  v-else-if="item.tab"
                  type="button"
                  class="inline-flex min-h-10 items-center gap-1.5 bg-transparent border-0 p-0 text-[13px] font-medium text-sqa-text-secondary hover:text-white transition-colors duration-150 cursor-pointer"
                  @click="selectTab(item.tab)"
                >
                  <component :is="linkIcons[item.icon ?? 'website']" class="w-4 h-4 shrink-0" />
                  <span>{{ item.label }}</span>
                </button>
              </template>
            </div>
          </div>

          <div v-if="coverImage" class="md:col-span-4 flex md:justify-end">
            <div class="w-full max-w-[260px] aspect-[16/9] rounded-xl border border-subtle overflow-hidden bg-surface">
              <img :src="coverImage" :alt="title" class="w-full h-full object-cover" />
            </div>
          </div>
        </div>
    </header>

    <div ref="sentinelRef" class="h-px w-full pointer-events-none" aria-hidden="true" />

    <!-- Sticky Compact Header + Full-Width Underline Tab Bar -->
    <nav
      v-if="tabs.length > 0 || isCompactVisible"
      class="sticky top-0 z-20 w-full bg-page border-b border-white/[0.10] mt-7"
    >
      <div class="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10">
        <div
          class="transition-[opacity,max-height] duration-200 overflow-hidden"
          :class="
            isCompactVisible
              ? tabs.length > 0
                ? 'max-h-40 opacity-100 pt-3 pb-2'
                : 'max-h-40 opacity-100 py-3'
              : 'max-h-0 opacity-0 py-0 pointer-events-none'
          "
        >
          <div class="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
            <h2 class="m-0 min-w-0 flex-1 basis-full text-[20px] leading-snug font-semibold text-white truncate sm:basis-auto sm:text-[24px]">{{ title }}</h2>
            <div
              v-if="$slots.actions"
              class="flex min-w-0 max-w-full flex-wrap items-center gap-2 sm:shrink-0"
            >
              <slot name="actions" />
            </div>
          </div>
        </div>

        <div
          v-if="tabs.length > 0"
          role="tablist"
          class="flex items-center gap-4 overflow-x-auto no-scrollbar sm:gap-7"
        >
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            role="tab"
            :aria-selected="activeTab === tab.id"
            class="relative min-h-10 shrink-0 pb-3.5 pt-2 text-[14px] leading-5 whitespace-nowrap transition-colors duration-150 cursor-pointer flex items-center gap-1.5 bg-transparent border-0"
            :class="
              activeTab === tab.id
                ? 'font-semibold text-white'
                : 'font-normal text-sqa-text-secondary hover:text-white'
            "
            @click="selectTab(tab.id)"
          >
            <span>{{ tab.label }}</span>
            <span
              v-if="typeof tab.count === 'number'"
              class="text-[13px] font-normal text-sqa-text-muted"
            >
              {{ tab.count }}
            </span>
            <span
              v-if="activeTab === tab.id"
              class="absolute left-0 right-0 bottom-0 h-[3px] rounded-t-full bg-white"
            />
          </button>
        </div>
      </div>
    </nav>

    <!-- 2-Column Editorial Body -->
    <div class="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10 mt-7 pb-10">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <main :class="fullWidth ? 'lg:col-span-12 min-w-0' : 'lg:col-span-8 min-w-0'">
          <slot />
        </main>
        <aside v-if="!fullWidth" class="lg:col-span-4 min-w-0 space-y-6">
          <slot name="sidebar" />
        </aside>
      </div>
    </div>
  </div>
</template>

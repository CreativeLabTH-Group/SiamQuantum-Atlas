<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { ArrowLeft, ArrowRight } from 'lucide-vue-next'
import { MarkdownRenderer } from '@/components/ui'
import { lang, t } from '@/composables/useLocale'
import {
  getDocsManifest,
  type DocHeading,
  type DocLocale,
  type DocPage,
} from '@/lib/docs'

const props = withDefaults(
  defineProps<{
    page?: DocPage | null
  }>(),
  {
    page: null,
  }
)

const router = useRouter()
const docLocale = computed<DocLocale>(() => (lang.value === 'th' ? 'th' : 'en'))
const manifest = computed(() => getDocsManifest(docLocale.value))
const allHeadings = computed<DocHeading[]>(() => props.page?.headings ?? [])
const tocHeadings = computed<DocHeading[]>(() => {
  const items = allHeadings.value
  if (items.length <= 25) return items
  const sections = items.filter((item) => item.depth === 2)
  return sections.length > 0 ? sections : items
})

function handlePageSwitch(event: Event) {
  const target = event.target as HTMLSelectElement | null
  if (target?.value) void router.push(target.value)
}

const activeHeadingId = ref('')
let observer: IntersectionObserver | null = null
let scrollRoot: HTMLElement | Window | null = null
let rafId: number | null = null

function getMainRoot(): HTMLElement | null {
  const el = document.querySelector('main')
  return el instanceof HTMLElement ? el : null
}

function updateActiveHeadingFromScroll() {
  const items = tocHeadings.value
  if (items.length === 0) {
    activeHeadingId.value = ''
    return
  }

  const root = scrollRoot ?? getMainRoot() ?? window
  const isAtBottom =
    root === window
      ? window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      : root.scrollTop + root.clientHeight >= root.scrollHeight - 4

  if (isAtBottom) {
    activeHeadingId.value = items[items.length - 1].id
    return
  }

  const rootTop = root === window ? 0 : root.getBoundingClientRect().top
  const threshold = rootTop + 128
  let current = items[0].id

  for (const item of items) {
    const el = document.getElementById(item.id)
    if (!el) continue
    if (el.getBoundingClientRect().top <= threshold) {
      current = item.id
    }
  }

  activeHeadingId.value = current
}

function onRootScroll() {
  if (rafId !== null) return
  rafId = window.requestAnimationFrame(() => {
    rafId = null
    updateActiveHeadingFromScroll()
  })
}

function cleanupScrollSpy() {
  if (observer) {
    observer.disconnect()
    observer = null
  }
  if (scrollRoot) {
    scrollRoot.removeEventListener('scroll', onRootScroll)
    scrollRoot = null
  }
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId)
    rafId = null
  }
}

function setupScrollSpy() {
  cleanupScrollSpy()
  const items = tocHeadings.value
  if (items.length === 0) {
    activeHeadingId.value = ''
    return
  }

  activeHeadingId.value = items[0].id
  const mainEl = getMainRoot()
  scrollRoot = mainEl ?? window

  observer = new IntersectionObserver(
    () => {
      updateActiveHeadingFromScroll()
    },
    {
      root: mainEl,
      rootMargin: '-96px 0px -60% 0px',
    }
  )

  for (const item of items) {
    const target = document.getElementById(item.id)
    if (target) {
      observer.observe(target)
    }
  }

  scrollRoot.addEventListener('scroll', onRootScroll, { passive: true })
  updateActiveHeadingFromScroll()
}

function scrollToHeading(id: string) {
  activeHeadingId.value = id
  const target = document.getElementById(id)
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.history.replaceState(null, '', `#${id}`)
  }
}

watch(
  () => [props.page?.url, props.page?.headings] as const,
  async () => {
    await nextTick()
    setupScrollSpy()
  },
  { immediate: true }
)

onMounted(() => {
  void nextTick(() => {
    setupScrollSpy()
  })
})

onBeforeUnmount(() => {
  cleanupScrollSpy()
})
</script>

<template>
  <div class="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10 pt-6 pb-12">
    <div v-if="page" class="flex items-start gap-8 xl:gap-10">
      <div class="min-w-0 flex-1">
        <header class="mb-7">
          <div class="mb-3 flex flex-wrap items-center gap-2.5">
            <RouterLink
              to="/docs"
              class="inline-flex min-h-10 items-center gap-1.5 text-xs text-sqa-text-secondary hover:text-sqa-text-primary transition-colors no-underline"
            >
              <ArrowLeft class="w-3.5 h-3.5 shrink-0" />
              <span>{{ t('Back to Docs') }}</span>
            </RouterLink>
            <span class="inline-flex items-center rounded-full border border-subtle bg-surface-card px-2.5 py-1 text-[11px] font-medium text-sqa-text-secondary">
              {{ page.sectionLabel }}
            </span>
            <label class="ml-auto inline-flex max-w-full min-w-0 items-center gap-2">
              <span class="sr-only">{{ t('Jump to page') }}</span>
              <select
                :value="page.url"
                :aria-label="t('Jump to page')"
                class="h-10 min-h-10 max-w-full sm:max-w-[220px] rounded-full border border-subtle bg-surface-card px-3 text-base md:text-sm text-sqa-text-primary outline-none transition-colors hover:bg-surface-hover focus:border-accent cursor-pointer"
                @change="handlePageSwitch"
              >
                <optgroup
                  v-for="section in manifest.sections"
                  :key="section.id"
                  :label="section.label"
                >
                  <option
                    v-for="doc in section.pages"
                    :key="doc.url"
                    :value="doc.url"
                  >
                    {{ doc.title }}
                  </option>
                </optgroup>
              </select>
            </label>
          </div>
          <h1 class="text-[28px] sm:text-[32px] font-semibold text-sqa-text-primary tracking-tight leading-tight m-0">
            {{ page.title }}
          </h1>
          <p
            v-if="page.description"
            class="text-sm text-sqa-text-secondary mt-2 mb-0 leading-relaxed max-w-[760px]"
          >
            {{ page.description }}
          </p>
        </header>

        <div class="sqa-docs-prose max-w-[760px]">
          <MarkdownRenderer :content="page.body" />
        </div>

        <p
          v-if="page.updated"
          class="mt-10 pt-6 border-t border-subtle text-[13px] text-sqa-text-muted max-w-[760px]"
        >
          {{ t('Last updated') }}: {{ page.updated }}
        </p>

        <nav
          v-if="page.prev || page.next"
          :aria-label="t('Pagination')"
          class="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-[760px]"
        >
          <RouterLink
            v-if="page.prev"
            :to="page.prev.url"
            class="group flex flex-col justify-between rounded-xl border border-subtle bg-surface-card p-4 no-underline transition-colors hover:border-sqa-border-strong hover:bg-surface-hover"
          >
            <span class="inline-flex items-center gap-1.5 text-[12px] font-medium text-sqa-text-muted group-hover:text-sqa-text-secondary transition-colors">
              <ArrowLeft class="w-3.5 h-3.5" />
              <span>{{ t('Previous') }}</span>
            </span>
            <span class="mt-1.5 text-[14.5px] font-medium text-sqa-text-primary">
              {{ page.prev.title }}
            </span>
          </RouterLink>
          <div v-else class="hidden sm:block" />

          <RouterLink
            v-if="page.next"
            :to="page.next.url"
            class="group flex flex-col items-end justify-between rounded-xl border border-subtle bg-surface-card p-4 text-right no-underline transition-colors hover:border-sqa-border-strong hover:bg-surface-hover"
          >
            <span class="inline-flex items-center gap-1.5 text-[12px] font-medium text-sqa-text-muted group-hover:text-sqa-text-secondary transition-colors">
              <span>{{ t('Next') }}</span>
              <ArrowRight class="w-3.5 h-3.5" />
            </span>
            <span class="mt-1.5 text-[14.5px] font-medium text-sqa-text-primary">
              {{ page.next.title }}
            </span>
          </RouterLink>
        </nav>
      </div>

      <aside
        v-if="tocHeadings.length > 0"
        class="hidden xl:block w-[220px] shrink-0 sticky top-20 self-start max-h-[calc(100vh-7rem)] overflow-y-auto no-scrollbar"
      >
        <nav :aria-label="t('On this page')">
          <div class="text-[13px] font-semibold text-white mb-3">
            {{ t('On this page') }}
          </div>
          <div class="relative border-l border-white/[0.12] space-y-0.5">
            <button
              v-for="item in tocHeadings"
              :key="item.id"
              type="button"
              :aria-current="activeHeadingId === item.id ? 'location' : undefined"
              class="relative block w-full text-left py-1.5 text-[13px] leading-5 transition-colors duration-150 cursor-pointer bg-transparent border-0"
              :class="[
                item.depth === 3 ? 'pl-7' : 'pl-4',
                activeHeadingId === item.id
                  ? 'text-white font-medium'
                  : 'text-sqa-text-secondary hover:text-white',
              ]"
              @click="scrollToHeading(item.id)"
            >
              <span
                v-if="activeHeadingId === item.id"
                class="absolute -left-[1.5px] top-1 bottom-1 w-[3px] rounded-full bg-white"
              />
              {{ item.text }}
            </button>
          </div>
        </nav>
      </aside>
    </div>

    <slot v-else />
  </div>
</template>

<style scoped>
.sqa-docs-prose :deep(h2) {
  margin-top: 3rem;
}

.sqa-docs-prose :deep(h3) {
  margin-top: 2rem;
}

.sqa-docs-prose :deep(p) {
  line-height: 1.75rem;
}
</style>

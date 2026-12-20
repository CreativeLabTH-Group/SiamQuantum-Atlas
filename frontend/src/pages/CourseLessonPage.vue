<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  FileText,
  ListChecks,
  Lock,
  MoreHorizontal,
  Pencil,
  PlayCircle,
  Trash2,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useCompleteLessonMutation,
  useCourseDetailQuery,
  useDeleteCourseLessonMutation,
  type CourseItem,
  type CourseLesson,
} from '@/api/queries'
import CourseLessonModal from '@/components/CourseLessonModal.vue'
import LessonQuiz from '@/components/LessonQuiz.vue'
import LessonVideo from '@/components/LessonVideo.vue'
import Alert from '@/components/ui/Alert.vue'
import Button from '@/components/ui/Button.vue'
import DetailPageLayout from '@/components/ui/DetailPageLayout.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { EntityLink } from '@/components/ui'
import MarkdownRenderer from '@/components/ui/MarkdownRenderer.vue'
import { t } from '@/composables/useLocale'
import Modal from '@/components/ui/Modal.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import TableOfContents, { type TocItem } from '@/components/ui/TableOfContents.vue'

type CourseDetailMeta = CourseItem & {
  owner_id?: string | null
  owner_avatar?: string | null
  cover_image?: string | null
}

const route = useRoute()
const router = useRouter()

const slug = computed(() => String(route.params.slug ?? ''))
const lessonSlug = computed(() => String(route.params.lessonSlug ?? ''))

const { data: authUser } = useAuthUserQuery()
const isAdmin = computed(() => authUser.value?.role === 'admin')

const { data, isPending, isError, error } = useCourseDetailQuery(slug)
const completeMutation = useCompleteLessonMutation()
const deleteLessonMutation = useDeleteCourseLessonMutation()

const course = computed<CourseDetailMeta | null>(() => (data.value?.course as CourseDetailMeta) ?? null)
const lessons = computed<CourseLesson[]>(() =>
  [...(data.value?.lessons ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
)

const activeLesson = computed<CourseLesson | null>(() => {
  const target = lessonSlug.value
  if (!target) return null
  const bySlug = lessons.value.find((lesson) => lesson.slug === target)
  if (bySlug) return bySlug
  if (/^\d+$/.test(target)) {
    const numericId = Number(target)
    return lessons.value.find((lesson) => lesson.id === numericId) ?? null
  }
  return null
})

const activeLessonIndex = computed(() =>
  activeLesson.value ? lessons.value.findIndex((lesson) => lesson.id === activeLesson.value!.id) : -1
)

const prevLesson = computed<CourseLesson | null>(() =>
  activeLessonIndex.value > 0 ? lessons.value[activeLessonIndex.value - 1] ?? null : null
)

const nextLesson = computed<CourseLesson | null>(() =>
  activeLessonIndex.value >= 0 && activeLessonIndex.value < lessons.value.length - 1
    ? lessons.value[activeLessonIndex.value + 1] ?? null
    : null
)

function lessonPath(lesson: CourseLesson): string {
  const identifier = lesson.slug || String(lesson.id)
  return `/courses/${encodeURIComponent(slug.value)}/lessons/${encodeURIComponent(identifier)}`
}

const courseBackTo = computed(() => `/courses/${encodeURIComponent(slug.value)}`)
const authorTo = computed(() =>
  course.value?.owner_id ? `/researchers/${encodeURIComponent(course.value.owner_id)}` : undefined
)
const lessonMetaLine = computed(() => {
  if (!activeLesson.value || activeLessonIndex.value < 0) return ''
  const current = activeLessonIndex.value + 1
  const total = lessons.value.length
  return activeLesson.value.duration_minutes
    ? t('Lesson {current} of {total} · {minutes} min', {
        current,
        total,
        minutes: activeLesson.value.duration_minutes,
      })
    : t('Lesson {current} of {total}', { current, total })
})

const localCompletedIds = ref<Set<number>>(new Set())
const completedIds = computed(() => {
  const set = new Set<number>(data.value?.completed_lesson_ids ?? [])
  for (const id of localCompletedIds.value) {
    set.add(id)
  }
  return set
})

function isLessonCompleted(lesson: CourseLesson): boolean {
  return completedIds.value.has(lesson.id) || Boolean(lesson.completed)
}

const completedCount = computed(
  () => lessons.value.filter((lesson) => isLessonCompleted(lesson)).length
)

const progressTotal = computed(() => course.value?.progress?.total ?? lessons.value.length)

const isActiveCompleted = computed(() =>
  activeLesson.value ? isLessonCompleted(activeLesson.value) : false
)

const actionError = ref('')

watch(slug, () => {
  localCompletedIds.value = new Set()
})

watch(lessonSlug, () => {
  actionError.value = ''
  isAdminMenuOpen.value = false
})

async function handleMarkComplete() {
  if (!activeLesson.value || !slug.value || isActiveCompleted.value) return
  actionError.value = ''
  const targetLessonId = activeLesson.value.id
  try {
    await completeMutation.mutateAsync({
      slug: slug.value,
      lessonId: targetLessonId,
    })
    localCompletedIds.value = new Set([...localCompletedIds.value, targetLessonId])
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : t('Failed to mark lesson complete')
  }
}

function handleQuizCompleted() {
  if (!activeLesson.value) return
  localCompletedIds.value = new Set([...localCompletedIds.value, activeLesson.value.id])
}

const loginTo = computed(() => `/login?redirect=${encodeURIComponent(route.fullPath)}`)

// ---------- Markdown Deduplication & TOC Heading IDs ----------
const lessonMarkdown = computed(() => {
  const raw = activeLesson.value?.content_md ?? ''
  if (!raw.trim()) return t('No content provided for this lesson.')
  const lessonTitle = (activeLesson.value?.title ?? '').trim().toLowerCase()
  if (!lessonTitle) return raw
  const match = raw.match(/^\s*#{1,6}\s+([^\r\n]+)(?:\r?\n)*/)
  if (match && match[1].replace(/\s*#+\s*$/, '').trim().toLowerCase() === lessonTitle) {
    return raw.slice(match[0].length)
  }
  return raw
})

function slugifyHeading(text: string): string {
  const normalized = text
    .toLowerCase()
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_~]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
  return normalized || 'section'
}

const tocItems = computed<TocItem[]>(() => {
  const source = lessonMarkdown.value
  if (!source.trim()) return []

  const items: TocItem[] = []
  const seenIds = new Map<string, number>()
  let inFence = false
  let fenceMarker = ''

  for (const line of source.split(/\r?\n/)) {
    const trimmed = line.trim()
    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/)
    if (fenceMatch) {
      const marker = fenceMatch[1][0]
      if (!inFence) {
        inFence = true
        fenceMarker = marker
      } else if (marker === fenceMarker) {
        inFence = false
        fenceMarker = ''
      }
      continue
    }
    if (inFence) continue

    const headingMatch = line.match(/^(#{2,3})\s+(.+?)\s*#*\s*$/)
    if (!headingMatch) continue

    const level = headingMatch[1].length === 2 ? 1 : 2
    const rawLabel = headingMatch[2]
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_~]/g, '')
      .trim()

    if (!rawLabel) continue

    const baseId = slugifyHeading(rawLabel)
    const count = (seenIds.get(baseId) ?? 0) + 1
    seenIds.set(baseId, count)
    const id = count === 1 ? baseId : `${baseId}-${count}`

    items.push({ id, label: rawLabel, level })
  }

  return items
})

const proseRef = ref<HTMLElement | null>(null)

function assignHeadingIds() {
  const container = proseRef.value
  if (!container) return
  const headings = Array.from(container.querySelectorAll('h2, h3'))
  const seenIds = new Map<string, number>()

  for (const heading of headings) {
    const text = (heading.textContent ?? '').trim()
    const baseId = slugifyHeading(text)
    const count = (seenIds.get(baseId) ?? 0) + 1
    seenIds.set(baseId, count)
    heading.id = count === 1 ? baseId : `${baseId}-${count}`
    heading.classList.add('scroll-mt-24')
  }
}

watch(
  [lessonMarkdown, activeLesson],
  async () => {
    await nextTick()
    assignHeadingIds()
  },
  { immediate: true }
)

// ---------- Admin Overflow Menu & Modals ----------
const isAdminMenuOpen = ref(false)
const isLessonModalOpen = ref(false)
const isDeleteLessonOpen = ref(false)
const deleteLessonError = ref('')

function toggleAdminMenu() {
  isAdminMenuOpen.value = !isAdminMenuOpen.value
}

function handleDocumentClick(event: MouseEvent) {
  if (!isAdminMenuOpen.value) return
  const target = event.target as HTMLElement | null
  if (target?.closest('[data-lesson-admin-menu]')) return
  isAdminMenuOpen.value = false
}

function handleDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isAdminMenuOpen.value) {
    isAdminMenuOpen.value = false
  }
}

onMounted(() => {
  assignHeadingIds()
  document.addEventListener('click', handleDocumentClick)
  document.addEventListener('keydown', handleDocumentKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
  document.removeEventListener('keydown', handleDocumentKeydown)
})

function openEditLessonModal() {
  isAdminMenuOpen.value = false
  if (!activeLesson.value) return
  isLessonModalOpen.value = true
}

function openDeleteLessonModal() {
  isAdminMenuOpen.value = false
  deleteLessonError.value = ''
  isDeleteLessonOpen.value = true
}

function handleLessonSaved(savedLesson: CourseLesson) {
  const nextSlug = savedLesson.slug || String(savedLesson.id)
  if (nextSlug && nextSlug !== lessonSlug.value) {
    router.replace(lessonPath(savedLesson))
  }
}

async function handleDeleteLesson() {
  if (!slug.value || !activeLesson.value) return
  deleteLessonError.value = ''
  try {
    await deleteLessonMutation.mutateAsync({
      slug: slug.value,
      lessonId: activeLesson.value.id,
    })
    isDeleteLessonOpen.value = false
    router.push(courseBackTo.value)
  } catch (err) {
    deleteLessonError.value = err instanceof Error ? err.message : t('Failed to delete lesson')
  }
}
</script>

<template>
  <div>
    <!-- Loading State -->
    <PageShell v-if="isPending">
      <div class="space-y-6">
        <RouterLink
          :to="courseBackTo"
          class="inline-flex items-center gap-1.5 text-xs text-sqa-text-secondary hover:text-primary no-underline transition-colors"
        >
          <ArrowLeft class="h-3.5 w-3.5" />
          {{ t('Back to Course') }}
        </RouterLink>
        <Skeleton variant="card" />
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div class="lg:col-span-8 space-y-4">
            <Skeleton variant="text" />
            <Skeleton variant="card" />
          </div>
          <div class="lg:col-span-4">
            <Skeleton variant="card" />
          </div>
        </div>
      </div>
    </PageShell>

    <!-- Error State -->
    <PageShell v-else-if="isError || !course">
      <div class="space-y-4">
        <RouterLink
          :to="courseBackTo"
          class="inline-flex items-center gap-1.5 text-xs text-sqa-text-secondary hover:text-primary no-underline transition-colors"
        >
          <ArrowLeft class="h-3.5 w-3.5" />
          {{ t('Back to Course') }}
        </RouterLink>
        <Alert variant="danger" :title="t('Course not found')">
          {{ error instanceof Error ? error.message : t('Unable to load this lesson.') }}
        </Alert>
      </div>
    </PageShell>

    <!-- Lesson Not Found State -->
    <PageShell v-else-if="!activeLesson">
      <div class="space-y-4">
        <RouterLink
          :to="courseBackTo"
          class="inline-flex items-center gap-1.5 text-xs text-sqa-text-secondary hover:text-primary no-underline transition-colors"
        >
          <ArrowLeft class="h-3.5 w-3.5" />
          {{ course.title }}
        </RouterLink>
        <EmptyState
          :title="t('Lesson not found')"
          :description="t('This lesson may have been removed or renamed.')"
        >
          <RouterLink
            :to="courseBackTo"
            class="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full border border-subtle bg-surface-card px-4 text-xs font-medium text-primary no-underline transition-colors hover:bg-surface-hover"
          >
            <ArrowLeft class="h-3.5 w-3.5" />
            {{ t('Back to {title}', { title: course.title }) }}
          </RouterLink>
        </EmptyState>
      </div>
    </PageShell>

    <!-- Lesson Detail Layout -->
    <DetailPageLayout
      v-else
      :back-to="courseBackTo"
      :back-label="course.title"
      :host-name="course.owner_name || t('Instructor')"
      :host-avatar="course.owner_avatar"
      :author-to="authorTo"
      :title="activeLesson.title"
      :meta-line="lessonMetaLine"
    >
      <template #actions>
        <Button
          v-if="authUser"
          :variant="isActiveCompleted ? 'secondary' : 'primary'"
          size="sm"
          :disabled="completeMutation.isPending.value || isActiveCompleted"
          @click="handleMarkComplete"
        >
          <CheckCircle2 v-if="isActiveCompleted" class="h-3.5 w-3.5 text-success" />
          <Check v-else class="h-3.5 w-3.5" />
          <span>
            {{
              completeMutation.isPending.value
                ? t('Saving...')
                : isActiveCompleted
                  ? t('Completed')
                  : t('Mark as complete')
            }}
          </span>
        </Button>

        <RouterLink
          v-else
          :to="loginTo"
          class="inline-flex h-9 items-center gap-1.5 rounded-full border border-subtle bg-surface-card px-4 text-[13px] font-medium text-primary no-underline transition-colors hover:bg-surface-hover"
        >
          <Lock class="h-3.5 w-3.5" />
          <span>{{ t('Sign in to complete') }}</span>
        </RouterLink>

        <div v-if="isAdmin" class="relative" data-lesson-admin-menu>
          <Button
            variant="secondary"
            size="icon"
            class="h-9 w-9"
            :aria-label="t('Lesson actions')"
            aria-haspopup="menu"
            :aria-expanded="isAdminMenuOpen"
            @click.stop="toggleAdminMenu"
          >
            <MoreHorizontal class="h-4 w-4" />
          </Button>

          <div
            v-if="isAdminMenuOpen"
            role="menu"
            class="absolute right-0 mt-2 w-44 rounded-xl border border-subtle bg-surface-elevated p-1 shadow-popover z-30"
          >
            <button
              type="button"
              role="menuitem"
              class="flex w-full items-center gap-2 rounded-lg border-0 bg-transparent px-3 py-2 text-left text-xs text-primary transition-colors hover:bg-surface-hover cursor-pointer"
              @click="openEditLessonModal"
            >
              <Pencil class="h-3.5 w-3.5 text-secondary" />
              <span>{{ t('Edit Lesson') }}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="flex w-full items-center gap-2 rounded-lg border-0 bg-transparent px-3 py-2 text-left text-xs text-danger transition-colors hover:bg-danger/10 cursor-pointer"
              @click="openDeleteLessonModal"
            >
              <Trash2 class="h-3.5 w-3.5" />
              <span>{{ t('Delete Lesson') }}</span>
            </button>
          </div>
        </div>
      </template>

      <template #default>
        <Alert v-if="actionError" variant="danger" :title="t('Could not update progress')" class="mb-6">
          {{ actionError }}
        </Alert>

        <LessonVideo
          v-if="activeLesson.video_provider && activeLesson.video_id"
          :provider="activeLesson.video_provider"
          :video-id="activeLesson.video_id"
          :title="activeLesson.title"
          :duration-minutes="activeLesson.duration_minutes"
        />

        <article ref="proseRef" class="course-prose">
          <MarkdownRenderer :content="lessonMarkdown" />
        </article>

        <!-- Attached Resources -->
        <section
          v-if="activeLesson.dataset || activeLesson.benchmark || activeLesson.notebook"
          class="mt-8 border-t border-white/[0.08] pt-5"
        >
          <h2 class="m-0 mb-3 text-xs font-semibold uppercase tracking-wider text-muted">
            {{ t('Attached Resources') }}
          </h2>
          <div class="flex flex-wrap gap-2">
            <EntityLink
              v-if="activeLesson.dataset"
              kind="dataset"
              :entity="activeLesson.dataset"
            />
            <EntityLink
              v-if="activeLesson.benchmark"
              kind="benchmark"
              :entity="activeLesson.benchmark"
            />
            <EntityLink
              v-if="activeLesson.notebook"
              kind="notebook"
              :entity="activeLesson.notebook"
            />
          </div>
        </section>

        <LessonQuiz
          v-if="activeLesson.quiz_questions?.length"
          :slug="slug"
          :lesson-id="activeLesson.id"
          :questions="activeLesson.quiz_questions"
          :is-signed-in="Boolean(authUser)"
          @completed="handleQuizCompleted"
        />

        <!-- Bottom Footer Navigation & Completion -->
        <footer class="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] pt-5">
          <RouterLink
            v-if="prevLesson"
            :to="lessonPath(prevLesson)"
            class="inline-flex h-9 items-center gap-1.5 rounded-full border border-subtle bg-transparent px-4 text-xs font-medium text-primary no-underline transition-colors hover:bg-surface-hover"
          >
            <ChevronLeft class="h-3.5 w-3.5" />
            <span>{{ t('Previous') }}</span>
          </RouterLink>
          <span
            v-else
            aria-disabled="true"
            class="inline-flex h-9 items-center gap-1.5 rounded-full border border-subtle px-4 text-xs font-medium text-muted opacity-40 pointer-events-none select-none"
          >
            <ChevronLeft class="h-3.5 w-3.5" />
            <span>{{ t('Previous') }}</span>
          </span>

          <div class="flex flex-wrap items-center justify-center gap-3">
            <span class="text-xs text-sqa-text-muted font-sans tabular-nums">
              {{ t('{completed} / {total} completed', { completed: completedCount, total: progressTotal }) }}
            </span>
            <Button
              v-if="authUser"
              :variant="isActiveCompleted ? 'secondary' : 'primary'"
              size="sm"
              :disabled="completeMutation.isPending.value || isActiveCompleted"
              @click="handleMarkComplete"
            >
              <CheckCircle2 v-if="isActiveCompleted" class="h-3.5 w-3.5 text-success" />
              <Check v-else class="h-3.5 w-3.5" />
              <span>
                {{
                  completeMutation.isPending.value
                    ? t('Saving...')
                    : isActiveCompleted
                      ? t('Completed')
                      : t('Mark as complete')
                }}
              </span>
            </Button>
            <RouterLink
              v-else
              :to="loginTo"
              class="inline-flex h-9 items-center gap-1.5 rounded-full border border-subtle bg-surface-card px-4 text-xs font-medium text-primary no-underline transition-colors hover:bg-surface-hover"
            >
              <Lock class="h-3.5 w-3.5" />
              <span>{{ t('Sign in to track progress') }}</span>
            </RouterLink>
          </div>

          <RouterLink
            v-if="nextLesson"
            :to="lessonPath(nextLesson)"
            class="inline-flex h-9 items-center gap-1.5 rounded-full border border-subtle bg-transparent px-4 text-xs font-medium text-primary no-underline transition-colors hover:bg-surface-hover"
          >
            <span>{{ t('Next') }}</span>
            <ChevronRight class="h-3.5 w-3.5" />
          </RouterLink>
          <span
            v-else
            aria-disabled="true"
            class="inline-flex h-9 items-center gap-1.5 rounded-full border border-subtle px-4 text-xs font-medium text-muted opacity-40 pointer-events-none select-none"
          >
            <span>{{ t('Next') }}</span>
            <ChevronRight class="h-3.5 w-3.5" />
          </span>
        </footer>
      </template>

      <template #sidebar>
        <div>
          <div class="mb-3">
            <div class="text-[13px] font-semibold text-white font-sans tabular-nums">
              {{ t('Lessons · {count}', { count: lessons.length }) }}
            </div>
            <div class="mt-0.5 text-[12px] text-sqa-text-muted font-sans tabular-nums">
              {{ t('{completed} of {total} completed', { completed: completedCount, total: lessons.length }) }}
            </div>
          </div>

          <nav :aria-label="t('Course lessons')" class="relative border-l border-white/[0.12] space-y-0.5">
            <RouterLink
              v-for="(lesson, index) in lessons"
              :key="lesson.id"
              :to="lessonPath(lesson)"
              :aria-current="lesson.id === activeLesson.id ? 'location' : undefined"
              class="relative block w-full py-2 pl-4 pr-2 text-[13px] leading-5 no-underline transition-colors duration-150"
              :class="
                lesson.id === activeLesson.id
                  ? 'font-medium text-white'
                  : 'text-sqa-text-secondary hover:text-white'
              "
            >
              <span
                v-if="lesson.id === activeLesson.id"
                class="absolute -left-[1.5px] top-1 bottom-1 w-[3px] rounded-full bg-white"
              />
              <div class="flex items-start gap-2.5">
                <CheckCircle2
                  v-if="isLessonCompleted(lesson)"
                  class="h-4 w-4 text-success shrink-0 mt-0.5"
                  :aria-label="t('Completed')"
                />
                <span
                  v-else
                  class="text-[12px] text-sqa-text-muted tabular-nums font-sans shrink-0 leading-5"
                >
                  {{ String(index + 1).padStart(2, '0') }}
                </span>
                <div class="min-w-0 flex-1">
                  <div class="truncate">{{ lesson.title }}</div>
                  <div class="mt-0.5 flex items-center gap-2 text-[12px] text-sqa-text-muted font-sans tabular-nums">
                    <PlayCircle
                      v-if="lesson.video_provider && lesson.video_id"
                      class="h-3.5 w-3.5 shrink-0"
                    />
                    <FileText v-else class="h-3.5 w-3.5 shrink-0" />
                    <Code2 v-if="lesson.notebook_id" class="h-3.5 w-3.5 shrink-0" />
                    <ListChecks
                      v-if="(lesson.quiz_count ?? lesson.quiz_questions?.length ?? 0) > 0"
                      class="h-3.5 w-3.5 shrink-0"
                    />
                    <span v-if="lesson.duration_minutes">{{ t('{minutes} min', { minutes: lesson.duration_minutes }) }}</span>
                  </div>
                </div>
              </div>
            </RouterLink>
          </nav>
        </div>

        <TableOfContents v-if="tocItems.length > 0" :items="tocItems" />
      </template>
    </DetailPageLayout>

    <!-- Edit Lesson Modal -->
    <CourseLessonModal
      v-if="activeLesson"
      :open="isLessonModalOpen"
      :slug="slug"
      :lesson="activeLesson"
      :default-sort-order="activeLesson.sort_order"
      @close="isLessonModalOpen = false"
      @saved="handleLessonSaved"
    />

    <!-- Delete Lesson Confirmation Modal -->
    <Modal
      :open="isDeleteLessonOpen"
      :title="t('Delete Lesson')"
      size="sm"
      @close="isDeleteLessonOpen = false"
    >
      <p class="m-0 text-sm text-secondary">
        {{ t('Are you sure you want to delete') }}
        <strong class="text-primary">{{ activeLesson?.title }}</strong>?
      </p>
      <Alert v-if="deleteLessonError" variant="danger" class="mt-3">
        {{ deleteLessonError }}
      </Alert>

      <template #footer>
        <Button variant="secondary" size="sm" @click="isDeleteLessonOpen = false">
          {{ t('Cancel') }}
        </Button>
        <Button
          variant="danger"
          size="sm"
          :disabled="deleteLessonMutation.isPending.value"
          @click="handleDeleteLesson"
        >
          {{ deleteLessonMutation.isPending.value ? t('Deleting...') : t('Delete Lesson') }}
        </Button>
      </template>
    </Modal>
  </div>
</template>

<style scoped>
.course-prose :deep(.sqa-markdown) {
  font-size: 0.9375rem;
  line-height: 1.75;
}
</style>

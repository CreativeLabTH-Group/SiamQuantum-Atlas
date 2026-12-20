<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  CheckCircle2,
  Code2,
  FileText,
  ListChecks,
  MoreHorizontal,
  Pencil,
  PlayCircle,
  Plus,
  Trash2,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useCourseDetailQuery,
  useDeleteCourseMutation,
  useUpdateCourseMutation,
  type CourseLesson,
  type EntityRef,
} from '@/api/queries'
import CourseLessonModal from '@/components/CourseLessonModal.vue'
import DiscussionPanel from '@/components/DiscussionPanel.vue'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import DetailPageLayout, { type DetailLinkItem } from '@/components/ui/DetailPageLayout.vue'
import DetailSection from '@/components/ui/DetailSection.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Modal from '@/components/ui/Modal.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import TableOfContents, { type TocItem } from '@/components/ui/TableOfContents.vue'
import { getTagVariant } from '@/lib/tagStyle'
import { t } from '@/composables/useLocale'
import { formatDate } from '@/lib/format'

type TabId = 'overview' | 'lessons' | 'discussion'
const VALID_TABS: readonly TabId[] = ['overview', 'lessons', 'discussion']

function normalizeTab(raw: unknown): TabId {
  if (typeof raw === 'string' && VALID_TABS.includes(raw as TabId)) {
    return raw as TabId
  }
  return 'overview'
}

const route = useRoute()
const router = useRouter()
const slug = computed(() => String(route.params.slug ?? ''))

const activeTab = ref<TabId>(normalizeTab(route.query.tab))

watch(
  () => route.query.tab,
  (val) => {
    activeTab.value = normalizeTab(val)
  }
)

function handleTabChange(nextTab: string) {
  const normalized = normalizeTab(nextTab)
  activeTab.value = normalized
  router.replace({
    query: {
      ...route.query,
      tab: normalized,
    },
  })
}

const { data: authUser } = useAuthUserQuery()
const isAdmin = computed(() => authUser.value?.role === 'admin')

const { data, isPending, isError, error, refetch } = useCourseDetailQuery(slug)
const updateCourseMutation = useUpdateCourseMutation()
const deleteCourseMutation = useDeleteCourseMutation()

function entityTo(base: string, entity: EntityRef) {
  if (!entity.slug) return base
  return {
    path: `${base}/${encodeURIComponent(entity.slug)}`,
    query: entity.owner?.id ? { owner: entity.owner.id } : undefined,
  }
}

const course = computed(() => data.value?.course ?? null)
const lessons = computed<CourseLesson[]>(() =>
  [...(data.value?.lessons ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
)

const completedIds = computed(() => new Set<number>(data.value?.completed_lesson_ids ?? []))

function isLessonCompleted(lesson: CourseLesson): boolean {
  return completedIds.value.has(lesson.id) || Boolean(lesson.completed)
}

// Redirect legacy ?lesson=<id|slug> deep-links to /courses/:slug/lessons/:lessonSlug
watch(
  [() => route.query.lesson, lessons, slug],
  ([rawLesson, list, currentSlug]) => {
    if (!currentSlug || list.length === 0) return
    const queryVal = typeof rawLesson === 'string' ? rawLesson.trim() : ''
    if (!queryVal) return
    const matchedLesson = list.find(
      (lesson) => lesson.slug === queryVal || String(lesson.id) === queryVal
    )
    if (matchedLesson) {
      router.replace(
        `/courses/${encodeURIComponent(currentSlug)}/lessons/${encodeURIComponent(matchedLesson.slug)}`
      )
    }
  },
  { immediate: true }
)

const completedCount = computed(
  () => lessons.value.filter((lesson) => isLessonCompleted(lesson)).length
)

const progressTotal = computed(
  () => course.value?.progress?.total ?? lessons.value.length
)

const primaryAction = computed(() => {
  if (lessons.value.length === 0 || !slug.value) return null
  const firstIncompleteIdx = lessons.value.findIndex((lesson) => !isLessonCompleted(lesson))
  if (completedCount.value === 0) {
    return {
      label: t('Start learning'),
      to: `/courses/${encodeURIComponent(slug.value)}/lessons/${encodeURIComponent(lessons.value[0].slug)}`,
    }
  }
  if (firstIncompleteIdx !== -1) {
    const target = lessons.value[firstIncompleteIdx]
    return {
      label: t('Continue lesson {number}', { number: firstIncompleteIdx + 1 }),
      to: `/courses/${encodeURIComponent(slug.value)}/lessons/${encodeURIComponent(target.slug)}`,
    }
  }
  return {
    label: t('Review course'),
    to: `/courses/${encodeURIComponent(slug.value)}/lessons/${encodeURIComponent(lessons.value[0].slug)}`,
  }
})

const courseCoverImage = '/covers/courses.jpg'

const headerLinks = computed<DetailLinkItem[]>(() => {
  const items: DetailLinkItem[] = []
  const seen = new Set<string>()

  for (const lesson of lessons.value) {
    const resources = [
      { key: 'notebook', base: '/notebooks', icon: 'code', entity: lesson.notebook },
      { key: 'dataset', base: '/datasets', icon: 'dataset', entity: lesson.dataset },
      { key: 'benchmark', base: '/benchmarks', icon: 'leaderboard', entity: lesson.benchmark },
    ] as const
    for (const { key, base, icon, entity } of resources) {
      if (!entity) continue
      const id = `${key}:${entity.id}`
      if (seen.has(id)) continue
      seen.add(id)
      items.push({ label: entity.title, icon, to: entityTo(base, entity) })
    }
  }

  return items
})

const tabs = computed(() => [
  { id: 'overview', label: t('Overview') },
  { id: 'lessons', label: t('Lessons'), count: lessons.value.length },
  { id: 'discussion', label: t('Discussion') },
])

const totalDurationLabel = computed(() => {
  const sumMinutes = lessons.value.reduce((acc, lesson) => acc + (lesson.duration_minutes ?? 0), 0)
  if (sumMinutes > 0) {
    if (sumMinutes < 60) return t('{minutes} min', { minutes: sumMinutes })
    const hours = Math.floor(sumMinutes / 60)
    const mins = sumMinutes % 60
    return mins > 0
      ? t('{hours}h {mins}m', { hours, mins })
      : t('{hours}h', { hours })
  }
  if (course.value?.estimated_hours) {
    const hrs = course.value.estimated_hours
    return hrs === 1 ? t('{hours} hr', { hours: hrs }) : t('{hours} hrs', { hours: hrs })
  }
  return '—'
})

const learningOutcomes = computed(() =>
  (course.value?.learning_outcomes ?? []).filter((item) => item.trim().length > 0)
)

const prerequisites = computed(() =>
  (course.value?.prerequisites ?? []).filter((item) => item.trim().length > 0)
)

function levelVariant(level: string) {
  return getTagVariant(level)
}

const levelLabel = computed(() => {
  const level = course.value?.level
  if (!level) return t('general')
  if (level === 'beginner') return t('beginner')
  if (level === 'intermediate') return t('intermediate')
  if (level === 'advanced') return t('advanced')
  return level
})

// Collapsible sections + Table of Contents
const tocItems = computed<TocItem[]>(() => {
  if (!course.value) return []
  if (activeTab.value === 'overview') {
    const items: TocItem[] = [{ id: 'about-this-course', label: t('About this course') }]
    if (learningOutcomes.value.length > 0) {
      items.push({ id: 'what-youll-learn', label: t("What you'll learn") })
    }
    if (prerequisites.value.length > 0) {
      items.push({ id: 'prerequisites', label: t('Prerequisites') })
    }
    return items
  }
  if (activeTab.value === 'lessons' && lessons.value.length > 0) {
    return [{ id: 'course-syllabus', label: t('Syllabus') }]
  }
  return []
})

const collapsedSections = ref<Record<string, boolean>>({})

const allCollapsed = computed(
  () => tocItems.value.length > 0 && tocItems.value.every((item) => Boolean(collapsedSections.value[item.id]))
)

function toggleSection(id: string) {
  collapsedSections.value = {
    ...collapsedSections.value,
    [id]: !collapsedSections.value[id],
  }
}

function toggleAllSections() {
  const next = !allCollapsed.value
  const updated: Record<string, boolean> = { ...collapsedSections.value }
  for (const item of tocItems.value) {
    updated[item.id] = next
  }
  collapsedSections.value = updated
}

// Admin Overflow Menu
const isAdminMenuOpen = ref(false)

function toggleAdminMenu() {
  isAdminMenuOpen.value = !isAdminMenuOpen.value
}

function closeAdminMenu() {
  isAdminMenuOpen.value = false
}

function handleDocumentClick(event: MouseEvent) {
  if (!isAdminMenuOpen.value) return
  const target = event.target
  if (target instanceof Element && target.closest('[data-admin-menu]')) return
  closeAdminMenu()
}

function handleDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isAdminMenuOpen.value) {
    closeAdminMenu()
  }
}

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  document.addEventListener('keydown', handleDocumentKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
  document.removeEventListener('keydown', handleDocumentKeydown)
})

// ---------- Admin: Edit / Delete Course ----------
const isEditCourseOpen = ref(false)
const editCourseError = ref('')
const courseForm = reactive({
  title: '',
  summary: '',
  level: 'beginner',
  status: 'published',
  estimated_hours: null as number | null,
  learning_outcomes_text: '',
  prerequisites_text: '',
})

function openEditCourseModal() {
  closeAdminMenu()
  if (!course.value) return
  editCourseError.value = ''
  courseForm.title = course.value.title
  courseForm.summary = course.value.summary ?? ''
  courseForm.level = course.value.level || 'beginner'
  courseForm.status = course.value.status || 'published'
  courseForm.estimated_hours = course.value.estimated_hours ?? null
  courseForm.learning_outcomes_text = (course.value.learning_outcomes ?? []).join('\n')
  courseForm.prerequisites_text = (course.value.prerequisites ?? []).join('\n')
  isEditCourseOpen.value = true
}

function closeEditCourseModal() {
  isEditCourseOpen.value = false
  editCourseError.value = ''
}

async function handleSaveCourse() {
  if (!slug.value || !courseForm.title.trim()) return
  editCourseError.value = ''
  const learning_outcomes = courseForm.learning_outcomes_text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const prerequisitesList = courseForm.prerequisites_text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const parsedHours =
    courseForm.estimated_hours !== null && String(courseForm.estimated_hours).trim() !== ''
      ? Number(courseForm.estimated_hours)
      : null

  try {
    await updateCourseMutation.mutateAsync({
      slug: slug.value,
      title: courseForm.title.trim(),
      summary: courseForm.summary.trim() || null,
      level: courseForm.level,
      status: courseForm.status,
      learning_outcomes,
      prerequisites: prerequisitesList,
      estimated_hours: parsedHours,
    })
    closeEditCourseModal()
  } catch (err) {
    editCourseError.value = err instanceof Error ? err.message : t('Failed to update course')
  }
}

const isDeleteCourseOpen = ref(false)
const deleteCourseError = ref('')

function openDeleteCourseModal() {
  closeAdminMenu()
  deleteCourseError.value = ''
  isDeleteCourseOpen.value = true
}

async function handleDeleteCourse() {
  if (!slug.value) return
  deleteCourseError.value = ''
  try {
    await deleteCourseMutation.mutateAsync(slug.value)
    isDeleteCourseOpen.value = false
    router.push('/courses')
  } catch (err) {
    deleteCourseError.value = err instanceof Error ? err.message : t('Failed to delete course')
  }
}

// ---------- Admin: Add Lesson ----------
const isLessonModalOpen = ref(false)
const defaultLessonSortOrder = computed(
  () => lessons.value.reduce((max, l) => Math.max(max, l.sort_order), 0) + 1
)

function openAddLessonModal() {
  closeAdminMenu()
  isLessonModalOpen.value = true
}

function closeLessonModal() {
  isLessonModalOpen.value = false
}

async function handleLessonSaved(savedLesson: CourseLesson) {
  if (savedLesson?.slug && slug.value) {
    router.push(
      `/courses/${encodeURIComponent(slug.value)}/lessons/${encodeURIComponent(savedLesson.slug)}`
    )
    return
  }
  await refetch()
}
</script>

<template>
  <div class="min-h-full w-full bg-sqa-canvas text-sqa-text-primary">
    <!-- Loading -->
    <div v-if="isPending" class="py-6">
      <div class="mx-auto w-full max-w-[1120px] px-4 sm:px-6 lg:px-8 space-y-4">
        <div class="rounded-md bg-surface-card p-6 space-y-3">
          <Skeleton height="28px" width="45%" />
          <Skeleton height="16px" width="75%" />
          <Skeleton height="16px" width="35%" />
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Skeleton height="260px" class="lg:col-span-2" />
          <Skeleton height="260px" />
        </div>
      </div>
    </div>

    <!-- Error -->
    <div v-else-if="isError || !course" class="py-6">
      <div class="mx-auto w-full max-w-[1120px] px-4 sm:px-6 lg:px-8 space-y-4">
        <RouterLink
          to="/courses"
          class="inline-flex items-center gap-1.5 text-xs text-secondary hover:text-primary no-underline"
        >
          <ArrowLeft class="h-4 w-4" />
          <span>{{ t('Back to Courses') }}</span>
        </RouterLink>
        <Alert variant="danger" :title="t('Unable to load course')">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <span>{{ error instanceof Error ? error.message : t('Course not found.') }}</span>
            <Button size="sm" @click="() => refetch()">
              {{ t('Retry') }}
            </Button>
          </div>
        </Alert>
      </div>
    </div>

    <!-- Detail Layout -->
    <DetailPageLayout
      v-else
      back-to="/courses"
      :back-label="t('Back to Courses')"
      :host-name="course.owner_name || t('Instructor')"
      :author-to="course.owner_id ? `/researchers/${encodeURIComponent(course.owner_id)}` : undefined"
      :title="course.title"
      :description="course.summary || undefined"
      :cover-image="courseCoverImage"
      :links="headerLinks"
      :tabs="tabs"
      :active-tab="activeTab"
      @update:active-tab="handleTabChange"
    >
      <template #actions>
        <RouterLink
          v-if="primaryAction"
          :to="primaryAction.to"
          class="inline-flex h-9 items-center gap-2 rounded-full bg-accent px-4 text-xs font-medium text-white no-underline transition-colors hover:bg-accent-hover"
        >
          <PlayCircle class="h-4 w-4" />
          <span>{{ primaryAction.label }}</span>
        </RouterLink>

        <span
          class="rounded-full border border-subtle px-3.5 py-1.5 text-xs text-secondary tabular-nums"
        >
          {{ t('{completed} / {total} completed', { completed: completedCount, total: progressTotal }) }}
        </span>

        <div v-if="isAdmin" data-admin-menu class="relative">
          <button
            type="button"
            :aria-label="t('Course actions')"
            :aria-expanded="isAdminMenuOpen"
            class="inline-flex h-10 w-10 items-center justify-center rounded-full border border-subtle bg-transparent text-secondary hover:bg-surface-hover hover:text-primary transition-colors cursor-pointer"
            @click.stop="toggleAdminMenu"
          >
            <MoreHorizontal class="h-4 w-4" />
          </button>

          <div
            v-if="isAdminMenuOpen"
            role="menu"
            class="absolute right-0 mt-2 w-44 rounded-xl border border-subtle bg-surface-elevated p-1.5 shadow-popover z-30"
          >
            <button
              type="button"
              role="menuitem"
              class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-primary hover:bg-surface-hover transition-colors cursor-pointer bg-transparent border-0"
              @click="openEditCourseModal"
            >
              <Pencil class="h-3.5 w-3.5 text-secondary" />
              <span>{{ t('Edit Course') }}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-primary hover:bg-surface-hover transition-colors cursor-pointer bg-transparent border-0"
              @click="openAddLessonModal"
            >
              <Plus class="h-3.5 w-3.5 text-secondary" />
              <span>{{ t('Add Lesson') }}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-danger hover:bg-danger/10 transition-colors cursor-pointer bg-transparent border-0"
              @click="openDeleteCourseModal"
            >
              <Trash2 class="h-3.5 w-3.5" />
              <span>{{ t('Delete Course') }}</span>
            </button>
          </div>
        </div>
      </template>

      <!-- Main Tab Content -->
      <template #default>
        <!-- Tab 1: Overview -->
        <div v-if="activeTab === 'overview'">
          <DetailSection
            id="about-this-course"
            :title="t('About this course')"
            :collapsed="Boolean(collapsedSections['about-this-course'])"
            :first="true"
            @toggle="toggleSection('about-this-course')"
          >
            <p v-if="course.summary" class="text-sm text-secondary leading-relaxed m-0">
              {{ course.summary }}
            </p>
            <p v-else class="text-sm text-muted italic m-0">
              {{ t('No course overview provided.') }}
            </p>
          </DetailSection>

          <DetailSection
            v-if="learningOutcomes.length > 0"
            id="what-youll-learn"
            :title="t('What you\'ll learn')"
            :collapsed="Boolean(collapsedSections['what-youll-learn'])"
            @toggle="toggleSection('what-youll-learn')"
          >
            <ul class="m-0 list-none p-0 grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-2.5">
              <li
                v-for="(item, idx) in learningOutcomes"
                :key="idx"
                class="flex items-start gap-2.5 text-sm text-secondary leading-relaxed"
              >
                <CheckCircle2 class="h-4 w-4 text-success shrink-0 mt-0.5" />
                <span>{{ item }}</span>
              </li>
            </ul>
          </DetailSection>

          <DetailSection
            v-if="prerequisites.length > 0"
            id="prerequisites"
            :title="t('Prerequisites')"
            :collapsed="Boolean(collapsedSections['prerequisites'])"
            @toggle="toggleSection('prerequisites')"
          >
            <ul class="m-0 list-disc pl-5 space-y-1.5 text-sm text-secondary leading-relaxed">
              <li v-for="(item, idx) in prerequisites" :key="idx">
                {{ item }}
              </li>
            </ul>
          </DetailSection>
        </div>

        <!-- Tab 2: Lessons -->
        <div v-else-if="activeTab === 'lessons'">
          <EmptyState v-if="lessons.length === 0" :title="t('No lessons in this course yet')">
            <Button
              v-if="isAdmin"
              variant="secondary"
              size="sm"
              class="mt-3 rounded-full"
              @click="openAddLessonModal"
            >
              <Plus class="h-3.5 w-3.5" />
              <span>{{ t('Add First Lesson') }}</span>
            </Button>
          </EmptyState>

          <DetailSection
            v-else
            id="course-syllabus"
            :title="t('Syllabus')"
            :collapsed="Boolean(collapsedSections['course-syllabus'])"
            :first="true"
            @toggle="toggleSection('course-syllabus')"
          >
            <div class="space-y-1">
              <RouterLink
                v-for="(lesson, index) in lessons"
                :key="lesson.id"
                :to="`/courses/${encodeURIComponent(slug)}/lessons/${encodeURIComponent(lesson.slug)}`"
                class="group flex items-center justify-between gap-4 py-3 px-3 rounded-lg hover:bg-white/[0.03] transition-colors no-underline"
              >
                <div class="flex items-center gap-3 min-w-0">
                  <span class="w-5 text-center text-xs text-muted tabular-nums shrink-0">
                    {{ String(index + 1).padStart(2, '0') }}
                  </span>
                  <span class="text-sm font-medium text-primary group-hover:text-white truncate">
                    {{ lesson.title }}
                  </span>
                </div>

                <div class="flex items-center gap-3 text-xs text-muted tabular-nums shrink-0">
                  <span class="inline-flex items-center gap-1.5">
                    <PlayCircle
                      v-if="lesson.video_provider && lesson.video_id"
                      class="h-3.5 w-3.5"
                    />
                    <FileText v-else class="h-3.5 w-3.5" />
                    <Code2 v-if="lesson.notebook_id" class="h-3.5 w-3.5" />
                    <ListChecks
                      v-if="(lesson.quiz_count ?? lesson.quiz_questions?.length ?? 0) > 0"
                      class="h-3.5 w-3.5"
                    />
                  </span>
                  <span v-if="lesson.duration_minutes" class="w-12 text-right">
                    {{ t('{minutes} min', { minutes: lesson.duration_minutes }) }}
                  </span>
                  <CheckCircle2
                    v-if="isLessonCompleted(lesson)"
                    class="h-4 w-4 text-success shrink-0"
                    :aria-label="t('Completed')"
                  />
                </div>
              </RouterLink>
            </div>
          </DetailSection>
        </div>

        <!-- Tab 3: Discussion -->
        <div v-else-if="activeTab === 'discussion'" id="discussions" class="scroll-mt-20">
          <DiscussionPanel target-type="course" :target-id="course.id" />
        </div>
      </template>

      <!-- Right Metadata Rail -->
      <template #sidebar>
        <!-- Instructor -->
        <section>
          <div class="flex items-center justify-between gap-3">
            <div class="min-w-0">
              <h3 class="text-xs font-medium text-muted m-0">{{ t('Instructor') }}</h3>
              <RouterLink
                v-if="course.owner_id"
                :to="`/researchers/${encodeURIComponent(course.owner_id)}`"
                class="mt-1 block text-sm font-semibold text-primary hover:text-accent hover:underline transition-colors truncate no-underline"
              >
                {{ course.owner_name || t('Instructor') }}
              </RouterLink>
              <div v-else class="mt-1 text-sm font-semibold text-primary truncate">
                {{ course.owner_name || t('Instructor') }}
              </div>
            </div>
            <RouterLink
              v-if="course.owner_id"
              :to="`/researchers/${encodeURIComponent(course.owner_id)}`"
              class="shrink-0 transition-opacity hover:opacity-85"
            >
              <img
                src="/default-avatar.svg"
                :alt="course.owner_name || t('Instructor avatar')"
                class="w-10 h-10 rounded-full object-cover bg-surface-card block"
              />
            </RouterLink>
            <img
              v-else
              src="/default-avatar.svg"
              :alt="course.owner_name || t('Instructor avatar')"
              class="w-10 h-10 rounded-full object-cover bg-surface-card shrink-0"
            />
          </div>
        </section>

        <!-- Specs & Stats -->
        <section>
          <h3 class="text-xs font-medium text-muted mb-3">{{ t('Specs') }}</h3>
          <dl class="space-y-2.5 text-xs m-0 tabular-nums">
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('Level') }}</dt>
              <dd class="m-0">
                <Badge :variant="levelVariant(course.level)" size="sm" dot>
                  {{ levelLabel }}
                </Badge>
              </dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('Lessons') }}</dt>
              <dd class="m-0 font-medium text-primary">{{ lessons.length }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('Duration') }}</dt>
              <dd class="m-0 font-medium text-primary">{{ totalDurationLabel }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('Progress') }}</dt>
              <dd class="m-0 font-medium text-primary">
                {{ completedCount }} / {{ progressTotal }}
              </dd>
            </div>
            <div v-if="course.updated_at" class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('Updated') }}</dt>
              <dd class="m-0 text-secondary">{{ formatDate(course.updated_at) }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-muted">{{ t('Created') }}</dt>
              <dd class="m-0 text-secondary">{{ formatDate(course.created_at) }}</dd>
            </div>
          </dl>
        </section>

        <TableOfContents
          v-if="tocItems.length > 0"
          :items="tocItems"
          collapsible
          :all-collapsed="allCollapsed"
          @toggle-all="toggleAllSections"
        />
      </template>
    </DetailPageLayout>

    <!-- Edit Course Modal -->
    <Modal
      :open="isEditCourseOpen"
      :title="t('Edit Course')"
      @close="closeEditCourseModal"
    >
      <Alert v-if="editCourseError" variant="danger" class="mb-4">
        {{ editCourseError }}
      </Alert>

      <form id="edit-course-form" class="space-y-4" @submit.prevent="handleSaveCourse">
        <div>
          <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Title *') }}</label>
          <input
            v-model="courseForm.title"
            type="text"
            required
            maxlength="200"
            class="h-10 w-full rounded-lg border border-subtle bg-page px-3.5 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Summary') }}</label>
          <textarea
            v-model="courseForm.summary"
            rows="3"
            maxlength="500"
            class="w-full rounded-lg border border-subtle bg-page px-3.5 py-2.5 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </div>

        <div class="grid gap-4 sm:grid-cols-3">
          <div>
            <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Level') }}</label>
            <select
              v-model="courseForm.level"
              class="h-10 w-full rounded-lg border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:border-accent focus:outline-none"
            >
              <option value="beginner">{{ t('beginner') }}</option>
              <option value="intermediate">{{ t('intermediate') }}</option>
              <option value="advanced">{{ t('advanced') }}</option>
            </select>
          </div>
          <div>
            <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Status') }}</label>
            <select
              v-model="courseForm.status"
              class="h-10 w-full rounded-lg border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:border-accent focus:outline-none"
            >
              <option value="published">{{ t('published') }}</option>
              <option value="draft">{{ t('draft') }}</option>
            </select>
          </div>
          <div>
            <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Estimated hours') }}</label>
            <input
              v-model.number="courseForm.estimated_hours"
              type="number"
              min="0.25"
              max="200"
              step="0.25"
              :placeholder="t('e.g. 2.5')"
              class="h-10 w-full rounded-lg border border-subtle bg-page px-3.5 text-base md:text-sm text-primary tabular-nums placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-medium text-secondary">
            {{ t('Learning outcomes (one per line)') }}
          </label>
          <textarea
            v-model="courseForm.learning_outcomes_text"
            rows="3"
            :placeholder="[t('Build and simulate Bell-state circuits'), t('Measure entanglement fidelity across backends')].join('\n')"
            class="w-full rounded-lg border border-subtle bg-page px-3.5 py-2.5 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-medium text-secondary">
            {{ t('Prerequisites (one per line)') }}
          </label>
          <textarea
            v-model="courseForm.prerequisites_text"
            rows="3"
            :placeholder="[t('Basic Python programming'), t('Introductory linear algebra')].join('\n')"
            class="w-full rounded-lg border border-subtle bg-page px-3.5 py-2.5 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </div>
      </form>

      <template #footer>
        <Button variant="secondary" type="button" @click="closeEditCourseModal">{{ t('Cancel') }}</Button>
        <Button
          type="submit"
          form="edit-course-form"
          variant="primary"
          :disabled="updateCourseMutation.isPending.value"
        >
          {{ updateCourseMutation.isPending.value ? t('Saving...') : t('Save Course') }}
        </Button>
      </template>
    </Modal>

    <!-- Delete Course Confirmation Modal -->
    <Modal
      :open="isDeleteCourseOpen"
      :title="t('Delete Course')"
      size="sm"
      @close="isDeleteCourseOpen = false"
    >
      <p class="m-0 text-sm text-secondary">
        {{ t('Are you sure you want to delete') }}
        <strong class="text-primary">{{ course?.title }}</strong>? {{ t('This will permanently remove the course and all of its lessons.') }}
      </p>
      <Alert v-if="deleteCourseError" variant="danger" class="mt-3">
        {{ deleteCourseError }}
      </Alert>

      <template #footer>
        <Button variant="secondary" type="button" @click="isDeleteCourseOpen = false">{{ t('Cancel') }}</Button>
        <Button
          variant="danger"
          type="button"
          :disabled="deleteCourseMutation.isPending.value"
          @click="handleDeleteCourse"
        >
          {{ deleteCourseMutation.isPending.value ? t('Deleting...') : t('Delete Course') }}
        </Button>
      </template>
    </Modal>

    <!-- Add Lesson Modal -->
    <CourseLessonModal
      :open="isLessonModalOpen"
      :slug="slug"
      :lesson="null"
      :default-sort-order="defaultLessonSortOrder"
      @close="closeLessonModal"
      @saved="handleLessonSaved"
    />
  </div>
</template>

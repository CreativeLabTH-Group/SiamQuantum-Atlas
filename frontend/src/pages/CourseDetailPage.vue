<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Database,
  FileCode2,
  Lock,
  Trophy,
  User,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useCompleteLessonMutation,
  useCourseDetailQuery,
  type CourseLesson,
} from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'

const route = useRoute()
const slug = computed(() => String(route.params.slug ?? ''))

const { data: authUser } = useAuthUserQuery()
const { data, isPending, isError, error, refetch } = useCourseDetailQuery(slug)
const completeMutation = useCompleteLessonMutation()

const course = computed(() => data.value?.course ?? null)
const lessons = computed<CourseLesson[]>(() =>
  [...(data.value?.lessons ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
)
const completedIds = computed(() => new Set<number>(data.value?.completed_lesson_ids ?? []))

const activeLessonId = ref<number | null>(null)
const actionError = ref('')

watch(
  lessons,
  (list) => {
    if (list.length === 0) {
      activeLessonId.value = null
      return
    }
    if (!list.some((lesson) => lesson.id === activeLessonId.value)) {
      activeLessonId.value = list[0].id
    }
  },
  { immediate: true }
)

const activeLesson = computed<CourseLesson | null>(
  () => lessons.value.find((lesson) => lesson.id === activeLessonId.value) ?? null
)

const completedCount = computed(
  () => lessons.value.filter((lesson) => completedIds.value.has(lesson.id)).length
)

const isActiveCompleted = computed(() =>
  activeLesson.value ? completedIds.value.has(activeLesson.value.id) : false
)

function selectLesson(lessonId: number) {
  actionError.value = ''
  activeLessonId.value = lessonId
}

async function handleMarkComplete() {
  if (!activeLesson.value || !slug.value || isActiveCompleted.value) return
  actionError.value = ''
  try {
    await completeMutation.mutateAsync({
      slug: slug.value,
      lessonId: activeLesson.value.id,
    })
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Failed to mark lesson complete'
  }
}

function levelVariant(level: string): 'success' | 'warning' | 'danger' | 'primary' | 'neutral' {
  const normalized = level.toLowerCase()
  if (normalized === 'beginner' || normalized === 'intro') return 'success'
  if (normalized === 'intermediate') return 'primary'
  if (normalized === 'advanced') return 'warning'
  return 'neutral'
}
</script>

<template>
  <div class="mx-auto w-full max-w-[1440px] space-y-6 pb-20 md:pb-8">
    <RouterLink
      to="/courses"
      class="inline-flex items-center gap-2 text-xs text-cyan-300 hover:text-cyan-200"
    >
      <ArrowLeft class="h-3.5 w-3.5" />
      Back to Courses
    </RouterLink>

    <div v-if="isPending" class="space-y-4">
      <Skeleton variant="card" />
      <div class="grid gap-6 lg:grid-cols-3">
        <Skeleton variant="card" />
        <div class="lg:col-span-2">
          <Skeleton variant="card" />
        </div>
      </div>
    </div>

    <Alert v-else-if="isError || !course" variant="danger" title="Failed to load course">
      <span>{{ error instanceof Error ? error.message : 'Course not found' }}</span>
      <button type="button" class="ml-3 underline hover:text-white" @click="() => refetch()">
        Retry
      </button>
    </Alert>

    <template v-else>
      <Card>
        <div class="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div class="space-y-2">
            <div class="flex flex-wrap items-center gap-2">
              <Badge :variant="levelVariant(course.level)" dot>
                {{ course.level || 'general' }}
              </Badge>
              <Badge variant="neutral">
                {{ lessons.length }} {{ lessons.length === 1 ? 'lesson' : 'lessons' }}
              </Badge>
              <Badge v-if="authUser" variant="success">
                {{ completedCount }} / {{ lessons.length }} completed
              </Badge>
            </div>
            <h1 class="font-display text-2xl font-bold text-white">{{ course.title }}</h1>
            <p class="text-xs leading-relaxed text-slate-300">
              {{ course.summary || 'Structured quantum computing course.' }}
            </p>
            <div class="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-400">
              <span class="flex items-center gap-1.5">
                <User class="h-3.5 w-3.5 text-cyan-300" />
                {{ course.owner_name || 'Instructor' }}
              </span>
            </div>
          </div>
        </div>
      </Card>

      <EmptyState v-if="lessons.length === 0" title="No lessons in this course yet" />

      <div v-else class="grid gap-6 lg:grid-cols-3">
        <!-- Ordered Lessons Sidebar -->
        <Card title="Lessons" :subtitle="`${lessons.length} ordered modules`">
          <div class="space-y-2">
            <button
              v-for="(lesson, index) in lessons"
              :key="lesson.id"
              type="button"
              class="flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs transition"
              :class="
                lesson.id === activeLesson?.id
                  ? 'border-cyan-400/60 bg-cyan-500/15 text-white'
                  : 'border-white/10 bg-[#082c3d]/70 text-slate-300 hover:border-white/25 hover:text-white'
              "
              @click="selectLesson(lesson.id)"
            >
              <span class="flex items-center gap-2.5 min-w-0">
                <span class="font-mono text-[11px] text-cyan-300 flex-none">
                  {{ String(index + 1).padStart(2, '0') }}
                </span>
                <span class="truncate font-medium">{{ lesson.title }}</span>
              </span>
              <Badge v-if="completedIds.has(lesson.id)" variant="success" size="sm">
                <CheckCircle2 class="h-3 w-3" />
                Done
              </Badge>
            </button>
          </div>
        </Card>

        <!-- Active Lesson Content -->
        <div class="lg:col-span-2">
          <Card v-if="activeLesson" :title="activeLesson.title">
            <template #icon>
              <BookOpen class="h-5 w-5 text-cyan-300 flex-none" />
            </template>
            <template #header-right>
              <Badge v-if="isActiveCompleted" variant="success" size="md" dot>
                Completed
              </Badge>
            </template>

            <Alert v-if="actionError" variant="danger" title="Could not update progress">
              {{ actionError }}
            </Alert>

            <div class="rounded-2xl border border-white/10 bg-[#082c3d]/70 p-4 sm:p-5">
              <div class="whitespace-pre-wrap text-sm leading-relaxed text-slate-200 select-text">
                {{ activeLesson.content_md || 'No content provided for this lesson.' }}
              </div>
            </div>

            <!-- Attached Resources -->
            <div
              v-if="activeLesson.dataset_id || activeLesson.benchmark_id || activeLesson.notebook_id"
              class="space-y-2 pt-1"
            >
              <h3 class="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                Attached Resources
              </h3>
              <div class="flex flex-wrap gap-2.5">
                <RouterLink
                  v-if="activeLesson.dataset_id"
                  :to="{ path: '/datasets', query: { id: String(activeLesson.dataset_id) } }"
                  class="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-cyan-200 transition hover:border-cyan-400/50 hover:bg-white/10"
                >
                  <Database class="h-3.5 w-3.5 text-cyan-300" />
                  Dataset #{{ activeLesson.dataset_id }}
                </RouterLink>
                <RouterLink
                  v-if="activeLesson.benchmark_id"
                  :to="{ path: '/benchmarks', query: { id: String(activeLesson.benchmark_id) } }"
                  class="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-cyan-200 transition hover:border-cyan-400/50 hover:bg-white/10"
                >
                  <Trophy class="h-3.5 w-3.5 text-amber-300" />
                  Benchmark #{{ activeLesson.benchmark_id }}
                </RouterLink>
                <RouterLink
                  v-if="activeLesson.notebook_id"
                  :to="{ path: '/notebooks', query: { id: String(activeLesson.notebook_id) } }"
                  class="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-cyan-200 transition hover:border-cyan-400/50 hover:bg-white/10"
                >
                  <FileCode2 class="h-3.5 w-3.5 text-emerald-300" />
                  Notebook #{{ activeLesson.notebook_id }}
                </RouterLink>
              </div>
            </div>

            <!-- Lesson Completion Action -->
            <div class="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
              <template v-if="authUser">
                <div class="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2
                    class="h-4 w-4"
                    :class="isActiveCompleted ? 'text-emerald-400' : 'text-slate-500'"
                  />
                  <span>
                    {{
                      isActiveCompleted
                        ? 'You have completed this lesson.'
                        : 'Mark this lesson complete to track your progress.'
                    }}
                  </span>
                </div>
                <button
                  v-if="!isActiveCompleted"
                  type="button"
                  :disabled="completeMutation.isPending.value"
                  class="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
                  @click="handleMarkComplete"
                >
                  <CheckCircle2 class="h-4 w-4" />
                  {{ completeMutation.isPending.value ? 'Saving...' : 'Mark Lesson Complete' }}
                </button>
                <Badge v-else variant="success" size="md" dot>
                  Lesson Completed
                </Badge>
              </template>
              <template v-else>
                <div class="flex items-center gap-2 text-xs text-slate-400">
                  <Lock class="h-3.5 w-3.5 text-slate-400" />
                  <span>Sign in to track lesson completion.</span>
                </div>
                <RouterLink
                  :to="`/login?redirect=${encodeURIComponent(route.fullPath)}`"
                  class="inline-flex items-center rounded-xl border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-cyan-200 transition hover:border-cyan-400/50 hover:bg-white/10"
                >
                  Sign In
                </RouterLink>
              </template>
            </div>
          </Card>
        </div>
      </div>
    </template>
  </div>
</template>

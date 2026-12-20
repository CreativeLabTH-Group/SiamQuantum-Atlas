<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Check, Plus, Trash2, X } from 'lucide-vue-next'
import {
  useAddCourseLessonMutation,
  useAdminLessonQuizQuery,
  useBenchmarksQuery,
  useDatasetsQuery,
  useNotebooksQuery,
  useCreateQuizQuestionMutation,
  useDeleteQuizQuestionMutation,
  useUpdateCourseLessonMutation,
  type CourseLesson,
} from '@/api/queries'
import LessonVideo from '@/components/LessonVideo.vue'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import MarkdownRenderer from '@/components/ui/MarkdownRenderer.vue'
import Modal from '@/components/ui/Modal.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { normalizeVideoUrl } from '@/lib/video'
import { t } from '@/composables/useLocale'

const props = defineProps<{
  open: boolean
  slug: string
  lesson: CourseLesson | null
  defaultSortOrder: number
}>()

// Admin-only pickers: fetched lazily, only while the modal is open.
const isOpen = computed(() => props.open)
const datasetsParams = ref({ page: 1, limit: 100 })
const benchmarksParams = ref({ page: 1, limit: 100 })
const { data: datasetsData } = useDatasetsQuery(datasetsParams, isOpen)
const { data: benchmarksData } = useBenchmarksQuery(benchmarksParams, isOpen)
const { data: notebooksData } = useNotebooksQuery(undefined, isOpen)
const datasets = computed(() => datasetsData.value?.items ?? [])
const benchmarks = computed(() => benchmarksData.value?.items ?? [])
const notebooks = computed(() => notebooksData.value ?? [])

const emit = defineEmits<{
  close: []
  saved: [lesson: CourseLesson]
}>()

const addLessonMutation = useAddCourseLessonMutation()
const updateLessonMutation = useUpdateCourseLessonMutation()
const createQuizQuestionMutation = useCreateQuizQuestionMutation()
const deleteQuizQuestionMutation = useDeleteQuizQuestionMutation()

const slugRef = computed(() => props.slug)
const editingLessonId = computed<number | null>(() => props.lesson?.id ?? null)

const lessonEditorTab = ref<'write' | 'preview'>('write')
const lessonFormError = ref('')
const lessonForm = reactive({
  title: '',
  sort_order: 1,
  duration_minutes: null as number | null,
  video_url: '',
  content_md: '',
  dataset_id: null as number | null,
  benchmark_id: null as number | null,
  notebook_id: null as number | null,
})

const parsedLessonVideo = computed(() => {
  const trimmed = lessonForm.video_url.trim()
  if (!trimmed) return null
  return normalizeVideoUrl(trimmed)
})

const lessonVideoError = computed(() => {
  const trimmed = lessonForm.video_url.trim()
  if (!trimmed) return ''
  return parsedLessonVideo.value ? '' : t('Enter a valid https:// YouTube or Vimeo URL.')
})

const isLessonSaving = computed(
  () => addLessonMutation.isPending.value || updateLessonMutation.isPending.value
)

function buildLessonVideoUrl(lesson: CourseLesson): string {
  if (lesson.video_provider === 'youtube' && lesson.video_id) {
    return `https://www.youtube.com/watch?v=${lesson.video_id}`
  }
  if (lesson.video_provider === 'vimeo' && lesson.video_id) {
    return `https://vimeo.com/${lesson.video_id}`
  }
  return ''
}

// ---------- Admin: Lesson Quiz Questions ----------
const activeAdminLessonId = computed<number | null>(() => (props.open ? editingLessonId.value : null))
const { data: adminQuizData, isPending: isAdminQuizPending } = useAdminLessonQuizQuery(
  slugRef,
  activeAdminLessonId
)
const adminQuizQuestions = computed(() => adminQuizData.value ?? [])

const quizFormError = ref('')
const deletingQuestionId = ref<number | null>(null)
const newQuizForm = reactive({
  prompt_md: '',
  kind: 'single' as 'single' | 'multi',
  options: ['', ''],
  correct_indices: [0] as number[],
  explanation_md: '',
})

function resetQuizBuilder() {
  quizFormError.value = ''
  newQuizForm.prompt_md = ''
  newQuizForm.kind = 'single'
  newQuizForm.options = ['', '']
  newQuizForm.correct_indices = [0]
  newQuizForm.explanation_md = ''
}

function syncFormFromProps() {
  lessonEditorTab.value = 'write'
  lessonFormError.value = ''
  resetQuizBuilder()

  if (props.lesson) {
    lessonForm.title = props.lesson.title
    lessonForm.sort_order = props.lesson.sort_order
    lessonForm.duration_minutes = props.lesson.duration_minutes ?? null
    lessonForm.video_url = buildLessonVideoUrl(props.lesson)
    lessonForm.content_md = props.lesson.content_md
    lessonForm.dataset_id = props.lesson.dataset_id ?? null
    lessonForm.benchmark_id = props.lesson.benchmark_id ?? null
    lessonForm.notebook_id = props.lesson.notebook_id ?? null
  } else {
    lessonForm.title = ''
    lessonForm.sort_order = props.defaultSortOrder
    lessonForm.duration_minutes = null
    lessonForm.video_url = ''
    lessonForm.content_md = ''
    lessonForm.dataset_id = null
    lessonForm.benchmark_id = null
    lessonForm.notebook_id = null
  }
}

watch(
  [() => props.open, () => props.lesson],
  ([isOpen]) => {
    if (isOpen) {
      syncFormFromProps()
    }
  },
  { immediate: true }
)

function closeModal() {
  lessonFormError.value = ''
  emit('close')
}

async function handleSaveLesson() {
  if (!props.slug || !lessonForm.title.trim() || !lessonForm.content_md.trim()) {
    lessonFormError.value = t('Title and markdown content are required.')
    return
  }
  if (lessonVideoError.value) {
    lessonFormError.value = lessonVideoError.value
    return
  }
  const rawDuration = lessonForm.duration_minutes
  const hasDuration =
    rawDuration !== null && rawDuration !== undefined && String(rawDuration).trim() !== ''
  const durationMinutes = hasDuration ? Number(rawDuration) : null
  if (
    durationMinutes !== null &&
    (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 600)
  ) {
    lessonFormError.value = t('Duration must be a whole number between 1 and 600 minutes.')
    return
  }

  lessonFormError.value = ''
  const payload = {
    title: lessonForm.title.trim(),
    sort_order: Math.max(1, Number(lessonForm.sort_order) || 1),
    duration_minutes: durationMinutes,
    video_url: lessonForm.video_url.trim() || null,
    content_md: lessonForm.content_md,
    dataset_id: lessonForm.dataset_id || null,
    benchmark_id: lessonForm.benchmark_id || null,
    notebook_id: lessonForm.notebook_id || null,
  }

  try {
    const saved =
      editingLessonId.value !== null
        ? await updateLessonMutation.mutateAsync({
            slug: props.slug,
            lessonId: editingLessonId.value,
            ...payload,
          })
        : await addLessonMutation.mutateAsync({
            slug: props.slug,
            ...payload,
          })
    emit('saved', saved)
    emit('close')
  } catch (err) {
    lessonFormError.value = err instanceof Error ? err.message : t('Failed to save lesson')
  }
}

function setQuizKind(kind: 'single' | 'multi') {
  newQuizForm.kind = kind
  if (kind === 'single' && newQuizForm.correct_indices.length > 1) {
    newQuizForm.correct_indices = [newQuizForm.correct_indices[0]]
  }
}

function toggleQuizCorrectIndex(index: number) {
  if (newQuizForm.kind === 'single') {
    newQuizForm.correct_indices = [index]
    return
  }
  const existing = newQuizForm.correct_indices.indexOf(index)
  if (existing >= 0) {
    newQuizForm.correct_indices = newQuizForm.correct_indices.filter((i) => i !== index)
  } else {
    newQuizForm.correct_indices = [...newQuizForm.correct_indices, index].sort((a, b) => a - b)
  }
}

function addQuizOption() {
  if (newQuizForm.options.length >= 6) return
  newQuizForm.options.push('')
}

function removeQuizOption(index: number) {
  if (newQuizForm.options.length <= 2) return
  newQuizForm.options.splice(index, 1)
  newQuizForm.correct_indices = newQuizForm.correct_indices
    .filter((i) => i !== index)
    .map((i) => (i > index ? i - 1 : i))
  if (newQuizForm.kind === 'single' && newQuizForm.correct_indices.length === 0) {
    newQuizForm.correct_indices = [0]
  }
}

async function handleCreateQuizQuestion() {
  if (!props.slug || editingLessonId.value === null) return
  const prompt = newQuizForm.prompt_md.trim()
  if (!prompt) {
    quizFormError.value = t('Question prompt is required.')
    return
  }
  const trimmedOptions = newQuizForm.options.map((opt) => opt.trim())
  if (trimmedOptions.length < 2 || trimmedOptions.length > 6 || trimmedOptions.some((opt) => !opt)) {
    quizFormError.value = t('Provide between 2 and 6 non-empty options.')
    return
  }
  if (newQuizForm.correct_indices.length === 0) {
    quizFormError.value = t('Select at least one correct option.')
    return
  }

  quizFormError.value = ''
  try {
    await createQuizQuestionMutation.mutateAsync({
      slug: props.slug,
      lessonId: editingLessonId.value,
      prompt_md: prompt,
      kind: newQuizForm.kind,
      options: trimmedOptions,
      correct_indices: newQuizForm.correct_indices,
      explanation_md: newQuizForm.explanation_md.trim() || null,
    })
    resetQuizBuilder()
  } catch (err) {
    quizFormError.value = err instanceof Error ? err.message : t('Failed to add quiz question')
  }
}

async function handleDeleteQuizQuestion(questionId: number) {
  if (!props.slug || editingLessonId.value === null) return
  quizFormError.value = ''
  deletingQuestionId.value = questionId
  try {
    await deleteQuizQuestionMutation.mutateAsync({
      slug: props.slug,
      lessonId: editingLessonId.value,
      questionId,
    })
  } catch (err) {
    quizFormError.value = err instanceof Error ? err.message : t('Failed to delete quiz question')
  } finally {
    deletingQuestionId.value = null
  }
}
</script>

<template>
  <Modal
    :open="open"
    :title="editingLessonId !== null ? t('Edit Lesson') : t('Add Lesson')"
    size="xl"
    @close="closeModal"
  >
    <template #header>
      <h2 class="m-0 text-lg font-medium tracking-tight sm:text-xl">
        {{ editingLessonId !== null ? t('Edit Lesson') : t('Add Lesson') }}
      </h2>
    </template>

    <Alert v-if="lessonFormError" variant="danger" class="mb-4">
      {{ lessonFormError }}
    </Alert>

    <form id="lesson-form" class="space-y-4" @submit.prevent="handleSaveLesson">
          <div class="grid gap-4 sm:grid-cols-6">
            <div class="sm:col-span-4">
              <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Lesson Title *') }}</label>
              <input
                v-model="lessonForm.title"
                type="text"
                required
                maxlength="200"
                :placeholder="t('e.g. Quantum Fourier Transform')"
                class="h-10 w-full rounded-sqa-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Sort Order') }}</label>
              <input
                v-model.number="lessonForm.sort_order"
                type="number"
                min="1"
                required
                class="h-10 w-full rounded-sqa-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary font-sans tabular-nums focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Duration (minutes)') }}</label>
              <input
                v-model.number="lessonForm.duration_minutes"
                type="number"
                min="1"
                max="600"
                placeholder="15"
                class="h-10 w-full rounded-sqa-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary font-sans tabular-nums placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Video URL (YouTube or Vimeo)') }}</label>
            <input
              v-model="lessonForm.video_url"
              type="url"
              maxlength="500"
              :placeholder="t('https://www.youtube.com/watch?v=... or https://vimeo.com/...')"
              class="h-10 w-full rounded-sqa-sm border border-subtle bg-page px-3.5 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
            />
            <p v-if="lessonVideoError" class="mt-1.5 mb-0 text-xs text-danger">
              {{ lessonVideoError }}
            </p>
            <div v-else-if="parsedLessonVideo" class="mt-3">
              <LessonVideo
                :provider="parsedLessonVideo.provider"
                :video-id="parsedLessonVideo.id"
                :title="lessonForm.title || t('Lesson video preview')"
                :duration-minutes="lessonForm.duration_minutes"
              />
            </div>
          </div>

          <div>
            <div class="mb-2 flex flex-wrap items-center justify-between gap-3">
              <label class="text-xs font-medium text-secondary">{{ t('Content (Markdown + LaTeX) *') }}</label>
              <div class="inline-flex rounded-full border border-subtle bg-page p-0.5">
                <button
                  type="button"
                  class="inline-flex min-h-10 items-center rounded-full px-3 py-1 text-xs transition-colors cursor-pointer"
                  :class="
                    lessonEditorTab === 'write'
                      ? 'bg-surface-hover text-primary'
                      : 'text-secondary hover:text-primary'
                  "
                  @click="lessonEditorTab = 'write'"
                >
                  {{ t('Write') }}
                </button>
                <button
                  type="button"
                  class="inline-flex min-h-10 items-center rounded-full px-3 py-1 text-xs transition-colors cursor-pointer"
                  :class="
                    lessonEditorTab === 'preview'
                      ? 'bg-surface-hover text-primary'
                      : 'text-secondary hover:text-primary'
                  "
                  @click="lessonEditorTab = 'preview'"
                >
                  {{ t('Preview') }}
                </button>
              </div>
            </div>

            <textarea
              v-if="lessonEditorTab === 'write'"
              v-model="lessonForm.content_md"
              rows="12"
              required
              :placeholder="t('Write lesson markdown content...')"
              class="w-full rounded-sqa-sm border border-subtle bg-page px-3.5 py-2.5 font-mono text-base md:text-sm leading-relaxed text-primary placeholder:text-muted focus:border-accent focus:outline-none"
            />
            <div
              v-else
              class="min-h-[260px] rounded-sqa-sm border border-subtle bg-page p-4"
            >
              <MarkdownRenderer :content="lessonForm.content_md || `*${t('Nothing to preview yet.')}*`" />
            </div>
          </div>

          <div class="grid gap-4 sm:grid-cols-3">
            <div>
              <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Dataset') }}</label>
              <select
                v-model="lessonForm.dataset_id"
                class="h-10 w-full rounded-sqa-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:border-accent focus:outline-none"
              >
                <option :value="null">{{ t('None') }}</option>
                <option v-for="ds in datasets" :key="ds.id" :value="ds.id">
                  {{ ds.title }}
                </option>
              </select>
            </div>
            <div>
              <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Benchmark') }}</label>
              <select
                v-model="lessonForm.benchmark_id"
                class="h-10 w-full rounded-sqa-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:border-accent focus:outline-none"
              >
                <option :value="null">{{ t('None') }}</option>
                <option v-for="bm in benchmarks" :key="bm.id" :value="bm.id">
                  {{ bm.title }}
                </option>
              </select>
            </div>
            <div>
              <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Notebook') }}</label>
              <select
                v-model="lessonForm.notebook_id"
                class="h-10 w-full rounded-sqa-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary focus:border-accent focus:outline-none"
              >
                <option :value="null">{{ t('None') }}</option>
                <option v-for="nb in notebooks" :key="nb.id" :value="nb.id">
                  {{ nb.title }}
                </option>
              </select>
            </div>
          </div>

    </form>

        <!-- Quiz Questions Builder (existing lesson only) -->
        <section v-if="editingLessonId !== null" class="mt-6 border-t border-subtle pt-5 space-y-4">
          <div class="flex items-center justify-between gap-3">
            <h3 class="m-0 text-sm font-medium text-primary">{{ t('Quiz Questions') }}</h3>
            <span class="text-xs text-muted font-sans tabular-nums">
              {{ adminQuizQuestions.length }} / 10
            </span>
          </div>

          <Alert v-if="quizFormError" variant="danger">
            {{ quizFormError }}
          </Alert>

          <div v-if="isAdminQuizPending" class="space-y-3" aria-busy="true" aria-hidden="true">
            <Skeleton v-for="i in 3" :key="i" height="h-16" width="w-full" />
          </div>
          <p v-else-if="adminQuizQuestions.length === 0" class="m-0 text-xs text-muted">
            {{ t('No quiz questions yet. Add up to 10 questions below.') }}
          </p>
          <div v-else class="divide-y divide-subtle border-y border-subtle">
            <div
              v-for="(question, qIndex) in adminQuizQuestions"
              :key="question.id"
              class="flex items-start justify-between gap-3 py-3"
            >
              <div class="min-w-0 flex-1 space-y-1.5">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-medium text-muted font-sans tabular-nums">
                    {{ t('Q{number}', { number: qIndex + 1 }) }}
                  </span>
                  <Badge variant="neutral">
                    {{ question.kind === 'multi' ? t('Multi-select') : t('Single choice') }}
                  </Badge>
                </div>
                <p class="m-0 text-xs text-primary break-words">{{ question.prompt_md }}</p>
                <ul class="m-0 list-none p-0 space-y-0.5 text-xs text-secondary">
                  <li
                    v-for="(opt, optIdx) in question.options"
                    :key="optIdx"
                    class="flex items-center gap-1.5"
                    :class="question.correct_indices.includes(optIdx) ? 'text-success font-medium' : ''"
                  >
                    <Check v-if="question.correct_indices.includes(optIdx)" class="h-3 w-3 shrink-0" />
                    <span v-else class="inline-block w-3 shrink-0 text-center text-muted font-sans tabular-nums">
                      {{ optIdx + 1 }}.
                    </span>
                    <span>{{ opt }}</span>
                  </li>
                </ul>
                <p v-if="question.explanation_md" class="m-0 text-[11px] text-muted">
                  {{ t('Explanation: {text}', { text: question.explanation_md }) }}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                class="min-h-10"
                :aria-label="t('Delete question')"
                :disabled="deletingQuestionId === question.id"
                @click="handleDeleteQuizQuestion(question.id)"
              >
                <Trash2 class="h-3.5 w-3.5 text-danger" />
              </Button>
            </div>
          </div>

          <!-- Add New Quiz Question -->
          <div v-if="adminQuizQuestions.length < 10" class="space-y-3 pt-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-medium text-secondary">{{ t('Add Question') }}</span>
              <div class="inline-flex rounded-full border border-subtle bg-page p-0.5">
                <button
                  type="button"
                  class="inline-flex min-h-10 items-center rounded-full px-3 py-1 text-xs transition-colors cursor-pointer"
                  :class="
                    newQuizForm.kind === 'single'
                      ? 'bg-surface-hover text-primary'
                      : 'text-secondary hover:text-primary'
                  "
                  @click="setQuizKind('single')"
                >
                  {{ t('Single choice') }}
                </button>
                <button
                  type="button"
                  class="inline-flex min-h-10 items-center rounded-full px-3 py-1 text-xs transition-colors cursor-pointer"
                  :class="
                    newQuizForm.kind === 'multi'
                      ? 'bg-surface-hover text-primary'
                      : 'text-secondary hover:text-primary'
                  "
                  @click="setQuizKind('multi')"
                >
                  {{ t('Multi-select') }}
                </button>
              </div>
            </div>

            <div>
              <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Prompt (Markdown + LaTeX) *') }}</label>
              <textarea
                v-model="newQuizForm.prompt_md"
                rows="2"
                :placeholder="t('Enter question prompt...')"
                class="w-full rounded-sqa-sm border border-subtle bg-page px-3.5 py-2 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </div>

            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <label class="text-xs font-medium text-secondary">
                  {{ t('Options (2–6, mark correct)') }}
                </label>
                <Button
                  v-if="newQuizForm.options.length < 6"
                  variant="outline"
                  size="sm"
                  class="min-h-10"
                  @click="addQuizOption"
                >
                  <Plus class="h-3.5 w-3.5" />
                  {{ t('Add option') }}
                </Button>
              </div>

              <div
                v-for="(_, optIdx) in newQuizForm.options"
                :key="optIdx"
                class="flex items-center gap-2"
              >
                <label class="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center">
                  <input
                    :type="newQuizForm.kind === 'single' ? 'radio' : 'checkbox'"
                    name="new-quiz-correct"
                    :checked="newQuizForm.correct_indices.includes(optIdx)"
                    :aria-label="t('Mark option {number} as correct', { number: optIdx + 1 })"
                    class="h-4 w-4 accent-accent cursor-pointer text-base md:text-sm min-h-10"
                    @change="toggleQuizCorrectIndex(optIdx)"
                  />
                </label>
                <input
                  v-model="newQuizForm.options[optIdx]"
                  type="text"
                  :placeholder="t('Option {number}', { number: optIdx + 1 })"
                  class="h-10 min-w-0 flex-1 rounded-sqa-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
                />
                <Button
                  v-if="newQuizForm.options.length > 2"
                  variant="ghost"
                  size="icon"
                  :aria-label="t('Remove option')"
                  @click="removeQuizOption(optIdx)"
                >
                  <X class="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div>
              <label class="mb-1.5 block text-xs font-medium text-secondary">{{ t('Explanation (optional)') }}</label>
              <textarea
                v-model="newQuizForm.explanation_md"
                rows="2"
                :placeholder="t('Optional explanation shown after submission...')"
                class="w-full rounded-sqa-sm border border-subtle bg-page px-3.5 py-2 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </div>

            <div class="flex justify-end">
              <Button
                variant="primary"
                size="sm"
                class="min-h-10"
                :disabled="createQuizQuestionMutation.isPending.value"
                @click="handleCreateQuizQuestion"
              >
                <Plus class="h-3.5 w-3.5" />
                {{ createQuizQuestionMutation.isPending.value ? t('Adding...') : t('Add Question') }}
              </Button>
            </div>
          </div>
        </section>

    <template #footer>
      <Button variant="secondary" type="button" @click="closeModal">{{ t('Cancel') }}</Button>
      <Button type="submit" form="lesson-form" variant="primary" :disabled="isLessonSaving">
        {{ isLessonSaving ? t('Saving...') : editingLessonId !== null ? t('Save Lesson') : t('Add Lesson') }}
      </Button>
    </template>
  </Modal>
</template>

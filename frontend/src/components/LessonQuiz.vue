<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { CheckCircle2, Lock, RotateCcw, XCircle } from 'lucide-vue-next'
import { Alert, Button, DetailSection, MarkdownRenderer } from '@/components/ui'
import { t } from '@/composables/useLocale'
import {
  useSubmitLessonQuizMutation,
  type LessonQuizQuestion,
  type QuizQuestionResult,
  type QuizSubmitResponse,
} from '@/api/queries'

const props = defineProps<{
  slug: string
  lessonId: number
  questions: LessonQuizQuestion[]
  isSignedIn: boolean
}>()

const emit = defineEmits<{
  completed: []
}>()

const route = useRoute()
const submitMutation = useSubmitLessonQuizMutation()

const selections = ref<Record<number, number[]>>({})
const submitResult = ref<QuizSubmitResponse | null>(null)
const submitError = ref<string | null>(null)

function resetQuiz() {
  selections.value = {}
  submitResult.value = null
  submitError.value = null
}

watch(
  () => props.lessonId,
  () => {
    resetQuiz()
  }
)

const resultByQuestionId = computed(() => {
  const map = new Map<number, QuizQuestionResult>()
  for (const item of submitResult.value?.results ?? []) {
    map.set(item.question_id, item)
  }
  return map
})

const hasAllAnswered = computed(
  () =>
    props.questions.length > 0 &&
    props.questions.every((q) => (selections.value[q.id]?.length ?? 0) > 0)
)

const loginTo = computed(() => `/login?redirect=${encodeURIComponent(route.fullPath)}`)

function isOptionSelected(questionId: number, optionIndex: number): boolean {
  return (selections.value[questionId] ?? []).includes(optionIndex)
}

function selectOption(question: LessonQuizQuestion, optionIndex: number) {
  if (submitResult.value !== null) return

  if (question.kind === 'single') {
    selections.value = {
      ...selections.value,
      [question.id]: [optionIndex],
    }
    return
  }

  const current = selections.value[question.id] ?? []
  const next = current.includes(optionIndex)
    ? current.filter((idx) => idx !== optionIndex)
    : [...current, optionIndex].sort((a, b) => a - b)

  selections.value = {
    ...selections.value,
    [question.id]: next,
  }
}

function optionRowClasses(questionId: number, optionIndex: number): string {
  const result = resultByQuestionId.value.get(questionId)
  if (result) {
    if (result.correct_indices.includes(optionIndex)) {
      return 'border-success/60 bg-success/10 cursor-default'
    }
    if (result.selected.includes(optionIndex)) {
      return 'border-danger/60 bg-danger/10 cursor-default'
    }
    return 'border-sqa-border bg-surface-card opacity-75 cursor-default'
  }

  return isOptionSelected(questionId, optionIndex)
    ? 'border-accent/60 bg-surface-hover'
    : 'border-sqa-border bg-surface-card hover:border-border-strong'
}

async function handleSubmit() {
  if (!props.isSignedIn || submitMutation.isPending.value) return
  submitError.value = null

  const answers: Record<string, number[]> = {}
  for (const q of props.questions) {
    answers[String(q.id)] = selections.value[q.id] ?? []
  }

  try {
    const res = await submitMutation.mutateAsync({
      slug: props.slug,
      lessonId: props.lessonId,
      answers,
    })
    submitResult.value = res
    if (res.passed) {
      emit('completed')
    }
  } catch (err) {
    submitError.value = err instanceof Error ? err.message : t('Failed to submit quiz')
  }
}
</script>

<template>
  <DetailSection v-if="questions && questions.length > 0" id="quiz" :title="t('Check your understanding')">
    <div class="space-y-6">
      <div
        v-for="(q, qIndex) in questions"
        :key="q.id"
        class="space-y-3"
      >
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2 text-xs text-sqa-text-secondary">
            <span class="font-medium text-primary font-sans tabular-nums">
              {{ t('Question {current} of {total}', { current: qIndex + 1, total: questions.length }) }}
            </span>
            <span v-if="q.kind === 'multi'" class="text-sqa-text-muted">
              {{ t('Select all that apply') }}
            </span>
          </div>

          <span
            v-if="resultByQuestionId.get(q.id)"
            class="inline-flex items-center gap-1 text-xs font-medium"
            :class="resultByQuestionId.get(q.id)?.correct ? 'text-success' : 'text-danger'"
          >
            <CheckCircle2 v-if="resultByQuestionId.get(q.id)?.correct" class="h-3.5 w-3.5" />
            <XCircle v-else class="h-3.5 w-3.5" />
            {{ resultByQuestionId.get(q.id)?.correct ? t('Correct') : t('Incorrect') }}
          </span>
        </div>

        <MarkdownRenderer :content="q.prompt_md" />

        <div class="space-y-2">
          <label
            v-for="(opt, optIdx) in q.options"
            :key="optIdx"
            class="rounded-lg border px-4 py-3 flex items-start gap-3 transition-colors"
            :class="[
              submitResult === null ? 'cursor-pointer' : '',
              optionRowClasses(q.id, optIdx),
            ]"
          >
            <input
              :type="q.kind === 'single' ? 'radio' : 'checkbox'"
              :name="`quiz-question-${q.id}`"
              :checked="isOptionSelected(q.id, optIdx)"
              :disabled="submitResult !== null || !isSignedIn"
              class="mt-1 h-4 w-4 shrink-0 accent-accent cursor-pointer disabled:cursor-default text-base md:text-sm min-h-10"
              @change="selectOption(q, optIdx)"
            />
            <span class="text-sm text-primary leading-relaxed">{{ opt }}</span>
          </label>
        </div>

        <div
          v-if="resultByQuestionId.get(q.id)?.explanation_md"
          class="border-l-2 border-sqa-border pl-4 text-sm text-secondary"
        >
          <MarkdownRenderer :content="resultByQuestionId.get(q.id)?.explanation_md" />
        </div>
      </div>

      <Alert v-if="submitError" variant="danger">
        {{ submitError }}
      </Alert>

      <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
        <template v-if="!isSignedIn">
          <RouterLink
            :to="loginTo"
            class="inline-flex items-center gap-2 rounded-full border border-subtle bg-surface-card px-5 py-2 text-sm font-medium text-primary hover:bg-surface-hover transition-colors no-underline"
          >
            <Lock class="h-4 w-4" />
            {{ t('Sign in to submit quiz') }}
          </RouterLink>
        </template>

        <template v-else-if="submitResult === null">
          <div class="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              size="md"
              :disabled="submitMutation.isPending.value || !hasAllAnswered"
              @click="handleSubmit"
            >
              {{ submitMutation.isPending.value ? t('Checking...') : t('Check answers') }}
            </Button>
            <span v-if="!hasAllAnswered" class="text-xs text-sqa-text-muted">
              {{ t('Answer all questions to submit') }}
            </span>
          </div>
        </template>

        <template v-else>
          <div class="flex flex-wrap items-center gap-4">
            <div class="flex items-center gap-2 text-sm font-sans tabular-nums">
              <CheckCircle2 v-if="submitResult.passed" class="h-4 w-4 text-success shrink-0" />
              <XCircle v-else class="h-4 w-4 text-danger shrink-0" />
              <span class="font-semibold text-primary">
                {{ t('Score: {score} / {total}', { score: submitResult.score, total: submitResult.total }) }}
              </span>
              <span :class="submitResult.passed ? 'text-success' : 'text-secondary'">
                {{ submitResult.passed ? t('Passed — lesson completed') : t('Review highlighted answers and try again') }}
              </span>
            </div>

            <Button variant="outline" size="md" @click="resetQuiz">
              <RotateCcw class="h-4 w-4" />
              {{ t('Try again') }}
            </Button>
          </div>
        </template>
      </div>
    </div>
  </DetailSection>
</template>

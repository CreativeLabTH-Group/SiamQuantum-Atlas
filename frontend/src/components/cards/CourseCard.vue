<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import Badge from '@/components/ui/Badge.vue'
import CardThumbnail from '@/components/ui/CardThumbnail.vue'
import HexBadge from '@/components/ui/HexBadge.vue'
import ListingCard from '@/components/ui/ListingCard.vue'
import { getTagVariant } from '@/lib/tagStyle'
import { t } from '@/composables/useLocale'
import { getCoverSrc } from './helpers'
import type { CourseCardItem } from './types'

const props = withDefaults(
  defineProps<{
    course: CourseCardItem
    ownerId?: string | null
    ownerName?: string | null
    progress?: number | null
  }>(),
  { ownerId: null, ownerName: null, progress: null }
)

function getCourseDuration(course: CourseCardItem): string | null {
  if (typeof course.duration === 'string' && course.duration.trim()) return course.duration.trim()
  if (typeof course.duration === 'number' && Number.isFinite(course.duration)) {
    return `${course.duration}m`
  }
  if (typeof course.duration_minutes === 'number' && Number.isFinite(course.duration_minutes)) {
    return `${course.duration_minutes}m`
  }
  return null
}

function getCompletedLessons(course: CourseCardItem): number {
  if (typeof course.completed_lessons === 'number' && Number.isFinite(course.completed_lessons)) {
    return course.completed_lessons
  }
  if (
    typeof course.completed_lesson_count === 'number' &&
    Number.isFinite(course.completed_lesson_count)
  ) {
    return course.completed_lesson_count
  }
  return 0
}

function isCourseCompleted(course: CourseCardItem): boolean {
  const lessonCount = course.lesson_count ?? 0
  return lessonCount > 0 && getCompletedLessons(course) >= lessonCount
}

function getCourseProgress(course: CourseCardItem): number | null {
  if (typeof course.progress_percent === 'number' && Number.isFinite(course.progress_percent)) {
    return Math.min(100, Math.max(0, Math.round(course.progress_percent)))
  }
  const completed = getCompletedLessons(course)
  const lessonCount = course.lesson_count ?? 0
  if (
    (typeof course.completed_lessons === 'number' ||
      typeof course.completed_lesson_count === 'number') &&
    lessonCount > 0
  ) {
    return Math.min(100, Math.max(0, Math.round((completed / lessonCount) * 100)))
  }
  return null
}

const link = computed(() => `/courses/${encodeURIComponent(props.course.slug)}`)
const coverSrc = computed(() => getCoverSrc(props.course))
const lessonCount = computed(() => props.course.lesson_count ?? 0)
const courseCompleted = computed(() => isCourseCompleted(props.course))
const duration = computed(() => getCourseDuration(props.course))
const computedProgress = computed<number | null>(() => {
  if (typeof props.progress === 'number' && Number.isFinite(props.progress)) {
    return Math.min(100, Math.max(0, Math.round(props.progress)))
  }
  return getCourseProgress(props.course)
})
const ownerDisplayName = computed(
  () =>
    props.ownerName?.trim() ||
    props.course.owner_name?.trim() ||
    props.course.owner?.display_name ||
    props.course.owner?.organization ||
    ''
)
</script>

<template>
  <RouterLink :to="link" class="group block h-full no-underline">
    <ListingCard footer-class="flex-col items-stretch justify-start gap-2">
      <template #cover>
        <CardThumbnail
          kind="course"
          :src="coverSrc"
          :alt="course.title"
          :seed="course.slug"
          container-class="h-32 w-full"
        />
      </template>

      <div class="flex items-center justify-between gap-2 flex-nowrap mb-2">
        <HexBadge
          size="sm"
          icon="course"
          :variant="courseCompleted ? 'emerald' : 'locked'"
          :label="courseCompleted ? t('Completed') : t('In Progress')"
        />
        <div class="flex items-center gap-1.5 flex-nowrap shrink-0">
          <Badge
            v-if="course.status === 'draft'"
            :variant="getTagVariant('draft')"
            size="sm"
            class="capitalize shrink-0"
          >
            {{ t('draft') }}
          </Badge>
          <Badge
            v-if="course.level"
            :variant="getTagVariant(course.level)"
            :tag="course.level"
            size="sm"
            class="capitalize shrink-0"
          >
            {{ course.level }}
          </Badge>
        </div>
      </div>

      <h3 class="text-[15px] leading-snug font-semibold text-white line-clamp-2 m-0">
        {{ course.title }}
      </h3>
      <p class="text-[12.5px] leading-5 text-sqa-text-secondary line-clamp-2 mt-1.5 mb-0">
        {{ course.summary || t('Structured quantum computing course module.') }}
      </p>

      <template #footer>
        <div class="flex items-center gap-1.5 text-xs text-sqa-text-secondary font-mono tabular-nums truncate">
          <span class="shrink-0">
            {{ lessonCount }} {{ lessonCount === 1 ? t('lesson') : t('lessons') }}
          </span>
          <span v-if="duration" class="text-sqa-text-muted shrink-0">· {{ duration }}</span>
          <span v-if="ownerDisplayName" class="text-sqa-text-muted font-sans truncate">
            · {{ ownerDisplayName }}
          </span>
        </div>

        <div v-if="computedProgress !== null" class="space-y-1.5">
          <div class="flex items-center justify-between text-xs text-sqa-text-secondary tabular-nums">
            <span>{{ t('Progress') }}</span>
            <span class="font-mono">{{ computedProgress }}%</span>
          </div>
          <div
            class="sqa-progress-track"
            role="progressbar"
            :aria-valuenow="computedProgress ?? 0"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <div
              class="sqa-progress-fill"
              :style="{ width: `${computedProgress ?? 0}%` }"
            />
          </div>
        </div>
      </template>
    </ListingCard>
  </RouterLink>
</template>

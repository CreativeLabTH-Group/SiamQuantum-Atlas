<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { BookOpen, Layers, User, ArrowRight } from 'lucide-vue-next'
import { useCoursesQuery, type CourseItem } from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'

const { data, isPending, isError, error, refetch } = useCoursesQuery()

const courses = computed<CourseItem[]>(() =>
  (data.value ?? []).filter((course) => course.status === 'published')
)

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
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Quantum Courses
        </h1>
        <p class="mt-1 text-xs text-slate-400">
          Structured learning tracks combining quantum theory, datasets, benchmarks, and notebooks
        </p>
      </div>
      <Badge variant="primary" size="md">{{ courses.length }} published</Badge>
    </div>

    <Alert v-if="isError" variant="danger" title="Failed to load courses">
      <span>{{ error instanceof Error ? error.message : 'Unknown error' }}</span>
      <button type="button" class="ml-3 underline hover:text-white" @click="() => refetch()">
        Retry
      </button>
    </Alert>

    <div v-if="isPending" class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <Skeleton v-for="n in 6" :key="n" variant="card" />
    </div>

    <EmptyState v-else-if="courses.length === 0" title="No published courses available yet" />

    <div v-else class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <RouterLink
        v-for="course in courses"
        :key="course.id"
        :to="`/courses/${encodeURIComponent(course.slug)}`"
        class="group block"
      >
        <Card custom-class="h-full justify-between border border-white/10 transition hover:border-cyan-400/50">
          <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <Badge :variant="levelVariant(course.level)" dot>
                {{ course.level || 'general' }}
              </Badge>
              <Badge variant="neutral">
                <Layers class="h-3 w-3" />
                {{ course.lesson_count }} {{ course.lesson_count === 1 ? 'lesson' : 'lessons' }}
              </Badge>
            </div>

            <div>
              <h2 class="text-lg font-bold tracking-tight text-white group-hover:text-cyan-200 transition-colors">
                {{ course.title }}
              </h2>
              <p class="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-300">
                {{ course.summary || 'Structured quantum computing course module.' }}
              </p>
            </div>
          </div>

          <div class="mt-2 flex items-center justify-between border-t border-white/10 pt-3 text-[11px] text-slate-300">
            <span class="flex items-center gap-1.5 truncate">
              <User class="h-3.5 w-3.5 text-cyan-300 flex-none" />
              <span class="truncate">{{ course.owner_name || 'Instructor' }}</span>
            </span>
            <span class="inline-flex items-center gap-1 font-semibold text-cyan-300 group-hover:translate-x-0.5 transition-transform">
              <BookOpen class="h-3.5 w-3.5" />
              Start
              <ArrowRight class="h-3 w-3" />
            </span>
          </div>
        </Card>
      </RouterLink>
    </div>
  </div>
</template>

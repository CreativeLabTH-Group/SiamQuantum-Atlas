<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { BookOpen, Layers, User, ArrowRight } from 'lucide-vue-next'
import { useCoursesQuery, type CourseItem } from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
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
  <PageShell>
    <PageHeader
      title="Quantum Courses"
      description="Structured learning tracks combining quantum theory, datasets, benchmarks, and notebooks"
    >
      <template #actions>
        <Badge variant="primary" size="md">{{ courses.length }} published</Badge>
      </template>
    </PageHeader>

    <div class="space-y-6">
      <Alert v-if="isError" variant="danger" title="Failed to load courses">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ error instanceof Error ? error.message : 'Unknown error' }}</span>
          <Button variant="secondary" size="sm" @click="() => refetch()">
            Retry
          </Button>
        </div>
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
          class="group flex h-full flex-col justify-between gap-4 rounded-md border border-subtle bg-surface p-5 text-primary no-underline transition-colors hover:bg-surface-hover"
        >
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
              <h2 class="text-base font-semibold tracking-tight text-primary group-hover:text-accent transition-colors m-0">
                {{ course.title }}
              </h2>
              <p class="mt-1.5 line-clamp-3 text-xs leading-relaxed text-secondary m-0">
                {{ course.summary || 'Structured quantum computing course module.' }}
              </p>
            </div>
          </div>

          <div class="mt-2 flex items-center justify-between border-t border-subtle pt-3 text-xs text-secondary">
            <span class="flex items-center gap-1.5 truncate">
              <User class="h-3.5 w-3.5 text-accent flex-none" />
              <span class="truncate">{{ course.owner_name || 'Instructor' }}</span>
            </span>
            <span class="inline-flex items-center gap-1 font-medium text-accent group-hover:translate-x-0.5 transition-transform">
              <BookOpen class="h-3.5 w-3.5" />
              Start
              <ArrowRight class="h-3 w-3" />
            </span>
          </div>
        </RouterLink>
      </div>
    </div>
  </PageShell>
</template>

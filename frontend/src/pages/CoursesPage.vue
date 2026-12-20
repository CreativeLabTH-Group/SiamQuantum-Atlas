<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { GraduationCap, Plus, Search, X } from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useCoursesQuery,
  useCreateCourseMutation,
  type CourseItem,
} from '@/api/queries'
import { CourseCard } from '@/components/cards'
import { CardGridSkeleton, SectionHeader } from '@/components/ui'
import Alert from '@/components/ui/Alert.vue'
import Button from '@/components/ui/Button.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeroBanner from '@/components/ui/PageHeroBanner.vue'
import PageShell from '@/components/ui/PageShell.vue'
import { t } from '@/composables/useLocale'

const router = useRouter()
const { data: authUser } = useAuthUserQuery()
const isAdmin = computed(() => authUser.value?.role === 'admin')

const { data, isPending, isError, error, refetch } = useCoursesQuery()
const createCourseMutation = useCreateCourseMutation()

const searchQuery = ref('')
const selectedLevel = ref<'all' | 'beginner' | 'intermediate' | 'advanced'>('all')
const selectedStatus = ref<'all' | 'published' | 'draft'>('all')
const sortBy = ref<'newest' | 'lessons' | 'title'>('newest')

const courses = computed<CourseItem[]>(() => {
  const list = data.value ?? []
  return isAdmin.value ? list : list.filter((course) => course.status === 'published')
})

const filteredCourses = computed<CourseItem[]>(() => {
  let list = courses.value
  const q = searchQuery.value.trim().toLowerCase()
  if (q) {
    list = list.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        (c.summary ?? '').toLowerCase().includes(q) ||
        (c.owner_name ?? '').toLowerCase().includes(q)
    )
  }
  if (selectedLevel.value !== 'all') {
    list = list.filter((c) => c.level === selectedLevel.value)
  }
  if (isAdmin.value && selectedStatus.value !== 'all') {
    list = list.filter((c) => c.status === selectedStatus.value)
  }
  if (sortBy.value === 'lessons') {
    return [...list].sort((a, b) => b.lesson_count - a.lesson_count)
  }
  if (sortBy.value === 'title') {
    return [...list].sort((a, b) => a.title.localeCompare(b.title))
  }
  return [...list].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  )
})

const hasActiveFilters = computed(
  () =>
    searchQuery.value.trim().length > 0 ||
    selectedLevel.value !== 'all' ||
    (isAdmin.value && selectedStatus.value !== 'all')
)

function clearFilters() {
  searchQuery.value = ''
  selectedLevel.value = 'all'
  selectedStatus.value = 'all'
  sortBy.value = 'newest'
}

const levelOptions: Array<{ value: 'all' | 'beginner' | 'intermediate' | 'advanced'; label: string }> = [
  { value: 'all', label: 'All Levels' },
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
]

const isCreateOpen = ref(false)
const createError = ref('')
const createForm = reactive({
  title: '',
  summary: '',
  level: 'beginner' as 'beginner' | 'intermediate' | 'advanced',
  status: 'published' as 'published' | 'draft',
})

function openCreateModal() {
  createError.value = ''
  createForm.title = ''
  createForm.summary = ''
  createForm.level = 'beginner'
  createForm.status = 'published'
  isCreateOpen.value = true
}

function closeCreateModal() {
  isCreateOpen.value = false
  createError.value = ''
}

async function handleCreateCourse() {
  if (!createForm.title.trim()) return
  createError.value = ''
  try {
    const created = await createCourseMutation.mutateAsync({
      title: createForm.title.trim(),
      summary: createForm.summary.trim() || null,
      level: createForm.level,
      status: createForm.status,
    })
    closeCreateModal()
    if (created?.slug) {
      router.push(`/courses/${encodeURIComponent(created.slug)}`)
    }
  } catch (err) {
    createError.value = err instanceof Error ? err.message : 'Failed to create course'
  }
}
</script>

<template>
  <PageShell>
    <div class="space-y-8">
      <PageHeroBanner
        :title="t('Quantum Courses')"
        :description="t('Structured learning tracks combining quantum theory, datasets, benchmarks, and notebooks')"
        learn-more-to="/docs/courses/guide"
        image="/covers/courses.jpg"
        class="!mb-0"
      >
        <template v-if="isAdmin || authUser" #actions>
          <Button
            v-if="isAdmin"
            variant="primary"
            size="md"
            class="rounded-full"
            @click="openCreateModal"
          >
            <Plus class="w-4 h-4" />
            {{ t('New Course') }}
          </Button>
          <Button
            v-if="authUser"
            variant="secondary"
            size="md"
            class="rounded-full"
            @click="router.push(authUser.handle ? `/u/${encodeURIComponent(authUser.handle)}?tab=courses` : '/profile')"
          >
            {{ t('Your Work') }}
          </Button>
        </template>
      </PageHeroBanner>

      <!-- Search & Filters -->
      <div>
        <div class="relative flex w-full items-center">
          <Search
            class="pointer-events-none absolute left-4 h-4 w-4 text-sqa-text-muted"
            aria-hidden="true"
          />
          <input
            v-model="searchQuery"
            type="search"
            :placeholder="t('Search courses by title, summary, or instructor...')"
            :aria-label="t('Search courses')"
            class="w-full h-11 rounded-full border border-subtle bg-surface-card pl-11 pr-4 text-[14px] text-sqa-text-primary placeholder:text-sqa-text-muted transition-colors focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
          />
        </div>

        <div class="mt-3.5 flex flex-wrap items-center gap-2">
          <button
            v-for="opt in levelOptions"
            :key="opt.value"
            type="button"
            class="rounded-full px-3.5 py-1.5 text-[13px] border transition-colors cursor-pointer"
            :class="
              selectedLevel === opt.value
                ? 'border-accent bg-accent/15 text-accent font-medium'
                : 'border-subtle bg-surface-card text-sqa-text-secondary hover:bg-surface-hover hover:text-sqa-text-primary'
            "
            @click="selectedLevel = opt.value"
          >
            {{ t(opt.label) }}
          </button>

          <select
            v-if="isAdmin"
            v-model="selectedStatus"
            :aria-label="t('Filter by status')"
            class="rounded-full border border-subtle bg-surface-card px-3.5 py-1.5 text-[13px] text-sqa-text-secondary hover:text-sqa-text-primary transition-colors focus:border-accent focus:outline-none cursor-pointer"
          >
            <option value="all">{{ t('All Statuses') }}</option>
            <option value="published">{{ t('Published') }}</option>
            <option value="draft">{{ t('Draft') }}</option>
          </select>

          <select
            v-model="sortBy"
            :aria-label="t('Sort courses')"
            class="rounded-full border border-subtle bg-surface-card px-3.5 py-1.5 text-[13px] text-sqa-text-secondary hover:text-sqa-text-primary transition-colors focus:border-accent focus:outline-none cursor-pointer"
          >
            <option value="newest">{{ t('Newest') }}</option>
            <option value="lessons">{{ t('Most Lessons') }}</option>
            <option value="title">{{ t('Title A–Z') }}</option>
          </select>

          <button
            v-if="hasActiveFilters"
            type="button"
            class="rounded-full border border-subtle bg-transparent px-3.5 py-1.5 text-[13px] text-sqa-text-muted hover:bg-surface-hover hover:text-sqa-text-primary transition-colors cursor-pointer"
            @click="clearFilters"
          >
            {{ t('Clear filters') }}
          </button>
        </div>
      </div>

      <!-- Section Header + Card Grid -->
      <div>
        <SectionHeader
          :icon="GraduationCap"
          :title="t('Explore Courses')"
          :description="t('Structured quantum computing tracks with lessons and exercises')"
          :count="isPending ? null : filteredCourses.length"
          :loading="isPending"
        />

        <Alert v-if="isError" variant="danger" :title="t('Failed to load courses')" class="mb-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <span>{{ error instanceof Error ? error.message : 'Unknown error' }}</span>
            <Button variant="secondary" size="sm" @click="() => refetch()">
              {{ t('Retry') }}
            </Button>
          </div>
        </Alert>

        <CardGridSkeleton v-if="isPending" :count="8" />

        <EmptyState
          v-else-if="filteredCourses.length === 0"
          :title="hasActiveFilters ? t('No courses match your filters') : t('No published courses available yet')"
        />

        <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <CourseCard
            v-for="course in filteredCourses"
            :key="course.id"
            :course="course"
          />
        </div>
      </div>
    </div>

    <!-- Create Course Modal (Admin) -->
    <Teleport to="body">
      <div
        v-if="isCreateOpen"
        class="fixed inset-0 z-[1500] flex items-center justify-center bg-black/75 p-4"
        role="dialog"
        aria-modal="true"
        aria-label="New Course"
        @click.self="closeCreateModal"
      >
        <div class="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-sqa-md border border-subtle bg-surface-card p-6 text-primary shadow-popover">
          <div class="mb-5 flex items-center justify-between gap-3">
            <h2 class="m-0 text-lg font-medium tracking-tight">New Course</h2>
            <Button variant="ghost" size="sm" aria-label="Close" @click="closeCreateModal">
              <X class="h-4 w-4 text-white" />
            </Button>
          </div>

          <Alert v-if="createError" variant="danger" class="mb-4">
            {{ createError }}
          </Alert>

          <form class="space-y-4" @submit.prevent="handleCreateCourse">
            <div>
              <label class="mb-1.5 block text-xs font-medium text-secondary">Title *</label>
              <input
                v-model="createForm.title"
                type="text"
                required
                maxlength="200"
                placeholder="e.g. Variational Quantum Algorithms"
                class="h-10 w-full rounded-sqa-sm border border-subtle bg-page px-3.5 text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>

            <div>
              <label class="mb-1.5 block text-xs font-medium text-secondary">Summary</label>
              <textarea
                v-model="createForm.summary"
                rows="3"
                maxlength="500"
                placeholder="Brief course overview..."
                class="w-full rounded-sqa-sm border border-subtle bg-page px-3.5 py-2.5 text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block text-xs font-medium text-secondary">Level</label>
                <select
                  v-model="createForm.level"
                  class="h-10 w-full rounded-sqa-sm border border-subtle bg-page px-3 text-sm text-primary focus:outline-none focus:ring-1 focus:ring-accent"
                >
                  <option value="beginner">beginner</option>
                  <option value="intermediate">intermediate</option>
                  <option value="advanced">advanced</option>
                </select>
              </div>
              <div>
                <label class="mb-1.5 block text-xs font-medium text-secondary">Status</label>
                <select
                  v-model="createForm.status"
                  class="h-10 w-full rounded-sqa-sm border border-subtle bg-page px-3 text-sm text-primary focus:outline-none focus:ring-1 focus:ring-accent"
                >
                  <option value="published">published</option>
                  <option value="draft">draft</option>
                </select>
              </div>
            </div>

            <div class="flex justify-end gap-2.5 pt-2">
              <Button variant="secondary" @click="closeCreateModal">Cancel</Button>
              <Button type="submit" variant="primary" :disabled="createCourseMutation.isPending.value">
                {{ createCourseMutation.isPending.value ? 'Creating...' : 'Create Course' }}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>
  </PageShell>
</template>

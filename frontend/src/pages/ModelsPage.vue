<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import {
  Box,
  Plus,
  X,
} from 'lucide-vue-next'
import { useAuthUserQuery, useModelsQuery, type ModelItem } from '@/api/queries'
import { ModelCard } from '@/components/cards'
import Alert from '@/components/ui/Alert.vue'
import Button from '@/components/ui/Button.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { CardGridSkeleton, SectionHeader } from '@/components/ui'
import PageHeroBanner from '@/components/ui/PageHeroBanner.vue'
import PageShell from '@/components/ui/PageShell.vue'
import SearchInput from '@/components/ui/SearchInput.vue'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { t } from '@/composables/useLocale'

const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const isMine = computed(() => route.query.mine === '1' || route.query.mine === 'true')
const searchQuery = ref('')
const selectedFramework = ref('all')
const selectedTaskType = ref('all')
const selectedLicense = ref('all')
const sortBy = ref<'recent' | 'downloads' | 'title'>('recent')

const { data: authUser } = useAuthUserQuery()
const { data, isPending, isError, error, refetch } = useModelsQuery(searchQuery, isMine)

const models = computed<ModelItem[]>(() => data.value ?? [])

function formatOptionLabel(value: string): string {
  return value
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

const frameworkOptions = computed(() => {
  const set = new Set<string>(['qiskit', 'pennylane', 'cirq', 'pytorch', 'tensorflow', 'jax', 'onnx'])
  for (const m of models.value) {
    const fw = m.framework?.trim()
    if (fw) set.add(fw)
  }
  const dynamic = Array.from(set)
    .sort((a, b) => a.localeCompare(b))
    .map((value) => ({ value, label: formatOptionLabel(value) }))
  return [{ value: 'all', label: 'All Frameworks' }, ...dynamic]
})

const taskTypeOptions = computed(() => {
  const set = new Set<string>()
  for (const m of models.value) {
    const task = m.task_type?.trim()
    if (task) set.add(task)
  }
  const dynamic = Array.from(set)
    .sort((a, b) => a.localeCompare(b))
    .map((value) => ({ value, label: formatOptionLabel(value) }))
  return [{ value: 'all', label: 'All Tasks' }, ...dynamic]
})

const licenseOptions = computed(() => {
  const set = new Set<string>(['Apache-2.0', 'MIT', 'CC-BY-4.0', 'BSD-3-Clause'])
  for (const m of models.value) {
    const lic = m.license?.trim()
    if (lic) set.add(lic)
  }
  const dynamic = Array.from(set)
    .sort((a, b) => a.localeCompare(b))
    .map((value) => ({ value, label: value }))
  return [{ value: 'all', label: 'All Licenses' }, ...dynamic]
})

const filteredModels = computed<ModelItem[]>(() => {
  const list = models.value.filter((m) => {
    if (selectedFramework.value !== 'all' && m.framework !== selectedFramework.value) return false
    if (selectedTaskType.value !== 'all' && m.task_type !== selectedTaskType.value) return false
    if (selectedLicense.value !== 'all' && m.license !== selectedLicense.value) return false
    return true
  })
  if (sortBy.value === 'downloads') {
    return [...list].sort((a, b) => (b.download_count ?? 0) - (a.download_count ?? 0))
  }
  if (sortBy.value === 'title') {
    return [...list].sort((a, b) => a.title.localeCompare(b.title))
  }
  return list
})

const hasActiveFilters = computed(
  () =>
    isMine.value ||
    Boolean(searchQuery.value.trim()) ||
    selectedFramework.value !== 'all' ||
    selectedTaskType.value !== 'all' ||
    selectedLicense.value !== 'all' ||
    sortBy.value !== 'recent'
)

function clearMine() {
  if (!isMine.value) return
  const nextQuery = { ...route.query }
  delete nextQuery.mine
  void router.replace({ query: nextQuery })
}

function resetFilters() {
  searchQuery.value = ''
  selectedFramework.value = 'all'
  selectedTaskType.value = 'all'
  selectedLicense.value = 'all'
  sortBy.value = 'recent'
  clearMine()
}

// Create Model Modal
const isCreateOpen = ref(false)
const formTitle = ref('')
const formFramework = ref('qiskit')
const formTaskType = ref('circuit-synthesis')
const formVisibility = ref<'public' | 'private'>('public')
const formLicense = ref('Apache-2.0')
const formSummary = ref('')
const formError = ref('')
const isSubmitting = ref(false)

function openCreateModal() {
  formError.value = ''
  isCreateOpen.value = true
}

function closeCreateModal() {
  isCreateOpen.value = false
}

async function handleCreateModel() {
  formError.value = ''
  const title = formTitle.value.trim()
  if (!title) {
    formError.value = t('Title is required.')
    return
  }
  const framework = formFramework.value.trim() || 'qiskit'
  const taskType = formTaskType.value.trim() || 'circuit-synthesis'
  const license = formLicense.value.trim() || 'Apache-2.0'

  isSubmitting.value = true
  try {
    const res = await fetch('/api/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        framework,
        task_type: taskType,
        visibility: formVisibility.value,
        license,
        summary: formSummary.value.trim() || null,
      }),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error?.message || 'Failed to create model')
    }
    const created = json.data.model as ModelItem
    await queryClient.invalidateQueries({ queryKey: ['models'] })
    formTitle.value = ''
    formFramework.value = 'qiskit'
    formTaskType.value = 'circuit-synthesis'
    formVisibility.value = 'public'
    formLicense.value = 'Apache-2.0'
    formSummary.value = ''
    isCreateOpen.value = false
    router.push({ path: `/models/${encodeURIComponent(created.slug)}`, query: { owner: created.owner_id } })
  } catch (err: any) {
    formError.value = err?.message || 'Failed to create model'
  } finally {
    isSubmitting.value = false
  }
}

</script>

<template>
  <PageShell>
    <div class="space-y-8">
      <PageHeroBanner
        class="!mb-0"
        :title="t('Models')"
        :description="t('Quantum machine learning models, checkpoints, and versioned artifacts with SHA-256 verification')"
        learn-more-to="/docs/models/guide"
        image="/covers/models.jpg"
        :image-alt="t('Models')"
      >
        <template #actions>
          <Button
            v-if="authUser"
            variant="primary"
            size="md"
            class="rounded-full"
            @click="openCreateModal"
          >
            <Plus class="w-4 h-4" />
            {{ t('New Model') }}
          </Button>
          <router-link
            v-else
            :to="{ path: '/login', query: { redirect: '/models' } }"
            class="no-underline"
          >
            <Button variant="primary" size="md" class="rounded-full">
              {{ t('Sign in to publish') }}
            </Button>
          </router-link>
          <router-link
            v-if="authUser"
            :to="authUser.handle ? `/u/${encodeURIComponent(authUser.handle)}?tab=models` : '/profile'"
            class="no-underline"
          >
            <Button variant="secondary" size="md" class="rounded-full">
              {{ t('Your Work') }}
            </Button>
          </router-link>
        </template>
      </PageHeroBanner>

      <div>
        <SearchInput
          v-model="searchQuery"
          class="[&_input]:h-11 [&_input]:rounded-full [&_input]:pl-11 [&_input]:pr-4 [&_input]:text-[14px]"
          :placeholder="t('Search models by title, framework, or task...')"
          :aria-label="t('Search models')"
        />

        <div class="mt-3.5 flex flex-wrap items-center gap-2">
          <button
            v-if="isMine"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-full border border-accent bg-accent/15 px-3.5 py-1.5 text-[13px] font-medium text-accent transition-colors hover:bg-accent/25 cursor-pointer"
            @click="clearMine"
          >
            {{ t('Your Work') }}
            <X class="w-3.5 h-3.5" />
          </button>

          <Select v-model="selectedFramework">
            <SelectTrigger class="h-auto w-auto rounded-full border border-subtle bg-surface-card hover:bg-surface-hover px-3.5 py-1.5 text-[13px] font-sans text-primary">
              <SelectValue :placeholder="t('All Frameworks')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="opt in frameworkOptions" :key="opt.value" :value="opt.value">
                {{ t(opt.label) }}
              </SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="selectedTaskType">
            <SelectTrigger class="h-auto w-auto rounded-full border border-subtle bg-surface-card hover:bg-surface-hover px-3.5 py-1.5 text-[13px] font-sans text-primary">
              <SelectValue :placeholder="t('All Tasks')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="opt in taskTypeOptions" :key="opt.value" :value="opt.value">
                {{ t(opt.label) }}
              </SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="selectedLicense">
            <SelectTrigger class="h-auto w-auto rounded-full border border-subtle bg-surface-card hover:bg-surface-hover px-3.5 py-1.5 text-[13px] font-sans text-primary">
              <SelectValue :placeholder="t('All Licenses')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="opt in licenseOptions" :key="opt.value" :value="opt.value">
                {{ t(opt.label) }}
              </SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="sortBy">
            <SelectTrigger class="h-auto w-auto rounded-full border border-subtle bg-surface-card hover:bg-surface-hover px-3.5 py-1.5 text-[13px] font-sans text-primary">
              <SelectValue :placeholder="t('Sort by')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="recent">{{ t('Recently Updated') }}</SelectItem>
              <SelectItem value="downloads">{{ t('Most Downloads') }}</SelectItem>
              <SelectItem value="title">{{ t('Title A–Z') }}</SelectItem>
            </SelectContent>
          </Select>

          <button
            v-if="hasActiveFilters"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-transparent hover:bg-surface-hover px-3.5 py-1.5 text-[13px] text-secondary hover:text-primary transition-colors cursor-pointer"
            @click="resetFilters"
          >
            <X class="h-3.5 w-3.5" />
            {{ t('Clear filters') }}
          </button>
        </div>
      </div>

      <!-- Section Header + Card Grid -->
      <section>
        <!-- Error State -->
        <Alert v-if="isError" variant="danger" class="mb-5" :title="t('Failed to load models')">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <span>{{ error instanceof Error ? error.message : 'Unknown error' }}</span>
            <Button size="sm" @click="() => refetch()">
              {{ t('Retry') }}
            </Button>
          </div>
        </Alert>

        <SectionHeader
          :icon="Box"
          :title="t('Explore Models')"
          :description="t('Browse quantum ML checkpoints, circuit models, and verified artifacts')"
          :count="isPending ? null : filteredModels.length"
          :loading="isPending"
        />

        <!-- Loading Skeleton -->
        <CardGridSkeleton v-if="isPending && models.length === 0" :count="8" />

        <!-- Empty State -->
        <EmptyState v-else-if="!isPending && filteredModels.length === 0" :title="t('No models found')" />

        <!-- Models Grid -->
        <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <ModelCard
            v-for="model in filteredModels"
            :key="`${model.owner_id}-${model.id}`"
            :model="model"
          />
        </div>
      </section>
    </div>

    <!-- Create Model Modal -->
    <Teleport to="body">
      <div
        v-if="isCreateOpen"
        class="fixed inset-0 z-[1500] flex items-center justify-center bg-black/75 p-4"
        role="dialog"
        aria-modal="true"
        :aria-label="t('Create Model')"
        @click.self="closeCreateModal"
      >
        <div class="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-sqa-md border border-subtle bg-surface-card p-6 text-primary shadow-popover">
          <div class="mb-5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <Box class="h-5 w-5 text-white" />
              <h2 class="m-0 text-xl font-medium tracking-tight">{{ t('Create Model') }}</h2>
            </div>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Close"
              @click="closeCreateModal"
            >
              <X class="h-4 w-4 text-white" />
            </Button>
          </div>

          <Alert v-if="formError" variant="danger" class="mb-4">
            {{ formError }}
          </Alert>

          <form class="space-y-4" @submit.prevent="handleCreateModel">
            <div>
              <label class="mb-1.5 block text-xs font-medium text-secondary">
                {{ t('Title') }} *
              </label>
              <input
                v-model="formTitle"
                type="text"
                required
                maxlength="200"
                :placeholder="t('e.g. QAOA MaxCut Parameterized Ansatz')"
                class="h-10 w-full rounded-sqa-sm border border-subtle bg-page px-3.5 text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block text-xs font-medium text-secondary">
                  {{ t('Framework') }} *
                </label>
                <select
                  v-model="formFramework"
                  class="h-10 w-full rounded-sqa-sm border border-subtle bg-page px-3 text-sm text-primary focus:outline-none focus:ring-1 focus:ring-accent"
                >
                  <option value="qiskit">qiskit</option>
                  <option value="pennylane">pennylane</option>
                  <option value="cirq">cirq</option>
                  <option value="pytorch">pytorch</option>
                  <option value="tensorflow">tensorflow</option>
                  <option value="jax">jax</option>
                  <option value="onnx">onnx</option>
                </select>
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-medium text-secondary">
                  {{ t('Task Type') }} *
                </label>
                <input
                  v-model="formTaskType"
                  type="text"
                  required
                  maxlength="64"
                  placeholder="circuit-synthesis"
                  class="h-10 w-full rounded-sqa-sm border border-subtle bg-page px-3.5 text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block text-xs font-medium text-secondary">
                  {{ t('Visibility') }}
                </label>
                <select
                  v-model="formVisibility"
                  class="h-10 w-full rounded-sqa-sm border border-subtle bg-page px-3 text-sm text-primary focus:outline-none focus:ring-1 focus:ring-accent"
                >
                  <option value="public">{{ t('Public') }}</option>
                  <option value="private">{{ t('Private') }}</option>
                </select>
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-medium text-secondary">
                  {{ t('License') }} *
                </label>
                <input
                  v-model="formLicense"
                  type="text"
                  required
                  maxlength="64"
                  placeholder="Apache-2.0"
                  class="h-10 w-full rounded-sqa-sm border border-subtle bg-page px-3.5 text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>
            </div>

            <div>
              <label class="mb-1.5 block text-xs font-medium text-secondary">
                {{ t('Summary') }}
              </label>
              <textarea
                v-model="formSummary"
                rows="3"
                maxlength="500"
                :placeholder="t('Architecture, training corpus, and benchmark notes')"
                class="w-full rounded-sqa-sm border border-subtle bg-page p-3 text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>

            <div class="flex items-center justify-end gap-3 pt-2">
              <Button variant="secondary" type="button" @click="closeCreateModal">
                {{ t('Cancel') }}
              </Button>
              <Button
                type="submit"
                variant="primary"
                :disabled="isSubmitting"
              >
                {{ isSubmitting ? t('Creating...') : t('Create Model') }}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>
  </PageShell>
</template>

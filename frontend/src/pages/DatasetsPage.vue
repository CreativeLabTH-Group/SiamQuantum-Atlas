<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Database,
  Plus,
  X,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useCategoriesQuery,
  useCreateDatasetMutation,
  useDatasetsQuery,
  type Dataset,
} from '@/api/queries'
import { DatasetCard } from '@/components/cards'
import Alert from '@/components/ui/Alert.vue'
import Button from '@/components/ui/Button.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { CardGridSkeleton, SectionHeader } from '@/components/ui'
import PageHeroBanner from '@/components/ui/PageHeroBanner.vue'
import PageShell from '@/components/ui/PageShell.vue'
import SearchInput from '@/components/ui/SearchInput.vue'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { t } from '@/composables/useLocale'

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const route = useRoute()
const router = useRouter()
const { data: currentUser, isPending: isAuthPending } = useAuthUserQuery()
const showSignInPrompt = ref(false)

const searchQuery = ref('')
const selectedDomain = ref('all')
const selectedLicense = ref('all')
const sortBy = ref<'recent' | 'downloads' | 'title'>('recent')
const currentPage = ref(1)
const pageSize = 12

const isMine = computed(() => route.query.mine === '1' || route.query.mine === 'true')

const queryParams = computed(() => ({
  q: searchQuery.value,
  domain: selectedDomain.value,
  license: selectedLicense.value,
  mine: isMine.value,
  page: currentPage.value,
  limit: pageSize,
}))

const { data, isPending, isError, error, refetch } = useDatasetsQuery(queryParams)
const { data: apiCategories } = useCategoriesQuery()

const datasets = computed<Dataset[]>(() => data.value?.items ?? [])
const sortedDatasets = computed<Dataset[]>(() => {
  const list = [...datasets.value]
  if (sortBy.value === 'downloads') {
    return list.sort((a, b) => (b.download_count ?? 0) - (a.download_count ?? 0))
  }
  if (sortBy.value === 'title') {
    return list.sort((a, b) => a.title.localeCompare(b.title))
  }
  return list
})
const hasActiveFilters = computed(
  () =>
    isMine.value ||
    Boolean(searchQuery.value.trim()) ||
    selectedDomain.value !== 'all' ||
    selectedLicense.value !== 'all' ||
    sortBy.value !== 'recent'
)
const totalItems = computed(() => data.value?.total ?? 0)
const totalPages = computed(() => Math.max(1, Math.ceil(totalItems.value / pageSize)))

watch([searchQuery, selectedDomain, selectedLicense, isMine], () => {
  currentPage.value = 1
})

function clearMine() {
  if (!isMine.value) return
  const nextQuery = { ...route.query }
  delete nextQuery.mine
  void router.replace({ query: nextQuery })
}

function resetFilters() {
  searchQuery.value = ''
  selectedDomain.value = 'all'
  selectedLicense.value = 'all'
  sortBy.value = 'recent'
  currentPage.value = 1
  clearMine()
}

function formatOptionLabel(value: string): string {
  return value
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

const domainOptions = computed(() => {
  const map = new Map<string, string>()
  for (const cat of apiCategories.value ?? []) {
    const value = cat.slug?.trim() || cat.name?.trim()
    if (value) map.set(value, cat.name?.trim() || formatOptionLabel(value))
  }
  for (const ds of datasets.value) {
    const value = ds.domain?.trim()
    if (value && !map.has(value)) {
      map.set(value, formatOptionLabel(value))
    }
  }
  if (!map.has('general')) {
    map.set('general', 'General')
  }
  const dynamic = Array.from(map.entries())
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label))
  return [{ value: 'all', label: 'All Domains' }, ...dynamic]
})

const licenseOptions = computed(() => {
  const set = new Set<string>(['CC-BY-4.0', 'MIT', 'Apache-2.0', 'CC0-1.0'])
  for (const ds of datasets.value) {
    const value = ds.license?.trim()
    if (value) set.add(value)
  }
  const dynamic = Array.from(set)
    .sort((a, b) => a.localeCompare(b))
    .map((value) => ({ value, label: value }))
  return [{ value: 'all', label: 'All Licenses' }, ...dynamic]
})

// Create Dataset Modal
const isCreateOpen = ref(false)
const formTitle = ref('')
const formSlug = ref('')
const formSummary = ref('')
const formDescription = ref('')
const formDomain = ref('general')
const formLicense = ref('CC-BY-4.0')
const formVisibility = ref<'public' | 'private'>('public')
const formError = ref('')

const createMutation = useCreateDatasetMutation()

const slugValidationError = computed(() => {
  const raw = formSlug.value.trim()
  if (!raw) return ''
  if (raw.length > 80) return 'Slug must be 80 characters or fewer.'
  if (!SLUG_REGEX.test(raw)) {
    return 'Slug must use lowercase letters, numbers, and hyphens (e.g. my-quantum-dataset).'
  }
  return ''
})

function openCreateModal() {
  formError.value = ''
  isCreateOpen.value = true
}

function handleCreateQueryParam() {
  if (route.query.create !== '1' || isAuthPending.value) return
  if (currentUser.value) {
    showSignInPrompt.value = false
    openCreateModal()
  } else {
    showSignInPrompt.value = true
  }
  const nextQuery = { ...route.query }
  delete nextQuery.create
  router.replace({ query: nextQuery })
}

onMounted(handleCreateQueryParam)
watch([() => route.query.create, currentUser, isAuthPending], handleCreateQueryParam)

function closeCreateModal() {
  if (createMutation.isPending.value) return
  isCreateOpen.value = false
}

function resetCreateForm() {
  formTitle.value = ''
  formSlug.value = ''
  formSummary.value = ''
  formDescription.value = ''
  formDomain.value = 'general'
  formLicense.value = 'CC-BY-4.0'
  formVisibility.value = 'public'
  formError.value = ''
}

async function handleCreateSubmit() {
  formError.value = ''
  if (!formTitle.value.trim()) {
    formError.value = 'Dataset title is required.'
    return
  }
  if (slugValidationError.value) {
    formError.value = slugValidationError.value
    return
  }

  try {
    const created = await createMutation.mutateAsync({
      title: formTitle.value.trim(),
      slug: formSlug.value.trim() || undefined,
      summary: formSummary.value.trim() || undefined,
      description: formDescription.value.trim() || undefined,
      domain: formDomain.value.trim() || 'general',
      license: formLicense.value.trim() || 'CC-BY-4.0',
      visibility: formVisibility.value,
    })
    resetCreateForm()
    isCreateOpen.value = false
    router.push({
      path: `/datasets/${created.slug}`,
      query: { owner: created.owner.id },
    })
  } catch (err) {
    const e = err as Error & { code?: string; status?: number }
    if (e.code === 'dataset_slug_taken' || e.status === 409) {
      formError.value = e.message || 'You already have a dataset with this slug. Choose another slug.'
    } else {
      formError.value = e.message || 'Failed to create dataset.'
    }
  }
}

</script>

<template>
  <PageShell>
    <div class="space-y-8">
      <PageHeroBanner
        class="!mb-0"
        :title="t('Datasets Catalog')"
        :description="t('Versioned quantum research datasets with SHA-256 checksums and schema inspection')"
        learn-more-to="/docs/datasets/guide"
        image="/covers/datasets.jpg"
        :image-alt="t('Datasets Catalog')"
      >
        <template #actions>
          <Button
            v-if="currentUser"
            variant="primary"
            size="md"
            class="rounded-full"
            @click="openCreateModal"
          >
            <Plus class="w-4 h-4" />
            {{ t('New Dataset') }}
          </Button>
          <router-link
            v-else
            to="/login?redirect=/datasets"
            class="no-underline"
          >
            <Button variant="primary" size="md" class="rounded-full">
              {{ t('Sign in to publish') }}
            </Button>
          </router-link>
          <router-link
            v-if="currentUser"
            :to="currentUser.handle ? `/u/${encodeURIComponent(currentUser.handle)}?tab=datasets` : '/profile'"
            class="no-underline"
          >
            <Button variant="secondary" size="md" class="rounded-full">
              {{ t('Your Work') }}
            </Button>
          </router-link>
        </template>
      </PageHeroBanner>

      <!-- Sign-in prompt for ?create=1 -->
      <Alert v-if="showSignInPrompt && !currentUser" variant="warning" :title="t('Sign in required to create a dataset')">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ t('Please sign in to publish a new dataset.') }}</span>
          <router-link
            :to="{ path: '/login', query: { redirect: '/datasets?create=1' } }"
            class="no-underline"
          >
            <Button variant="primary" size="sm">{{ t('Sign in') }}</Button>
          </router-link>
        </div>
      </Alert>

      <div>
        <SearchInput
          v-model="searchQuery"
          class="[&_input]:h-11 [&_input]:rounded-full [&_input]:pl-11 [&_input]:pr-4 [&_input]:text-[14px]"
          :placeholder="t('Search datasets by title or description...')"
          :aria-label="t('Search datasets')"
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

          <Select v-model="selectedDomain">
            <SelectTrigger class="h-auto w-auto rounded-full border border-subtle bg-surface-card hover:bg-surface-hover px-3.5 py-1.5 text-[13px] font-sans text-primary">
              <SelectValue :placeholder="t('All Domains')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="opt in domainOptions" :key="opt.value" :value="opt.value">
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
        <Alert v-if="isError" variant="danger" class="mb-5" :title="t('Failed to load datasets')">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <span>{{ error instanceof Error ? error.message : 'Unknown error' }}</span>
            <Button size="sm" @click="() => refetch()">
              {{ t('Retry') }}
            </Button>
          </div>
        </Alert>

        <SectionHeader
          :icon="Database"
          :title="t('Explore Datasets')"
          :description="t('Browse versioned quantum datasets with SHA-256 verification and schema metadata')"
          :count="isPending ? null : totalItems"
          :loading="isPending"
        />

        <!-- Loading Skeleton -->
        <CardGridSkeleton v-if="isPending && datasets.length === 0" :count="8" />

        <!-- Empty State -->
        <EmptyState v-else-if="!isPending && sortedDatasets.length === 0" :title="t('No datasets found')" />

        <!-- Dataset Cards Grid -->
        <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <DatasetCard
            v-for="ds in sortedDatasets"
            :key="`${ds.owner.id}-${ds.id}`"
            :dataset="ds"
          />
        </div>

        <!-- Pagination -->
        <div v-if="totalPages > 1" class="mt-6 flex items-center justify-between pt-2 text-xs text-secondary tabular-nums">
          <span>
            {{ t('Page') }} {{ currentPage }} / {{ totalPages }} ({{ totalItems }} {{ t('datasets') }})
          </span>
          <div class="flex items-center gap-2">
            <Button
              size="sm"
              :disabled="currentPage <= 1"
              @click="currentPage--"
            >
              {{ t('Prev') }}
            </Button>
            <Button
              size="sm"
              :disabled="currentPage >= totalPages"
              @click="currentPage++"
            >
              {{ t('Next') }}
            </Button>
          </div>
        </div>
      </section>
    </div>

    <!-- Create Dataset Modal -->
    <Teleport to="body">
      <div
        v-if="isCreateOpen"
        class="fixed inset-0 z-[1500] bg-black/75 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        :aria-label="t('New Dataset')"
        @click.self="closeCreateModal"
      >
        <div class="relative w-full max-w-xl rounded-lg border border-subtle bg-surface-card p-6 text-primary shadow-popover max-h-[90vh] overflow-y-auto">
          <div class="flex items-center justify-between gap-3 mb-5">
            <div class="flex items-center gap-2.5">
              <Database class="h-5 w-5 text-white" />
              <h2 class="text-xl font-medium tracking-tight m-0">{{ t('Create Dataset') }}</h2>
            </div>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Close"
              @click="closeCreateModal"
            >
              <X class="h-4 w-4" />
            </Button>
          </div>

          <Alert v-if="formError" variant="danger" class="mb-4">
            {{ formError }}
          </Alert>

          <form @submit.prevent="handleCreateSubmit" class="space-y-4">
            <div>
              <label class="block text-xs font-medium text-secondary mb-1.5">
                {{ t('Title') }} *
              </label>
              <input
                v-model="formTitle"
                type="text"
                required
                maxlength="200"
                :placeholder="t('e.g. Thailand Quantum News Corpus')"
                class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-sm text-primary placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>

            <div>
              <label class="block text-xs font-medium text-secondary mb-1.5">
                {{ t('Slug (optional)') }}
              </label>
              <input
                v-model="formSlug"
                type="text"
                maxlength="80"
                placeholder="thailand-quantum-news-corpus"
                class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-sm font-mono text-primary placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent"
              />
              <p v-if="slugValidationError" class="mt-1 text-xs text-danger">
                {{ slugValidationError }}
              </p>
              <p v-else class="mt-1 text-xs text-muted">
                {{ t('Lowercase kebab-case only. Auto-generated from title if omitted.') }}
              </p>
            </div>

            <div>
              <label class="block text-xs font-medium text-secondary mb-1.5">
                {{ t('Summary') }}
              </label>
              <input
                v-model="formSummary"
                type="text"
                maxlength="2000"
                :placeholder="t('Short one-line description of the dataset')"
                class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-sm text-primary placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>

            <div>
              <label class="block text-xs font-medium text-secondary mb-1.5">
                {{ t('Description') }}
              </label>
              <textarea
                v-model="formDescription"
                rows="3"
                maxlength="20000"
                :placeholder="t('Methodology, provenance, and citation notes...')"
                class="w-full rounded-sm border border-subtle bg-page p-3.5 text-sm text-primary placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-medium text-secondary mb-1.5">
                  {{ t('Domain') }}
                </label>
                <input
                  v-model="formDomain"
                  type="text"
                  list="dataset-domain-options"
                  maxlength="80"
                  :placeholder="t('e.g. general')"
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-xs text-primary placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <datalist id="dataset-domain-options">
                  <option
                    v-for="opt in domainOptions.filter((o) => o.value !== 'all')"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </option>
                </datalist>
              </div>

              <div>
                <label class="block text-xs font-medium text-secondary mb-1.5">
                  {{ t('License') }}
                </label>
                <input
                  v-model="formLicense"
                  type="text"
                  list="dataset-license-options"
                  maxlength="80"
                  :placeholder="t('e.g. CC-BY-4.0')"
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-xs text-primary placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <datalist id="dataset-license-options">
                  <option
                    v-for="opt in licenseOptions.filter((o) => o.value !== 'all')"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </option>
                </datalist>
              </div>

              <div>
                <label class="block text-xs font-medium text-secondary mb-1.5">
                  {{ t('Visibility') }}
                </label>
                <select
                  v-model="formVisibility"
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-xs text-primary focus:outline-none focus:ring-1 focus:ring-accent"
                >
                  <option value="public">public</option>
                  <option value="private">private</option>
                </select>
              </div>
            </div>

            <div class="flex items-center justify-end gap-2.5 pt-2">
              <Button
                variant="ghost"
                @click="closeCreateModal"
              >
                {{ t('Cancel') }}
              </Button>
              <Button
                type="submit"
                variant="primary"
                :disabled="createMutation.isPending.value || Boolean(slugValidationError)"
              >
                {{ createMutation.isPending.value ? t('Creating...') : t('Create Dataset') }}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>
  </PageShell>
</template>

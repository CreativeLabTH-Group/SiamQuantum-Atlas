<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Database,
  Download,
  Lock,
  Plus,
  Search,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useCreateDatasetMutation,
  useDatasetsQuery,
  type Dataset,
} from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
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
const currentPage = ref(1)
const pageSize = 12

const queryParams = computed(() => ({
  q: searchQuery.value,
  domain: selectedDomain.value,
  license: selectedLicense.value,
  page: currentPage.value,
  limit: pageSize,
}))

const { data, isPending, isError, error, refetch } = useDatasetsQuery(queryParams)

const datasets = computed<Dataset[]>(() => data.value?.items ?? [])
const totalItems = computed(() => data.value?.total ?? 0)
const totalPages = computed(() => Math.max(1, Math.ceil(totalItems.value / pageSize)))

watch([searchQuery, selectedDomain, selectedLicense], () => {
  currentPage.value = 1
})

const domainOptions = [
  { value: 'all', label: 'All Domains' },
  { value: 'general', label: 'General' },
  { value: 'quantum-computing', label: 'Quantum Computing' },
  { value: 'quantum-communication', label: 'Quantum Communication' },
  { value: 'quantum-sensing', label: 'Quantum Sensing' },
  { value: 'quantum-materials', label: 'Quantum Materials' },
  { value: 'nlp-corpus', label: 'NLP Corpus' },
]

const licenseOptions = [
  { value: 'all', label: 'All Licenses' },
  { value: 'CC-BY-4.0', label: 'CC-BY-4.0' },
  { value: 'MIT', label: 'MIT' },
  { value: 'Apache-2.0', label: 'Apache-2.0' },
  { value: 'CC0-1.0', label: 'CC0-1.0' },
]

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
      domain: formDomain.value,
      license: formLicense.value,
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

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

function formatCompact(num: number): string {
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(num)
}
</script>

<template>
  <PageShell>
    <PageHeader
      :title="t('Datasets Catalog')"
      :description="t('Versioned quantum research datasets with SHA-256 checksums and schema inspection')"
    >
      <template #actions>
        <Button
          v-if="currentUser"
          variant="primary"
          size="sm"
          @click="openCreateModal"
        >
          <Plus class="h-4 w-4" />
          {{ t('New Dataset') }}
        </Button>
        <router-link
          v-else
          to="/login?redirect=/datasets"
          class="no-underline"
        >
          <Button variant="secondary" size="sm">
            {{ t('Sign in to publish') }}
          </Button>
        </router-link>
      </template>
    </PageHeader>

    <div class="space-y-6">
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

      <!-- Filters Bar -->
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="relative w-full max-w-[420px]">
          <Search class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            v-model="searchQuery"
            type="text"
            :placeholder="t('Search datasets by title or description...')"
            class="h-10 w-full rounded-sm border border-subtle bg-surface pl-10 pr-4 text-sm text-primary placeholder-muted transition-colors hover:bg-surface-hover focus:border-accent focus:outline-none"
          />
        </div>

        <div class="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5">
          <Select v-model="selectedDomain">
            <SelectTrigger class="w-full sm:w-[190px] bg-surface border-subtle hover:bg-surface-hover">
              <SelectValue :placeholder="t('All Domains')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="opt in domainOptions" :key="opt.value" :value="opt.value">
                {{ t(opt.label) }}
              </SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="selectedLicense">
            <SelectTrigger class="w-full sm:w-[160px] bg-surface border-subtle hover:bg-surface-hover">
              <SelectValue :placeholder="t('All Licenses')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="opt in licenseOptions" :key="opt.value" :value="opt.value">
                {{ t(opt.label) }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <!-- Error State -->
      <Alert v-if="isError" variant="danger" :title="t('Failed to load datasets')">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ error instanceof Error ? error.message : 'Unknown error' }}</span>
          <Button size="sm" @click="() => refetch()">
            {{ t('Retry') }}
          </Button>
        </div>
      </Alert>

      <!-- Loading Skeleton -->
      <div v-if="isPending && datasets.length === 0" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <div v-for="n in 6" :key="n" class="rounded-md border border-subtle bg-surface p-5 space-y-3">
          <Skeleton height="20px" width="70%" />
          <Skeleton height="14px" width="90%" />
          <Skeleton height="14px" width="55%" />
          <div class="flex gap-2 pt-2">
            <Skeleton height="22px" width="72px" rounded />
            <Skeleton height="22px" width="72px" rounded />
          </div>
        </div>
      </div>

      <!-- Empty State -->
      <EmptyState v-else-if="!isPending && datasets.length === 0" :title="t('No datasets found')" />

      <!-- Dataset Cards Grid -->
      <div v-else class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <router-link
          v-for="ds in datasets"
          :key="`${ds.owner.id}-${ds.id}`"
          :to="{ path: `/datasets/${ds.slug}`, query: { owner: ds.owner.id } }"
          class="group rounded-md border border-subtle bg-surface p-5 text-primary no-underline transition-colors hover:bg-surface-hover flex flex-col justify-between gap-4"
        >
          <div class="space-y-3">
            <div class="flex flex-wrap items-center gap-1.5">
              <Badge v-if="ds.featured" variant="warning" dot>
                <Sparkles class="h-3 w-3" />
                {{ t('Featured') }}
              </Badge>
              <Badge :variant="ds.latest_version ? 'success' : 'neutral'" dot>
                {{ ds.latest_version ?? t('No versions') }}
              </Badge>
              <Badge :variant="ds.visibility === 'private' ? 'danger' : 'primary'" dot>
                <Lock v-if="ds.visibility === 'private'" class="h-3 w-3" />
                {{ ds.visibility }}
              </Badge>
            </div>

            <div>
              <h2 class="text-base font-semibold tracking-tight text-primary group-hover:text-accent transition-colors m-0 line-clamp-1">
                {{ ds.title }}
              </h2>
              <p class="mt-1 text-xs font-mono text-muted m-0 truncate">
                /{{ ds.slug }}
              </p>
            </div>

            <p class="text-xs text-secondary leading-relaxed line-clamp-2 m-0 min-h-[2.25rem]">
              {{ ds.summary || ds.description || t('No summary provided.') }}
            </p>
          </div>

          <div class="space-y-3 pt-3 border-t border-subtle">
            <div class="flex flex-wrap items-center gap-1.5">
              <Badge variant="neutral">{{ ds.domain }}</Badge>
              <Badge variant="wire">{{ ds.license }}</Badge>
            </div>

            <div class="flex items-center justify-between text-xs text-secondary">
              <span class="flex items-center gap-1.5 truncate max-w-[60%]">
                <UserIcon class="h-3.5 w-3.5 flex-shrink-0 text-muted" />
                <span class="truncate">{{ ds.owner.display_name || ds.owner.organization || 'Researcher' }}</span>
              </span>

              <span class="flex items-center gap-3 flex-shrink-0 tabular-nums">
                <span class="inline-flex items-center gap-1" :title="`${ds.download_count} downloads`">
                  <Download class="h-3.5 w-3.5 text-muted" />
                  {{ formatCompact(ds.download_count) }}
                </span>
                <span class="text-muted">{{ formatDate(ds.updated_at) }}</span>
              </span>
            </div>
          </div>
        </router-link>
      </div>

      <!-- Pagination -->
      <div v-if="totalPages > 1" class="flex items-center justify-between pt-2 text-xs text-secondary tabular-nums">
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
        <div class="relative w-full max-w-xl rounded-lg border border-subtle bg-surface p-6 text-primary max-h-[90vh] overflow-y-auto">
          <div class="flex items-center justify-between gap-3 mb-5">
            <div class="flex items-center gap-2.5">
              <Database class="h-5 w-5 text-accent" />
              <h2 class="text-lg font-semibold tracking-tight m-0">{{ t('Create Dataset') }}</h2>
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
                class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-sm text-primary placeholder-muted focus:border-accent focus:outline-none"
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
                class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-sm font-mono text-primary placeholder-muted focus:border-accent focus:outline-none"
              />
              <p v-if="slugValidationError" class="mt-1 text-xs text-danger">
                {{ slugValidationError }}
              </p>
              <p v-else class="mt-1 text-[11px] text-muted">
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
                class="h-10 w-full rounded-sm border border-subtle bg-page px-3.5 text-sm text-primary placeholder-muted focus:border-accent focus:outline-none"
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
                class="w-full rounded-sm border border-subtle bg-page p-3.5 text-sm text-primary placeholder-muted focus:border-accent focus:outline-none"
              />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-medium text-secondary mb-1.5">
                  {{ t('Domain') }}
                </label>
                <select
                  v-model="formDomain"
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-xs text-primary focus:border-accent focus:outline-none"
                >
                  <option v-for="opt in domainOptions.filter((o) => o.value !== 'all')" :key="opt.value" :value="opt.value">
                    {{ opt.label }}
                  </option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-medium text-secondary mb-1.5">
                  {{ t('License') }}
                </label>
                <select
                  v-model="formLicense"
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-xs text-primary focus:border-accent focus:outline-none"
                >
                  <option v-for="opt in licenseOptions.filter((o) => o.value !== 'all')" :key="opt.value" :value="opt.value">
                    {{ opt.label }}
                  </option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-medium text-secondary mb-1.5">
                  {{ t('Visibility') }}
                </label>
                <select
                  v-model="formVisibility"
                  class="h-10 w-full rounded-sm border border-subtle bg-page px-3 text-xs text-primary focus:border-accent focus:outline-none"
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

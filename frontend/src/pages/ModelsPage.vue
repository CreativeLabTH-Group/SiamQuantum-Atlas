<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Download,
  Lock,
  Search,
  User as UserIcon,
} from 'lucide-vue-next'
import { useModelsQuery, type ModelItem } from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { t } from '@/composables/useLocale'

const searchQuery = ref('')

const { data, isPending, isError, error, refetch } = useModelsQuery(searchQuery)

const models = computed<ModelItem[]>(() => data.value ?? [])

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

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`
  return String(n)
}
</script>

<template>
  <PageShell>
    <PageHeader
      :title="t('Models')"
      :description="t('Quantum machine learning models, checkpoints, and versioned artifacts with SHA-256 verification')"
    />

    <div class="space-y-6">
      <!-- Filters Bar -->
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="relative w-full max-w-[420px]">
          <Search class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            v-model="searchQuery"
            type="text"
            :placeholder="t('Search models by title, framework, or task...')"
            class="h-10 w-full rounded-sm border border-subtle bg-surface pl-10 pr-4 text-sm text-primary placeholder-muted transition-colors hover:bg-surface-hover focus:border-accent focus:outline-none"
          />
        </div>
        <div v-if="!isPending && models.length > 0" class="text-xs text-muted">
          {{ models.length }} {{ models.length === 1 ? t('model') : t('models') }}
        </div>
      </div>

      <!-- Error State -->
      <Alert v-if="isError" variant="danger" :title="t('Failed to load models')">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ error instanceof Error ? error.message : 'Unknown error' }}</span>
          <Button size="sm" @click="() => refetch()">
            {{ t('Retry') }}
          </Button>
        </div>
      </Alert>

      <!-- Loading Skeleton -->
      <div v-if="isPending && models.length === 0" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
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
      <EmptyState v-else-if="!isPending && models.length === 0" :title="t('No models found')" />

      <!-- Models Grid -->
      <div v-else class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <router-link
          v-for="model in models"
          :key="`${model.owner_id}-${model.id}`"
          :to="{ path: `/models/${model.slug}`, query: { owner: model.owner_id } }"
          class="group rounded-md border border-subtle bg-surface p-5 text-primary no-underline transition-colors hover:bg-surface-hover flex flex-col justify-between gap-4"
        >
          <div class="space-y-3">
            <div class="flex flex-wrap items-center gap-1.5">
              <Badge :variant="model.latest_version ? 'success' : 'neutral'" dot>
                {{ model.latest_version ?? t('No versions') }}
              </Badge>
              <Badge :variant="model.visibility === 'private' ? 'danger' : 'primary'" dot>
                <Lock v-if="model.visibility === 'private'" class="h-3 w-3" />
                {{ model.visibility }}
              </Badge>
            </div>

            <div>
              <h2 class="text-base font-semibold tracking-tight text-primary group-hover:text-accent transition-colors m-0 line-clamp-1">
                {{ model.title }}
              </h2>
              <p class="mt-1 text-xs font-mono text-muted m-0 truncate">
                /{{ model.slug }}
              </p>
            </div>

            <p class="text-xs text-secondary leading-relaxed line-clamp-2 m-0 min-h-[2.25rem]">
              {{ model.summary || t('No summary provided.') }}
            </p>
          </div>

          <div class="space-y-3 pt-3 border-t border-subtle">
            <div class="flex flex-wrap items-center gap-1.5">
              <Badge variant="neutral">{{ model.framework }}</Badge>
              <Badge variant="primary">{{ model.task_type }}</Badge>
              <Badge variant="wire">{{ model.license }}</Badge>
            </div>

            <div class="flex items-center justify-between text-xs text-secondary">
              <span class="flex items-center gap-1.5 truncate max-w-[60%]">
                <UserIcon class="h-3.5 w-3.5 flex-shrink-0 text-muted" />
                <span class="truncate">{{ model.owner_name || 'Researcher' }}</span>
              </span>

              <span class="flex items-center gap-3 flex-shrink-0 tabular-nums">
                <span class="inline-flex items-center gap-1" :title="`${model.download_count} downloads`">
                  <Download class="h-3.5 w-3.5 text-muted" />
                  {{ formatCompact(model.download_count) }}
                </span>
                <span class="text-muted">{{ formatDate(model.created_at) }}</span>
              </span>
            </div>
          </div>
        </router-link>
      </div>
    </div>
  </PageShell>
</template>

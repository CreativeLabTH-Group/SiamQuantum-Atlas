<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Cpu,
  Download,
  Lock,
  Search,
  User as UserIcon,
} from 'lucide-vue-next'
import { useModelsQuery, type ModelItem } from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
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
  <div class="w-full max-w-[1920px] mx-auto space-y-6 select-none">
    <!-- Header -->
    <div class="flex flex-col gap-4 pt-2 sm:pt-4">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl sm:text-4xl font-black text-white tracking-tight uppercase m-0 flex items-center gap-3">
            <Cpu class="h-7 w-7 text-cyan-400" />
            {{ t('Models') }}
          </h1>
          <p class="text-xs sm:text-sm text-slate-400 mt-1 m-0">
            {{ t('Quantum machine learning models, checkpoints, and versioned artifacts with SHA-256 verification') }}
          </p>
        </div>
      </div>
    </div>

    <!-- Search Bar -->
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="relative w-full max-w-[460px]">
        <Search class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
        <input
          v-model="searchQuery"
          type="text"
          :placeholder="t('Search models by title, framework, or task...')"
          class="h-10 w-full rounded-xl bg-[#0a3a4f] pl-10 pr-4 text-xs text-white placeholder-white/50 transition hover:bg-[#0e4a63] focus:bg-[#0e4a63] focus:outline-none"
        />
      </div>
      <div v-if="!isPending && models.length > 0" class="text-xs font-mono text-slate-400">
        {{ models.length }} {{ models.length === 1 ? t('model') : t('models') }}
      </div>
    </div>

    <!-- Error State -->
    <Alert v-if="isError" variant="danger" :title="t('Failed to load models')">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <span>{{ error instanceof Error ? error.message : 'Unknown error' }}</span>
        <button
          type="button"
          @click="() => refetch()"
          class="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white hover:bg-white/25 transition cursor-pointer"
        >
          {{ t('Retry') }}
        </button>
      </div>
    </Alert>

    <!-- Loading Skeleton -->
    <div v-if="isPending && models.length === 0" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      <Card v-for="n in 6" :key="n" custom-class="!p-5">
        <div class="space-y-3">
          <Skeleton height="20px" width="70%" />
          <Skeleton height="14px" width="90%" />
          <Skeleton height="14px" width="55%" />
          <div class="flex gap-2 pt-2">
            <Skeleton height="22px" width="72px" />
            <Skeleton height="22px" width="72px" />
          </div>
        </div>
      </Card>
    </div>

    <!-- Empty State -->
    <EmptyState v-else-if="!isPending && models.length === 0" :title="t('No models found')" />

    <!-- Models Grid -->
    <div v-else class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      <router-link
        v-for="model in models"
        :key="`${model.owner_id}-${model.id}`"
        :to="{ path: `/models/${model.slug}`, query: { owner: model.owner_id } }"
        class="group block no-underline"
      >
        <Card
          custom-class="!rounded-[26px] !p-5 h-full justify-between transition group-hover:bg-[#0e4a63] border border-white/[0.06]"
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
              <h2 class="text-lg font-bold tracking-tight text-white group-hover:text-cyan-300 transition m-0 line-clamp-1">
                {{ model.title }}
              </h2>
              <p class="mt-1 text-xs font-mono text-cyan-200/70 m-0 truncate">
                /{{ model.slug }}
              </p>
            </div>

            <p class="text-xs text-slate-300/90 leading-relaxed line-clamp-2 m-0 min-h-[2.25rem]">
              {{ model.summary || t('No summary provided.') }}
            </p>
          </div>

          <div class="space-y-3 pt-2 border-t border-white/[0.08]">
            <div class="flex flex-wrap items-center gap-1.5">
              <Badge variant="neutral">{{ model.framework }}</Badge>
              <Badge variant="primary">{{ model.task_type }}</Badge>
              <Badge variant="wire">{{ model.license }}</Badge>
            </div>

            <div class="flex items-center justify-between text-[11px] text-slate-300/80 font-mono">
              <span class="flex items-center gap-1.5 truncate max-w-[60%]">
                <UserIcon class="h-3.5 w-3.5 flex-shrink-0 text-cyan-300/80" />
                <span class="truncate">{{ model.owner_name || 'Researcher' }}</span>
              </span>

              <span class="flex items-center gap-3 flex-shrink-0">
                <span class="inline-flex items-center gap-1" :title="`${model.download_count} downloads`">
                  <Download class="h-3.5 w-3.5 text-cyan-300/80" />
                  {{ formatCompact(model.download_count) }}
                </span>
                <span class="text-slate-400">{{ formatDate(model.created_at) }}</span>
              </span>
            </div>
          </div>
        </Card>
      </router-link>
    </div>
  </div>
</template>

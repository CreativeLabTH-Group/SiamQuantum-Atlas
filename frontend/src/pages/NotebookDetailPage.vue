<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import {
  ArrowLeft,
  Code2,
  Database,
  Globe,
  Lock,
  Play,
  Trophy,
  User,
} from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useNotebookDetailQuery,
  useQueueNotebookMutation,
} from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { t } from '@/composables/useLocale'

const route = useRoute()
const slug = computed(() => String(route.params.slug ?? ''))
const owner = computed(() => (typeof route.query.owner === 'string' ? route.query.owner : undefined))

const { data: authUser } = useAuthUserQuery()
const { data: notebook, isPending, isError, error } = useNotebookDetailQuery(slug, owner)
const queueMutation = useQueueNotebookMutation()

const queueError = ref('')
const queueSuccess = ref(false)

const isOwner = computed(() => Boolean(authUser.value?.id && notebook.value?.owner_id === authUser.value.id))

function languageVariant(lang: string) {
  if (lang === 'python') return 'primary'
  if (lang === 'qasm') return 'success'
  return 'warning'
}

function statusVariant(status: string) {
  if (status === 'queued') return 'warning'
  if (status === 'completed') return 'success'
  if (status === 'failed') return 'danger'
  return 'neutral'
}

async function handleQueue() {
  if (!notebook.value) return
  queueError.value = ''
  queueSuccess.value = false
  try {
    await queueMutation.mutateAsync(notebook.value.slug)
    queueSuccess.value = true
  } catch (err: any) {
    queueError.value = err?.message || t('Failed to queue notebook execution.')
  }
}
</script>

<template>
  <div class="mx-auto w-full max-w-[1440px] space-y-6 pb-20 md:pb-8">
    <RouterLink to="/notebooks" class="inline-flex items-center gap-2 text-xs text-cyan-300 hover:text-cyan-200">
      <ArrowLeft class="h-3.5 w-3.5" />
      {{ t('Back to Notebooks') }}
    </RouterLink>

    <div v-if="isPending" class="space-y-4">
      <Skeleton variant="card" />
      <Skeleton class="h-80 rounded-2xl" />
    </div>

    <Alert v-else-if="isError" variant="danger" :title="t('Failed to load notebook')">
      {{ error instanceof Error ? error.message : 'Notebook not found' }}
    </Alert>

    <Card v-else-if="!notebook">
      <EmptyState :title="t('Notebook not found')" />
    </Card>

    <template v-else>
      <Card>
        <div class="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div class="space-y-2.5">
            <div class="flex flex-wrap items-center gap-2">
              <Badge :variant="languageVariant(notebook.language)">
                <Code2 class="h-3 w-3" />
                {{ notebook.language }}
              </Badge>
              <Badge :variant="notebook.visibility === 'public' ? 'success' : 'warning'">
                <Globe v-if="notebook.visibility === 'public'" class="h-3 w-3" />
                <Lock v-else class="h-3 w-3" />
                {{ notebook.visibility }}
              </Badge>
              <Badge :variant="statusVariant(notebook.execution_status)">
                {{ notebook.execution_status }}
              </Badge>
            </div>

            <h1 class="font-display text-2xl font-bold text-white">{{ notebook.title }}</h1>
            <p class="text-xs text-slate-300">{{ notebook.summary || t('No summary provided.') }}</p>

            <div class="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-300">
              <RouterLink
                :to="`/researchers/${encodeURIComponent(notebook.owner_id)}`"
                class="inline-flex items-center gap-1.5 text-cyan-300 hover:underline"
              >
                <User class="h-3.5 w-3.5" />
                {{ notebook.owner_name }}
              </RouterLink>

              <span v-if="notebook.dataset_id" class="inline-flex items-center gap-1.5 text-cyan-200">
                <Database class="h-3.5 w-3.5 text-cyan-400" />
                Dataset ID: <strong class="font-mono">{{ notebook.dataset_id }}</strong>
                <span v-if="notebook.dataset_version_id" class="font-mono text-slate-400">
                  (v{{ notebook.dataset_version_id }})
                </span>
              </span>

              <span v-if="notebook.benchmark_id" class="inline-flex items-center gap-1.5 text-amber-200">
                <Trophy class="h-3.5 w-3.5 text-amber-400" />
                Benchmark ID: <strong class="font-mono">{{ notebook.benchmark_id }}</strong>
              </span>

              <span class="font-mono text-slate-400">
                Updated {{ new Date(notebook.updated_at).toLocaleString() }}
              </span>
            </div>
          </div>

          <div v-if="isOwner" class="flex shrink-0 flex-col items-start gap-2 lg:items-end">
            <button
              type="button"
              :disabled="queueMutation.isPending.value"
              class="inline-flex h-9 items-center gap-2 rounded-xl bg-[#ff4c2b] px-4 text-xs font-semibold text-white transition hover:bg-[#ff5e40] disabled:opacity-50 cursor-pointer"
              @click="handleQueue"
            >
              <Play class="h-3.5 w-3.5" />
              {{ queueMutation.isPending.value ? t('Queueing...') : t('Queue Execution') }}
            </button>
          </div>
        </div>

        <Alert v-if="queueError" variant="danger" :title="t('Queue failed')">
          {{ queueError }}
        </Alert>

        <Alert v-if="queueSuccess" variant="success" :title="t('Execution queued')">
          {{ t('Notebook execution job has been queued.') }}
        </Alert>
      </Card>

      <Card :title="t('Notebook Code')" :subtitle="notebook.language.toUpperCase()">
        <pre class="max-h-[70vh] overflow-auto rounded-2xl border border-white/10 bg-[#051b26] p-4 font-mono text-xs leading-relaxed text-cyan-100 select-text"><code>{{ notebook.code_content || '' }}</code></pre>
      </Card>
    </template>
  </div>
</template>

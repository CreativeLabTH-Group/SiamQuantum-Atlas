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
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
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
  <PageShell>
    <RouterLink to="/notebooks" class="mb-4 inline-flex items-center gap-2 text-xs text-accent hover:underline no-underline">
      <ArrowLeft class="h-3.5 w-3.5" />
      {{ t('Back to Notebooks') }}
    </RouterLink>

    <div v-if="isPending" class="space-y-4">
      <Skeleton variant="card" />
      <Skeleton variant="card" />
    </div>

    <Alert v-else-if="isError" variant="danger" :title="t('Failed to load notebook')">
      {{ error instanceof Error ? error.message : 'Notebook not found' }}
    </Alert>

    <EmptyState v-else-if="!notebook" :title="t('Notebook not found')" />

    <template v-else>
      <PageHeader
        :title="notebook.title"
        :description="notebook.summary || t('No summary provided.')"
      >
        <template v-if="isOwner" #actions>
          <Button
            variant="primary"
            :disabled="queueMutation.isPending.value"
            @click="handleQueue"
          >
            <Play class="h-3.5 w-3.5" />
            {{ queueMutation.isPending.value ? t('Queueing...') : t('Queue Execution') }}
          </Button>
        </template>
      </PageHeader>

      <div class="space-y-6">
        <Card>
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

          <div class="flex flex-wrap items-center gap-4 text-xs text-secondary">
            <RouterLink
              :to="`/researchers/${encodeURIComponent(notebook.owner_id)}`"
              class="inline-flex items-center gap-1.5 text-accent hover:underline no-underline"
            >
              <User class="h-3.5 w-3.5" />
              {{ notebook.owner_name }}
            </RouterLink>

            <span v-if="notebook.dataset_id" class="inline-flex items-center gap-1.5 text-secondary">
              <Database class="h-3.5 w-3.5 text-accent" />
              Dataset ID: <strong class="font-mono text-primary">{{ notebook.dataset_id }}</strong>
              <span v-if="notebook.dataset_version_id" class="font-mono text-muted">
                (v{{ notebook.dataset_version_id }})
              </span>
            </span>

            <span v-if="notebook.benchmark_id" class="inline-flex items-center gap-1.5 text-secondary">
              <Trophy class="h-3.5 w-3.5 text-accent" />
              Benchmark ID: <strong class="font-mono text-primary">{{ notebook.benchmark_id }}</strong>
            </span>

            <span class="text-muted tabular-nums">
              Updated {{ new Date(notebook.updated_at).toLocaleString() }}
            </span>
          </div>

          <Alert v-if="queueError" variant="danger" :title="t('Queue failed')">
            {{ queueError }}
          </Alert>

          <Alert v-if="queueSuccess" variant="success" :title="t('Execution queued')">
            {{ t('Notebook execution job has been queued.') }}
          </Alert>
        </Card>

        <Card :title="t('Notebook Code')" :subtitle="notebook.language.toUpperCase()">
          <pre class="max-h-[70vh] overflow-auto rounded-md border border-subtle bg-page p-4 font-mono text-xs leading-relaxed text-primary select-text m-0"><code>{{ notebook.code_content || '' }}</code></pre>
        </Card>
      </div>
    </template>
  </PageShell>
</template>

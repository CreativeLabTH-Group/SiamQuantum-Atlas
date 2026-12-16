<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Lock,
  User as UserIcon,
} from 'lucide-vue-next'
import { useModelDetailQuery, type ModelVersionItem } from '@/api/queries'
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
const ownerQuery = computed(() => {
  const raw = route.query.owner
  return typeof raw === 'string' && raw.trim() ? raw.trim() : undefined
})

const { data, isPending, isError, error, refetch } = useModelDetailQuery(slug, ownerQuery)

const model = computed(() => data.value?.model ?? null)

function parseSemver(tag: string) {
  const match = tag.match(
    /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/
  )
  if (!match) return null
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  }
}

function compareSemverDesc(a: ModelVersionItem, b: ModelVersionItem): number {
  const pa = parseSemver(a.version_tag)
  const pb = parseSemver(b.version_tag)
  if (!pa || !pb) return b.id - a.id
  if (pb.major !== pa.major) return pb.major - pa.major
  if (pb.minor !== pa.minor) return pb.minor - pa.minor
  if (pb.patch !== pa.patch) return pb.patch - pa.patch
  if (pa.prerelease.length === 0 && pb.prerelease.length > 0) return -1
  if (pa.prerelease.length > 0 && pb.prerelease.length === 0) return 1
  return b.id - a.id
}

const versions = computed<ModelVersionItem[]>(() => {
  const list = [...(data.value?.versions ?? [])]
  return list.sort(compareSemverDesc)
})

const selectedTag = ref('')

watch(
  [versions, model],
  ([list, m]) => {
    if (list.length === 0) {
      selectedTag.value = ''
      return
    }
    if (selectedTag.value && list.some((v) => v.version_tag === selectedTag.value)) return
    if (m?.latest_version && list.some((v) => v.version_tag === m.latest_version)) {
      selectedTag.value = m.latest_version
      return
    }
    selectedTag.value = list[0].version_tag
  },
  { immediate: true }
)

const selectedVersion = computed<ModelVersionItem | null>(
  () => versions.value.find((v) => v.version_tag === selectedTag.value) ?? versions.value[0] ?? null
)

function buildDownloadUrl(version: ModelVersionItem): string {
  const base = `/api/models/${encodeURIComponent(slug.value)}/versions/${encodeURIComponent(version.version_tag)}/download`
  const ownerId = ownerQuery.value || model.value?.owner_id
  if (!ownerId) return base
  return `${base}?owner=${encodeURIComponent(ownerId)}`
}

const selectedDownloadUrl = computed(() => {
  if (!selectedVersion.value) return '#'
  return buildDownloadUrl(selectedVersion.value)
})

const copiedSha = ref(false)
async function copySha256(hash: string) {
  try {
    await navigator.clipboard.writeText(hash)
    copiedSha.value = true
    setTimeout(() => {
      copiedSha.value = false
    }, 1800)
  } catch {
    copiedSha.value = false
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}
</script>

<template>
  <PageShell>
    <PageHeader
      :title="model ? model.title : t('Model')"
      :description="model?.summary || undefined"
    >
      <template #actions>
        <router-link to="/models" class="no-underline">
          <Button variant="secondary" size="sm">
            <ArrowLeft class="h-4 w-4" />
            <span>{{ t('Back to Models') }}</span>
          </Button>
        </router-link>
      </template>
    </PageHeader>

    <div class="space-y-6">
      <!-- Loading -->
      <div v-if="isPending" class="space-y-4">
        <div class="rounded-md border border-subtle bg-surface p-6 space-y-3">
          <Skeleton height="28px" width="45%" />
          <Skeleton height="16px" width="75%" />
          <Skeleton height="16px" width="35%" />
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Skeleton height="260px" />
          <Skeleton height="260px" class="lg:col-span-2" />
        </div>
      </div>

      <!-- Error -->
      <Alert v-else-if="isError || !model" variant="danger" :title="t('Unable to load model')">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ error instanceof Error ? error.message : 'Model not found.' }}</span>
          <Button size="sm" @click="() => refetch()">
            {{ t('Retry') }}
          </Button>
        </div>
      </Alert>

      <!-- Model Content -->
      <template v-else>
        <!-- Header Metadata Card -->
        <Card>
          <div class="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            <div class="space-y-3 min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <Badge :variant="model.latest_version ? 'success' : 'neutral'" dot>
                  {{ model.latest_version ?? t('Unpublished') }}
                </Badge>
                <Badge :variant="model.visibility === 'private' ? 'danger' : 'primary'" dot>
                  <Lock v-if="model.visibility === 'private'" class="h-3 w-3" />
                  {{ model.visibility }}
                </Badge>
                <Badge variant="neutral">{{ model.framework }}</Badge>
                <Badge variant="primary">{{ model.task_type }}</Badge>
                <Badge variant="wire">{{ model.license }}</Badge>
              </div>

              <p class="text-xs font-mono text-muted m-0">
                /{{ model.slug }}
              </p>

              <p v-if="model.summary" class="text-sm text-secondary leading-relaxed m-0">
                {{ model.summary }}
              </p>
            </div>

            <!-- Owner & Stats Box -->
            <div class="w-full lg:w-80 flex-shrink-0 rounded-md bg-page p-4 border border-subtle space-y-4">
              <div class="flex items-center gap-3">
                <div class="h-10 w-10 rounded-full bg-surface-hover border border-subtle overflow-hidden flex items-center justify-center flex-shrink-0">
                  <UserIcon class="h-5 w-5 text-accent" />
                </div>
                <div class="min-w-0">
                  <router-link
                    :to="`/researchers/${encodeURIComponent(model.owner_id)}`"
                    class="block text-sm font-semibold text-accent hover:underline truncate m-0 no-underline"
                  >
                    {{ model.owner_name || 'Researcher' }}
                  </router-link>
                  <p class="text-xs font-mono text-muted truncate m-0">
                    {{ model.owner_id }}
                  </p>
                </div>
              </div>

              <div class="grid grid-cols-2 gap-2 pt-3 border-t border-subtle text-xs">
                <div>
                  <div class="text-muted text-[11px] font-medium">{{ t('Downloads') }}</div>
                  <div class="text-primary font-semibold text-base tabular-nums">{{ model.download_count }}</div>
                </div>
                <div>
                  <div class="text-muted text-[11px] font-medium">{{ t('Versions') }}</div>
                  <div class="text-primary font-semibold text-base tabular-nums">{{ versions.length }}</div>
                </div>
              </div>

              <div class="pt-3 border-t border-subtle text-xs text-muted">
                {{ t('Created') }}: <span class="text-secondary">{{ formatDate(model.created_at) }}</span>
              </div>
            </div>
          </div>
        </Card>

        <!-- Version History & Artifact Inspector -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <!-- Left: Version History List -->
          <Card :title="t('Versions')" :subtitle="t('Sorted by semantic version')">
            <EmptyState v-if="versions.length === 0" :title="t('No versions published yet')" />
            <div v-else class="space-y-2">
              <button
                v-for="v in versions"
                :key="v.id"
                type="button"
                @click="selectedTag = v.version_tag"
                class="w-full text-left rounded-md p-3.5 transition-colors border cursor-pointer"
                :class="
                  selectedVersion?.version_tag === v.version_tag
                    ? 'bg-accent-tint border-accent text-primary'
                    : 'bg-page border-subtle text-secondary hover:bg-surface-hover'
                "
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="font-mono text-sm font-semibold text-primary">{{ v.version_tag }}</span>
                  <Badge v-if="v.version_tag === model.latest_version" variant="success" size="sm">
                    {{ t('Latest') }}
                  </Badge>
                </div>
                <div class="mt-1 flex items-center justify-between text-xs text-muted">
                  <span class="font-mono truncate max-w-[60%]">{{ v.file_name }}</span>
                  <span class="tabular-nums">{{ formatBytes(v.size_bytes) }}</span>
                </div>
              </button>
            </div>
          </Card>

          <!-- Right: Selected Version Details -->
          <div class="lg:col-span-2 space-y-6">
            <Card v-if="selectedVersion" :title="`${t('Artifact')} · ${selectedVersion.version_tag}`">
              <template #header-right>
                <a
                  :href="selectedDownloadUrl"
                  download
                  class="inline-flex h-8 items-center gap-2 rounded-sm bg-accent px-3 text-xs font-medium text-white no-underline transition-colors hover:bg-accent-hover"
                >
                  <Download class="h-4 w-4" />
                  {{ t('Download') }}
                </a>
              </template>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div class="rounded-md bg-page p-3 border border-subtle">
                  <div class="text-muted text-[11px] font-medium">{{ t('File Name') }}</div>
                  <div class="text-primary font-mono font-medium mt-1 truncate">{{ selectedVersion.file_name }}</div>
                </div>
                <div class="rounded-md bg-page p-3 border border-subtle">
                  <div class="text-muted text-[11px] font-medium">{{ t('Size') }}</div>
                  <div class="text-primary font-medium mt-1 tabular-nums">
                    {{ formatBytes(selectedVersion.size_bytes) }}
                    <span class="text-muted text-[11px]">({{ selectedVersion.size_bytes.toLocaleString() }} B)</span>
                  </div>
                </div>
                <div class="rounded-md bg-page p-3 border border-subtle">
                  <div class="text-muted text-[11px] font-medium">{{ t('Published') }}</div>
                  <div class="text-primary font-medium mt-1">{{ formatDate(selectedVersion.created_at) }}</div>
                </div>
              </div>

              <!-- SHA-256 Checksum -->
              <div class="rounded-md bg-page p-3.5 border border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div class="min-w-0">
                  <div class="text-[11px] font-medium text-muted">SHA-256</div>
                  <div class="text-xs font-mono text-accent break-all mt-0.5 select-text">
                    {{ selectedVersion.sha256 }}
                  </div>
                </div>
                <Button
                  size="sm"
                  class="flex-shrink-0"
                  @click="copySha256(selectedVersion.sha256)"
                >
                  <Check v-if="copiedSha" class="h-3.5 w-3.5 text-success" />
                  <Copy v-else class="h-3.5 w-3.5" />
                  {{ copiedSha ? t('Copied') : t('Copy') }}
                </Button>
              </div>

              <!-- Changelog -->
              <div v-if="selectedVersion.changelog" class="rounded-md bg-page p-3.5 border border-subtle">
                <div class="text-[11px] font-medium text-muted mb-1">{{ t('Changelog') }}</div>
                <p class="text-xs text-secondary whitespace-pre-line m-0">{{ selectedVersion.changelog }}</p>
              </div>
            </Card>

            <Card v-else :title="t('Artifact')">
              <EmptyState :title="t('Select or publish a version to inspect its artifact')" />
            </Card>
          </div>
        </div>
      </template>
    </div>
  </PageShell>
</template>

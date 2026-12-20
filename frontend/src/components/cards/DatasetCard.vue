<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Download, Lock, User as UserIcon } from 'lucide-vue-next'
import Badge from '@/components/ui/Badge.vue'
import CardThumbnail from '@/components/ui/CardThumbnail.vue'
import ListingCard from '@/components/ui/ListingCard.vue'
import { getTagVariant } from '@/lib/tagStyle'
import { t } from '@/composables/useLocale'
import { formatCompact, formatUsDate, getCoverSrc, resolveOwnerId } from './helpers'
import type { DatasetCardItem } from './types'

const props = withDefaults(
  defineProps<{
    dataset: DatasetCardItem
    ownerId?: string | null
    ownerName?: string | null
  }>(),
  { ownerId: null, ownerName: null }
)

const resolvedOwnerId = computed(() =>
  resolveOwnerId(props.ownerId, props.dataset.owner?.id, props.dataset.owner_id)
)

const link = computed(() => {
  const path = `/datasets/${encodeURIComponent(props.dataset.slug)}`
  return resolvedOwnerId.value ? { path, query: { owner: resolvedOwnerId.value } } : { path }
})

const ownerDisplayName = computed(
  () =>
    props.ownerName?.trim() ||
    props.dataset.owner_name?.trim() ||
    props.dataset.owner?.display_name ||
    props.dataset.owner?.organization ||
    ''
)

const coverSrc = computed(() => getCoverSrc(props.dataset))
const formattedDate = computed(() => formatUsDate(props.dataset.updated_at || props.dataset.created_at))
const downloadCount = computed(() => props.dataset.download_count ?? 0)
</script>

<template>
  <RouterLink :to="link" class="group block h-full no-underline">
    <ListingCard>
      <template #cover>
        <CardThumbnail
          kind="dataset"
          :src="coverSrc"
          :alt="dataset.title"
          :seed="dataset.slug"
          container-class="h-32 w-full"
        />
      </template>

      <div class="flex items-center justify-between gap-2 text-xs text-sqa-text-muted">
        <span class="flex items-center gap-1.5 min-w-0">
          <UserIcon class="h-3.5 w-3.5 shrink-0 text-muted" />
          <span class="truncate">{{ ownerDisplayName || t('Researcher') }}</span>
        </span>
        <Badge
          v-if="dataset.visibility === 'private'"
          :variant="getTagVariant('private')"
          size="sm"
          class="shrink-0"
        >
          <template #icon><Lock class="h-3 w-3" /></template>
          {{ t('Private') }}
        </Badge>
        <Badge v-else-if="dataset.featured" :variant="getTagVariant('featured')" dot class="shrink-0">
          {{ t('Featured') }}
        </Badge>
      </div>

      <h3 class="mt-2.5 mb-0 text-[15px] leading-snug font-semibold text-white line-clamp-2">
        {{ dataset.title }}
      </h3>

      <p class="mt-1.5 mb-0 text-[12.5px] leading-5 text-sqa-text-secondary line-clamp-2">
        {{ dataset.summary || dataset.description || t('No summary provided.') }}
      </p>

      <div class="mt-3 flex flex-nowrap items-center gap-1.5 overflow-hidden">
        <Badge
          :variant="getTagVariant(dataset.domain)"
          :tag="dataset.domain"
          size="sm"
          class="truncate"
        >
          {{ dataset.domain }}
        </Badge>
        <Badge
          :variant="getTagVariant(dataset.license)"
          :tag="dataset.license"
          size="sm"
          class="truncate shrink-0"
        >
          {{ dataset.license }}
        </Badge>
      </div>

      <template #footer>
        <span v-if="dataset.latest_version" class="font-mono text-xs text-sqa-text-secondary truncate">
          {{ dataset.latest_version }}
        </span>

        <div class="flex items-center gap-2.5 tabular-nums ml-auto shrink-0">
          <span
            class="inline-flex items-center gap-1"
            :title="`${downloadCount} ${t('downloads')}`"
          >
            <Download class="h-3.5 w-3.5 text-muted" />
            {{ formatCompact(downloadCount) }}
          </span>
          <span>{{ formattedDate }}</span>
        </div>
      </template>
    </ListingCard>
  </RouterLink>
</template>

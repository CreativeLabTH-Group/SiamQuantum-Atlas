<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Lock, User as UserIcon } from 'lucide-vue-next'
import Badge from '@/components/ui/Badge.vue'
import CardThumbnail from '@/components/ui/CardThumbnail.vue'
import ListingCard from '@/components/ui/ListingCard.vue'
import { getTagVariant } from '@/lib/tagStyle'
import { t } from '@/composables/useLocale'
import { formatGbDate, getCoverSrc, resolveOwnerId } from './helpers'
import type { NotebookCardItem } from './types'

const props = withDefaults(
  defineProps<{
    notebook: NotebookCardItem
    ownerId?: string | null
    ownerName?: string | null
  }>(),
  { ownerId: null, ownerName: null }
)

const resolvedOwnerId = computed(() =>
  resolveOwnerId(props.ownerId, props.notebook.owner_id, props.notebook.owner?.id)
)

const link = computed(() => {
  const path = `/notebooks/${encodeURIComponent(props.notebook.slug)}`
  return resolvedOwnerId.value ? { path, query: { owner: resolvedOwnerId.value } } : { path }
})

const ownerDisplayName = computed(
  () =>
    props.ownerName?.trim() ||
    props.notebook.owner_name?.trim() ||
    props.notebook.owner?.display_name ||
    props.notebook.owner?.organization ||
    ''
)

const coverSrc = computed(() => getCoverSrc(props.notebook))
const formattedDate = computed(() =>
  formatGbDate(props.notebook.updated_at || props.notebook.created_at)
)
</script>

<template>
  <RouterLink :to="link" class="group block h-full no-underline">
    <ListingCard>
      <template #cover>
        <CardThumbnail
          kind="notebook"
          :src="coverSrc"
          :alt="notebook.title"
          :seed="notebook.slug"
          container-class="h-32 w-full"
        />
      </template>

      <div class="flex items-center justify-between gap-2 flex-nowrap mb-2">
        <Badge
          :variant="getTagVariant(notebook.language)"
          :tag="notebook.language"
          size="sm"
          class="shrink-0 font-mono"
        >
          {{ notebook.language }}
        </Badge>
        <Badge
          v-if="notebook.visibility === 'private'"
          :variant="getTagVariant('private')"
          size="sm"
          class="shrink-0"
        >
          <template #icon><Lock class="h-3.5 w-3.5" /></template>
          {{ t('Private') }}
        </Badge>
      </div>

      <h3 class="text-[15px] leading-snug font-semibold text-white line-clamp-2 m-0">
        {{ notebook.title }}
      </h3>

      <p class="text-[12.5px] leading-5 text-sqa-text-secondary line-clamp-2 mt-1.5 mb-0">
        {{ notebook.summary || t('Reproducible quantum notebook.') }}
      </p>

      <template #footer>
        <span class="inline-flex items-center gap-1.5 text-sqa-text-muted min-w-0 truncate">
          <UserIcon class="h-3.5 w-3.5 shrink-0" />
          <span class="truncate">{{ ownerDisplayName || t('Researcher') }}</span>
        </span>
        <span class="shrink-0 tabular-nums text-sqa-text-muted">
          {{ formattedDate }}
        </span>
      </template>
    </ListingCard>
  </RouterLink>
</template>

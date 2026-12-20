<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Lock, User as UserIcon } from 'lucide-vue-next'
import Badge from '@/components/ui/Badge.vue'
import CardThumbnail from '@/components/ui/CardThumbnail.vue'
import ListingCard from '@/components/ui/ListingCard.vue'
import { getTagVariant } from '@/lib/tagStyle'
import { t } from '@/composables/useLocale'
import { formatUsDate, getCoverSrc, resolveOwnerId } from './helpers'
import type { ModelCardItem } from './types'

const props = withDefaults(
  defineProps<{
    model: ModelCardItem
    ownerId?: string | null
    ownerName?: string | null
  }>(),
  { ownerId: null, ownerName: null }
)

const resolvedOwnerId = computed(() =>
  resolveOwnerId(props.ownerId, props.model.owner_id, props.model.owner?.id)
)

const link = computed(() => {
  const path = `/models/${encodeURIComponent(props.model.slug)}`
  return resolvedOwnerId.value ? { path, query: { owner: resolvedOwnerId.value } } : { path }
})

const ownerDisplayName = computed(
  () =>
    props.ownerName?.trim() ||
    props.model.owner_name?.trim() ||
    props.model.owner?.display_name ||
    props.model.owner?.organization ||
    ''
)

const coverSrc = computed(() => getCoverSrc(props.model))
const formattedDate = computed(() => formatUsDate(props.model.created_at || props.model.updated_at))
</script>

<template>
  <RouterLink :to="link" class="group block h-full no-underline">
    <ListingCard>
      <template #cover>
        <CardThumbnail
          kind="model"
          :src="coverSrc"
          :alt="model.title"
          :seed="model.slug"
          container-class="h-32 w-full"
        />
      </template>

      <div class="flex items-center justify-between gap-2">
        <div class="flex flex-nowrap items-center gap-1.5 min-w-0 overflow-hidden">
          <Badge
            :variant="getTagVariant(model.framework)"
            :tag="model.framework"
            size="sm"
            class="font-mono shrink-0"
          >
            {{ model.framework }}
          </Badge>
          <Badge
            :variant="getTagVariant(model.task_type)"
            :tag="model.task_type"
            size="sm"
            class="font-mono truncate"
          >
            {{ model.task_type }}
          </Badge>
        </div>
        <span
          v-if="model.visibility === 'private'"
          class="inline-flex items-center gap-1 text-xs text-muted shrink-0"
          :title="t('Private')"
        >
          <Lock class="h-3.5 w-3.5" />
        </span>
      </div>

      <h3 class="mt-2.5 mb-0 text-[15px] leading-snug font-semibold text-white line-clamp-2">
        {{ model.title }}
      </h3>

      <p class="mt-1.5 mb-0 text-[12.5px] leading-5 text-sqa-text-secondary line-clamp-2">
        {{ model.summary || t('No summary provided.') }}
      </p>

      <template #footer>
        <span class="flex items-center gap-1.5 min-w-0">
          <UserIcon class="h-3.5 w-3.5 shrink-0 text-muted" />
          <span class="truncate">{{ ownerDisplayName || t('Researcher') }}</span>
        </span>

        <div class="flex items-center gap-2 shrink-0 tabular-nums">
          <span v-if="model.latest_version" class="font-mono text-xs text-sqa-text-secondary">
            {{ model.latest_version }}
          </span>
          <span>{{ formattedDate }}</span>
        </div>
      </template>
    </ListingCard>
  </RouterLink>
</template>

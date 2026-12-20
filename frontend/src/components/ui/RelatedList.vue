<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { ArrowRight } from 'lucide-vue-next'
import { t } from '@/composables/useLocale'
import Badge from './Badge.vue'
import EntityLink from './EntityLink.vue'
import type { EntityLinkKind, EntityLinkRef, RelatedListItem } from './index'

type RelatedListInputItem = RelatedListItem | EntityLinkRef

const props = withDefaults(
  defineProps<{
    id?: string
    title: string
    kind?: EntityLinkKind
    items: RelatedListInputItem[]
    count?: number
    seeAllTo?: RouteLocationRaw
    seeAllLabel?: string
    showIcon?: boolean
    first?: boolean
    emptyText?: string
  }>(),
  {
    id: undefined,
    kind: 'dataset',
    count: undefined,
    seeAllTo: undefined,
    seeAllLabel: undefined,
    showIcon: true,
    first: false,
    emptyText: undefined,
  }
)

interface NormalizedItem {
  key: string | number
  kind: EntityLinkKind
  entity: EntityLinkRef | null
  label?: string
  meta?: string
}

function isWrapperItem(item: RelatedListInputItem): item is RelatedListItem {
  return 'entity' in item || 'refItem' in item
}

const normalizedItems = computed<NormalizedItem[]>(() =>
  props.items.map((item, index) => {
    if (isWrapperItem(item)) {
      const entity = item.entity ?? item.refItem ?? null
      return {
        key: item.id ?? entity?.slug ?? entity?.id ?? index,
        kind: item.kind ?? props.kind,
        entity,
        label: item.label,
        meta: item.meta,
      }
    }
    return {
      key: item.slug ?? item.id ?? index,
      kind: props.kind,
      entity: item,
    }
  })
)

const resolvedCount = computed<number>(() => props.count ?? props.items.length)
</script>

<template>
  <section
    :id="id"
    class="scroll-mt-32"
    :class="first ? '' : 'border-t border-white/[0.08] pt-6 mt-6'"
  >
    <div class="flex items-center justify-between gap-3 mb-3">
      <div class="flex items-center gap-2 min-w-0">
        <h2 class="text-[18px] font-semibold text-white m-0 truncate">{{ title }}</h2>
        <Badge
          v-if="resolvedCount > 0 || count !== undefined"
          variant="neutral"
          size="sm"
        >
          {{ resolvedCount }}
        </Badge>
      </div>

      <RouterLink
        v-if="seeAllTo"
        :to="seeAllTo"
        class="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-sqa-text-secondary hover:text-white hover:bg-white/[0.06] transition-colors duration-150 no-underline shrink-0"
      >
        <span>{{ seeAllLabel ?? t('See all') }}</span>
        <ArrowRight class="w-3.5 h-3.5" aria-hidden="true" />
      </RouterLink>
    </div>

    <ul
      v-if="normalizedItems.length > 0"
      class="list-none m-0 p-0 divide-y divide-white/[0.06]"
    >
      <li
        v-for="item in normalizedItems"
        :key="item.key"
        class="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
      >
        <EntityLink
          :kind="item.kind"
          :entity="item.entity"
          :label="item.label"
          :show-icon="showIcon"
          class="min-w-0"
        />
        <span
          v-if="item.meta"
          class="text-xs text-sqa-text-muted shrink-0"
        >
          {{ item.meta }}
        </span>
      </li>
    </ul>
    <p
      v-else-if="emptyText"
      class="text-sm text-sqa-text-muted m-0"
    >
      {{ emptyText }}
    </p>
  </section>
</template>

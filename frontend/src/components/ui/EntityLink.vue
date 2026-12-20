<script setup lang="ts">
import { computed, type Component } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import {
  BookOpen,
  Box,
  Flag,
  Folder,
  GraduationCap,
  Trophy,
  User,
  Users,
} from 'lucide-vue-next'
import type { EntityLinkKind, EntityLinkRef } from './index'
import { t } from '@/composables/useLocale'

const props = withDefaults(
  defineProps<{
    kind: EntityLinkKind
    entity?: EntityLinkRef | null
    refItem?: EntityLinkRef | null
    label?: string
    showIcon?: boolean
  }>(),
  {
    entity: undefined,
    refItem: undefined,
    label: undefined,
    showIcon: true,
  }
)

const ICON_MAP: Record<EntityLinkKind, Component> = {
  dataset: Folder,
  model: Box,
  benchmark: Trophy,
  competition: Flag,
  notebook: BookOpen,
  course: GraduationCap,
  team: Users,
  researcher: User,
}

const resolvedEntity = computed<EntityLinkRef | null>(() => props.entity ?? props.refItem ?? null)

const effectiveKind = computed<EntityLinkKind>(() => {
  if (props.kind === 'benchmark' && resolvedEntity.value?.kind === 'competition') {
    return 'competition'
  }
  return props.kind
})

const iconComponent = computed<Component>(() => ICON_MAP[effectiveKind.value])

const routeTo = computed<RouteLocationRaw | null>(() => {
  const item = resolvedEntity.value
  if (!item) return null

  const ownerId = item.owner?.id ? String(item.owner.id).trim() : ''
  const ownerQuery = ownerId ? { owner: ownerId } : undefined

  if (props.kind === 'researcher' && item.handle) {
    return `/u/${encodeURIComponent(String(item.handle))}`
  }

  if (props.kind === 'team' || props.kind === 'researcher') {
    if (item.id === undefined || item.id === null) return null
    const id = String(item.id).trim()
    if (!id) return null
    const base = props.kind === 'team' ? '/teams/' : '/researchers/'
    return `${base}${encodeURIComponent(id)}`
  }

  const slug = item.slug ? String(item.slug).trim() : ''
  if (!slug) return null
  const encodedSlug = encodeURIComponent(slug)

  switch (props.kind) {
    case 'dataset':
      return { path: `/datasets/${encodedSlug}`, query: ownerQuery }
    case 'model':
      return { path: `/models/${encodedSlug}`, query: ownerQuery }
    case 'benchmark': {
      const base = item.kind === 'competition' ? '/competitions/' : '/benchmarks/'
      return { path: `${base}${encodedSlug}`, query: ownerQuery }
    }
    case 'competition':
      return { path: `/competitions/${encodedSlug}`, query: ownerQuery }
    case 'notebook':
      return { path: `/notebooks/${encodedSlug}`, query: ownerQuery }
    case 'course':
      return `/courses/${encodedSlug}`
  }
})

const displayText = computed<string>(() => {
  const explicitLabel = props.label?.trim()
  if (explicitLabel) return explicitLabel

  const item = resolvedEntity.value
  if (!item) return t('Unavailable')

  return item.title || item.name || item.display_name || t('Unavailable')
})
</script>

<template>
  <RouterLink
    v-if="resolvedEntity && routeTo"
    :to="routeTo"
    class="inline-flex items-center gap-1.5 text-sm font-medium text-sqa-text-primary hover:text-sqa-blue transition-colors duration-150 no-underline min-w-0"
  >
    <component
      :is="iconComponent"
      v-if="showIcon"
      class="w-4 h-4 shrink-0 text-sqa-text-secondary"
      aria-hidden="true"
    />
    <span class="truncate">{{ displayText }}</span>
  </RouterLink>
  <span
    v-else
    class="inline-flex items-center gap-1.5 text-sqa-text-muted text-sm"
  >
    <component
      :is="iconComponent"
      v-if="showIcon"
      class="w-4 h-4 shrink-0 text-sqa-text-muted"
      aria-hidden="true"
    />
    <span>{{ t('Unavailable') }}</span>
  </span>
</template>

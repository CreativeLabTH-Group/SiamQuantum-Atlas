<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { User as UserIcon, Users } from 'lucide-vue-next'
import Badge from '@/components/ui/Badge.vue'
import CardThumbnail from '@/components/ui/CardThumbnail.vue'
import ListingCard from '@/components/ui/ListingCard.vue'
import { getTagVariant } from '@/lib/tagStyle'
import { t } from '@/composables/useLocale'
import { formatGbDate, getCoverSrc } from './helpers'
import type { TeamCardItem } from './types'

const props = withDefaults(
  defineProps<{
    team: TeamCardItem
    ownerName?: string | null
  }>(),
  { ownerName: null }
)

const link = computed(() => `/teams/${encodeURIComponent(String(props.team.id))}`)
const coverSrc = computed(() => getCoverSrc(props.team))
const seed = computed(() => props.team.slug || String(props.team.id))

const rawRole = computed(() => props.team.role?.trim() || '')
const roleLabel = computed(() => {
  const role = rawRole.value
  if (!role) return ''
  switch (role.toLowerCase()) {
    case 'owner':
      return t('Owner')
    case 'admin':
      return t('Admin')
    case 'member':
      return t('Member')
    case 'editor':
      return t('Editor')
    default:
      return role
  }
})
const roleVariant = computed(() => {
  if (!rawRole.value) return 'neutral'
  if (rawRole.value.toLowerCase() === 'owner') return 'primary'
  return getTagVariant(rawRole.value)
})

const memberCount = computed(() => {
  if (typeof props.team.member_count === 'number' && Number.isFinite(props.team.member_count)) {
    return props.team.member_count
  }
  if (Array.isArray(props.team.members)) return props.team.members.length
  return null
})

const ownerDisplayName = computed(
  () =>
    props.ownerName?.trim() ||
    props.team.owner_name?.trim() ||
    props.team.owner?.display_name ||
    props.team.owner?.organization ||
    ''
)

const footerDate = computed(() => {
  if (props.team.joined_at) return `${t('Joined')} ${formatGbDate(props.team.joined_at)}`
  if (props.team.created_at) return `${t('Created')} ${formatGbDate(props.team.created_at)}`
  return ''
})
</script>

<template>
  <div class="flex h-full flex-col gap-3">
    <RouterLink :to="link" class="group block flex-1 no-underline">
      <ListingCard>
        <template #cover>
          <CardThumbnail
            kind="team"
            :src="coverSrc"
            :alt="team.name"
            :seed="seed"
            container-class="h-32 w-full"
          />
        </template>

        <div class="flex items-start justify-between gap-2">
          <h3 class="text-[15px] leading-snug font-semibold text-white line-clamp-2 m-0">
            {{ team.name }}
          </h3>
          <Badge v-if="roleLabel" :variant="roleVariant" dot class="shrink-0 capitalize">
            {{ roleLabel }}
          </Badge>
        </div>

        <div class="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span v-if="team.slug" class="font-mono truncate">/{{ team.slug }}</span>
          <span>{{ t('ID') }} <span class="font-mono">#{{ team.id }}</span></span>
          <span v-if="team.created_at">{{ t('Created') }} {{ formatGbDate(team.created_at) }}</span>
          <span
            v-if="memberCount !== null"
            class="inline-flex items-center gap-1 tabular-nums"
          >
            <Users class="h-3.5 w-3.5 shrink-0" />
            {{ memberCount }} {{ memberCount === 1 ? t('member') : t('members') }}
          </span>
        </div>

        <template #footer>
          <span class="flex items-center gap-1.5 min-w-0">
            <UserIcon class="h-3.5 w-3.5 shrink-0 text-muted" />
            <span class="truncate">{{ ownerDisplayName || t('Team') }}</span>
          </span>
          <span v-if="footerDate" class="shrink-0 tabular-nums text-sqa-text-muted">
            {{ footerDate }}
          </span>
        </template>
      </ListingCard>
    </RouterLink>

    <div v-if="$slots.actions">
      <slot name="actions" />
    </div>
  </div>
</template>

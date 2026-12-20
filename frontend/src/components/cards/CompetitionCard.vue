<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Calendar, CheckCircle2, Users } from 'lucide-vue-next'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import CardThumbnail from '@/components/ui/CardThumbnail.vue'
import ListingCard from '@/components/ui/ListingCard.vue'
import { plainTextSummary } from '@/lib/markdownText'
import { getTagVariant } from '@/lib/tagStyle'
import { t } from '@/composables/useLocale'
import { formatGbDate, getCoverSrc, resolveOwnerId } from './helpers'
import type { CompetitionCardItem } from './types'

const props = withDefaults(
  defineProps<{
    competition: CompetitionCardItem
    ownerId?: string | null
    joining?: boolean
    showJoin?: boolean
  }>(),
  { ownerId: null, joining: false, showJoin: false }
)

const emit = defineEmits<{
  (e: 'join', competition: CompetitionCardItem): void
}>()

const resolvedOwnerId = computed(() =>
  resolveOwnerId(props.ownerId, props.competition.owner?.id, props.competition.owner_id)
)

const link = computed(() => {
  const path = `/competitions/${encodeURIComponent(props.competition.slug)}`
  return resolvedOwnerId.value ? { path, query: { owner: resolvedOwnerId.value } } : { path }
})

const hostName = computed(
  () =>
    props.competition.owner?.display_name ||
    props.competition.owner_name ||
    props.competition.owner?.organization ||
    ''
)

const summaryText = computed(
  () =>
    plainTextSummary(
      props.competition.description || props.competition.rules_text,
      160
    ) || t('Deterministic quantum competition challenge.')
)

const coverSrc = computed(() => getCoverSrc(props.competition))

const deadline = computed<{ label: string; className: string }>(() => {
  const competition = props.competition
  if (competition.status === 'closed') {
    return { label: t('Closed'), className: 'text-muted' }
  }
  if (!competition.ends_at) {
    return { label: t('Open'), className: 'text-sqa-text-secondary' }
  }
  const endMs = new Date(competition.ends_at).getTime()
  if (Number.isNaN(endMs)) {
    return { label: competition.ends_at, className: 'text-sqa-text-secondary' }
  }
  const diffMs = endMs - Date.now()
  if (diffMs <= 0) {
    return { label: t('Closed'), className: 'text-muted' }
  }
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24))
  if (diffDays <= 7) {
    return {
      label: `${diffDays}d · ${formatGbDate(competition.ends_at)}`,
      className: 'text-sqa-orange',
    }
  }
  return { label: formatGbDate(competition.ends_at), className: 'text-sqa-text-secondary' }
})

const canJoin = computed(
  () =>
    props.showJoin &&
    !props.competition.joined &&
    props.competition.status === 'active'
)

const submissionCount = computed(() => props.competition.submission_count ?? 0)
</script>

<template>
  <div class="relative h-full">
    <RouterLink :to="link" class="group block h-full no-underline">
      <ListingCard>
        <template #cover>
          <CardThumbnail
            kind="competition"
            :src="coverSrc"
            :alt="competition.title"
            :seed="competition.slug"
            container-class="h-32 w-full"
          />
        </template>

        <div class="flex items-start justify-between gap-2">
          <h2 class="text-[15px] leading-snug font-semibold text-white m-0 line-clamp-2">
            {{ competition.title }}
          </h2>
          <Badge
            v-if="competition.joined"
            :variant="getTagVariant('joined')"
            size="sm"
            class="shrink-0"
          >
            <template #icon><CheckCircle2 class="h-3.5 w-3.5" /></template>
            {{ t('Joined') }}
          </Badge>
        </div>

        <p class="text-[12.5px] leading-5 text-sqa-text-secondary line-clamp-2 mt-1.5 mb-0">
          <span v-if="hostName" class="text-sqa-text-muted">{{ hostName }} · </span>{{ summaryText }}
        </p>

        <div class="mt-3 flex flex-nowrap items-center gap-1.5 overflow-hidden">
          <Badge
            v-if="competition.task_type"
            :variant="getTagVariant(competition.task_type)"
            :tag="competition.task_type"
            size="sm"
            class="font-mono shrink-0"
          >
            {{ competition.task_type }}
          </Badge>
          <Badge
            v-if="competition.metric_name"
            :variant="getTagVariant(competition.metric_name)"
            :tag="competition.metric_name"
            size="sm"
            class="font-mono truncate"
          >
            {{ competition.metric_name }} ({{ competition.metric_direction }})
          </Badge>
        </div>

        <template #footer>
          <div class="flex flex-nowrap items-center gap-2.5 min-w-0 text-sqa-text-secondary">
            <span class="inline-flex items-center gap-1 font-mono truncate" :class="deadline.className">
              <Calendar class="w-3.5 h-3.5 shrink-0" />
              <span class="truncate">{{ deadline.label }}</span>
            </span>

            <span
              v-if="typeof competition.participant_count === 'number'"
              class="inline-flex items-center gap-1 tabular-nums shrink-0"
            >
              <Users class="w-3.5 h-3.5 text-white" />
              {{ competition.participant_count }}
            </span>
          </div>

          <span class="font-mono text-xs text-sqa-text-muted tabular-nums shrink-0">
            {{ submissionCount }} {{ t('subs') }}
          </span>
        </template>
      </ListingCard>
    </RouterLink>

    <Button
      v-if="canJoin"
      variant="primary"
      size="sm"
      class="absolute right-3 top-3 z-10"
      :disabled="joining"
      @click="emit('join', competition)"
    >
      {{ joining ? t('Joining...') : t('Join') }}
    </Button>
  </div>
</template>

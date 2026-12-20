<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ResearcherProfileResponse } from '@/api/queries'
import {
  CompetitionCard,
  CourseCard,
  DatasetCard,
  ModelCard,
  NotebookCard,
  TeamCard,
} from '@/components/cards'
import EmptyState from '@/components/ui/EmptyState.vue'
import SegmentedToggle from '@/components/ui/SegmentedToggle.vue'
import { t } from '@/composables/useLocale'

const props = withDefaults(
  defineProps<{
    profile: ResearcherProfileResponse
    showOverview?: boolean
    activeTab?: TabKey
    hideTabs?: boolean
  }>(),
  { showOverview: false, activeTab: undefined, hideTabs: false }
)

type TabKey = 'overview' | 'datasets' | 'models' | 'notebooks' | 'courses' | 'competitions' | 'teams'

const owner = computed(() => ({
  id: props.profile.id ?? props.profile.researcher.id,
  handle: props.profile.handle ?? props.profile.researcher.handle ?? null,
}))

const profileOwnerName = computed(
  () => props.profile.display_name ?? props.profile.researcher.display_name ?? ''
)

const counts = computed(() => ({
  datasets: props.profile.counts?.datasets ?? props.profile.datasets.length,
  models: props.profile.counts?.models ?? props.profile.models?.length ?? 0,
  notebooks: props.profile.counts?.notebooks ?? props.profile.notebooks?.length ?? 0,
  courses: props.profile.counts?.courses ?? props.profile.courses?.length ?? 0,
  competitions: props.profile.counts?.competitions ?? props.profile.competitions?.length ?? 0,
  teams: props.profile.counts?.teams ?? props.profile.teams?.length ?? 0,
}))

const tabs = computed(() => {
  const list = [
    { value: 'datasets', label: `${t('Datasets')} (${counts.value.datasets})` },
    { value: 'models', label: `${t('Models')} (${counts.value.models})` },
    { value: 'notebooks', label: `${t('Notebooks')} (${counts.value.notebooks})` },
    { value: 'courses', label: `${t('Courses')} (${counts.value.courses})` },
    { value: 'competitions', label: `${t('Competitions')} (${counts.value.competitions})` },
    { value: 'teams', label: `${t('Teams')} (${counts.value.teams})` },
  ]
  return props.showOverview ? [{ value: 'overview', label: t('Overview') }, ...list] : list
})

const internalActive = ref<TabKey>(props.showOverview ? 'overview' : 'datasets')
const active = computed(() => props.activeTab ?? internalActive.value)

const emptyTitle = computed<Record<TabKey, string>>(() => ({
  overview: '',
  datasets: t('No datasets yet.'),
  models: t('No models yet.'),
  notebooks: t('No notebooks yet.'),
  courses: t('No courses yet.'),
  competitions: t('No competitions yet.'),
  teams: t('No teams yet.'),
}))

const grid = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8'
</script>

<template>
  <section class="space-y-4">
    <div v-if="!hideTabs" class="overflow-x-auto">
      <SegmentedToggle
        :model-value="active"
        :options="tabs"
        :aria-label="t('Your work')"
        class="w-max"
        @update:model-value="internalActive = $event as TabKey"
      />
    </div>

    <slot v-if="active === 'overview'" name="overview" />

    <template v-else>
      <EmptyState v-if="counts[active] === 0" :title="emptyTitle[active]" />

      <div v-else-if="active === 'datasets'" :class="grid">
        <DatasetCard
          v-for="d in profile.datasets"
          :key="d.id"
          :dataset="d"
          :owner-id="owner.id"
          :owner-name="profileOwnerName"
        />
      </div>

      <div v-else-if="active === 'models'" :class="grid">
        <ModelCard
          v-for="m in profile.models ?? []"
          :key="m.id"
          :model="m"
          :owner-id="owner.id"
          :owner-name="profileOwnerName"
        />
      </div>

      <div v-else-if="active === 'notebooks'" :class="grid">
        <NotebookCard
          v-for="n in profile.notebooks ?? []"
          :key="n.id"
          :notebook="n"
          :owner-id="owner.id"
          :owner-name="profileOwnerName"
        />
      </div>

      <div v-else-if="active === 'courses'" :class="grid">
        <CourseCard
          v-for="c in profile.courses ?? []"
          :key="c.id"
          :course="c"
          :owner-id="owner.id"
          :owner-name="profileOwnerName"
          :progress="null"
        />
      </div>

      <div v-else-if="active === 'competitions'" :class="grid">
        <CompetitionCard
          v-for="c in profile.competitions ?? []"
          :key="c.id"
          :competition="c"
          :show-join="false"
        />
      </div>

      <div v-else-if="active === 'teams'" :class="grid">
        <TeamCard
          v-for="tm in profile.teams ?? []"
          :key="tm.id"
          :team="tm"
        />
      </div>
    </template>
  </section>
</template>

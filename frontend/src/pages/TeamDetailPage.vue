<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import {
  Check,
  LogOut,
  Pencil,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-vue-next'
import {
  useDeleteTeamMutation,
  useInviteTeamMemberMutation,
  useLeaveTeamMutation,
  useRespondTeamInviteMutation,
  useTeamDetailQuery,
  useUpdateTeamMutation,
} from '@/api/queries'
import DiscussionPanel from '@/components/DiscussionPanel.vue'
import {
  Alert,
  Badge,
  Button,
  DetailPageLayout,
  DetailSection,
  EmptyState,
  EntityLink,
  PageShell,
  RelatedList,
  Skeleton,
} from '@/components/ui'
import { t } from '@/composables/useLocale'
import { formatDate, formatNumber } from '@/lib/format'
import { getTagVariant } from '@/lib/tagStyle'

const route = useRoute()
const router = useRouter()
const teamId = computed(() => String(route.params.id ?? '').trim())

const { data: team, isPending, error } = useTeamDetailQuery(teamId)

const inviteMutation = useInviteTeamMemberMutation()
const respondMutation = useRespondTeamInviteMutation()
const leaveMutation = useLeaveTeamMutation()
const updateTeamMutation = useUpdateTeamMutation()
const deleteTeamMutation = useDeleteTeamMutation()

const activeTab = ref('overview')
const membersCollapsed = ref(false)
const submissionsCollapsed = ref(false)
const overviewCollapsed = ref(false)

const inviteIdentifier = ref('')
const inviteError = ref('')
const inviteSuccess = ref('')

const editingName = ref(false)
const renameDraft = ref('')
const renameError = ref('')

const confirmDelete = ref(false)
const actionError = ref('')

const isCaptain = computed(() => team.value?.my_role === 'owner')
const isPendingInvite = computed(() => team.value?.my_status === 'pending')
const isAcceptedMember = computed(() => team.value?.my_status === 'accepted')

const tabs = computed(() => [
  { id: 'overview', label: t('Overview') },
  { id: 'discussion', label: t('Discussion') },
])

const participatedItems = computed(() => {
  if (!team.value) return []
  const seen = new Set<number>()
  const merged = [...(team.value.competitions ?? []), ...(team.value.benchmarks ?? [])]
  return merged.filter((item) => {
    if (seen.has(item.id)) return false
    seen.add(item.id)
    return true
  })
})

const metaLine = computed(() => {
  if (!team.value) return undefined
  const memberCount = team.value.members.length
  const memberLabel = `${memberCount} ${memberCount === 1 ? t('member') : t('members')}`
  return `${t('Created')} ${formatDate(team.value.created_at)} · ${memberLabel}`
})

function formatScore(score: number | null): string {
  if (score === null || Number.isNaN(score)) return '—'
  return Number.isInteger(score)
    ? formatNumber(score)
    : formatNumber(score, { minimumFractionDigits: 4, maximumFractionDigits: 4 })
}

function onAvatarError(event: Event) {
  const img = event.target as HTMLImageElement | null
  if (img && !img.src.endsWith('/default-avatar.svg')) {
    img.src = '/default-avatar.svg'
  }
}

async function handleInvite() {
  if (!team.value) return
  inviteError.value = ''
  inviteSuccess.value = ''
  const identifier = inviteIdentifier.value.trim()
  if (!identifier) {
    inviteError.value = t('Enter an email, display name, or user ID.')
    return
  }
  try {
    await inviteMutation.mutateAsync({ teamId: team.value.id, identifier })
    inviteIdentifier.value = ''
    inviteSuccess.value = t('Invitation sent.')
  } catch (err) {
    inviteError.value = err instanceof Error ? err.message : t('Failed to send invitation.')
  }
}

async function handleRespond(action: 'accept' | 'decline') {
  if (!team.value) return
  actionError.value = ''
  try {
    await respondMutation.mutateAsync({ teamId: team.value.id, action })
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : t('Failed to respond to invitation.')
  }
}

async function handleLeave() {
  if (!team.value) return
  actionError.value = ''
  try {
    await leaveMutation.mutateAsync(team.value.id)
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : t('Failed to leave team.')
  }
}

function startRename() {
  if (!team.value) return
  renameDraft.value = team.value.name
  renameError.value = ''
  editingName.value = true
}

function cancelRename() {
  editingName.value = false
  renameDraft.value = ''
  renameError.value = ''
}

async function handleRename() {
  if (!team.value) return
  renameError.value = ''
  const trimmed = renameDraft.value.trim()
  if (trimmed.length < 2 || trimmed.length > 120) {
    renameError.value = t('Team name must be 2–120 characters.')
    return
  }
  if (trimmed === team.value.name) {
    cancelRename()
    return
  }
  try {
    await updateTeamMutation.mutateAsync({ teamId: team.value.id, name: trimmed })
    cancelRename()
  } catch (err) {
    renameError.value = err instanceof Error ? err.message : t('Failed to rename team.')
  }
}

async function handleDelete() {
  if (!team.value) return
  actionError.value = ''
  try {
    await deleteTeamMutation.mutateAsync(team.value.id)
    await router.push('/teams')
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : t('Failed to delete team.')
  }
}
</script>

<template>
  <PageShell v-if="isPending" class="py-8 space-y-6">
    <Skeleton class="h-4 w-28" />
    <Skeleton class="h-9 w-72" />
    <Skeleton class="h-4 w-96" />
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-4">
      <div class="lg:col-span-8 space-y-4">
        <Skeleton class="h-48 w-full rounded-2xl" />
        <Skeleton class="h-56 w-full rounded-2xl" />
      </div>
      <div class="lg:col-span-4 space-y-4">
        <Skeleton class="h-48 w-full rounded-2xl" />
      </div>
    </div>
  </PageShell>

  <PageShell v-else-if="error || !team" class="py-8 space-y-4">
    <Alert variant="danger" :title="t('Unable to load team')">
      {{ error?.message || t('Team not found.') }}
    </Alert>
    <div>
      <RouterLink to="/teams" class="no-underline">
        <Button variant="secondary" size="sm" class="rounded-full min-h-10">
          {{ t('Back to Teams') }}
        </Button>
      </RouterLink>
    </div>
  </PageShell>

  <DetailPageLayout
    v-else
    back-to="/teams"
    :back-label="t('Back to Teams')"
    :title="team.name"
    :description="team.description || undefined"
    :meta-line="metaLine"
    :tabs="tabs"
    :active-tab="activeTab"
    @update:active-tab="(tab: string) => (activeTab = tab)"
  >
    <template #actions>
      <div v-if="isPendingInvite" class="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          size="sm"
          class="rounded-full min-h-10"
          :disabled="respondMutation.isPending.value"
          @click="handleRespond('accept')"
        >
          <Check class="w-3.5 h-3.5" />
          {{ t('Accept Invite') }}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          class="rounded-full min-h-10"
          :disabled="respondMutation.isPending.value"
          @click="handleRespond('decline')"
        >
          <X class="w-3.5 h-3.5" />
          {{ t('Decline') }}
        </Button>
      </div>

      <div v-else-if="isCaptain" class="flex flex-wrap items-center gap-2">
        <template v-if="confirmDelete">
          <span class="text-xs text-muted">{{ t('Delete this team?') }}</span>
          <Button
            variant="danger"
            size="sm"
            class="rounded-full min-h-10"
            :disabled="deleteTeamMutation.isPending.value"
            @click="handleDelete"
          >
            <Trash2 class="w-3.5 h-3.5" />
            {{ deleteTeamMutation.isPending.value ? t('Deleting...') : t('Confirm Delete') }}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            class="rounded-full min-h-10"
            :disabled="deleteTeamMutation.isPending.value"
            @click="confirmDelete = false"
          >
            {{ t('Cancel') }}
          </Button>
        </template>
        <template v-else>
          <Button
            variant="secondary"
            size="sm"
            class="rounded-full min-h-10"
            @click="startRename"
          >
            <Pencil class="w-3.5 h-3.5" />
            {{ t('Rename') }}
          </Button>
          <Button
            variant="danger"
            size="sm"
            class="rounded-full min-h-10"
            @click="confirmDelete = true"
          >
            <Trash2 class="w-3.5 h-3.5" />
            {{ t('Delete Team') }}
          </Button>
        </template>
      </div>

      <Button
        v-else-if="isAcceptedMember"
        variant="secondary"
        size="sm"
        class="rounded-full min-h-10"
        :disabled="leaveMutation.isPending.value"
        @click="handleLeave"
      >
        <LogOut class="w-3.5 h-3.5" />
        {{ leaveMutation.isPending.value ? t('Leaving...') : t('Leave Team') }}
      </Button>
    </template>

    <div v-if="actionError || editingName" class="space-y-4 mb-6">
      <Alert v-if="actionError" variant="danger" :title="t('Action failed')">
        {{ actionError }}
      </Alert>

      <div v-if="editingName && isCaptain" class="pb-4 border-b border-subtle space-y-3">
        <form class="flex flex-wrap items-center gap-2" @submit.prevent="handleRename">
          <input
            v-model="renameDraft"
            type="text"
            maxlength="120"
            :placeholder="t('Team name')"
            class="h-10 w-full min-w-0 flex-1 basis-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none sm:basis-auto sm:min-w-[200px]"
          />
          <Button
            type="submit"
            variant="primary"
            size="sm"
            class="rounded-full min-h-10"
            :disabled="updateTeamMutation.isPending.value"
          >
            <Check class="w-3.5 h-3.5" />
            {{ updateTeamMutation.isPending.value ? t('Saving...') : t('Save') }}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="rounded-full min-h-10"
            :disabled="updateTeamMutation.isPending.value"
            @click="cancelRename"
          >
            {{ t('Cancel') }}
          </Button>
        </form>
        <Alert v-if="renameError" variant="danger" :title="t('Rename failed')">
          {{ renameError }}
        </Alert>
      </div>
    </div>

    <template v-if="activeTab === 'overview'">
      <DetailSection
        id="members"
        :title="t('Members')"
        :first="true"
        :collapsed="membersCollapsed"
        @toggle="membersCollapsed = !membersCollapsed"
      >
        <div v-if="isCaptain" class="mb-5 pb-5 border-b border-subtle space-y-3">
          <form class="flex flex-wrap items-center gap-2" @submit.prevent="handleInvite">
            <input
              v-model="inviteIdentifier"
              type="text"
              :placeholder="t('Invite by email, handle, display name, or user ID...')"
              class="h-10 w-full min-w-0 flex-1 basis-full rounded-sm border border-subtle bg-page px-3 text-base md:text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none sm:basis-auto sm:min-w-[220px]"
            />
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              class="rounded-full min-h-10"
              :disabled="inviteMutation.isPending.value"
            >
              <UserPlus class="w-3.5 h-3.5" />
              {{ inviteMutation.isPending.value ? t('Inviting...') : t('Invite Member') }}
            </Button>
          </form>
          <Alert v-if="inviteError" variant="danger" :title="t('Invite failed')">
            {{ inviteError }}
          </Alert>
          <Alert v-if="inviteSuccess" variant="success" :title="t('Invite sent')">
            {{ inviteSuccess }}
          </Alert>

          <div v-if="team.pending_invites?.length" class="pt-2 space-y-2">
            <div class="text-xs font-medium text-muted">{{ t('Pending Invites') }}</div>
            <ul class="list-none m-0 p-0 divide-y divide-subtle">
              <li
                v-for="inv in team.pending_invites"
                :key="inv.user_id"
                class="flex items-center justify-between gap-3 py-2 text-sm"
              >
                <div class="min-w-0">
                  <span class="text-primary font-medium truncate">
                    {{ inv.display_name || inv.handle || inv.user_id }}
                  </span>
                  <span v-if="inv.handle" class="ml-2 text-xs text-muted font-mono">
                    @{{ inv.handle }}
                  </span>
                </div>
                <Badge variant="warning" size="sm">{{ t('Pending') }}</Badge>
              </li>
            </ul>
          </div>
        </div>

        <EmptyState
          v-if="team.members.length === 0"
          :icon="Users"
          :title="t('No members yet')"
          :description="t('Accepted team members will appear here.')"
        />
        <ul
          v-else
          class="list-none m-0 p-0 divide-y divide-subtle"
        >
          <li
            v-for="member in team.members"
            :key="member.user_id"
            class="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
          >
            <div class="flex items-center gap-3 min-w-0">
              <img
                :src="member.avatar || '/default-avatar.svg'"
                :alt="member.display_name || member.user_id"
                class="w-8 h-8 rounded-full object-cover shrink-0 bg-surface"
                @error="onAvatarError"
              />
              <div class="min-w-0">
                <EntityLink
                  kind="researcher"
                  :entity="{
                    id: member.user_id,
                    handle: member.handle,
                    display_name: member.display_name || member.user_id,
                  }"
                  :show-icon="false"
                />
                <div class="text-xs text-muted">
                  {{ t('Joined') }} {{ formatDate(member.joined_at) }}
                </div>
              </div>
            </div>
            <Badge
              :variant="getTagVariant(member.role)"
              :tag="member.role"
              size="sm"
              class="shrink-0 capitalize"
            >
              {{ member.role }}
            </Badge>
          </li>
        </ul>
      </DetailSection>

      <DetailSection
        id="submissions"
        :title="t('Submissions')"
        :collapsed="submissionsCollapsed"
        @toggle="submissionsCollapsed = !submissionsCollapsed"
      >
        <EmptyState
          v-if="team.submissions.length === 0"
          :title="t('No submissions yet')"
          :description="t('Benchmark and competition submissions by this team will appear here.')"
        />
        <div v-else class="relative">
          <div class="overflow-x-auto">
            <table class="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr class="border-b border-subtle text-xs text-muted">
                  <th class="py-2.5 pr-4 font-medium">{{ t('Benchmark') }}</th>
                  <th class="py-2.5 pr-4 font-medium">{{ t('Submitter') }}</th>
                  <th class="py-2.5 pr-4 font-medium text-right">{{ t('Score') }}</th>
                  <th class="py-2.5 pr-4 font-medium">{{ t('Status') }}</th>
                  <th class="py-2.5 font-medium text-right">{{ t('Submitted') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-subtle">
                <tr v-for="sub in team.submissions" :key="sub.id">
                  <td class="py-3 pr-4 max-w-[260px]">
                    <EntityLink kind="benchmark" :entity="sub.benchmark" />
                  </td>
                  <td class="py-3 pr-4 max-w-[180px]">
                    <EntityLink
                      kind="researcher"
                      :entity="{
                        id: sub.submitter.id,
                        display_name: sub.submitter.display_name,
                      }"
                      :show-icon="false"
                    />
                  </td>
                  <td class="py-3 pr-4 text-right font-mono text-primary whitespace-nowrap">
                    {{ formatScore(sub.score) }}
                  </td>
                  <td class="py-3 pr-4 whitespace-nowrap">
                    <Badge
                      :variant="getTagVariant(sub.status)"
                      :tag="sub.status"
                      size="sm"
                    >
                      {{ sub.status }}
                    </Badge>
                  </td>
                  <td class="py-3 text-right text-xs text-muted whitespace-nowrap">
                    {{ formatDate(sub.created_at) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div
            aria-hidden="true"
            class="pointer-events-none absolute inset-y-0 right-0 w-8 rounded-r-lg bg-gradient-to-l from-page to-transparent lg:hidden"
          />
        </div>
      </DetailSection>
    </template>

    <template v-else-if="activeTab === 'discussion'">
      <div id="discussions" class="scroll-mt-20">
        <DiscussionPanel target-type="team" :target-id="team.id" />
      </div>
    </template>

    <template #sidebar>
      <RelatedList
        id="participated"
        :title="t('Competitions & Benchmarks')"
        kind="benchmark"
        :items="participatedItems"
        :count="participatedItems.length"
        :first="true"
        :empty-text="t('No competitions or benchmarks participated yet.')"
      />

      <DetailSection
        id="overview"
        :title="t('Team Details')"
        :collapsed="overviewCollapsed"
        @toggle="overviewCollapsed = !overviewCollapsed"
      >
        <dl class="m-0 divide-y divide-subtle text-sm">
          <div class="flex items-center justify-between gap-3 py-2.5 first:pt-0">
            <dt class="shrink-0 text-muted">{{ t('Slug') }}</dt>
            <dd class="m-0 min-w-0 truncate font-mono text-xs text-secondary">{{ team.slug }}</dd>
          </div>
          <div class="flex items-center justify-between gap-3 py-2.5">
            <dt class="text-muted">{{ t('Created') }}</dt>
            <dd class="m-0 text-primary">{{ formatDate(team.created_at) }}</dd>
          </div>
          <div class="flex items-center justify-between gap-3 py-2.5">
            <dt class="text-muted">{{ t('Members') }}</dt>
            <dd class="m-0 text-primary">{{ team.members.length }}</dd>
          </div>
          <div class="flex items-center justify-between gap-3 py-2.5 last:pb-0">
            <dt class="text-muted">{{ t('Submissions') }}</dt>
            <dd class="m-0 text-primary">{{ team.submissions.length }}</dd>
          </div>
        </dl>
      </DetailSection>
    </template>
  </DetailPageLayout>
</template>

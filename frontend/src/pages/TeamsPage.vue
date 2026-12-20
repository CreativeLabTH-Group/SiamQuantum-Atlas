<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import { UserPlus, Plus, Check, X, LogIn, LogOut, Pencil, Trash2 } from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useMyTeamsQuery,
  useCreateTeamMutation,
  useRespondTeamInviteMutation,
  useLeaveTeamMutation,
  type TeamMembership,
} from '@/api/queries'
import { TeamCard } from '@/components/cards'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeroBanner from '@/components/ui/PageHeroBanner.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { t } from '@/composables/useLocale'

const router = useRouter()
const { data: authUser, isPending: isAuthPending } = useAuthUserQuery()
const isSignedIn = computed(() => Boolean(authUser.value))

const {
  data: teams,
  isPending: isTeamsPending,
  isError: isTeamsError,
  error: teamsError,
  refetch: refetchTeams,
} = useMyTeamsQuery(isSignedIn)

const queryClient = useQueryClient()
const createTeamMutation = useCreateTeamMutation()
const respondMutation = useRespondTeamInviteMutation()
const leaveTeamMutation = useLeaveTeamMutation()

interface TeamMember {
  id: string
  display_name?: string | null
  role: string
}

function getTeamMembers(team: TeamMembership): TeamMember[] {
  const maybeMembers = (team as TeamMembership & { members?: TeamMember[] }).members
  return Array.isArray(maybeMembers) ? maybeMembers : []
}

const acceptedTeams = computed<TeamMembership[]>(() =>
  (teams.value ?? []).filter((item) => item.status === 'accepted')
)
const pendingInvites = computed<TeamMembership[]>(() =>
  (teams.value ?? []).filter((item) => item.status === 'invited')
)

const teamName = ref('')
const createTeamInputRef = ref<HTMLInputElement | null>(null)
const createError = ref('')
const createSuccess = ref('')

function scrollToCreateTeam() {
  createTeamInputRef.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  createTeamInputRef.value?.focus()
}

async function handleCreateTeam() {
  createError.value = ''
  createSuccess.value = ''
  const trimmed = teamName.value.trim()
  if (trimmed.length < 2 || trimmed.length > 120) {
    createError.value = t('Team name must be 2–120 characters.')
    return
  }

  try {
    const created = await createTeamMutation.mutateAsync(trimmed)
    teamName.value = ''
    createSuccess.value = t(`Team "${created?.name ?? trimmed}" created.`)
  } catch (err) {
    createError.value = err instanceof Error ? err.message : t('Failed to create team.')
  }
}

const respondingTeamId = ref<number | null>(null)
const respondError = ref('')

async function handleRespond(teamId: number, action: 'accept' | 'decline') {
  respondError.value = ''
  respondingTeamId.value = teamId
  try {
    await respondMutation.mutateAsync({ teamId, action })
  } catch (err) {
    respondError.value = err instanceof Error ? err.message : t('Failed to respond to invite.')
  } finally {
    respondingTeamId.value = null
  }
}

const inviteUserIds = reactive<Record<number, string>>({})
const inviteFeedback = reactive<Record<number, { variant: 'success' | 'danger'; message: string } | undefined>>({})
const invitingTeamId = ref<number | null>(null)

async function handleInvite(teamId: number) {
  const identifier = (inviteUserIds[teamId] ?? '').trim()
  if (!identifier) {
    inviteFeedback[teamId] = {
      variant: 'danger',
      message: t('Enter an email address, display name, or user ID to invite.'),
    }
    return
  }

  inviteFeedback[teamId] = undefined
  invitingTeamId.value = teamId
  try {
    const res = await fetch(`/api/teams/${teamId}/invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, user_id: identifier }),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Failed to invite member.'))
    }
    inviteUserIds[teamId] = ''
    inviteFeedback[teamId] = {
      variant: 'success',
      message: t(`Invitation sent to ${identifier}.`),
    }
  } catch (err) {
    inviteFeedback[teamId] = {
      variant: 'danger',
      message: err instanceof Error ? err.message : t('Failed to invite member.'),
    }
  } finally {
    invitingTeamId.value = null
  }
}

function isTeamOwner(team: TeamMembership): boolean {
  return Boolean((authUser.value?.id && team.owner_id === authUser.value.id) || team.role === 'owner')
}

const editingTeamId = ref<number | null>(null)
const renameDraft = ref('')
const renamingTeamId = ref<number | null>(null)
const confirmDeleteTeamId = ref<number | null>(null)
const deletingTeamId = ref<number | null>(null)
const teamActionError = reactive<Record<number, string | undefined>>({})

function startRename(team: TeamMembership) {
  if (!isTeamOwner(team)) return
  confirmDeleteTeamId.value = null
  teamActionError[team.id] = undefined
  editingTeamId.value = team.id
  renameDraft.value = team.name
}

function cancelRename() {
  editingTeamId.value = null
  renameDraft.value = ''
}

async function handleRenameTeam(team: TeamMembership) {
  if (!isTeamOwner(team)) return
  const trimmed = renameDraft.value.trim()
  if (trimmed.length < 2 || trimmed.length > 120) {
    teamActionError[team.id] = t('Team name must be 2–120 characters.')
    return
  }
  if (trimmed === team.name) {
    cancelRename()
    return
  }

  teamActionError[team.id] = undefined
  renamingTeamId.value = team.id
  try {
    const res = await fetch(`/api/teams/${team.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: trimmed }),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Failed to rename team.'))
    }
    await queryClient.invalidateQueries({ queryKey: ['teams'] })
    cancelRename()
  } catch (err) {
    teamActionError[team.id] = err instanceof Error ? err.message : t('Failed to rename team.')
  } finally {
    renamingTeamId.value = null
  }
}

async function handleDeleteTeam(team: TeamMembership) {
  if (!isTeamOwner(team)) return
  teamActionError[team.id] = undefined
  deletingTeamId.value = team.id
  try {
    const res = await fetch(`/api/teams/${team.id}`, {
      method: 'DELETE',
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Failed to delete team.'))
    }
    confirmDeleteTeamId.value = null
    await queryClient.invalidateQueries({ queryKey: ['teams'] })
  } catch (err) {
    teamActionError[team.id] = err instanceof Error ? err.message : t('Failed to delete team.')
  } finally {
    deletingTeamId.value = null
  }
}

const leavingTeamId = ref<number | null>(null)
const leaveError = ref('')

async function handleLeaveTeam(teamId: number) {
  leaveError.value = ''
  leavingTeamId.value = teamId
  try {
    await leaveTeamMutation.mutateAsync(teamId)
  } catch (err) {
    leaveError.value = err instanceof Error ? err.message : t('Failed to leave team.')
  } finally {
    leavingTeamId.value = null
  }
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function getTeamOwnerName(team: TeamMembership): string | null {
  if (authUser.value && team.owner_id === authUser.value.id) {
    return authUser.value.display_name || authUser.value.handle || null
  }
  return null
}
</script>

<template>
  <PageShell>
    <PageHeroBanner
      :title="t('Teams')"
      :description="t('Collaborate on benchmark submissions, manage memberships, and respond to team invitations')"
      image="/covers/courses.jpg"
      :image-alt="t('Teams')"
    >
      <template v-if="authUser" #actions>
        <Button
          variant="primary"
          size="md"
          class="rounded-full"
          @click="scrollToCreateTeam"
        >
          <Plus class="w-4 h-4" />
          {{ t('Create Team') }}
        </Button>
        <Button
          variant="secondary"
          size="md"
          class="rounded-full"
          @click="router.push(authUser.handle ? `/u/${encodeURIComponent(authUser.handle)}?tab=teams` : '/profile')"
        >
          {{ t('Your Work') }}
        </Button>
      </template>
    </PageHeroBanner>

    <div class="space-y-6">
      <div v-if="isAuthPending" class="space-y-4">
        <Skeleton variant="card" />
        <Skeleton variant="card" />
      </div>

      <Card v-else-if="!authUser" :title="t('Sign in to manage teams')">
        <Alert variant="info" :title="t('Authentication required')">
          {{ t('Sign in to create teams, invite collaborators by email, display name, or user ID, and respond to pending team invitations.') }}
        </Alert>
        <div>
          <RouterLink
            to="/login?redirect=/teams"
            class="inline-flex h-9 items-center gap-2 rounded-full bg-accent px-4 text-sm font-medium text-white no-underline transition-colors hover:bg-accent-hover"
          >
            <LogIn class="h-4 w-4" />
            {{ t('Sign in') }}
          </RouterLink>
        </div>
      </Card>

      <template v-else>
        <Card :title="t('Create a Team')" :subtitle="t('Start a new team and invite collaborators by email, display name, or user ID')">
          <form class="flex flex-col gap-3 sm:flex-row sm:items-center" @submit.prevent="handleCreateTeam">
            <input
              ref="createTeamInputRef"
              v-model="teamName"
              type="text"
              maxlength="120"
              :placeholder="t('Enter team name (2–120 characters)...')"
              class="h-10 flex-1 rounded-sm border border-subtle bg-page px-3.5 text-sm text-primary placeholder:text-muted transition-colors focus:border-accent focus:bg-surface-elevated focus:outline-none"
            />
            <Button
              type="submit"
              variant="primary"
              :disabled="createTeamMutation.isPending.value"
            >
              <Plus class="h-4 w-4" />
              {{ createTeamMutation.isPending.value ? t('Creating...') : t('Create Team') }}
            </Button>
          </form>

          <Alert v-if="createError" variant="danger" :title="t('Unable to create team')">
            {{ createError }}
          </Alert>
          <Alert v-if="createSuccess" variant="success" :title="t('Team created')">
            {{ createSuccess }}
          </Alert>
        </Card>

        <Alert v-if="isTeamsError" variant="danger" :title="t('Failed to load teams')">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <span>{{ teamsError instanceof Error ? teamsError.message : t('Unknown error') }}</span>
            <Button variant="secondary" size="sm" @click="() => refetchTeams()">{{ t('Retry') }}</Button>
          </div>
        </Alert>

        <div v-if="isTeamsPending" class="space-y-4">
          <Skeleton variant="card" />
          <Skeleton variant="card" />
        </div>

        <template v-else>
          <Card>
            <template #header>
              <h2 class="text-[16px] font-medium leading-[1.4] text-primary m-0 flex items-baseline gap-2">
                <span>{{ t('Pending Invites') }}</span>
                <span class="text-[14px] font-normal text-sqa-text-muted tabular-nums">
                  · {{ pendingInvites.length }}
                </span>
              </h2>
              <p class="mt-1 text-xs text-secondary m-0">
                {{ t('Awaiting your response') }}
              </p>
            </template>
            <Alert v-if="respondError" variant="danger" :title="t('Invite response failed')">
              {{ respondError }}
            </Alert>

            <EmptyState
              v-if="pendingInvites.length === 0"
              :title="t('No pending team invitations.')"
            />

            <div v-else class="divide-y divide-subtle">
              <div
                v-for="invite in pendingInvites"
                :key="invite.id"
                class="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div class="space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <RouterLink
                      :to="`/teams/${invite.id}`"
                      class="text-sm font-semibold text-primary no-underline hover:text-accent hover:underline"
                    >
                      {{ invite.name }}
                    </RouterLink>
                    <Badge variant="warning" dot>{{ t('Invited') }}</Badge>
                  </div>
                  <div class="flex flex-wrap gap-x-3 text-xs text-muted">
                    <span class="font-mono">/{{ invite.slug }}</span>
                    <span>{{ t('Invited') }} {{ formatDate(invite.created_at) }}</span>
                  </div>
                </div>

                <div class="flex items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    :disabled="respondingTeamId === invite.id"
                    @click="handleRespond(invite.id, 'accept')"
                  >
                    <Check class="w-4 h-4" />
                    {{ t('Accept') }}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    :disabled="respondingTeamId === invite.id"
                    @click="handleRespond(invite.id, 'decline')"
                  >
                    <X class="w-4 h-4" />
                    {{ t('Decline') }}
                  </Button>
                </div>
              </div>
            </div>
          </Card>

          <Card>
            <template #header>
              <h2 class="text-[16px] font-medium leading-[1.4] text-primary m-0 flex items-baseline gap-2">
                <span>{{ t('My Teams') }}</span>
                <span class="text-[14px] font-normal text-sqa-text-muted tabular-nums">
                  · {{ acceptedTeams.length }}
                </span>
              </h2>
              <p class="mt-1 text-xs text-secondary m-0">
                {{ t('Active memberships') }}
              </p>
            </template>
            <Alert v-if="leaveError" variant="danger" :title="t('Unable to leave team')">
              {{ leaveError }}
            </Alert>

            <EmptyState
              v-if="acceptedTeams.length === 0"
              :title="t('No teams yet')"
              :description="t('You are not a member of any team yet. Create one above to get started.')"
            />

            <div v-else class="space-y-6">
              <div v-for="team in acceptedTeams" :key="team.id" class="space-y-3">
                <TeamCard :team="team" :owner-name="getTeamOwnerName(team)">
                  <template #actions>
                    <div class="space-y-3">
                      <form
                        v-if="editingTeamId === team.id && isTeamOwner(team)"
                        class="flex flex-wrap items-center gap-2"
                        @submit.prevent="handleRenameTeam(team)"
                      >
                        <input
                          v-model="renameDraft"
                          type="text"
                          maxlength="120"
                          :placeholder="t('Team name (2–120 characters)...')"
                          class="h-8 flex-1 min-w-[180px] rounded-sm border border-subtle bg-page px-2.5 text-sm text-primary placeholder:text-muted transition-colors focus:border-accent focus:bg-surface-card focus:outline-none"
                        />
                        <Button
                          type="submit"
                          variant="primary"
                          size="sm"
                          :disabled="renamingTeamId === team.id"
                        >
                          <Check class="w-3.5 h-3.5" />
                          {{ renamingTeamId === team.id ? t('Saving...') : t('Save') }}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          :disabled="renamingTeamId === team.id"
                          @click="cancelRename"
                        >
                          <X class="w-3.5 h-3.5" />
                          {{ t('Cancel') }}
                        </Button>
                      </form>

                      <div v-else class="flex flex-wrap items-center gap-2">
                        <template v-if="isTeamOwner(team)">
                          <template v-if="confirmDeleteTeamId === team.id">
                            <span class="text-xs text-muted">{{ t('Delete this team?') }}</span>
                            <Button
                              variant="danger"
                              size="sm"
                              :disabled="deletingTeamId === team.id"
                              @click="handleDeleteTeam(team)"
                            >
                              <Trash2 class="w-3.5 h-3.5" />
                              {{ deletingTeamId === team.id ? t('Deleting...') : t('Confirm Delete') }}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              :disabled="deletingTeamId === team.id"
                              @click="confirmDeleteTeamId = null"
                            >
                              {{ t('Cancel') }}
                            </Button>
                          </template>
                          <template v-else>
                            <Button
                              variant="secondary"
                              size="sm"
                              :disabled="editingTeamId === team.id"
                              @click="startRename(team)"
                            >
                              <Pencil class="w-3.5 h-3.5" />
                              {{ t('Rename') }}
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              @click="confirmDeleteTeamId = team.id"
                            >
                              <Trash2 class="w-3.5 h-3.5" />
                              {{ t('Delete Team') }}
                            </Button>
                          </template>
                        </template>

                        <Button
                          v-else
                          variant="secondary"
                          size="sm"
                          :disabled="leavingTeamId === team.id"
                          @click="handleLeaveTeam(team.id)"
                        >
                          <LogOut class="w-4 h-4" />
                          {{ leavingTeamId === team.id ? t('Leaving...') : t('Leave Team') }}
                        </Button>
                      </div>

                      <Alert v-if="teamActionError[team.id]" variant="danger">
                        {{ teamActionError[team.id] }}
                      </Alert>

                      <div v-if="getTeamMembers(team).length > 0" class="flex flex-wrap items-center gap-1.5">
                        <span class="text-xs text-muted mr-1">{{ t('Members') }}:</span>
                        <span
                          v-for="member in getTeamMembers(team)"
                          :key="member.id"
                          class="inline-flex items-center gap-1.5 rounded-sm border border-subtle bg-page px-2 py-0.5 text-xs text-secondary"
                          :title="`${member.display_name || member.id} (${member.role})`"
                        >
                          <RouterLink
                            v-if="member.id"
                            :to="'/researchers/' + encodeURIComponent(member.id)"
                            class="hover:text-accent hover:underline transition-colors no-underline"
                          >
                            {{ member.display_name || member.id }}
                          </RouterLink>
                          <span v-else>{{ member.display_name || member.id }}</span>
                          <span class="text-[10px] uppercase tracking-wider text-muted">{{ member.role }}</span>
                        </span>
                      </div>

                      <div v-if="isTeamOwner(team)" class="pt-2 space-y-2.5">
                        <form
                          class="flex flex-col gap-2 sm:flex-row sm:items-center"
                          @submit.prevent="handleInvite(team.id)"
                        >
                          <input
                            v-model="inviteUserIds[team.id]"
                            type="text"
                            :placeholder="t('Invite by email, display name, or user ID...')"
                            class="h-9 flex-1 rounded-sm border border-subtle bg-page px-3 text-sm text-primary placeholder:text-muted transition-colors focus:border-accent focus:bg-surface-card focus:outline-none"
                          />
                          <Button
                            type="submit"
                            variant="secondary"
                            size="sm"
                            :disabled="invitingTeamId === team.id"
                          >
                            <UserPlus class="w-4 h-4" />
                            {{ invitingTeamId === team.id ? t('Inviting...') : t('Invite') }}
                          </Button>
                        </form>

                        <Alert
                          v-if="inviteFeedback[team.id]"
                          :variant="inviteFeedback[team.id]?.variant"
                        >
                          {{ inviteFeedback[team.id]?.message }}
                        </Alert>
                      </div>
                    </div>
                  </template>
                </TeamCard>
              </div>
            </div>
          </Card>
        </template>
      </template>
    </div>
  </PageShell>
</template>

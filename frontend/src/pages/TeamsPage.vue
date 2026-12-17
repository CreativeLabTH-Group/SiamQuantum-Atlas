<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { UserPlus, Plus, Check, X, LogIn, Shield } from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useMyTeamsQuery,
  useCreateTeamMutation,
  useInviteTeamMemberMutation,
  useRespondTeamInviteMutation,
  type TeamMembership,
} from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { t } from '@/composables/useLocale'

const { data: authUser, isPending: isAuthPending } = useAuthUserQuery()
const isSignedIn = computed(() => Boolean(authUser.value))

const {
  data: teams,
  isPending: isTeamsPending,
  isError: isTeamsError,
  error: teamsError,
  refetch: refetchTeams,
} = useMyTeamsQuery(isSignedIn)

const createTeamMutation = useCreateTeamMutation()
const inviteMutation = useInviteTeamMemberMutation()
const respondMutation = useRespondTeamInviteMutation()

const acceptedTeams = computed<TeamMembership[]>(() =>
  (teams.value ?? []).filter((item) => item.status === 'accepted')
)
const pendingInvites = computed<TeamMembership[]>(() =>
  (teams.value ?? []).filter((item) => item.status === 'invited')
)

const teamName = ref('')
const createError = ref('')
const createSuccess = ref('')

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
  const userId = (inviteUserIds[teamId] ?? '').trim()
  if (!userId) {
    inviteFeedback[teamId] = { variant: 'danger', message: t('Enter a user ID to invite.') }
    return
  }

  inviteFeedback[teamId] = undefined
  invitingTeamId.value = teamId
  try {
    await inviteMutation.mutateAsync({ teamId, userId })
    inviteUserIds[teamId] = ''
    inviteFeedback[teamId] = {
      variant: 'success',
      message: t(`Invitation sent to ${userId}.`),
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
  return Boolean(authUser.value?.id && team.owner_id === authUser.value.id)
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}
</script>

<template>
  <PageShell>
    <PageHeader
      :title="t('Teams')"
      :description="t('Collaborate on benchmark submissions, manage memberships, and respond to team invitations')"
    >
      <template v-if="isSignedIn" #actions>
        <Badge variant="primary" dot>{{ acceptedTeams.length }} {{ t('teams') }}</Badge>
        <Badge v-if="pendingInvites.length > 0" variant="warning" dot>
          {{ pendingInvites.length }} {{ t('pending') }}
        </Badge>
      </template>
    </PageHeader>

    <div class="space-y-6">
      <div v-if="isAuthPending" class="space-y-4">
        <Skeleton variant="card" />
        <Skeleton variant="card" />
      </div>

      <Card v-else-if="!authUser" :title="t('Sign in to manage teams')">
        <Alert variant="info" :title="t('Authentication required')">
          {{ t('Sign in to create teams, invite collaborators by user ID, and respond to pending team invitations.') }}
        </Alert>
        <div>
          <RouterLink
            to="/login?redirect=/teams"
            class="inline-flex h-9 items-center gap-2 rounded-sm bg-accent px-4 text-sm font-medium text-white no-underline transition-colors hover:bg-accent-hover"
          >
            <LogIn class="h-4 w-4" />
            {{ t('Sign in') }}
          </RouterLink>
        </div>
      </Card>

      <template v-else>
        <Card :title="t('Create a Team')" :subtitle="t('Start a new team and invite collaborators by their user ID')">
          <form class="flex flex-col gap-3 sm:flex-row sm:items-center" @submit.prevent="handleCreateTeam">
            <input
              v-model="teamName"
              type="text"
              maxlength="120"
              :placeholder="t('Enter team name (2–120 characters)...')"
              class="h-10 flex-1 rounded-sm border border-subtle bg-page px-3.5 text-sm text-primary placeholder:text-muted transition-colors focus:border-accent focus:outline-none"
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
          <Card
            :title="t('Pending Invites')"
            :subtitle="`${pendingInvites.length} ${t('awaiting your response')}`"
          >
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
                class="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div class="space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-sm font-semibold text-primary">{{ invite.name }}</span>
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
                    <Check class="h-3.5 w-3.5" />
                    {{ t('Accept') }}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    :disabled="respondingTeamId === invite.id"
                    @click="handleRespond(invite.id, 'decline')"
                  >
                    <X class="h-3.5 w-3.5" />
                    {{ t('Decline') }}
                  </Button>
                </div>
              </div>
            </div>
          </Card>

          <Card
            :title="t('My Teams')"
            :subtitle="`${acceptedTeams.length} ${t('active memberships')}`"
          >
            <EmptyState
              v-if="acceptedTeams.length === 0"
              :title="t('No teams yet')"
              :description="t('You are not a member of any team yet. Create one above to get started.')"
            />

            <div v-else class="divide-y divide-subtle">
              <div
                v-for="team in acceptedTeams"
                :key="team.id"
                class="space-y-3 py-4 first:pt-0 last:pb-0"
              >
                <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div class="space-y-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="text-sm font-semibold text-primary">{{ team.name }}</span>
                      <Badge :variant="isTeamOwner(team) ? 'primary' : 'neutral'" dot>
                        <Shield v-if="isTeamOwner(team)" class="h-3 w-3" />
                        {{ team.role }}
                      </Badge>
                    </div>
                    <div class="flex flex-wrap gap-x-3 text-xs text-muted">
                      <span class="font-mono">/{{ team.slug }}</span>
                      <span>ID <span class="font-mono">#{{ team.id }}</span></span>
                      <span>{{ t('Created') }} {{ formatDate(team.created_at) }}</span>
                    </div>
                  </div>
                </div>

                <div v-if="isTeamOwner(team)" class="border-t border-subtle pt-3 space-y-2.5">
                  <form
                    class="flex flex-col gap-2 sm:flex-row sm:items-center"
                    @submit.prevent="handleInvite(team.id)"
                  >
                    <input
                      v-model="inviteUserIds[team.id]"
                      type="text"
                      :placeholder="t('Invite member by user ID...')"
                      class="h-9 flex-1 rounded-sm border border-subtle bg-surface px-3 text-sm text-primary placeholder:text-muted transition-colors focus:border-accent focus:outline-none"
                    />
                    <Button
                      type="submit"
                      variant="secondary"
                      size="sm"
                      :disabled="invitingTeamId === team.id"
                    >
                      <UserPlus class="h-3.5 w-3.5" />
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
            </div>
          </Card>
        </template>
      </template>
    </div>
  </PageShell>
</template>

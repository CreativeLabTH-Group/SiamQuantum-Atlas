<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Users, UserPlus, Plus, Check, X, LogIn, Shield } from 'lucide-vue-next'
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
import Card from '@/components/ui/Card.vue'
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
  <div class="mx-auto w-full max-w-[1440px] space-y-6 pb-20 md:pb-8">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          {{ t('Teams') }}
        </h1>
        <p class="mt-1 text-xs text-slate-400">
          {{ t('Collaborate on benchmark submissions, manage memberships, and respond to team invitations') }}
        </p>
      </div>
      <div v-if="isSignedIn" class="flex items-center gap-2">
        <Badge variant="primary" dot>{{ acceptedTeams.length }} {{ t('teams') }}</Badge>
        <Badge v-if="pendingInvites.length > 0" variant="warning" dot>
          {{ pendingInvites.length }} {{ t('pending') }}
        </Badge>
      </div>
    </div>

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
          class="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400"
        >
          <LogIn class="h-4 w-4" />
          {{ t('Sign in') }}
        </RouterLink>
      </div>
    </Card>

    <template v-else>
      <Card :title="t('Create a Team')" :subtitle="t('Start a new team and invite collaborators by their user ID')">
        <template #icon>
          <Users class="h-5 w-5 text-cyan-300" />
        </template>

        <form class="flex flex-col gap-3 sm:flex-row sm:items-center" @submit.prevent="handleCreateTeam">
          <input
            v-model="teamName"
            type="text"
            maxlength="120"
            :placeholder="t('Enter team name (2–120 characters)...')"
            class="h-10 flex-1 rounded-xl border border-white/10 bg-[#082c3d] px-3.5 text-xs text-white placeholder-white/50 transition focus:border-cyan-400/60 focus:outline-none"
          />
          <button
            type="submit"
            :disabled="createTeamMutation.isPending.value"
            class="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Plus class="h-4 w-4" />
            {{ createTeamMutation.isPending.value ? t('Creating...') : t('Create Team') }}
          </button>
        </form>

        <Alert v-if="createError" variant="danger" :title="t('Unable to create team')">
          {{ createError }}
        </Alert>
        <Alert v-if="createSuccess" variant="success" :title="t('Team created')">
          {{ createSuccess }}
        </Alert>
      </Card>

      <Alert v-if="isTeamsError" variant="danger" :title="t('Failed to load teams')">
        <span>{{ teamsError instanceof Error ? teamsError.message : t('Unknown error') }}</span>
        <button type="button" class="ml-3 underline" @click="() => refetchTeams()">{{ t('Retry') }}</button>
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

          <div v-if="pendingInvites.length === 0" class="py-3 text-xs text-slate-400">
            {{ t('No pending team invitations.') }}
          </div>

          <div v-else class="space-y-3">
            <div
              v-for="invite in pendingInvites"
              :key="invite.id"
              class="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#082c3d]/70 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div class="space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-sm font-semibold text-white">{{ invite.name }}</span>
                  <Badge variant="warning" dot>{{ t('Invited') }}</Badge>
                </div>
                <div class="text-[11px] text-slate-400">
                  /{{ invite.slug }} · {{ t('Invited') }} {{ formatDate(invite.created_at) }}
                </div>
              </div>

              <div class="flex items-center gap-2">
                <button
                  type="button"
                  :disabled="respondingTeamId === invite.id"
                  class="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
                  @click="handleRespond(invite.id, 'accept')"
                >
                  <Check class="h-3.5 w-3.5" />
                  {{ t('Accept') }}
                </button>
                <button
                  type="button"
                  :disabled="respondingTeamId === invite.id"
                  class="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
                  @click="handleRespond(invite.id, 'decline')"
                >
                  <X class="h-3.5 w-3.5" />
                  {{ t('Decline') }}
                </button>
              </div>
            </div>
          </div>
        </Card>

        <Card
          :title="t('My Teams')"
          :subtitle="`${acceptedTeams.length} ${t('active memberships')}`"
        >
          <div v-if="acceptedTeams.length === 0" class="py-4 text-xs text-slate-400">
            {{ t('You are not a member of any team yet. Create one above to get started.') }}
          </div>

          <div v-else class="space-y-4">
            <div
              v-for="team in acceptedTeams"
              :key="team.id"
              class="space-y-3 rounded-2xl border border-white/10 bg-[#082c3d]/70 p-4"
            >
              <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div class="space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-sm font-semibold text-white">{{ team.name }}</span>
                    <Badge :variant="isTeamOwner(team) ? 'primary' : 'neutral'" dot>
                      <Shield v-if="isTeamOwner(team)" class="h-3 w-3" />
                      {{ team.role }}
                    </Badge>
                  </div>
                  <div class="text-[11px] text-slate-400">
                    /{{ team.slug }} · ID #{{ team.id }} · {{ t('Created') }} {{ formatDate(team.created_at) }}
                  </div>
                </div>
              </div>

              <div v-if="isTeamOwner(team)" class="border-t border-white/10 pt-3 space-y-2.5">
                <form
                  class="flex flex-col gap-2 sm:flex-row sm:items-center"
                  @submit.prevent="handleInvite(team.id)"
                >
                  <input
                    v-model="inviteUserIds[team.id]"
                    type="text"
                    :placeholder="t('Invite member by user ID...')"
                    class="h-9 flex-1 rounded-xl border border-white/10 bg-[#062230] px-3 text-xs text-white placeholder-white/45 transition focus:border-cyan-400/60 focus:outline-none"
                  />
                  <button
                    type="submit"
                    :disabled="invitingTeamId === team.id"
                    class="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <UserPlus class="h-3.5 w-3.5" />
                    {{ invitingTeamId === team.id ? t('Inviting...') : t('Invite') }}
                  </button>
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
</template>

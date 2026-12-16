<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Bell, Check, LogIn } from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
} from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'

const { data: authUser, isPending: isAuthPending } = useAuthUserQuery()
const isSignedIn = computed(() => Boolean(authUser.value?.id))

const {
  data: notificationsData,
  isPending: isNotificationsPending,
  isError,
  error,
  refetch,
} = useNotificationsQuery(isSignedIn)

const markReadMutation = useMarkNotificationReadMutation()

const notifications = computed(() => notificationsData.value ?? [])
const unreadCount = computed(() => notifications.value.filter((item) => item.is_read === 0).length)

function kindVariant(kind: string): 'neutral' | 'primary' | 'success' | 'warning' | 'danger' {
  const normalized = kind.toLowerCase()
  if (normalized.includes('medal') || normalized.includes('award') || normalized.includes('approve')) {
    return 'success'
  }
  if (normalized.includes('warn') || normalized.includes('review')) return 'warning'
  if (normalized.includes('reject') || normalized.includes('error')) return 'danger'
  return 'primary'
}

function formatTimestamp(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function markAsRead(id: number) {
  markReadMutation.mutate(id)
}
</script>

<template>
  <div class="mx-auto w-full max-w-[1440px] space-y-6 pb-20 md:pb-8">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Notifications
        </h1>
        <p class="mt-1 text-xs text-slate-400">
          Updates on your medals, benchmark placements, and submission reviews.
        </p>
      </div>
      <Badge v-if="isSignedIn" :variant="unreadCount > 0 ? 'warning' : 'neutral'" :dot="unreadCount > 0">
        {{ unreadCount }} unread
      </Badge>
    </div>

    <div v-if="isAuthPending" class="space-y-3">
      <Skeleton variant="card" />
    </div>

    <Card v-else-if="!isSignedIn" title="Sign in required" subtitle="Access your personal notifications">
      <template #icon>
        <Bell class="h-5 w-5 text-cyan-300" />
      </template>

      <Alert variant="info" title="Guest session">
        Sign in to view your medal awards, benchmark updates, and review notifications.
      </Alert>

      <div class="pt-2">
        <RouterLink
          :to="{ path: '/login', query: { redirect: '/notifications' } }"
          class="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400"
        >
          <LogIn class="h-4 w-4" />
          Sign In
        </RouterLink>
      </div>
    </Card>

    <template v-else>
      <Alert v-if="isError" variant="danger" title="Failed to load notifications">
        <span>{{ error instanceof Error ? error.message : 'Unknown error' }}</span>
        <button type="button" class="ml-3 underline" @click="() => refetch()">Retry</button>
      </Alert>

      <Alert v-if="markReadMutation.isError.value" variant="danger" title="Failed to update notification">
        {{ markReadMutation.error.value instanceof Error ? markReadMutation.error.value.message : 'Unknown error' }}
      </Alert>

      <Card title="Inbox" subtitle="Recent account activity">
        <template #icon>
          <Bell class="h-5 w-5 text-cyan-300" />
        </template>

        <div v-if="isNotificationsPending" class="space-y-3">
          <Skeleton v-for="n in 4" :key="n" variant="card" />
        </div>

        <EmptyState v-else-if="notifications.length === 0" title="No Notifications Yet" />

        <div v-else class="space-y-3">
          <div
            v-for="item in notifications"
            :key="item.id"
            class="flex flex-col gap-3 rounded-2xl border p-4 transition sm:flex-row sm:items-start sm:justify-between"
            :class="
              item.is_read === 0
                ? 'border-cyan-400/40 bg-[#082c3d]/90'
                : 'border-white/10 bg-[#082c3d]/50 opacity-80'
            "
          >
            <div class="space-y-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <span
                  v-if="item.is_read === 0"
                  class="h-2 w-2 rounded-full bg-cyan-400"
                  aria-label="Unread notification"
                />
                <Badge :variant="kindVariant(item.kind)">{{ item.kind }}</Badge>
                <span class="font-mono text-[10px] text-slate-400">
                  {{ formatTimestamp(item.created_at) }}
                </span>
              </div>

              <h3 class="text-sm font-semibold text-white">
                {{ item.title }}
              </h3>

              <p v-if="item.body" class="text-xs leading-relaxed text-slate-300">
                {{ item.body }}
              </p>

              <RouterLink
                v-if="item.link && item.link.startsWith('/')"
                :to="item.link"
                class="inline-block text-xs font-medium text-cyan-300 hover:underline"
              >
                Open details →
              </RouterLink>
            </div>

            <div class="flex shrink-0 items-center gap-2">
              <button
                v-if="item.is_read === 0"
                type="button"
                :disabled="markReadMutation.isPending.value && markReadMutation.variables.value === item.id"
                class="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                @click="markAsRead(item.id)"
              >
                <Check class="h-3.5 w-3.5" />
                Mark Read
              </button>
              <Badge v-else variant="neutral">Read</Badge>
            </div>
          </div>
        </div>
      </Card>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Check, CheckCheck, LogIn } from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
  type NotificationItem,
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
import { formatDateTime } from '@/lib/format'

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
const markAllReadMutation = useMarkAllNotificationsReadMutation()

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

function markAsRead(id: number) {
  markReadMutation.mutate(id)
}

function markAllAsRead() {
  markAllReadMutation.mutate()
}

function resolveNotificationLink(item: NotificationItem): string | null {
  const raw = item.link?.trim()
  if (!raw || !raw.startsWith('/')) return null

  if (raw.startsWith('/discussions')) {
    const benchmarkMatch = raw.match(/^\/discussions\/benchmarks\/([^/?#]+)/)
    if (benchmarkMatch) {
      return `/benchmarks/${benchmarkMatch[1]}#discussions`
    }
    const datasetMatch = raw.match(/^\/discussions\/datasets\/([^/?#]+)/)
    if (datasetMatch) {
      return `/datasets/${datasetMatch[1]}#discussions`
    }
    const contextText = `${item.title ?? ''} ${item.body ?? ''}`.toLowerCase()
    return contextText.includes('benchmark') ? '/benchmarks' : '/datasets'
  }

  if (item.kind === 'discussion_reply') {
    if ((raw.startsWith('/datasets/') || raw.startsWith('/benchmarks/')) && !raw.includes('#')) {
      return `${raw}#discussions`
    }
  }

  return raw
}
</script>

<template>
  <PageShell>
    <PageHeader
      :title="t('Notifications')"
      :description="t('Updates on your medals, benchmark placements, and submission reviews.')"
    >
      <template v-if="isSignedIn" #actions>
        <Badge :variant="unreadCount > 0 ? 'warning' : 'neutral'" :dot="unreadCount > 0">
          {{ t('{n} unread', { n: unreadCount }) }}
        </Badge>
        <Button
          v-if="unreadCount > 0"
          variant="secondary"
          size="sm"
          :disabled="markAllReadMutation.isPending.value"
          @click="markAllAsRead()"
        >
          <CheckCheck class="h-3.5 w-3.5" />
          {{ markAllReadMutation.isPending.value ? t('Marking...') : t('Mark all read') }}
        </Button>
      </template>
    </PageHeader>

    <div class="space-y-6">
      <div v-if="isAuthPending" class="space-y-3">
        <Skeleton variant="card" />
      </div>

      <Card v-else-if="!isSignedIn" :title="t('Sign in required')" :subtitle="t('Access your personal notifications')">
        <Alert variant="info" :title="t('Guest session')">
          {{ t('Sign in to view your medal awards, benchmark updates, and review notifications.') }}
        </Alert>

        <div class="pt-2">
          <RouterLink
            :to="{ path: '/login', query: { redirect: '/notifications' } }"
            class="inline-flex h-9 items-center gap-2 rounded-full bg-accent px-4 text-sm font-medium text-white no-underline transition-colors hover:bg-accent-hover"
          >
            <LogIn class="h-4 w-4" />
            {{ t('Sign In') }}
          </RouterLink>
        </div>
      </Card>

      <template v-else>
        <Alert v-if="isError" variant="danger" :title="t('Failed to load notifications')">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <span>{{ error instanceof Error ? error.message : t('Unknown error') }}</span>
            <Button variant="secondary" size="sm" @click="() => refetch()">{{ t('Retry') }}</Button>
          </div>
        </Alert>

        <Alert v-if="markReadMutation.isError.value || markAllReadMutation.isError.value" variant="danger" :title="t('Failed to update notification')">
          {{
            (markAllReadMutation.error.value instanceof Error
              ? markAllReadMutation.error.value.message
              : markReadMutation.error.value instanceof Error
                ? markReadMutation.error.value.message
                : t('Unknown error'))
          }}
        </Alert>

        <Card :title="t('Inbox')" :subtitle="t('Recent account activity')">
          <div v-if="isNotificationsPending" class="space-y-3">
            <Skeleton v-for="n in 4" :key="n" variant="card" />
          </div>

          <EmptyState v-else-if="notifications.length === 0" :title="t('No Notifications Yet')" />

          <div v-else class="divide-y divide-subtle">
            <div
              v-for="item in notifications"
              :key="item.id"
              class="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 transition-opacity sm:flex-row sm:items-start sm:justify-between"
              :class="item.is_read === 0 ? '' : 'opacity-75'"
            >
              <div class="space-y-1.5">
                <div class="flex flex-wrap items-center gap-2">
                  <span
                    v-if="item.is_read === 0"
                    class="h-2 w-2 rounded-full bg-accent"
                    :aria-label="t('Unread notification')"
                  />
                  <Badge :variant="kindVariant(item.kind)">{{ item.kind }}</Badge>
                  <span class="text-xs text-muted tabular-nums">
                    {{ formatDateTime(item.created_at) }}
                  </span>
                </div>

                <h3 class="text-base font-medium text-primary m-0">
                  {{ item.title }}
                </h3>

                <p v-if="item.body" class="text-xs leading-relaxed text-secondary m-0">
                  {{ item.body }}
                </p>

                <RouterLink
                  v-if="resolveNotificationLink(item)"
                  :to="resolveNotificationLink(item)!"
                  class="inline-block text-xs font-medium text-accent hover:underline no-underline"
                >
                  {{ t('Open details') }}
                </RouterLink>
              </div>

              <div class="flex shrink-0 items-center gap-2">
                <Button
                  v-if="item.is_read === 0"
                  variant="secondary"
                  size="sm"
                  :disabled="markReadMutation.isPending.value && markReadMutation.variables.value === item.id"
                  @click="markAsRead(item.id)"
                >
                  <Check class="h-3.5 w-3.5" />
                  {{ t('Mark Read') }}
                </Button>
                <Badge v-else variant="neutral">{{ t('Read') }}</Badge>
              </div>
            </div>
          </div>
        </Card>
      </template>
    </div>
  </PageShell>
</template>

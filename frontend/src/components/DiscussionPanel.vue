<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import { EyeOff, Lock, MessageSquare, Pencil, Reply, Send } from 'lucide-vue-next'
import {
  useAuthUserQuery,
  useCreateDiscussionMutation,
  useDiscussionsQuery,
  useEditDiscussionMutation,
  useReplyDiscussionMutation,
  type DiscussionReply,
  type DiscussionThread,
} from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { t } from '@/composables/useLocale'
import { formatDate, formatDateTime } from '@/lib/format'

const props = defineProps<{
  targetType: 'dataset' | 'benchmark' | 'model' | 'notebook' | 'course' | 'team'
  targetId: number
}>()

const route = useRoute()
const queryClient = useQueryClient()
const targetIdRef = computed(() => props.targetId)

const { data: authUser } = useAuthUserQuery()
const isAdmin = computed(() => authUser.value?.role === 'admin')
const { data: discussionsData, isPending, isError, error } = useDiscussionsQuery(props.targetType, targetIdRef)
const createMutation = useCreateDiscussionMutation()
const replyMutation = useReplyDiscussionMutation()
const editMutation = useEditDiscussionMutation()

// New thread form state
const newTitle = ref('')
const newBody = ref('')
const createError = ref('')

// Inline edit state
const editingThreadId = ref<number | null>(null)
const editTitle = ref('')
const editBody = ref('')
const editError = ref('')

// Inline reply state
const replyingThreadId = ref<number | null>(null)
const replyBody = ref('')
const replyError = ref('')

// Inline reply edit & admin moderation state
const editingReplyId = ref<number | null>(null)
const editReplyBody = ref('')
const editReplyError = ref('')
const isSavingReply = ref(false)
const moderationError = ref('')
const moderatingKey = ref<string | null>(null)

const threads = computed(() => discussionsData.value?.threads ?? [])

const repliesByThread = computed(() => {
  const map = new Map<number, DiscussionReply[]>()
  for (const reply of discussionsData.value?.replies ?? []) {
    const list = map.get(reply.discussion_id)
    if (list) {
      list.push(reply)
    } else {
      map.set(reply.discussion_id, [reply])
    }
  }
  return map
})

function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? iso : formatDateTime(date)
}

function formatActivityTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return formatDate(date)
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function lastActivityAt(thread: DiscussionThread): string {
  const replies = repliesByThread.value.get(thread.id)
  if (replies && replies.length > 0) {
    return replies[replies.length - 1].created_at
  }
  return thread.created_at
}

const expandedThreadIds = ref<Set<number>>(new Set())
const brokenAvatars = ref<Record<number, boolean>>({})

function toggleThread(id: number) {
  const next = new Set(expandedThreadIds.value)
  if (next.has(id)) {
    next.delete(id)
  } else {
    next.add(id)
  }
  expandedThreadIds.value = next
}

function isThreadAuthor(thread: DiscussionThread): boolean {
  return Boolean(authUser.value && authUser.value.id === thread.author_id)
}

function isReplyAuthor(reply: DiscussionReply): boolean {
  return Boolean(authUser.value && authUser.value.id === reply.author_id)
}

async function handleCreateThread() {
  createError.value = ''
  const title = newTitle.value.trim()
  const body = newBody.value.trim()
  if (!title || !body) {
    createError.value = t('Both a title and message are required.')
    return
  }
  try {
    await createMutation.mutateAsync({
      target_type: props.targetType,
      target_id: props.targetId,
      title,
      body,
    })
    newTitle.value = ''
    newBody.value = ''
  } catch (err: unknown) {
    createError.value = err instanceof Error ? err.message : t('Failed to start discussion.')
  }
}

function startEdit(thread: DiscussionThread) {
  editingThreadId.value = thread.id
  editTitle.value = thread.title
  editBody.value = thread.body
  editError.value = ''
}

function cancelEdit() {
  editingThreadId.value = null
  editTitle.value = ''
  editBody.value = ''
  editError.value = ''
}

async function handleSaveEdit(threadId: number) {
  editError.value = ''
  const title = editTitle.value.trim()
  const body = editBody.value.trim()
  if (!title || !body) {
    editError.value = t('Title and body cannot be empty.')
    return
  }
  try {
    await editMutation.mutateAsync({
      id: threadId,
      title,
      body,
      target_type: props.targetType,
      target_id: props.targetId,
    })
    cancelEdit()
  } catch (err: unknown) {
    editError.value = err instanceof Error ? err.message : t('Failed to update discussion.')
  }
}

function startReply(threadId: number) {
  replyingThreadId.value = threadId
  replyBody.value = ''
  replyError.value = ''
}

function cancelReply() {
  replyingThreadId.value = null
  replyBody.value = ''
  replyError.value = ''
}

async function handlePostReply(threadId: number) {
  replyError.value = ''
  const body = replyBody.value.trim()
  if (!body) {
    replyError.value = t('Reply cannot be empty.')
    return
  }
  try {
    await replyMutation.mutateAsync({
      discussion_id: threadId,
      body,
      target_type: props.targetType,
      target_id: props.targetId,
    })
    cancelReply()
  } catch (err: unknown) {
    replyError.value = err instanceof Error ? err.message : t('Failed to post reply.')
  }
}

function startEditReply(reply: DiscussionReply) {
  editingReplyId.value = reply.id
  editReplyBody.value = reply.body
  editReplyError.value = ''
}

function cancelEditReply() {
  editingReplyId.value = null
  editReplyBody.value = ''
  editReplyError.value = ''
}

async function handleSaveReplyEdit(replyId: number) {
  editReplyError.value = ''
  const body = editReplyBody.value.trim()
  if (!body) {
    editReplyError.value = t('Reply cannot be empty.')
    return
  }
  isSavingReply.value = true
  try {
    const res = await fetch(`/api/discussions/replies/${replyId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body }),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Failed to update reply.'))
    }
    cancelEditReply()
    await queryClient.invalidateQueries({ queryKey: ['discussions', props.targetType, props.targetId] })
  } catch (err: unknown) {
    editReplyError.value = err instanceof Error ? err.message : t('Failed to update reply.')
  } finally {
    isSavingReply.value = false
  }
}

async function handleModerate(kind: 'thread' | 'reply', id: number) {
  moderationError.value = ''
  const key = `${kind}:${id}`
  moderatingKey.value = key
  const url =
    kind === 'thread'
      ? `/api/admin/discussions/${id}/moderate`
      : `/api/admin/discussion-replies/${id}/moderate`
  try {
    const res = await fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'hidden' }),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Failed to hide post.'))
    }
    await queryClient.invalidateQueries({ queryKey: ['discussions', props.targetType, props.targetId] })
  } catch (err: unknown) {
    moderationError.value = err instanceof Error ? err.message : t('Failed to hide post.')
  } finally {
    moderatingKey.value = null
  }
}
</script>

<template>
  <section class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-4 border-b border-sqa-border pb-3">
      <div>
        <h2 class="text-xl font-medium text-sqa-text-primary m-0">{{ t('Discussions') }}</h2>
        <p class="mt-0.5 text-xs text-sqa-text-secondary m-0">{{ t('Community questions, notes, and feedback') }}</p>
      </div>
      <Badge variant="neutral" size="md">
        {{ threads.length }} {{ threads.length === 1 ? t('Thread') : t('Threads') }}
      </Badge>
    </div>

    <!-- New Thread Form (Signed-in) or Guest Prompt -->
    <div v-if="authUser" class="border-b border-sqa-border pb-4">
      <form class="space-y-3" @submit.prevent="handleCreateThread">
        <div class="text-xs font-medium text-sqa-text-primary">{{ t('Start a new thread') }}</div>

        <Alert v-if="createError" variant="danger" :title="t('Could not post thread')">
          {{ createError }}
        </Alert>

        <input
          v-model="newTitle"
          type="text"
          :placeholder="t('Thread title...')"
          class="h-10 w-full rounded-sqa-sm border border-sqa-border bg-sqa-surface px-3 text-base md:text-sm text-sqa-text-primary placeholder:text-sqa-text-muted hover:border-sqa-border-strong focus:border-sqa-blue focus:outline-none"
          @input="createError = ''"
        />

        <textarea
          v-model="newBody"
          rows="3"
          :placeholder="t('Share a question, observation, or methodology note...')"
          class="w-full rounded-sqa-sm border border-sqa-border bg-sqa-surface p-2.5 text-base md:text-sm text-sqa-text-primary placeholder:text-sqa-text-muted hover:border-sqa-border-strong focus:border-sqa-blue focus:outline-none"
          @input="createError = ''"
        />

        <div class="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            size="sm"
            :disabled="createMutation.isPending.value || !newTitle.trim() || !newBody.trim()"
          >
            <Send class="h-3.5 w-3.5" />
            {{ createMutation.isPending.value ? t('Posting...') : t('Start Thread') }}
          </Button>
        </div>
      </form>
    </div>

    <div v-else class="flex flex-wrap items-center justify-between gap-3 border-b border-sqa-border py-3 text-xs text-sqa-text-secondary">
      <div class="flex items-center gap-2">
        <Lock class="h-4 w-4 text-white" />
        <span>{{ t('Sign in to start a discussion thread or post replies.') }}</span>
      </div>
      <RouterLink
        :to="{ path: '/login', query: { redirect: route.fullPath } }"
        class="inline-flex h-8 items-center justify-center rounded-full bg-sqa-blue px-3.5 text-xs font-medium text-white transition-colors hover:bg-sqa-blue-hover no-underline"
      >
        {{ t('Sign in') }}
      </RouterLink>
    </div>

    <Alert v-if="moderationError" variant="danger" :title="t('Moderation failed')">
      {{ moderationError }}
    </Alert>

    <!-- Loading / Error / Empty States -->
    <div v-if="isPending" class="space-y-4 py-2" aria-busy="true" aria-hidden="true">
      <div v-for="i in 3" :key="i" class="space-y-2 border-b border-subtle pb-4 last:border-0">
        <div class="flex items-center gap-3">
          <Skeleton variant="circle" width="w-9" height="h-9" />
          <Skeleton height="h-4" width="w-40" />
        </div>
        <Skeleton height="h-4" width="w-3/4" />
        <Skeleton height="h-3" width="w-1/2" />
      </div>
    </div>

    <Alert v-else-if="isError" variant="danger" :title="t('Failed to load discussions')">
      {{ error instanceof Error ? error.message : t('Unable to fetch discussions.') }}
    </Alert>

    <EmptyState
      v-else-if="threads.length === 0"
      :title="t('No discussions yet.')"
      :description="t('Start a thread to share questions or methodology notes.')"
      class="border-0 bg-transparent"
    />

    <!-- Threads List -->
    <div v-else>
      <div
        v-for="thread in threads"
        :key="thread.id"
        class="sqa-discussion-row py-3.5 px-2"
      >
        <!-- Compact horizontal row header -->
        <div class="flex items-center justify-between gap-4">
          <div class="flex min-w-0 flex-1 items-center gap-3">
            <div
              class="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-sqa-border bg-sqa-surface-elevated text-xs font-medium text-sqa-text-secondary"
              :title="thread.author_name"
            >
              <img
                v-if="(thread as any).author_avatar_url && !brokenAvatars[thread.id]"
                :src="(thread as any).author_avatar_url"
                :alt="thread.author_name"
                loading="lazy"
                class="h-full w-full object-cover"
                @error="brokenAvatars[thread.id] = true"
              />
              <span v-else>{{ getInitials(thread.author_name) }}</span>
            </div>

            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  class="min-w-0 truncate border-0 bg-transparent p-0 text-left text-base font-medium text-sqa-text-primary cursor-pointer"
                  :aria-expanded="expandedThreadIds.has(thread.id)"
                  @click="toggleThread(thread.id)"
                >
                  {{ thread.title }}
                </button>
                <Badge v-if="thread.edited_at" variant="neutral" size="sm">{{ t('edited') }}</Badge>
              </div>
              <div class="mt-0.5 flex items-center gap-2 text-xs text-sqa-text-muted">
                <RouterLink
                  v-if="thread.author_id"
                  :to="'/researchers/' + encodeURIComponent(thread.author_id)"
                  class="hover:text-accent hover:underline transition-colors no-underline"
                >
                  {{ thread.author_name }}
                </RouterLink>
                <span v-else>{{ thread.author_name }}</span>
              </div>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-4 text-xs text-sqa-text-muted tabular-nums">
            <button
              type="button"
              class="inline-flex items-center gap-1 border-0 bg-transparent p-0 text-xs text-sqa-text-muted transition-colors hover:text-sqa-text-primary cursor-pointer"
              @click="toggleThread(thread.id)"
            >
              <MessageSquare class="h-3.5 w-3.5" />
              {{ repliesByThread.get(thread.id)?.length ?? 0 }}
            </button>
            <span>
              {{ formatActivityTime(lastActivityAt(thread)) }}
            </span>
          </div>
        </div>

        <!-- Expandable thread body, actions & replies -->
        <div
          v-if="expandedThreadIds.has(thread.id) || editingThreadId === thread.id || replyingThreadId === thread.id"
          class="pl-12 pt-3 space-y-3"
        >
          <!-- Inline Edit Form -->
          <form
            v-if="editingThreadId === thread.id"
            class="space-y-3"
            @submit.prevent="handleSaveEdit(thread.id)"
          >
            <Alert v-if="editError" variant="danger" :title="t('Failed to save changes')">
              {{ editError }}
            </Alert>

            <input
              v-model="editTitle"
              type="text"
              :placeholder="t('Thread title...')"
              class="h-10 w-full rounded-sqa-sm border border-sqa-border bg-sqa-surface px-3 text-base md:text-sm font-medium text-sqa-text-primary placeholder:text-sqa-text-muted hover:border-sqa-border-strong focus:border-sqa-blue focus:outline-none"
            />

            <textarea
              v-model="editBody"
              rows="3"
              :placeholder="t('Thread body...')"
              class="w-full rounded-sqa-sm border border-sqa-border bg-sqa-surface p-2.5 text-base md:text-sm text-sqa-text-primary placeholder:text-sqa-text-muted hover:border-sqa-border-strong focus:border-sqa-blue focus:outline-none"
            />

            <div class="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                @click="cancelEdit"
              >
                {{ t('Cancel') }}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                :disabled="editMutation.isPending.value"
              >
                {{ editMutation.isPending.value ? t('Saving...') : t('Save') }}
              </Button>
            </div>
          </form>

          <!-- Thread Body & Actions -->
          <template v-else>
            <div class="flex items-start justify-between gap-3">
              <p class="whitespace-pre-wrap text-xs leading-relaxed text-sqa-text-secondary select-text m-0">
                {{ thread.body }}
              </p>

              <div v-if="isThreadAuthor(thread) || isAdmin" class="flex shrink-0 items-center gap-1.5">
                <Button
                  v-if="isThreadAuthor(thread)"
                  type="button"
                  variant="secondary"
                  size="sm"
                  @click="startEdit(thread)"
                >
                  <Pencil class="h-3 w-3" />
                  {{ t('Edit') }}
                </Button>
                <Button
                  v-if="isAdmin"
                  type="button"
                  variant="danger"
                  size="sm"
                  :disabled="moderatingKey === `thread:${thread.id}`"
                  @click="handleModerate('thread', thread.id)"
                >
                  <EyeOff class="h-3 w-3" />
                  {{ moderatingKey === `thread:${thread.id}` ? t('Hiding...') : t('Hide') }}
                </Button>
              </div>
            </div>
          </template>

        <!-- Replies -->
        <div
          v-if="(repliesByThread.get(thread.id)?.length ?? 0) > 0"
          class="divide-y divide-sqa-border border-l-2 border-sqa-blue/30 pl-3.5 pt-1"
        >
          <div
            v-for="reply in repliesByThread.get(thread.id)"
            :key="reply.id"
            class="py-2.5 first:pt-0 last:pb-0 space-y-1.5"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2 text-xs text-sqa-text-muted">
                <RouterLink
                  v-if="reply.author_id"
                  :to="'/researchers/' + encodeURIComponent(reply.author_id)"
                  class="font-medium text-sqa-blue hover:text-accent hover:underline transition-colors no-underline"
                >
                  {{ reply.author_name }}
                </RouterLink>
                <span v-else class="font-medium text-sqa-blue">{{ reply.author_name }}</span>
                <span>{{ formatTimestamp(reply.created_at) }}</span>
                <Badge v-if="reply.edited_at" variant="neutral" size="sm">{{ t('(edited)') }}</Badge>
              </div>
              <div v-if="isReplyAuthor(reply) || isAdmin" class="flex items-center gap-1.5">
                <Button
                  v-if="isReplyAuthor(reply) && editingReplyId !== reply.id"
                  type="button"
                  variant="secondary"
                  size="sm"
                  @click="startEditReply(reply)"
                >
                  <Pencil class="h-3 w-3" />
                  {{ t('Edit') }}
                </Button>
                <Button
                  v-if="isAdmin"
                  type="button"
                  variant="danger"
                  size="sm"
                  :disabled="moderatingKey === `reply:${reply.id}`"
                  @click="handleModerate('reply', reply.id)"
                >
                  <EyeOff class="h-3 w-3" />
                  {{ moderatingKey === `reply:${reply.id}` ? t('Hiding...') : t('Hide') }}
                </Button>
              </div>
            </div>

            <form
              v-if="editingReplyId === reply.id"
              class="space-y-2 pt-1"
              @submit.prevent="handleSaveReplyEdit(reply.id)"
            >
              <Alert v-if="editReplyError" variant="danger" :title="t('Failed to save reply')">
                {{ editReplyError }}
              </Alert>
              <textarea
                v-model="editReplyBody"
                rows="2"
                class="w-full rounded-sqa-sm border border-sqa-border bg-sqa-surface p-2.5 text-base md:text-sm text-sqa-text-primary placeholder:text-sqa-text-muted hover:border-sqa-border-strong focus:border-sqa-blue focus:outline-none"
              />
              <div class="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  @click="cancelEditReply"
                >
                  {{ t('Cancel') }}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  :disabled="isSavingReply"
                >
                  {{ isSavingReply ? t('Saving...') : t('Save') }}
                </Button>
              </div>
            </form>
            <p v-else class="whitespace-pre-wrap text-xs leading-relaxed text-sqa-text-secondary select-text m-0">
              {{ reply.body }}
            </p>
          </div>
        </div>

        <!-- Reply Action / Inline Reply Form (Signed-in only) -->
        <div v-if="authUser" class="pt-1">
          <form
            v-if="replyingThreadId === thread.id"
            class="space-y-2 pt-1"
            @submit.prevent="handlePostReply(thread.id)"
          >
            <Alert v-if="replyError" variant="danger" :title="t('Failed to post reply')">
              {{ replyError }}
            </Alert>

            <textarea
              v-model="replyBody"
              rows="2"
              :placeholder="t('Write a reply...')"
              class="w-full rounded-sqa-sm border border-sqa-border bg-sqa-surface p-2.5 text-base md:text-sm text-sqa-text-primary placeholder:text-sqa-text-muted hover:border-sqa-border-strong focus:border-sqa-blue focus:outline-none"
            />

            <div class="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                @click="cancelReply"
              >
                {{ t('Cancel') }}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                :disabled="replyMutation.isPending.value"
              >
                <Send class="h-3 w-3" />
                {{ replyMutation.isPending.value ? t('Replying...') : t('Post Reply') }}
              </Button>
            </div>
          </form>

          <Button
            v-else
            type="button"
            variant="ghost"
            size="sm"
            @click="startReply(thread.id)"
          >
            <Reply class="h-3.5 w-3.5" />
            {{ t('Reply') }}
          </Button>
        </div>
        </div>
      </div>
    </div>
  </section>
</template>

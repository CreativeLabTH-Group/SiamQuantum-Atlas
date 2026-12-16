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
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'

const props = defineProps<{
  targetType: 'dataset' | 'benchmark'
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
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString()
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
    createError.value = 'Both a title and message are required.'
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
    createError.value = err instanceof Error ? err.message : 'Failed to start discussion.'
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
    editError.value = 'Title and body cannot be empty.'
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
    editError.value = err instanceof Error ? err.message : 'Failed to update discussion.'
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
    replyError.value = 'Reply cannot be empty.'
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
    replyError.value = err instanceof Error ? err.message : 'Failed to post reply.'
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
    editReplyError.value = 'Reply cannot be empty.'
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
      throw new Error(json?.error?.message || 'Failed to update reply.')
    }
    cancelEditReply()
    await queryClient.invalidateQueries({ queryKey: ['discussions', props.targetType, props.targetId] })
  } catch (err: unknown) {
    editReplyError.value = err instanceof Error ? err.message : 'Failed to update reply.'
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
      throw new Error(json?.error?.message || 'Failed to hide post.')
    }
    await queryClient.invalidateQueries({ queryKey: ['discussions', props.targetType, props.targetId] })
  } catch (err: unknown) {
    moderationError.value = err instanceof Error ? err.message : 'Failed to hide post.'
  } finally {
    moderatingKey.value = null
  }
}
</script>

<template>
  <Card title="Discussions" subtitle="Community questions, notes, and feedback">
    <template #header-right>
      <Badge variant="neutral" size="md">
        {{ threads.length }} {{ threads.length === 1 ? 'Thread' : 'Threads' }}
      </Badge>
    </template>

    <!-- New Thread Form (Signed-in) or Guest Prompt -->
    <div v-if="authUser" class="rounded-md border border-subtle bg-page p-4">
      <form class="space-y-3" @submit.prevent="handleCreateThread">
        <div class="text-xs font-semibold text-primary">Start a new thread</div>

        <Alert v-if="createError" variant="danger" title="Could not post thread">
          {{ createError }}
        </Alert>

        <input
          v-model="newTitle"
          type="text"
          placeholder="Thread title..."
          class="h-9 w-full rounded-sm border border-subtle bg-surface px-3 text-xs text-primary placeholder:text-muted focus:border-accent focus:outline-none"
        />

        <textarea
          v-model="newBody"
          rows="3"
          placeholder="Share a question, observation, or methodology note..."
          class="w-full rounded-sm border border-subtle bg-surface p-2.5 text-xs text-primary placeholder:text-muted focus:border-accent focus:outline-none"
        />

        <div class="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            size="sm"
            :disabled="createMutation.isPending.value"
          >
            <Send class="h-3.5 w-3.5" />
            {{ createMutation.isPending.value ? 'Posting...' : 'Start Thread' }}
          </Button>
        </div>
      </form>
    </div>

    <div v-else class="flex flex-wrap items-center justify-between gap-3 rounded-md border border-subtle bg-page p-4 text-xs text-secondary">
      <div class="flex items-center gap-2">
        <Lock class="h-4 w-4 text-accent" />
        <span>Sign in to start a discussion thread or post replies.</span>
      </div>
      <RouterLink
        :to="{ path: '/login', query: { redirect: route.fullPath } }"
        class="inline-flex h-8 items-center justify-center rounded-sm bg-accent px-3.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover no-underline"
      >
        Sign in
      </RouterLink>
    </div>

    <Alert v-if="moderationError" variant="danger" title="Moderation failed">
      {{ moderationError }}
    </Alert>

    <!-- Loading / Error / Empty States -->
    <div v-if="isPending" class="py-6 text-center text-xs text-secondary">
      Loading discussions...
    </div>

    <Alert v-else-if="isError" variant="danger" title="Failed to load discussions">
      {{ error instanceof Error ? error.message : 'Unable to fetch discussions.' }}
    </Alert>

    <EmptyState
      v-else-if="threads.length === 0"
      title="No discussions yet."
      description="Start a thread to share questions or methodology notes."
    />

    <!-- Threads List -->
    <div v-else class="space-y-4">
      <div
        v-for="thread in threads"
        :key="thread.id"
        class="rounded-md border border-subtle bg-page p-4 space-y-3"
      >
        <!-- Inline Edit Form -->
        <form
          v-if="editingThreadId === thread.id"
          class="space-y-3"
          @submit.prevent="handleSaveEdit(thread.id)"
        >
          <Alert v-if="editError" variant="danger" title="Failed to save changes">
            {{ editError }}
          </Alert>

          <input
            v-model="editTitle"
            type="text"
            placeholder="Thread title..."
            class="h-9 w-full rounded-sm border border-subtle bg-surface px-3 text-xs font-semibold text-primary placeholder:text-muted focus:border-accent focus:outline-none"
          />

          <textarea
            v-model="editBody"
            rows="3"
            placeholder="Thread body..."
            class="w-full rounded-sm border border-subtle bg-surface p-2.5 text-xs text-primary placeholder:text-muted focus:border-accent focus:outline-none"
          />

          <div class="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              @click="cancelEdit"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              :disabled="editMutation.isPending.value"
            >
              {{ editMutation.isPending.value ? 'Saving...' : 'Save' }}
            </Button>
          </div>
        </form>

        <!-- Thread Display -->
        <template v-else>
          <div class="flex items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-sm font-semibold text-primary select-text m-0">{{ thread.title }}</h3>
                <Badge v-if="thread.edited_at" variant="neutral" size="sm">(edited)</Badge>
              </div>
              <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span class="font-medium text-accent">{{ thread.author_name }}</span>
                <span>·</span>
                <span>{{ formatTimestamp(thread.created_at) }}</span>
              </div>
            </div>

            <div class="flex items-center gap-1.5">
              <Button
                v-if="isThreadAuthor(thread)"
                type="button"
                variant="secondary"
                size="sm"
                @click="startEdit(thread)"
              >
                <Pencil class="h-3 w-3" />
                Edit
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
                {{ moderatingKey === `thread:${thread.id}` ? 'Hiding...' : 'Hide' }}
              </Button>
            </div>
          </div>

          <p class="whitespace-pre-wrap text-xs leading-relaxed text-secondary select-text m-0">
            {{ thread.body }}
          </p>
        </template>

        <!-- Replies -->
        <div
          v-if="(repliesByThread.get(thread.id)?.length ?? 0) > 0"
          class="space-y-2 border-l-2 border-accent/30 pl-3.5 pt-1"
        >
          <div
            v-for="reply in repliesByThread.get(thread.id)"
            :key="reply.id"
            class="rounded-md border border-subtle bg-surface p-3 space-y-1.5"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span class="font-medium text-accent">{{ reply.author_name }}</span>
                <span>·</span>
                <span>{{ formatTimestamp(reply.created_at) }}</span>
                <Badge v-if="reply.edited_at" variant="neutral" size="sm">(edited)</Badge>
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
                  Edit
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
                  {{ moderatingKey === `reply:${reply.id}` ? 'Hiding...' : 'Hide' }}
                </Button>
              </div>
            </div>

            <form
              v-if="editingReplyId === reply.id"
              class="space-y-2 pt-1"
              @submit.prevent="handleSaveReplyEdit(reply.id)"
            >
              <Alert v-if="editReplyError" variant="danger" title="Failed to save reply">
                {{ editReplyError }}
              </Alert>
              <textarea
                v-model="editReplyBody"
                rows="2"
                class="w-full rounded-sm border border-subtle bg-page p-2.5 text-xs text-primary placeholder:text-muted focus:border-accent focus:outline-none"
              />
              <div class="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  @click="cancelEditReply"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  :disabled="isSavingReply"
                >
                  {{ isSavingReply ? 'Saving...' : 'Save' }}
                </Button>
              </div>
            </form>
            <p v-else class="whitespace-pre-wrap text-xs leading-relaxed text-secondary select-text m-0">
              {{ reply.body }}
            </p>
          </div>
        </div>

        <!-- Reply Action / Inline Reply Form (Signed-in only) -->
        <div v-if="authUser" class="pt-1">
          <form
            v-if="replyingThreadId === thread.id"
            class="space-y-2 rounded-md border border-subtle bg-surface p-3"
            @submit.prevent="handlePostReply(thread.id)"
          >
            <Alert v-if="replyError" variant="danger" title="Failed to post reply">
              {{ replyError }}
            </Alert>

            <textarea
              v-model="replyBody"
              rows="2"
              placeholder="Write a reply..."
              class="w-full rounded-sm border border-subtle bg-page p-2.5 text-xs text-primary placeholder:text-muted focus:border-accent focus:outline-none"
            />

            <div class="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                @click="cancelReply"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                :disabled="replyMutation.isPending.value"
              >
                <Send class="h-3 w-3" />
                {{ replyMutation.isPending.value ? 'Replying...' : 'Post Reply' }}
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
            Reply
          </Button>
        </div>
      </div>
    </div>
  </Card>
</template>

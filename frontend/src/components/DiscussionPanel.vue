<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { Lock, MessageSquare, Pencil, Reply, Send } from 'lucide-vue-next'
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
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  targetType: 'dataset' | 'benchmark'
  targetId: number
}>()

const route = useRoute()
const targetIdRef = computed(() => props.targetId)

const { data: authUser } = useAuthUserQuery()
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
</script>

<template>
  <Card title="Discussions" subtitle="Community questions, notes, and feedback">
    <template #icon>
      <MessageSquare class="h-5 w-5 text-cyan-300" />
    </template>
    <template #header-right>
      <Badge variant="neutral" size="md">
        {{ threads.length }} {{ threads.length === 1 ? 'Thread' : 'Threads' }}
      </Badge>
    </template>

    <!-- New Thread Form (Signed-in) or Guest Prompt -->
    <div v-if="authUser" class="rounded-2xl border border-white/10 bg-[#082c3d]/70 p-4">
      <form class="space-y-3" @submit.prevent="handleCreateThread">
        <div class="text-xs font-semibold text-cyan-200">Start a new thread</div>

        <Alert v-if="createError" variant="danger" title="Could not post thread">
          {{ createError }}
        </Alert>

        <input
          v-model="newTitle"
          type="text"
          placeholder="Thread title..."
          class="h-9 w-full rounded-xl bg-[#062230] px-3 text-xs text-white placeholder-white/40 focus:outline-none focus:ring-1 focus:ring-cyan-400/50"
        />

        <textarea
          v-model="newBody"
          rows="3"
          placeholder="Share a question, observation, or methodology note..."
          class="w-full rounded-xl bg-[#062230] p-2.5 text-xs text-white placeholder-white/40 focus:outline-none focus:ring-1 focus:ring-cyan-400/50"
        />

        <div class="flex justify-end">
          <button
            type="submit"
            :disabled="createMutation.isPending.value"
            class="inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-[#ff4c2b] px-4 text-xs font-semibold text-white transition hover:bg-[#ff5e40] disabled:opacity-50"
          >
            <Send class="h-3.5 w-3.5" />
            {{ createMutation.isPending.value ? 'Posting...' : 'Start Thread' }}
          </button>
        </div>
      </form>
    </div>

    <div v-else class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#082c3d]/50 p-4 text-xs text-slate-300">
      <div class="flex items-center gap-2">
        <Lock class="h-4 w-4 text-amber-300" />
        <span>Sign in to start a discussion thread or post replies.</span>
      </div>
      <RouterLink
        :to="{ path: '/login', query: { redirect: route.fullPath } }"
        class="inline-flex h-8 items-center justify-center rounded-xl bg-[#ff4c2b] px-3.5 text-xs font-semibold text-white transition hover:bg-[#ff5e40]"
      >
        Sign in
      </RouterLink>
    </div>

    <!-- Loading / Error / Empty States -->
    <div v-if="isPending" class="py-6 text-center text-xs text-slate-300">
      Loading discussions...
    </div>

    <Alert v-else-if="isError" variant="danger" title="Failed to load discussions">
      {{ error instanceof Error ? error.message : 'Unable to fetch discussions.' }}
    </Alert>

    <div v-else-if="threads.length === 0" class="py-8 text-center text-xs text-slate-400">
      No discussions yet.
    </div>

    <!-- Threads List -->
    <div v-else class="space-y-4">
      <div
        v-for="thread in threads"
        :key="thread.id"
        class="rounded-2xl border border-white/10 bg-[#082c3d]/60 p-4 space-y-3"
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
            class="h-9 w-full rounded-xl bg-[#062230] px-3 text-xs font-semibold text-white placeholder-white/40 focus:outline-none focus:ring-1 focus:ring-cyan-400/50"
          />

          <textarea
            v-model="editBody"
            rows="3"
            placeholder="Thread body..."
            class="w-full rounded-xl bg-[#062230] p-2.5 text-xs text-white placeholder-white/40 focus:outline-none focus:ring-1 focus:ring-cyan-400/50"
          />

          <div class="flex items-center justify-end gap-2">
            <button
              type="button"
              class="inline-flex h-8 items-center justify-center rounded-xl border border-white/15 px-3 text-xs font-medium text-slate-200 transition hover:bg-white/10"
              @click="cancelEdit"
            >
              Cancel
            </button>
            <button
              type="submit"
              :disabled="editMutation.isPending.value"
              class="inline-flex h-8 items-center justify-center rounded-xl bg-[#ff4c2b] px-3.5 text-xs font-semibold text-white transition hover:bg-[#ff5e40] disabled:opacity-50"
            >
              {{ editMutation.isPending.value ? 'Saving...' : 'Save' }}
            </button>
          </div>
        </form>

        <!-- Thread Display -->
        <template v-else>
          <div class="flex items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-sm font-bold text-white select-text">{{ thread.title }}</h3>
                <Badge v-if="thread.edited_at" variant="neutral" size="sm">(edited)</Badge>
              </div>
              <div class="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                <span class="font-medium text-cyan-200">{{ thread.author_name }}</span>
                <span>·</span>
                <span>{{ formatTimestamp(thread.created_at) }}</span>
              </div>
            </div>

            <button
              v-if="isThreadAuthor(thread)"
              type="button"
              class="inline-flex h-7 items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 text-[11px] font-medium text-slate-200 transition hover:bg-white/10"
              @click="startEdit(thread)"
            >
              <Pencil class="h-3 w-3" />
              Edit
            </button>
          </div>

          <p class="whitespace-pre-wrap text-xs leading-relaxed text-slate-200 select-text">
            {{ thread.body }}
          </p>
        </template>

        <!-- Replies -->
        <div
          v-if="(repliesByThread.get(thread.id)?.length ?? 0) > 0"
          class="space-y-2 border-l-2 border-cyan-400/30 pl-3.5 pt-1"
        >
          <div
            v-for="reply in repliesByThread.get(thread.id)"
            :key="reply.id"
            class="rounded-xl bg-[#062230]/80 p-3 space-y-1"
          >
            <div class="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              <span class="font-medium text-cyan-200">{{ reply.author_name }}</span>
              <span>·</span>
              <span>{{ formatTimestamp(reply.created_at) }}</span>
              <Badge v-if="reply.edited_at" variant="neutral" size="sm">(edited)</Badge>
            </div>
            <p class="whitespace-pre-wrap text-xs leading-relaxed text-slate-200 select-text">
              {{ reply.body }}
            </p>
          </div>
        </div>

        <!-- Reply Action / Inline Reply Form (Signed-in only) -->
        <div v-if="authUser" class="pt-1">
          <form
            v-if="replyingThreadId === thread.id"
            class="space-y-2 rounded-xl bg-[#062230]/70 p-3"
            @submit.prevent="handlePostReply(thread.id)"
          >
            <Alert v-if="replyError" variant="danger" title="Failed to post reply">
              {{ replyError }}
            </Alert>

            <textarea
              v-model="replyBody"
              rows="2"
              placeholder="Write a reply..."
              class="w-full rounded-xl bg-[#082c3d] p-2.5 text-xs text-white placeholder-white/40 focus:outline-none focus:ring-1 focus:ring-cyan-400/50"
            />

            <div class="flex items-center justify-end gap-2">
              <button
                type="button"
                class="inline-flex h-8 items-center justify-center rounded-xl border border-white/15 px-3 text-xs font-medium text-slate-200 transition hover:bg-white/10"
                @click="cancelReply"
              >
                Cancel
              </button>
              <button
                type="submit"
                :disabled="replyMutation.isPending.value"
                class="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl bg-[#ff4c2b] px-3.5 text-xs font-semibold text-white transition hover:bg-[#ff5e40] disabled:opacity-50"
              >
                <Send class="h-3 w-3" />
                {{ replyMutation.isPending.value ? 'Replying...' : 'Post Reply' }}
              </button>
            </div>
          </form>

          <button
            v-else
            type="button"
            class="inline-flex items-center gap-1.5 text-[11px] font-medium text-cyan-300 transition hover:text-cyan-200"
            @click="startReply(thread.id)"
          >
            <Reply class="h-3.5 w-3.5" />
            Reply
          </button>
        </div>
      </div>
    </div>
  </Card>
</template>

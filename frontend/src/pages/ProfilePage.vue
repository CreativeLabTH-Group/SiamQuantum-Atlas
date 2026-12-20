<script setup lang="ts">
import { watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthUserQuery, type AuthUser } from '@/api/queries'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'

const router = useRouter()
const { data: authUser, isLoading } = useAuthUserQuery()

function getUserHandle(user: AuthUser): string | null {
  const top = (user as AuthUser & { handle?: string | null }).handle
  if (typeof top === 'string' && top) return top
  const prof = user.profile?.handle
  return typeof prof === 'string' && prof ? prof : null
}

watch(
  [authUser, isLoading],
  ([user, loading]) => {
    if (loading || user === undefined) return
    if (!user) {
      router.replace('/login')
      return
    }
    const handle = getUserHandle(user)
    if (handle) {
      router.replace(`/u/${encodeURIComponent(handle)}`)
    } else {
      router.replace(`/researchers/${encodeURIComponent(user.id)}`)
    }
  },
  { immediate: true }
)
</script>

<template>
  <PageShell>
    <div class="max-w-3xl mx-auto py-12 space-y-4">
      <Skeleton class="h-8 w-48" />
      <Skeleton class="h-44 w-full rounded-2xl" />
    </div>
  </PageShell>
</template>

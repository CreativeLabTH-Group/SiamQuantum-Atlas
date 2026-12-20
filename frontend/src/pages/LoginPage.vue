<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthUserQuery } from '@/api/queries'
import AuthMenu from '@/components/auth/AuthMenu.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'

const route = useRoute()
const router = useRouter()
const { data: authUser, isPending: authPending } = useAuthUserQuery()

const initialMode = computed<'login' | 'register' | 'forgot' | 'reset'>(() => {
  const q = route.query.mode
  if (q === 'register' || q === 'forgot' || q === 'reset') return q
  return 'login'
})

const initialToken = computed(() =>
  typeof route.query.token === 'string' ? route.query.token : ''
)

watch(
  authUser,
  (user) => {
    if (!user) return
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/home'
    router.replace(redirect === '/login' ? '/home' : redirect)
  },
  { immediate: true }
)
</script>

<template>
  <PageShell>
    <div class="flex min-h-[60vh] w-full items-center justify-center">
      <Skeleton v-if="authPending" class="h-[420px] w-full max-w-md rounded-2xl" />
      <AuthMenu
        v-else
        variant="profile"
        auto-open
        hide-trigger
        :initial-mode="initialMode"
        :initial-token="initialToken"
        @close="router.replace('/home')"
      />
    </div>
  </PageShell>
</template>

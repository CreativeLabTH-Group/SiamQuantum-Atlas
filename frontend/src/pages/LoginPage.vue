<script setup lang="ts">
import { watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthUserQuery } from '@/api/queries'
import AuthMenu from '@/components/auth/AuthMenu.vue'
import PageShell from '@/components/ui/PageShell.vue'

const route = useRoute()
const router = useRouter()
const { data: authUser } = useAuthUserQuery()

watch(
  authUser,
  (user) => {
    if (!user) return
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/dashboard'
    router.replace(redirect === '/login' ? '/dashboard' : redirect)
  },
  { immediate: true }
)
</script>

<template>
  <PageShell>
    <div class="flex min-h-[60vh] w-full items-center justify-center">
      <AuthMenu variant="profile" auto-open hide-trigger @close="router.replace('/database')" />
    </div>
  </PageShell>
</template>

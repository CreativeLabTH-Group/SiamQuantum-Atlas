<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowLeft } from 'lucide-vue-next'
import { useAuthUserQuery, type AuthUser } from '@/api/queries'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
import SettingsTabs from '@/components/SettingsTabs.vue'
import { t } from '@/composables/useLocale'

defineProps<{
  active: 'profile' | 'api-tokens'
  title: string
  description: string
}>()

const { data: authUser } = useAuthUserQuery()

function extractString(obj: Record<string, unknown> | null | undefined, key: string): string {
  const value = obj?.[key]
  return typeof value === 'string' ? value : ''
}

function getUserHandle(user: AuthUser | null | undefined): string {
  if (!user) return ''
  const top = (user as AuthUser & { handle?: string | null }).handle
  if (typeof top === 'string' && top) return top
  return extractString(user.profile, 'handle')
}

const backToProfilePath = computed(() => {
  const handle = getUserHandle(authUser.value)
  if (handle) return `/u/${encodeURIComponent(handle)}`
  if (authUser.value?.id) return `/researchers/${encodeURIComponent(authUser.value.id)}`
  return '/profile'
})
</script>

<template>
  <PageShell>
    <div class="mb-4">
      <RouterLink
        :to="backToProfilePath"
        class="inline-flex items-center gap-1.5 text-sm font-medium text-secondary hover:text-primary no-underline transition-colors"
      >
        <ArrowLeft class="w-4 h-4" />
        <span>{{ t('Back to profile') }}</span>
      </RouterLink>
    </div>

    <PageHeader :title="title" :description="description" />

    <SettingsTabs :active="active" />

    <div class="max-w-5xl space-y-6">
      <slot />
    </div>
  </PageShell>
</template>

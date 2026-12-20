<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { t } from '@/composables/useLocale'

defineProps<{
  active: 'profile' | 'api-tokens'
}>()
</script>

<template>
  <nav
    class="mb-6 flex items-center gap-7 overflow-x-auto border-b border-white/[0.10] no-scrollbar"
    :aria-label="t('Settings')"
  >
    <RouterLink
      to="/settings/profile"
      class="relative flex items-center gap-1.5 whitespace-nowrap pb-3.5 pt-2 text-[14px] leading-5 no-underline transition-colors duration-150"
      :class="
        active === 'profile'
          ? 'font-semibold text-white'
          : 'font-normal text-sqa-text-secondary hover:text-white'
      "
    >
      {{ t('Profile') }}
      <span
        v-if="active === 'profile'"
        class="absolute bottom-0 left-0 right-0 h-[3px] rounded-t-full bg-white"
      />
    </RouterLink>

    <RouterLink
      to="/settings/api-tokens"
      class="relative flex items-center gap-1.5 whitespace-nowrap pb-3.5 pt-2 text-[14px] leading-5 no-underline transition-colors duration-150"
      :class="
        active === 'api-tokens'
          ? 'font-semibold text-white'
          : 'font-normal text-sqa-text-secondary hover:text-white'
      "
    >
      {{ t('API Tokens') }}
      <span
        v-if="active === 'api-tokens'"
        class="absolute bottom-0 left-0 right-0 h-[3px] rounded-t-full bg-white"
      />
    </RouterLink>
  </nav>
</template>

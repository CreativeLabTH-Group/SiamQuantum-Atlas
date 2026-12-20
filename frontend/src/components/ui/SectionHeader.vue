<script setup lang="ts">
import type { Component } from 'vue'
import Skeleton from '@/components/ui/Skeleton.vue'

withDefaults(
  defineProps<{
    icon: Component
    title: string
    description?: string
    count?: number | string | null
    loading?: boolean
  }>(),
  {
    description: '',
    count: null,
    loading: false,
  }
)
</script>

<template>
  <div
    class="py-5 mb-4 flex items-start gap-3"
    :aria-busy="loading ? 'true' : undefined"
  >
    <template v-if="loading">
      <Skeleton height="h-5" width="w-5" />
      <div class="min-w-0 flex-1 space-y-2" aria-hidden="true">
        <Skeleton height="h-5" width="w-56 max-w-full" />
        <Skeleton height="h-4" width="w-[26rem] max-w-full" />
      </div>
    </template>

    <template v-else>
      <component :is="icon" class="mt-0.5 h-5 w-5 shrink-0 text-white" aria-hidden="true" />
      <div class="min-w-0">
        <h2 class="m-0 text-lg font-medium tracking-tight text-primary">
          {{ title }}
          <span
            v-if="count !== null && count !== undefined"
            class="text-[14px] font-normal text-sqa-text-muted tabular-nums"
          >
            · {{ count }}
          </span>
        </h2>
        <p v-if="description" class="mt-0.5 mb-0 text-[13px] text-secondary">
          {{ description }}
        </p>
      </div>
    </template>
  </div>
</template>

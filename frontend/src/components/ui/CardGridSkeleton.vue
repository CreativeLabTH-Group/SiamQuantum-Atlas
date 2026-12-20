<script setup lang="ts">
import Skeleton from '@/components/ui/Skeleton.vue'

withDefaults(
  defineProps<{
    count?: number
    cardClass?: string
  }>(),
  {
    count: 8,
    cardClass: 'h-64',
  }
)
</script>

<template>
  <div
    class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8"
    aria-busy="true"
    aria-hidden="true"
  >
    <Skeleton
      v-for="n in count"
      :key="n"
      variant="card"
      :class="[cardClass, 'rounded-2xl border border-subtle']"
    />
  </div>
</template>

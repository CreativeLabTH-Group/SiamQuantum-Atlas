<script setup lang="ts">
import { computed } from 'vue'
import { Clock } from 'lucide-vue-next'
import { t } from '@/composables/useLocale'

const props = defineProps<{
  provider?: 'youtube' | 'vimeo' | null
  videoId?: string | null
  title?: string
  durationMinutes?: number | null
}>()

const embedSrc = computed(() => {
  if (!props.provider || !props.videoId) return null
  if (props.provider === 'youtube') {
    return `https://www.youtube-nocookie.com/embed/${props.videoId}?rel=0`
  }
  if (props.provider === 'vimeo') {
    return `https://player.vimeo.com/video/${props.videoId}`
  }
  return null
})
</script>

<template>
  <div v-if="embedSrc" class="mb-8">
    <div class="aspect-video w-full rounded-xl overflow-hidden bg-surface-card">
      <iframe
        :src="embedSrc"
        loading="lazy"
        :title="title || t('Lesson video')"
        allow="accelerometer; encrypted-media; picture-in-picture; fullscreen"
        referrerpolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
        class="h-full w-full border-0"
      />
    </div>
    <div
      v-if="durationMinutes"
      class="mt-2.5 flex items-center gap-1.5 text-[13px] text-sqa-text-muted font-sans tabular-nums"
    >
      <Clock class="h-3.5 w-3.5" />
      <span>{{ t('{minutes} min', { minutes: durationMinutes }) }}</span>
    </div>
  </div>
</template>

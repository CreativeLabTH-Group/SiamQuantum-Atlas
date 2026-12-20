<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    src?: string | null
    alt?: string
    kind: 'competition' | 'course' | 'dataset' | 'model' | 'notebook' | 'team'
    seed?: string | number
    containerClass?: string
    imgClass?: string
    scrim?: boolean
  }>(),
  {
    src: null,
    alt: '',
    seed: 'qatlas',
    containerClass: 'aspect-[16/9] w-full',
    imgClass: '',
    scrim: true,
  }
)

const FALLBACK_COVERS: Record<string, string> = {
  competition: '/covers/competitions.jpg',
  course: '/covers/courses.jpg',
  dataset: '/covers/datasets.jpg',
  model: '/covers/models.jpg',
  notebook: '/covers/notebooks.jpg',
  team: '/covers/courses.jpg',
}

const imageFailed = ref(false)
watch(
  () => props.src,
  () => {
    imageFailed.value = false
  }
)

const fallbackSrc = computed(() => FALLBACK_COVERS[props.kind] || '/covers/datasets.jpg')
const resolvedSrc = computed(() => {
  if (props.src && !imageFailed.value) return props.src
  return fallbackSrc.value
})
const objectPositionClass = computed(() => {
  if (props.kind === 'notebook' || resolvedSrc.value.endsWith('/covers/notebooks.jpg')) {
    return 'object-bottom'
  }
  return 'object-center'
})

function handleError() {
  if (!imageFailed.value && props.src) {
    imageFailed.value = true
  }
}
</script>

<template>
  <div
    class="relative shrink-0 overflow-hidden bg-[#0D0907] select-none"
    :class="containerClass"
  >
    <img
      :src="resolvedSrc"
      :alt="alt"
      loading="lazy"
      decoding="async"
      class="h-full w-full object-cover"
      :class="[objectPositionClass, imgClass]"
      @error="handleError"
    />
    <div
      v-if="scrim"
      class="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D0907]/90 via-transparent to-transparent"
      aria-hidden="true"
    />
  </div>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { ArrowRight } from 'lucide-vue-next'
import { t } from '@/composables/useLocale'

withDefaults(
  defineProps<{
    title: string
    description?: string
    learnMoreTo?: string
    image: string
    imageAlt?: string
    imagePosition?: string
  }>(),
  {
    imagePosition: 'object-center',
  }
)
</script>

<template>
  <section class="rounded-2xl overflow-hidden bg-surface-card grid grid-cols-1 lg:grid-cols-12 mb-8">
    <div class="lg:col-span-7 px-4 sm:px-6 lg:px-8 py-5 sm:py-7 flex flex-col justify-center">
      <h1 class="text-2xl sm:text-[28px] lg:text-[32px] font-semibold text-primary tracking-tight leading-tight m-0">
        {{ title }}
      </h1>
      <p v-if="description" class="mt-2.5 max-w-xl text-[14px] leading-6 text-secondary mb-0">
        {{ description }}
        <RouterLink
          v-if="learnMoreTo"
          :to="learnMoreTo"
          class="inline-flex items-center gap-1 ml-1.5 text-[13px] font-medium text-accent hover:underline no-underline align-baseline"
        >
          <span>{{ t('Learn more') }}</span>
          <ArrowRight class="w-3.5 h-3.5" />
        </RouterLink>
      </p>
      <div v-else-if="learnMoreTo" class="mt-2.5">
        <RouterLink
          :to="learnMoreTo"
          class="inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline no-underline"
        >
          <span>{{ t('Learn more') }}</span>
          <ArrowRight class="w-3.5 h-3.5" />
        </RouterLink>
      </div>
      <!-- #actions is buttons-only: never place <Badge> or count pills here; counts belong in the section header above the grid. -->
      <div v-if="$slots.actions" class="mt-5 sm:mt-6 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 [&>*]:w-full sm:[&>*]:w-auto [&_button]:min-h-10 [&_button]:w-full sm:[&_button]:w-auto">
        <slot name="actions" />
      </div>
    </div>

    <div class="lg:col-span-5 relative hidden sm:block sm:min-h-[180px] lg:min-h-[220px] bg-surface">
      <img
        :src="image"
        :alt="imageAlt || title"
        class="w-full h-full object-cover"
        :class="imagePosition"
        decoding="async"
      />
    </div>
  </section>
</template>

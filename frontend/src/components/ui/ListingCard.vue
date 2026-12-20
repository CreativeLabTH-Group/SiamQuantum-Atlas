<script setup lang="ts">
withDefaults(
  defineProps<{
    hoverable?: boolean
    customClass?: string
    bodyClass?: string
    footerClass?: string
  }>(),
  {
    hoverable: true,
    customClass: '',
    bodyClass: '',
    footerClass: '',
  }
)
</script>

<template>
  <div
    class="flex flex-col h-full overflow-hidden rounded-2xl border border-subtle bg-page text-primary"
    :class="[
      hoverable
        ? 'transition-[border-color,box-shadow] duration-200 hover:border-border-strong hover:shadow-[0_14px_34px_-10px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,255,255,0.08)]'
        : '',
      customClass,
    ]"
  >
    <slot name="cover" />
    <div class="flex-1 flex flex-col px-4 pt-4 pb-3" :class="bodyClass">
      <slot />
    </div>
    <div
      v-if="$slots.footer"
      class="border-t border-subtle px-4 py-3 flex items-center justify-between gap-2 text-xs text-secondary"
      :class="footerClass"
    >
      <slot name="footer" />
    </div>
  </div>
</template>

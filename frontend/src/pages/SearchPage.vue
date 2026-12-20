<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import SearchOverlay from '@/components/SearchOverlay.vue'

const route = useRoute()
const initialQuery = computed(() => String(route.query.q || ''))
</script>

<template>
  <SearchOverlay mode="page" :initial-query="initialQuery" />
</template>

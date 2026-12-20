<script setup lang="ts">
import { ref, computed } from 'vue'
import { useNetworkGraphQuery, type NetworkData, type NetworkNode, type NetworkLink } from '@/api/queries'
import NetworkGraph from '@/components/NetworkGraph.vue'
import Alert from '@/components/ui/Alert.vue'
import Button from '@/components/ui/Button.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { t } from '@/composables/useLocale'

const { data: graphData, isPending, isError, error, refetch } = useNetworkGraphQuery()
const graphRef = ref<any>(null)

const selectedDomain = ref('all')
const selectedNode = ref<any | null>(null)
const showAllNodes = ref(false)

const domains = computed(() => [
  { id: 'all', label: t('All Domains') },
  { id: 'qkd', label: t('QKD & Cryptography') },
  { id: 'computing', label: t('Quantum Computing') },
  { id: 'sensing', label: t('Quantum Sensing') },
  { id: 'policy', label: t('National Policy') },
])

function nodeGroupLabel(group: string): string {
  switch (group.toLowerCase()) {
    case 'computing':
      return t('Quantum Computing')
    case 'fundamentals':
      return t('Quantum Fundamentals')
    case 'education':
      return t('Quantum Education')
    case 'policy':
      return t('Policy & Industry')
    case 'qkd':
      return t('QKD & Cryptography')
    case 'materials':
      return t('Materials & Sensing')
    case 'sensing':
      return t('Quantum Sensing')
    case 'not_applicable':
      return t('Not applicable')
    default:
      return group
  }
}

const baseGraphData = computed<NetworkData>(() => {
  if (!graphData.value) {
    return { nodes: [], links: [] }
  }

  if (selectedDomain.value === 'all') {
    return graphData.value
  }

  const filteredNodes = graphData.value.nodes.filter(
    (n: NetworkNode) => n.group?.toLowerCase() === selectedDomain.value || n.category?.toLowerCase() === selectedDomain.value
  )
  const nodeIds = new Set(filteredNodes.map((n: NetworkNode) => n.id))

  const filteredLinks = graphData.value.links.filter(
    (l: NetworkLink) => nodeIds.has(typeof l.source === 'object' ? l.source.id : l.source) &&
           nodeIds.has(typeof l.target === 'object' ? l.target.id : l.target)
  )

  return {
    nodes: filteredNodes,
    links: filteredLinks,
  }
})

const filteredGraphData = computed<NetworkData>(() => {
  const base = baseGraphData.value
  if (showAllNodes.value) return base

  const degree = new Map<string, number>()
  for (const node of base.nodes) degree.set(node.id, 0)
  for (const link of base.links) {
    const source = typeof link.source === 'object' ? link.source.id : link.source
    const target = typeof link.target === 'object' ? link.target.id : link.target
    degree.set(source, (degree.get(source) ?? 0) + 1)
    degree.set(target, (degree.get(target) ?? 0) + 1)
  }

  const coreNodes = base.nodes.filter((node) => (degree.get(node.id) ?? 0) >= 2)
  const coreIds = new Set(coreNodes.map((node) => node.id))
  const adjacency = new Map<string, Set<string>>()
  for (const node of coreNodes) adjacency.set(node.id, new Set())

  for (const link of base.links) {
    const source = typeof link.source === 'object' ? link.source.id : link.source
    const target = typeof link.target === 'object' ? link.target.id : link.target
    if (!coreIds.has(source) || !coreIds.has(target)) continue
    adjacency.get(source)?.add(target)
    adjacency.get(target)?.add(source)
  }

  const visited = new Set<string>()
  let largestComponent = new Set<string>()

  for (const node of coreNodes) {
    if (visited.has(node.id)) continue
    const component = new Set<string>()
    const stack = [node.id]
    visited.add(node.id)
    while (stack.length) {
      const current = stack.pop()
      if (!current) continue
      component.add(current)
      for (const neighbor of adjacency.get(current) ?? []) {
        if (visited.has(neighbor)) continue
        visited.add(neighbor)
        stack.push(neighbor)
      }
    }
    if (component.size > largestComponent.size) largestComponent = component
  }

  const nodes = coreNodes.filter((node) => largestComponent.has(node.id))
  const links = base.links.filter((link) => {
    const source = typeof link.source === 'object' ? link.source.id : link.source
    const target = typeof link.target === 'object' ? link.target.id : link.target
    return largestComponent.has(source) && largestComponent.has(target)
  })

  return { nodes, links }
})

function onNodeClick(node: any) {
  selectedNode.value = node
}
</script>

<template>
  <div class="h-full w-full relative overflow-hidden bg-page">
    <!-- 1. isPending -->
    <div v-if="isPending" class="relative h-full w-full overflow-hidden bg-page p-6" aria-busy="true">
      <div class="absolute inset-0 flex items-center justify-center">
        <Skeleton variant="circle" width="w-[min(55vh,55vw)]" height="h-[min(55vh,55vw)]" />
      </div>
      <div class="absolute left-5 top-5 hidden w-72 space-y-3 rounded-md border border-subtle bg-surface p-4 md:block">
        <Skeleton height="h-4" width="w-24" />
        <Skeleton height="h-10" width="w-full" />
        <Skeleton height="h-10" width="w-full" />
        <Skeleton height="h-10" width="w-full" />
      </div>
      <div class="absolute right-5 top-5 hidden w-80 space-y-2 rounded-md border border-subtle bg-surface p-4 lg:block">
        <Skeleton height="h-4" width="w-32" />
        <Skeleton v-for="i in 3" :key="i" height="h-14" width="w-full" />
      </div>
    </div>

    <!-- 2. isError -->
    <div v-else-if="isError" class="h-full w-full flex flex-col items-center justify-center p-8 bg-page">
      <div class="max-w-md w-full space-y-4 text-center">
        <Alert variant="danger" :title="t('Network Graph Engine Error')">
          {{ error?.message || t('Failed to initialize force layout.') }}
        </Alert>
        <Button variant="primary" @click="() => refetch()">
          {{ t('Retry Graph Engine') }}
        </Button>
      </div>
    </div>

    <!-- 3. Active Fullscreen 2D Canvas (Zero Card, Zero Padding, Zero Gap) -->
    <div v-else class="h-full w-full relative overflow-hidden">
      <!-- Fullscreen 2D Graph Canvas -->
      <NetworkGraph
        ref="graphRef"
        :nodes="filteredGraphData.nodes"
        :links="filteredGraphData.links"
        class="w-full h-full"
        @node-click="onNodeClick"
      />

      <!-- Node Inspection Side Sheet -->
      <transition
        enter-active-class="transition duration-300 ease-out"
        enter-from-class="opacity-0 translate-y-8"
        enter-to-class="opacity-100 translate-y-0"
        leave-active-class="transition duration-200 ease-in"
        leave-from-class="opacity-100 translate-y-0"
        leave-to-class="opacity-0 translate-y-8"
      >
        <div
          v-if="selectedNode"
          class="absolute bottom-[calc(env(safe-area-inset-bottom)+1rem)] left-4 right-4 z-20 flex max-h-[60%] flex-col justify-between rounded-md border border-subtle bg-surface p-5 text-primary shadow-popover md:bottom-5 md:left-auto md:right-5 md:max-h-[calc(100%-6rem)] md:w-96"
        >
          <button
            type="button"
            :aria-label="t('Close')"
            class="absolute right-4 top-4 z-10 h-10 w-10 rounded-full border border-subtle bg-surface-hover hover:bg-page text-secondary hover:text-primary flex items-center justify-center text-xs transition-colors cursor-pointer"
            @click="selectedNode = null"
          >
            ✕
          </button>

          <div class="min-h-0 space-y-3.5 overflow-y-auto pr-1">
            <div>
              <h3 class="pr-10 text-base font-semibold text-primary leading-snug m-0">
                {{ selectedNode.label || selectedNode.id }}
              </h3>
              <p class="text-xs text-muted mt-0.5 m-0">{{ t('Entity ID:') }} {{ selectedNode.id }}</p>
            </div>

            <div class="grid grid-cols-2 gap-2 text-xs bg-page border border-subtle p-2.5 rounded-sm">
              <div class="space-y-0.5">
                <span class="text-xs text-muted">{{ t('Centrality') }}</span>
                <span class="text-accent font-semibold text-sm block tabular-nums">{{ selectedNode.val || 1 }}</span>
              </div>
              <div v-if="selectedNode.group" class="space-y-0.5">
                <span class="text-xs text-muted">{{ t('Domain') }}</span>
                <span class="text-success font-semibold text-sm block">{{ nodeGroupLabel(selectedNode.group) }}</span>
              </div>
            </div>

            <div class="space-y-1.5">
              <span class="text-xs text-secondary font-medium">{{ t('Discourse Context') }}</span>
              <p class="text-xs text-secondary leading-relaxed bg-page border border-subtle p-2.5 rounded-sm m-0">
                {{ t('This concept is extracted from subject–relation–object triplets in the current corpus. Select Browse Related Sources to inspect the evidence.') }}
              </p>
            </div>
          </div>

          <div class="pt-3">
            <router-link
              :to="{ path: '/database', query: { q: selectedNode.label || selectedNode.id } }"
              class="w-full min-h-10 py-2 px-3 rounded-sm bg-accent hover:bg-accent-hover text-white font-medium text-xs text-center transition-colors flex items-center justify-center gap-1.5 no-underline cursor-pointer"
            >
              {{ t('Browse Related Sources ↗') }}
            </router-link>
          </div>
        </div>
      </transition>

      <div
        v-if="!selectedNode"
        class="absolute bottom-[calc(env(safe-area-inset-bottom)+1rem)] left-4 right-4 z-20 rounded-md border border-subtle bg-surface p-1 shadow-popover md:bottom-5 md:left-5 md:right-auto"
      >
        <Button
          variant="ghost"
          size="sm"
          class="w-full min-h-10 md:w-auto"
          @click="showAllNodes = !showAllNodes"
        >
          {{ showAllNodes ? t('Core network only') : t('Show all nodes') }}
        </Button>
      </div>

    </div>
  </div>
</template>

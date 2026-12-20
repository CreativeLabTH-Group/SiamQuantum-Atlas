<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import type { GraphNode, GraphLink } from '@/types'
import { getCanvasColor } from '@/lib/utils'

const props = defineProps<{
  nodes: GraphNode[]
  links: GraphLink[]
}>()

const emit = defineEmits<{
  (e: 'node-click', node: GraphNode): void
  (e: 'link-click', link: GraphLink): void
}>()

const containerRef = ref<HTMLDivElement | null>(null)
let graphInstance: any = null
let resizeObserver: ResizeObserver | null = null
let resizeFrame = 0
let pendingSize: { width: number; height: number } | null = null
let disposed = false

function readThemeColor(token: string, fallback: string) {
  if (typeof document === 'undefined') return fallback
  return getComputedStyle(document.documentElement).getPropertyValue(token).trim() || fallback
}

function graphPalette() {
  const canvas = getCanvasColor()
  return {
    high: readThemeColor('--sqa-text-primary', canvas),
    medium: readThemeColor('--sqa-blue', canvas),
    low: readThemeColor('--sqa-blue-hover', canvas),
    deep: readThemeColor('--sqa-blue-active', canvas),
    link: readThemeColor('--sqa-blue-subtle', canvas),
  }
}

function getClonedData() {
  return {
    nodes: (props.nodes || []).map((n) => ({ ...n })),
    links: (props.links || []).map((l) => ({
      ...l,
      source: typeof l.source === 'object' ? l.source.id : l.source,
      target: typeof l.target === 'object' ? l.target.id : l.target,
    })),
  }
}

async function initGraph() {
  if (!containerRef.value) return

  const ForceGraph: any = (await import('force-graph')).default
  const container = containerRef.value
  if (!container || disposed) return

  if (graphInstance) {
    graphInstance._destructor?.()
    graphInstance = null
  }
  resizeObserver?.disconnect()
  resizeObserver = null

  const width = Math.max(1, container.clientWidth)
  const height = Math.max(1, container.clientHeight)
  const compact = width < 768
  const palette = graphPalette()

  graphInstance = ForceGraph()(container)
    .backgroundColor(getCanvasColor())
    .width(width)
    .height(height)
    .nodeId('id')
    .nodeLabel('label')
    .nodeVal((node: GraphNode) => Math.min(Number(node.val ?? 1), compact ? 8 : 14))
    .nodeRelSize(compact ? 2.2 : 3.2)
    .nodeColor((node: GraphNode) => {
      const value = Number(node.val ?? 1)
      if (value >= 20) return palette.high
      if (value >= 8) return palette.medium
      if (value >= 3) return palette.low
      return palette.deep
    })
    .linkSource('source')
    .linkTarget('target')
    .linkLabel('label')
    .linkColor(() => palette.link)
    .linkWidth(0.9)
    .cooldownTicks(300)
    .cooldownTime(6000)
    .d3AlphaDecay(0.014)
    .d3VelocityDecay(0.25)
    .onNodeClick((node: GraphNode) => {
      emit('node-click', node)
    })
    .onLinkClick((link: GraphLink) => {
      emit('link-click', link)
    })
    .onEngineStop(() => {
      graphInstance?.zoomToFit(600, 72)
    })
    .graphData(getClonedData())

  resizeObserver = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const { width: w, height: h } = entry.contentRect
      if (w <= 0 || h <= 0) continue
      pendingSize = { width: Math.max(1, Math.floor(w)), height: Math.max(1, Math.floor(h)) }
      if (resizeFrame) continue
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0
        const size = pendingSize
        pendingSize = null
        if (!graphInstance || !size) return
        graphInstance.width(size.width).height(size.height)
      })
    }
  })
  resizeObserver.observe(container)
}

watch(
  () => [props.nodes?.length, props.links?.length],
  () => {
    if (graphInstance && props.nodes && props.links) {
      graphInstance.graphData(getClonedData())
    }
  }
)

function zoomIn() {
  if (!graphInstance) return
  graphInstance.zoom(graphInstance.zoom() * 1.35, 250)
}

function zoomOut() {
  if (!graphInstance) return
  graphInstance.zoom(graphInstance.zoom() / 1.35, 250)
}

function resetView() {
  graphInstance?.zoomToFit(500, 72)
}

defineExpose({ zoomIn, zoomOut, resetView })

onMounted(() => {
  initGraph()
})

onUnmounted(() => {
  disposed = true
  if (resizeFrame) cancelAnimationFrame(resizeFrame)
  resizeFrame = 0
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
  if (graphInstance) {
    graphInstance._destructor?.()
    graphInstance = null
  }
  pendingSize = null
})
</script>

<template>
  <div ref="containerRef" class="graph-enter relative h-full min-h-0 w-full min-w-0 overflow-hidden bg-page" />
</template>

<style scoped>
.graph-enter {
  animation: graph-enter 700ms cubic-bezier(0.2, 0, 0, 1) both;
}

.graph-enter :deep(canvas) {
  display: block;
  max-width: 100%;
  max-height: 100%;
}

.graph-enter :deep(.float-tooltip-kap) {
  max-width: min(16rem, calc(100% - 1rem));
  white-space: normal;
  overflow-wrap: anywhere;
  color: var(--sqa-text-primary);
  background: var(--sqa-surface-elevated);
  border: 1px solid var(--sqa-border);
  border-radius: var(--sqa-radius-sm);
  box-shadow: var(--sqa-shadow-overlay);
}

@keyframes graph-enter {
  from {
    opacity: 0;
    transform: scale(0.985);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .graph-enter {
    animation: none !important;
  }
}
</style>

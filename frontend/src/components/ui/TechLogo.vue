<script setup lang="ts">
import { computed } from 'vue'
import arxivLogo from '@/assets/logos/arxiv.svg'
import cppLogo from '@/assets/logos/cplusplus.svg'
import githubLogo from '@/assets/logos/github.svg'
import huggingfaceLogo from '@/assets/logos/huggingface.svg'
import javascriptLogo from '@/assets/logos/javascript.svg'
import jupyterLogo from '@/assets/logos/jupyter.svg'
import mediumLogo from '@/assets/logos/medium.svg'
import numpyLogo from '@/assets/logos/numpy.svg'
import pythonLogo from '@/assets/logos/python.svg'
import pytorchLogo from '@/assets/logos/pytorch.svg'
import qiskitLogo from '@/assets/logos/qiskit.svg'
import rustLogo from '@/assets/logos/rust.svg'
import tensorflowLogo from '@/assets/logos/tensorflow.svg'
import typescriptLogo from '@/assets/logos/typescript.svg'
import youtubeLogo from '@/assets/logos/youtube.svg'

const props = withDefaults(
  defineProps<{
    name?: string | null
    variant?: 'tile' | 'chip' | 'icon' | 'mono'
    showLabel?: boolean
  }>(),
  {
    name: '',
    variant: 'tile',
    showLabel: true,
  }
)

const LOGO_MAP: Record<string, string> = {
  python: pythonLogo,
  typescript: typescriptLogo,
  javascript: javascriptLogo,
  jupyter: jupyterLogo,
  rust: rustLogo,
  cpp: cppLogo,
  qiskit: qiskitLogo,
  pytorch: pytorchLogo,
  numpy: numpyLogo,
  tensorflow: tensorflowLogo,
  youtube: youtubeLogo,
  github: githubLogo,
  arxiv: arxivLogo,
  huggingface: huggingfaceLogo,
  medium: mediumLogo,
}

const canonical = computed(() => {
  const s = (props.name || '').trim().toLowerCase()
  if (!s) return ''
  if (s === 'py' || s.includes('python')) return 'python'
  if (s === 'ts' || s.includes('typescript')) return 'typescript'
  if (s === 'js' || s.includes('javascript')) return 'javascript'
  if (s.includes('jupyter') || s.includes('ipynb')) return 'jupyter'
  if (s === 'rs' || s === 'rust') return 'rust'
  if (s === 'c++' || s === 'cpp') return 'cpp'
  if (s.includes('qiskit')) return 'qiskit'
  if (s.includes('pytorch') || s === 'torch') return 'pytorch'
  if (s.includes('numpy')) return 'numpy'
  if (s.includes('tensorflow') || s === 'tf') return 'tensorflow'
  if (s.includes('youtube')) return 'youtube'
  if (s.includes('github')) return 'github'
  if (s.includes('arxiv')) return 'arxiv'
  if (s.includes('hugging') || s === 'hf') return 'huggingface'
  if (s.includes('medium')) return 'medium'
  return ''
})

const logoSrc = computed(() => (canonical.value ? LOGO_MAP[canonical.value] : ''))
const displayLabel = computed(() => (props.name || '').trim())
const iconSizeClass = computed(() => (props.variant === 'chip' ? 'h-5 w-5' : 'h-6 w-6'))
</script>

<template>
  <span
    v-if="logoSrc && variant === 'mono'"
    :title="displayLabel"
    :aria-label="displayLabel"
    class="inline-block h-3.5 w-3.5 shrink-0 bg-white"
    :style="{
      WebkitMaskImage: `url(${logoSrc})`,
      maskImage: `url(${logoSrc})`,
      WebkitMaskRepeat: 'no-repeat',
      maskRepeat: 'no-repeat',
      WebkitMaskPosition: 'center',
      maskPosition: 'center',
      WebkitMaskSize: 'contain',
      maskSize: 'contain',
    }"
  />

  <span
    v-else-if="logoSrc"
    :title="displayLabel"
    :aria-label="displayLabel"
    :class="
      variant === 'tile'
        ? 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-surface-elevated'
        : variant === 'chip'
          ? 'inline-flex shrink-0 items-center gap-1.5 rounded-sm bg-surface-card border border-subtle px-2 py-0.5 font-mono text-xs text-secondary'
          : 'inline-flex shrink-0 items-center justify-center'
    "
  >
    <img
      :src="logoSrc"
      :alt="displayLabel"
      :class="iconSizeClass"
      class="shrink-0 object-contain brightness-0 invert"
      loading="lazy"
    />
    <span v-if="variant === 'chip' && showLabel" class="truncate">{{ displayLabel }}</span>
  </span>

  <!-- Fallback mono badge when no official SVG logo is mapped -->
  <span
    v-else-if="displayLabel && variant !== 'mono'"
    :title="displayLabel"
    class="inline-flex shrink-0 items-center rounded-sm bg-surface-card border border-subtle px-2 py-0.5 font-mono text-xs text-secondary"
  >
    {{ displayLabel }}
  </span>
</template>

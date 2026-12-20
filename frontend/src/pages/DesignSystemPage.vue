<script setup lang="ts">
import { computed, ref } from 'vue'
import { Search, Plus, Check, X, Layers, Sidebar, PanelTop, Smartphone } from 'lucide-vue-next'
import Badge from '@/components/ui/Badge.vue'
import HexBadge from '@/components/ui/HexBadge.vue'
import PageShell from '@/components/ui/PageShell.vue'
import { getTagVariant } from '@/lib/tagStyle'
import { t } from '@/composables/useLocale'

const hexRef = (code: string) => String.fromCharCode(35) + code

interface ColorToken {
  name: string
  token: string
  hex: string
  proportion: string
  role: string
  swatchClass: string
  borderClass?: string
}

const colorGroups = computed<{ title: string; subtitle: string; items: ColorToken[] }[]>(() => [
  {
    title: t('60% Neutral — Canvas, Surfaces & Borders'),
    subtitle: t('Foundational dark slate layers with 1px structural borders and zero glassmorphism.'),
    items: [
      {
        name: t('Canvas'),
        token: '--sqa-canvas',
        hex: hexRef('0D0907'),
        proportion: '60%',
        role: t('App background, sidebar, and recessed inputs'),
        swatchClass: 'bg-sqa-canvas',
        borderClass: 'border-b border-sqa-border',
      },
      {
        name: t('Surface'),
        token: '--sqa-surface',
        hex: hexRef('0D0907'),
        proportion: '60%',
        role: t('Primary flat card, table, and panel container'),
        swatchClass: 'bg-sqa-surface',
        borderClass: 'border-b border-sqa-border',
      },
      {
        name: t('Surface Elevated'),
        token: '--sqa-surface-elevated',
        hex: hexRef('132038'),
        proportion: '60%',
        role: t('Secondary controls, table headers, and popovers'),
        swatchClass: 'bg-sqa-surface-elevated',
        borderClass: 'border-b border-sqa-border',
      },
      {
        name: t('Border'),
        token: '--sqa-border',
        hex: hexRef('FFFFFF'),
        proportion: '60%',
        role: t('Default 1px card, divider, and input border'),
        swatchClass: 'bg-sqa-border',
      },
      {
        name: t('Border Strong'),
        token: '--sqa-border-strong',
        hex: hexRef('FFFFFF'),
        proportion: '60%',
        role: t('Emphasized dividers and active container edges'),
        swatchClass: 'bg-sqa-border-strong',
      },
    ],
  },
  {
    title: t('Text Hierarchy'),
    subtitle: t('Three calibrated slate-white levels for legible scanning.'),
    items: [
      {
        name: t('Text Primary'),
        token: '--sqa-text-primary',
        hex: hexRef('F1F5F9'),
        proportion: t('Text'),
        role: t('Headings, primary copy, and stat values'),
        swatchClass: 'bg-sqa-text-primary',
      },
      {
        name: t('Text Secondary'),
        token: '--sqa-text-secondary',
        hex: hexRef('94A3B8'),
        proportion: t('Text'),
        role: t('Descriptions, nav links, and table labels'),
        swatchClass: 'bg-sqa-text-secondary',
      },
      {
        name: t('Text Muted'),
        token: '--sqa-text-muted',
        hex: hexRef('64748B'),
        proportion: t('Text'),
        role: t('Placeholders, timestamps, and tertiary captions'),
        swatchClass: 'bg-sqa-text-muted',
      },
    ],
  },
  {
    title: t('30% Primary & 10% Accent'),
    subtitle: t('Siam Blue carries interactive structure; Signal Orange is reserved for key emphasis.'),
    items: [
      {
        name: t('Siam Blue'),
        token: '--sqa-blue',
        hex: hexRef('329DD2'),
        proportion: '30%',
        role: t('Primary actions, active tabs, links, focus rings'),
        swatchClass: 'bg-sqa-blue',
      },
      {
        name: t('Siam Blue Hover'),
        token: '--sqa-blue-hover',
        hex: hexRef('2888B8'),
        proportion: '30%',
        role: t('Hover state for primary interactive controls'),
        swatchClass: 'bg-sqa-blue-hover',
      },
      {
        name: t('Signal Orange'),
        token: '--sqa-orange',
        hex: hexRef('FF4C2B'),
        proportion: '10%',
        role: t('+ Create CTA, active filter highlight, critical badges'),
        swatchClass: 'bg-sqa-orange',
      },
      {
        name: t('Signal Orange Hover'),
        token: '--sqa-orange-hover',
        hex: hexRef('E04022'),
        proportion: '10%',
        role: t('Hover state for Signal Orange CTAs'),
        swatchClass: 'bg-sqa-orange-hover',
      },
    ],
  },
  {
    title: t('Semantic Status (Status Only)'),
    subtitle: t('Strictly reserved for system states, validation, and health indicators — never decorative.'),
    items: [
      {
        name: t('Success'),
        token: '--sqa-success',
        hex: hexRef('10B981'),
        proportion: t('Status only'),
        role: t('Verified provenance, passing checks, online state'),
        swatchClass: 'bg-sqa-success',
      },
      {
        name: t('Warning'),
        token: '--sqa-warning',
        hex: hexRef('F59E0B'),
        proportion: t('Status only'),
        role: t('Pending review, stale sync, caution state'),
        swatchClass: 'bg-sqa-warning',
      },
      {
        name: t('Danger'),
        token: '--sqa-danger',
        hex: hexRef('EF4444'),
        proportion: t('Status only'),
        role: t('Validation errors, failed jobs, destructive actions'),
        swatchClass: 'bg-sqa-danger',
      },
    ],
  },
])

const typeScale = computed(() => [
  {
    role: t('Home H1'),
    size: '44px',
    weight: '400',
    lineHeight: '1.1',
    letterSpacing: '-0.02em',
    font: 'IBM Plex Sans Thai',
    sample: t('A living map of Thai quantum intelligence'),
    sampleClass: 'text-[44px] max-md:text-[32px] font-normal leading-[1.1] tracking-[-0.02em] text-sqa-text-primary',
  },
  {
    role: t('Page H1'),
    size: '36px',
    weight: '400',
    lineHeight: '1.12',
    letterSpacing: '-0.01em',
    font: 'IBM Plex Sans Thai',
    sample: t('Quantum Corpus Database'),
    sampleClass: 'text-[36px] max-md:text-[28px] font-normal leading-[1.12] tracking-[-0.01em] text-sqa-text-primary',
  },
  {
    role: t('Home section H2'),
    size: '32px',
    weight: '400',
    lineHeight: '1.2',
    letterSpacing: '0',
    font: 'IBM Plex Sans Thai',
    sample: t('Explore datasets and benchmarks'),
    sampleClass: 'text-[32px] max-md:text-[24px] font-normal leading-[1.2] text-sqa-text-primary',
  },
  {
    role: t('Section H2'),
    size: '20px–24px',
    weight: '400–500',
    lineHeight: '1.4',
    letterSpacing: '0',
    font: 'IBM Plex Sans Thai',
    sample: t('Core Components & Patterns'),
    sampleClass: 'text-[22px] font-medium leading-[1.4] text-sqa-text-primary',
  },
  {
    role: t('H3'),
    size: '18px',
    weight: '500',
    lineHeight: '1.35',
    letterSpacing: '0',
    font: 'IBM Plex Sans Thai',
    sample: t('Provenance verification pipeline'),
    sampleClass: 'text-[18px] font-medium leading-[1.35] text-sqa-text-primary',
  },
  {
    role: t('Card title'),
    size: '16px',
    weight: '500',
    lineHeight: '1.4',
    letterSpacing: '0',
    font: 'IBM Plex Sans Thai',
    sample: t('Chulalongkorn Quantum Computing Lab'),
    sampleClass: 'text-[16px] font-medium leading-[1.4] text-sqa-text-primary',
  },
  {
    role: t('Body / Nav / Buttons'),
    size: '14px',
    weight: '400–500',
    lineHeight: '1.5',
    letterSpacing: '0',
    font: 'IBM Plex Sans Thai',
    sample: t('Every claim and relationship links back to a primary source you can inspect.'),
    sampleClass: 'text-[14px] font-normal leading-[1.5] text-sqa-text-secondary',
  },
  {
    role: t('Metadata / Pills'),
    size: '12px',
    weight: '500',
    lineHeight: '1.4',
    letterSpacing: '0',
    font: 'IBM Plex Sans Thai',
    sample: t('Updated 2h ago · 14 sources · Verified'),
    sampleClass: 'text-[12px] font-medium leading-[1.4] text-sqa-text-muted',
  },
  {
    role: t('Stats number'),
    size: '24px',
    weight: '400–500',
    lineHeight: '1.2',
    letterSpacing: '-0.01em',
    font: 'JetBrains Mono',
    sample: '1,248.50',
    sampleClass: 'font-mono text-[24px] font-medium leading-[1.2] tabular-nums text-sqa-text-primary',
  },
])

const layoutMetrics = computed(() => [
  { label: t('Card radius'), token: '--sqa-radius-md', value: '10px', className: 'rounded-sqa-md', usage: t('Cards, tables, stat blocks') },
  { label: t('Control radius'), token: '--sqa-radius-sm', value: '6px', className: 'rounded-sqa-sm', usage: t('Buttons, inputs, nav items') },
  { label: t('Panel / Modal radius'), token: '--sqa-radius-lg', value: '14px', className: 'rounded-sqa-lg', usage: t('Dialogs, drawers, popovers') },
  { label: t('Base spacing unit'), token: '--sqa-space-unit', value: '4px', className: 'rounded-sqa-sm', usage: t('All padding, gaps, margins') },
  { label: t('Home section gap'), token: '--sqa-section-gap', value: '40–48px', className: 'rounded-sqa-sm', usage: t('Vertical rhythm between Home sections (44px default)') },
  { label: t('Container max width'), token: '--sqa-container-max', value: '1120px', className: 'rounded-sqa-sm', usage: t('Primary page content shell') },
])

const cssTokens = computed(() => [
  { name: '--sqa-canvas', value: hexRef('0D0907'), usage: t('App & sidebar background') },
  { name: '--sqa-surface', value: hexRef('0D0907'), usage: t('Flat card & table surface') },
  { name: '--sqa-surface-elevated', value: hexRef('132038'), usage: t('Secondary button, table header') },
  { name: '--sqa-surface-hover', value: hexRef('172742'), usage: t('Row & card hover background') },
  { name: '--sqa-border', value: hexRef('FFFFFF'), usage: t('Default 1px structural border') },
  { name: '--sqa-border-strong', value: hexRef('FFFFFF'), usage: t('Focus / emphasized border') },
  { name: '--sqa-text-primary', value: hexRef('F1F5F9'), usage: t('Headings & primary copy') },
  { name: '--sqa-text-secondary', value: hexRef('94A3B8'), usage: t('Descriptions & labels') },
  { name: '--sqa-text-muted', value: hexRef('64748B'), usage: t('Metadata & placeholders') },
  { name: '--sqa-blue', value: hexRef('329DD2'), usage: t('30% primary interactive & links') },
  { name: '--sqa-blue-hover', value: hexRef('2888B8'), usage: t('Primary hover state') },
  { name: '--sqa-blue-active', value: hexRef('22759E'), usage: t('Primary active state') },
  { name: '--sqa-blue-subtle', value: 'rgba(50, 157, 210, 0.12)', usage: t('Selected pill / tint background') },
  { name: '--sqa-orange', value: hexRef('FF4C2B'), usage: t('10% + Create CTA & accent') },
  { name: '--sqa-orange-hover', value: hexRef('E04022'), usage: t('Orange CTA hover state') },
  { name: '--sqa-orange-active', value: hexRef('C4351A'), usage: t('Orange CTA active state') },
  { name: '--sqa-orange-subtle', value: 'rgba(255, 76, 43, 0.14)', usage: t('Orange badge tint') },
  { name: '--sqa-success', value: hexRef('10B981'), usage: t('Status only — verified / pass') },
  { name: '--sqa-warning', value: hexRef('F59E0B'), usage: t('Status only — pending / caution') },
  { name: '--sqa-danger', value: hexRef('EF4444'), usage: t('Status only — error / destructive') },
  { name: '--sqa-font-sans', value: '"IBM Plex Sans Thai", system-ui, sans-serif', usage: t('UI & editorial typography') },
  { name: '--sqa-font-mono', value: '"JetBrains Mono", monospace', usage: t('Stats, IDs, code & tabular data') },
  { name: '--sqa-space-unit', value: '4px', usage: t('Base spacing grid unit') },
  { name: '--sqa-section-gap', value: '44px (40–48px)', usage: t('Home section vertical gap') },
  { name: '--sqa-radius-sm', value: '6px', usage: t('Controls, buttons, inputs') },
  { name: '--sqa-radius-md', value: '10px', usage: t('Cards, stat blocks, tables') },
  { name: '--sqa-radius-lg', value: '14px', usage: t('Panels, modals, drawers') },
  { name: '--sqa-container-max', value: '1120px', usage: t('Max content container width') },
  { name: '--sqa-sidebar-expanded', value: '240px', usage: t('Desktop expanded sidebar') },
  { name: '--sqa-sidebar-collapsed', value: '64px', usage: t('Desktop collapsed icon rail') },
  { name: '--sqa-topbar-height', value: '56px', usage: t('Sticky top navigation bar') },
  { name: '--sqa-shadow-overlay', value: '0 4px 16px rgba(0, 0, 0, 0.35)', usage: t('Modals & popovers only') },
])

const searchSample = ref('')
const activeChip = ref('all')
const filterOptions = computed(() => [
  { id: 'all', label: t('All datasets') },
  { id: 'quantum', label: t('Quantum hardware') },
  { id: 'corpus', label: t('Thai corpus') },
  { id: 'benchmark', label: t('Benchmarks') },
])

const sampleRows = computed(() => [
  { name: 'thai-quantum-corpus-v2', domain: t('Corpus'), records: '14,820', updated: t('2h ago'), status: t('Verified'), tone: 'success' },
  { name: 'cu-photonics-benchmark', domain: t('Benchmark'), records: '3,410', updated: t('1d ago'), status: t('Verified'), tone: 'success' },
  { name: 'nectec-qkd-telemetry', domain: t('Hardware'), records: '892', updated: t('3d ago'), status: t('Pending'), tone: 'warning' },
])

const doRules = computed(() => [
  t('Enforce 60/30/10 color restraint: 60% dark slate, 30% Siam Blue, 10% Signal Orange.'),
  t('Use flat {background} surfaces with 1px {border} borders and 10px card radius.', { background: hexRef('0D0907'), border: hexRef('FFFFFF') }),
  t('Use calm dark-mode heading weights: 400 for H1 (36px/44px) and 400–500 for H2/H3; JetBrains Mono tabular-nums for stats.'),
  t('Keep one plain-case H1 per page (36px on standard pages, 44px on Home) and 40–48px Home section gaps.'),
  t('Reserve semantic colors ({success}, {warning}, {danger}) strictly for status indicators.', { success: hexRef('10B981'), warning: hexRef('F59E0B'), danger: hexRef('EF4444') }),
])

const badgeVariants = [
  'blue',
  'violet',
  'pink',
  'yellow',
  'coral',
  'emerald',
  'danger',
  'neutral',
] as const
const badgeTags = computed(() => [
  { tag: 'Qiskit', label: 'Qiskit' },
  { tag: 'Python', label: 'Python' },
  { tag: 'PennyLane', label: 'PennyLane' },
  { tag: 'QASM', label: 'QASM' },
  { tag: 'Cirq', label: 'Cirq' },
  { tag: 'Apache-2.0', label: 'Apache-2.0' },
  { tag: 'MIT', label: 'MIT' },
  { tag: 'active', label: t('active') },
  { tag: 'private', label: t('private') },
  { tag: 'quantum-computing', label: 'quantum-computing' },
  { tag: 'circuit-synthesis', label: 'circuit-synthesis' },
  { tag: 'beginner', label: t('beginner') },
  { tag: 'intermediate', label: t('intermediate') },
  { tag: 'advanced', label: t('advanced') },
])
const badgeSizes = ['sm', 'md', 'lg'] as const

const hexVariants = ['amber', 'rose', 'emerald', 'indigo', 'siam', 'bronze', 'locked'] as const
const hexPatterns = [
  { pattern: 'rays', variant: 'amber', icon: 'trophy' },
  { pattern: 'grid', variant: 'siam', icon: 'qubit' },
  { pattern: 'waves', variant: 'rose', icon: 'medal' },
] as const
const hexIcons = [
  'trophy',
  'medal',
  'dataset',
  'model',
  'notebook',
  'course',
  'qubit',
  'benchmark',
  'team',
  'star',
] as const
const hexSizes = ['xs', 'sm', 'md', 'lg'] as const

const dontRules = computed(() => [
  t('Do not use glassmorphism, backdrop-blur, or translucent bg-white/[...] overlays.'),
  t('Do not use uppercase eyebrows, numbered section prefixes (01 ·), or decorative gradients.'),
  t('Do not use Signal Orange for body text, large backgrounds, or multiple competing CTAs.'),
  t('Do not use shadows on static cards; reserve --sqa-shadow-overlay for modals and popovers.'),
  t('Do not use legacy teal ({teal}) or bright cyan ({cyan}) tokens anywhere in the app.', { teal: hexRef('0A3A4F'), cyan: hexRef('8fd5ec') }),
])
</script>

<template>
  <PageShell>
    <div class="space-y-10 pb-12">
      <!-- Page Header -->
      <header class="border-b border-sqa-border pb-6">
        <p class="text-[14px] text-sqa-text-secondary">
          {{ t('SiamQuantum Atlas · Product CI v2.0') }}
        </p>
        <h1 class="mt-2 text-[36px] max-md:text-[28px] font-normal leading-[1.12] tracking-[-0.01em] text-sqa-text-primary">
          {{ t('Design system') }}
        </h1>
        <p class="mt-3 max-w-2xl text-[14px] leading-[1.5] text-sqa-text-secondary">
          {{ t('Flat, high-clarity visual language and token specification for the SiamQuantum Atlas product surface.') }}
        </p>
      </header>

      <!-- 1. Overview & Principles -->
      <section class="space-y-4">
        <h2 class="text-[22px] font-medium leading-[1.4] text-sqa-text-primary">
          {{ t('Overview & Principles') }}
        </h2>
        <div class="grid gap-4 sm:grid-cols-2">
          <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
            <h3 class="text-[18px] font-medium leading-[1.35] text-sqa-text-primary">
              {{ t('60 / 30 / 10 Color Restraint') }}
            </h3>
            <p class="mt-2 text-[14px] leading-[1.5] text-sqa-text-secondary">
              {{ t('60% deep slate canvas and flat surfaces keep data legible. 30% Siam Blue guides primary navigation and actions. 10% Signal Orange highlights the single key CTA per view.') }}
            </p>
          </article>
          <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
            <h3 class="text-[18px] font-medium leading-[1.35] text-sqa-text-primary">
              {{ t('Crisp Flat Surfaces') }}
            </h3>
            <p class="mt-2 text-[14px] leading-[1.5] text-sqa-text-secondary">
              {{ t('Depth comes from crisp 1px borders ({border}) and surface steps ({canvas} to {surface} to {elevated}), never blurred glass or decorative drop shadows.', { border: hexRef('FFFFFF'), canvas: hexRef('0D0907'), surface: hexRef('0D0907'), elevated: hexRef('132038') }) }}
            </p>
          </article>
          <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
            <h3 class="text-[18px] font-medium leading-[1.35] text-sqa-text-primary">
              {{ t('4px Spacing Grid') }}
            </h3>
            <p class="mt-2 text-[14px] leading-[1.5] text-sqa-text-secondary">
              {{ t('Every padding, gap, and dimension aligns to multiples of 4px (--sqa-space-unit) within a 1120px max-width reading container.') }}
            </p>
          </article>
          <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
            <h3 class="text-[18px] font-medium leading-[1.35] text-sqa-text-primary">
              {{ t('Zero AI-Slop Tells') }}
            </h3>
            <p class="mt-2 text-[14px] leading-[1.5] text-sqa-text-secondary">
              {{ t('No numbered mono eyebrows, no all-caps section headers, no glowing gradients, and no translucent white overlays.') }}
            </p>
          </article>
        </div>

        <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
          <h3 class="text-[18px] font-medium leading-[1.35] text-sqa-text-primary">
            {{ t('CI v2.0 Declutter Rules') }}
          </h3>
          <ul class="mt-3 grid gap-2.5 text-[14px] leading-[1.5] text-sqa-text-secondary sm:grid-cols-2">
            <li class="flex items-start gap-2">
              <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sqa-blue" />
              <span><strong class="font-medium text-sqa-text-primary">{{ t('Borderless stats:') }}</strong> {{ t('render inline stats directly on') }} <code class="font-mono text-[12px] text-sqa-blue">--sqa-canvas</code> {{ t('with') }} <code class="font-mono text-[12px] text-sqa-blue">1px --sqa-border</code> {{ t('left hairlines') }} (<code class="font-mono text-[12px]">.sqa-stat-item</code>).</span>
            </li>
            <li class="flex items-start gap-2">
              <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sqa-blue" />
              <span><strong class="font-medium text-sqa-text-primary">{{ t('Borderless Top Navbar at scroll top:') }}</strong> <code class="font-mono text-[12px]">.sqa-topbar</code> {{ t('stays transparent until scrolled') }} (<code class="font-mono text-[12px]">.sqa-topbar--scrolled</code>).</span>
            </li>
            <li class="flex items-start gap-2">
              <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sqa-blue" />
              <span><strong class="font-medium text-sqa-text-primary">{{ t('Single auth CTA in navbar:') }}</strong> {{ t('keep one primary sign-in / account action in the top bar.') }}</span>
            </li>
            <li class="flex items-start gap-2">
              <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sqa-blue" />
              <span><strong class="font-medium text-sqa-text-primary">{{ t('Grouped Sidebar:') }}</strong> {{ t('~7 primary destinations plus a collapsible') }} <code class="font-mono text-[12px]">{{ t('More') }}</code> {{ t('group.') }}</span>
            </li>
            <li class="flex items-start gap-2">
              <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sqa-blue" />
              <span><strong class="font-medium text-sqa-text-primary">{{ t('Home section gaps:') }}</strong> <code class="font-mono text-[12px]">40–48px</code> {{ t('vertical rhythm') }} (<code class="font-mono text-[12px]">--sqa-section-gap: 44px</code>).</span>
            </li>
            <li class="flex items-start gap-2">
              <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sqa-blue" />
              <span><strong class="font-medium text-sqa-text-primary">{{ t('Calm heading weights:') }}</strong> <code class="font-mono text-[12px]">400</code> {{ t('for H1,') }} <code class="font-mono text-[12px]">400–500</code> {{ t('for H2/H3 — never') }} <code class="font-mono text-[12px]">700</code> {{ t('bold.') }}</span>
            </li>
          </ul>
        </article>
      </section>

      <!-- 2. 3-Color System (60/30/10) -->
      <section class="space-y-6">
        <h2 class="text-[22px] font-medium leading-[1.4] text-sqa-text-primary">
          {{ t('3-Color System (60/30/10)') }}
        </h2>

        <!-- Proportion bar -->
        <div class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-4">
          <div class="flex h-3 w-full overflow-hidden rounded-sqa-sm border border-sqa-border">
            <div class="w-[60%] bg-sqa-surface-elevated" :title="t('60% Neutral Canvas & Surface')" />
            <div class="w-[30%] bg-sqa-blue" :title="t('30% Siam Blue')" />
            <div class="w-[10%] bg-sqa-orange" :title="t('10% Signal Orange')" />
          </div>
          <div class="mt-3 flex flex-wrap gap-4 text-[12px] font-medium text-sqa-text-secondary">
            <span>{{ t('60% Neutral Slate') }} ({{ hexRef('0D0907') }} / {{ hexRef('0D0907') }})</span>
            <span class="text-sqa-blue">{{ t('30% Siam Blue') }} ({{ hexRef('329DD2') }})</span>
            <span class="text-sqa-orange">{{ t('10% Signal Orange') }} ({{ hexRef('FF4C2B') }})</span>
          </div>
        </div>

        <div v-for="group in colorGroups" :key="group.title" class="space-y-3">
          <div>
            <h3 class="text-[18px] font-medium leading-[1.35] text-sqa-text-primary">
              {{ group.title }}
            </h3>
            <p class="mt-1 text-[14px] text-sqa-text-secondary">
              {{ group.subtitle }}
            </p>
          </div>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <article
              v-for="color in group.items"
              :key="color.token"
              class="overflow-hidden rounded-sqa-md border border-sqa-border bg-sqa-surface"
            >
              <div class="h-16 w-full" :class="[color.swatchClass, color.borderClass]" />
              <div class="space-y-1.5 p-4">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[16px] font-medium text-sqa-text-primary">{{ color.name }}</span>
                  <Badge variant="neutral" size="sm" class="font-mono">
                    {{ color.proportion }}
                  </Badge>
                </div>
                <div class="flex items-center justify-between gap-2 font-mono text-[12px] text-sqa-text-muted">
                  <span>{{ color.token }}</span>
                  <span>{{ color.hex }}</span>
                </div>
                <p class="text-[12px] leading-[1.4] text-sqa-text-secondary">
                  {{ color.role }}
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <!-- 3. Typography Scale -->
      <section class="space-y-4">
        <h2 class="text-[22px] font-medium leading-[1.4] text-sqa-text-primary">
          {{ t('Typography Scale') }}
        </h2>

        <!-- Spec table -->
        <div class="overflow-x-auto rounded-sqa-md border border-sqa-border bg-sqa-surface">
          <table class="w-full border-collapse text-left text-[14px]">
            <thead>
              <tr class="border-b border-sqa-border bg-sqa-surface-elevated text-[12px] font-medium text-sqa-text-secondary">
                <th class="px-4 py-3">{{ t('Role') }}</th>
                <th class="px-4 py-3">{{ t('Font') }}</th>
                <th class="px-4 py-3">{{ t('Size') }}</th>
                <th class="px-4 py-3">{{ t('Weight') }}</th>
                <th class="px-4 py-3">{{ t('Line height') }}</th>
                <th class="px-4 py-3">{{ t('Letter spacing') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in typeScale"
                :key="item.role"
                class="border-b border-sqa-border last:border-b-0 hover:bg-sqa-surface-hover"
              >
                <td class="px-4 py-3 font-medium text-sqa-text-primary">{{ item.role }}</td>
                <td class="px-4 py-3 text-sqa-text-secondary">{{ item.font }}</td>
                <td class="px-4 py-3 font-mono text-[12px] text-sqa-text-primary">{{ item.size }}</td>
                <td class="px-4 py-3 font-mono text-[12px] text-sqa-text-secondary">{{ item.weight }}</td>
                <td class="px-4 py-3 font-mono text-[12px] text-sqa-text-secondary">{{ item.lineHeight }}</td>
                <td class="px-4 py-3 font-mono text-[12px] text-sqa-text-secondary">{{ item.letterSpacing }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Live rendered samples -->
        <div class="rounded-sqa-md border border-sqa-border bg-sqa-surface">
          <article
            v-for="item in typeScale"
            :key="item.role + '-sample'"
            class="grid gap-3 border-b border-sqa-border p-5 last:border-b-0 lg:grid-cols-[200px_1fr] lg:items-center"
          >
            <div class="space-y-1">
              <p class="text-[14px] font-medium text-sqa-text-primary">{{ item.role }}</p>
              <p class="font-mono text-[12px] text-sqa-text-muted">
                {{ item.size }} · {{ t('w') }}{{ item.weight }} · {{ t('lh') }} {{ item.lineHeight }}
              </p>
            </div>
            <div class="min-w-0">
              <p :class="item.sampleClass">{{ item.sample }}</p>
            </div>
          </article>
        </div>
      </section>

      <!-- 4. App Shell -->
      <section class="space-y-4">
        <h2 class="text-[22px] font-medium leading-[1.4] text-sqa-text-primary">
          {{ t('App Shell') }}
        </h2>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-4">
            <div class="flex items-center gap-2 text-sqa-blue">
              <Sidebar class="h-4 w-4" />
              <span class="text-[14px] font-medium text-sqa-text-primary">{{ t('Collapsible Sidebar') }}</span>
            </div>
            <p class="mt-2 font-mono text-[24px] font-medium tabular-nums text-sqa-text-primary">240px / 64px</p>
            <p class="mt-1 text-[12px] text-sqa-text-secondary">{{ t('Grouped (~7 items + More) vs collapsed icon-only rail.') }}</p>
          </article>
          <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-4">
            <div class="flex items-center gap-2 text-sqa-blue">
              <Plus class="h-4 w-4" />
              <span class="text-[14px] font-medium text-sqa-text-primary">{{ t('+ Create Button') }}</span>
            </div>
            <p class="mt-2 font-mono text-[24px] font-medium tabular-nums text-sqa-text-primary">{{ t('36px · Blue') }}</p>
            <p class="mt-1 text-[12px] text-sqa-text-secondary">{{ t('Siam Blue primary button anchored at the top of the sidebar.') }}</p>
          </article>
          <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-4">
            <div class="flex items-center gap-2 text-sqa-blue">
              <PanelTop class="h-4 w-4" />
              <span class="text-[14px] font-medium text-sqa-text-primary">{{ t('Sticky Top Navbar') }}</span>
            </div>
            <p class="mt-2 font-mono text-[24px] font-medium tabular-nums text-sqa-text-primary">56px</p>
            <p class="mt-1 text-[12px] text-sqa-text-secondary">{{ t('Borderless at scroll top (.sqa-topbar), search, single auth CTA.') }}</p>
          </article>
          <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-4">
            <div class="flex items-center gap-2 text-sqa-blue">
              <Smartphone class="h-4 w-4" />
              <span class="text-[14px] font-medium text-sqa-text-primary">{{ t('Mobile Drawer') }}</span>
            </div>
            <p class="mt-2 font-mono text-[24px] font-medium tabular-nums text-sqa-text-primary">&lt; 768px</p>
            <p class="mt-1 text-[12px] text-sqa-text-secondary">{{ t('Slide-over navigation drawer triggered from the top bar.') }}</p>
          </article>
        </div>

        <!-- Schematic layout preview -->
        <div class="overflow-hidden rounded-sqa-md border border-sqa-border bg-sqa-canvas p-4">
          <div class="grid min-h-[180px] grid-cols-1 gap-3 md:grid-cols-[200px_1fr]">
            <div class="flex flex-col gap-3 rounded-sqa-sm border border-sqa-border bg-sqa-surface p-3">
              <div class="flex items-center justify-between">
                <span class="text-[12px] font-medium text-sqa-text-primary">SiamQuantum</span>
                <span class="font-mono text-[12px] text-sqa-text-muted">240px</span>
              </div>
              <button
                type="button"
                class="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-sqa-blue px-3 text-[14px] font-medium text-white"
              >
                <Plus class="h-3.5 w-3.5" />
                {{ t('Create') }}
              </button>
              <div class="space-y-1 text-[12px]">
                <div class="rounded-sqa-sm bg-sqa-blue-subtle px-2.5 py-1.5 font-medium text-sqa-blue">{{ t('Datasets') }}</div>
                <div class="rounded-sqa-sm px-2.5 py-1.5 text-sqa-text-secondary">{{ t('Competitions') }}</div>
                <div class="rounded-sqa-sm px-2.5 py-1.5 text-sqa-text-secondary">{{ t('Benchmarks') }}</div>
              </div>
            </div>
            <div class="flex flex-col gap-3">
              <div class="flex h-11 items-center justify-between rounded-sqa-sm border border-sqa-border bg-sqa-surface px-3">
                <span class="text-[12px] text-sqa-text-muted">{{ t('Sticky top navbar (56px)') }}</span>
                <span class="font-mono text-[12px] text-sqa-text-secondary">{{ t('Search · Auth') }}</span>
              </div>
              <div class="flex-1 rounded-sqa-sm border border-sqa-border bg-sqa-surface p-4">
                <p class="text-[14px] font-medium text-sqa-text-primary">{{ t('Main Content Viewport') }}</p>
                <p class="mt-1 text-[12px] text-sqa-text-secondary">
                  {{ t('Scrollable workspace constrained to 1120px max-width with 4px-grid spacing.') }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 5. Foundations: Layout, Spacing & Radius -->
      <section class="space-y-4">
        <h2 class="text-[22px] font-medium leading-[1.4] text-sqa-text-primary">
          {{ t('Foundations — Layout, Spacing & Radius') }}
        </h2>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <article
            v-for="metric in layoutMetrics"
            :key="metric.label"
            class="flex flex-col justify-between gap-3 rounded-sqa-md border border-sqa-border bg-sqa-surface p-4"
          >
            <div>
              <p class="text-[12px] font-medium text-sqa-text-secondary">{{ metric.label }}</p>
              <p class="mt-1 font-mono text-[24px] font-medium tabular-nums text-sqa-text-primary">
                {{ metric.value }}
              </p>
            </div>
            <div class="space-y-1.5">
              <div class="h-8 w-full border border-sqa-blue bg-sqa-blue-subtle" :class="metric.className" />
              <p class="font-mono text-[12px] text-sqa-text-muted">{{ metric.token }}</p>
              <p class="text-[12px] text-sqa-text-secondary">{{ metric.usage }}</p>
            </div>
          </article>
        </div>
      </section>

      <!-- 6. Core Components -->
      <section class="space-y-5">
        <h2 class="text-[22px] font-medium leading-[1.4] text-sqa-text-primary">
          {{ t('Core Components') }}
        </h2>

        <!-- Buttons -->
        <div class="space-y-3 rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
          <h3 class="text-[18px] font-medium text-sqa-text-primary">{{ t('Buttons') }}</h3>
          <div class="flex flex-wrap items-center gap-3">
            <button
              type="button"
              class="inline-flex h-9 items-center justify-center rounded-full bg-sqa-blue px-4 text-[14px] font-medium text-white transition-colors hover:bg-sqa-blue-hover active:bg-sqa-blue-active cursor-pointer"
            >
              {{ t('Primary (Siam Blue)') }}
            </button>
            <button
              type="button"
              class="inline-flex h-9 items-center justify-center rounded-full border border-sqa-border bg-sqa-surface-elevated px-4 text-[14px] font-medium text-sqa-text-primary transition-colors hover:bg-sqa-surface-hover cursor-pointer"
            >
              {{ t('Secondary') }}
            </button>
            <button
              type="button"
              class="inline-flex h-9 items-center justify-center rounded-full px-4 text-[14px] font-medium text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer"
            >
              {{ t('Ghost') }}
            </button>
            <button
              type="button"
              class="inline-flex h-9 items-center justify-center rounded-full border border-sqa-danger/40 bg-sqa-danger/15 px-4 text-[14px] font-medium text-sqa-danger transition-colors hover:bg-sqa-danger/25 cursor-pointer"
            >
              {{ t('Danger') }}
            </button>
            <button
              type="button"
              class="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-sqa-orange px-4 text-[14px] font-medium text-white transition-colors hover:bg-sqa-orange-hover active:bg-sqa-orange-active cursor-pointer"
            >
              <Plus class="h-4 w-4" />
              {{ t('Create (10% Accent)') }}
            </button>
          </div>
        </div>

        <!-- Inline Stats Row & Flat Card -->
        <div class="grid gap-4 lg:grid-cols-2">
          <div class="space-y-3 py-2">
            <h3 class="text-[18px] font-medium text-sqa-text-primary">{{ t('Inline Stats Row (Borderless on --sqa-canvas)') }}</h3>
            <p class="text-[12px] text-sqa-text-muted">
              {{ t('Rendered directly on the canvas with') }} <code class="font-mono text-sqa-blue">.sqa-stat-item</code> (<code class="font-mono">1px --sqa-border</code> {{ t('left hairline, no card box') }}).
            </p>
            <div class="grid grid-cols-2 gap-y-4 pt-2 sm:grid-cols-4">
              <div class="sqa-stat-item">
                <p class="font-mono text-[24px] font-medium tabular-nums text-sqa-text-primary">164</p>
                <p class="text-[12px] font-medium text-sqa-text-secondary">{{ t('Sources') }}</p>
              </div>
              <div class="sqa-stat-item">
                <p class="font-mono text-[24px] font-medium tabular-nums text-sqa-text-primary">1,240</p>
                <p class="text-[12px] font-medium text-sqa-text-secondary">{{ t('Entities') }}</p>
              </div>
              <div class="sqa-stat-item">
                <p class="font-mono text-[24px] font-medium tabular-nums text-sqa-text-primary">48</p>
                <p class="text-[12px] font-medium text-sqa-text-secondary">{{ t('Benchmarks') }}</p>
              </div>
              <div class="sqa-stat-item">
                <p class="font-mono text-[24px] font-medium tabular-nums text-sqa-success">99.4%</p>
                <p class="text-[12px] font-medium text-sqa-text-secondary">{{ t('Verified') }}</p>
              </div>
            </div>
          </div>

          <article class="flex flex-col justify-between gap-3 rounded-sqa-md border border-sqa-border bg-sqa-surface p-5 transition-colors hover:bg-sqa-surface-hover">
            <div class="flex items-start justify-between gap-3">
              <div>
                <h3 class="text-[16px] font-medium leading-[1.4] text-sqa-text-primary">
                  {{ t('Flat Card Sample') }}
                </h3>
                <p class="mt-1 text-[14px] text-sqa-text-secondary">
                  {{ t('10px radius, 1px --sqa-border, --sqa-surface, hover shifts to --sqa-surface-hover.') }}
                </p>
              </div>
              <Layers class="h-5 w-5 shrink-0 text-sqa-blue" />
            </div>
            <div class="flex items-center gap-3 text-[12px] font-medium text-sqa-text-muted">
              <span>{{ t('Dataset') }}</span>
              <span>·</span>
              <span class="font-mono">v2.0</span>
              <span>·</span>
              <span class="text-sqa-success">{{ t('Verified') }}</span>
            </div>
          </article>
        </div>

        <!-- Search Input & Filter Chips -->
        <div class="space-y-4 rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
          <h3 class="text-[18px] font-medium text-sqa-text-primary">{{ t('Search Input & Filter Chips') }}</h3>
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="relative w-full max-w-sm">
              <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sqa-text-muted" />
              <input
                v-model="searchSample"
                type="text"
                :placeholder="t('Search datasets, models, papers...')"
                class="h-10 w-full rounded-sqa-sm border border-sqa-border bg-sqa-canvas pl-9 pr-3 text-base md:text-sm text-sqa-text-primary placeholder:text-sqa-text-muted focus:border-sqa-blue focus:outline-none"
              />
            </div>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="chip in filterOptions"
                :key="chip.id"
                type="button"
                class="rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer"
                :class="activeChip === chip.id
                  ? 'border-sqa-blue bg-sqa-blue-subtle text-sqa-blue'
                  : 'border-sqa-border bg-sqa-surface-elevated text-sqa-text-secondary hover:bg-sqa-surface-hover hover:text-sqa-text-primary'"
                @click="activeChip = chip.id"
              >
                {{ chip.label }}
              </button>
            </div>
          </div>
        </div>

        <!-- List / Table Sample -->
        <div class="overflow-x-auto rounded-sqa-md border border-sqa-border bg-sqa-surface">
          <table class="w-full border-collapse text-left text-[14px]">
            <thead>
              <tr class="border-b border-sqa-border bg-sqa-surface-elevated text-[12px] font-medium text-sqa-text-secondary">
                <th class="px-4 py-3">{{ t('Resource') }}</th>
                <th class="px-4 py-3">{{ t('Domain') }}</th>
                <th class="px-4 py-3">{{ t('Records') }}</th>
                <th class="px-4 py-3">{{ t('Updated') }}</th>
                <th class="px-4 py-3">{{ t('Status') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in sampleRows"
                :key="row.name"
                class="border-b border-sqa-border last:border-b-0 hover:bg-sqa-surface-hover"
              >
                <td class="px-4 py-3 font-medium text-sqa-blue">{{ row.name }}</td>
                <td class="px-4 py-3 text-sqa-text-secondary">{{ row.domain }}</td>
                <td class="px-4 py-3 font-mono text-[13px] tabular-nums text-sqa-text-primary">{{ row.records }}</td>
                <td class="px-4 py-3 text-[12px] text-sqa-text-muted">{{ row.updated }}</td>
                <td class="px-4 py-3">
                  <span
                    class="inline-flex items-center rounded-sqa-sm px-2 py-0.5 text-[12px] font-medium"
                    :class="row.tone === 'success'
                      ? 'bg-sqa-success/15 text-sqa-success'
                      : 'bg-sqa-warning/15 text-sqa-warning'"
                  >
                    {{ row.status }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Page-Specific Card Anatomy -->
        <div class="space-y-4 pt-2">
          <div>
            <h3 class="text-[18px] font-medium leading-[1.35] text-sqa-text-primary">
              {{ t('Page-Specific Card Anatomy') }}
            </h3>
            <p class="mt-1 text-[14px] text-sqa-text-secondary">
              {{ t('Compact live samples for each domain surface — flat') }} <code class="font-mono text-[12px] text-sqa-blue">--sqa-surface</code> {{ t('cards, hairline rows, and') }} <code class="font-mono text-[12px] text-sqa-blue">{{ 'role="progressbar"' }}</code> {{ t('tracks.') }}
            </p>
          </div>

          <div class="grid gap-4 md:grid-cols-3">
            <!-- Competition card -->
            <article class="flex flex-col justify-between gap-3 rounded-sqa-md border border-sqa-border bg-sqa-surface p-4 transition-colors hover:bg-sqa-surface-hover">
              <div class="space-y-1.5">
                <div class="flex items-center justify-between gap-2 text-[12px] font-medium">
                  <Badge :variant="getTagVariant('competition')" size="sm">{{ t('Competition') }}</Badge>
                  <span class="font-mono text-sqa-text-muted">{{ t('14d left') }}</span>
                </div>
                <h4 class="text-[16px] font-medium leading-[1.4] text-sqa-text-primary">
                  {{ t('Thai QEC Syndrome Decoder') }}
                </h4>
                <p class="text-[12px] leading-[1.4] text-sqa-text-secondary">
                  {{ t('Minimize logical error rate on surface-code syndrome traces.') }}
                </p>
              </div>
              <div class="flex items-center justify-between border-t border-sqa-border pt-2.5 text-[12px] font-medium text-sqa-text-muted">
                <span class="font-mono text-sqa-text-primary">฿150,000</span>
                <span>{{ t('42 teams') }}</span>
              </div>
            </article>

            <!-- Dataset card -->
            <article class="flex flex-col justify-between gap-3 rounded-sqa-md border border-sqa-border bg-sqa-surface p-4 transition-colors hover:bg-sqa-surface-hover">
              <div class="space-y-1.5">
                <div class="flex items-center justify-between gap-2 text-[12px] font-medium">
                  <Badge :variant="getTagVariant('dataset')" size="sm">{{ t('Dataset') }}</Badge>
                  <Badge :variant="getTagVariant('approved')" size="sm">{{ t('Verified') }}</Badge>
                </div>
                <h4 class="text-[16px] font-medium leading-[1.4] text-sqa-text-primary">
                  thai-quantum-corpus-v2
                </h4>
                <p class="text-[12px] leading-[1.4] text-sqa-text-secondary">
                  {{ t('Curated Thai & English quantum research papers, labs, and citations.') }}
                </p>
              </div>
              <div class="flex items-center justify-between border-t border-sqa-border pt-2.5 font-mono text-[12px] text-sqa-text-muted">
                <span>{{ t('14,820 rows') }}</span>
                <span>248 MB</span>
              </div>
            </article>

            <!-- Model card -->
            <article class="flex flex-col justify-between gap-3 rounded-sqa-md border border-sqa-border bg-sqa-surface p-4 transition-colors hover:bg-sqa-surface-hover">
              <div class="space-y-1.5">
                <div class="flex items-center justify-between gap-2 text-[12px] font-medium">
                  <Badge :variant="getTagVariant('model')" size="sm">{{ t('Model') }}</Badge>
                  <Badge :variant="getTagVariant('pytorch')" :tag="'pytorch'" size="sm">PyTorch</Badge>
                </div>
                <h4 class="text-[16px] font-medium leading-[1.4] text-sqa-text-primary">
                  qatlas-mwpm-neural-v1
                </h4>
                <p class="text-[12px] leading-[1.4] text-sqa-text-secondary">
                  {{ t('Pretrained graph decoder for d=5 rotated surface code benchmarks.') }}
                </p>
              </div>
              <div class="flex items-center justify-between border-t border-sqa-border pt-2.5 font-mono text-[12px] text-sqa-text-muted">
                <span>{{ t('12.4M params') }}</span>
                <span class="text-sqa-text-primary">{{ t('99.1% acc') }}</span>
              </div>
            </article>
          </div>

          <div class="grid gap-4 md:grid-cols-2">
            <!-- Notebook row -->
            <div class="space-y-2">
              <p class="text-[12px] font-medium text-sqa-text-secondary">{{ t('Notebook row') }}</p>
              <div class="flex items-center justify-between gap-3 rounded-sqa-md border border-sqa-border bg-sqa-surface px-4 py-3 transition-colors hover:bg-sqa-surface-hover">
                <div class="min-w-0">
                  <p class="truncate text-[14px] font-medium text-sqa-text-primary">
                    {{ t('Baseline Stim Syndrome Simulation') }}
                  </p>
                  <p class="text-[12px] text-sqa-text-muted">
                    {{ t('by @siam-qec · Python · Updated 3h ago') }}
                  </p>
                </div>
                <span class="shrink-0 rounded-sqa-sm border border-sqa-border bg-sqa-surface-elevated px-2.5 py-1 font-mono text-[12px] text-sqa-text-primary">
                  ▲ 38
                </span>
              </div>
            </div>

            <!-- Course card -->
            <div class="space-y-2">
              <p class="text-[12px] font-medium text-sqa-text-secondary">{{ t('Course card (with progressbar)') }}</p>
              <article class="space-y-2.5 rounded-sqa-md border border-sqa-border bg-sqa-surface p-4">
                <div class="flex items-center justify-between gap-2">
                  <h4 class="text-[16px] font-medium leading-[1.4] text-sqa-text-primary">
                    {{ t('Quantum Error Correction Basics') }}
                  </h4>
                  <span class="font-mono text-[12px] font-medium text-sqa-blue">65%</span>
                </div>
                <div
                  class="sqa-progress-track"
                  role="progressbar"
                  :aria-label="t('Quantum Error Correction Basics progress')"
                  aria-valuenow="65"
                  aria-valuemin="0"
                  aria-valuemax="100"
                >
                  <div class="sqa-progress-fill" style="width: 65%" />
                </div>
                <p class="text-[12px] text-sqa-text-muted">{{ t('4 of 6 modules completed') }}</p>
              </article>
            </div>
          </div>

          <!-- Discussion hairline row -->
          <div class="space-y-2">
            <p class="text-[12px] font-medium text-sqa-text-secondary">{{ t('Discussion hairline row (.sqa-discussion-row)') }}</p>
            <div class="border-t border-sqa-border">
              <div class="sqa-discussion-row flex items-center justify-between gap-4 px-3 py-3">
                <div class="min-w-0">
                  <p class="truncate text-[14px] font-medium text-sqa-text-primary">
                    {{ t('Standardizing Thai quantum terminology across corpus v2') }}
                  </p>
                  <p class="text-[12px] text-sqa-text-muted">
                    {{ t('@kmitl-quantum · 2h ago · Governance') }}
                  </p>
                </div>
                <span class="shrink-0 font-mono text-[12px] text-sqa-text-secondary">{{ t('19 replies') }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Badge Showcase -->
        <div class="space-y-6 rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
          <div class="space-y-1">
            <h3 class="text-[18px] font-medium text-sqa-text-primary">{{ t('Badge — Solid Tag Pills') }}</h3>
            <p class="text-[13px] text-sqa-text-secondary">
              {{ t('Vibrant solid-filled rounded pills with monochrome leading tech logos, crisp contrast on dark surfaces, and deterministic tag variants via getTagVariant().') }}
            </p>
          </div>

          <div class="space-y-2.5">
            <p class="text-[12px] font-medium text-sqa-text-secondary">{{ t('Variants (8)') }}</p>
            <div class="flex flex-wrap items-center gap-2">
              <Badge v-for="variant in badgeVariants" :key="variant" :variant="variant" size="md">
                {{ variant }}
              </Badge>
            </div>
          </div>

          <div class="space-y-2.5">
            <p class="text-[12px] font-medium text-sqa-text-secondary">{{ t('Contextual Tags & Monochrome Tech Logos') }}</p>
            <div class="flex flex-wrap items-center gap-2">
              <Badge
                v-for="tag in badgeTags"
                :key="tag.tag"
                :variant="getTagVariant(tag.tag)"
                :tag="tag.tag"
                size="md"
              >
                {{ tag.label }}
              </Badge>
            </div>
          </div>

          <div class="space-y-2.5">
            <p class="text-[12px] font-medium text-sqa-text-secondary">{{ t('Sizes (3)') }}</p>
            <div class="flex flex-wrap items-end gap-2">
              <Badge
                v-for="sz in badgeSizes"
                :key="sz"
                variant="coral"
                :size="sz"
                :tag="'cirq'"
              >
                {{ sz }}
              </Badge>
            </div>
          </div>
        </div>

        <!-- HexBadge Showcase -->
        <div class="space-y-6 rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
          <div class="space-y-1">
            <h3 class="text-[18px] font-medium text-sqa-text-primary">{{ t('HexBadge') }}</h3>
            <p class="text-[13px] text-sqa-text-secondary">
              {{ t('Hexagonal achievement, provenance, and status badges across all variants, surface patterns, quantum icons, count pills, and sizes.') }}
            </p>
          </div>

          <!-- All 7 Variants -->
          <div class="space-y-2.5">
            <p class="text-[12px] font-medium text-sqa-text-secondary">{{ t('Variants (7)') }}</p>
            <div class="flex flex-wrap items-center gap-4">
              <div
                v-for="variant in hexVariants"
                :key="variant"
                class="flex flex-col items-center gap-1.5 rounded-sqa-sm border border-sqa-border bg-sqa-canvas px-3 py-2.5"
              >
                <HexBadge :variant="variant" icon="trophy" size="md" :label="variant" />
                <span class="font-mono text-[11px] text-sqa-text-muted">{{ variant }}</span>
              </div>
            </div>
          </div>

          <!-- All 3 Patterns -->
          <div class="space-y-2.5">
            <p class="text-[12px] font-medium text-sqa-text-secondary">{{ t('Patterns (3)') }}</p>
            <div class="flex flex-wrap items-center gap-4">
              <div
                v-for="item in hexPatterns"
                :key="item.pattern"
                class="flex flex-col items-center gap-1.5 rounded-sqa-sm border border-sqa-border bg-sqa-canvas px-3 py-2.5"
              >
                <HexBadge :variant="item.variant" :icon="item.icon" size="lg" :label="`${item.pattern} (${item.variant})`" />
                <span class="font-mono text-[11px] text-sqa-text-muted">{{ item.pattern }} · {{ item.variant }}</span>
              </div>
            </div>
          </div>

          <!-- Quantum Icons & Count Pill -->
          <div class="space-y-2.5">
            <p class="text-[12px] font-medium text-sqa-text-secondary">{{ t('Quantum Icons & Count Pill') }}</p>
            <div class="flex flex-wrap items-center gap-4">
              <div
                v-for="(iconName, idx) in hexIcons"
                :key="iconName"
                class="flex flex-col items-center gap-1.5 rounded-sqa-sm border border-sqa-border bg-sqa-canvas px-3 py-2.5"
              >
                <HexBadge
                  :variant="hexVariants[idx % hexVariants.length]"
                  :icon="iconName"
                  size="md"
                  :label="iconName"
                  :count="iconName === 'trophy' ? 3 : undefined"
                />
                <span class="font-mono text-[11px] text-sqa-text-muted">{{ iconName }}</span>
              </div>
            </div>
          </div>

          <!-- All 4 Sizes -->
          <div class="space-y-2.5">
            <p class="text-[12px] font-medium text-sqa-text-secondary">{{ t('Sizes (4)') }}</p>
            <div class="flex flex-wrap items-end gap-4">
              <div
                v-for="sz in hexSizes"
                :key="sz"
                class="flex flex-col items-center gap-1.5 rounded-sqa-sm border border-sqa-border bg-sqa-canvas px-3 py-2.5"
              >
                <HexBadge variant="emerald" icon="course" :size="sz" :label="t('size {size}', { size: sz })" :count="3" />
                <span class="font-mono text-[11px] text-sqa-text-muted">{{ sz }}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 7. Tokens -->
      <section class="space-y-4">
        <h2 class="text-[22px] font-medium leading-[1.4] text-sqa-text-primary">
          {{ t('Tokens') }}
        </h2>
        <div class="overflow-x-auto rounded-sqa-md border border-sqa-border bg-sqa-surface">
          <table class="w-full border-collapse text-left text-[14px]">
            <thead>
              <tr class="border-b border-sqa-border bg-sqa-surface-elevated text-[12px] font-medium text-sqa-text-secondary">
                <th class="px-4 py-3">{{ t('CSS Custom Property') }}</th>
                <th class="px-4 py-3">{{ t('Value') }}</th>
                <th class="px-4 py-3">{{ t('Usage') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="token in cssTokens"
                :key="token.name"
                class="border-b border-sqa-border last:border-b-0 hover:bg-sqa-surface-hover"
              >
                <td class="px-4 py-2.5 font-mono text-[12px] text-sqa-blue">{{ token.name }}</td>
                <td class="px-4 py-2.5 font-mono text-[12px] text-sqa-text-primary">{{ token.value }}</td>
                <td class="px-4 py-2.5 text-[13px] text-sqa-text-secondary">{{ token.usage }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- 8. Do / Don't -->
      <section class="space-y-4">
        <h2 class="text-[22px] font-medium leading-[1.4] text-sqa-text-primary">
          {{ t("Do / Don't") }}
        </h2>
        <div class="grid gap-4 md:grid-cols-2">
          <article class="rounded-sqa-md border border-sqa-success/40 bg-sqa-surface p-5">
            <div class="flex items-center gap-2 text-sqa-success">
              <Check class="h-4 w-4" />
              <h3 class="text-[18px] font-medium">{{ t('Do') }}</h3>
            </div>
            <ul class="mt-3 space-y-2.5 text-[14px] leading-[1.5] text-sqa-text-secondary">
              <li v-for="rule in doRules" :key="rule" class="flex items-start gap-2">
                <Check class="mt-1 h-3.5 w-3.5 shrink-0 text-sqa-success" />
                <span>{{ rule }}</span>
              </li>
            </ul>
          </article>
          <article class="rounded-sqa-md border border-sqa-danger/40 bg-sqa-surface p-5">
            <div class="flex items-center gap-2 text-sqa-danger">
              <X class="h-4 w-4" />
              <h3 class="text-[18px] font-medium">{{ t("Don't") }}</h3>
            </div>
            <ul class="mt-3 space-y-2.5 text-[14px] leading-[1.5] text-sqa-text-secondary">
              <li v-for="rule in dontRules" :key="rule" class="flex items-start gap-2">
                <X class="mt-1 h-3.5 w-3.5 shrink-0 text-sqa-danger" />
                <span>{{ rule }}</span>
              </li>
            </ul>
          </article>
        </div>
      </section>
    </div>
  </PageShell>
</template>

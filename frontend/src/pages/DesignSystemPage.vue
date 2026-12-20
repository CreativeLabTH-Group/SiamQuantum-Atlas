<script setup lang="ts">
import { ref } from 'vue'
import { Search, Plus, Check, X, Layers, Sidebar, PanelTop, Smartphone } from 'lucide-vue-next'
import Badge from '@/components/ui/Badge.vue'
import HexBadge from '@/components/ui/HexBadge.vue'
import PageShell from '@/components/ui/PageShell.vue'
import { getTagVariant } from '@/lib/tagStyle'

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

const colorGroups: { title: string; subtitle: string; items: ColorToken[] }[] = [
  {
    title: '60% Neutral — Canvas, Surfaces & Borders',
    subtitle: 'Foundational dark slate layers with 1px structural borders and zero glassmorphism.',
    items: [
      {
        name: 'Canvas',
        token: '--sqa-canvas',
        hex: hexRef('0D0907'),
        proportion: '60%',
        role: 'App background, sidebar, and recessed inputs',
        swatchClass: 'bg-sqa-canvas',
        borderClass: 'border-b border-sqa-border',
      },
      {
        name: 'Surface',
        token: '--sqa-surface',
        hex: hexRef('0D0907'),
        proportion: '60%',
        role: 'Primary flat card, table, and panel container',
        swatchClass: 'bg-sqa-surface',
        borderClass: 'border-b border-sqa-border',
      },
      {
        name: 'Surface Elevated',
        token: '--sqa-surface-elevated',
        hex: hexRef('132038'),
        proportion: '60%',
        role: 'Secondary controls, table headers, and popovers',
        swatchClass: 'bg-sqa-surface-elevated',
        borderClass: 'border-b border-sqa-border',
      },
      {
        name: 'Border',
        token: '--sqa-border',
        hex: hexRef('FFFFFF'),
        proportion: '60%',
        role: 'Default 1px card, divider, and input border',
        swatchClass: 'bg-sqa-border',
      },
      {
        name: 'Border Strong',
        token: '--sqa-border-strong',
        hex: hexRef('FFFFFF'),
        proportion: '60%',
        role: 'Emphasized dividers and active container edges',
        swatchClass: 'bg-sqa-border-strong',
      },
    ],
  },
  {
    title: 'Text Hierarchy',
    subtitle: 'Three calibrated slate-white levels for legible scanning.',
    items: [
      {
        name: 'Text Primary',
        token: '--sqa-text-primary',
        hex: hexRef('F1F5F9'),
        proportion: 'Text',
        role: 'Headings, primary copy, and stat values',
        swatchClass: 'bg-sqa-text-primary',
      },
      {
        name: 'Text Secondary',
        token: '--sqa-text-secondary',
        hex: hexRef('94A3B8'),
        proportion: 'Text',
        role: 'Descriptions, nav links, and table labels',
        swatchClass: 'bg-sqa-text-secondary',
      },
      {
        name: 'Text Muted',
        token: '--sqa-text-muted',
        hex: hexRef('64748B'),
        proportion: 'Text',
        role: 'Placeholders, timestamps, and tertiary captions',
        swatchClass: 'bg-sqa-text-muted',
      },
    ],
  },
  {
    title: '30% Primary & 10% Accent',
    subtitle: 'Siam Blue carries interactive structure; Signal Orange is reserved for key emphasis.',
    items: [
      {
        name: 'Siam Blue',
        token: '--sqa-blue',
        hex: hexRef('329DD2'),
        proportion: '30%',
        role: 'Primary actions, active tabs, links, focus rings',
        swatchClass: 'bg-sqa-blue',
      },
      {
        name: 'Siam Blue Hover',
        token: '--sqa-blue-hover',
        hex: hexRef('2888B8'),
        proportion: '30%',
        role: 'Hover state for primary interactive controls',
        swatchClass: 'bg-sqa-blue-hover',
      },
      {
        name: 'Signal Orange',
        token: '--sqa-orange',
        hex: hexRef('FF4C2B'),
        proportion: '10%',
        role: '+ Create CTA, active filter highlight, critical badges',
        swatchClass: 'bg-sqa-orange',
      },
      {
        name: 'Signal Orange Hover',
        token: '--sqa-orange-hover',
        hex: hexRef('E04022'),
        proportion: '10%',
        role: 'Hover state for Signal Orange CTAs',
        swatchClass: 'bg-sqa-orange-hover',
      },
    ],
  },
  {
    title: 'Semantic Status (Status Only)',
    subtitle: 'Strictly reserved for system states, validation, and health indicators — never decorative.',
    items: [
      {
        name: 'Success',
        token: '--sqa-success',
        hex: hexRef('10B981'),
        proportion: 'Status only',
        role: 'Verified provenance, passing checks, online state',
        swatchClass: 'bg-sqa-success',
      },
      {
        name: 'Warning',
        token: '--sqa-warning',
        hex: hexRef('F59E0B'),
        proportion: 'Status only',
        role: 'Pending review, stale sync, caution state',
        swatchClass: 'bg-sqa-warning',
      },
      {
        name: 'Danger',
        token: '--sqa-danger',
        hex: hexRef('EF4444'),
        proportion: 'Status only',
        role: 'Validation errors, failed jobs, destructive actions',
        swatchClass: 'bg-sqa-danger',
      },
    ],
  },
]

const typeScale = [
  {
    role: 'Home H1',
    size: '44px',
    weight: '400',
    lineHeight: '1.1',
    letterSpacing: '-0.02em',
    font: 'IBM Plex Sans Thai',
    sample: 'A living map of Thai quantum intelligence',
    sampleClass: 'text-[44px] max-md:text-[32px] font-normal leading-[1.1] tracking-[-0.02em] text-sqa-text-primary',
  },
  {
    role: 'Page H1',
    size: '36px',
    weight: '400',
    lineHeight: '1.12',
    letterSpacing: '-0.01em',
    font: 'IBM Plex Sans Thai',
    sample: 'Quantum Corpus Database',
    sampleClass: 'text-[36px] max-md:text-[28px] font-normal leading-[1.12] tracking-[-0.01em] text-sqa-text-primary',
  },
  {
    role: 'Home section H2',
    size: '32px',
    weight: '400',
    lineHeight: '1.2',
    letterSpacing: '0',
    font: 'IBM Plex Sans Thai',
    sample: 'Explore datasets and benchmarks',
    sampleClass: 'text-[32px] max-md:text-[24px] font-normal leading-[1.2] text-sqa-text-primary',
  },
  {
    role: 'Section H2',
    size: '20px–24px',
    weight: '400–500',
    lineHeight: '1.4',
    letterSpacing: '0',
    font: 'IBM Plex Sans Thai',
    sample: 'Core Components & Patterns',
    sampleClass: 'text-[22px] font-medium leading-[1.4] text-sqa-text-primary',
  },
  {
    role: 'H3',
    size: '18px',
    weight: '500',
    lineHeight: '1.35',
    letterSpacing: '0',
    font: 'IBM Plex Sans Thai',
    sample: 'Provenance verification pipeline',
    sampleClass: 'text-[18px] font-medium leading-[1.35] text-sqa-text-primary',
  },
  {
    role: 'Card title',
    size: '16px',
    weight: '500',
    lineHeight: '1.4',
    letterSpacing: '0',
    font: 'IBM Plex Sans Thai',
    sample: 'Chulalongkorn Quantum Computing Lab',
    sampleClass: 'text-[16px] font-medium leading-[1.4] text-sqa-text-primary',
  },
  {
    role: 'Body / Nav / Buttons',
    size: '14px',
    weight: '400–500',
    lineHeight: '1.5',
    letterSpacing: '0',
    font: 'IBM Plex Sans Thai',
    sample: 'Every claim and relationship links back to a primary source you can inspect.',
    sampleClass: 'text-[14px] font-normal leading-[1.5] text-sqa-text-secondary',
  },
  {
    role: 'Metadata / Pills',
    size: '12px',
    weight: '500',
    lineHeight: '1.4',
    letterSpacing: '0',
    font: 'IBM Plex Sans Thai',
    sample: 'Updated 2h ago · 14 sources · Verified',
    sampleClass: 'text-[12px] font-medium leading-[1.4] text-sqa-text-muted',
  },
  {
    role: 'Stats number',
    size: '24px',
    weight: '400–500',
    lineHeight: '1.2',
    letterSpacing: '-0.01em',
    font: 'JetBrains Mono',
    sample: '1,248.50',
    sampleClass: 'font-mono text-[24px] font-medium leading-[1.2] tabular-nums text-sqa-text-primary',
  },
]

const layoutMetrics = [
  { label: 'Card radius', token: '--sqa-radius-md', value: '10px', className: 'rounded-sqa-md', usage: 'Cards, tables, stat blocks' },
  { label: 'Control radius', token: '--sqa-radius-sm', value: '6px', className: 'rounded-sqa-sm', usage: 'Buttons, inputs, nav items' },
  { label: 'Panel / Modal radius', token: '--sqa-radius-lg', value: '14px', className: 'rounded-sqa-lg', usage: 'Dialogs, drawers, popovers' },
  { label: 'Base spacing unit', token: '--sqa-space-unit', value: '4px', className: 'rounded-sqa-sm', usage: 'All padding, gaps, margins' },
  { label: 'Home section gap', token: '--sqa-section-gap', value: '40–48px', className: 'rounded-sqa-sm', usage: 'Vertical rhythm between Home sections (44px default)' },
  { label: 'Container max width', token: '--sqa-container-max', value: '1120px', className: 'rounded-sqa-sm', usage: 'Primary page content shell' },
]

const cssTokens = [
  { name: '--sqa-canvas', value: hexRef('0D0907'), usage: 'App & sidebar background' },
  { name: '--sqa-surface', value: hexRef('0D0907'), usage: 'Flat card & table surface' },
  { name: '--sqa-surface-elevated', value: hexRef('132038'), usage: 'Secondary button, table header' },
  { name: '--sqa-surface-hover', value: hexRef('172742'), usage: 'Row & card hover background' },
  { name: '--sqa-border', value: hexRef('FFFFFF'), usage: 'Default 1px structural border' },
  { name: '--sqa-border-strong', value: hexRef('FFFFFF'), usage: 'Focus / emphasized border' },
  { name: '--sqa-text-primary', value: hexRef('F1F5F9'), usage: 'Headings & primary copy' },
  { name: '--sqa-text-secondary', value: hexRef('94A3B8'), usage: 'Descriptions & labels' },
  { name: '--sqa-text-muted', value: hexRef('64748B'), usage: 'Metadata & placeholders' },
  { name: '--sqa-blue', value: hexRef('329DD2'), usage: '30% primary interactive & links' },
  { name: '--sqa-blue-hover', value: hexRef('2888B8'), usage: 'Primary hover state' },
  { name: '--sqa-blue-active', value: hexRef('22759E'), usage: 'Primary active state' },
  { name: '--sqa-blue-subtle', value: 'rgba(50, 157, 210, 0.12)', usage: 'Selected pill / tint background' },
  { name: '--sqa-orange', value: hexRef('FF4C2B'), usage: '10% + Create CTA & accent' },
  { name: '--sqa-orange-hover', value: hexRef('E04022'), usage: 'Orange CTA hover state' },
  { name: '--sqa-orange-active', value: hexRef('C4351A'), usage: 'Orange CTA active state' },
  { name: '--sqa-orange-subtle', value: 'rgba(255, 76, 43, 0.14)', usage: 'Orange badge tint' },
  { name: '--sqa-success', value: hexRef('10B981'), usage: 'Status only — verified / pass' },
  { name: '--sqa-warning', value: hexRef('F59E0B'), usage: 'Status only — pending / caution' },
  { name: '--sqa-danger', value: hexRef('EF4444'), usage: 'Status only — error / destructive' },
  { name: '--sqa-font-sans', value: '"IBM Plex Sans Thai", system-ui, sans-serif', usage: 'UI & editorial typography' },
  { name: '--sqa-font-mono', value: '"JetBrains Mono", monospace', usage: 'Stats, IDs, code & tabular data' },
  { name: '--sqa-space-unit', value: '4px', usage: 'Base spacing grid unit' },
  { name: '--sqa-section-gap', value: '44px (40–48px)', usage: 'Home section vertical gap' },
  { name: '--sqa-radius-sm', value: '6px', usage: 'Controls, buttons, inputs' },
  { name: '--sqa-radius-md', value: '10px', usage: 'Cards, stat blocks, tables' },
  { name: '--sqa-radius-lg', value: '14px', usage: 'Panels, modals, drawers' },
  { name: '--sqa-container-max', value: '1120px', usage: 'Max content container width' },
  { name: '--sqa-sidebar-expanded', value: '240px', usage: 'Desktop expanded sidebar' },
  { name: '--sqa-sidebar-collapsed', value: '64px', usage: 'Desktop collapsed icon rail' },
  { name: '--sqa-topbar-height', value: '56px', usage: 'Sticky top navigation bar' },
  { name: '--sqa-shadow-overlay', value: '0 4px 16px rgba(0, 0, 0, 0.35)', usage: 'Modals & popovers only' },
]

const searchSample = ref('')
const activeChip = ref('all')
const filterOptions = [
  { id: 'all', label: 'All datasets' },
  { id: 'quantum', label: 'Quantum hardware' },
  { id: 'corpus', label: 'Thai corpus' },
  { id: 'benchmark', label: 'Benchmarks' },
]

const sampleRows = [
  { name: 'thai-quantum-corpus-v2', domain: 'Corpus', records: '14,820', updated: '2h ago', status: 'Verified' },
  { name: 'cu-photonics-benchmark', domain: 'Benchmark', records: '3,410', updated: '1d ago', status: 'Verified' },
  { name: 'nectec-qkd-telemetry', domain: 'Hardware', records: '892', updated: '3d ago', status: 'Pending' },
]

const doRules = [
  'Enforce 60/30/10 color restraint: 60% dark slate, 30% Siam Blue, 10% Signal Orange.',
  `Use flat ${hexRef('0D0907')} surfaces with 1px ${hexRef('FFFFFF')} borders and 10px card radius.`,
  'Use calm dark-mode heading weights: 400 for H1 (36px/44px) and 400–500 for H2/H3; JetBrains Mono tabular-nums for stats.',
  'Keep one plain-case H1 per page (36px on standard pages, 44px on Home) and 40–48px Home section gaps.',
  `Reserve semantic colors (${hexRef('10B981')}, ${hexRef('F59E0B')}, ${hexRef('EF4444')}) strictly for status indicators.`,
]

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
const badgeTags = [
  'Qiskit',
  'Python',
  'PennyLane',
  'QASM',
  'Cirq',
  'Apache-2.0',
  'MIT',
  'active',
  'private',
  'quantum-computing',
  'circuit-synthesis',
  'beginner',
  'intermediate',
  'advanced',
]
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

const dontRules = [
  'Do not use glassmorphism, backdrop-blur, or translucent bg-white/[...] overlays.',
  'Do not use uppercase eyebrows, numbered section prefixes (01 ·), or decorative gradients.',
  'Do not use Signal Orange for body text, large backgrounds, or multiple competing CTAs.',
  'Do not use shadows on static cards; reserve --sqa-shadow-overlay for modals and popovers.',
  `Do not use legacy teal (${hexRef('0A3A4F')}) or bright cyan (${hexRef('8fd5ec')}) tokens anywhere in the app.`,
]
</script>

<template>
  <PageShell>
    <div class="space-y-10 pb-12">
      <!-- Page Header -->
      <header class="border-b border-sqa-border pb-6">
        <p class="text-[14px] text-sqa-text-secondary">
          SiamQuantum Atlas · Product CI v2.0
        </p>
        <h1 class="mt-2 text-[36px] max-md:text-[28px] font-normal leading-[1.12] tracking-[-0.01em] text-sqa-text-primary">
          Design system
        </h1>
        <p class="mt-3 max-w-2xl text-[14px] leading-[1.5] text-sqa-text-secondary">
          Flat, high-clarity visual language and token specification for the SiamQuantum Atlas product surface.
        </p>
      </header>

      <!-- 1. Overview & Principles -->
      <section class="space-y-4">
        <h2 class="text-[22px] font-medium leading-[1.4] text-sqa-text-primary">
          Overview &amp; Principles
        </h2>
        <div class="grid gap-4 sm:grid-cols-2">
          <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
            <h3 class="text-[18px] font-medium leading-[1.35] text-sqa-text-primary">
              60 / 30 / 10 Color Restraint
            </h3>
            <p class="mt-2 text-[14px] leading-[1.5] text-sqa-text-secondary">
              60% deep slate canvas and flat surfaces keep data legible. 30% Siam Blue guides primary navigation and actions. 10% Signal Orange highlights the single key CTA per view.
            </p>
          </article>
          <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
            <h3 class="text-[18px] font-medium leading-[1.35] text-sqa-text-primary">
              Crisp Flat Surfaces
            </h3>
            <p class="mt-2 text-[14px] leading-[1.5] text-sqa-text-secondary">
              Depth comes from crisp 1px borders ({{ hexRef('FFFFFF') }}) and surface steps ({{ hexRef('0D0907') }} to {{ hexRef('0D0907') }} to {{ hexRef('132038') }}), never blurred glass or decorative drop shadows.
            </p>
          </article>
          <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
            <h3 class="text-[18px] font-medium leading-[1.35] text-sqa-text-primary">
              4px Spacing Grid
            </h3>
            <p class="mt-2 text-[14px] leading-[1.5] text-sqa-text-secondary">
              Every padding, gap, and dimension aligns to multiples of 4px (--sqa-space-unit) within a 1120px max-width reading container.
            </p>
          </article>
          <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
            <h3 class="text-[18px] font-medium leading-[1.35] text-sqa-text-primary">
              Zero AI-Slop Tells
            </h3>
            <p class="mt-2 text-[14px] leading-[1.5] text-sqa-text-secondary">
              No numbered mono eyebrows, no all-caps section headers, no glowing gradients, and no translucent white overlays.
            </p>
          </article>
        </div>

        <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
          <h3 class="text-[18px] font-medium leading-[1.35] text-sqa-text-primary">
            CI v2.0 Declutter Rules
          </h3>
          <ul class="mt-3 grid gap-2.5 text-[14px] leading-[1.5] text-sqa-text-secondary sm:grid-cols-2">
            <li class="flex items-start gap-2">
              <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sqa-blue" />
              <span><strong class="font-medium text-sqa-text-primary">Borderless stats:</strong> render inline stats directly on <code class="font-mono text-[12px] text-sqa-blue">--sqa-canvas</code> with <code class="font-mono text-[12px] text-sqa-blue">1px --sqa-border</code> left hairlines (<code class="font-mono text-[12px]">.sqa-stat-item</code>).</span>
            </li>
            <li class="flex items-start gap-2">
              <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sqa-blue" />
              <span><strong class="font-medium text-sqa-text-primary">Borderless Top Navbar at scroll top:</strong> <code class="font-mono text-[12px]">.sqa-topbar</code> stays transparent until scrolled (<code class="font-mono text-[12px]">.sqa-topbar--scrolled</code>).</span>
            </li>
            <li class="flex items-start gap-2">
              <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sqa-blue" />
              <span><strong class="font-medium text-sqa-text-primary">Single auth CTA in navbar:</strong> keep one primary sign-in / account action in the top bar.</span>
            </li>
            <li class="flex items-start gap-2">
              <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sqa-blue" />
              <span><strong class="font-medium text-sqa-text-primary">Grouped Sidebar:</strong> ~7 primary destinations plus a collapsible <code class="font-mono text-[12px]">More</code> group.</span>
            </li>
            <li class="flex items-start gap-2">
              <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sqa-blue" />
              <span><strong class="font-medium text-sqa-text-primary">Home section gaps:</strong> <code class="font-mono text-[12px]">40–48px</code> vertical rhythm (<code class="font-mono text-[12px]">--sqa-section-gap: 44px</code>).</span>
            </li>
            <li class="flex items-start gap-2">
              <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sqa-blue" />
              <span><strong class="font-medium text-sqa-text-primary">Calm heading weights:</strong> <code class="font-mono text-[12px]">400</code> for H1, <code class="font-mono text-[12px]">400–500</code> for H2/H3 — never <code class="font-mono text-[12px]">700</code> bold.</span>
            </li>
          </ul>
        </article>
      </section>

      <!-- 2. 3-Color System (60/30/10) -->
      <section class="space-y-6">
        <h2 class="text-[22px] font-medium leading-[1.4] text-sqa-text-primary">
          3-Color System (60/30/10)
        </h2>

        <!-- Proportion bar -->
        <div class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-4">
          <div class="flex h-3 w-full overflow-hidden rounded-sqa-sm border border-sqa-border">
            <div class="w-[60%] bg-sqa-surface-elevated" title="60% Neutral Canvas & Surface" />
            <div class="w-[30%] bg-sqa-blue" title="30% Siam Blue" />
            <div class="w-[10%] bg-sqa-orange" title="10% Signal Orange" />
          </div>
          <div class="mt-3 flex flex-wrap gap-4 text-[12px] font-medium text-sqa-text-secondary">
            <span>60% Neutral Slate ({{ hexRef('0D0907') }} / {{ hexRef('0D0907') }})</span>
            <span class="text-sqa-blue">30% Siam Blue ({{ hexRef('329DD2') }})</span>
            <span class="text-sqa-orange">10% Signal Orange ({{ hexRef('FF4C2B') }})</span>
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
          Typography Scale
        </h2>

        <!-- Spec table -->
        <div class="overflow-x-auto rounded-sqa-md border border-sqa-border bg-sqa-surface">
          <table class="w-full border-collapse text-left text-[14px]">
            <thead>
              <tr class="border-b border-sqa-border bg-sqa-surface-elevated text-[12px] font-medium text-sqa-text-secondary">
                <th class="px-4 py-3">Role</th>
                <th class="px-4 py-3">Font</th>
                <th class="px-4 py-3">Size</th>
                <th class="px-4 py-3">Weight</th>
                <th class="px-4 py-3">Line height</th>
                <th class="px-4 py-3">Letter spacing</th>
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
                {{ item.size }} · w{{ item.weight }} · lh {{ item.lineHeight }}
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
          App Shell
        </h2>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-4">
            <div class="flex items-center gap-2 text-sqa-blue">
              <Sidebar class="h-4 w-4" />
              <span class="text-[14px] font-medium text-sqa-text-primary">Collapsible Sidebar</span>
            </div>
            <p class="mt-2 font-mono text-[24px] font-medium tabular-nums text-sqa-text-primary">240px / 64px</p>
            <p class="mt-1 text-[12px] text-sqa-text-secondary">Grouped (~7 items + More) vs collapsed icon-only rail.</p>
          </article>
          <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-4">
            <div class="flex items-center gap-2 text-sqa-blue">
              <Plus class="h-4 w-4" />
              <span class="text-[14px] font-medium text-sqa-text-primary">+ Create Button</span>
            </div>
            <p class="mt-2 font-mono text-[24px] font-medium tabular-nums text-sqa-text-primary">36px · Blue</p>
            <p class="mt-1 text-[12px] text-sqa-text-secondary">Siam Blue primary button anchored at the top of the sidebar.</p>
          </article>
          <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-4">
            <div class="flex items-center gap-2 text-sqa-blue">
              <PanelTop class="h-4 w-4" />
              <span class="text-[14px] font-medium text-sqa-text-primary">Sticky Top Navbar</span>
            </div>
            <p class="mt-2 font-mono text-[24px] font-medium tabular-nums text-sqa-text-primary">56px</p>
            <p class="mt-1 text-[12px] text-sqa-text-secondary">Borderless at scroll top (.sqa-topbar), search, single auth CTA.</p>
          </article>
          <article class="rounded-sqa-md border border-sqa-border bg-sqa-surface p-4">
            <div class="flex items-center gap-2 text-sqa-blue">
              <Smartphone class="h-4 w-4" />
              <span class="text-[14px] font-medium text-sqa-text-primary">Mobile Drawer</span>
            </div>
            <p class="mt-2 font-mono text-[24px] font-medium tabular-nums text-sqa-text-primary">&lt; 768px</p>
            <p class="mt-1 text-[12px] text-sqa-text-secondary">Slide-over navigation drawer triggered from the top bar.</p>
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
                Create
              </button>
              <div class="space-y-1 text-[12px]">
                <div class="rounded-sqa-sm bg-sqa-blue-subtle px-2.5 py-1.5 font-medium text-sqa-blue">Datasets</div>
                <div class="rounded-sqa-sm px-2.5 py-1.5 text-sqa-text-secondary">Competitions</div>
                <div class="rounded-sqa-sm px-2.5 py-1.5 text-sqa-text-secondary">Benchmarks</div>
              </div>
            </div>
            <div class="flex flex-col gap-3">
              <div class="flex h-11 items-center justify-between rounded-sqa-sm border border-sqa-border bg-sqa-surface px-3">
                <span class="text-[12px] text-sqa-text-muted">Sticky top navbar (56px)</span>
                <span class="font-mono text-[12px] text-sqa-text-secondary">Search · Auth</span>
              </div>
              <div class="flex-1 rounded-sqa-sm border border-sqa-border bg-sqa-surface p-4">
                <p class="text-[14px] font-medium text-sqa-text-primary">Main Content Viewport</p>
                <p class="mt-1 text-[12px] text-sqa-text-secondary">
                  Scrollable workspace constrained to 1120px max-width with 4px-grid spacing.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 5. Foundations: Layout, Spacing & Radius -->
      <section class="space-y-4">
        <h2 class="text-[22px] font-medium leading-[1.4] text-sqa-text-primary">
          Foundations — Layout, Spacing &amp; Radius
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
          Core Components
        </h2>

        <!-- Buttons -->
        <div class="space-y-3 rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
          <h3 class="text-[18px] font-medium text-sqa-text-primary">Buttons</h3>
          <div class="flex flex-wrap items-center gap-3">
            <button
              type="button"
              class="inline-flex h-9 items-center justify-center rounded-full bg-sqa-blue px-4 text-[14px] font-medium text-white transition-colors hover:bg-sqa-blue-hover active:bg-sqa-blue-active cursor-pointer"
            >
              Primary (Siam Blue)
            </button>
            <button
              type="button"
              class="inline-flex h-9 items-center justify-center rounded-full border border-sqa-border bg-sqa-surface-elevated px-4 text-[14px] font-medium text-sqa-text-primary transition-colors hover:bg-sqa-surface-hover cursor-pointer"
            >
              Secondary
            </button>
            <button
              type="button"
              class="inline-flex h-9 items-center justify-center rounded-full px-4 text-[14px] font-medium text-sqa-text-secondary transition-colors hover:bg-sqa-surface-hover hover:text-sqa-text-primary cursor-pointer"
            >
              Ghost
            </button>
            <button
              type="button"
              class="inline-flex h-9 items-center justify-center rounded-full border border-sqa-danger/40 bg-sqa-danger/15 px-4 text-[14px] font-medium text-sqa-danger transition-colors hover:bg-sqa-danger/25 cursor-pointer"
            >
              Danger
            </button>
            <button
              type="button"
              class="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-sqa-orange px-4 text-[14px] font-medium text-white transition-colors hover:bg-sqa-orange-hover active:bg-sqa-orange-active cursor-pointer"
            >
              <Plus class="h-4 w-4" />
              Create (10% Accent)
            </button>
          </div>
        </div>

        <!-- Inline Stats Row & Flat Card -->
        <div class="grid gap-4 lg:grid-cols-2">
          <div class="space-y-3 py-2">
            <h3 class="text-[18px] font-medium text-sqa-text-primary">Inline Stats Row (Borderless on --sqa-canvas)</h3>
            <p class="text-[12px] text-sqa-text-muted">
              Rendered directly on the canvas with <code class="font-mono text-sqa-blue">.sqa-stat-item</code> (<code class="font-mono">1px --sqa-border</code> left hairline, no card box).
            </p>
            <div class="grid grid-cols-2 gap-y-4 pt-2 sm:grid-cols-4">
              <div class="sqa-stat-item">
                <p class="font-mono text-[24px] font-medium tabular-nums text-sqa-text-primary">164</p>
                <p class="text-[12px] font-medium text-sqa-text-secondary">Sources</p>
              </div>
              <div class="sqa-stat-item">
                <p class="font-mono text-[24px] font-medium tabular-nums text-sqa-text-primary">1,240</p>
                <p class="text-[12px] font-medium text-sqa-text-secondary">Entities</p>
              </div>
              <div class="sqa-stat-item">
                <p class="font-mono text-[24px] font-medium tabular-nums text-sqa-text-primary">48</p>
                <p class="text-[12px] font-medium text-sqa-text-secondary">Benchmarks</p>
              </div>
              <div class="sqa-stat-item">
                <p class="font-mono text-[24px] font-medium tabular-nums text-sqa-success">99.4%</p>
                <p class="text-[12px] font-medium text-sqa-text-secondary">Verified</p>
              </div>
            </div>
          </div>

          <article class="flex flex-col justify-between gap-3 rounded-sqa-md border border-sqa-border bg-sqa-surface p-5 transition-colors hover:bg-sqa-surface-hover">
            <div class="flex items-start justify-between gap-3">
              <div>
                <h3 class="text-[16px] font-medium leading-[1.4] text-sqa-text-primary">
                  Flat Card Sample
                </h3>
                <p class="mt-1 text-[14px] text-sqa-text-secondary">
                  10px radius, 1px --sqa-border, --sqa-surface, hover shifts to --sqa-surface-hover.
                </p>
              </div>
              <Layers class="h-5 w-5 shrink-0 text-sqa-blue" />
            </div>
            <div class="flex items-center gap-3 text-[12px] font-medium text-sqa-text-muted">
              <span>Dataset</span>
              <span>·</span>
              <span class="font-mono">v2.0</span>
              <span>·</span>
              <span class="text-sqa-success">Verified</span>
            </div>
          </article>
        </div>

        <!-- Search Input & Filter Chips -->
        <div class="space-y-4 rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
          <h3 class="text-[18px] font-medium text-sqa-text-primary">Search Input &amp; Filter Chips</h3>
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="relative w-full max-w-sm">
              <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sqa-text-muted" />
              <input
                v-model="searchSample"
                type="text"
                placeholder="Search datasets, models, papers..."
                class="h-9 w-full rounded-sqa-sm border border-sqa-border bg-sqa-canvas pl-9 pr-3 text-[14px] text-sqa-text-primary placeholder:text-sqa-text-muted focus:border-sqa-blue focus:outline-none"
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
                <th class="px-4 py-3">Resource</th>
                <th class="px-4 py-3">Domain</th>
                <th class="px-4 py-3">Records</th>
                <th class="px-4 py-3">Updated</th>
                <th class="px-4 py-3">Status</th>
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
                    :class="row.status === 'Verified'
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
              Page-Specific Card Anatomy
            </h3>
            <p class="mt-1 text-[14px] text-sqa-text-secondary">
              Compact live samples for each domain surface — flat <code class="font-mono text-[12px] text-sqa-blue">--sqa-surface</code> cards, hairline rows, and <code class="font-mono text-[12px] text-sqa-blue">role="progressbar"</code> tracks.
            </p>
          </div>

          <div class="grid gap-4 md:grid-cols-3">
            <!-- Competition card -->
            <article class="flex flex-col justify-between gap-3 rounded-sqa-md border border-sqa-border bg-sqa-surface p-4 transition-colors hover:bg-sqa-surface-hover">
              <div class="space-y-1.5">
                <div class="flex items-center justify-between gap-2 text-[12px] font-medium">
                  <Badge :variant="getTagVariant('competition')" size="sm">Competition</Badge>
                  <span class="font-mono text-sqa-text-muted">14d left</span>
                </div>
                <h4 class="text-[16px] font-medium leading-[1.4] text-sqa-text-primary">
                  Thai QEC Syndrome Decoder
                </h4>
                <p class="text-[12px] leading-[1.4] text-sqa-text-secondary">
                  Minimize logical error rate on surface-code syndrome traces.
                </p>
              </div>
              <div class="flex items-center justify-between border-t border-sqa-border pt-2.5 text-[12px] font-medium text-sqa-text-muted">
                <span class="font-mono text-sqa-text-primary">฿150,000</span>
                <span>42 teams</span>
              </div>
            </article>

            <!-- Dataset card -->
            <article class="flex flex-col justify-between gap-3 rounded-sqa-md border border-sqa-border bg-sqa-surface p-4 transition-colors hover:bg-sqa-surface-hover">
              <div class="space-y-1.5">
                <div class="flex items-center justify-between gap-2 text-[12px] font-medium">
                  <Badge :variant="getTagVariant('dataset')" size="sm">Dataset</Badge>
                  <Badge :variant="getTagVariant('approved')" size="sm">Verified</Badge>
                </div>
                <h4 class="text-[16px] font-medium leading-[1.4] text-sqa-text-primary">
                  thai-quantum-corpus-v2
                </h4>
                <p class="text-[12px] leading-[1.4] text-sqa-text-secondary">
                  Curated Thai &amp; English quantum research papers, labs, and citations.
                </p>
              </div>
              <div class="flex items-center justify-between border-t border-sqa-border pt-2.5 font-mono text-[12px] text-sqa-text-muted">
                <span>14,820 rows</span>
                <span>248 MB</span>
              </div>
            </article>

            <!-- Model card -->
            <article class="flex flex-col justify-between gap-3 rounded-sqa-md border border-sqa-border bg-sqa-surface p-4 transition-colors hover:bg-sqa-surface-hover">
              <div class="space-y-1.5">
                <div class="flex items-center justify-between gap-2 text-[12px] font-medium">
                  <Badge :variant="getTagVariant('model')" size="sm">Model</Badge>
                  <Badge :variant="getTagVariant('pytorch')" :tag="'pytorch'" size="sm">PyTorch</Badge>
                </div>
                <h4 class="text-[16px] font-medium leading-[1.4] text-sqa-text-primary">
                  qatlas-mwpm-neural-v1
                </h4>
                <p class="text-[12px] leading-[1.4] text-sqa-text-secondary">
                  Pretrained graph decoder for d=5 rotated surface code benchmarks.
                </p>
              </div>
              <div class="flex items-center justify-between border-t border-sqa-border pt-2.5 font-mono text-[12px] text-sqa-text-muted">
                <span>12.4M params</span>
                <span class="text-sqa-text-primary">99.1% acc</span>
              </div>
            </article>
          </div>

          <div class="grid gap-4 md:grid-cols-2">
            <!-- Notebook row -->
            <div class="space-y-2">
              <p class="text-[12px] font-medium text-sqa-text-secondary">Notebook row</p>
              <div class="flex items-center justify-between gap-3 rounded-sqa-md border border-sqa-border bg-sqa-surface px-4 py-3 transition-colors hover:bg-sqa-surface-hover">
                <div class="min-w-0">
                  <p class="truncate text-[14px] font-medium text-sqa-text-primary">
                    Baseline Stim Syndrome Simulation
                  </p>
                  <p class="text-[12px] text-sqa-text-muted">
                    by @siam-qec · Python · Updated 3h ago
                  </p>
                </div>
                <span class="shrink-0 rounded-sqa-sm border border-sqa-border bg-sqa-surface-elevated px-2.5 py-1 font-mono text-[12px] text-sqa-text-primary">
                  ▲ 38
                </span>
              </div>
            </div>

            <!-- Course card -->
            <div class="space-y-2">
              <p class="text-[12px] font-medium text-sqa-text-secondary">Course card (with progressbar)</p>
              <article class="space-y-2.5 rounded-sqa-md border border-sqa-border bg-sqa-surface p-4">
                <div class="flex items-center justify-between gap-2">
                  <h4 class="text-[16px] font-medium leading-[1.4] text-sqa-text-primary">
                    Quantum Error Correction Basics
                  </h4>
                  <span class="font-mono text-[12px] font-medium text-sqa-blue">65%</span>
                </div>
                <div
                  class="sqa-progress-track"
                  role="progressbar"
                  aria-label="Quantum Error Correction Basics progress"
                  aria-valuenow="65"
                  aria-valuemin="0"
                  aria-valuemax="100"
                >
                  <div class="sqa-progress-fill" style="width: 65%" />
                </div>
                <p class="text-[12px] text-sqa-text-muted">4 of 6 modules completed</p>
              </article>
            </div>
          </div>

          <!-- Discussion hairline row -->
          <div class="space-y-2">
            <p class="text-[12px] font-medium text-sqa-text-secondary">Discussion hairline row (.sqa-discussion-row)</p>
            <div class="border-t border-sqa-border">
              <div class="sqa-discussion-row flex items-center justify-between gap-4 px-3 py-3">
                <div class="min-w-0">
                  <p class="truncate text-[14px] font-medium text-sqa-text-primary">
                    Standardizing Thai quantum terminology across corpus v2
                  </p>
                  <p class="text-[12px] text-sqa-text-muted">
                    @kmitl-quantum · 2h ago · Governance
                  </p>
                </div>
                <span class="shrink-0 font-mono text-[12px] text-sqa-text-secondary">19 replies</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Badge Showcase -->
        <div class="space-y-6 rounded-sqa-md border border-sqa-border bg-sqa-surface p-5">
          <div class="space-y-1">
            <h3 class="text-[18px] font-medium text-sqa-text-primary">Badge — Solid Tag Pills</h3>
            <p class="text-[13px] text-sqa-text-secondary">
              Vibrant solid-filled rounded pills with monochrome leading tech logos, crisp contrast on dark surfaces, and deterministic tag variants via getTagVariant().
            </p>
          </div>

          <div class="space-y-2.5">
            <p class="text-[12px] font-medium text-sqa-text-secondary">Variants (8)</p>
            <div class="flex flex-wrap items-center gap-2">
              <Badge v-for="variant in badgeVariants" :key="variant" :variant="variant" size="md">
                {{ variant }}
              </Badge>
            </div>
          </div>

          <div class="space-y-2.5">
            <p class="text-[12px] font-medium text-sqa-text-secondary">Contextual Tags &amp; Monochrome Tech Logos</p>
            <div class="flex flex-wrap items-center gap-2">
              <Badge
                v-for="tag in badgeTags"
                :key="tag"
                :variant="getTagVariant(tag)"
                :tag="tag"
                size="md"
              >
                {{ tag }}
              </Badge>
            </div>
          </div>

          <div class="space-y-2.5">
            <p class="text-[12px] font-medium text-sqa-text-secondary">Sizes (3)</p>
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
            <h3 class="text-[18px] font-medium text-sqa-text-primary">HexBadge</h3>
            <p class="text-[13px] text-sqa-text-secondary">
              Hexagonal achievement, provenance, and status badges across all variants, surface patterns, quantum icons, count pills, and sizes.
            </p>
          </div>

          <!-- All 7 Variants -->
          <div class="space-y-2.5">
            <p class="text-[12px] font-medium text-sqa-text-secondary">Variants (7)</p>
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
            <p class="text-[12px] font-medium text-sqa-text-secondary">Patterns (3)</p>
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
            <p class="text-[12px] font-medium text-sqa-text-secondary">Quantum Icons &amp; Count Pill</p>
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
            <p class="text-[12px] font-medium text-sqa-text-secondary">Sizes (4)</p>
            <div class="flex flex-wrap items-end gap-4">
              <div
                v-for="sz in hexSizes"
                :key="sz"
                class="flex flex-col items-center gap-1.5 rounded-sqa-sm border border-sqa-border bg-sqa-canvas px-3 py-2.5"
              >
                <HexBadge variant="emerald" icon="course" :size="sz" :label="`size ${sz}`" :count="3" />
                <span class="font-mono text-[11px] text-sqa-text-muted">{{ sz }}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 7. Tokens -->
      <section class="space-y-4">
        <h2 class="text-[22px] font-medium leading-[1.4] text-sqa-text-primary">
          Tokens
        </h2>
        <div class="overflow-x-auto rounded-sqa-md border border-sqa-border bg-sqa-surface">
          <table class="w-full border-collapse text-left text-[14px]">
            <thead>
              <tr class="border-b border-sqa-border bg-sqa-surface-elevated text-[12px] font-medium text-sqa-text-secondary">
                <th class="px-4 py-3">CSS Custom Property</th>
                <th class="px-4 py-3">Value</th>
                <th class="px-4 py-3">Usage</th>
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
          Do / Don't
        </h2>
        <div class="grid gap-4 md:grid-cols-2">
          <article class="rounded-sqa-md border border-sqa-success/40 bg-sqa-surface p-5">
            <div class="flex items-center gap-2 text-sqa-success">
              <Check class="h-4 w-4" />
              <h3 class="text-[18px] font-medium">Do</h3>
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
              <h3 class="text-[18px] font-medium">Don't</h3>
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

<script setup lang="ts">
import { computed } from 'vue'
import Card from '@/components/ui/Card.vue'
import CountTo from '@/components/ui/CountTo.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
import QuantumCat from '@/components/visual/QuantumCat.vue'
import { useStatsSummaryQuery } from '@/api/queries'
import { lang } from '@/composables/useLocale'

const { data: stats } = useStatsSummaryQuery()
const isThai = computed(() => lang.value === 'th')
const yearRange = computed(() => {
  const range = stats.value?.year_range
  return range ? `${range[0]}—${range[1]}` : '—'
})

const copy = computed(() =>
  isThai.value
      ? {
        title: 'แผนที่ภูมิทัศน์ควอนตัมไทย',
        titleLines: ['แผนที่ภูมิทัศน์', 'ควอนตัมไทย'],
        secondary: 'เข้าสู่ Dashboard',
        stats: {
          sources: 'แหล่งข้อมูล',
          triplets: 'ชุด SRO',
          sites: 'พิกัดภูมิศาสตร์',
          span: 'ช่วงข้อมูล',
        },
        principlesTitle: 'ทำไมเราสร้าง Atlas นี้',
        principlesLead:
          'ข้อมูลควอนตัมของไทยกระจายอยู่ตามสื่อ มหาวิทยาลัย หน่วยงานรัฐ และวิดีโอออนไลน์ การมองภาพรวมจึงต้องเริ่มจากการเก็บข้อมูลอย่างเป็นระบบและรักษาร่องรอยที่มา',
        principles: [
          {
            title: 'Provenance first',
            description: 'ทุกข้อความและความสัมพันธ์เชื่อมกลับไปยังแหล่งข้อมูลต้นทางที่ตรวจสอบได้',
          },
          {
            title: 'Thai context',
            description: 'ออกแบบสำหรับสถานที่ สถาบัน และบริบทของระบบนิเวศควอนตัมไทยโดยเฉพาะ',
          },
          {
            title: 'Multiple lenses',
            description: 'มองได้ทั้งแผนที่ เครือข่าย แนวโน้ม และคลังข้อมูล จาก corpus เดียวกัน',
          },
        ],
        methodTitle: 'จากแหล่งข้อมูล สู่สัญญาณ',
        steps: [
          { title: 'Collect', description: 'รวบรวมข่าว งานวิจัย วิดีโอ และประกาศจากช่องทางที่หลากหลาย' },
          { title: 'Extract', description: 'สกัดความสัมพันธ์แบบ subject–relation–object และจัดหมวดหมู่โดเมน' },
          { title: 'Explore', description: 'สำรวจผ่านแผนที่ เครือข่าย สถิติ และคลังข้อมูล พร้อมหลักฐานต้นทาง' },
        ],
        ctaTitle: 'เริ่มจากแหล่งข้อมูล',
        ctaLead: 'เปิด Atlas แล้วเลือกมุมมองที่คุณต้องการ',
      }
    : {
        title: 'A living map of Thai quantum intelligence',
        titleLines: ['A living map of Thai', 'quantum intelligence'],
        secondary: 'Enter Dashboard',
        stats: {
          sources: 'Sources',
          triplets: 'SRO sets',
          sites: 'Geolocated sites',
          span: 'Time span',
        },
        principlesTitle: 'Why we built this Atlas',
        principlesLead:
          'Thai quantum signals are scattered across media, universities, government, and video. Seeing the bigger picture starts with structured collection and a traceable record of where every signal came from.',
        principles: [
          {
            title: 'Provenance first',
            description: 'Every claim and relationship links back to a source you can inspect.',
          },
          {
            title: 'Thai context',
            description: 'Built around the places, institutions, and dynamics of the Thai quantum ecosystem.',
          },
          {
            title: 'Multiple lenses',
            description: 'Move between maps, networks, trends, and the source library from one corpus.',
          },
        ],
        methodTitle: 'From source to signal',
        steps: [
          { title: 'Collect', description: 'Gather news, research, videos, and announcements across channels.' },
          { title: 'Extract', description: 'Extract subject–relation–object triplets and classify quantum domains.' },
          { title: 'Explore', description: 'Move through maps, networks, trends, and the source library with evidence intact.' },
        ],
        ctaTitle: 'Start with the source.',
        ctaLead: 'Open the Atlas and choose the lens you need.',
      }
)
</script>

<template>
  <PageShell>
    <div class="w-full space-y-8 pb-10">
      <PageHeader :title="copy.title" :description="copy.principlesLead">
        <template #actions>
          <router-link
            to="/dashboard"
            class="inline-flex h-9 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white no-underline transition-colors hover:bg-accent-hover"
          >
            {{ copy.secondary }}
          </router-link>
        </template>
      </PageHeader>

      <Card padding="none" custom-class="relative overflow-hidden">
        <div class="relative flex min-h-[320px] flex-col justify-between gap-8 p-6 sm:p-8">
          <div class="relative z-10 grid gap-6 lg:grid-cols-2">
            <div>
              <h2 class="text-lg font-semibold text-primary m-0">{{ copy.principlesTitle }}</h2>
              <p class="mt-2 text-sm leading-6 text-secondary m-0">{{ copy.principlesLead }}</p>
            </div>
            <div class="space-y-3">
              <div v-for="principle in copy.principles" :key="principle.title">
                <h3 class="text-sm font-semibold text-primary m-0">{{ principle.title }}</h3>
                <p class="mt-1 text-xs leading-5 text-secondary m-0">{{ principle.description }}</p>
              </div>
            </div>
          </div>

          <div class="relative z-10 max-w-xl">
            <p class="text-xl font-semibold text-primary m-0">
              <span v-for="(line, index) in copy.titleLines" :key="index" class="block">{{ line }}</span>
            </p>
          </div>

          <div class="pointer-events-none absolute bottom-0 right-4 z-0 h-[200px] w-[200px] opacity-85 sm:h-[240px] sm:w-[240px]">
            <QuantumCat height="100%" />
          </div>
        </div>
      </Card>

      <section class="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card padding="compact" custom-class="items-center justify-center text-center min-h-[112px]">
          <strong class="text-3xl font-semibold text-primary tabular-nums leading-none">
            <CountTo v-if="stats" :value="stats.total_sources" :duration="1000" />
            <span v-else>—</span>
          </strong>
          <span class="text-xs font-medium text-secondary">{{ copy.stats.sources }}</span>
        </Card>
        <Card padding="compact" custom-class="items-center justify-center text-center min-h-[112px]">
          <strong class="text-3xl font-semibold text-primary tabular-nums leading-none">
            <CountTo v-if="stats" :value="stats.total_triplets" format :duration="1200" />
            <span v-else>—</span>
          </strong>
          <span class="text-xs font-medium text-secondary">{{ copy.stats.triplets }}</span>
        </Card>
        <Card padding="compact" custom-class="items-center justify-center text-center min-h-[112px]">
          <strong class="text-3xl font-semibold text-primary tabular-nums leading-none">
            <CountTo v-if="stats" :value="stats.geo_count" :duration="900" />
            <span v-else>—</span>
          </strong>
          <span class="text-xs font-medium text-secondary">{{ copy.stats.sites }}</span>
        </Card>
        <Card padding="compact" custom-class="items-center justify-center text-center min-h-[112px]">
          <strong class="text-2xl font-semibold text-primary tabular-nums leading-none">{{ yearRange }}</strong>
          <span class="text-xs font-medium text-secondary">{{ copy.stats.span }}</span>
        </Card>
      </section>

      <Card :title="copy.methodTitle">
        <template #header-right>
          <router-link to="/database" class="text-xs font-medium text-accent no-underline transition-colors hover:text-accent-hover">
            {{ isThai ? 'เปิดคลังข้อมูล' : 'Browse source library' }} ↗
          </router-link>
        </template>
        <div class="grid gap-4 md:grid-cols-3">
          <div v-for="step in copy.steps" :key="step.title" class="rounded-md border border-subtle bg-page p-4">
            <h3 class="text-sm font-semibold text-primary m-0">{{ step.title }}</h3>
            <p class="mt-1.5 text-xs leading-5 text-secondary m-0">{{ step.description }}</p>
          </div>
        </div>
      </Card>

      <Card>
        <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 class="text-lg font-semibold text-primary m-0">{{ copy.ctaTitle }}</h2>
            <p class="mt-1 text-sm text-secondary m-0">{{ copy.ctaLead }}</p>
          </div>
          <router-link
            to="/dashboard"
            class="inline-flex h-9 flex-none items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white no-underline transition-colors hover:bg-accent-hover"
          >
            {{ copy.secondary }}
          </router-link>
        </div>
      </Card>

      <p class="px-2 flex flex-wrap justify-center gap-x-3 text-xs text-muted m-0">
        <span>Boundaries: Natural Earth</span>
        <span>GeoThai / OCHA COD-AB (CC BY 3.0 IGO)</span>
        <span>Cat model: Vuena (CC0)</span>
      </p>
    </div>
  </PageShell>
</template>

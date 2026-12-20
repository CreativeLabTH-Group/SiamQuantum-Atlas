<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { useAuthUserQuery, useCategoriesQuery, useSubmitDataMutation } from '@/api/queries'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageShell from '@/components/ui/PageShell.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import AuthMenu from '@/components/auth/AuthMenu.vue'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { t } from '@/composables/useLocale'
import { THAI_PROVINCES } from '@/lib/provinces'

const { data: authUser, isPending: isAuthPending } = useAuthUserQuery()
const { data: apiCategories, isPending: isCategoriesPending } = useCategoriesQuery()
const queryClient = useQueryClient()
const mutation = useSubmitDataMutation()

const title = ref('')
const url = ref('')
const selectedCategory = ref('')
const customCategory = ref('')
const handle = ref('')
const province = ref('none')
const isSubmitting = ref(false)
const statusMessage = ref<{ type: 'success' | 'error'; text: string } | null>(null)

const categories = computed(() => {
  const names = new Set<string>()
  for (const cat of apiCategories.value ?? []) {
    if (cat.name?.trim()) names.add(cat.name.trim())
  }
  return Array.from(names).sort((a, b) => a.localeCompare(b))
})

const isCustomCategory = computed(
  () => categories.value.length === 0 || selectedCategory.value === '__custom__'
)

const resolvedCategory = computed(() =>
  isCustomCategory.value ? customCategory.value.trim() : selectedCategory.value.trim()
)

function localizeCategory(value: string): string {
  switch (value.trim()) {
    case 'Quantum Computing':
      return t('Quantum Computing')
    case 'Research':
      return t('Research')
    case 'News':
      return t('News')
    case 'Research Paper':
      return t('Research Paper')
    case 'Paper':
      return t('Paper')
    case 'Article':
      return t('Article')
    case 'Video':
      return t('Video')
    case 'Lecture':
      return t('Lecture')
    case 'Publication':
      return t('Publication')
    case 'University':
      return t('University')
    case 'Event':
      return t('Event')
    default:
      return value
  }
}

function submitResearch() {
  if (!title.value || !url.value || !resolvedCategory.value) return
  isSubmitting.value = true
  statusMessage.value = null

  mutation.mutate(
    {
      title: title.value.trim(),
      url: url.value.trim(),
      category: resolvedCategory.value,
      handle: handle.value.trim() || undefined,
      province_code: province.value === 'none' ? null : province.value,
    },
    {
      onSuccess: () => {
        statusMessage.value = {
          type: 'success',
          text: t('Research source submitted successfully! An admin will review it before it is published.'),
        }
        title.value = ''
        url.value = ''
        selectedCategory.value = ''
        customCategory.value = ''
        handle.value = ''
        province.value = 'none'
        isSubmitting.value = false
        queryClient.invalidateQueries({ queryKey: ['submitted-data', 'mine'] })
      },
      onError: (err: any) => {
        statusMessage.value = {
          type: 'error',
          text: err?.message || t('Failed to submit source to pipeline. Please verify URL formatting.'),
        }
        isSubmitting.value = false
      },
    }
  )
}
</script>

<template>
  <PageShell>
    <div class="w-full select-none pb-6 space-y-6">
      <PageHeader
        :title="t('Research Input')"
        :description="t('Community Research Ingest — Contribute articles, lab papers, university announcements, or lecture videos to expand the Thai quantum knowledge graph.')"
      />

      <div
        v-if="isAuthPending || (authUser && isCategoriesPending)"
        class="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-5 items-stretch"
        aria-busy="true"
        aria-hidden="true"
      >
        <Skeleton class="h-[28rem] w-full rounded-2xl" />
        <Skeleton class="h-[28rem] w-full rounded-2xl" />
      </div>

      <!-- Signed out -->
      <EmptyState
        v-else-if="!authUser"
        :title="t('Sign in to submit research.')"
        :description="t('Sign in to access submission features and analyst privileges.')"
      >
        <template #action>
          <AuthMenu variant="cta" />
        </template>
      </EmptyState>

      <div v-else class="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-5 items-stretch">
        <!-- Form -->
        <Card :title="t('Submit Quantum Research')">
          <template #header-right>
            <Badge variant="primary">{{ t('AI Pipeline') }}</Badge>
          </template>

          <form @submit.prevent="submitResearch" class="space-y-4">
            <div class="space-y-1.5">
              <label class="text-xs font-medium text-secondary block">
                {{ t('Research Title') }} <span class="text-accent">*</span>
              </label>
              <input
                v-model="title"
                type="text"
                required
                :placeholder="t('e.g. Chulalongkorn launches quantum computing research center')"
                class="h-10 w-full min-w-0 px-3 rounded-sm border border-subtle bg-page hover:bg-surface-hover/50 focus:bg-page text-base md:text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 transition-colors"
              >
            </div>

            <div class="space-y-1.5">
              <label class="text-xs font-medium text-secondary block">
                {{ t('Source URL') }} <span class="text-accent">*</span>
              </label>
              <input
                v-model="url"
                type="url"
                required
                :placeholder="t('https://chula.ac.th/news/... or https://youtube.com/watch?v=...')"
                class="h-10 w-full min-w-0 px-3 rounded-sm border border-subtle bg-page hover:bg-surface-hover/50 focus:bg-page text-base md:text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 transition-colors"
              >
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-[repeat(3,minmax(0,1fr))] sm:grid-rows-[auto_auto] gap-3">
              <div class="grid min-w-0 gap-1.5 sm:row-span-2 sm:grid-rows-subgrid">
                <label class="text-xs font-medium text-secondary block">
                  {{ t('Category') }} <span class="text-accent">*</span>
                </label>
                <div class="space-y-2 min-w-0">
                  <Select v-if="categories.length > 0" v-model="selectedCategory">
                    <SelectTrigger class="w-full min-w-0 h-10 text-sm overflow-hidden [&>span]:min-w-0 [&>span]:truncate">
                      <SelectValue :placeholder="t('Select a category')" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem v-for="item in categories" :key="item" :value="item">
                        {{ localizeCategory(item) }}
                      </SelectItem>
                      <SelectItem value="__custom__">{{ t('Other / Custom...') }}</SelectItem>
                    </SelectContent>
                  </Select>
                  <input
                    v-if="isCustomCategory"
                    v-model="customCategory"
                    type="text"
                    required
                    :placeholder="t('Enter category name')"
                    class="h-10 w-full min-w-0 px-3 rounded-sm border border-subtle bg-page hover:bg-surface-hover/50 focus:bg-page text-base md:text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 transition-colors"
                  >
                </div>
              </div>

              <div class="grid min-w-0 gap-1.5 sm:row-span-2 sm:grid-rows-subgrid">
                <label class="text-xs font-medium text-secondary block">
                  {{ t('Province (Optional)') }}
                </label>
                <Select v-model="province">
                  <SelectTrigger class="w-full min-w-0 h-10 text-sm overflow-hidden [&>span]:min-w-0 [&>span]:truncate">
                    <SelectValue :placeholder="t('Select a province')" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{{ t('Not specified (country-level)') }}</SelectItem>
                    <SelectItem v-for="item in THAI_PROVINCES" :key="item" :value="item">
                      {{ item }}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div class="grid min-w-0 gap-1.5 sm:row-span-2 sm:grid-rows-subgrid">
                <label class="text-xs font-medium text-secondary block">
                  {{ t('Contributor Handle (Optional)') }}
                </label>
                <input
                  v-model="handle"
                  type="text"
                  :placeholder="t('@researcher_name or institution')"
                  class="h-10 w-full min-w-0 px-3 rounded-sm border border-subtle bg-page hover:bg-surface-hover/50 focus:bg-page text-base md:text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 transition-colors"
                >
              </div>
            </div>

            <div v-if="statusMessage">
              <Alert :variant="statusMessage.type === 'success' ? 'success' : 'danger'">
                {{ statusMessage.text }}
              </Alert>
            </div>

            <Button
              type="submit"
              variant="primary"
              :disabled="isSubmitting"
              class="w-full"
            >
              <span v-if="isSubmitting" class="w-3.5 h-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
              <span>{{ isSubmitting ? t('Evaluating & Ingesting...') : t('Submit to Atlas Pipeline') }}</span>
            </Button>
          </form>
        </Card>

        <!-- How it works -->
        <Card :title="t('How it works')" custom-class="justify-between">
          <ol class="space-y-4 m-0 p-0 list-none">
            <li class="flex gap-3">
              <span class="w-6 h-6 rounded-full bg-accent-tint border border-accent/30 text-accent flex items-center justify-center text-xs font-semibold flex-shrink-0">1</span>
              <div>
                <p class="text-sm font-semibold text-primary m-0">{{ t('Submit a source') }}</p>
                <p class="text-xs text-secondary m-0 mt-0.5">{{ t('Add the title, URL, and quantum category of the research or article.') }}</p>
              </div>
            </li>
            <li class="flex gap-3">
              <span class="w-6 h-6 rounded-full bg-accent-tint border border-accent/30 text-accent flex items-center justify-center text-xs font-semibold flex-shrink-0">2</span>
              <div>
                <p class="text-sm font-semibold text-primary m-0">{{ t('AI extracts knowledge') }}</p>
                <p class="text-xs text-secondary m-0 mt-0.5">{{ t('The pipeline extracts SRO triplets and geolocates the source automatically.') }}</p>
              </div>
            </li>
            <li class="flex gap-3">
              <span class="w-6 h-6 rounded-full bg-accent-tint border border-accent/30 text-accent flex items-center justify-center text-xs font-semibold flex-shrink-0">3</span>
              <div>
                <p class="text-sm font-semibold text-primary m-0">{{ t('Admin review') }}</p>
                <p class="text-xs text-secondary m-0 mt-0.5">{{ t('An admin verifies the submission before it is published to the Atlas.') }}</p>
              </div>
            </li>
          </ol>

          <div class="rounded-sm border border-subtle bg-page p-3.5 text-xs text-secondary space-y-1.5">
            <div class="flex items-center justify-between gap-3">
              <span>{{ t('Model: Claude 3.5 Sonnet') }}</span>
              <span class="text-primary font-medium">{{ t('Enabled') }}</span>
            </div>
            <div class="flex items-center justify-between gap-3">
              <span>{{ t('Provenance Integrity') }}</span>
              <span class="text-primary font-medium">{{ t('Enabled') }}</span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  </PageShell>
</template>

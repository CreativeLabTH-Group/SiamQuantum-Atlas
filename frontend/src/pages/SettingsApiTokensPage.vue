<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { AlertTriangle, Check, Copy, Plus, Trash2 } from 'lucide-vue-next'
import Alert from '@/components/ui/Alert.vue'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import Input from '@/components/ui/Input.vue'
import Modal from '@/components/ui/Modal.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import SettingsPageLayout from '@/components/SettingsPageLayout.vue'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui'
import { t } from '@/composables/useLocale'
import { formatDate as formatLocaleDate } from '@/lib/format'
import { getTagVariant } from '@/lib/tagStyle'

type TokenStatus = 'active' | 'revoked' | 'expired'

interface ApiToken {
  id: string
  name: string
  prefix: string
  scopes: string[]
  created_at: string
  expires_at: string
  last_used_at: string | null
  revoked_at: string | null
  status: TokenStatus
}

interface CreatedToken {
  token: string
  name: string
  prefix: string
}

const tokenScopes = computed(() => [
  {
    value: 'read',
    description: t('Read your profile, notifications, and private resources.'),
  },
  {
    value: 'datasets:write',
    description: t('Create datasets and publish dataset versions.'),
  },
  {
    value: 'submissions:write',
    description: t('Submit research data and benchmark submissions.'),
  },
  {
    value: 'notebooks:write',
    description: t('Create, edit, queue, fork, and delete notebooks.'),
  },
  {
    value: 'models:write',
    description: t('Create models and publish model versions.'),
  },
  {
    value: 'discussions:write',
    description: t('Create threads, replies, and edit discussions.'),
  },
])

const expiryOptions = computed(() => [
  { value: '7', label: t('7 days') },
  { value: '30', label: t('30 days') },
  { value: '90', label: t('90 days') },
  { value: '365', label: t('365 days') },
])

const curlExample =
  'curl -s -H "Authorization: Bearer $SQA_TOKEN" http://localhost:8766/api/auth/me'

const tokens = ref<ApiToken[]>([])
const isLoading = ref(true)
const loadError = ref('')

const tokenName = ref('')
const selectedScopes = ref<string[]>(['read'])
const expiresInDays = ref('90')
const nameError = ref('')
const scopeError = ref('')
const createError = ref('')
const isCreating = ref(false)

const createdToken = ref<CreatedToken | null>(null)
const copied = ref(false)

const revokeTarget = ref<ApiToken | null>(null)
const revokeError = ref('')
const isRevoking = ref(false)

async function loadTokens() {
  loadError.value = ''
  try {
    const response = await fetch('/api/tokens')
    const json = await response.json().catch(() => null)
    if (!response.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Failed to load API tokens.'))
    }
    tokens.value = Array.isArray(json.data?.tokens) ? (json.data.tokens as ApiToken[]) : []
  } catch (err: unknown) {
    loadError.value = err instanceof Error ? err.message : t('Failed to load API tokens.')
  } finally {
    isLoading.value = false
  }
}

onMounted(loadTokens)

function onNameInput(value: string) {
  tokenName.value = value
  nameError.value = ''
}

async function createToken() {
  if (isCreating.value) return
  nameError.value = ''
  scopeError.value = ''
  createError.value = ''

  const name = tokenName.value.trim()
  if (!name || name.length > 60) {
    nameError.value = t('Token name must be 1–60 characters.')
    return
  }
  if (selectedScopes.value.length === 0) {
    scopeError.value = t('Select at least one scope.')
    return
  }

  isCreating.value = true
  copied.value = false
  try {
    const response = await fetch('/api/tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        scopes: selectedScopes.value,
        expiresInDays: Number(expiresInDays.value),
      }),
    })
    const json = await response.json().catch(() => null)
    if (!response.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Failed to create API token.'))
    }
    createdToken.value = {
      token: json.data.token as string,
      name: json.data.name as string,
      prefix: json.data.prefix as string,
    }
    tokenName.value = ''
    await loadTokens()
  } catch (err: unknown) {
    createError.value = err instanceof Error ? err.message : t('Failed to create API token.')
  } finally {
    isCreating.value = false
  }
}

async function copyToken() {
  if (!createdToken.value) return
  try {
    await navigator.clipboard.writeText(createdToken.value.token)
    copied.value = true
    window.setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch (err: unknown) {
    createError.value = err instanceof Error ? err.message : t('Failed to copy token.')
  }
}

function openRevoke(token: ApiToken) {
  revokeError.value = ''
  revokeTarget.value = token
}

function closeRevoke() {
  if (isRevoking.value) return
  revokeTarget.value = null
  revokeError.value = ''
}

async function confirmRevoke() {
  if (!revokeTarget.value || isRevoking.value) return
  isRevoking.value = true
  revokeError.value = ''
  try {
    const id = revokeTarget.value.id
    const response = await fetch(`/api/tokens/${encodeURIComponent(id)}`, { method: 'DELETE' })
    const json = await response.json().catch(() => null)
    if (!response.ok || !json?.ok) {
      throw new Error(json?.error?.message || t('Failed to revoke API token.'))
    }
    revokeTarget.value = null
    await loadTokens()
  } catch (err: unknown) {
    revokeError.value = err instanceof Error ? err.message : t('Failed to revoke API token.')
  } finally {
    isRevoking.value = false
  }
}

function formatTokenDate(value: string | null): string {
  if (!value) return t('Never')
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return formatLocaleDate(date, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function statusLabel(status: TokenStatus): string {
  if (status === 'active') return t('Active')
  if (status === 'revoked') return t('Revoked')
  return t('Expired')
}

function statusVariant(status: TokenStatus): 'success' | 'danger' | 'neutral' {
  if (status === 'active') return 'success'
  if (status === 'revoked') return 'danger'
  return 'neutral'
}
</script>

<template>
  <SettingsPageLayout
    active="api-tokens"
    :title="t('API Tokens')"
    :description="t('Create personal access tokens to call write endpoints from scripts, notebooks, and CI.')"
  >
    <Alert v-if="loadError" variant="danger" :title="t('Failed to load API tokens')">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span class="min-w-0 break-words">{{ loadError }}</span>
          <Button type="button" variant="secondary" size="sm" @click="loadTokens" class="min-h-10">
            {{ t('Retry') }}
          </Button>
        </div>
      </Alert>

      <Card
        :title="t('Create API Token')"
        :subtitle="t('Tokens inherit your account access and cannot be used for admin or account-management endpoints.')"
      >
        <form class="space-y-5" @submit.prevent="createToken">
          <Input
            :model-value="tokenName"
            :label="t('Token name')"
            :placeholder="t('e.g. Colab training script')"
            :hint="t('1–60 characters. Use a name you can recognize later.')"
            :error="nameError"
            @update:model-value="onNameInput"
          />

          <div class="space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-medium text-secondary">{{ t('Scopes') }}</span>
              <span class="text-[11px] text-muted">
                {{ t('Select the minimum scopes the script needs.') }}
              </span>
            </div>
            <div class="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              <label
                v-for="scope in tokenScopes"
                :key="scope.value"
                class="flex min-h-10 cursor-pointer items-start gap-2.5"
              >
                <input
                  v-model="selectedScopes"
                  type="checkbox"
                  :value="scope.value"
                  class="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-subtle bg-page accent-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
                  @change="scopeError = ''"
                />
                <span class="min-w-0 space-y-0.5">
                  <span class="block font-mono text-xs font-medium text-primary">
                    {{ scope.value }}
                  </span>
                  <span class="block text-xs leading-snug text-muted">
                    {{ scope.description }}
                  </span>
                </span>
              </label>
            </div>
            <p v-if="scopeError" class="text-xs text-danger m-0">{{ scopeError }}</p>
          </div>

          <div
            class="flex flex-col gap-4 border-t border-subtle pt-5 sm:flex-row sm:items-end sm:justify-between"
          >
            <div class="w-full space-y-1.5 sm:max-w-xs">
              <label class="block text-xs font-medium text-secondary">{{ t('Expires in') }}</label>
              <Select v-model="expiresInDays">
                <SelectTrigger class="h-10 w-full text-base md:text-sm">
                  <SelectValue :placeholder="t('Select expiry')" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="option in expiryOptions"
                    :key="option.value"
                    :value="option.value"
                  >
                    {{ option.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <p class="text-xs text-muted m-0">
                {{ t('Tokens expire automatically. Non-expiring tokens are not supported.') }}
              </p>
            </div>

            <Button type="submit" variant="primary" :disabled="isCreating">
              <Plus class="h-4 w-4" />
              <span>{{ isCreating ? t('Generating...') : t('Generate token') }}</span>
            </Button>
          </div>

          <p v-if="createError" class="text-xs text-danger m-0">{{ createError }}</p>
        </form>
      </Card>

      <Card
        v-if="createdToken"
        :title="t('New API Token')"
        :subtitle="createdToken.name"
      >
        <div class="space-y-3">
          <p class="m-0 flex items-center gap-1.5 text-xs font-medium text-sqa-warning">
            <AlertTriangle class="h-3.5 w-3.5 shrink-0" />
            <span>{{ t("You won't be able to see this token again.") }}</span>
          </p>
          <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
            <code
              class="min-w-0 max-w-full flex-1 overflow-x-auto rounded-lg bg-surface-elevated px-3 py-2 font-mono text-xs text-primary"
            >{{ createdToken.token }}</code>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              class="shrink-0 min-h-10"
              @click="copyToken"
            >
              <Check v-if="copied" class="h-3.5 w-3.5" />
              <Copy v-else class="h-3.5 w-3.5" />
              <span>{{ copied ? t('Copied') : t('Copy token') }}</span>
            </Button>
          </div>
          <p class="m-0 text-xs text-secondary">
            {{ t('Store it in an environment variable or secret manager before leaving this page.') }}
          </p>
        </div>
      </Card>

      <Card
        :title="t('Your API Tokens')"
        :subtitle="t('Active, expired, and revoked tokens for this account.')"
      >
        <div v-if="isLoading" class="space-y-4 py-1" aria-busy="true" aria-hidden="true">
          <div v-for="i in 4" :key="i" class="flex items-center gap-4">
            <Skeleton height="h-4" width="w-1/4" />
            <Skeleton height="h-4" width="w-1/4" />
            <Skeleton height="h-4" width="w-1/6" />
            <Skeleton height="h-4" width="w-1/6" />
          </div>
        </div>

        <div v-else-if="tokens.length === 0" class="space-y-4">
          <div>
            <p class="m-0 text-sm font-medium text-primary">{{ t('No API tokens yet') }}</p>
            <p class="mt-1 m-0 text-xs text-secondary">
              {{ t('Create a token above to call write endpoints from scripts, notebooks, or CI.') }}
            </p>
          </div>
          <pre
            class="m-0 max-w-full overflow-x-auto rounded-lg bg-page p-4 font-mono text-[11px] leading-relaxed text-secondary"
          >{{ curlExample }}</pre>
        </div>

        <div v-else class="relative">
          <div class="overflow-x-auto">
            <table class="w-full min-w-[880px] border-collapse text-left text-xs">
              <thead>
                <tr class="border-b border-subtle text-[11px] font-medium text-muted">
                  <th class="py-2.5 pr-4">{{ t('Name') }}</th>
                  <th class="py-2.5 pr-4">{{ t('Token') }}</th>
                  <th class="py-2.5 pr-4">{{ t('Scopes') }}</th>
                  <th class="py-2.5 pr-4">{{ t('Created') }}</th>
                  <th class="py-2.5 pr-4">{{ t('Expires') }}</th>
                  <th class="py-2.5 pr-4">{{ t('Last used') }}</th>
                  <th class="py-2.5 pr-4">{{ t('Status') }}</th>
                  <th class="py-2.5 text-right">{{ t('Action') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="token in tokens"
                  :key="token.id"
                  class="border-b border-subtle last:border-b-0"
                >
                  <td class="py-3 pr-4 font-medium text-primary">{{ token.name }}</td>
                  <td class="whitespace-nowrap py-3 pr-4 font-mono text-xs text-secondary">
                    {{ `sqa_pat_${token.prefix}…` }}
                  </td>
                  <td class="py-3 pr-4">
                    <div class="flex flex-wrap gap-1.5">
                      <Badge
                        v-for="scope in token.scopes"
                        :key="scope"
                        :variant="getTagVariant(scope)"
                        size="sm"
                        class="font-mono"
                      >
                        {{ scope }}
                      </Badge>
                    </div>
                  </td>
                  <td class="whitespace-nowrap py-3 pr-4 font-sans tabular-nums text-secondary">
                    {{ formatTokenDate(token.created_at) }}
                  </td>
                  <td class="whitespace-nowrap py-3 pr-4 font-sans tabular-nums text-secondary">
                    {{ formatTokenDate(token.expires_at) }}
                  </td>
                  <td class="whitespace-nowrap py-3 pr-4 font-sans tabular-nums text-secondary">
                    {{ token.last_used_at ? formatTokenDate(token.last_used_at) : t('Never') }}
                  </td>
                  <td class="py-3 pr-4">
                    <Badge :variant="statusVariant(token.status)" size="sm">
                      {{ statusLabel(token.status) }}
                    </Badge>
                  </td>
                  <td class="py-3 text-right">
                    <Button
                      v-if="token.status === 'active'"
                      type="button"
                      variant="danger"
                      size="sm"
                      @click="openRevoke(token)"
                     class="min-h-10">
                      {{ t('Revoke') }}
                    </Button>
                    <span v-else class="text-muted">—</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div
            aria-hidden="true"
            class="pointer-events-none absolute inset-y-0 right-0 w-8 rounded-r-lg bg-gradient-to-l from-page to-transparent lg:hidden"
          />
        </div>
      </Card>

    <Modal
      :open="Boolean(revokeTarget)"
      :title="t('Revoke API Token')"
      size="sm"
      @close="closeRevoke"
    >
      <div class="space-y-3">
        <p class="m-0 text-sm text-secondary">
          <strong class="text-primary">{{ revokeTarget?.name }}</strong>
          <span class="mt-1 block">
            {{ t('Revoking this token is immediate and cannot be undone. Requests using it will fail with 401.') }}
          </span>
        </p>
        <p v-if="revokeError" class="m-0 text-xs text-danger">{{ revokeError }}</p>
      </div>
      <template #footer>
        <Button type="button" variant="secondary" :disabled="isRevoking" @click="closeRevoke">
          {{ t('Cancel') }}
        </Button>
        <Button type="button" variant="danger" :disabled="isRevoking" @click="confirmRevoke">
          <Trash2 class="h-3.5 w-3.5" />
          <span>{{ isRevoking ? t('Revoking...') : t('Revoke token') }}</span>
        </Button>
      </template>
    </Modal>
  </SettingsPageLayout>
</template>

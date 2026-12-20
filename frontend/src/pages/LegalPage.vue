<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { ArrowLeft, BookOpen, FileText, Shield } from 'lucide-vue-next'
import Alert from '@/components/ui/Alert.vue'
import { t } from '@/composables/useLocale'

type LegalDocKey = 'terms' | 'privacy' | 'guidelines'

interface LegalSection {
  id: string
  heading: string
  paragraphs: string[]
  bullets?: string[]
}

interface LegalDocument {
  key: LegalDocKey
  title: string
  subtitle: string
  updated: string
  isDraft: boolean
  sections: LegalSection[]
}

const route = useRoute()

const activeDocKey = computed<LegalDocKey>(() => {
  if (route.path === '/privacy' || route.name === 'privacy') return 'privacy'
  if (route.path === '/guidelines' || route.name === 'guidelines') return 'guidelines'
  return 'terms'
})

const navItems = computed<Array<{ key: LegalDocKey; to: string; label: string; icon: typeof FileText }>>(() => [
  { key: 'terms', to: '/terms', label: t('Terms of Service'), icon: FileText },
  { key: 'privacy', to: '/privacy', label: t('Privacy Policy'), icon: Shield },
  { key: 'guidelines', to: '/guidelines', label: t('Community Guidelines'), icon: BookOpen },
])

const documents = computed<Record<LegalDocKey, LegalDocument>>(() => ({
  terms: {
    key: 'terms',
    title: t('Terms of Service'),
    subtitle: t('Terms governing access to SiamQuantum Atlas datasets, notebooks, benchmarks, models, courses, and API endpoints.'),
    updated: t('December 2026'),
    isDraft: false,
    sections: [
      {
        id: 'acceptance',
        heading: t('1. Acceptance of Terms'),
        paragraphs: [
          t('SiamQuantum Atlas ("the platform", "we", "us") provides a research workspace for discovering, publishing, and evaluating quantum computing datasets, notebooks, models, benchmarks, courses, and community discussions.'),
          t('By accessing or using the platform, its web interface, or its APIs, you agree to these Terms of Service and the Community Guidelines. If you use the platform on behalf of a research laboratory, university, or other organization, you represent that you have authority to bind that organization to these terms.'),
        ],
      },
      {
        id: 'workspace-scope',
        heading: t('2. Platform Scope and Research Use'),
        paragraphs: [
          t('The platform hosts research artifacts contributed by its community and offers tools to inspect, compare, and evaluate those artifacts. We do not independently verify every dataset, model, notebook, or benchmark result.'),
          t('You are responsible for reviewing the accuracy, suitability, security, and licensing of any artifact before relying on it in research, production systems, or downstream publications.'),
        ],
      },
      {
        id: 'accounts-tokens',
        heading: t('3. Accounts and API Tokens'),
        paragraphs: [
          t('You are responsible for safeguarding your account credentials, sign-in method, and personal access tokens, and for all activity performed through your account. Never share tokens in public notebooks, repositories, or dataset metadata.'),
        ],
        bullets: [
          t('Use the minimum token scopes required for automated scripts and CI jobs.'),
          t('Revoke compromised or unused tokens promptly from Settings > API Tokens.'),
          t('Do not attempt to bypass rate limits, access controls, authentication checks, or benchmark evaluation sandboxes.'),
        ],
      },
      {
        id: 'content-licensing',
        heading: t('4. User Content and Licensing'),
        paragraphs: [
          t('You retain ownership of original datasets, notebooks, models, courses, and documentation you publish. By publishing a public artifact, you grant other users the rights stated in the license attached to that artifact and permit the platform to host, display, and distribute it.'),
          t('You must only upload content for which you hold the necessary copyright, institutional clearance, consent, and redistribution rights. You are responsible for respecting third-party licenses and privacy obligations.'),
        ],
      },
      {
        id: 'acceptable-use',
        heading: t('5. Prohibited Conduct'),
        paragraphs: [
          t('You may not use the platform to distribute malware, harvest credentials, expose private data, manipulate leaderboards or benchmark scores, impersonate others, or interfere with platform infrastructure or other users.'),
        ],
      },
      {
        id: 'availability-changes',
        heading: t('6. Availability, Suspension, and Changes'),
        paragraphs: [
          t('The platform is offered on an "as is" and "as available" basis, and features may change, be suspended, or be discontinued. We may restrict or suspend access for violations of these terms or to protect the platform and its users.'),
          t('We may update these terms as the platform evolves. Material changes will be reflected by the "Last updated" date on this page; continued use after an update constitutes acceptance of the revised terms.'),
        ],
      },
      {
        id: 'disclaimers',
        heading: t('7. Disclaimers'),
        paragraphs: [
          t('To the extent permitted by applicable law, the platform and hosted research artifacts are provided without warranties of any kind, whether express or implied, including warranties of accuracy, merchantability, fitness for a particular purpose, and non-infringement. Questions about these terms may be directed to the SiamQuantum Atlas maintainers through the project\'s official communication channels.'),
        ],
      },
    ],
  },
  privacy: {
    key: 'privacy',
    title: t('Privacy Policy'),
    subtitle: t('How SiamQuantum Atlas collects, stores, and processes account, workspace, and operational data.'),
    updated: t('December 2026'),
    isDraft: false,
    sections: [
      {
        id: 'information-collected',
        heading: t('1. Information We Collect'),
        paragraphs: [
          t('We collect only the information needed to operate researcher accounts, attribute published artifacts, and maintain platform security.'),
        ],
        bullets: [
          t('Account data: handle, display name, email address, affiliation, bio, profile avatar, and sign-in identifiers from local credentials or optional Google sign-in.'),
          t('Workspace artifacts: datasets, notebooks, models, benchmark submissions, course activity, and discussion posts you create.'),
          t('Operational data: personal access token metadata and scopes, authentication events, IP addresses and request metadata used for rate limiting and abuse prevention, and error diagnostics.'),
        ],
      },
      {
        id: 'how-we-use',
        heading: t('2. How We Use Information'),
        paragraphs: [
          t('Account and workspace data is used to authenticate sessions, enforce token scopes and permissions, attribute research contributions, compute benchmark rankings, send password reset emails you request, prevent abuse, and diagnose service issues.'),
          t('We do not sell personal researcher data to third parties.'),
        ],
      },
      {
        id: 'public-artifacts',
        heading: t('3. Public Research Artifacts'),
        paragraphs: [
          t('Artifacts you mark as public—including your researcher profile, public datasets, notebooks, models, benchmark submissions, and leaderboard entries—are visible to other users and may be indexed in platform search. Do not include personal or confidential information in public artifacts.'),
        ],
      },
      {
        id: 'sharing-processors',
        heading: t('4. Service Providers'),
        paragraphs: [
          t('We use infrastructure and service providers to operate the platform, including cloud hosting, database and object storage, optional Google Identity Services for sign-in, and an email delivery provider for password reset messages. These providers process data only to deliver their respective services to the platform.'),
        ],
      },
      {
        id: 'storage-security',
        heading: t('5. Data Storage and Security'),
        paragraphs: [
          t('Personal access tokens and password reset tokens are stored as cryptographic hashes; personal access tokens are displayed in full only at creation time. Session cookies and API endpoints enforce transport and access-control checks. No system is completely secure, so use a unique password and keep tokens confidential.'),
        ],
      },
      {
        id: 'retention-rights',
        heading: t('6. Retention and Account Controls'),
        paragraphs: [
          t('You may update profile details, revoke personal access tokens, and remove unpublished workspace items through account settings. Operational logs and security records are retained only as long as needed for security, troubleshooting, and legal obligations. For account or data deletion requests, contact the SiamQuantum Atlas maintainers through the project\'s official communication channels.'),
        ],
      },
    ],
  },
  guidelines: {
    key: 'guidelines',
    title: t('Community Guidelines'),
    subtitle: t('Research integrity, attribution, and conduct standards for the SiamQuantum Atlas community.'),
    updated: t('December 2026'),
    isDraft: false,
    sections: [
      {
        id: 'scientific-integrity',
        heading: t('1. Scientific Integrity and Reproducibility'),
        paragraphs: [
          t('SiamQuantum Atlas is built for verifiable quantum research. Submissions, benchmarks, and notebooks should document assumptions, hardware or simulator parameters, and random seeds clearly.'),
        ],
        bullets: [
          t('State exact circuit depths, qubit counts, noise models, and dataset splits.'),
          t('Distinguish simulated results from physical quantum hardware runs.'),
          t('Report negative results and known failure modes honestly.'),
        ],
      },
      {
        id: 'attribution',
        heading: t('2. Attribution and Licensing'),
        paragraphs: [
          t('Always credit upstream datasets, papers, open-source libraries, and forked notebooks. Specify an explicit license when publishing a dataset or model so others know how it may be reused.'),
        ],
      },
      {
        id: 'fair-play',
        heading: t('3. Benchmark and Competition Fair Play'),
        paragraphs: [
          t('Leaderboard evaluations must reflect genuine algorithmic performance without test-set leakage, manual label inspection, or submission-endpoint abuse.'),
        ],
        bullets: [
          t('Do not submit duplicate accounts to circumvent evaluation quotas.'),
          t('Keep private test splits strictly separate from training and validation data.'),
          t('Report suspected scoring bugs or benchmark anomalies to platform maintainers.'),
        ],
      },
      {
        id: 'discourse',
        heading: t('4. Constructive Peer Review and Conduct'),
        paragraphs: [
          t('Critique methods, data quality, and experimental design—never individuals. Harassment, spam, promotional flooding, and off-topic solicitation are not permitted in discussions or notebook comments.'),
        ],
      },
      {
        id: 'data-ethics',
        heading: t('5. Responsible Data Handling'),
        paragraphs: [
          t('Do not upload personally identifiable information, proprietary datasets without clearance, or secrets such as API keys inside dataset files or notebook outputs.'),
        ],
      },
    ],
  },
}))

const currentDoc = computed(() => documents.value[activeDocKey.value])
</script>

<template>
  <div class="max-w-[760px] mx-auto px-4 sm:px-6 lg:px-10 py-10">
    <div class="mb-6">
      <RouterLink
        to="/home"
        class="inline-flex items-center gap-1.5 text-xs text-sqa-text-secondary hover:text-sqa-text-primary transition-colors no-underline"
      >
        <ArrowLeft class="w-3.5 h-3.5 shrink-0" />
        <span>{{ t('Back to Home') }}</span>
      </RouterLink>
    </div>

    <nav :aria-label="t('Legal and community documents')" class="flex flex-wrap items-center gap-2 mb-8">
      <RouterLink
        v-for="item in navItems"
        :key="item.key"
        :to="item.to"
        class="inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-[13px] font-medium border transition-colors no-underline"
        :class="
          activeDocKey === item.key
            ? 'bg-accent text-white border-accent'
            : 'bg-surface-card text-sqa-text-secondary border-subtle hover:text-sqa-text-primary hover:bg-surface-hover'
        "
      >
        <component :is="item.icon" class="w-3.5 h-3.5 shrink-0" />
        <span>{{ item.label }}</span>
      </RouterLink>
    </nav>

    <Alert
      v-if="currentDoc.isDraft"
      variant="warning"
      :title="t('Draft — pending legal review')"
      class="mb-8"
    >
      {{ t('This document is an operational draft provided for workspace transparency and is pending formal legal review.') }}
    </Alert>

    <header class="pb-6 border-b border-subtle">
      <h1 class="text-[28px] sm:text-[32px] font-semibold tracking-tight leading-tight text-sqa-text-primary m-0">
        {{ currentDoc.title }}
      </h1>
      <p class="mt-2 text-[14.5px] leading-relaxed text-sqa-text-secondary mb-0">
        {{ currentDoc.subtitle }}
      </p>
      <p class="mt-3 text-[12px] text-sqa-text-muted mb-0">
        {{ t('Last updated') }}: {{ currentDoc.updated }}
      </p>
    </header>

    <article class="mt-8 space-y-8">
      <section
        v-for="section in currentDoc.sections"
        :key="section.id"
        :aria-labelledby="section.id"
        class="space-y-3"
      >
        <h2
          :id="section.id"
          class="text-[18px] font-semibold text-sqa-text-primary tracking-tight m-0"
        >
          {{ section.heading }}
        </h2>
        <p
          v-for="(paragraph, idx) in section.paragraphs"
          :key="idx"
          class="text-[14.5px] leading-7 text-sqa-text-secondary m-0"
        >
          {{ paragraph }}
        </p>
        <ul
          v-if="section.bullets && section.bullets.length > 0"
          class="list-disc pl-5 space-y-1.5 text-[14.5px] leading-7 text-sqa-text-secondary m-0"
        >
          <li v-for="(bullet, idx) in section.bullets" :key="idx">
            {{ bullet }}
          </li>
        </ul>
      </section>
    </article>
  </div>
</template>

import { t } from '@/composables/useLocale'

function routeTitleKey(name: string | symbol | null | undefined): string | undefined {
  switch (name) {
    case 'home': return 'Thai Quantum Discourse Mapping'
    case 'dashboard': return 'Analytics'
    case 'about': return 'About'
    case 'ci': return 'Design System'
    case 'atlas': return 'Atlas'
    case 'database': return 'Database'
    case 'datasets': return 'Datasets'
    case 'dataset-detail': return 'Dataset'
    case 'benchmarks': return 'Benchmarks'
    case 'benchmark-detail': return 'Benchmark'
    case 'competitions': return 'Competitions'
    case 'competition-detail': return 'Competition'
    case 'user-profile': return 'Researcher'
    case 'researcher-profile': return 'Researcher'
    case 'notebooks': return 'Notebooks'
    case 'notebook-detail': return 'Notebook'
    case 'teams': return 'Teams'
    case 'team-detail': return 'Team'
    case 'models': return 'Models'
    case 'model-detail': return 'Model'
    case 'courses': return 'Courses'
    case 'course-detail': return 'Course'
    case 'course-lesson': return 'Lesson'
    case 'rankings': return 'Rankings'
    case 'notifications': return 'Notifications'
    case 'search': return 'Search'
    case 'submit-data': return 'Submit Research'
    case 'login': return 'Sign in'
    case 'profile': return 'Profile'
    case 'settings-profile': return 'Profile Settings'
    case 'settings-api-tokens': return 'API Tokens'
    case 'admin': return 'Admin Panel'
    case 'docs': return 'Documentation'
    case 'docs-page': return 'Documentation'
    case 'docs-not-found': return 'Documentation page not found'
    case 'terms': return 'Terms of Service'
    case 'privacy': return 'Privacy Policy'
    case 'guidelines': return 'Community Guidelines'
    default: return undefined
  }
}

function translateTitle(key: string): string {
  switch (key) {
    case 'Thai Quantum Discourse Mapping': return t('Thai Quantum Discourse Mapping')
    case 'Analytics': return t('Analytics')
    case 'About': return t('About')
    case 'Design System': return t('Design System')
    case 'Atlas': return t('Atlas')
    case 'Database': return t('Database')
    case 'Datasets': return t('Datasets')
    case 'Dataset': return t('Dataset')
    case 'Benchmarks': return t('Benchmarks')
    case 'Benchmark': return t('Benchmark')
    case 'Competitions': return t('Competitions')
    case 'Competition': return t('Competition')
    case 'Researcher': return t('Researcher')
    case 'Notebooks': return t('Notebooks')
    case 'Notebook': return t('Notebook')
    case 'Teams': return t('Teams')
    case 'Team': return t('Team')
    case 'Models': return t('Models')
    case 'Model': return t('Model')
    case 'Courses': return t('Courses')
    case 'Course': return t('Course')
    case 'Lesson': return t('Lesson')
    case 'Rankings': return t('Rankings')
    case 'Notifications': return t('Notifications')
    case 'Search': return t('Search')
    case 'Submit Research': return t('Submit Research')
    case 'Sign in': return t('Sign in')
    case 'Profile': return t('Profile')
    case 'Profile Settings': return t('Profile Settings')
    case 'API Tokens': return t('API Tokens')
    case 'Admin Panel': return t('Admin Panel')
    case 'Documentation': return t('Documentation')
    case 'Documentation page not found': return t('Documentation page not found')
    case 'Terms of Service': return t('Terms of Service')
    case 'Privacy Policy': return t('Privacy Policy')
    case 'Community Guidelines': return t('Community Guidelines')
    default: return key
  }
}

export function routeDocumentTitle(name: string | symbol | null | undefined): string {
  const key = routeTitleKey(name)
  if (!key) return 'SiamQuantum Atlas'
  const title = translateTitle(key)
  if (name === 'home') return `SiamQuantum Atlas — ${title}`
  return `${title} · SiamQuantum Atlas`
}

export function updateDocumentTitle(name: string | symbol | null | undefined): void {
  if (typeof document === 'undefined') return
  document.title = routeDocumentTitle(name)
}

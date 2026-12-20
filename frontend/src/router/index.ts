import { createRouter, createWebHistory } from 'vue-router'
import { updateDocumentTitle } from '@/lib/pageTitle'
import AnalyticsPage from '@/pages/AnalyticsPage.vue'
import DatabasePage from '@/pages/DatabasePage.vue'
import SubmitPage from '@/pages/SubmitPage.vue'
import ProfilePage from '@/pages/ProfilePage.vue'
import AdminPage from '@/pages/AdminPage.vue'

const HomePage = () => import('@/pages/HomePage.vue')
const AtlasPage = () => import('@/pages/AtlasPage.vue')
const AboutPage = () => import('@/pages/AboutPage.vue')
const DesignSystemPage = () => import('@/pages/DesignSystemPage.vue')
const LoginPage = () => import('@/pages/LoginPage.vue')
const DatasetsPage = () => import('@/pages/DatasetsPage.vue')
const DatasetDetailPage = () => import('@/pages/DatasetDetailPage.vue')
const BenchmarksPage = () => import('@/pages/BenchmarksPage.vue')
const BenchmarkDetailPage = () => import('@/pages/BenchmarkDetailPage.vue')
const CompetitionsPage = () => import('@/pages/CompetitionsPage.vue')
const CompetitionDetailPage = () => import('@/pages/CompetitionDetailPage.vue')
const ResearcherProfilePage = () => import('@/pages/ResearcherProfilePage.vue')
const NotebooksPage = () => import('@/pages/NotebooksPage.vue')
const NotebookDetailPage = () => import('@/pages/NotebookDetailPage.vue')
const TeamsPage = () => import('@/pages/TeamsPage.vue')
const TeamDetailPage = () => import('@/pages/TeamDetailPage.vue')
const ModelsPage = () => import('@/pages/ModelsPage.vue')
const ModelDetailPage = () => import('@/pages/ModelDetailPage.vue')
const CoursesPage = () => import('@/pages/CoursesPage.vue')
const CourseDetailPage = () => import('@/pages/CourseDetailPage.vue')
const CourseLessonPage = () => import('@/pages/CourseLessonPage.vue')
const RankingsPage = () => import('@/pages/RankingsPage.vue')
const NotificationsPage = () => import('@/pages/NotificationsPage.vue')
const DocsPage = () => import('@/pages/DocsPage.vue')
const LegalPage = () => import('@/pages/LegalPage.vue')

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/home' },
    { path: '/home', name: 'home', component: HomePage },
    { path: '/dashboard', name: 'dashboard', component: AnalyticsPage },
    { path: '/about', name: 'about', component: AboutPage },
    { path: '/ci', name: 'ci', component: DesignSystemPage },
    { path: '/atlas', name: 'atlas', component: AtlasPage },
    { path: '/map', redirect: { path: '/atlas', query: { view: 'globe' } } },
    { path: '/network', redirect: { path: '/atlas', query: { view: 'network' } } },
    { path: '/analytics', redirect: '/dashboard' },
    { path: '/database', name: 'database', component: DatabasePage },
    { path: '/datasets', name: 'datasets', component: DatasetsPage },
    { path: '/datasets/:slug', name: 'dataset-detail', component: DatasetDetailPage },
    { path: '/benchmarks', name: 'benchmarks', component: BenchmarksPage },
    { path: '/benchmarks/:slug', name: 'benchmark-detail', component: BenchmarkDetailPage },
    { path: '/competitions', name: 'competitions', component: CompetitionsPage },
    { path: '/competitions/:slug', name: 'competition-detail', component: CompetitionDetailPage },
    { path: '/u/:handle', name: 'user-profile', component: ResearcherProfilePage },
    { path: '/researchers/:id', name: 'researcher-profile', component: ResearcherProfilePage },
    { path: '/notebooks', name: 'notebooks', component: NotebooksPage },
    { path: '/notebooks/:slug', name: 'notebook-detail', component: NotebookDetailPage },
    { path: '/teams', name: 'teams', component: TeamsPage },
    { path: '/teams/:id', name: 'team-detail', component: TeamDetailPage },
    { path: '/models', name: 'models', component: ModelsPage },
    { path: '/models/:slug', name: 'model-detail', component: ModelDetailPage },
    { path: '/courses', name: 'courses', component: CoursesPage },
    { path: '/courses/:slug', name: 'course-detail', component: CourseDetailPage },
    { path: '/courses/:slug/lessons/:lessonSlug', name: 'course-lesson', component: CourseLessonPage },
    { path: '/rankings', name: 'rankings', component: RankingsPage },
    { path: '/notifications', name: 'notifications', component: NotificationsPage },
    { path: '/search', name: 'search', component: () => import('@/pages/SearchPage.vue') },
    { path: '/submit-data', name: 'submit-data', component: SubmitPage },
    { path: '/login', name: 'login', component: LoginPage },
    { path: '/profile', name: 'profile', component: ProfilePage, meta: { requiresAuth: true } },
    { path: '/settings/profile', name: 'settings-profile', component: () => import('@/pages/SettingsProfilePage.vue'), meta: { requiresAuth: true } },
    { path: '/settings/api-tokens', name: 'settings-api-tokens', component: () => import('@/pages/SettingsApiTokensPage.vue'), meta: { requiresAuth: true } },
    { path: '/admin', name: 'admin', component: AdminPage, meta: { requiresAdmin: true } },
    { path: '/docs', name: 'docs', component: DocsPage },
    { path: '/docs/:section/:slug', name: 'docs-page', component: DocsPage },
    { path: '/docs/:pathMatch(.*)*', name: 'docs-not-found', component: DocsPage },
    { path: '/terms', name: 'terms', component: LegalPage },
    { path: '/privacy', name: 'privacy', component: LegalPage },
    { path: '/guidelines', name: 'guidelines', component: LegalPage },
    {
      path: '/reset-password',
      redirect: (to) => ({ path: '/login', query: { mode: 'reset', token: to.query.token } }),
    },
    { path: '/:pathMatch(.*)*', redirect: '/home' },
  ],
})

router.beforeEach(async (to) => {
  if (!to.meta.requiresAuth && !to.meta.requiresAdmin && to.path !== '/login') return true

  let user: unknown = null
  let role: string | undefined
  try {
    const res = await fetch('/api/auth/me')
    if (res.ok) {
      const json = await res.json()
      user = json?.data?.user ?? null
      role = json?.data?.profile?.role ?? json?.data?.user?.role
    }
  } catch {
    user = null
  }

  if (to.path === '/login') return user ? { path: '/home' } : true
  if (!user) return { path: '/login', query: { redirect: to.fullPath } }
  if (to.meta.requiresAdmin) return role === 'admin' ? true : { path: '/home' }
  return true
})

router.afterEach((to) => {
  updateDocumentTitle(to.name)
})

import { createRouter, createWebHistory } from 'vue-router'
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
const ModelsPage = () => import('@/pages/ModelsPage.vue')
const ModelDetailPage = () => import('@/pages/ModelDetailPage.vue')
const CoursesPage = () => import('@/pages/CoursesPage.vue')
const CourseDetailPage = () => import('@/pages/CourseDetailPage.vue')
const RankingsPage = () => import('@/pages/RankingsPage.vue')
const NotificationsPage = () => import('@/pages/NotificationsPage.vue')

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
    { path: '/researchers/:id', name: 'researcher-profile', component: ResearcherProfilePage },
    { path: '/notebooks', name: 'notebooks', component: NotebooksPage },
    { path: '/notebooks/:slug', name: 'notebook-detail', component: NotebookDetailPage },
    { path: '/teams', name: 'teams', component: TeamsPage },
    { path: '/models', name: 'models', component: ModelsPage },
    { path: '/models/:slug', name: 'model-detail', component: ModelDetailPage },
    { path: '/courses', name: 'courses', component: CoursesPage },
    { path: '/courses/:slug', name: 'course-detail', component: CourseDetailPage },
    { path: '/rankings', name: 'rankings', component: RankingsPage },
    { path: '/notifications', name: 'notifications', component: NotificationsPage },
    { path: '/submit-data', name: 'submit-data', component: SubmitPage },
    { path: '/login', name: 'login', component: LoginPage },
    { path: '/profile', name: 'profile', component: ProfilePage, meta: { requiresAuth: true } },
    { path: '/admin', name: 'admin', component: AdminPage, meta: { requiresAdmin: true } },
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

  if (to.path === '/login') return user ? { path: '/dashboard' } : true
  if (!user) return { path: '/login', query: { redirect: to.fullPath } }
  if (to.meta.requiresAdmin) return role === 'admin' ? true : { path: '/database' }
  return true
})

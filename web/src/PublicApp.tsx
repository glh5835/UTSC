import { MySpace, MySpaceLayout } from './pages/MySpace'
import { CourseSuiteLayout } from './features/planner/CourseTabs'
import { DemoStars } from './features/favorites/FavoritesContext'
import { EmailPreferencesPage } from './features/email/EmailPreferencesPage'
import { WeeklyPreviewPage } from './features/email/WeeklyPreviewPage'
import { TrendsPage } from './features/market/TrendsPage'
import { DigestPage } from './features/market/DigestPage'
import { ResourcesPage as ResourceCatalog } from './features/pathways/ResourcesPage'
import { lazy, Suspense } from 'react'
import { GuestSessionContext, useGuestSessionFactory } from './features/planner/useGuestPlan'
import { Route, Routes } from 'react-router-dom'
import { PublicLayout as Layout } from './components/PublicLayout'
import { useLanguage } from './i18n/LanguageContext'
import { PublicHomePage } from './public/PublicHomePage'
import { NotFoundPage } from './pages/NotFound'

const PublicPlanner = lazy(() => import('./pages/PlannerWorkspace').then(m => ({ default: m.PublicPlanner })))
const CourseGuide = lazy(() => import('./features/planner/CourseGuide').then(m => ({ default: m.CourseGuide })))
const OpportunitiesPage = lazy(() => import('./features/opportunities/OpportunitiesPage').then(m => ({ default: m.OpportunitiesPage })))
const MarketPage = lazy(() => import('./features/market/MarketPage').then(m => ({ default: m.MarketPage })))
const LegacyJobsPage = lazy(() => import('./features/market/ComparePage').then(m => ({ default: m.LegacyJobsPage })))
const ComparePage = lazy(() => import('./features/market/ComparePage').then(m => ({ default: m.ComparePage })))
const CoursesPage = lazy(() => import('./public/PublicCoursesPage').then(m => ({ default: m.PublicCoursesPage })))
const ResourcesPage = lazy(() => import('./public/PublicResourcesPage').then(m => ({ default: m.PublicResourcesPage })))

/** Only reviewed public pages are reachable; no AuthProvider or private gateways. */
export default function App() {
  const { t } = useLanguage()
  const guestSession = useGuestSessionFactory()
  return (
    <DemoStars><Layout>
      <Suspense fallback={<p role="status">{t('public.loading')}</p>}>
        <Routes>
          <Route path="/" element={<PublicHomePage examples />} />
          <Route path="/jobs" element={<LegacyJobsPage />} />
          <Route element={<MySpaceLayout publicOnly />}>
            <Route path="/me" element={<MySpace publicOnly />} />
            <Route path="/me/email" element={<EmailPreferencesPage />} />
            <Route element={<CourseSuiteLayout />}>
              <Route path="/courses" element={<CoursesPage />} />
              <Route path="/pathways" element={<ResourcesPage />} />
              <Route path="/planner" element={<GuestSessionContext.Provider value={guestSession}>
                <PublicPlanner />
              </GuestSessionContext.Provider>} />
              <Route path="/course-map" element={<CourseGuide />} />
            </Route>
          </Route>
          <Route path="/trends" element={<TrendsPage />} />
          <Route path="/digest" element={<DigestPage />} />
          <Route path="/weekly" element={<WeeklyPreviewPage />} />
          <Route path="/resources" element={<ResourceCatalog />} />
          <Route path="/market" element={<MarketPage />} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/opportunities" element={<OpportunitiesPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </Layout></DemoStars>
  )
}

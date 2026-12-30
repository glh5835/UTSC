import { MySpace, MySpaceLayout } from './pages/MySpace'
import { CourseSuiteLayout } from './features/planner/CourseTabs'
import { DemoStars } from './features/favorites/FavoritesContext'
import { WeeklySession } from './features/weekly/WeeklyFeed'
import { EventUpdatesPage } from './features/weekly/EventUpdatesPage'
import { ResourcesPage as ResourceCatalog } from './features/pathways/ResourcesPage'
import { lazy, Suspense } from 'react'
import { GuestSessionContext, useGuestSessionFactory } from './features/planner/useGuestPlan'
import { Navigate, Route, Routes } from 'react-router-dom'
import { PublicLayout as Layout } from './components/PublicLayout'
import { useLanguage } from './i18n/LanguageContext'
import { PublicHomePage } from './public/PublicHomePage'
import { NotFoundPage } from './pages/NotFound'
import { PolicyPage } from './features/policies/PolicyPage'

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
    <DemoStars><WeeklySession><Layout>
      <Suspense fallback={<p role="status">{t('public.loading')}</p>}>
        <Routes>
          <Route path="/" element={<PublicHomePage examples />} />
          <Route path="/jobs" element={<LegacyJobsPage />} />
          <Route element={<MySpaceLayout publicOnly />}>
            <Route path="/me" element={<MySpace publicOnly />} />
            <Route path="/weekly" element={<EventUpdatesPage />} />
            <Route element={<CourseSuiteLayout />}>
              <Route path="/courses" element={<CoursesPage />} />
              <Route path="/pathways" element={<ResourcesPage />} />
              <Route path="/planner" element={<GuestSessionContext.Provider value={guestSession}>
                <PublicPlanner />
              </GuestSessionContext.Provider>} />
              <Route path="/course-map" element={<CourseGuide />} />
            </Route>
          </Route>
          <Route path="/trends" element={<Navigate replace to="/market?view=official" />} />
          <Route path="/digest" element={<Navigate replace to="/market" />} />
          <Route path="/me/email" element={<Navigate replace to="/weekly" />} />
          <Route path="/resources" element={<ResourceCatalog />} />
          <Route path="/market" element={<MarketPage />} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/opportunities" element={<OpportunitiesPage />} />
          <Route path="/privacy" element={<PolicyPage id="privacy" />} />
          <Route path="/terms" element={<PolicyPage id="terms" />} />
          <Route path="/contact" element={<PolicyPage id="contact" />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </Layout></WeeklySession></DemoStars>
  )
}

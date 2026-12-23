import { lazy, Suspense, useEffect, useState } from 'react'
import { FavoritesProvider } from './features/favorites/FavoritesProvider'
import type { PlannerState } from './features/planner/model'
import { MySpace, MySpaceLayout } from './pages/MySpace'
import { EmailPreferencesPage } from './features/email/EmailPreferencesPage'
import { AccountPreferences, AccountWeeklyPreview } from './features/email/AccountPreferences'
import { MyAccountSummary } from './pages/MyAccountSummary'
import { TrendsPage } from './features/market/TrendsPage'
import { DigestPage } from './features/market/DigestPage'
import { Route, Routes, useLocation } from 'react-router-dom'
import { Layout } from './components/Layout'
import { useDataVersion } from './data/DataVersionContext'
import { HomePage } from './pages/Home'
import { SampleDataPage } from './pages/SampleData'
import { AccountPage } from './pages/Account'
import { MarketPage } from './features/market/MarketPage'
import { ComparePage } from './features/market/ComparePage'
import { CoursesPage } from './features/profile/CoursesPage'
import { ProfileSkillsPage } from './features/profile/ProfileSkillsPage'
import { PathwaysPage } from './features/pathways/PathwaysPage'
import { OpportunitiesPage } from './features/opportunities/OpportunitiesPage'
import { FavoritesPage } from './features/favorites/FavoritesPage'
import { NotFoundPage } from './pages/NotFound'
import { ResourcesPage } from './features/pathways/ResourcesPage'

const JobsPage = lazy(() => import('./features/jobs/JobsPage').then(m => ({default:m.JobsPage})))
const AccountPlanner = lazy(() => import('./pages/AccountPlanner').then(m => ({ default: m.AccountPlanner })))

export default function App() {
  const { config } = useDataVersion()
  const published = config.mode === 'published'
  // Authentication remounts all account-bound views. Keep only a guest's
  // explicit handover across that transition, and expire it on leaving login.
  const [guestPlan, setGuestPlan] = useState<PlannerState | null>(null)
  const location = useLocation()
  useEffect(() => {
    if (location.pathname !== '/account' || !location.state?.fromPlanner) setGuestPlan(null)
  }, [location])
  return <FavoritesProvider>
    <Layout>
      <Routes>
        <Route path="/" element={<HomePage published={published} />} />
        <Route path="/jobs" element={<Suspense fallback={null}><JobsPage/></Suspense>} />
        {!published ? <Route path="/sample" element={<SampleDataPage />} /> : null}
        <Route element={<MySpaceLayout />}>
          <Route path="/me" element={<MySpace accountSummary={<MyAccountSummary />} />} />
          <Route path="/profile" element={<ProfileSkillsPage />} />
          <Route path="/courses" element={<CoursesPage />} />
          <Route path="/pathways" element={<PathwaysPage />} />
          <Route path="/favorites" element={<FavoritesPage />} />
          <Route path="/account" element={<AccountPage guestPlan={guestPlan} />} />
          <Route path="/me/email" element={<EmailPreferencesPage><AccountPreferences /></EmailPreferencesPage>} />
        </Route>
        <Route path="/trends" element={<TrendsPage />} />
        <Route path="/digest" element={<DigestPage />} />
        <Route path="/weekly" element={<AccountWeeklyPreview />} />
        <Route path="/planner" element={<Suspense fallback={<p role="status">…</p>}><AccountPlanner onHandover={setGuestPlan} /></Suspense>} />
        <Route path="/market" element={<MarketPage />} />
        <Route path="/compare" element={<ComparePage />} />
        <Route path="/resources" element={<ResourcesPage />} />
        <Route path="/opportunities" element={<OpportunitiesPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Layout>
  </FavoritesProvider>
}

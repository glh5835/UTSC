import { lazy, Suspense, useEffect, useState } from 'react'
import { FavoritesProvider } from './features/favorites/FavoritesProvider'
import type { Handover } from './features/planner/planSync'
import { GuestSessionContext, useGuestSessionFactory } from './features/planner/useGuestPlan'
import { useAuth } from './auth/AuthContext'
import { MySpace, MySpaceLayout } from './pages/MySpace'
import { CourseSuiteLayout } from './features/planner/CourseTabs'
import { EmailPreferencesPage } from './features/email/EmailPreferencesPage'
import { AccountPreferences, AccountWeeklyPreview } from './features/email/AccountPreferences'
import { MyAccountSummary } from './pages/MyAccountSummary'
import { TrendsPage } from './features/market/TrendsPage'
import { DigestPage } from './features/market/DigestPage'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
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

const AccountCourseGuide = lazy(() => import('./pages/AccountCourseGuide').then(m => ({ default: m.AccountCourseGuide })))
const AccountPlanner = lazy(() => import('./pages/AccountPlanner').then(m => ({ default: m.AccountPlanner })))

export default function App() {
  const { config } = useDataVersion()
  const published = config.mode === 'published'
  const { phase } = useAuth()
  const guestSession = useGuestSessionFactory(phase.kind !== 'signedIn' && phase.kind !== 'loading')
  // Authentication remounts all account-bound views. Keep only a guest's
  // explicit handover across that transition, and expire it on leaving login.
  const [guestPlan, setGuestPlan] = useState<Handover | null>(null)
  // The account route remounts on SIGNED_IN, before the form's promise resolves.
  // Keep the submitting tab's login receipt above FavoritesProvider, bound to this navigation.
  const [receipt, setReceipt] = useState<{ key: string; userId: string } | null>(null)
  const location = useLocation()
  useEffect(() => {
    if (location.pathname === '/planner' && location.state?.planOwner && location.state.planOwner === receipt?.userId) return
    if (location.pathname !== '/account' || !location.state?.fromPlanner) {
      setGuestPlan(null)
      setReceipt(null)
    }
  }, [location, receipt])
  return <FavoritesProvider>
    <Layout>
      <Routes>
        <Route path="/" element={<HomePage published={published} />} />
        <Route path="/jobs" element={<Navigate to="/market?view=roles" replace />} />
        {!published ? <Route path="/sample" element={<SampleDataPage />} /> : null}
        <Route element={<MySpaceLayout />}>
          <Route path="/me" element={<MySpace accountSummary={<MyAccountSummary />} />} />
          <Route path="/profile" element={<ProfileSkillsPage />} />
          <Route path="/favorites" element={<FavoritesPage />} />
          <Route path="/account" element={<AccountPage guestPlan={guestPlan}
            signedInHere={receipt?.key === location.key ? receipt.userId : undefined}
            onPlannerLogin={userId => setReceipt({ key: location.key, userId })} />} />
          <Route path="/me/email" element={<EmailPreferencesPage><AccountPreferences /></EmailPreferencesPage>} />
          <Route element={<CourseSuiteLayout />}>
            <Route path="/courses" element={<CoursesPage />} />
            <Route path="/pathways" element={<PathwaysPage />} />
            <Route path="/planner" element={<Suspense fallback={<p role="status">…</p>}>
              <GuestSessionContext.Provider value={guestSession}>
                <AccountPlanner onHandover={setGuestPlan}
                  handover={phase.kind === 'signedIn' && receipt?.userId === phase.user.id &&
                    location.state?.planOwner === phase.user.id ? guestPlan : null} />
              </GuestSessionContext.Provider>
            </Suspense>} />
            <Route path="/course-map" element={<Suspense fallback={<p role="status">…</p>}><AccountCourseGuide /></Suspense>} />
          </Route>
        </Route>
        <Route path="/trends" element={<TrendsPage />} />
        <Route path="/digest" element={<DigestPage />} />
        <Route path="/weekly" element={<AccountWeeklyPreview />} />
        <Route path="/market" element={<MarketPage />} />
        <Route path="/compare" element={<ComparePage />} />
        <Route path="/resources" element={<ResourcesPage />} />
        <Route path="/opportunities" element={<OpportunitiesPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Layout>
  </FavoritesProvider>
}

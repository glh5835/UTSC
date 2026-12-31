import { lazy, Suspense, useEffect, useState } from 'react'
import { FavoritesProvider } from './features/favorites/FavoritesProvider'
import type { Handover } from './features/planner/planSync'
import { GuestSessionContext, useGuestSessionFactory } from './features/planner/useGuestPlan'
import { useAuth } from './auth/AuthContext'
import { MySpace, MySpaceLayout } from './pages/MySpace'
import { CourseSuiteLayout } from './features/planner/CourseTabs'
import { scopeTemporaryEventFilter } from './features/weekly/accountEventStore'
import { cloudEventStore } from './features/weekly/eventRpc'
import { WeeklySession } from './features/weekly/WeeklyFeed'
import { EventUpdatesPage } from './features/weekly/EventUpdatesPage'
import { LoginEventUpdates } from './features/weekly/LoginEventUpdates'
import type { EventFilter } from './features/weekly/eventUpdates'
import { MyAccountSummary } from './pages/MyAccountSummary'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Layout } from './components/Layout'
import { useDataVersion } from './data/DataVersionContext'
import { HomePage } from './pages/Home'
import { SampleDataPage } from './pages/SampleData'
import { AccountPage } from './pages/Account'
import { MarketPage } from './features/market/MarketPage'
import { ComparePage, LegacyJobsPage } from './features/market/ComparePage'
import { CoursesPage } from './features/profile/CoursesPage'
import { ProfileSkillsPage } from './features/profile/ProfileSkillsPage'
import { PathwaysPage } from './features/pathways/PathwaysPage'
import { OpportunitiesPage } from './features/opportunities/OpportunitiesPage'
import { FavoritesPage } from './features/favorites/FavoritesPage'
import { NotFoundPage } from './pages/NotFound'
import { PolicyPage } from './features/policies/PolicyPage'
import { ResourcesPage } from './features/pathways/ResourcesPage'

const AccountCourseGuide = lazy(() => import('./pages/AccountCourseGuide').then(m => ({ default: m.AccountCourseGuide })))
const AccountPlanner = lazy(() => import('./pages/AccountPlanner').then(m => ({ default: m.AccountPlanner })))

export default function App() {
  const { config } = useDataVersion()
  const published = config.mode === 'published'
  const { phase, recovery, mailState, accountDeleted } = useAuth()
  useEffect(() => {
    if (phase.kind !== 'loading') scopeTemporaryEventFilter(phase.kind === 'signedIn' ? phase.user.id : null)
  }, [phase])
  const guestSession = useGuestSessionFactory(phase.kind !== 'signedIn' && phase.kind !== 'loading')
  // Authentication remounts all account-bound views. Keep only a guest's
  // explicit handover across that transition, and expire it on leaving login.
  const [guestPlan, setGuestPlan] = useState<Handover | null>(null)
  const [guestTags, setGuestTags] = useState<EventFilter | null>(null)
  // The account route remounts on SIGNED_IN, before the form's promise resolves.
  // Keep the submitting tab's login receipt above FavoritesProvider, bound to this navigation.
  const [receipt, setReceipt] = useState<{ key: string; userId: string; tags?: EventFilter | null } | null>(null)
  const location = useLocation()
  // Offer a visitor's selection only on return from this tab's sign-in page.
  // Never put tags in URLs or history, or silently replace an account's choices.
  useEffect(() => {
    if (location.pathname !== '/account' || !location.state?.fromWeekly ||
      phase.kind !== 'signedOut' || recovery || mailState === 'verify' || mailState === 'verify-recovery') setGuestTags(null)
  }, [location, phase.kind, recovery, mailState])
  useEffect(() => {
    if (location.pathname === '/planner' && location.state?.planOwner && location.state.planOwner === receipt?.userId) return
    const signingIn = location.pathname === '/account'
    if (!signingIn || !location.state?.fromPlanner) setGuestPlan(null)
    if (!signingIn || !(location.state?.fromPlanner || location.state?.fromWeekly)) setReceipt(null)
  }, [location, receipt])
  return <FavoritesProvider><WeeklySession store={cloudEventStore} userId={phase.kind === 'signedIn' && published && !config.synthetic && !recovery && !mailState && !accountDeleted ? phase.user.id : null}>
    <Layout>
      <Routes>
        <Route path="/" element={<HomePage published={published} />} />
        <Route path="/jobs" element={<LegacyJobsPage />} />
        {!published ? <Route path="/sample" element={<SampleDataPage />} /> : null}
        <Route element={<MySpaceLayout />}>
          <Route path="/me" element={<MySpace accountSummary={<MyAccountSummary />} />} />
          <Route path="/profile" element={<ProfileSkillsPage />} />
          <Route path="/favorites" element={<FavoritesPage />} />
          <Route path="/account" element={<AccountPage guestPlan={guestPlan}
            signedInHere={receipt?.key === location.key ? receipt.userId : undefined}
            onHandoverLogin={userId => setReceipt({ key: location.key, userId,
              tags: location.state?.fromWeekly ? guestTags : null })} />} />
          <Route path="/weekly" element={phase.kind === 'loading' ? <p role="status">…</p> :
            <EventUpdatesPage
              guestTags={location.state?.fromWeekly && phase.kind === 'signedIn' &&
                receipt?.userId === phase.user.id ? receipt.tags : null}
              onSignIn={phase.kind === 'signedOut' ? setGuestTags : undefined} />} />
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
        <Route path="/trends" element={<Navigate replace to="/market?view=official" />} />
        <Route path="/digest" element={<Navigate replace to="/market" />} />
        <Route path="/me/email" element={<Navigate replace to="/weekly" />} />
        <Route path="/market" element={<MarketPage />} />
        <Route path="/compare" element={<ComparePage />} />
        <Route path="/resources" element={<ResourcesPage />} />
        <Route path="/opportunities" element={<OpportunitiesPage />} />
        <Route path="/privacy" element={<PolicyPage id="privacy" />} />
        <Route path="/terms" element={<PolicyPage id="terms" />} />
        <Route path="/contact" element={<PolicyPage id="contact" />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      {phase.kind === 'signedIn' && published && !config.synthetic && config.opportunityReviews &&
        <LoginEventUpdates key={phase.user.id} userId={phase.user.id}
          skip={recovery || !!mailState || accountDeleted} />}
    </Layout>
  </WeeklySession></FavoritesProvider>
}

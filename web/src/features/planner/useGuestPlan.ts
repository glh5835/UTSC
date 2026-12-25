import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react'
import { useDataVersion } from '../../data/DataVersionContext'
import { guestKey } from './guestPlanStorage'
import { createGuestSession } from './guestSession'

export const GuestSessionContext = createContext<(() => ReturnType<typeof createGuestSession>) | null>(null)

// The provider outlives route changes but never stores a signed-in user's edits.
export function useGuestSessionFactory(active = true) {
  const { config } = useDataVersion()
  return useMemo(() => {
    if (!active) return null
    let session: ReturnType<typeof createGuestSession> | undefined
    return () => session ??= createGuestSession(guestKey(config.mode))
  }, [config.mode, active])
}

export function useGuestPlan() {
  const getSession = useContext(GuestSessionContext)
  if (!getSession) throw new Error('A guest planner requires a guest session')
  const session = getSession()
  const view = useSyncExternalStore(session.subscribe, session.getSnapshot)
  useEffect(() => {
    const storage = (event: StorageEvent) => {
      if (event.key === null || event.key === session.key) session.sync()
    }
    window.addEventListener('storage', storage)
    window.addEventListener('pageshow', session.sync)
    window.addEventListener('focus', session.sync)
    session.sync()
    return () => {
      window.removeEventListener('storage', storage)
      window.removeEventListener('pageshow', session.sync)
      window.removeEventListener('focus', session.sync)
    }
  }, [session])
  useEffect(() => {
    if (!view.restored && !view.firstSave) return
    const timer = window.setTimeout(session.dismiss, view.firstSave ? 15000 : 6500)
    return () => window.clearTimeout(timer)
  }, [view.restored, view.firstSave, session])
  return { ...session, ...view }
}

export type GuestPlan = ReturnType<typeof useGuestPlan>

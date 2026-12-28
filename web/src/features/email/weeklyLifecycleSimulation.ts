/**
 * V0.9 local-only weekly delivery lifecycle simulation.
 *
 * All identifiers, eligibility, outcomes and link expiries are supplied by the
 * test caller. This is not an email sender, a stored subscription, an auth
 * check or a token verifier. Browser preferences must not grant delivery
 * authorization; the simulator is intentionally not imported by the UI.
 * Mock inputs assume canonical Monday ISO dates (YYYY-MM-DD) for period.from
 * and finite timestamps. Real input validation is not implemented here.
 */
export type SimulatedAttempt =
  | 'no-opt-in'
  | 'opted-out'
  | 'ineligible'
  | 'duplicate'
  | 'simulated-failure'
  | 'simulated-success'

type MockUnsubscribeLink = Readonly<{
  recipientId: string
  expiresAt: number
}>

/** Only the weekly start is the issue key: a partial week growing to Sunday,
 * another data version, or another language must not create a second issue.
 */
type WeeklyPeriod = Readonly<{ from: string }>

export function createWeeklyLifecycleSimulation() {
  const optIn = new Map<string, boolean>()
  const completed = new Map<string, Set<string>>()

  return {
    setOptIn(recipientId: string, enabled: boolean) {
      optIn.set(recipientId, enabled)
    },

    attempt(
      recipientId: string,
      period: WeeklyPeriod,
      eligibleNow: boolean,
      simulatedOutcome: 'success' | 'failure',
    ): SimulatedAttempt {
      // Recheck on every attempt, including a retry after a simulated failure.
      const enabled = optIn.get(recipientId)
      if (enabled === false) return 'opted-out'
      if (enabled !== true) return 'no-opt-in'
      if (!eligibleNow) return 'ineligible'
      if (completed.get(recipientId)?.has(period.from)) return 'duplicate'

      if (simulatedOutcome === 'failure') return 'simulated-failure'

      const issues = completed.get(recipientId) ?? new Set<string>()
      issues.add(period.from)
      completed.set(recipientId, issues)
      return 'simulated-success'
    },

    /** The link is a mock, already-resolved link, not a credential. Expiry is
     * injected by the caller; no real token format or TTL is specified here.
     */
    unsubscribe(link: MockUnsubscribeLink, now: number): 'expired' | 'opted-out' {
      if (now >= link.expiresAt) return 'expired'
      optIn.set(link.recipientId, false)
      return 'opted-out'
    },
  }
}

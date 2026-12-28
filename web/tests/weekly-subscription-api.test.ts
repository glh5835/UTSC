import { afterEach, describe, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => {
  const abortSignal = vi.fn()
  const setHeader = vi.fn(() => ({ abortSignal }))
  const rpc = vi.fn(() => ({ setHeader }))
  const getSession = vi.fn()
  return { abortSignal, setHeader, rpc, getSession }
})
vi.mock('../src/lib/supabase', () => ({
  getSupabase: () => ({ auth: { getSession: mocks.getSession }, rpc: mocks.rpc }),
}))
import { subscriptionRequest } from '../src/features/email/subscriptionApi'

const result = { enabled: false, language: 'fr', consent_version: null, collection_enabled: false }
function session(id = 'a', verified = true) {
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id, email: 'fixture-a@example.invalid', email_confirmed_at: verified ? 'confirmed' : null }, access_token: 'fixture-token' } } })
  mocks.abortSignal.mockResolvedValue({ data: result, error: null })
}
afterEach(() => vi.clearAllMocks())

describe('real account subscription boundary', () => {
  it('uses only the pinned authenticated token, not a local preference or user-specified recipient', async () => {
    session()
    expect(await subscriptionRequest('a', new AbortController().signal)).toEqual(result)
    expect(mocks.rpc).toHaveBeenCalledWith('weekly_subscription_read')
    expect(mocks.setHeader).toHaveBeenCalledWith('Authorization', 'Bearer fixture-token')
    expect(await subscriptionRequest('a', new AbortController().signal, { enabled: false }, 'fr')).toEqual(result)
    expect(mocks.rpc).toHaveBeenLastCalledWith('weekly_subscription_set_enabled', { p_enabled: false, p_locale: 'fr', p_consent_version: 'weekly-v1' })
  })
  it('refuses an account switched during the request and refuses unverified enable', async () => {
    session('b')
    expect(await subscriptionRequest('a', new AbortController().signal)).toBeNull()
    session('a', false)
    expect(await subscriptionRequest('a', new AbortController().signal, { enabled: true }, 'fr')).toBeNull()
    session('a')
    expect(await subscriptionRequest('a', new AbortController().signal, { enabled: true }, 'fr', 'fixture-old@example.invalid')).toBeNull()
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
  it('never interprets a failed RPC or abort as a successful preference', async () => {
    session()
    mocks.abortSignal.mockResolvedValue({ data: result, error: { code: 'not-deployed' } })
    expect(await subscriptionRequest('a', new AbortController().signal)).toBeNull()
    const aborted = new AbortController()
    aborted.abort()
    expect(await subscriptionRequest('a', aborted.signal)).toBeNull()
    expect(mocks.rpc).toHaveBeenCalledTimes(1)
  })
  it('changes language without writing the consent field', async () => {
    session()
    expect(await subscriptionRequest('a', new AbortController().signal, { language: 'fr' }, 'zh')).toEqual(result)
    expect(mocks.rpc).toHaveBeenCalledWith('weekly_subscription_set_locale', { p_locale: 'fr' })
  })
})

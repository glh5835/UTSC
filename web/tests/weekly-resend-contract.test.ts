import { describe, expect, it, vi } from 'vitest'
import { buildResendFixtureRequest, runResendFixtureRequest, RESEND_EMAILS_ENDPOINT,
  type ResendFixtureMessage, type ResendMockResponse } from '../../supabase/functions/_shared/weekly-resend-contract'

const unsubscribeUrl = 'https://example.invalid/weekly/unsubscribe/fixture-abcdef123'
const fixture: ResendFixtureMessage = {
  from: 'weekly@example.invalid', to: 'reader@example.invalid', deliveryId: '123e4567-e89b-42d3-a456-426614174000',
  subject: 'Offline weekly fixture', html: '<p>' + unsubscribeUrl + '</p>', text: unsubscribeUrl, unsubscribeUrl,
}
const double = (status: number, data: unknown = {}, retryAfter?: string) => ({
  kind: 'fixture-test-double' as const,
  request: vi.fn(async (): Promise<ResendMockResponse> => ({ status, retryAfter, json: () => data })),
})
describe('offline Resend request contract', () => {
  it('builds fixed endpoint, a single fixture recipient, stable idempotency key and RFC8058 headers', async () => {
    const request = buildResendFixtureRequest(fixture)
    const body = JSON.parse(request.body)
    expect(request.url).toBe(RESEND_EMAILS_ENDPOINT)
    expect(request.headers.Authorization).toBe('Bearer fixture-not-a-real-api-key')
    expect(request.headers['Idempotency-Key']).toBe('weekly-' + fixture.deliveryId)
    expect(body.to).toEqual([fixture.to])
    expect(body.html).toBe(fixture.html)
    expect(body.text).toBe(fixture.text)
    expect(body.headers).toEqual({ 'List-Unsubscribe': '<' + unsubscribeUrl + '>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' })
    expect(body.tags).toEqual([{ name: 'delivery_id', value: fixture.deliveryId }])
    expect(buildResendFixtureRequest(fixture)).toEqual(request)
    const transport = double(200, { id: 'fixture-accepted' })
    expect(await runResendFixtureRequest(fixture, transport, 0)).toEqual({ kind: 'accepted', providerId: 'fixture-accepted' })
    expect(transport.request).toHaveBeenCalledWith(request)
  })
  it('rejects nonfixture recipient, header injection, missing footer and non-UUID delivery', async () => {
    const transport = double(200, { id: 'fixture-accepted' })
    for (const patch of [{ to: 'real@example.com' }, { to: 'a@example.invalid,b@example.invalid' },
      { subject: 'x\r\nInjected: header' }, { text: 'Missing unsubscribe' }, { deliveryId: 'user@example.invalid' },
      { unsubscribeUrl: 'https://evil.invalid/token' }]) {
      await expect(runResendFixtureRequest({ ...fixture, ...patch }, transport, 0)).rejects.toThrow('invalid offline fixture')
    }
    expect(transport.request).not.toHaveBeenCalled()
  })
  it('returns rate limited and parses Retry-After seconds or HTTP date; does not loop', async () => {
    const transport = double(429, {}, '120')
    expect(await runResendFixtureRequest(fixture, transport, 0)).toEqual({ kind: 'rate-limited', retryAfterMs: 120000 })
    expect(transport.request).toHaveBeenCalledTimes(1)
    expect(await runResendFixtureRequest(fixture, double(429, {}, 'Thu, 01 Jan 1970 00:00:30 GMT'), 0))
      .toEqual({ kind: 'rate-limited', retryAfterMs: 30000 })
    expect(await runResendFixtureRequest(fixture, double(429, {}, 'unknown'), 0))
      .toEqual({ kind: 'rate-limited', retryAfterMs: null })
  })
  it.each([408, 409, 425, 500, 503])('treats status %i as uncertain acceptance', async status => {
    expect(await runResendFixtureRequest(fixture, double(status), 0)).toEqual({ kind: 'ambiguous' })
  })
  it.each([400,401,403,422])('treats definitive status %i as permanent rejection', async status => {
    expect(await runResendFixtureRequest(fixture, double(status), 0)).toEqual({ kind: 'permanent-rejection', status })
  })
  it('does not claim success on missing ID, JSON parse error or network failure', async () => {
    expect(await runResendFixtureRequest(fixture, double(200), 0)).toEqual({ kind: 'ambiguous' })
    expect(await runResendFixtureRequest(fixture, { kind: 'fixture-test-double', request: async () => {
      throw new Error('fixture network error')
    } }, 0)).toEqual({ kind: 'ambiguous' })
    expect(await runResendFixtureRequest(fixture, { kind: 'fixture-test-double', request: async () => ({
      status: 200, json: () => { throw new Error('fixture parser error') },
    }) }, 0)).toEqual({ kind: 'ambiguous' })
  })
})

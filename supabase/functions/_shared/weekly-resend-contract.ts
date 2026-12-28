/**
 * P0 offline Resend request-contract exercise ONLY.
 * No real transport, global fetch, environment variables, keys or production endpoint.
 * The unusable fixture token and reserved .invalid addresses cannot authorize sending.
 * Future production transport and credential injection require separate review.
 */
export const RESEND_EMAILS_ENDPOINT = 'https://api.resend.com/emails' as const
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const fixtureAddress = /^[a-z0-9-]{1,64}@example\.invalid$/i
const fixtureUnsubscribe = /^https:\/\/example\.invalid\/weekly\/unsubscribe\/fixture-[a-z0-9-]{8,100}$/
export interface ResendFixtureMessage {
  from: string
  to: string
  deliveryId: string
  subject: string
  html: string
  text: string
  unsubscribeUrl: string
}
export interface ResendMockRequest {
  url: typeof RESEND_EMAILS_ENDPOINT
  method: 'POST'
  headers: Readonly<Record<string,string>>
  body: string
}
export interface ResendMockResponse {
  status: number
  retryAfter?: string | null
  json: () => unknown | Promise<unknown>
}
export interface ResendTestTransport {
  readonly kind: 'fixture-test-double'
  request(request: ResendMockRequest): Promise<ResendMockResponse>
}
export type ResendMockOutcome =
  | { kind: 'accepted'; providerId: string }
  | { kind: 'rate-limited'; retryAfterMs: number | null }
  | { kind: 'ambiguous' }
  | { kind: 'permanent-rejection'; status: number }

/** Same delivery UUID must be retained across retries, including exact payload. */
export function buildResendFixtureRequest(message: ResendFixtureMessage): ResendMockRequest {
  if (!fixtureAddress.test(message.from) || !fixtureAddress.test(message.to)
    || !uuid.test(message.deliveryId) || !message.subject.trim()
    || /[\r\n]/.test(message.subject) || !message.html.trim() || !message.text.trim()
    || !fixtureUnsubscribe.test(message.unsubscribeUrl)
    || !message.html.includes(message.unsubscribeUrl) || !message.text.includes(message.unsubscribeUrl)) {
    throw new Error('invalid offline fixture message')
  }
  return Object.freeze({
    url: RESEND_EMAILS_ENDPOINT,
    method: 'POST',
    headers: Object.freeze({
      'Content-Type': 'application/json',
      // Deliberately NOT a credential. Live auth must later be injected server-side.
      Authorization: 'Bearer fixture-not-a-real-api-key',
      'Idempotency-Key': 'weekly-' + message.deliveryId,
    }),
    body: JSON.stringify({
      from: message.from, to: [message.to], subject: message.subject,
      html: message.html, text: message.text,
      headers: {
        'List-Unsubscribe': '<' + message.unsubscribeUrl + '>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
      tags: [{ name: 'delivery_id', value: message.deliveryId }],
    }),
  })
}

function retryAfter(value: string | null | undefined, now: number): number | null {
  if (!value?.trim() || !Number.isFinite(now)) return null
  if (/^\d+$/.test(value.trim())) {
    const delay = Number(value.trim()) * 1000
    return Number.isSafeInteger(delay) ? delay : null
  }
  const date = Date.parse(value)
  return Number.isFinite(date) ? Math.max(0, date - now) : null
}

/** The only request path is a caller-provided offline test double. */
export async function runResendFixtureRequest(
  message: ResendFixtureMessage,
  transport: ResendTestTransport,
  now: number,
): Promise<ResendMockOutcome> {
  if (transport.kind !== 'fixture-test-double') throw new Error('offline fixture test double required')
  const request = buildResendFixtureRequest(message)
  try {
    const response = await transport.request(request)
    const status = response.status
    if (status >= 200 && status < 300) {
      const body = await response.json()
      if (typeof body === 'object' && body !== null && 'id' in body
        && typeof body.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(body.id)) {
        return { kind: 'accepted', providerId: body.id }
      }
      return { kind: 'ambiguous' }
    }
    if (status === 429) return { kind: 'rate-limited', retryAfterMs: retryAfter(response.retryAfter, now) }
    // Auth, invalid input and unknown resource are definite rejections.
    // 408/409/425 and server failures are not proof of no acceptance.
    if ([400, 401, 403, 404, 405, 410, 413, 415, 422].includes(status)) return { kind: 'permanent-rejection', status }
    return { kind: 'ambiguous' }
  } catch {
    return { kind: 'ambiguous' }
  }
}

import { isLang, type Lang } from '../../i18n/lang'
import { getSupabase } from '../../lib/supabase'
import type { Change } from './preferences'

export const subscriptionConsentVersion = 'weekly-v1'
export type Subscription = { enabled: boolean; language: Lang; consent_version: string | null; collection_enabled: boolean }

export function decodeSubscription(value: unknown): Subscription | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  if (typeof v.enabled !== 'boolean' || typeof v.collection_enabled !== 'boolean' ||
    typeof v.language !== 'string' || !isLang(v.language) ||
    !(v.consent_version === null || v.consent_version === subscriptionConsentVersion) ||
    (v.enabled && v.consent_version !== subscriptionConsentVersion)) return null
  return { enabled: v.enabled, language: v.language, consent_version: v.consent_version, collection_enabled: v.collection_enabled }
}

/** Only verified session identity can authorize an RPC. Pin the access token
 * for this exact request, even if the shared client's session changes. No
 * localStorage or browser-supplied recipient can establish consent. */
export async function subscriptionRequest(userId: string, signal: AbortSignal, change?: Change, locale?: Lang, expectedEmail?: string): Promise<Subscription | null> {
  try {
    const client = getSupabase()
    if (!client || signal.aborted) return null
    const { data } = await client.auth.getSession()
    const session = data.session
    if (signal.aborted || !session || session.user.id !== userId || (expectedEmail !== undefined && session.user.email !== expectedEmail)) return null
    if (change && 'enabled' in change && change.enabled && !session.user.email_confirmed_at) return null
    const request = !change ? client.rpc('weekly_subscription_read')
      : 'enabled' in change
        ? client.rpc('weekly_subscription_set_enabled', { p_enabled: change.enabled, p_locale: locale, p_consent_version: subscriptionConsentVersion })
        : client.rpc('weekly_subscription_set_locale', { p_locale: change.language === 'site' ? locale : change.language })
    const result = await request.setHeader('Authorization', 'Bearer ' + session.access_token).abortSignal(signal)
    return result.error || signal.aborted ? null : decodeSubscription(result.data)
  } catch {
    return null
  }
}

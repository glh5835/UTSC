import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { useLanguage } from '../../i18n/LanguageContext'
import { EmailControls } from './EmailPreferencesPage'
import type { Change } from './preferences'
import { subscriptionRequest, type Subscription } from './subscriptionApi'
import { WeeklyPreviewPage } from './WeeklyPreviewPage'

const copy = {
  en: { pending: 'Checking your server subscription…', unavailable: 'Server subscription is unavailable. No local setting can subscribe you.',
    closed: 'New subscriptions are not open yet. You can still preview the weekly email.',
    consent: 'Turn on to explicitly agree to receive the weekly career email at your verified account address. You can unsubscribe at any time.',
    saved: 'Your server subscription setting was saved.', error: 'The server did not confirm the change. Please retry reading your settings.',
    selected: 'Subscription preference is enabled. Actual delivery starts only after service approval.', disabled: 'Weekly subscription is off.' },
  zh: { pending: '正在读取服务端订阅状态…', unavailable: '服务端订阅暂不可用。本地设置不会替你订阅。',
    closed: '暂未开放新订阅，仍可预览周报。',
    consent: '开启即明确同意通过当前已验证的账号邮箱接收每周职业周报。你可以随时退订。',
    saved: '服务端订阅设置已保存。', error: '服务端未确认修改。请重新读取设置。',
    selected: '已记录订阅偏好。实际投递须等待发信服务获批。', disabled: '每周邮件订阅已关闭。' },
  fr: { pending: 'Lecture de votre abonnement sur le serveur…', unavailable: 'Abonnement serveur indisponible. Un réglage local ne vous abonne pas.',
    closed: 'Les nouveaux abonnements ne sont pas encore ouverts. Vous pouvez prévisualiser l’infolettre.',
    consent: 'Activez pour consentir à recevoir chaque semaine l’infolettre à votre adresse de compte vérifiée. Vous pouvez vous désabonner à tout moment.',
    saved: 'Votre préférence d’abonnement a été enregistrée sur le serveur.', error: 'Le serveur n’a pas confirmé la modification. Relisez vos paramètres.',
    selected: 'Préférence d’abonnement activée. L’envoi attend l’approbation du service.', disabled: 'Abonnement hebdomadaire désactivé.' },
} as const

export function AccountPreferences() {
  const { phase } = useAuth()
  const { t } = useLanguage()
  if (phase.kind === 'loading') return <p role="status">{t('account.loadingSession')}</p>
  if (phase.kind === 'unconfigured') return <p>{t('my.localPreview')}</p>
  if (phase.kind === 'signedOut') return <>
    <p>{t('email.signIn')}</p>
    <Link className="button" to="/account" state={{ fromEmail: true }}>{t('account.signIn')}</Link>
  </>
  return <>
    {phase.user.email && <p className="note">{t('my.activeAccount', { email: phase.user.email })}</p>}
    <SavedPreferences key={phase.user.id + ':' + phase.user.email} userId={phase.user.id} email={phase.user.email} verified={!!phase.user.email_confirmed_at} />
  </>
}

export function AccountWeeklyPreview() {
  const { phase } = useAuth()
  const { t } = useLanguage()
  if (phase.kind === 'loading') return <p role="status">{t('account.loadingSession')}</p>
  return phase.kind === 'signedIn'
    ? <SavedWeeklyPreview key={phase.user.id + ':' + phase.user.email} userId={phase.user.id} email={phase.user.email} />
    : <WeeklyPreviewPage />
}

function useSubscription(userId: string, email?: string) {
  const [value, setValue] = useState<Subscription | null>(null)
  const [pending, setPending] = useState(true)
  const [failed, setFailed] = useState(false)
  const ctrl = useRef<AbortController | null>(null)

  async function request(change?: Change, locale?: Subscription['language']) {
    if (change && ctrl.current) return
    ctrl.current?.abort()
    const controller = new AbortController()
    ctrl.current = controller
    setPending(true)
    setFailed(false)
    const result = await subscriptionRequest(userId, controller.signal, change, locale, email)
    if (controller.signal.aborted || ctrl.current !== controller) return
    ctrl.current = null
    setValue(result)
    setFailed(!result)
    setPending(false)
  }

  useEffect(() => {
    void request()
    const refresh = () => { if (!ctrl.current) void request() }
    window.addEventListener('focus', refresh)
    return () => { ctrl.current?.abort(); ctrl.current = null; window.removeEventListener('focus', refresh) }
  }, [userId, email])
  return { value, pending, failed, request }
}

function SavedWeeklyPreview({ userId, email }: { userId: string; email?: string }) {
  const { value, request } = useSubscription(userId, email)
  return <WeeklyPreviewPage preferences={value} retryPreferences={() => void request()} />
}

function SavedPreferences({ userId, email, verified }: { userId: string; email?: string; verified: boolean }) {
  const { t, lang } = useLanguage()
  const c = copy[lang]
  const { value, pending, failed, request } = useSubscription(userId, email)
  if (!value) return <div className={failed ? 'banner-error' : 'note'} role={failed ? 'alert' : 'status'}>
    {pending ? c.pending : c.unavailable}
    {failed && <button type="button" onClick={() => void request()}>{t('sample.retry')}</button>}
  </div>
  const allowEnable = value.collection_enabled && verified
  return <>
    <p className="note">{c.consent}</p>
    <EmailControls value={value} onChange={change => void request(change, value.language)}
      disabled={pending} preventEnable={!allowEnable} fixedLanguage />
    {!allowEnable && <p className="note">{c.closed}</p>}
    <p className="note" role="status">{pending ? c.pending : value.enabled ? c.selected : c.disabled}</p>
    {failed && <div className="banner-error" role="alert">{c.error}<button type="button" onClick={() => void request()}>{t('sample.retry')}</button></div>}
  </>
}

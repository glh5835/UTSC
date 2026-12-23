import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { useLanguage } from '../../i18n/LanguageContext'
import { EmailControls } from './EmailPreferencesPage'
import { changedField, preferencePrefix, readPreferences, savePreference, type Change } from './preferences'
import { WeeklyPreviewPage } from './WeeklyPreviewPage'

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
    <SavedPreferences key={phase.user.id} userId={phase.user.id} />
  </>
}

export function AccountWeeklyPreview() {
  const { phase } = useAuth()
  const { t } = useLanguage()
  if (phase.kind === 'loading') return <p role="status">{t('account.loadingSession')}</p>
  return phase.kind === 'signedIn'
    ? <SavedWeeklyPreview key={phase.user.id} userId={phase.user.id} />
    : <WeeklyPreviewPage />
}

function SavedWeeklyPreview({ userId }: { userId: string }) {
  const [value, setValue] = useState(() => readPreferences(userId))
  const retry = () => setValue(readPreferences(userId))

  useEffect(() => {
    const prefix = preferencePrefix(userId)
    function sync({ key }: StorageEvent) {
      if (key === null || key.startsWith(prefix)) setValue(readPreferences(userId))
    }
    window.addEventListener('storage', sync)
    setValue(readPreferences(userId))
    return () => window.removeEventListener('storage', sync)
  }, [userId])

  return <WeeklyPreviewPage preferences={value} retryPreferences={retry} />
}

function SavedPreferences({ userId }: { userId: string }) {
  const { t } = useLanguage()
  const [value, setValue] = useState(() => readPreferences(userId))
  const [failed, setFailed] = useState<Change[]>([])
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    const prefix = preferencePrefix(userId)
    function sync({ key }: StorageEvent) {
      if (key === null || key.startsWith(prefix)) {
        setValue(readPreferences(userId))
        setFailed(items => key === null ? [] : items.filter(item => key !== prefix + changedField(item)))
        setSaved(false)
      }
    }
    window.addEventListener('storage', sync)
    setValue(readPreferences(userId))
    return () => window.removeEventListener('storage', sync)
  }, [userId])

  function save(change: Change) {
    const ok = savePreference(userId, change)
    setFailed(items => {
      const other = items.filter(item => changedField(item) !== changedField(change))
      return ok ? other : [...other, change]
    })
    setSaved(ok)
    if (ok) setValue(readPreferences(userId))
    return ok
  }

  function retry(change?: Change) {
    if (change && !save(change)) return
    if (!change) setValue(readPreferences(userId))
    const field = change ? changedField(change) : 'enabled'
    requestAnimationFrame(() => document.getElementById('weekly-' + field)?.focus())
  }

  if (!value) return <div className="banner-error" role="alert">
    {t('email.readError')} <button type="button" onClick={() => retry()}>{t('sample.retry')}</button>
  </div>
  return <>
    <EmailControls value={value} onChange={save} />
    {failed.map(change => <div key={changedField(change)} className="banner-error" role="alert">
      {t('email.saveError')}
      <button type="button" onClick={() => retry(change)}>
        {t('language' in change ? 'email.retryLanguage' : change.enabled ? 'email.retryOn' : 'email.retryOff')}
      </button>
    </div>)}
    {!failed.length && <p className="note" role="status">{t(saved ? 'email.saved' : 'email.local')}</p>}
  </>
}

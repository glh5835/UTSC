import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useLanguage } from '../i18n/LanguageContext'

export function MyAccountSummary() {
  const { phase } = useAuth()
  const { t } = useLanguage()
  if (phase.kind === 'loading') return <p role="status">{t('account.loadingSession')}</p>
  if (phase.kind === 'unconfigured') return <p className="note">{t('my.localPreview')}</p>
  if (phase.kind === 'signedOut') return (
    <div className="my-space-session">
      <p>{t('my.signedOut')}</p>
      <Link to="/account">{t('account.signIn')}</Link>
    </div>
  )
  return (
    <div className="my-space-session">
      <p>{t('my.activeAccount', { email: phase.user.email ?? phase.user.id })}</p>
    </div>
  )
}

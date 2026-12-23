import { useAuth } from '../auth/AuthContext'
import { Link } from 'react-router-dom'
import { PublicHomePage } from '../public/PublicHomePage'
import { useLanguage } from '../i18n/LanguageContext'

export function HomePage({ published = false }: { published?: boolean }) {
  const { phase } = useAuth()
  const scope = phase.kind === 'signedIn' ? 'user.' + phase.user.id : 'guest'
  const { t } = useLanguage()
  return <><PublicHomePage scope={scope} />{!published && <p className="note"><Link to="/sample">{t('home.sampleCta')}</Link></p>}</>
}

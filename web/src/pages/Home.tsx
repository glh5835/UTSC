import { Link } from 'react-router-dom'
import { PublicHomePage } from '../public/PublicHomePage'
import { useLanguage } from '../i18n/LanguageContext'

export function HomePage() {
  const { t } = useLanguage()
  return <><PublicHomePage /><p className="note"><Link to="/sample">{t('home.sampleCta')}</Link></p></>
}

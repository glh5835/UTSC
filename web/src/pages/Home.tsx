import { Link } from 'react-router-dom'
import { PublicHomePage } from '../public/PublicHomePage'
import { useLanguage } from '../i18n/LanguageContext'

export function HomePage({ published = false }: { published?: boolean }) {
  const { t } = useLanguage()
  return <><PublicHomePage />{!published && <p className="note"><Link to="/sample">{t('home.sampleCta')}</Link></p>}</>
}

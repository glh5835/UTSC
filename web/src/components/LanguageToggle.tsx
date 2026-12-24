import { useLanguage } from '../i18n/LanguageContext'

export function LanguageToggle() {
  const { lang, setLang, t } = useLanguage()
  return (
    <div className="lang-toggle" role="group" aria-label={t('app.languageSwitch')}>
      <button
        type="button"
        lang="en"
        aria-pressed={lang === 'en'}
        onClick={() => setLang('en')}
      >
        English
      </button>
      <button
        type="button"
        lang="zh-CN"
        aria-pressed={lang === 'zh'}
        onClick={() => setLang('zh')}
      >
        中文
      </button>
      <button type="button" lang="fr" aria-pressed={lang === 'fr'} onClick={() => setLang('fr')}>Français</button>
    </div>
  )
}

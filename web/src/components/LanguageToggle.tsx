import { useId } from 'react'
import { useLanguage } from '../i18n/LanguageContext'
import { htmlLangFor, type Lang } from '../i18n/lang'

export const languageNames = { en: 'English', zh: '中文', fr: 'Français' } as const
const languageCodes = Object.keys(languageNames) as Lang[]

export function LanguageToggle() {
  const { lang, setLang, t } = useLanguage()
  const name = useId()
  return <fieldset className="preference-options">
    <legend>{t('app.languageSwitch')}</legend>
    {languageCodes.map(code => <label key={code} lang={htmlLangFor(code)}>
      <span className="language-symbol" aria-hidden="true">{code === 'zh' ? '文' : code.toUpperCase()}</span>
      <span>{languageNames[code]}</span>
      <input type="radio" name={name} value={code} checked={lang === code} onChange={() => setLang(code)} />
    </label>)}
  </fieldset>
}

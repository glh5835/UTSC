import { useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/Pocket'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { defaults, type Change, type Preferences } from './preferences'
import { stageDemoPreview } from './previewPreferences'
import { weeklyStrings } from './weeklyStrings'
import './email.css'

export function EmailPreferencesPage({ children }: { children?: ReactNode }) {
  const { t, lang } = useLanguage()
  const previewId = useId()
  const [demo, setDemo] = useState(defaults)
  usePageTitle(t('my.email'))
  return <>
    <h1>{t('my.email')}</h1>
    <section className="panel email-panel" aria-labelledby="weekly-title">
      <header>
        <span className="my-space-icon"><Icon name="mail" /></span>
        <div>
          <h2 id="weekly-title" lang="en">Career Navigator Weekly</h2>
          <span className="note">{t('email.content')}</span>
        </div>
      </header>
      <div className="email-preview" role="note"><Icon name="info" />{t(children ? 'email.preview' : 'email.demo')}</div>
      {children ?? <EmailControls value={demo} onChange={change => setDemo(value => ({ ...value, ...change }))} />}
    </section>
    <div className="email-related">
      <Link className="email-weekly-link" to="/weekly" state={children ? undefined : { weeklyPreview: previewId }}
        onClick={event => {
          if (!children && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
            stageDemoPreview(previewId, demo)
          }
        }}>
        {weeklyStrings[lang].openPreview} <Icon name="next" />
      </Link>
      <Link className="email-digest" to="/digest">{t('digest.title')} <Icon name="next" /></Link>
    </div>
  </>
}

export function EmailControls({ value, onChange, disabled = false, preventEnable = false, fixedLanguage = false }: {
  value: Preferences; onChange: (change: Change) => void; disabled?: boolean; preventEnable?: boolean; fixedLanguage?: boolean
}) {
  const { t } = useLanguage()
  return <>
    <div className="email-row">
      <strong id="weekly-switch">{t('email.subscribe')}</strong>
      <button type="button" id="weekly-enabled" role="switch" aria-checked={value.enabled} aria-labelledby="weekly-switch" disabled={disabled || (!value.enabled && preventEnable)}
        onClick={() => onChange({ enabled: !value.enabled })}>
        {t(value.enabled ? 'email.on' : 'email.off')}
        <span aria-hidden="true" />
      </button>
    </div>
    <label className="email-row">
      <strong>{t('email.language')}</strong>
      <select id="weekly-language" disabled={disabled} value={value.language} onChange={event => onChange({ language: event.target.value as Preferences['language'] })}>
        {!fixedLanguage && <option value="site">{t('email.siteLanguage')}</option>}
        <option value="en" lang="en">English</option>
        <option value="zh" lang="zh-CN">中文</option>
        <option value="fr" lang="fr">Français</option>
      </select>
    </label>
  </>
}

import { useEffect, useId, useMemo, useRef, useState, type SyntheticEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Icon } from '../../components/Pocket'
import { useDataVersion } from '../../data/DataVersionContext'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { DatasetStatePanels, useMarketBundle } from '../market/useMarketBundle'
import type { Preferences } from './preferences'
import { clearDemoPreview, demoPreviewPreferences, previewLanguage } from './previewPreferences'
import { weeklyDocument, weeklyIssue } from './weeklyIssue'
import { weeklyStrings } from './weeklyStrings'
import { renderWeeklyHtml, renderWeeklyText } from './weeklyTemplate'
import './weekly.css'

function HtmlPreview({ html, title }: { html: string; title: string }) {
  const observer = useRef<ResizeObserver | null>(null)
  useEffect(() => () => observer.current?.disconnect(), [])

  function resize(event: SyntheticEvent<HTMLIFrameElement>) {
    observer.current?.disconnect()
    const frame = event.currentTarget
    const body = frame.contentDocument?.body
    if (!body) return
    const fitContent = () => { frame.style.height = `${Math.ceil(body.getBoundingClientRect().height)}px` }
    fitContent()
    observer.current = new ResizeObserver(fitContent)
    observer.current.observe(body)
  }

  return <iframe className="weekly-frame" title={title} srcDoc={html} onLoad={resize}
    sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" />
}

function download(body: string, filename: string, mime: string) {
  const url = URL.createObjectURL(new Blob([body], { type: `${mime};charset=utf-8` }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function WeeklyPreviewPage({ preferences, retryPreferences }: {
  preferences?: Preferences | null
  retryPreferences?: () => void
}) {
  const { lang } = useLanguage()
  const { state } = useLocation()
  const { config } = useDataVersion()
  const { phase, reload } = useMarketBundle()
  const siteCopy = weeklyStrings[lang]
  const [demo] = useState(() => demoPreviewPreferences(state))
  useEffect(() => clearDemoPreview(state), [state])
  const selected = preferences === undefined ? demo : preferences
  const emailLang = previewLanguage(lang, selected)
  const optedOut = selected?.enabled === false
  const [format, setFormat] = useState<'html' | 'text'>('html')
  const groupId = useId()
  const bundle = phase.phase === 'ok' ? phase.bundle : null
  const synthetic = config.mode === 'demo' || config.synthetic === true
  const issue = useMemo(() => bundle && weeklyIssue(bundle, synthetic), [bundle, synthetic])
  usePageTitle(siteCopy.pageTitle)

  const message = issue && weeklyDocument(issue, emailLang, window.location.href, optedOut)
  const html = message ? renderWeeklyHtml(message) : ''
  const plain = message ? renderWeeklyText(message) : ''
  const filename = issue ? `utsc-weekly-${issue.from}-${emailLang}` : ''
  return <div className="weekly-preview-page">
    <header className="weekly-preview-header">
      <div className="weekly-preview-title">
        <span className="my-space-icon"><Icon name="mail" /></span>
        <h1>{siteCopy.pageTitle}</h1>
      </div>
      <Link className="weekly-preferences-link" to="/me/email">
        {siteCopy.preferences} <Icon name="next" />
      </Link>
    </header>
    <p className="weekly-preview-intro">{optedOut ? siteCopy.optedOut : siteCopy.preview}</p>
    {preferences === null && <div className="weekly-preferences-error" role="status">
      <span>{siteCopy.preferencesUnavailable}</span>
      {retryPreferences && <button type="button" onClick={retryPreferences}>{siteCopy.retryPreferences}</button>}
    </div>}
    <DatasetStatePanels phase={phase} onRetry={reload} />
    {bundle && !issue && <p className="banner banner-error" role="alert">{siteCopy.failed}</p>}
    {message && <>
      <div className="weekly-preview-tools">
        <fieldset className="weekly-format">
          <legend className="weekly-visually-hidden">{siteCopy.format}</legend>
          <label>
            <input type="radio" name={groupId} checked={format === 'html'} onChange={() => setFormat('html')} />
            <span>{siteCopy.html}</span>
          </label>
          <label>
            <input type="radio" name={groupId} checked={format === 'text'} onChange={() => setFormat('text')} />
            <span>{siteCopy.text}</span>
          </label>
        </fieldset>
        <button className="weekly-download" type="button" onClick={() => {
          if (format === 'html') download(html, `${filename}.html`, 'text/html')
          else download(plain, `${filename}.txt`, 'text/plain')
        }}>{format === 'html' ? siteCopy.downloadHtml : siteCopy.downloadText}</button>
      </div>
      <div className="weekly-preview-paper">
        {format === 'html'
          ? <HtmlPreview html={html} title={siteCopy.pageTitle + ' · HTML'} />
          : <pre className="weekly-plain" lang={message.lang}>{plain}</pre>}
      </div>
    </>}
  </div>
}

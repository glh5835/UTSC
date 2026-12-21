import { PocketSpace, useCompact } from '../components/Pocket'
import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { LanguageToggle } from '../components/LanguageToggle'
import { useLanguage } from '../i18n/LanguageContext'
import { usePageTitle } from '../usePageTitle'

const items = [
  ['/account', 'nav.account'], ['/courses', 'nav.courses'], ['/profile', 'nav.profile'],
  ['/pathways', 'nav.pathways'], ['/favorites', 'nav.favorites'],
] as const

function PersonalLinks({ publicOnly, onNavigate }: { publicOnly?: boolean; onNavigate?: () => void }) {
  const { t } = useLanguage()
  return <>
    <nav aria-label={t('nav.me')} className="personal-links">
      {items.filter(([path]) => !publicOnly || path === '/courses' || path === '/pathways').map(([path, key]) =>
        <Link key={path} to={path} onClick={onNavigate}>{t(key)} <span aria-hidden="true">›</span></Link>)}
    </nav>
    <section className="panel"><h2>{t('app.languageSwitch')}</h2><LanguageToggle /></section>
  </>
}

export function MySpace({ publicOnly }: { publicOnly?: boolean }) {
  const { t } = useLanguage()
  const compact = useCompact()
  usePageTitle(t('nav.me'))
  if (compact) return <PocketSpace publicOnly={!!publicOnly} />
  return <><h1>{t('nav.me')}</h1><PersonalLinks publicOnly={publicOnly} /></>
}

export function MyMenu({ publicOnly }: { publicOnly?: boolean }) {
  const { t } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  return <>
    <button type="button" className="my-menu" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>{t('nav.me')}</button>
    <dialog ref={dialog} className="personal-dialog" aria-labelledby="menu-title">
      <header><h2 id="menu-title">{t('nav.me')}</h2>
        <button type="button" aria-label={t('menu.close')} onClick={() => dialog.current?.close()}>×</button></header>
      <PersonalLinks publicOnly={publicOnly} onNavigate={() => dialog.current?.close()} />
    </dialog>
  </>
}

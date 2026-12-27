import { PagePosition } from './PagePosition'
import { PocketNav, PocketNotice, useCompact } from './Pocket'
import { MyMenu } from '../pages/MySpace'
import { CourseSuiteNavLink } from '../features/planner/CourseTabs'
import { type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useLanguage } from '../i18n/LanguageContext'
import { UPSTREAM_DATA_REPO_URL } from '../data/sources'
import { labelFor, RUN_STATUS_LABELS } from '../data/labels'
import { useDataVersion } from '../data/DataVersionContext'
import type { TxKey } from '../i18n/en'
import { ErrorBoundary } from './ErrorBoundary'

interface NavItem {
  to: string
  key: TxKey
  end?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', key: 'nav.home', end: true },
  { to: '/market', key: 'nav.market' },
  { to: '/compare', key: 'nav.compare' },
  { to: '/resources', key: 'nav.resources' },
  { to: '/opportunities', key: 'nav.opportunities' },
  { to: '/courses', key: 'nav.courses' },
  { to: '/me', key: 'nav.me' },
]

export function PublicLayout({ children }: { children: ReactNode }) {
  const { t, lang } = useLanguage()
  const compact = useCompact()
  const { config } = useDataVersion()
  const { pathname, search } = useLocation()
  const example = pathname === '/planner' && new URLSearchParams(search).get('example') === 'compare'
  const coursePreview = config.mode === 'demo' && /^\/(courses|course-map|planner)\/?$/.test(pathname)
  const courseNotice = {
    zh: '课程技能根据 UTSC 校历和课程反馈整理。访客计划仅保存在此浏览器，使用公共电脑时请关闭自动保存。',
    en: 'Skills are based on the UTSC calendar and course feedback. Guest plans stay in this browser. Turn off autosave on shared computers.',
    fr: 'Compétences issues de l’annuaire de l’UTSC et des retours de cours. Les plans restent dans ce navigateur. Désactivez la sauvegarde automatique sur un ordinateur partagé.',
  }[lang]
  const integration = config.mode === 'integration'
  const demoNote = {
    zh: '岗位、活动和学习资源为模拟样例。课程技能参考 UTSC 校历与课程反馈。访客课表可在本机保存，临时收藏刷新后清除。',
    en: 'Jobs, events and learning resources are examples. Course topics draw on the UTSC calendar and course feedback. Guest plans can be saved locally. Temporary stars clear on refresh.',
    fr: 'Les offres, activités et ressources sont simulées. Les thèmes proviennent de l’annuaire de l’UTSC et de retours de cours. Les plans peuvent rester sur cet appareil. Les favoris disparaissent à l’actualisation.',
  }[lang]
  return (
    <div className="site public-site">
      <PagePosition />
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault()
        const main = document.getElementById('main-content')
        main?.focus()
        main?.scrollIntoView({ block: 'start' })
      }}>
        {t('app.skipToContent')}
      </a>
      {compact && <PocketNav publicOnly myMenu={<MyMenu publicOnly compact />} />}
      <header className="site-header">
        {!compact && <>
        <div className="site-header-row">
          <Link to="/" className="site-title">
            {t('app.title')}
          </Link>
        </div>
        <nav aria-label={t('app.primaryNav')} className="site-nav">
          <ul>
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                {item.to === '/me' ? <MyMenu publicOnly /> : item.to === '/courses' ? <CourseSuiteNavLink shortcut /> : <NavLink to={item.to} end={item.end}>
                  {t(item.key)}
                </NavLink>}
              </li>
            ))}
          </ul>
        </nav></>}
        {coursePreview ? !example && <p className="course-preview-note" role="note">{courseNotice}</p>
          : compact && config.mode === 'demo' ? <PocketNotice note={demoNote} /> : <>
        <p className="synthetic-banner" role="note">
          {integration ? (
            <>
              {t('app.integrationBanner')}
              {config.synthetic ? ' · SYNTHETIC' : null}
              {config.datasetVersion ? <> · <code>{config.datasetVersion}</code></> : null}
              {config.runStatus ? <> · {labelFor(RUN_STATUS_LABELS, config.runStatus, lang)}</> : null}
            </>
          ) : config.mode === 'demo' ? 'SYNTHETIC · ' + demoNote : t('market.dataset.published.note')}
        </p>
        </>}
      </header>
      <main id="main-content" className="site-main" tabIndex={-1}>
        <ErrorBoundary>{children}</ErrorBoundary>
      </main>
      <footer className="site-footer">
        <p>{t('footer.preview')}</p>
        <p>
          <a href={UPSTREAM_DATA_REPO_URL} target="_blank" rel="noreferrer">
            {t('footer.dataRepo')}
          </a>
          {' · '}
          <a
            href="https://github.com/glh5835/UTSC"
            target="_blank"
            rel="noreferrer"
          >
            {t('footer.websiteRepo')}
          </a>
          {!integration ? <>{' · '}
            <a href="/contracts/PROVENANCE.md" target="_blank" rel="noreferrer">
              {t('footer.provenance')}
            </a>
          </> : null}
        </p>
      </footer>
    </div>
  )
}

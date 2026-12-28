import { useResultMotion } from '../../components/useResultMotion'
import { displayDate } from '../../i18n/displayDate'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/Pocket'
import { useDataVersion } from '../../data/DataVersionContext'
import type { UtscBundle } from '../../data/types'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { EMPTY_FILTER } from './criteria'
import { serializeFilter } from './filterParams'
import { digest, digestIssues, digestPresentation, type MarketDigest } from './marketHistory'
import { SMALL_SAMPLE_THRESHOLD } from './stats'
import { DatasetStatePanels, useMarketBundle } from './useMarketBundle'

function dateRange({ postedFrom, postedTo }: MarketDigest['period'], lang: Parameters<typeof displayDate>[1]) {
  return displayDate(postedFrom, lang) + ' – ' + displayDate(postedTo, lang)
}

export function DigestEntry({ bundle }: { bundle: UtscBundle | null }) {
  const { t, lang } = useLanguage()
  const { config } = useDataVersion()
  const latest = useMemo(() => {
    if (!bundle || bundle.manifest.run_status === 'failed') return undefined
    if (config.marketDigests) return config.marketDigests[0]
    return digest(bundle, bundle.manifest.generated_at.slice(0, 10))
  }, [bundle, config.marketDigests])

  return (
    <Link className="ov-digest-entry" to="/digest">
      <span className="ov-digest-icon"><Icon name="trends" /></span>
      <div className="ov-digest-copy">
        <h2>{t('digest.title')}</h2>
        {latest && bundle ? <>
          <p className="ov-digest-facts">
            <span>{dateRange(latest.period, lang)}</span>
            <span>{t('digest.count', { n: latest.count, d: latest.analyzable })}</span>
          </p>
        </> : <p>{t('digest.entryDescription')}</p>}
      </div>
      <span className="ov-digest-action"><span>{t('digest.view')}</span><Icon name="next" /></span>
    </Link>
  )
}

export function FiveDayDigest({ bundle }: { bundle: UtscBundle }) {
  const { t, lang } = useLanguage()
  const { config } = useDataVersion()
  const [params, setParams] = useSearchParams()
  const issues = useMemo(() => config.marketDigests ?? digestIssues(bundle), [config.marketDigests, bundle])
  const requested = params.get('issue')
  const selected = issues.find(issue => issue.period.postedFrom === requested)
  const active = selected ?? issues[0]
  const results = useResultMotion<HTMLDivElement>(active)
  const manifest = bundle.manifest
  const format = new Intl.NumberFormat(lang)
  const demo = config.mode === 'demo' || config.synthetic === true
  const presentation = active ? digestPresentation(manifest, active) : null

  return <div className="digest">
    <section className="panel digest-issue">
      {demo && <p className="digest-demo" role="note">{t('digest.synthetic')}</p>}
      <dl className="digest-source">
        <div><dt>{t('manifest.generatedAt')}</dt><dd><time dateTime={manifest.generated_at}>{displayDate(manifest.generated_at, lang, 'utc')}</time></dd></div>
      </dl>
      {active && presentation ? <>
        <label className="digest-picker">
          <span>{t('digest.issue')}</span>
          <select value={active.period.postedFrom} onChange={event => {
            const next = new URLSearchParams(params)
            next.set('issue', event.target.value)
            setParams(next, { replace: true })
          }}>
            {issues.map(({ period }) => <option key={period.postedFrom} value={period.postedFrom}>{dateRange(period, lang)}</option>)}
          </select>
        </label>
        {requested && !selected && <p className="note" role="status">{t('digest.unavailableIssue')}</p>}
        <div ref={results} className="digest-period" aria-live="polite">
          <dl className="digest-counts">
            <div><dt>{t('digest.formalJobs')}</dt><dd>{format.format(active.count)}</dd></div>
            <div><dt>{t('market.analyzableDescriptions')}</dt><dd>{format.format(active.analyzable)}</dd></div>
          </dl>
          {!presentation.covered && <p className="banner banner-warn digest-coverage">{t('digest.coverageLimited')}</p>}
          {active.count === 0 ? <p className="empty-state digest-empty">{t('digest.emptyIssue')}</p>
            : active.analyzable === 0 ? <p className="empty-state digest-noDescriptions">{t('digest.noDescriptions')}</p>
              : presentation.smallSample ? <p className="banner banner-warn digest-small">{t('digest.smallSample', { n: SMALL_SAMPLE_THRESHOLD })}</p> : null}
        </div>
        <Link className="digest-market-link" to={'/market?' + serializeFilter({ ...EMPTY_FILTER, ...active.period })}>
          {t('digest.openMarket')} <Icon name="arrow" />
        </Link>
      </> : <p className="empty-state" role="status">{t('digest.noIssues')}</p>}
    </section>
    {active && presentation && active.analyzable > 0 && <section className="panel digest-comparison">
      <h2>{t('digest.gain')}</h2>
      {!presentation.covered || !presentation.previousCovered ? <p>{t('digest.noCoverageComparison')}</p>
        : !presentation.comparable ? <p>{t('digest.noComparison')}</p>
          : <>
            <p className="note">{t('digest.comparisonSamples', {
              current: format.format(active.analyzable),
              previous: format.format(active.previousAnalyzable),
            })}</p>
            {active.gains.length ? <ul className="digest-gains">{active.gains.map(gain => (
              <li key={gain.id}>
                <span>{bundle.skills.find(skill => skill.skill_id === gain.id)?.label ?? t('a3.profile.unknownSkill')}</span>
                <strong>+{t('digest.change', { n: gain.points.toLocaleString(lang, { maximumFractionDigits: 1 }) })}</strong>
              </li>
            ))}</ul> : <p>{t('digest.noGain')}</p>}
          </>}
    </section>}
  </div>
}

export function DigestPage() {
  const { t } = useLanguage()
  const { phase, reload } = useMarketBundle()
  usePageTitle(t('digest.title'))

  return <>
    <h1>{t('digest.title')}</h1>
    <Link className="digest-back" to="/">{t('digest.backHome')}</Link>
    <p className="lead">{t('digest.note')}</p>
    <DatasetStatePanels phase={phase} onRetry={reload} />
    {phase.phase === 'ok' && (phase.bundle.manifest.run_status === 'failed'
      ? <p className="banner banner-error" role="alert">{t('market.failedRefusal')}</p>
      : <FiveDayDigest bundle={phase.bundle} />)}
  </>
}

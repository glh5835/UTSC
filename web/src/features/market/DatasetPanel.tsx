import { displayDate } from '../../i18n/displayDate'
import type { ReactNode } from 'react'
import { ReadMore } from '../../components/Surface'
import { useLanguage } from '../../i18n/LanguageContext'
import { labelFor, RUN_STATUS_LABELS } from '../../data/labels'
import type { UtscBundle } from '../../data/types'

/**
 * Dataset identity + freshness panel: generation time,
 * collection window, posting-date coverage window and run status — each
 * labelled as its own kind of time. Generation time is never presented as
 * data freshness beyond the explicit staleness banner (which is computed
 * from manifest.generated_at only).
 */
export function DatasetPanel({ bundle, stale, children }: { bundle: UtscBundle; stale: { ageDays: number; stale: boolean; thresholdDays: number } | null; children?: ReactNode }) {
  const { t, lang } = useLanguage()
  const manifest = bundle.manifest
  return (
    <section className="panel mc-dataset" aria-label={t('market.datasetHeading')}>
      <ReadMore title={t('market.datasetHeading')} label={children
        ? { zh: '数据说明', en: 'Sources', fr: 'Sources' }[lang]
        : t('market.datasetHeading') + ' · ' + displayDate(manifest.generated_at, lang)}>
      <div className="cf-content">
      {children}
      <dl className="def-list manifest">
        <div className="def-row">
          <dt>{t('manifest.generatedAt')}</dt>
          <dd>
            {displayDate(manifest.generated_at, lang, 'utc')}
          </dd>
        </div>
        <div className="def-row">
          <dt>{t('manifest.collectedFrom')}</dt>
          <dd>{manifest.collected_from ? displayDate(manifest.collected_from, lang, 'utc') : <span className="none">—</span>}</dd>
        </div>
        <div className="def-row">
          <dt>{t('manifest.collectedTo')}</dt>
          <dd>{manifest.collected_to ? displayDate(manifest.collected_to, lang, 'utc') : <span className="none">—</span>}</dd>
        </div>
        <div className="def-row">
          <dt>{t('manifest.postingFrom')}</dt>
          <dd>{manifest.posting_from ? displayDate(manifest.posting_from, lang) : <span className="none">—</span>}</dd>
        </div>
        <div className="def-row">
          <dt>{t('manifest.postingTo')}</dt>
          <dd>{manifest.posting_to ? displayDate(manifest.posting_to, lang) : <span className="none">—</span>}</dd>
        </div>
        <div className="def-row">
          <dt>{t('manifest.runStatus')}</dt>
          <dd>
            {labelFor(RUN_STATUS_LABELS, manifest.run_status, lang)}
            {manifest.run_status !== 'complete' ? <span className="chip chip-warning">{t('market.runStatusCaveat')}</span> : null}
          </dd>
        </div>
      </dl>
      </div>
      </ReadMore>
      {stale?.stale ? (
        <p className="banner banner-warn" role="status">
          {t('stale.banner', { days: stale.ageDays, threshold: stale.thresholdDays })}
        </p>
      ) : null}
      {manifest.run_status === 'partial' ? (
        <p className="banner banner-warn" role="status">
          {t('market.partialBanner')}
        </p>
      ) : null}
    </section>
  )
}

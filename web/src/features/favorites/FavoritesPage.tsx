import { Link } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { useDataVersion } from '../../data/DataVersionContext'
import { DatasetStatePanels, useMarketBundle } from '../market/useMarketBundle'
import { safeExternalUrl } from '../../lib/calendar'
import { FavoriteButton, useFavorites } from './FavoritesContext'

export function FavoritesPage() {
  const state = useFavorites(), { lang, t } = useLanguage(), { config } = useDataVersion()
  const text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]
  usePageTitle(text('Saved items', '我的收藏', "Favoris"))
  const resources = useMarketBundle(config.pathwaysBundlePath), opportunities = useMarketBundle(config.opportunitiesBundlePath ?? config.pathwaysBundlePath)
  return <><h1>{text('Saved items', '我的收藏', "Favoris")}</h1>
    <section className="panel">
      <h2><Link to="/jobs?saved=1">{t('my.savedJobs')}</Link></h2>
      <p className="note">{t('jobs.savedLocal')}</p>
    </section>
    {!state?.configured ? <p>{text('Cloud saving is not connected in this preview.', '此预览版尚未接通云端保存。', "La sauvegarde en ligne est indisponible dans cet aperçu.")}</p> : !state.userId ? <Link to="/account">{text('Sign in to view your saved items.', '登录后查看本人的收藏。', "Connectez-vous pour consulter vos favoris.")}</Link> : <>
      {state.phase.kind === 'loading' && <p role="status">{text('Loading…', '加载中……', "Chargement…")}</p>}
      {state.phase.kind === 'error' && <p role="alert">{state.phase.message} <button onClick={state.reload}>{text('Retry', '重试', "Réessayer")}</button></p>}
      {state.error && <p role="alert">{state.error}</p>}
      <DatasetStatePanels phase={resources.phase} onRetry={resources.reload} /><DatasetStatePanels phase={opportunities.phase} onRetry={opportunities.reload} />
      {state.phase.kind === 'ready' && state.phase.items.length === 0 && <p>{text('No saved items yet.', '暂无收藏。', "Aucun favori enregistré.")}</p>}
      {state.phase.kind === 'ready' && state.phase.items.map(item => {
        const resource = resources.phase.phase === 'ok' ? resources.phase.bundle.resources.find(r => r.resource_id === item.target_id) : null
        const opportunity = opportunities.phase.phase === 'ok' ? opportunities.phase.bundle.opportunities.find(o => o.opportunity_id === item.target_id && o.review_status === 'approved') : null
        const target = item.target_type === 'resource' ? resource : opportunity
        const loaded = item.target_type === 'resource' ? resources.phase.phase === 'ok' : opportunities.phase.phase === 'ok'
        const url = target ? safeExternalUrl(target.source_url) : null
        return <article className="panel" key={`${item.target_type}:${item.target_id}`}><h2>{target?.title ?? (loaded ? text('Source unavailable', '来源已不可用', "Source indisponible") : text('Loading source…', '正在加载来源……', "Chargement de la source…"))}</h2>
          <p>{text('Saved', '收藏于', "Enregistré le")}: {item.created_at}</p>
          {loaded && !target && <p>{text('The source was removed or is not approved. Your saved record is retained until you remove it.', '来源已移除或未获批准；收藏记录会保留，直到你主动移除。', "La source est absente ou non approuvée. Le favori est conservé jusqu’à son retrait.")}</p>}
          {url && <p><a href={url} target="_blank" rel="noreferrer">{text('Original source', '原始来源', "Source originale")}</a></p>}
          <FavoriteButton type={item.target_type} id={item.target_id} />
        </article>
      })}
    </>}
  </>
}

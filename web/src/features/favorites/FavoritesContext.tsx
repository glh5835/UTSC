import { createContext, useContext, useState, type ReactNode } from 'react'
import { SaveStar } from '../../components/SaveStar'
import { useDataVersion } from '../../data/DataVersionContext'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'
import type { FavoriteType, FavoritesPhase } from './controller'

export interface FavoritesContextValue {
  phase: FavoritesPhase
  userId: string | null
  configured: boolean
  busy: string | null
  error: string
  toggle: (type: FavoriteType, id: string, saved: boolean) => Promise<void>
  reload: () => void
}
export const FavoritesContext = createContext<FavoritesContextValue | null>(null)
export const useFavorites = () => useContext(FavoritesContext)
const PreviewStars = createContext<{ ids: Set<string>; toggle: (key: string) => void } | null>(null)

/** The public demo keeps only selected sample IDs in memory. It has no account gateway. */
export function DemoStars({ children }: { children: ReactNode }) {
  const { config } = useDataVersion()
  const [ids, setIds] = useState(new Set<string>())
  if (config.mode !== 'demo') return children
  function toggle(key: string) {
    setIds(current => {
      const next = new Set(current)
      if (current.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }
  return <PreviewStars.Provider value={{ ids, toggle }}>{children}</PreviewStars.Provider>
}

export function FavoriteButton({ type, id }: { type: FavoriteType; id: string }) {
  const state = useFavorites(), { t, lang } = useLanguage()
  const demo = useContext(PreviewStars)
  const [initiated, setInitiated] = useState(false)
  if (!state && demo) {
    const key = type + ':' + id
    const saved = demo.ids.has(key)
    return <button type="button" className="favorite-action" aria-pressed={saved}
      onClick={() => { setInitiated(true); demo.toggle(key) }}>
      <SaveStar saved={saved} initiated={initiated} />
      {saved ? { zh: '已收藏 · 刷新后清除', en: 'Saved until refresh', fr: 'Favori jusqu’à actualisation' }[lang]
        : { zh: '临时收藏', en: 'Save until refresh', fr: 'Favori temporaire' }[lang]}
    </button>
  }
  if (!state?.configured) return <span className="note">{t('fav.preview')}</span>
  if (!state.userId) return <Link to="/account">{t('fav.signIn')}</Link>
  const saved = state.phase.kind === 'ready' && state.phase.items.some(item => item.target_type === type && item.target_id === id)
  return <button type="button" className="favorite-action" disabled={state.phase.kind !== 'ready' || state.busy !== null} aria-pressed={saved}
    onClick={() => { setInitiated(true); void state.toggle(type, id, saved) }}>
    <SaveStar saved={saved} initiated={initiated} />{t(saved ? 'fav.remove' : 'fav.save')}
  </button>
}

export function FavoriteFeedback() {
  const { t } = useLanguage()
  const state = useFavorites()
  return state?.error ? <p role="alert" className="banner banner-warn">{t('fav.failed')}</p> : null
}

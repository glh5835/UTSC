import { useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'

export type OutlookRating = 1 | 2 | 3 | 4 | 5
type Text = Record<'zh' | 'en' | 'fr', string>

/** Job Bank's five ratings. Each one compares an occupation with the average of all occupations in the same region. */
export const outlookLevels: { rating: OutlookRating; name: Text; meaning: Text }[] = [
  { rating: 1, name: { zh: '非常有限', en: 'Very limited', fr: 'Très limitées' }, meaning: {
    zh: '明显低于平均。求职最难，没有经验的人更难。',
    en: 'Well below average. The hardest to get into, above all without experience.',
    fr: 'Nettement sous la moyenne. L’accès est le plus difficile, surtout sans expérience.' } },
  { rating: 2, name: { zh: '有限', en: 'Limited', fr: 'Limitées' }, meaning: {
    zh: '低于平均。求职偏难，没有经验的人更明显。',
    en: 'Below average. Harder to get into, more so without experience.',
    fr: 'Sous la moyenne. L’accès est plus difficile, surtout sans expérience.' } },
  { rating: 3, name: { zh: '一般', en: 'Moderate', fr: 'Modérées' }, meaning: {
    zh: '和平均差不多，人手和岗位大致平衡。',
    en: 'About average. Workers and openings are roughly in balance.',
    fr: 'Près de la moyenne. Travailleurs et postes sont à peu près en équilibre.' } },
  { rating: 4, name: { zh: '良好', en: 'Good', fr: 'Bonnes' }, meaning: {
    zh: '好于平均，对求职者有利。',
    en: 'Above average. Favourable to job seekers.',
    fr: 'Au-dessus de la moyenne. Favorables aux candidats.' } },
  { rating: 5, name: { zh: '非常良好', en: 'Very good', fr: 'Très bonnes' }, meaning: {
    zh: '明显好于平均，对求职者很有利。',
    en: 'Well above average. Very favourable to job seekers.',
    fr: 'Nettement au-dessus de la moyenne. Très favorables aux candidats.' } },
]

export const outlookMethodUrl = 'https://www.jobbank.gc.ca/trend-analysis/search-job-outlooks/frequently-asked-questions'

export function outlookLevel(rating?: number | null) {
  return outlookLevels.find(level => level.rating === rating)
}

/** Five short bars. The rating is always written beside them, so they are decoration. */
export function OutlookBars({ rating }: { rating: number }) {
  return <span className="ot-bars" aria-hidden="true">
    {outlookLevels.map(level => <i key={level.rating} className={level.rating <= rating ? 'on' : undefined} />)}
  </span>
}

const wide = () => typeof window === 'undefined' || !window.matchMedia || window.matchMedia('(min-width: 721px)').matches

/** What the ratings mean. Open from the start where there is room for it. */
export function OutlookGuide() {
  const { lang } = useLanguage()
  const [open, setOpen] = useState(wide)
  const label = (zh: string, en: string, fr: string) => ({ zh, en, fr })[lang]
  return <details className="ot-card ot-guide" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{label('“有限”“一般”是什么意思？', 'What do “Limited” and “Moderate” mean?', 'Que veulent dire « Limitées » et « Modérées » ?')}</summary>
    <p>{label(
      'Job Bank 把每个职业未来三年的就业前景，和多伦多地区所有职业的平均水平相比，分成 5 级。“有限”不等于没有岗位，是指可能人多岗位少。',
      'Job Bank compares each occupation’s three-year outlook with the average of all occupations in the Toronto region, on five levels. “Limited” does not mean no openings. It means there may be more workers than openings.',
      'Le Guichet-Emplois compare les perspectives sur trois ans de chaque profession à la moyenne de toutes les professions de la région de Toronto, sur cinq niveaux. « Limitées » ne veut pas dire aucun poste, mais peut-être plus de travailleurs que de postes.')}</p>
    <ul>
      {outlookLevels.map(level => <li key={level.rating}>
        <OutlookBars rating={level.rating} />
        <strong>{level.rating}/5 · {level.name[lang]}</strong>
        <span>{level.meaning[lang]}</span>
      </li>)}
    </ul>
    <p className="ot-small">{label(
      '评级看三方面：岗位增长、离开这个职业的人数，和有经验的求职者人数。',
      'The rating weighs job growth, how many people leave the occupation, and how many experienced people are looking for work in it.',
      'L’évaluation tient compte de la croissance de l’emploi, des départs et du nombre de personnes expérimentées en recherche d’emploi.')}{' '}
      <a href={outlookMethodUrl}>{label('Job Bank 的说明（英文）', 'How Job Bank rates outlooks', 'Méthode du Guichet-Emplois (en anglais)')}</a></p>
  </details>
}

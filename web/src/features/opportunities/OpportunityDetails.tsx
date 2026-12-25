import { displayDate } from '../../i18n/displayDate'
import { ACTIVITY_TYPE_LABELS, TOPIC_LABELS, labelFor } from '../../data/labels'
import type { Opportunity } from '../../data/types'
import type { Lang } from '../../i18n/lang'

type Props = {
  item: Pick<Opportunity, 'activity_type_ids' | 'topic_ids' | 'skill_ids' | 'timezone' | 'verified_at'>
  lang: Lang
  skillNames: ReadonlyMap<string, string>
  reviewLabel?: string
  showHeading?: boolean
}

export function OpportunityDetails({ item, lang, skillNames, reviewLabel, showHeading = true }: Props) {
  const text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]
  const types = item.activity_type_ids.map(id => labelFor(ACTIVITY_TYPE_LABELS, id, lang))
  const topics = item.topic_ids.map(id => labelFor(TOPIC_LABELS, id, lang))
  const skills = item.skill_ids.map(id => skillNames.get(id)?.trim()).filter(Boolean)
  const separator = text(': ', '：', ' : ')

  return <section>
    {showHeading && <h3>{text('Activity details and source', '活动详情与来源', 'Détails de l’activité et source')}</h3>}
    {types.length > 0 && <p>{text('Activity type', '活动类型', 'Type d’activité')}{separator}{types.join(' · ')}</p>}
    {topics.length > 0 && <p>{text('Topic', '活动主题', 'Thème')}{separator}{topics.join(' · ')}</p>}
    {skills.length > 0 && <p>{text('Related skills', '相关技能', 'Compétences associées')}{separator}{skills.join(' · ')}</p>}
    {item.timezone && <p>{text('Source time zone', '来源时区', 'Fuseau horaire de la source')}{separator}{item.timezone}</p>}
    <p className="note">{text('Last verified', '最后核实', 'Dernière vérification')}{separator}<time dateTime={item.verified_at}>{displayDate(item.verified_at, lang)}</time></p>
    {reviewLabel && <p className="note">{text('Review source', '审核来源', 'Origine de la validation')}{separator}{reviewLabel}</p>}
  </section>
}

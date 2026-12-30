import type { BilingualLabel } from '../../data/labels'
import type { TYPE_GROUPS } from './criteria'

// The activity filters combine workshops and talks under one shared label.
export const TYPE_LABELS: Record<(typeof TYPE_GROUPS)[number], Required<BilingualLabel>> = {
  competition: { en: 'Competitions', zh: '比赛', fr: 'Concours' },
  talk: { en: 'Talks & workshops', zh: '讲座与工作坊', fr: 'Conférences et ateliers' },
  networking: { en: 'Careers & networking', zh: '求职与人脉', fr: 'Carrières et réseautage' },
  social: { en: 'Campus life', zh: '校园生活', fr: 'Vie sur le campus' },
  recruitment: { en: 'Recruitment & applications', zh: '招募与申请', fr: 'Recrutement et candidatures' },
  volunteering: { en: 'Volunteering', zh: '志愿服务', fr: 'Bénévolat' },
  research: { en: 'Research & labs', zh: '科研与实验室', fr: 'Recherche et laboratoires' },
  other: { en: 'Advising & info sessions', zh: '咨询与说明会', fr: 'Conseils et séances d’information' },
}

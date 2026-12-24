import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { OpportunityDetails } from '../src/features/opportunities/OpportunityDetails'

const item = {
  activity_type_ids: ['workshop'], topic_ids: ['data_ai'], skill_ids: ['git', 'unknown_id'],
  timezone: 'America/Toronto', verified_at: '2026-12-23',
  classification_reasons: ['opportunity_draft_rules_v4'],
}
const skillNames = new Map([['git', 'Git']])

for (const [lang, title, type, topic, skills] of [
  ['zh', '活动详情与来源', '工作坊', '数据与 AI', '相关技能'],
  ['en', 'Activity details and source', 'Workshop', 'Data & AI', 'Related skills'],
  ['fr', 'Détails de l’activité et source', 'Atelier', 'Données et IA', 'Compétences associées'],
] as const) {
  it(`shows only available activity details in ${lang}`, () => {
    for (const types of [true, false]) for (const topics of [true, false]) {
      const activity = {
        ...item, activity_type_ids: types ? item.activity_type_ids : [],
        topic_ids: topics ? item.topic_ids : [], skill_ids: types ? item.skill_ids : ['unknown_id'],
      }
      const html = renderToStaticMarkup(createElement(OpportunityDetails, { item: activity, lang, skillNames }))
      const content = html.replace(/<[^>]*>/g, ' ').replaceAll('&amp;', '&')
      expect(content).toContain(title)
      expect(content.includes(type)).toBe(types)
      expect(content.includes(topic)).toBe(topics)
      expect(content.includes(skills)).toBe(types)
      expect(content.includes('Git')).toBe(types)
      expect(content).toContain('America/Toronto')
      expect(html).toContain('dateTime="2026-12-23"')
      expect(content).toContain({ zh: '2026年12月23日', en: 'Dec 23, 2026', fr: '23 déc. 2026' }[lang])
      expect(content).not.toMatch(/opportunity_draft_rules|unknown_id|\s\/\s/)
    }
  })
}

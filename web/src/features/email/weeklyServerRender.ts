import { createBundleValidator, checkCrossRecords, type SchemaSet } from '../../data/validation'
import type { UtscBundle } from '../../data/types'
import { completedWeeklyIssue, weeklyDocument } from './weeklyIssue'
import { renderWeeklyHtml, renderWeeklyText } from './weeklyTemplate'
import type { PrepareIssue } from '../../../../supabase/functions/_shared/weekly-runtime'

/** This same source is bundled for Edge; no copied statistics or template. */
export const prepareWeeklyIssue:PrepareIssue = (bundle, schemas, now) => {
  try {
    const set:SchemaSet = new Map()
    for (const value of Object.values(schemas)) {
      if (!value || typeof value !== 'object' || !('$id' in value) || typeof value.$id !== 'string' || set.has(value.$id)) return null
      set.set(value.$id, value)
    }
    const validator=createBundleValidator(set)
    if(!validator(bundle))return null
    const b=bundle as UtscBundle
    if(checkCrossRecords(b).length)return null
    const issue=completedWeeklyIssue(b,false,now)
    if(!issue)return null
    return {from:issue.from,to:issue.to,render(lang,unsubscribeUrl,config){
      const doc=weeklyDocument(issue,lang,config.siteOrigin,false,{mode:'send',approvedSiteOrigin:config.siteOrigin,
        approvedUnsubscribeOrigin:config.supabaseOrigin,unsubscribeUrl,senderIdentity:config.senderIdentity,contactAddress:config.contactAddress})
      return {subject:doc.title+' | '+doc.period,html:renderWeeklyHtml(doc),text:renderWeeklyText(doc)}
    }}
  } catch { return null }
}

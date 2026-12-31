import { getSupabase } from '../../lib/supabase'
import { createPlannerState, parsePlannerState, type PlannerState } from './model'
import { HISTORY_LIMIT, parseVersion } from './planHistoryModel'
import { parseCloudPlan, PRIMARY, type CloudPlan } from './planSync'

export class PlanConflict extends Error {}
export class PrimaryPlanUnavailable extends Error {}
export interface AccountSchedules {
  rows: CloudPlan[]
  optionsAvailable: boolean
  primaryHistoryAvailable: boolean
  optionHistoryAvailable: boolean
}
const db = () => getSupabase()!
const fields = 'id,user_id,name,plan,revision,source_key'
const options = 'course_plan_options'

// The website can be updated before either additive migration. Only a missing
// relation is a compatibility case. A permission or network error must surface.
function available(error: { code: string } | null) {
  if (!error) return true
  if (error.code === 'PGRST205' || error.code === '42P01') return false
  throw error
}

export async function fetchPlans(owner: string): Promise<AccountSchedules> {
  const [main, extra, history, optionHistory] = await Promise.all([
    db().from('course_plans').select('plan, revision').eq('user_id', owner).maybeSingle(),
    db().from(options).select(fields).eq('user_id', owner).order('saved_at').order('id'),
    // Request the revision only. A HEAD response could omit the error code.
    db().from('course_plan_history').select('revision').eq('user_id', owner).limit(1),
    db().from('course_plan_option_history').select('revision').eq('user_id', owner).limit(1),
  ])
  const optionsAvailable = available(extra.error)
  const primaryHistoryAvailable = available(history.error)
  const optionHistoryAvailable = available(optionHistory.error)
  if (!available(main.error)) throw new PrimaryPlanUnavailable()
  const plan = main.data ? parsePlannerState(main.data.plan) : createPlannerState()
  if (!plan) throw new Error('Unreadable primary plan')
  const primary: CloudPlan = { id: PRIMARY, name: '', plan, revision: main.data?.revision ?? 0, sourceKey: null }
  const rows = extra.error ? [primary] : [primary, ...extra.data.map(row => parseCloudPlan(row, owner))]
  return { rows, optionsAvailable, primaryHistoryAvailable, optionHistoryAvailable }
}

export async function appendOptions(owner: string, rows: {name:string;plan:PlannerState;source_key:string | null}[]) {
  const {data,error} = await db().rpc('import_course_plan_options', {p_user_id: owner, p_options: rows}).select(fields)
  if (error) throw error
  if (!Array.isArray(data)) throw new Error('Unexpected import response')
  return data.map(row => parseCloudPlan(row, owner))
}

export async function updatePlan(owner: string, item: CloudPlan, patch: {plan:PlannerState} | {name:string}) {
  if (item.id === PRIMARY) {
    if (!('plan' in patch)) throw new Error('Primary plan is protected')
    const write = item.revision === 0
      ? db().from('course_plans').insert({user_id:owner, plan:patch.plan})
      : db().from('course_plans').update({plan:patch.plan, revision:item.revision+1})
        .eq('user_id', owner).eq('revision', item.revision)
    const {data,error} = await write.select('revision').maybeSingle()
    if (error?.code === '23505') throw new PlanConflict()
    if (error) throw error
    if (!data) throw new PlanConflict()
    return {...item, plan:patch.plan, revision:data.revision}
  }
  const {data,error} = await db().from(options).update({...patch,revision:item.revision+1})
    .eq('user_id',owner).eq('id',item.id).eq('revision',item.revision).select(fields).maybeSingle()
  if (error) throw error
  if (!data) throw new PlanConflict()
  return parseCloudPlan(data,owner)
}

export async function removeOption(owner:string, item:CloudPlan) {
  if (item.id === PRIMARY) throw new Error('Primary plan is protected')
  const {data,error} = await db().from(options).delete().eq('user_id',owner).eq('id',item.id)
    .eq('revision',item.revision).select('id').maybeSingle()
  if (error) throw error
  if (!data) throw new PlanConflict()
}

export async function fetchVersions(owner:string, item:CloudPlan) {
  const isMain = item.id === PRIMARY
  let request = db().from(isMain ? 'course_plan_history' : 'course_plan_option_history')
    .select('revision,plan,saved_at').eq('user_id',owner)
  if (!isMain) request = request.eq('option_id',item.id)
  const {data,error} = await request.order('revision',{ascending:false}).limit(HISTORY_LIMIT)
  if (error) throw error
  return data.map(row => {
    if (row.revision >= item.revision) throw new PlanConflict()
    const version = parseVersion({...row, savedAt: row.saved_at})
    if (!version) throw new Error('Invalid version')
    return version
  })
}

export async function restorePlan(owner:string, item:CloudPlan, revision:number):Promise<CloudPlan> {
  const isMain = item.id === PRIMARY
  const {data,error} = await db().rpc(isMain ? 'restore_course_plan' : 'restore_course_plan_option', {
    p_user_id:owner, p_source_revision:revision, p_expected_revision:item.revision,
    ...(!isMain && {p_option_id:item.id}),
  }).maybeSingle<Record<string, unknown>>()
  if (error) throw error
  if (!data) throw new PlanConflict()
  const plan = parsePlannerState(data.plan)
  if (!plan || data.revision !== item.revision+1) throw new Error('Invalid revision')
  return isMain ? {...item,plan,revision:data.revision} : parseCloudPlan(data,owner)
}

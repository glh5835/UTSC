import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPlannerState } from '../src/features/planner/model'
import { PRIMARY } from '../src/features/planner/planSync'
import { fetchPlans, PlanConflict, PrimaryPlanUnavailable, updatePlan } from '../src/features/planner/cloudPlanStore'

const from = vi.hoisted(() => vi.fn())
vi.mock('../src/lib/supabase', () => ({ getSupabase: () => ({ from }) }))

const owner = 'current-student'
const plan = { ...createPlannerState(), terms: { '1-fall': ['CSCA08H3'] } }
const main = { plan, revision: 7 }
const extra = { ...main, user_id: owner, id: 'extra', name: 'Alternative', source_key: null }
const missing = { code: 'PGRST205' }
type Response = { data: unknown; error: { code: string } | null }
const responses: Record<string, Response> = {}
const filters = vi.fn()
const update = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  responses.course_plans = { data: main, error: null }
  responses.course_plan_options = { data: [extra], error: null }
  responses.course_plan_history = { data: [], error: null }
  responses.course_plan_option_history = { data: [], error: null }
  from.mockImplementation((table: string) => {
    const query = {
      select: () => query,
      update: (patch: unknown) => { update(table, patch); return query },
      eq: (key: string, value: unknown) => { filters(table, key, value); return query },
      order: () => query,
      limit: () => query,
      maybeSingle: () => query,
      then: (resolve: (result: Response) => void) => resolve(responses[table]),
    }
    return query
  })
})

describe('independent website and planner migrations', () => {
  it('keeps the saved primary revision and conditional updates on the original schema', async () => {
    for (const table of ['course_plan_options', 'course_plan_history', 'course_plan_option_history']) {
      responses[table] = { data: null, error: missing }
    }
    const result = await fetchPlans(owner)
    expect(result).toMatchObject({ optionsAvailable: false, primaryHistoryAvailable: false, optionHistoryAvailable: false })
    expect(result.rows).toHaveLength(1)
    expect(result.rows[0]).toMatchObject({ id: PRIMARY, ...main })
    expect(update).not.toHaveBeenCalled()
    const edited = { ...plan, showSkills: true }
    responses.course_plans.data = { revision: 8 }
    await expect(updatePlan(owner, result.rows[0], { plan: edited })).resolves.toMatchObject({ revision: 8, plan: edited })
    expect(update).toHaveBeenCalledWith('course_plans', { plan: edited, revision: 8 })
    expect(filters).toHaveBeenCalledWith('course_plans', 'revision', 7)
    expect(filters).toHaveBeenCalledWith('course_plans', 'user_id', owner)
    responses.course_plans.data = null
    await expect(updatePlan(owner, result.rows[0], { plan: edited })).rejects.toBeInstanceOf(PlanConflict)
  })

  it('keeps primary history available between migrations', async () => {
    responses.course_plan_options = { data: null, error: { code: '42P01' } }
    responses.course_plan_option_history = { data: null, error: missing }
    expect(await fetchPlans(owner)).toMatchObject({ optionsAvailable: false, primaryHistoryAvailable: true })
  })

  it('distinguishes empty history from missing history and scopes every query by account', async () => {
    const result = await fetchPlans(owner)
    expect(result).toMatchObject({ optionsAvailable: true, primaryHistoryAvailable: true, optionHistoryAvailable: true })
    expect(result.rows.map(row => row.id)).toEqual([PRIMARY, extra.id])
    for (const table of Object.keys(responses)) expect(filters).toHaveBeenCalledWith(table, 'user_id', owner)
    responses.course_plan_history = { data: null, error: missing }
    expect(await fetchPlans(owner)).toMatchObject({ primaryHistoryAvailable: false, optionHistoryAvailable: true })
  })

  it('only treats an explicitly missing main table as temporary mode', async () => {
    responses.course_plans = { error: missing, data: null }
    await expect(fetchPlans(owner)).rejects.toBeInstanceOf(PrimaryPlanUnavailable)
    responses.course_plans = { data: null, error: null }
    expect((await fetchPlans(owner)).rows[0].revision).toBe(0)
    responses.course_plans = { data: { plan: {}, revision: 1 }, error: null }
    await expect(fetchPlans(owner)).rejects.toThrow('Unreadable primary plan')
  })

  it.each(['course_plans', 'course_plan_options', 'course_plan_history', 'course_plan_option_history'])(
    'does not mask permission or transport errors in %s', async table => {
      for (const code of ['42501', '']) {
        const error = { code }
        responses[table] = { data: null, error }
        await expect(fetchPlans(owner)).rejects.toBe(error)
      }
    },
  )
})

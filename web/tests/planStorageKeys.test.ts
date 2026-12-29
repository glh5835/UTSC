import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { applyProgram, createPlannerState, parsePlannerState } from '../src/features/planner/model'
import { SAMPLE_PROGRAMS } from '../src/features/planner/sampleData'

it('stores only plan fields that the database accepts', () => {
  const folder = new URL('../../supabase/migrations/', import.meta.url)
  const latest = readdirSync(folder).sort().map(name => readFileSync(new URL(name, folder), 'utf8'))
    .filter(sql => sql.includes('function public.check_and_archive_course_plan_option()')).at(-1)!
  const allowed = /\(p - array\[([^\]]+)\]\)/.exec(latest)![1].split(',').map(key => key.trim().replaceAll("'", ''))
  const plan = parsePlannerState(applyProgram(createPlannerState(), 'cs-specialist', SAMPLE_PROGRAMS['cs-specialist']))!
  Object.assign(plan, { creditTarget: 25 })
  expect(plan.prefilled?.length).toBeGreaterThan(0)
  for (const key of Object.keys(plan)) expect(allowed).toContain(key)
})

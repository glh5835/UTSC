import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGuestSession } from '../src/features/planner/guestSession'
import { decodeBackup, encodeBackup, guestKey } from '../src/features/planner/guestPlanStorage'
import { createPlannerState, placeCourse, type PlannerState } from '../src/features/planner/model'

const key = guestKey('demo')
const open = () => createGuestSession(key)
const finish = () => new Promise<void>(resolve => setTimeout(resolve, 0))
const original: PlannerState = {
  ...createPlannerState(), program: 'cs-minor', startYear: 2027, years: 5, showSkills: true,
  completed: ['CSCA08H3'], terms: { '1-winter': ['CSCA48H3'], '2-fall': ['CSCB07H3'] },
}
const alternate = placeCourse(original, 'CSCB07', '3-winter')

describe('guest plan options', () => {
  const data = new Map<string, string>()
  beforeEach(() => {
    data.clear()
    vi.stubGlobal('navigator', {})
    vi.stubGlobal('window', { localStorage: {
      getItem: (name: string) => data.get(name) ?? null,
      setItem: (name: string, value: string) => data.set(name, value),
      removeItem: (name: string) => data.delete(name),
    } })
  })
  afterEach(() => vi.unstubAllGlobals())

  async function pair() {
    const a = open()
    a.change(original)
    await finish()
    const first = a.getSnapshot().activeId
    a.createPlan('Winter route', true)
    await finish()
    const second = a.getSnapshot().activeId
    expect(second).not.toBe(first)
    return { a, first, second }
  }

  it('keeps an existing single draft and its previous version when another option is added', async () => {
    const savedAt = '2026-12-24T13:00:00.000Z'
    const raw = JSON.stringify({
      version: 1, autoSave: true, revision: 4, savedAt, plan: original,
      history: [{ revision: 3, savedAt: '2026-12-23T13:00:00.000Z', plan: alternate }],
    })
    data.set(key, raw)
    const a = open()
    const first = a.getSnapshot().activeId
    expect(a.getSnapshot().plans).toHaveLength(1)
    expect(data.get(key)).toEqual(raw)
    a.createPlan('New plan', false)
    await finish()
    const b = open()
    b.switchPlan(first)
    await finish()
    expect(b.getSnapshot().plan).toEqual(original)
    expect(b.getSnapshot().history.map(v => v.plan)).toEqual([alternate])
    expect(await b.restoreVersion(b.getSnapshot().history[0])).toBe(true)
    expect(open().getSnapshot().plan).toEqual(alternate)
  })

  it('copies the plan, remembers the active option and keeps edits independent in both directions', async () => {
    const { a, first, second } = await pair()
    expect(a.getSnapshot().plan).toEqual(original)
    a.change(alternate)
    await finish()
    const b = open()
    expect(b.getSnapshot()).toMatchObject({ activeId: second, plan: alternate })
    b.switchPlan(first)
    await finish()
    expect(b.getSnapshot().plan).toEqual(original)
    const extended = placeCourse(original, 'MATB41', '5-summer')
    b.change(extended)
    await finish()
    b.switchPlan(second)
    await finish()
    const saved = open().getSnapshot()
    expect(saved.activeId).toBe(second)
    expect(saved.plan).toEqual(alternate)
    expect(saved.plans.find(p => p.id === first)?.plan).toEqual(extended)
    expect(saved.plans.find(p => p.id === second)?.plan).toEqual(alternate)
  })

  it('starts a blank option with the same academic period, completed courses and skill preference', async () => {
    const a = open()
    a.change(original)
    await finish()
    a.createPlan('Blank', false)
    await finish()
    expect(open().getSnapshot().plan).toEqual({ ...original, program: 'custom', terms: {} })
  })

  it('imports and restores only the active plan and rejects a snapshot from a different plan', async () => {
    const { a, first, second } = await pair()
    const imported = decodeBackup(encodeBackup(alternate))!
    a.importBackup(imported)
    await finish()
    const version = a.getSnapshot().history[0]
    expect(version.plan).toEqual(original)
    a.switchPlan(first)
    await finish()
    expect(a.getSnapshot().history).toEqual([])
    expect(await a.restoreVersion(version)).toBe(false)
    const changed = placeCourse(original, 'STAB52', '2-summer')
    a.change(changed)
    await finish()
    a.switchPlan(second)
    await finish()
    expect(a.getSnapshot().plan).toEqual(alternate)
    expect(await a.restoreVersion(a.getSnapshot().history[0])).toBe(true)
    const b = open()
    expect(b.getSnapshot()).toMatchObject({ activeId: second, plan: original })
    expect(b.getSnapshot().history[0].plan).toEqual(alternate)
    b.switchPlan(first)
    await finish()
    expect(b.getSnapshot().plan).toEqual(changed)
    expect(b.getSnapshot().history[0].plan).toEqual(original)
  })

  it('trims names, rejects blank, duplicate and overlong names, and caps the collection at six', async () => {
    const { a, first, second } = await pair()
    a.renamePlan('  Summer route  ')
    await finish()
    a.switchPlan(first)
    await finish()
    const valid = 'A'.repeat(32)
    a.renamePlan(valid)
    await finish()
    for (const invalid of ['   ', ' SUMMER ROUTE ', 'X'.repeat(33)]) {
      a.renamePlan(invalid)
      await finish()
      a.createPlan(invalid, true)
      await finish()
    }
    const initial = a.getSnapshot()
    expect(initial.plans).toHaveLength(2)
    expect(initial.activeId).toBe(first)
    expect(initial.plans.find(p => p.id === first)?.name).toBe(valid)
    expect(initial.plans.find(p => p.id === second)?.name).toBe('Summer route')
    for (let i = 3; i <= 6; i++) {
      a.createPlan('Route ' + i, true)
      await finish()
    }
    const before = a.getSnapshot()
    expect(new Set(before.plans.map(p => p.id)).size).toBe(6)
    a.createPlan('Seventh', false)
    await finish()
    expect(open().getSnapshot()).toMatchObject({ activeId: before.activeId, plans: before.plans })
  })

  it('removes only the selected option, ignores unknown ids and refuses to delete the last plan', async () => {
    const { a, first, second } = await pair()
    a.change(alternate)
    await finish()
    a.deletePlan()
    await finish()
    a.switchPlan(second)
    await finish()
    a.deletePlan()
    await finish()
    const saved = open().getSnapshot()
    expect(saved.plans).toHaveLength(1)
    expect(saved).toMatchObject({ activeId: first, plan: original, history: [] })
    expect(data.get(key)).not.toContain('Winter route')
  })

  it('does not let a stale tab replace options saved by another tab', async () => {
    const { a, second } = await pair()
    const stale = open()
    a.renamePlan('Saved elsewhere')
    await finish()
    const raw = data.get(key)
    stale.change(alternate)
    await finish()
    expect(stale.getSnapshot().status).toBe('conflict')
    expect(data.get(key)).toBe(raw)
    stale.reload()
    expect(stale.getSnapshot().plans.find(p => p.id === second)).toMatchObject({
      name: 'Saved elsewhere', plan: original,
    })
  })

  it('keeps temporary option changes out of retained storage and hides the collection on reopen', async () => {
    const { a } = await pair()
    a.disable(false)
    await finish()
    const previous = data.get(key)
    a.createPlan('Temporary option', true)
    await finish()
    a.change(alternate)
    await finish()
    expect(a.getSnapshot().plans).toHaveLength(3)
    expect(data.get(key)).toBe(previous)
    const b = open()
    expect(b.getSnapshot().plans).toHaveLength(1)
    expect(b.getSnapshot().plan.terms).toEqual({})
    b.reload()
    expect(b.getSnapshot().plans).toHaveLength(2)
    expect(b.getSnapshot().plan).toEqual(original)
  })

  it.each(['clear', 'disable and delete'])('erases every saved option and its history on %s', async action => {
    const { a } = await pair()
    a.change(alternate)
    await finish()
    expect(a.getSnapshot().history.length).toBeGreaterThan(0)
    if (action === 'clear') a.clear()
    else a.disable(true)
    await finish()
    const fresh = open().getSnapshot()
    expect(fresh.plans).toHaveLength(1)
    expect(fresh.plan.terms).toEqual({})
    expect(fresh.history).toEqual([])
    expect([...data.values()].join('')).not.toMatch(/Winter route|CSCB07H3|CSCA08H3/)
    if (action === 'clear') expect(a.getSnapshot().plans).toHaveLength(1)
    else expect(a.getSnapshot().plan).toEqual(alternate)
  })
})

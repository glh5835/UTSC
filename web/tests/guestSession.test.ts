import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGuestSession } from '../src/features/planner/guestSession'
import { readGuestDraft, storeGuestDraft } from '../src/features/planner/draft'
import { guestKey, readGuest, decodeBackup, encodeBackup } from '../src/features/planner/guestPlanStorage'
import { createPlannerState, placeCourse } from '../src/features/planner/model'

const key = guestKey('demo')
const plan = placeCourse(createPlannerState(), 'CSCB20', '2-fall')
const next = placeCourse(plan, 'CSCC43', '3-winter')
const open = () => createGuestSession(key)
const finish = async () => { await new Promise(resolve => setTimeout(resolve, 0)) }

describe('guest autosave session', () => {
  const data = new Map<string, string>()
  let blocked = false
  beforeEach(() => {
    data.clear()
    blocked = false
    vi.stubGlobal('navigator', {})
    vi.stubGlobal('window', { localStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (blocked) throw new Error('quota')
        data.set(k, v)
      },
    } })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('recovers a tab-only plan without reviving a cleared plan or overwriting a newer browser copy', async () => {
    const tab = new Map<string, string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => tab.get(k) ?? null,
      setItem: (k: string, v: string) => tab.set(k, v),
      removeItem: (k: string) => tab.delete(k),
    })
    storeGuestDraft(plan)
    const session = open()
    expect(session.getSnapshot().plan).toEqual(plan)
    expect(data.size).toBe(0)
    session.change(next)
    await finish()
    expect(readGuestDraft()).toBeNull()
    storeGuestDraft(plan)
    expect(open().getSnapshot().plan).toEqual(next)
    session.clear()
    await finish()
    expect(open().getSnapshot().plan.terms).toEqual({})
  })

  it('restores the last edit after a burst, without writing on open or on remount', async () => {
    const a = open()
    a.sync()
    expect(data.size).toBe(0)
    a.change(plan)
    a.change(next)
    const last = { ...next, showSkills: true }
    a.change(last)
    await finish()
    expect(a.getSnapshot()).toMatchObject({ plan: last, status: 'saved', firstSave: true })
    a.dismiss()
    const before = data.get(key)
    const b = open()
    b.sync()
    expect(b.getSnapshot()).toMatchObject({ plan: last, status: 'saved', restored: true })
    expect(data.get(key)).toBe(before)
  })

  it('keeps the old backup separate from temporary changes and only restores it on request', async () => {
    const a = open()
    a.change(plan)
    await finish()
    a.disable(false)
    await finish()
    a.change(next)
    expect(a.getSnapshot().plan).toEqual(next)
    const b = open()
    expect(b.getSnapshot()).toMatchObject({ status: 'disabled', hasStored: true, plan: { terms: {} } })
    b.reload()
    expect(b.getSnapshot()).toMatchObject({ status: 'disabled', plan })
    b.disable(true)
    await finish()
    expect(data.get(key)).not.toContain('CSCB20')
    expect(b.getSnapshot().plan).toEqual(plan)
    b.enable()
    await finish()
    expect(open().getSnapshot().plan).toEqual(plan)
  })

  it('stops on a storage event and on a stale write even before the event arrives', async () => {
    const a = open()
    a.change(plan)
    await finish()
    const b = open(), c = open()
    a.change(next)
    await finish()
    b.sync()
    expect(b.getSnapshot()).toMatchObject({ status: 'conflict', plan })
    b.reload()
    expect(b.getSnapshot()).toMatchObject({ status: 'saved', plan: next })
    const mine = { ...plan, years: 5 as const }
    c.change(mine)
    await finish()
    expect(c.getSnapshot()).toMatchObject({ status: 'conflict', plan: mine })
    expect(open().getSnapshot().plan).toEqual(next)
    c.overwrite()
    await finish()
    expect(open().getSnapshot().plan).toEqual(mine)
  })

  it('cannot silently recreate a cleared plan from another tab', async () => {
    const a = open()
    a.change(next)
    await finish()
    const b = open()
    a.clear()
    await finish()
    b.change(plan)
    await finish()
    expect(b.getSnapshot().status).toBe('conflict')
    expect(open().getSnapshot().status).toBe('empty')
    expect(data.get(key)).not.toContain('CSCB20')
  })

  it('respects another tab disabling autosave and deleting its copy', async () => {
    const a = open()
    a.change(plan)
    await finish()
    const b = open()
    a.disable(true)
    await finish()
    b.sync()
    b.change(next)
    expect(b.getSnapshot()).toMatchObject({ status: 'conflict', plan: next })
    b.reload()
    expect(b.getSnapshot()).toMatchObject({ status: 'disabled', hasStored: false, plan: { terms: {} } })
  })

  it('preserves unreadable records and allows explicit replacement', async () => {
    data.set(key, '{corrupt')
    const a = open()
    a.change(plan)
    expect(a.getSnapshot().status).toBe('invalid')
    expect(data.get(key)).toBe('{corrupt')
    a.overwrite()
    await finish()
    expect(open().getSnapshot().plan).toEqual(plan)
  })

  it('keeps edits and offers a working backup after a failure and retries the newest plan', async () => {
    const a = open()
    blocked = true
    a.change(plan)
    await finish()
    a.change(next)
    expect(a.getSnapshot().status).toBe('unavailable')
    expect(decodeBackup(encodeBackup(a.getSnapshot().plan))).toEqual(next)
    blocked = false
    a.retry()
    await finish()
    expect(open().getSnapshot().plan).toEqual(next)
  })

  it('does not import over an unresolved conflict and never stores temporary imports', async () => {
    const a = open()
    a.importBackup(plan)
    await finish()
    expect(a.getSnapshot().resetId).toBe(1)
    const b = open()
    a.disable(true)
    await finish()
    a.importBackup(next)
    expect(a.getSnapshot().plan).toEqual(next)
    expect(data.get(key)).not.toContain('CSCB20')
    b.sync()
    b.importBackup(next)
    expect(b.getSnapshot()).toMatchObject({ status: 'conflict', plan })
  })

  it('recovers from blocked storage without overwriting a previously invisible plan', async () => {
    const a = open()
    a.change(plan)
    await finish()
    const storage = window.localStorage
    vi.stubGlobal('window', { get localStorage(): Storage { throw new Error('blocked') } })
    const b = open()
    expect(b.getSnapshot().status).toBe('unavailable')
    b.change(next)
    vi.stubGlobal('window', { localStorage: storage })
    b.retry()
    expect(b.getSnapshot()).toMatchObject({ status: 'conflict', plan: next })
    expect(open().getSnapshot().plan).toEqual(plan)
  })

  it('fails closed in this tab when removing the shared copy fails', async () => {
    const a = open()
    a.change(plan)
    await finish()
    blocked = true
    a.disable(true)
    await finish()
    a.change(next)
    expect(a.getSnapshot()).toMatchObject({ status: 'unavailable', autoSave: false, plan: next })
    expect(readGuest(key)).toMatchObject({ record: { plan } })
    blocked = false
    a.retry()
    await finish()
    expect(a.getSnapshot()).toMatchObject({ status: 'disabled', plan: next })
    expect(open().getSnapshot().hasStored).toBe(false)
  })

  it('restores through a new revision, then can undo the restore after a fresh visit', async () => {
    const a = open()
    a.change(plan)
    await finish()
    a.importBackup(next)
    await finish()
    expect(a.getSnapshot().history.map(v => v.revision)).toEqual([1])
    const target = a.getSnapshot().history[0]
    expect(await a.restoreVersion({ ...target, plan: next })).toBe(false)
    expect(await a.restoreVersion(target)).toBe(true)
    expect(a.getSnapshot()).toMatchObject({ plan, revision: 3, status: 'saved' })
    const b = open()
    expect(b.getSnapshot().history.map(v => v.revision)).toEqual([2, 1])
    expect(await b.restoreVersion(b.getSnapshot().history[0])).toBe(true)
    expect(open().getSnapshot()).toMatchObject({ plan: next, revision: 4 })
    expect(decodeBackup(encodeBackup(next))).toEqual(next)
    expect(encodeBackup(next)).not.toContain('history')
  })

  it('does not apply a stale restore, even without receiving a storage event', async () => {
    const a = open()
    a.change(plan)
    await finish()
    a.change(next)
    await finish()
    const b = open()
    b.change({ ...next, startYear: 2032 })
    await finish()
    expect(await a.restoreVersion(a.getSnapshot().history[0])).toBe(false)
    expect(a.getSnapshot()).toMatchObject({ plan: next, status: 'conflict', history: [] })
    expect(open().getSnapshot()).toMatchObject({ revision: 3, plan: { startYear: 2032 } })
  })

  it('preserves current and past plans if the restore fails to persist', async () => {
    const a = open()
    a.change(plan)
    await finish()
    a.change(next)
    await finish()
    const before = data.get(key)
    blocked = true
    expect(await a.restoreVersion(a.getSnapshot().history[0])).toBe(false)
    expect(a.getSnapshot()).toMatchObject({ plan: next, status: 'unavailable' })
    expect(data.get(key)).toBe(before)
    blocked = false
    expect(open().getSnapshot().history[0].plan).toEqual(plan)
  })

  it('keeps the newest 20 versions, hides a retained copy, and clears all versions on privacy deletion', async () => {
    const a = open()
    for (let i = 0; i < 25; i++) {
      a.change({ ...plan, startYear: 2020 + i })
      await finish()
    }
    expect(a.getSnapshot().history.map(v => v.revision)).toEqual(Array.from({ length: 20 }, (_, i) => 24 - i))
    a.disable(false)
    await finish()
    expect(open().getSnapshot().history).toEqual([])
    a.enable()
    await finish()
    expect(a.getSnapshot().history).toHaveLength(20)
    a.disable(true)
    await finish()
    expect(data.get(key)).not.toContain('CSCB20')
    expect(a.getSnapshot().history).toEqual([])
  })

  it('upgrades a previous draft on first edit and removes local history on reset', async () => {
    data.set(key, JSON.stringify({ version: 1, revision: 8, plan, savedAt: new Date().toISOString(), autoSave: true }))
    const a = open()
    expect(a.getSnapshot().history).toEqual([])
    a.change(next)
    await finish()
    expect(a.getSnapshot().history[0]).toMatchObject({ revision: 8, plan })
    a.clear()
    await finish()
    expect(data.get(key)).not.toContain('CSCB20')
    expect(open().getSnapshot().history).toEqual([])
  })
})

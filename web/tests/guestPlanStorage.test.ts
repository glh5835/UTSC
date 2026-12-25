import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  commitGuest, decodeBackup, encodeBackup, guestKey, MAX_BACKUP_BYTES, readGuest,
} from '../src/features/planner/guestPlanStorage'
import { createPlannerState, type PlannerState } from '../src/features/planner/model'

const key = guestKey('demo')
const savedAt = '2026-12-24T14:00:00.000Z'
const plan: PlannerState = {
  ...createPlannerState(new Date(2026, 10)), years: 5, program: 'stats-ml-ds',
  completed: ['STAB52H3'], terms: { '2-fall': ['CSCB20H3'], '5-summer': ['MATB41H3'] }, showSkills: true,
}
const next = { autoSave: true, plan, savedAt }

describe('guest planner storage', () => {
  const data = new Map<string, string>()
  beforeEach(() => {
    data.clear()
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (name: string) => data.get(name) ?? null,
        setItem: (name: string, raw: string) => data.set(name, raw),
      },
    })
    vi.stubGlobal('navigator', {})
  })
  afterEach(() => vi.unstubAllGlobals())

  it('writes nothing on first visit and restores all fields across independent reads', async () => {
    expect(readGuest(key)).toEqual({ kind: 'ok', raw: null, record: null })
    expect(data.size).toBe(0)
    const saved = await commitGuest(key, null, next)
    expect(saved).toMatchObject({ kind: 'ok', record: { ...next, version: 1, revision: 1 } })
    expect(readGuest(key)).toEqual(saved)
    expect(readGuest(guestKey('published'))).toEqual({ kind: 'ok', raw: null, record: null })
    expect(readGuest(guestKey('integration'))).toEqual({ kind: 'ok', raw: null, record: null })
  })

  it('does not save an in-memory edit when keeping the previous copy on a shared computer', async () => {
    await commitGuest(key, null, next)
    await commitGuest(key, data.get(key)!, { autoSave: false, plan: createPlannerState(), savedAt: null })
    expect(readGuest(key)).toMatchObject({ record: { ...next, autoSave: false, revision: 2 } })
  })

  it('stores only the preference when there is no prior copy to keep', async () => {
    await commitGuest(key, null, { ...next, autoSave: false })
    expect(readGuest(key)).toMatchObject({ record: { plan: null, savedAt: null, autoSave: false } })
    expect(data.get(key)).not.toContain('STAB52')
  })

  it('clears only this plan, preserving the preference and rejecting stale writers', async () => {
    data.set('other', 'untouched')
    await commitGuest(key, null, next)
    const old = data.get(key)!
    await commitGuest(key, old, { autoSave: false, plan: null, savedAt: null })
    expect(await commitGuest(key, old, next)).toEqual({ kind: 'conflict' })
    expect(await commitGuest(key, null, next)).toEqual({ kind: 'conflict' })
    expect(readGuest(key)).toMatchObject({ record: { revision: 2, plan: null, savedAt: null, autoSave: false } })
    expect(data.get(key)).not.toContain('CSCB20')
    expect(data.get('other')).toBe('untouched')
  })

  it('checks for a concurrent update after acquiring the browser lock', async () => {
    await commitGuest(key, null, next)
    const old = data.get(key)!
    const other = JSON.stringify({ ...next, version: 1, revision: 2, plan: createPlannerState() })
    const request = vi.fn(async (name: string, callback: () => unknown) => {
      data.set(name, other)
      return callback()
    })
    vi.stubGlobal('navigator', { locks: { request } })
    expect(await commitGuest(key, old, next)).toEqual({ kind: 'conflict' })
    expect(request).toHaveBeenCalledWith(key, expect.any(Function))
    expect(data.get(key)).toBe(other)
  })

  it('handles blocked localStorage access, write quota errors and denied locks without claiming a save', async () => {
    const unavailable = { kind: 'unavailable', raw: null }
    vi.stubGlobal('window', { get localStorage() { throw new Error('blocked') } })
    expect(readGuest(key)).toEqual(unavailable)
    expect(await commitGuest(key, null, next)).toEqual(unavailable)
    const setItem = vi.fn(() => { throw new Error('quota') })
    vi.stubGlobal('window', { localStorage: { getItem: () => null, setItem } })
    expect(await commitGuest(key, null, next)).toEqual(unavailable)
    vi.stubGlobal('navigator', { locks: { request: () => Promise.reject(new Error('denied')) } })
    expect(await commitGuest(key, null, next)).toEqual(unavailable)
    expect(setItem).toHaveBeenCalledTimes(1)
  })

  it.each(['{', 'null', JSON.stringify({ version: 2, revision: 1, ...next }),
    JSON.stringify({ version: 1, revision: 0, ...next }),
    JSON.stringify({ version: 1, revision: 1, ...next, savedAt: 'bad-date' }),
    JSON.stringify({ version: 1, revision: 1, ...next, autoSave: 'yes' }),
    JSON.stringify({ version: 1, revision: 1, ...next, plan: {} }),
  ])('does not mistake damaged data for an empty store, case %#', async raw => {
    data.set(key, raw)
    expect(readGuest(key)).toEqual({ kind: 'invalid', raw })
    expect(await commitGuest(key, null, next)).toEqual({ kind: 'conflict' })
    expect(data.get(key)).toBe(raw)
  })
})

describe('portable guest backups', () => {
  it('round-trips plans, including course codes no longer in the catalogue, and accepts plain JSON', () => {
    const full = { ...plan, completed: ['BIOA01Y3'] }
    expect(decodeBackup(encodeBackup(full))).toEqual(full)
    expect(decodeBackup(JSON.stringify(full))).toEqual(full)
  })

  it('removes unrelated fields and normalizes course codes and duplicates', () => {
    const input = { ...plan, email: 'unused', completed: ['stab52', 'STAB52H3', 'cscb20'] }
    const json = encodeBackup(input)
    expect(json).not.toContain('email')
    expect(json).not.toContain('autoSave')
    expect(decodeBackup(json)).toEqual({ ...plan, completed: ['STAB52H3', 'CSCB20H3'], terms: { '5-summer': ['MATB41H3'] } })
  })

  it('rejects corrupt, oversized and incompatible files including multibyte input', () => {
    expect(decodeBackup('not JSON')).toBeNull()
    expect(decodeBackup(JSON.stringify({ ...next, version: 2 }))).toBeNull()
    expect(decodeBackup(JSON.stringify({ ...plan, version: 2 }))).toBeNull()
    expect(decodeBackup(JSON.stringify({ ...plan, terms: { '6-winter': ['STAB52H3'] } }))).toBeNull()
    expect(decodeBackup(JSON.stringify({ ...plan, completed: ['invalid'] }))).toBeNull()
    const oversized = JSON.stringify({ ...plan, spare: '课'.repeat(MAX_BACKUP_BYTES / 2) })
    expect(oversized.length).toBeLessThan(MAX_BACKUP_BYTES)
    expect(decodeBackup(oversized)).toBeNull()
  })
})

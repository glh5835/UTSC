import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  acknowledgeEvents, clearEventPreferences, defaultPreferences, eventKey,
  pendingEvents, readEventPreferences, saveEventPreference,
} from '../src/features/weekly/eventPreferences'
import type { EventUpdate } from '../src/features/weekly/eventUpdates'

const records = new Map<string, string>()
const filter = { types: ['talk', 'competition'], topics: ['data_ai', 'finance'] }
function session(id: string, version = 1): EventUpdate {
  return {
    id, revisionKey: id + ':' + version, title: 'Synthetic workshop',
    start: '2027-01-15', end: null, timezone: 'America/Toronto', deadline: null,
    types: ['talk'], topics: ['finance'], location: null, organizer: null, eligibility: null,
    sourceUrl: 'https://utsc.utoronto.ca/synthetic-event', registrationUrl: null,
  }
}
const groups = [[session('a'), session('b')], [session('c')]]

beforeEach(() => {
  records.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => records.set(key, value),
    removeItem: (key: string) => records.delete(key),
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('account-local activity filters and reminders', () => {
  it('does not create an email preference or reuse old newsletter settings', () => {
    records.set('utsc-web.weekly.a.enabled', 'false')
    expect(readEventPreferences('a')).toEqual(defaultPreferences)
    expect(records.size).toBe(1)
    expect(saveEventPreference('a', { filter })).toBe(true)
    expect(records.get('utsc-web.weekly.a.enabled')).toBe('false')
    expect(records.size).toBe(2)
  })

  it('keeps a muted account muted when a tab changes the filters and vice versa', () => {
    expect(saveEventPreference('a', { notify: false })).toBe(true)
    expect(saveEventPreference('a', { filter })).toBe(true)
    expect(readEventPreferences('a')).toEqual({ notify: false, filter })
    expect(readEventPreferences('ab')).toEqual(defaultPreferences)
    expect(saveEventPreference('a', { notify: true })).toBe(true)
    expect(readEventPreferences('a')).toEqual({ notify: true, filter })
  })

  it.each(['bad-json', 'null', '{"types":["bad"],"topics":[]}', '{"topics":{}}'])('does not turn broken tags into all events (%s)', raw => {
    records.set(eventKey('a', 'filter'), raw)
    expect(readEventPreferences('a')).toBeNull()
    expect(records.get(eventKey('a', 'filter'))).toBe(raw)
  })

  it('does not interpret an invalid mute as consent to show a notice', () => {
    records.set(eventKey('a', 'notify'), 'yes')
    expect(readEventPreferences('a')).toBeNull()
    expect(saveEventPreference('a', { filter: { ...filter, topics: ['unsupported'] } })).toBe(false)
  })

  it('retains previous choices on write failure, and supports retry', () => {
    saveEventPreference('a', { filter })
    vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => { throw Error('quota') })
    expect(saveEventPreference('a', { notify: false })).toBe(false)
    expect(readEventPreferences('a')).toEqual({ notify: true, filter })
    expect(saveEventPreference('a', { notify: false })).toBe(true)
    expect(readEventPreferences('a')).toEqual({ notify: false, filter })
  })

  it('clears filters, mute, announcements and obsolete local settings for only the deleted account', () => {
    for (const id of ['a', 'ab']) {
      records.set('utsc-web.weekly.' + id + '.enabled', 'true')
      records.set('utsc-web.weekly.' + id + '.language', 'zh')
      saveEventPreference(id, { notify: false })
      saveEventPreference(id, { filter })
      acknowledgeEvents(id, groups)
    }
    clearEventPreferences('a')
    expect(readEventPreferences('a')).toEqual(defaultPreferences)
    expect(pendingEvents('a', groups)).toEqual(groups)
    expect(readEventPreferences('ab')).toEqual({ notify: false, filter })
    expect(pendingEvents('ab', groups)).toEqual([])
    expect(records.size).toBe(5)
  })
})

describe('sign-in announcements', () => {
  it('skips previously announced revisions across reloads, account switching and filter changes', () => {
    expect(pendingEvents('a', groups)).toEqual(groups)
    expect(acknowledgeEvents('a', groups)).toBe(true)
    expect(acknowledgeEvents('a', groups)).toBe(true)
    expect(pendingEvents('a', groups)).toEqual([])
    expect(pendingEvents('ab', groups)).toEqual(groups)
    expect(JSON.parse(records.get(eventKey('a', 'announced'))!)).toEqual(['a:1', 'b:1', 'c:1'])
    expect(records.get(eventKey('a', 'announced'))).not.toContain('Synthetic workshop')
    acknowledgeEvents('a', [[session('d')]])
    expect(pendingEvents('a', groups)).toEqual([])
  })

  it('only presents changed or added sessions in a grouped event', () => {
    acknowledgeEvents('a', groups)
    const update = [[session('a'), session('b', 2), session('d')], [session('c')]]
    expect(pendingEvents('a', update)).toEqual([[session('b', 2), session('d')]])
    acknowledgeEvents('a', pendingEvents('a', update))
    expect(pendingEvents('a', update)).toEqual([])
  })

  it('does not auto-open if local data is blocked, and allows cleanup to finish', () => {
    vi.spyOn(localStorage, 'getItem').mockImplementation(() => { throw Error('blocked') })
    vi.spyOn(localStorage, 'removeItem').mockImplementation(() => { throw Error('blocked') })
    expect(readEventPreferences('a')).toBeNull()
    expect(pendingEvents('a', groups)).toEqual([])
    expect(acknowledgeEvents('a', groups)).toBe(false)
    expect(() => clearEventPreferences('a')).not.toThrow()
  })

  it('treats damaged announcement records as unavailable', () => {
    records.set(eventKey('a', 'announced'), '[{}]')
    expect(pendingEvents('a', groups)).toEqual([])
    expect(acknowledgeEvents('a', groups)).toBe(false)
  })

  it('keeps dismissals in the current tab on quota errors and merges them on the next successful write', () => {
    const tab = new Map<string, string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => tab.get(key) ?? null,
      setItem: (key: string, value: string) => tab.set(key, value),
      removeItem: (key: string) => tab.delete(key),
    })
    vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => { throw Error('quota') })
    expect(acknowledgeEvents('a', groups)).toBe(true)
    expect(tab.size).toBe(1)
    expect(pendingEvents('a', groups)).toEqual([])
    expect(pendingEvents('ab', groups)).toEqual(groups)
    expect(acknowledgeEvents('a', [[session('d')]])).toBe(true)
    expect(tab.size).toBe(0)
    expect(pendingEvents('a', [...groups, [session('d')]])).toEqual([])
    vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => { throw Error('quota') })
    acknowledgeEvents('a', groups)
    clearEventPreferences('a')
    expect(tab.size).toBe(0)
  })
})

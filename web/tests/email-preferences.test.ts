import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearPreferences, preferencePrefix, readPreferences, savePreference } from '../src/features/email/preferences'

const records = new Map<string, string>()

beforeEach(() => {
  records.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => records.set(key, value),
    removeItem: (key: string) => records.delete(key),
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('local weekly preferences', () => {
  it('defaults to off without writing a subscription record', () => {
    expect(readPreferences('a')).toEqual({ enabled: false, language: 'site' })
    expect(records.size).toBe(0)
  })

  it('keeps repeated opt-outs until the owner explicitly enables the switch', () => {
    savePreference('a', { enabled: false })
    savePreference('a', { enabled: false })
    expect(readPreferences('a')?.enabled).toBe(false)
    savePreference('a', { enabled: true })
    expect(readPreferences('a')?.enabled).toBe(true)
  })

  it('does not restore a stale subscription when another tab edits the language', () => {
    savePreference('a', { enabled: false })
    savePreference('a', { language: 'fr' })
    expect(readPreferences('a')).toEqual({ enabled: false, language: 'fr' })
    savePreference('a', { enabled: true })
    expect(readPreferences('a')?.language).toBe('fr')
  })

  it('scopes reads, updates and account deletion to one exact user id', () => {
    savePreference('a', { enabled: false })
    savePreference('a', { language: 'zh' })
    expect(readPreferences('ab')).toEqual({ enabled: false, language: 'site' })
    savePreference('ab', { language: 'en' })
    expect(readPreferences('a')).toEqual({ enabled: false, language: 'zh' })
    clearPreferences('a')
    expect(readPreferences('ab')?.language).toBe('en')
    expect(records.size).toBe(1)
  })

  it.each(['', 'not-a-boolean'])('does not interpret an invalid switch (%s) as a new user', value => {
    records.set(preferencePrefix('a') + 'enabled', value)
    expect(readPreferences('a')).toBeNull()
    expect(records.get(preferencePrefix('a') + 'enabled')).toBe(value)
  })

  it('falls back to the site language without blocking or reversing an opt-out', () => {
    records.set(preferencePrefix('a') + 'language', 'invalid')
    expect(readPreferences('a')?.language).toBe('site')
    savePreference('a', { enabled: false })
    expect(readPreferences('a')).toEqual({ enabled: false, language: 'site' })
  })

  it('distinguishes a read failure from a missing record', () => {
    vi.spyOn(localStorage, 'getItem').mockImplementationOnce(() => { throw Error('blocked') })
    expect(readPreferences('a')).toBeNull()
    expect(readPreferences('a')?.enabled).toBe(false)
  })

  it('leaves the previous selection intact after a failed update and allows retry', () => {
    savePreference('a', { enabled: false })
    vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => { throw Error('quota') })
    expect(savePreference('a', { enabled: true })).toBe(false)
    expect(readPreferences('a')?.enabled).toBe(false)
    expect(savePreference('a', { enabled: true })).toBe(true)
    expect(readPreferences('a')?.enabled).toBe(true)
  })
})

import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  clearAccountDrafts, readAccountDraft, readGuestDraft, storeAccountDraft, storeGuestDraft,
} from '../src/features/planner/draft'
import { createPlannerState, placeCourse } from '../src/features/planner/model'

const plan = placeCourse(createPlannerState(new Date(2026, 11, 23)), 'CSCA08H3', '1-fall')

beforeEach(() => {
  const store: Record<string, string> = {}
  const methods = {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => { store[key] = value },
    removeItem: (key: string) => { delete store[key] },
  }
  for (const [name, value] of Object.entries(methods)) Object.defineProperty(store, name, { value })
  vi.stubGlobal('sessionStorage', store)
})
afterEach(() => vi.unstubAllGlobals())

it('restores drafts after a refresh, per account and saved version, and drops account drafts on sign-out', () => {
  storeGuestDraft(plan)
  storeAccountDraft('a', 2, plan)
  expect(readGuestDraft()).toEqual(plan)
  expect(readAccountDraft('a', 2)).toEqual(plan)
  expect(readAccountDraft('a', 3)).toBeNull()
  expect(readAccountDraft('b', 2)).toBeNull()
  clearAccountDrafts()
  expect(readAccountDraft('a', 2)).toBeNull()
  expect(readGuestDraft()).toEqual(plan)
})

it('ignores damaged or unavailable storage', () => {
  sessionStorage.setItem('utsc-web.planner.guest', '{broken')
  expect(readGuestDraft()).toBeNull()
  vi.stubGlobal('sessionStorage', undefined)
  expect(() => storeGuestDraft(plan)).not.toThrow()
  expect(readGuestDraft()).toBeNull()
})

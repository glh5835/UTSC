import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  clearAccountDraft, clearAccountDrafts, readAccountDraft, readGuestDraft, readSelectedAccountPlan,
  settleAccountSave, storeAccountDraft, storeGuestDraft, storeSelectedAccountPlan,
} from '../src/features/planner/draft'
import { createPlannerState, placeCourse } from '../src/features/planner/model'
import { PRIMARY } from '../src/features/planner/planSync'

const plan = placeCourse(createPlannerState(new Date(2026, 11, 23)), 'CSCA08H3', '1-fall')
const later = placeCourse(plan, 'CSCA48H3', '1-winter')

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

it('restores the selected plan and only opens drafts for the same account, plan and revision', () => {
  storeGuestDraft(plan)
  storeSelectedAccountPlan('a', 'option-1')
  storeAccountDraft('a', PRIMARY, 2, plan)
  storeAccountDraft('a', 'option-1', 2, later)
  storeAccountDraft('b', 'option-1', 2, plan)
  expect(readSelectedAccountPlan('a')).toBe('option-1')
  expect(readSelectedAccountPlan('b')).toBeNull()
  expect(readAccountDraft('a', PRIMARY, 2)).toEqual(plan)
  expect(readAccountDraft('a', 'option-1', 2)).toEqual(later)
  expect(readAccountDraft('a', 'option-1', 3)).toBeNull()
  expect(readAccountDraft('a', 'option-2', 2)).toBeNull()
  expect(readAccountDraft('b', 'option-1', 2)).toEqual(plan)
  clearAccountDrafts('a')
  expect(readAccountDraft('a', PRIMARY, 2)).toBeNull()
  expect(readAccountDraft('a', 'option-1', 2)).toBeNull()
  expect(readSelectedAccountPlan('a')).toBeNull()
  expect(readAccountDraft('b', 'option-1', 2)).toEqual(plan)
  clearAccountDrafts()
  expect(readAccountDraft('b', 'option-1', 2)).toBeNull()
  expect(readGuestDraft()).toEqual(plan)
})

it('keeps temporary fallback edits separate from cloud and recovers legacy main-plan drafts', () => {
  sessionStorage.setItem('utsc-web.planner.account.a', JSON.stringify({ revision: 0, plan }))
  storeAccountDraft('a', PRIMARY, 'local', later)
  expect(readAccountDraft('a', PRIMARY, 'local')).toEqual(later)
  expect(readAccountDraft('a', PRIMARY, 0)).toEqual(plan)
  expect(readAccountDraft('a', 'option-1', 0)).toBeNull()
  clearAccountDraft('a', PRIMARY, 0)
  expect(readAccountDraft('a', PRIMARY, 0)).toBeNull()
  expect(readAccountDraft('a', PRIMARY, 'local')).toEqual(later)
})

it('rebases edits made during save and clears the exact draft when all edits have been saved', () => {
  storeAccountDraft('a', PRIMARY, 2, plan)
  storeAccountDraft('a', 'option-1', 2, later)
  settleAccountSave('a', 'option-1', 2, 3, plan)
  expect(readAccountDraft('a', 'option-1', 2)).toBeNull()
  expect(readAccountDraft('a', 'option-1', 3)).toEqual(later)
  clearAccountDraft('a', 'option-1', 2)
  expect(readAccountDraft('a', 'option-1', 3)).toEqual(later)
  settleAccountSave('a', 'option-1', 3, 4, later)
  expect(readAccountDraft('a', 'option-1', 3)).toBeNull()
  expect(readAccountDraft('a', 'option-1', 4)).toBeNull()
  expect(readAccountDraft('a', PRIMARY, 2)).toEqual(plan)
})

it('does not recreate a draft after sign-out or modify a draft for another revision', () => {
  storeAccountDraft('a', PRIMARY, 2, later)
  clearAccountDrafts()
  settleAccountSave('a', PRIMARY, 2, 3, plan)
  expect(readAccountDraft('a', PRIMARY, 3)).toBeNull()
  storeAccountDraft('a', PRIMARY, 4, later)
  settleAccountSave('a', PRIMARY, 2, 3, plan)
  expect(readAccountDraft('a', PRIMARY, 4)).toEqual(later)
})

it('ignores damaged or unavailable storage', () => {
  sessionStorage.setItem('utsc-web.planner.guest', '{broken')
  expect(readGuestDraft()).toBeNull()
  vi.stubGlobal('sessionStorage', undefined)
  expect(() => storeGuestDraft(plan)).not.toThrow()
  expect(readGuestDraft()).toBeNull()
})

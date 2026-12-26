import { describe, expect, it } from 'vitest'
import { createWeeklyLifecycleSimulation } from '../src/features/email/weeklyLifecycleSimulation'

const week = { from: '2026-12-21', to: '2026-12-22', datasetVersion: 'fixture-v1', language: 'en' }
const sameWeekLater = { from: '2026-12-21', to: '2026-12-27', datasetVersion: 'fixture-v2', language: 'fr' }
const nextWeek = { from: '2026-12-28', to: '2027-01-03' }

describe('V0.9 local weekly lifecycle simulation', () => {
  it('does not infer permission from a missing preference or eligibility alone', () => {
    const model = createWeeklyLifecycleSimulation()
    expect(model.attempt('mock-a', week, true, 'success')).toBe('no-opt-in')
    model.setOptIn('mock-a', true)
    expect(model.attempt('mock-a', week, false, 'success')).toBe('ineligible')
    expect(model.attempt('mock-a', week, true, 'success')).toBe('simulated-success')
  })

  it('deduplicates a completed recipient/week independent of snapshot version, partial end date or language', () => {
    const model = createWeeklyLifecycleSimulation()
    model.setOptIn('mock-a', true)
    expect(model.attempt('mock-a', week, true, 'success')).toBe('simulated-success')
    expect(model.attempt('mock-a', sameWeekLater, true, 'success')).toBe('duplicate')
    expect(model.attempt('mock-a', nextWeek, true, 'success')).toBe('simulated-success')
  })

  it('allows retry after a simulated failure and checks eligibility again first', () => {
    const model = createWeeklyLifecycleSimulation()
    model.setOptIn('mock-a', true)
    expect(model.attempt('mock-a', week, true, 'failure')).toBe('simulated-failure')
    expect(model.attempt('mock-a', week, false, 'success')).toBe('ineligible')
    expect(model.attempt('mock-a', week, true, 'success')).toBe('simulated-success')
    expect(model.attempt('mock-a', week, true, 'success')).toBe('duplicate')
  })

  it('prioritizes opt-out before a pending retry or completed-issue duplicate', () => {
    const model = createWeeklyLifecycleSimulation()
    model.setOptIn('mock-a', true)
    expect(model.attempt('mock-a', week, true, 'success')).toBe('simulated-success')
    expect(model.attempt('mock-a', nextWeek, true, 'failure')).toBe('simulated-failure')
    model.setOptIn('mock-a', false)
    expect(model.attempt('mock-a', week, true, 'success')).toBe('opted-out')
    expect(model.attempt('mock-a', nextWeek, true, 'success')).toBe('opted-out')
  })

  it('rejects expired mock links without affecting the current selection', () => {
    const model = createWeeklyLifecycleSimulation()
    model.setOptIn('mock-a', true)
    expect(model.unsubscribe({ recipientId: 'mock-a', expiresAt: 100 }, 100)).toBe('expired')
    expect(model.attempt('mock-a', week, true, 'success')).toBe('simulated-success')
  })

  it('does not create an opt-out for an unknown recipient from an expired mock link', () => {
    const model = createWeeklyLifecycleSimulation()
    expect(model.unsubscribe({ recipientId: 'mock-new', expiresAt: 100 }, 101)).toBe('expired')
    expect(model.attempt('mock-new', week, true, 'success')).toBe('no-opt-in')
  })

  it('treats a valid repeated unsubscribe as an idempotent opt-out', () => {
    const model = createWeeklyLifecycleSimulation()
    model.setOptIn('mock-a', true)
    const link = { recipientId: 'mock-a', expiresAt: 100 }
    expect(model.unsubscribe(link, 98)).toBe('opted-out')
    expect(model.unsubscribe(link, 99)).toBe('opted-out')
    expect(model.attempt('mock-a', week, true, 'success')).toBe('opted-out')
  })

  it('isolates opt-in, expiry and completion between exact simulated recipients', () => {
    const model = createWeeklyLifecycleSimulation()
    model.setOptIn('mock-a', true)
    model.setOptIn('mock-ab', true)
    expect(model.attempt('mock-a', week, true, 'success')).toBe('simulated-success')
    expect(model.unsubscribe({ recipientId: 'mock-a', expiresAt: 100 }, 50)).toBe('opted-out')
    expect(model.attempt('mock-ab', week, true, 'success')).toBe('simulated-success')
    expect(model.attempt('mock-a', nextWeek, true, 'success')).toBe('opted-out')
    model.setOptIn('mock-a', true)
    expect(model.attempt('mock-a', sameWeekLater, true, 'success')).toBe('duplicate')
    expect(createWeeklyLifecycleSimulation().attempt('mock-a', week, true, 'success')).toBe('no-opt-in')
  })
})

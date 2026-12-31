import { parsePlannerState, type PlannerState } from './model'
import { MAX_NAME_LENGTH, MAX_PLANS, initialPlans, optionSet, type NamedPlan, type PlanSet } from './planOptions'
import { decodeBackup, MAX_BACKUP_BYTES, type GuestRead } from './guestPlanStorage'
import { plannedCodes, mergeCompletions } from './guestTransfer'

export const ACCOUNT_OPTION_LIMIT = 12
export const PRIMARY = 'primary'
export const MAX_BUNDLE_SIZE = MAX_PLANS * MAX_BACKUP_BYTES
export type CloudPlan = NamedPlan & { revision: number; sourceKey: string | null }
export type Handover = { set: PlanSet; revision: number | null }
export type ImportSource = { set: PlanSet; raw: string | null; file: boolean }
export type Candidate = NamedPlan & { excluded: number; sourceKey: string; duplicate: boolean }

export function visibleGuest(read: GuestRead, route?: Handover | null): ImportSource | null {
  const record = read.kind === 'ok' ? read.record : null
  if (route?.revision != null && (read.kind !== 'ok' || route.revision !== (record?.revision ?? 0))) return null
  const set = route?.set ?? (record?.autoSave && record.plan ? optionSet({ ...record, plan: record.plan }) : null)
  if (!set || !set.plans.some(p => p.name || p.plan.completed.length || plannedCodes(p.plan).length)) return null
  return { set, raw: read.raw, file: false }
}

// Only continue an explicit, current login handover in an empty workspace.
// Multiple plans and existing schedules use the add-only import preview.
export function firstPlanDraft(read: GuestRead, route: Handover | null, rows: readonly CloudPlan[] | null) {
  if (!route) return null
  // A missing main table supports tab-only drafts, never an account write.
  if (rows && (rows.length !== 1 || rows[0].id !== PRIMARY || rows[0].revision !== 0)) return null
  const set = visibleGuest(read, route)?.set
  if (!set || set.plans.length !== 1 || set.plans[0].id !== set.activeId) return null
  const plan = parsePlannerState(set.plans[0].plan)
  return plan && (plan.completed.length || plannedCodes(plan).length) ? plan : null
}

// Portable transfers omit local history, account details, timestamps and storage preferences.
export function encodePlans(set: PlanSet): string {
  return JSON.stringify({ format: 'utsc-plans', version: 1, activeId: set.activeId,
    plans: set.plans.map(({ id, name, plan }) => ({ id, name, plan: parsePlannerState(plan) })) })
}

export function decodePlans(raw: string): PlanSet | null {
  if (raw.length > MAX_BUNDLE_SIZE || new TextEncoder().encode(raw).length > MAX_BUNDLE_SIZE) return null
  try {
    const value = JSON.parse(raw.replace(/^\uFEFF/, ''))
    if (value?.format !== 'utsc-plans') {
      const one = decodeBackup(raw)
      return one && initialPlans(one)
    }
    if (value.version !== 1 || !Array.isArray(value.plans) || !value.plans.length || value.plans.length > MAX_PLANS) return null
    const plans: NamedPlan[] = []
    for (const item of value.plans) {
      const plan = parsePlannerState(item.plan)
      if (!plan || typeof item.id !== 'string' || !/^[\w-]{1,64}$/.test(item.id) || plans.some(p => p.id === item.id) ||
        typeof item.name !== 'string' || item.name.length > MAX_NAME_LENGTH || /[\u0000-\u001f\u007f]/.test(item.name) ||
        (!item.name.trim() && item.id !== 'original')) return null
      plans.push({ id: item.id, name: item.name.trim(), plan })
    }
    return plans.some(p => p.id === value.activeId) ? { activeId: value.activeId, plans } : null
  } catch { return null }
}

// Identity follows the local slot and its exact content, not the localized display name.
// Reimporting an edited guest plan creates a new copy even after the cloud copy was edited.
export async function sourceKey(item: NamedPlan) {
  const plan = parsePlannerState(item.plan)
  if (!plan) throw new Error('Invalid guest plan')
  const bytes = new TextEncoder().encode(JSON.stringify([item.id, plan]))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('')
}

export async function candidates(plans: readonly NamedPlan[], primary: PlannerState, profile: readonly string[], stored: readonly CloudPlan[]) {
  const existing = new Set(stored.map(item => item.sourceKey))
  return Promise.all(plans.map(async item => {
    const key = await sourceKey(item)
    // The target is a fresh row. Keep completions but never copy the main schedule.
    const plan = mergeCompletions(item.plan, primary, profile)
    if (!plan) throw new Error('Invalid course list')
    return { ...item, plan, sourceKey: key, duplicate: existing.has(key), excluded: plannedCodes(item.plan).length - plannedCodes(plan).length }
  }))
}

export function parseCloudPlan(row: Record<string, unknown>, owner: string): CloudPlan {
  const plan = parsePlannerState(row.plan)
  if (row.user_id !== owner || !plan || typeof row.id !== 'string' || !row.id || row.id === PRIMARY ||
      typeof row.name !== 'string' || !row.name.trim() || typeof row.revision !== 'number' ||
      !Number.isSafeInteger(row.revision) || row.revision < 1 ||
      !(typeof row.source_key === 'string' || row.source_key === null)) throw new Error('Invalid account plan')
  return { id: row.id, name: row.name, plan, revision: row.revision, sourceKey: row.source_key }
}

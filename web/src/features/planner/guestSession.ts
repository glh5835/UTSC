import { createPlannerState, type PlannerState } from './model'
import { clearGuestDraft, readGuestDraft } from './draft'
import { commitGuest, readGuest, type GuestRead, type GuestChange } from './guestPlanStorage'
import { activePlan, createOption, deleteOption, initialPlans, optionSet, renameOption, switchOption, updateActive, type PlanSet } from './planOptions'
import type { PlanVersion } from './planHistoryModel'

interface View extends PlanSet {
  history: readonly PlanVersion[]
  revision: number
  plan: PlannerState
  resetId: number
  status: 'empty' | 'saving' | 'saved' | 'disabled' | 'unavailable' | 'invalid' | 'conflict'
  savedAt: string | null
  autoSave: boolean
  restored: boolean
  firstSave: boolean
  hasStored: boolean
}

type Write = GuestChange
type StorageIO = { read: typeof readGuest; commit: typeof commitGuest }

function snapshot(source: GuestRead, explicit = false): View {
  const record = source.kind === 'ok' ? source.record : null
  const autoSave = record?.autoSave ?? true
  const plan = (autoSave || explicit) && record?.plan
  const set = plan && record ? optionSet({ ...record, plan }) : initialPlans(createPlannerState())
  return {
    ...set,
    history: autoSave ? record?.history ?? [] : [], revision: plan ? record?.options?.revision ?? record?.revision ?? 0 : 0,
    plan: activePlan(set).plan, autoSave, resetId: 0,
    status: source.kind !== 'ok' ? source.kind : !autoSave ? 'disabled' : plan ? 'saved' : 'empty',
    hasStored: !!record?.plan || source.kind === 'invalid', savedAt: record?.savedAt ?? null,
    restored: !!plan, firstSave: false,
  }
}

// An application owns one guest session. Storage is read only on the first planner visit.
// User actions write immediately, never on initial render, effect replay or route changes.
export function createGuestSession(key: string, io: StorageIO = { read: readGuest, commit: commitGuest }) {
  const listeners = new Set<() => void>()
  let source = io.read(key)
  let view = snapshot(source)
  // The previous planner stored a single draft in the tab. A browser record
  // (even a deletion or an opt-out) always wins. Migrate only on an explicit edit.
  const legacy = source.kind === 'ok' && !source.record ? readGuestDraft() : null
  if (legacy) view = { ...view, ...initialPlans(legacy), plan: legacy, restored: true }
  let writing = false
  let pending: Write | undefined
  let attempted: Write | undefined
  let edited = !!legacy
  let firstNotice = !view.hasStored

  function update(patch: Partial<View>) {
    view = { ...view, ...patch }
    listeners.forEach(notify => notify())
  }

  function stop(next: GuestRead) {
    if (next.kind !== 'unavailable') source = next
    const record = next.kind === 'ok' ? next.record : null
    update({
      status: next.kind === 'ok' ? 'conflict' : next.kind, restored: false, firstSave: false,
      history: [],
      hasStored: next.kind === 'unavailable' ? view.hasStored : !!record?.plan || next.kind === 'invalid',
      savedAt: next.kind === 'unavailable' ? view.savedAt : record?.savedAt ?? null,
    })
  }

  function sync() {
    if (writing || view.status === 'unavailable') return
    const next = io.read(key)
    if (next.kind === source.kind && next.raw === source.raw) return
    // A pristine blank tab can follow the other tab. Never replace a visible plan silently.
    if (view.status === 'empty' && !edited && next.kind === 'ok') {
      source = next
      firstNotice = !next.record?.plan
      update({ ...snapshot(next), resetId: view.resetId + 1 })
    } else stop(next)
  }

  async function drain() {
    writing = true
    try {
      while (pending) {
        const task = pending
        pending = undefined
        const result = await io.commit(key, source.raw, task)
        if (result.kind !== 'ok') {
          attempted = pending ?? task
          pending = undefined
          stop(result.kind === 'conflict' ? io.read(key) : result)
          return
        }
        source = result
        if (legacy) clearGuestDraft()
        attempted = undefined
        if (!pending) {
          const saved = result.record
          const showNotice = firstNotice && !!saved?.plan && saved.autoSave
          if (showNotice) firstNotice = false
          update({
            status: !saved?.autoSave ? 'disabled' : saved.plan ? 'saved' : 'empty',
            savedAt: saved?.savedAt ?? null, hasStored: !!saved?.plan,
            history: saved?.autoSave ? saved.history ?? [] : [], revision: saved?.options?.revision ?? 0,
            firstSave: showNotice || (view.firstSave && !!saved?.plan && saved.autoSave),
          })
        }
      }
    } finally {
      writing = false
      // A storage event may have arrived while waiting for a Web Lock.
      if (view.status !== 'unavailable') sync()
    }
  }

  function write(task: Write) {
    pending = task
    update({ autoSave: task.autoSave, status: 'saving', restored: false })
    if (!writing) void drain()
  }

  function save(plan: PlannerState) {
    write({ autoSave: true, plan, set: { activeId: view.activeId, plans: view.plans }, savedAt: new Date().toISOString() })
  }

  function applySet(set: PlanSet | null) {
    if (!set) return
    const plan = activePlan(set).plan
    const switched = view.activeId !== set.activeId
    edited = true
    update({ ...set, plan, restored: false, ...(switched && { resetId: view.resetId + 1, revision: 0, history: [] }) })
    if (!view.autoSave || view.status === 'invalid' || view.status === 'conflict') return
    if (view.status === 'unavailable') {
      attempted = { autoSave: true, plan, set, savedAt: new Date().toISOString() }
      return
    }
    save(plan)
  }

  function change(plan: PlannerState) {
    if (plan !== view.plan) applySet(updateActive(view, plan))
  }

  function manage(set: PlanSet | null) {
    if (view.status !== 'invalid' && view.status !== 'conflict') applySet(set)
  }

  function importBackup(plan: PlannerState) {
    if (writing || view.status === 'conflict' || view.status === 'invalid') return
    update({ resetId: view.resetId + 1 })
    change(plan)
  }

  async function restoreVersion(target: PlanVersion) {
    // Only restore a snapshot belonging to this exact visible draft, never a
    // stale preview or a caller-provided plan. Do not change the UI on failure.
    if (writing || view.status !== 'saved' || !view.autoSave || !view.history.includes(target)) return false
    writing = true
    const base = view.plan
    let committed = false
    update({ status: 'saving', restored: false, firstSave: false })
    try {
      const result = await io.commit(key, source.raw, {
        plan: target.plan, set: updateActive(view, target.plan), autoSave: true, savedAt: new Date().toISOString(),
      })
      if (result.kind !== 'ok') {
        stop(result.kind === 'conflict' ? io.read(key) : result)
        return false
      }
      source = result
      committed = true
      attempted = undefined
      edited = true
      if (base !== view.plan || pending) return false
      update({ ...snapshot(result), restored: false, resetId: view.resetId + 1 })
      return true
    } finally {
      writing = false
      if (pending && committed) void drain()
      else { pending = undefined; sync() }
    }
  }

  function disable(remove: boolean) {
    if (writing || view.status === 'conflict') return
    const prior = source.kind === 'ok' ? source.record : null
    if (source.kind === 'invalid' && !remove) return
    update({ firstSave: false })
    write({ autoSave: false, plan: remove ? null : prior?.plan ?? null, savedAt: remove ? null : prior?.savedAt ?? null })
  }

  function clear() {
    if (writing || view.status === 'conflict') return
    edited = false
    firstNotice = true
    const plan = createPlannerState()
    update({ ...initialPlans(plan), plan, history: [], revision: 0, restored: false, firstSave: false, resetId: view.resetId + 1 })
    write({ autoSave: view.autoSave, plan: null, savedAt: null })
  }

  function reload() {
    if (writing) return
    const next = io.read(key)
    if (next.kind !== 'ok') return stop(next)
    const explicit = view.status === 'disabled'
    source = next
    attempted = undefined
    edited = false
    firstNotice = !next.record?.plan
    update({ ...snapshot(next, explicit), resetId: view.resetId + 1 })
  }

  function retry() {
    if (writing) return
    const next = io.read(key)
    if (next.kind !== 'ok') return stop(next)
    if (attempted || edited) {
      if (next.raw !== source.raw) return stop(next)
      source = next
      if (attempted) write(attempted)
      else if (view.autoSave) save(view.plan)
      else update({ status: 'disabled' })
    } else reload()
  }

  function overwrite() {
    if (!writing) save(view.plan)
  }
  function enable() {
    if (!writing && view.status === 'disabled') save(view.plan)
  }
  function dismiss() { update({ restored: false, firstSave: false }) }

  return {
    key, sync, change, importBackup, restoreVersion, clear, disable, reload, retry, overwrite, enable, dismiss,
    switchPlan: (id: string) => manage(switchOption(view, id)),
    createPlan: (name: string, copy: boolean) => manage(createOption(view, name, copy)),
    renamePlan: (name: string) => manage(renameOption(view, name)),
    deletePlan: () => manage(deleteOption(view)),
    getSnapshot: () => view,
    storedRevision: () => source.kind === 'ok' ? source.record?.revision ?? 0 : null,
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => { listeners.delete(notify) }
    },
  }
}

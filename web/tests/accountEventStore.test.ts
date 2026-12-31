import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccountEventSession, parseCloudEvents, readLegacyChoice, scopeTemporaryEventFilter, type CloudEvents, type EventPatch, type EventStore } from '../src/features/weekly/accountEventStore'
import { eventKey } from '../src/features/weekly/eventPreferences'

const empty = (): CloudEvents => ({ filter: { types: [], topics: [] }, notify: true, initialized: false, seen: [] })
function fixture() {
  const rows = new Map<string, CloudEvents>()
  const db: EventStore = async (owner, patch) => {
    const prev = rows.get(owner) ?? empty()
    if (!Object.keys(patch).length || (patch.initializeOnly && prev.initialized)) return structuredClone(prev)
    const next = { initialized: true, filter: patch.filter ?? prev.filter, notify: patch.notify ?? prev.notify,
      seen: [...new Set([...prev.seen, ...(patch.seen ?? [])])] }
    rows.set(owner, next); return structuredClone(next)
  }
  return { rows, db }
}
const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))
function deferred<T>() { let done!: (v: T) => void; const promise = new Promise<T>(r => { done = r }); return { promise, done } }
function storage() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k,v), removeItem: (k: string) => m.delete(k) }
}
afterEach(() => vi.unstubAllGlobals())

describe('account event synchronization (isolated, no Auth or network)', () => {
  it('propagates settings, mute and acknowledged revisions across two independent devices without mixing A and B', async () => {
    const {db} = fixture()
    const a1 = new AccountEventSession('a',db), a2 = new AccountEventSession('a',db), b = new AccountEventSession('b',db)
    for (const m of [a1, a2, b]) m.start()
    await flush()
    expect(a1.snapshot().remote).toEqual(empty())
    await a1.change({filter:{types:['competition'],topics:['data_ai']}})
    await a1.acknowledge(['qis:1', 'qis:1'])
    await a2.refresh()
    expect(a2.snapshot().remote).toMatchObject({seen:['qis:1'],filter:{types:['competition']},notify:true})
    await a2.change({notify:false}); await a2.acknowledge(['qis:2']); await a1.refresh(); await b.refresh()
    expect(a1.snapshot().remote).toMatchObject({notify:false,seen:['qis:1','qis:2']})
    expect(b.snapshot().remote).toEqual(empty())
  })
  it('never lets a delayed A response populate a new B controller; does not replay queued writes after sign out', async () => {
    const gate = deferred<CloudEvents>(), {db} = fixture()
    const writes: EventPatch[] = []
    const m = new AccountEventSession('a', async (id, patch) => {
      if (Object.keys(patch).length) { writes.push(patch); return gate.promise }
      return db(id,patch)
    })
    m.start(); await flush()
    const first = m.change({notify:false}), second = m.change({filter:{types:['talk'],topics:[]}})
    await flush(); m.stop()
    const b = new AccountEventSession('b',db); b.start()
    gate.done({...empty(),notify:false,initialized:true}); await Promise.all([first,second]); await flush()
    expect(writes).toEqual([{notify:false}])
    expect(b.snapshot().remote).toEqual(empty())
    expect(m.snapshot().remote?.notify).toBe(true)
  })
  it('rejects malformed responses instead of broadening a filter; makes RPC failure visible with no false acknowledgement', async () => {
    expect(() => parseCloudEvents({...empty(),filter:{types:['invalid'],topics:[]}})).toThrow()
    expect(() => parseCloudEvents({...empty(),seen:[1]})).toThrow()
    const {db} = fixture(); let fail = false
    const m = new AccountEventSession('a', async (id,p) => { if (fail) throw Error('offline'); return db(id,p) })
    m.start(); await flush(); fail = true
    await m.change({notify:false}); expect(m.snapshot()).toMatchObject({failed:true, remote:{notify:true}})
    expect(await m.acknowledge(['x:1'])).toBe(false)
    fail = false; m.retry(); await flush()
    expect(m.snapshot()).toMatchObject({failed:false, remote:{notify:false,seen:[]}})
    fail = true; await m.refresh()
    expect(m.snapshot()).toMatchObject({phase:'unavailable',remote:null})
    await m.change({filter:{types:['talk'],topics:[]}})
    expect(m.snapshot().temporary?.types).toEqual(['talk'])
    fail = false; await m.refresh(); expect(m.snapshot().remote?.filter.types).toEqual([])
  })
  it('keeps local data private until explicit same-owner import; first-device compare-and-set does not overwrite cloud settings', async () => {
    vi.stubGlobal('localStorage',storage()); vi.stubGlobal('sessionStorage',storage())
    localStorage.setItem(eventKey('a','notify'),'false')
    localStorage.setItem(eventKey('a','announced'),JSON.stringify(['event:1']))
    expect(readLegacyChoice('b')).toBe(null)
    const {db,rows} = fixture(), a = new AccountEventSession('a',db)
    a.start(); await flush()
    expect(a.snapshot().legacy?.notify).toBe(false); expect(rows.size).toBe(0)
    await db('a',{filter:{types:['research'],topics:[]},notify:true,seen:['other:1']}) // other device wins first
    expect(await a.initialize(true)).toBe(true)
    expect(a.snapshot().remote).toMatchObject({notify:true,filter:{types:['research']},seen:['other:1']})
    expect(a.snapshot().importSuperseded).toBe(true)
    expect(localStorage.getItem(eventKey('a','notify'))).toBe('false')
    localStorage.setItem(eventKey('c','notify'),'false')
    const c = new AccountEventSession('c',db); c.start(); await flush(); await c.initialize(true)
    expect(c.snapshot().remote?.notify).toBe(false)
    expect(c.snapshot().importSuperseded).toBe(false)
    expect(localStorage.getItem(eventKey('c','notify'))).toBe(null)
  })
  it('keeps an undecided temporary filter through refresh, reload and explicit adoption without uploading legacy values', async () => {
    vi.stubGlobal('localStorage',storage()); vi.stubGlobal('sessionStorage',storage())
    scopeTemporaryEventFilter('a')
    localStorage.setItem(eventKey('a','filter'),JSON.stringify({types:['research'],topics:[]}))
    localStorage.setItem(eventKey('a','notify'),'false')
    localStorage.setItem(eventKey('a','announced'),JSON.stringify(['old:1']))
    const {db,rows} = fixture(), a = new AccountEventSession('a', db)
    a.start(); await flush()
    const filter = {types:['talk'],topics:['data_ai']}
    await a.change({filter})
    for (let i=0;i<3;i++) await a.refresh()
    expect(a.snapshot().temporary).toEqual(filter)
    expect(rows.size).toBe(0)
    a.stop()
    const reload = new AccountEventSession('a',db)
    reload.start(); await flush()
    expect(reload.snapshot().temporary).toEqual(filter)
    expect(await reload.initialize(false)).toBe(true)
    expect(rows.get('a')).toMatchObject({filter,notify:true,seen:[]})
    expect(reload.snapshot().temporary).toBe(null)
    expect(sessionStorage.getItem(eventKey('a','temporary'))).toBe(null)
  })
  it('preserves temporary choices if another device initializes; only explicit save changes the cloud filter', async () => {
    vi.stubGlobal('localStorage',storage()); vi.stubGlobal('sessionStorage',storage())
    scopeTemporaryEventFilter('a')
    localStorage.setItem(eventKey('a','notify'),'false')
    const {db,rows} = fixture(), a = new AccountEventSession('a',db)
    a.start(); await flush()
    const filter = {types:['talk'],topics:[]}
    await a.change({filter})
    await db('a',{filter:{types:['research'],topics:[]},notify:false,seen:['cloud:1']})
    await a.refresh()
    expect(a.snapshot()).toMatchObject({legacy:null,temporary:filter,remote:{filter:{types:['research']}}})
    expect(await a.acknowledge(['new:1'])).toBe(false)
    expect(await a.resolveTemporary(true)).toBe(true)
    expect(rows.get('a')).toMatchObject({filter,notify:false,seen:['cloud:1']})
    expect(a.snapshot().temporary).toBe(null)
  })
  it('keeps pending changes on failed explicit save and discards without an account write', async () => {
    vi.stubGlobal('localStorage',storage()); vi.stubGlobal('sessionStorage',storage())
    scopeTemporaryEventFilter('a')
    localStorage.setItem(eventKey('a','notify'),'false')
    const {db,rows} = fixture()
    let fail = false
    const a = new AccountEventSession('a', async (owner,patch) => {
      if (fail && Object.keys(patch).length) throw Error('offline')
      return db(owner,patch)
    })
    a.start(); await flush()
    const filter = {types:['talk'],topics:[]}
    await a.change({filter})
    await db('a',{filter:{types:['research'],topics:[]}})
    await a.refresh()
    fail = true
    expect(await a.resolveTemporary(true)).toBe(false)
    expect(a.snapshot().temporary).toEqual(filter)
    expect(await a.resolveTemporary(false)).toBe(true)
    expect(a.snapshot().temporary).toBe(null)
    expect(sessionStorage.getItem(eventKey('a','temporary'))).toBe(null)
    expect(rows.get('a')?.filter.types).toEqual(['research'])
  })
  it('explicitly importing old choices discards the temporary draft, and signing out or switching account clears the scoped draft', async () => {
    vi.stubGlobal('localStorage',storage()); vi.stubGlobal('sessionStorage',storage())
    scopeTemporaryEventFilter('a')
    localStorage.setItem(eventKey('a','filter'),JSON.stringify({types:['research'],topics:[]}))
    const {db,rows} = fixture(), a = new AccountEventSession('a',db)
    a.start(); await flush(); await a.change({filter:{types:['talk'],topics:[]}})
    expect(await a.initialize(true)).toBe(true)
    expect(rows.get('a')?.filter.types).toEqual(['research'])
    expect(a.snapshot().temporary).toBe(null)
    await expect(a.resolveTemporary(false)).resolves.toBe(false)
    localStorage.setItem(eventKey('b','notify'),'false')
    scopeTemporaryEventFilter('b')
    const b = new AccountEventSession('b',db)
    b.start(); await flush(); await b.change({filter:{types:['talk'],topics:[]}})
    const guest = new AccountEventSession(null,db)
    expect(guest.snapshot().temporary).toBe(null)
    scopeTemporaryEventFilter(null)
    expect(new AccountEventSession('b',db).snapshot().temporary).toBe(null)
    expect(rows.has('b')).toBe(false)
  })
  it('does not contact a server for guests and leaves the authenticated defaults uninitialized on reads', async () => {
    const {db,rows} = fixture(), store = vi.fn(db), guest = new AccountEventSession(null,store)
    guest.start(); await guest.change({filter:{types:['research'],topics:[]}})
    expect(guest.snapshot().temporary?.types).toEqual(['research']); expect(store).not.toHaveBeenCalled()
    const a = new AccountEventSession('a',store); a.start(); await flush()
    expect(a.snapshot().remote?.initialized).toBe(false); expect(rows.size).toBe(0)
  })
  it('retains independent field writes during asynchronous edits, batches acknowledgements and ignores stale reads', async () => {
    const {db} = fixture(), gate = deferred<CloudEvents>(), calls: EventPatch[] = []
    let blocking = false
    const m = new AccountEventSession('a', async (id,p) => {
      calls.push(p); if (blocking && !Object.keys(p).length) return gate.promise; return db(id,p)
    })
    m.start(); await flush(); blocking = true
    const stale = m.refresh()
    await Promise.all([m.change({notify:false}),m.change({filter:{types:['talk'],topics:[]}})])
    gate.done(empty()); await stale
    expect(m.snapshot().remote).toMatchObject({filter:{types:['talk']},notify:false})
    await m.acknowledge(Array.from({length:520},(_,i)=>'test:'+i))
    expect(calls.filter(x=>x.seen).map(x=>x.seen!.length)).toEqual([512,8])
  })
})

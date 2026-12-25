// Run with node web/tests/plan-options.local.mjs against the migrated local test stack.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const url = process.env.UTSC_SUPABASE_URL
const publicKey = process.env.UTSC_SUPABASE_PUBLISHABLE_KEY
const serviceKey = process.env.UTSC_SUPABASE_SERVICE_ROLE_KEY
if (url !== 'http://127.0.0.1:55421' || !publicKey || !serviceKey) {
  console.error('Course option tests require the isolated loopback endpoint and both local keys.')
  process.exit(2)
}

const client = key => createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: { fetch: (input, init) => fetch(input, { ...init, redirect: 'error' }) },
})
const admin = client(serviceKey)
const created = []
const OPTIONS = 'course_plan_options'
const HISTORY = 'course_plan_option_history'
const primary = 'course_plans'
const primaryHistory = 'course_plan_history'
const baseline = new Map()
let stage = 'setup'
let passed = 0

function ok({ data, error }) {
  if (error) throw new Error('Local database operation failed', { cause: error.code })
  return data
}

async function account() {
  const email = 'utsc-plan-options-' + randomUUID() + '@example.test'
  const password = 'Plans-' + randomUUID()
  const { user } = ok(await admin.auth.admin.createUser({ email, password, email_confirm: true }))
  created.push(user.id)
  async function login() {
    const db = client(publicKey)
    const result = ok(await db.auth.signInWithPassword({ email, password }))
    assert.equal(result.user.id, user.id)
    return { id: user.id, db }
  }
  return { ...await login(), login }
}

function plan(year) {
  return {
    version: 1, program: 'custom', startYear: year, years: 5, showSkills: year % 2 === 0,
    completed: ['CSCA08H3'], terms: { '1-winter': ['CSCA48H3'], '5-summer': [year % 2 ? 'STAB52H3' : 'MATB41H3'] },
  }
}

const item = n => ({ source_key: n.toString(16).padStart(64, '0'), name: 'Plan ' + n, plan: plan(2025 + n) })
const batch = (start, count) => Array.from({ length: count }, (_, i) => item(start + i))
const add = (actor, options, owner = actor.id) => actor.db.rpc('import_course_plan_options', {
  p_user_id: owner, p_options: options,
})
const restore = (actor, id, source, current) => actor.db.rpc('restore_course_plan_option', {
  p_user_id: actor.id, p_option_id: id, p_source_revision: source, p_expected_revision: current,
})
const save = (actor, id, revision, changes) => actor.db.from(OPTIONS)
  .update({ ...changes, revision: revision + 1 }).eq('id', id).eq('user_id', actor.id).eq('revision', revision).select()
const remove = (actor, id, revision) => actor.db.from(OPTIONS)
  .delete().eq('user_id', actor.id).eq('id', id).eq('revision', revision).select()
const list = async actor => ok(await actor.db.from(OPTIONS).select().order('source_key'))
const history = async actor => ok(await actor.db.from(HISTORY).select().order('option_id').order('revision'))
const originals = async actor => ({
  current: ok(await actor.db.from(primary).select().eq('user_id', actor.id).single()),
  older: ok(await actor.db.from(primaryHistory).select().eq('user_id', actor.id).order('revision')),
})

async function check(name, run) {
  stage = name
  await run()
  // Compare every column including timestamps. A write followed by a compensating
  // restore of the same courses must not pass as an unchanged primary plan.
  for (const [actor, expected] of baseline) assert.deepEqual(await originals(actor), expected)
  passed++
  console.log('PASS', name)
}

async function run() {
  const a = await account()
  const b = await account()
  const otherTab = await a.login()
  const six = batch(1, 6)
  await check('existing primary schedules and version histories for both accounts', async () => {
    for (const [actor, year] of [[a, 2022], [b, 2023]]) {
      ok(await actor.db.from(primary).insert({ user_id: actor.id, plan: plan(year) }))
      ok(await actor.db.from(primary).update({ plan: plan(year + 1), revision: 2 })
        .eq('user_id', actor.id).eq('revision', 1).select().single())
      const before = await originals(actor)
      assert.deepEqual(before.current.plan, plan(year + 1))
      assert.equal(before.current.revision, 2)
      assert.deepEqual(before.older.map(v => v.plan), [plan(year)])
      baseline.set(actor, before)
      assert.deepEqual(await list(actor), [])
    }
  })

  await check('six guest plans import as distinct new options and survive a fresh login', async () => {
    const rows = ok(await add(a, six))
    assert.equal(rows.length, 6)
    assert.equal(new Set(rows.map(row => row.id)).size, 6)
    const saved = await list(a)
    assert.deepEqual(saved.map(({ source_key, name, plan }) => ({ source_key, name, plan })), six)
    assert.ok(saved.every(row => row.user_id === a.id && row.revision === 1 && Number.isFinite(Date.parse(row.saved_at))))
    assert.deepEqual(await list(await a.login()), saved)
    assert.deepEqual(await history(a), [])
  })

  await check('retries skip known sources, mixed imports rename collisions without replacing existing rows', async () => {
    const before = await list(a)
    assert.deepEqual(ok(await add(a, six)), [])
    const collision = { ...item(7), name: six[0].name.toUpperCase() }
    const rows = ok(await add(a, [six[0], collision]))
    assert.equal(rows.length, 1)
    assert.equal(rows[0].source_key, collision.source_key)
    assert.notEqual(rows[0].name.toLowerCase(), collision.name.toLowerCase())
    assert.deepEqual(rows[0].plan, collision.plan)
    assert.deepEqual((await list(a)).slice(0, 6), before)
    assert.deepEqual(await history(a), [])
  })

  await check('simultaneous import of the same plans commits only one copy', async () => {
    const pair = batch(8, 2)
    const responses = (await Promise.all([add(a, pair), add(otherTab, pair)])).map(ok)
    assert.equal(responses.flat().length, 2)
    const saved = await list(a)
    assert.equal(saved.length, 9)
    assert.equal(new Set(saved.map(row => row.source_key)).size, 9)
    assert.deepEqual(saved.slice(-2).map(row => row.plan), pair.map(v => v.plan))
  })

  await check('invalid batches and capacity overflow do not commit a partial import', async () => {
    const before = await list(a)
    for (const invalid of [[], batch(10, 7), [item(10), { ...item(11), plan: { version: 2 } }]]) {
      assert.ok((await add(a, invalid)).error)
      assert.deepEqual(await list(a), before)
    }
    assert.equal((await add(a, batch(10, 4))).error?.code, 'P0001')
    assert.deepEqual(await list(a), before)
    assert.equal(ok(await add(a, batch(10, 3))).length, 3)
    const full = await list(a)
    assert.equal(full.length, 12)
    assert.deepEqual(ok(await add(a, six)), [])
    assert.deepEqual(await list(a), full)
    assert.deepEqual(await history(a), [])
  })

  const [first, sibling] = await list(a)
  const byId = async (actor, id) => (await list(actor)).find(row => row.id === id)
  await check('edits, renames and stale saves keep independent histories and sibling plans intact', async () => {
    const before = await list(a)
    const [changed] = ok(await save(a, first.id, 1, { plan: plan(2040) }))
    assert.equal(changed.revision, 2)
    assert.deepEqual(changed.plan, plan(2040))
    assert.deepEqual(ok(await save(otherTab, first.id, 1, { plan: plan(2041) })), [])
    const [renamed] = ok(await save(a, first.id, 2, { name: 'Renamed route' }))
    assert.equal(renamed.name, 'Renamed route')
    assert.equal(renamed.revision, 3)
    assert.deepEqual(renamed.plan, changed.plan)
    assert.deepEqual((await list(a)).slice(1), before.slice(1))
    assert.deepEqual((await history(a)).map(h => [h.option_id, h.revision, h.plan]), [
      [first.id, 1, first.plan], [first.id, 2, changed.plan],
    ])
    assert.deepEqual(ok(await add(a, [six[0]])), [])
    assert.deepEqual(await byId(a, first.id), renamed)
  })

  await check('source identity, plan access and recovery are scoped to the signed-in account', async () => {
    const before = await list(a)
    const versions = await history(a)
    assert.deepEqual(await list(b), [])
    assert.deepEqual(await history(b), [])
    assert.ok((await add(b, [item(1)], a.id)).error)
    assert.ok((await b.db.from(OPTIONS).insert({ user_id: b.id, ...item(1) })).error)
    const [own] = ok(await add(b, [item(1)]))
    assert.equal(own.user_id, b.id)
    assert.notEqual(own.id, first.id)
    assert.deepEqual(await list(b), [own])
    assert.deepEqual(ok(await b.db.from(OPTIONS).update({ plan: plan(2050), revision: 4 }).eq('id', first.id).select()), [])
    assert.deepEqual(ok(await b.db.from(OPTIONS).delete().eq('id', first.id).select()), [])
    const attempt = await restore(b, first.id, 1, 3)
    assert.ok(attempt.error || attempt.data.length === 0)
    assert.deepEqual(await list(a), before)
    assert.deepEqual(await history(a), versions)
    assert.deepEqual(await list(b), [own])
  })

  await check('a restore creates a new version without changing name or sibling data', async () => {
    const [restored] = ok(await restore(a, first.id, 1, 3))
    assert.equal(restored.id, first.id)
    assert.equal(restored.revision, 4)
    assert.equal(restored.name, 'Renamed route')
    assert.deepEqual(restored.plan, first.plan)
    const versions = await history(a)
    assert.deepEqual(versions.map(h => h.revision), [1, 2, 3])
    assert.deepEqual(versions[2].plan, plan(2040))
    assert.deepEqual(ok(await restore(otherTab, first.id, 2, 3)), [])
    assert.deepEqual(ok(await remove(otherTab, first.id, 3)), [])
    assert.deepEqual(await byId(otherTab, first.id), restored)
    assert.deepEqual(await history(a), versions)
    assert.deepEqual(await byId(a, sibling.id), sibling)
  })

  await check('deleting one option removes its own history only and frees capacity', async () => {
    ok(await save(a, sibling.id, 1, { plan: plan(2042) }))
    const survivors = (await list(a)).filter(row => row.id !== first.id)
    assert.equal(ok(await remove(a, first.id, 4)).length, 1)
    assert.deepEqual(await list(a), survivors)
    assert.deepEqual((await history(a)).map(h => [h.option_id, h.plan]), [[sibling.id, sibling.plan]])
    assert.equal(ok(await add(a, [item(13)])).length, 1)
    assert.equal((await list(a)).length, 12)
    assert.equal((await list(b)).length, 1)
  })
}

try {
  await run()
} catch (error) {
  const code = typeof error.cause === 'string' && /^[A-Z0-9]{5,10}$/.test(error.cause) ? error.cause : 'check failed'
  console.error('FAIL', stage, code)
  process.exitCode = 1
} finally {
  const cleanup = await Promise.allSettled(created.map(async id => {
    ok(await admin.auth.admin.deleteUser(id))
    for (const table of [OPTIONS, HISTORY, primary, primaryHistory]) {
      assert.deepEqual(ok(await admin.from(table).select('user_id').eq('user_id', id)), [])
    }
  }))
  if (cleanup.some(result => result.status === 'rejected')) {
    console.error('FAIL temporary account deletion or cascade verification')
    process.exitCode = 1
  } else if (created.length) {
    console.log('PASS temporary accounts and their original and imported plans were removed')
    passed++
  }
}
if (!process.exitCode) console.log('Course options acceptance passed:', passed)

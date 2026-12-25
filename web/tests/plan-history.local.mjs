// Run with node web/tests/plan-history.local.mjs against the migrated local stack.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const url = process.env.UTSC_SUPABASE_URL
const publicKey = process.env.UTSC_SUPABASE_PUBLISHABLE_KEY
const serviceKey = process.env.UTSC_SUPABASE_SERVICE_ROLE_KEY
if (url !== 'http://127.0.0.1:55421' || !publicKey || !serviceKey) {
  console.error('Local course history tests require the isolated loopback endpoint and both local keys.')
  process.exit(2)
}

const client = key => createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: { fetch: (input, init) => fetch(input, { ...init, redirect: 'error' }) },
})
const admin = client(serviceKey)
const created = []
const HISTORY = 'course_plan_history'
const CURRENT = 'course_plans'
const fields = 'user_id,revision,plan'
let stage = 'setup'
let passed = 0

function ok({ data, error }) {
  if (error) throw new Error('Database operation failed', { cause: error.code })
  return data
}

async function check(name, run) {
  stage = name
  await run()
  passed++
  console.log('PASS', name)
}

async function login(email, password, id) {
  const db = client(publicKey)
  const { user } = ok(await db.auth.signInWithPassword({ email, password }))
  assert.equal(user.id, id)
  return { db, id }
}

async function account() {
  const email = 'utsc-history-' + randomUUID() + '@example.test'
  const password = 'Plan-' + randomUUID()
  const { user } = ok(await admin.auth.admin.createUser({ email, password, email_confirm: true }))
  created.push(user.id)
  return { ...await login(email, password, user.id), secondSession: () => login(email, password, user.id) }
}

const plan = year => ({
  version: 1, program: 'custom', startYear: year, years: 5, completed: ['CSCA08H3'],
  terms: { '1-winter': ['CSCA48H3'], '5-summer': [year % 2 ? 'STAB52H3' : 'MATB41H3'] },
  showSkills: year % 2 === 0,
})
const row = (actor, revision, year) => ({ user_id: actor.id, revision, plan: plan(year) })
const current = async actor => ok(await actor.db.from(CURRENT).select(fields).eq('user_id', actor.id).single())
const history = async actor => ok(await actor.db.from(HISTORY).select(fields + ',saved_at').order('revision'))
const update = (actor, expected, year) => actor.db.from(CURRENT)
  .update({ revision: expected + 1, plan: plan(year) }).eq('user_id', actor.id).eq('revision', expected).select(fields)
const restore = (actor, source, expected, owner = actor.id) => actor.db.rpc('restore_course_plan', {
  p_user_id: owner, p_source_revision: source, p_expected_revision: expected,
}).select(fields)

async function run() {
  const a = await account()
  const b = await account()
  const second = await a.secondSession()
  await check('new plans have no history', async () => {
    for (const [actor, year] of [[a, 2026], [b, 2020]]) {
      ok(await actor.db.from(CURRENT).insert({ user_id: actor.id, plan: plan(year) }))
      assert.deepEqual(await current(actor), row(actor, 1, year))
      assert.deepEqual(await history(actor), [])
    }
  })
  await check('two saves archive the exact prior plans and never the current plan', async () => {
    assert.deepEqual(ok(await update(a, 1, 2027)), [row(a, 2, 2027)])
    assert.deepEqual(ok(await update(a, 2, 2028)), [row(a, 3, 2028)])
    assert.deepEqual(ok(await update(b, 1, 2021)), [row(b, 2, 2021)])
    const rows = await history(a)
    assert.deepEqual(rows.map(({ saved_at, ...record }) => record), [row(a, 1, 2026), row(a, 2, 2027)])
    assert.ok(rows.every(item => Number.isFinite(Date.parse(item.saved_at))))
    assert.deepEqual(await current(a), row(a, 3, 2028))
  })
  await check('history is private, read-only, and scoped by the signed-in account', async () => {
    const before = await history(a)
    const other = await history(b)
    assert.equal(other.length, 1)
    assert.equal(other[0].user_id, b.id)
    assert.deepEqual(other[0].plan, plan(2020))
    for (const result of [
      await a.db.from(HISTORY).insert(row(a, 88, 2040)),
      await a.db.from(HISTORY).update({ plan: plan(2040) }).eq('user_id', a.id),
      await a.db.from(HISTORY).delete().eq('user_id', a.id),
    ]) assert.equal(result.error?.code, '42501')
    assert.equal((await restore(b, 1, 3, a.id)).error?.code, '42501')
    assert.deepEqual(await history(a), before)
    assert.deepEqual(await history(b), other)
    assert.deepEqual(await current(a), row(a, 3, 2028))
    assert.deepEqual(await current(b), row(b, 2, 2021))
  })
  await check('invalid updates leave no partial archives', async () => {
    const before = await history(a)
    for (const patch of [{ revision: 5 }, { revision: 4, plan: { version: 2 } }]) {
      const result = await a.db.from(CURRENT).update(patch).eq('user_id', a.id).eq('revision', 3)
      assert.equal(result.error?.code, '23514')
    }
    assert.deepEqual(await current(a), row(a, 3, 2028))
    assert.deepEqual(await history(a), before)
  })
  await check('restore creates a new revision, then the previous current plan can be restored', async () => {
    assert.deepEqual(ok(await restore(a, 1, 3)), [row(a, 4, 2026)])
    assert.deepEqual(await current(second), row(a, 4, 2026))
    assert.deepEqual(ok(await restore(second, 3, 4)), [row(a, 5, 2028)])
    assert.deepEqual(await current(a), row(a, 5, 2028))
    assert.deepEqual((await history(a)).map(x => x.revision), [1, 2, 3, 4])
  })
  await check('stale saves, stale restores and missing snapshots leave both tables unchanged', async () => {
    const before = await history(a)
    assert.deepEqual(ok(await update(second, 4, 2030)), [])
    assert.deepEqual(ok(await restore(second, 1, 4)), [])
    assert.deepEqual(ok(await restore(a, 99, 5)), [])
    assert.deepEqual(await current(a), row(a, 5, 2028))
    assert.deepEqual(await history(a), before)
  })
  await check('a concurrent save and restore from the same revision have exactly one winner', async () => {
    const [save, rollback] = (await Promise.all([update(a, 5, 2030), restore(second, 1, 5)])).map(ok)
    assert.equal(save.length + rollback.length, 1)
    assert.deepEqual(await current(a), row(a, 6, save.length ? 2030 : 2026))
    assert.deepEqual((await history(a)).map(x => x.revision), [1, 2, 3, 4, 5])
  })
  await check('retention keeps 20 snapshots per owner and restores the oldest at the boundary', async () => {
    for (let revision = 7; revision <= 27; revision++) {
      assert.deepEqual(ok(await update(a, revision - 1, 2020 + revision)), [row(a, revision, 2020 + revision)])
    }
    const before = await history(a)
    assert.deepEqual(before.map(x => x.revision), Array.from({ length: 20 }, (_, i) => i + 7))
    assert.deepEqual(ok(await restore(a, 6, 27)), [])
    assert.deepEqual(ok(await restore(a, 7, 27)), [row(a, 28, 2027)])
    const after = await history(a)
    assert.deepEqual(after.slice(0, 19), before.slice(1))
    assert.equal(after.length, 20)
    assert.equal(after[19].revision, 27)
    assert.deepEqual(after[19].plan, plan(2047))
    assert.deepEqual(await current(b), row(b, 2, 2021))
    assert.equal((await history(b)).length, 1)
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
    for (const table of [CURRENT, HISTORY]) {
      assert.deepEqual(ok(await admin.from(table).select('user_id').eq('user_id', id)), [])
    }
  }))
  if (cleanup.some(result => result.status === 'rejected')) {
    console.error('FAIL temporary account deletion or cascade verification')
    process.exitCode = 1
  } else if (created.length) {
    console.log('PASS temporary accounts removed, no current or history rows left')
    passed++
  }
}
if (!process.exitCode) console.log('Course history acceptance passed:', passed)

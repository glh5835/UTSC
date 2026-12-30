// Offline, disposable PostgreSQL gate. This runner will never accept a server URL,
// database name, credentials or existing PGDATA. Both arguments are LOCAL dependencies:
// node supabase/tests/event_notice_state.local.mjs <Postgres-bin-dir> <pg-node-module-dir>
// Requires PostgreSQL >=15 and node-postgres. No real Auth, users, email or network services.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync, realpathSync, mkdtempSync, writeFileSync, openSync, closeSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'

const [binArg, pgArg] = process.argv.slice(2)
assert(binArg && pgArg && path.isAbsolute(binArg) && path.isAbsolute(pgArg), 'Pass absolute paths to two local dependencies')
const binDir = realpathSync(binArg)
const { Client } = createRequire(import.meta.url)(realpathSync(pgArg))
const tmpRoot = realpathSync(os.tmpdir())
const tmp = mkdtempSync(path.join(tmpRoot, 'utsc-event-notice-qa-'))
const data = path.join(tmp, 'cluster'), pwFile = path.join(tmp, 'qa-pass.txt')
const password = randomBytes(32).toString('hex')
writeFileSync(pwFile, password+'\n', { mode:0o600 })
const ext = process.platform === 'win32' ? '.exe' : ''
// Ignore any PG* configuration inherited from the developer's shell.
const env = Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^PG/i.test(k)))
function run(exe,args) {
  // On Windows the long-lived postgres child can inherit capture pipes even after pg_ctl exits.
  const log=path.join(tmp,'qa-'+exe+'.log'), fd=openSync(log,'w')
  let r
  try {r=spawnSync(path.join(binDir,exe+ext), args, {stdio:['ignore',fd,fd],windowsHide:true,env,timeout:45000})}
  finally {closeSync(fd)}
  const output=readFileSync(log,'utf8')
  if(r.error || r.status!==0) throw Error(exe+' failed: '+(r.error?.message??'')+' '+output)
  return output
}
const reserve=net.createServer()
await new Promise((ok,no)=>{ reserve.once('error',no); reserve.listen(0,'127.0.0.1',ok) })
const port=reserve.address().port
await new Promise(ok=>reserve.close(ok))
const user='event_qa_owner'
const cfg={ host:'127.0.0.1',port,database:'postgres',user,password,ssl:false,connectionTimeoutMillis:3500,statement_timeout:15000 }
const A='19191919-1111-4171-8811-111111111111', B='19191919-2222-4272-8822-222222222222'
const zero={filter:{types:[],topics:[]},notify:true,seen:[],initialized:false}
const filter={types:['competition'],topics:['data_ai']}
const sql='select public.sync_event_notice_state($1::uuid,$2::jsonb,$3::boolean,$4::text[],$5::boolean) as result'
let started=false, admin, count=0
const eq=(a,b)=>{assert.deepEqual(a,b);count++}
async function blocked(p,code){await assert.rejects(p,e=>e.code===code);count++}
async function connect(){
  // Explicit host, password, port, user and database; additionally verify process data dir and loopback.
  const c=new Client(cfg); await c.connect()
  try {
    const row=(await c.query("select current_setting('data_directory') as dir, inet_server_addr()::text as addr, inet_server_port() as port, current_user as owner, current_database() as db")).rows[0]
    assert.equal(realpathSync(row.dir),realpathSync(data));assert.equal(row.addr,'127.0.0.1/32')
    assert.equal(row.port,port);assert.equal(row.owner,user);assert.equal(row.db,'postgres');return c
  } catch(e){await c.end();throw e}
}
async function as(role,identity,query,args=[]){
  assert(['authenticated','anon','service_role'].includes(role))
  const c=await connect()
  try {await c.query('begin');await c.query('set local role '+role)
    await c.query("select set_config('test.auth.sub',$1,true)",[identity??''])
    const result=await c.query(query,args);await c.query('commit');return result
  } finally {await c.end()}
}
async function rpc(id,patch={},expected=id){
  const r=await as('authenticated',id,sql,[expected,patch.filter??null,patch.notify??null,patch.seen??[],patch.initial??false])
  return r.rows[0].result
}
try {
  run('initdb',['-D',data,'-U',user,'--pwfile='+pwFile,'--auth=scram-sha-256','--encoding=UTF8','--no-locale'])
  // A fresh cluster with no inherited application DB; never start/stop an existing cluster.
  run('pg_ctl',['-D',data,'-l',path.join(tmp,'server.log'),'-w','-t','25','-o', '-h 127.0.0.1 -p '+port, 'start'])
  started=true; admin=await connect()
  await admin.query(`create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.auth.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`)
  await admin.query('insert into auth.users values ($1),($2)',[A,B])
  await admin.query(readFileSync(new URL('../migrations/20261230000100_event_notice_state.sql',import.meta.url),'utf8'))
  eq((await admin.query("select relrowsecurity from pg_class where oid='event_notice_private.accounts'::regclass")).rows[0].relrowsecurity,true)
  for(const role of ['anon','authenticated','service_role'])
    await blocked(as(role,A,'select * from event_notice_private.accounts'),'42501')
  for(const role of ['anon','service_role'])
    await blocked(as(role,A,sql,[A,null,null,[],false]),'42501')
  await blocked(rpc(null,{},A),'42501')
  await blocked(rpc(A,{},B),'42501')
  await blocked(rpc(A,{notify:false},B),'42501')
  eq(await rpc(A),zero);eq(await rpc(B),zero)
  eq((await admin.query('select count(*)::int as n from event_notice_private.accounts')).rows[0].n,0)
  // Two independent DB connections act as the same authenticated subject on different devices.
  eq(await rpc(A,{filter,initial:true}),{...zero,filter,initialized:true})
  eq((await rpc(A)).filter,filter)
  eq((await rpc(A,{filter:zero.filter,notify:false,seen:['x:old'],initial:true})).filter,filter)
  eq((await rpc(A)).seen,[])
  await Promise.all([rpc(A,{notify:false}),rpc(A,{filter:{types:[],topics:['community']}}),
    rpc(A,{seen:['x:1','x:1']}),rpc(A,{seen:['x:2','y:1']})])
  const state=await rpc(A)
  eq(state.notify,false);eq(state.filter,{types:[],topics:['community']});eq([...state.seen].sort(),['x:1','x:2','y:1'])
  eq(await rpc(B),zero)
  // B can independently acknowledge the same revision; it did not inherit A's mute, filters or marks.
  eq(await rpc(B,{seen:['x:1']}),{...zero,initialized:true,seen:['x:1']})
  for(const bad of [{types:['alien'],topics:[]},{types:[],topics:['oops']},{types:['talk','talk'],topics:[]},
      {types:'talk',topics:[]},{types:[],topics:[],unknown:1},{types:[]}])
    await blocked(rpc(A,{filter:bad}),'22023')
  for(const bad of [[''],['no-separator'],['a:'],[':2'],['bad\n:2'],['x:'+('x'.repeat(512))],Array(513).fill('x:1')])
    await blocked(rpc(A,{seen:bad}),'22023')
  for(let i=0;i<5;i++) await rpc(A,{seen:Array.from({length:512},(_,j)=>'e:'+(512*i+j))})
  const retained=(await rpc(A)).seen
  eq(retained.length,2048);eq(retained[0],'e:512');eq(retained.at(-1),'e:2559')
  // Contending first-device imports: exactly one wins all fields and both callers see that state.
  await admin.query('delete from auth.users where id=$1',[A]);eq((await admin.query('select count(*)::int as n from event_notice_private.accounts where user_id=$1',[A])).rows[0].n,0)
  eq((await rpc(B)).seen,['x:1']);await admin.query('insert into auth.users values ($1)',[A])
  const imports=await Promise.all([rpc(A,{filter,seen:['old:1'],notify:false,initial:true}),rpc(A,{filter:zero.filter,seen:['old:2'],notify:true,initial:true})])
  eq(imports[0],imports[1]);eq(imports[1],await rpc(A))
  console.log('PASS '+count+' assertions: fresh isolated '+run('postgres',['--version']).trim()+
    '; authenticated RPC, private-table ACL/RLS, same-account new sessions, cross-account isolation, concurrency, bounds, retention, import race, cascade')
} finally {
  await admin?.end()
  if(started)run('pg_ctl',['-D',data,'-w','-t','20','-m','fast','stop'])
  // Remove only this runner's unique generated directory after its own server stopped.
  const clean=realpathSync(tmp)
  assert.equal(path.dirname(clean),tmpRoot);assert.match(path.basename(clean),/^utsc-event-notice-qa-[a-zA-Z0-9]+$/)
  rmSync(clean,{recursive:true,force:false})
}
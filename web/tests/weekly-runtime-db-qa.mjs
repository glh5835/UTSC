import {readFileSync, realpathSync} from 'node:fs'
import {createRequire} from 'node:module'
import path from 'node:path'
import {randomUUID,createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const root=new URL('../../artifacts/weekly-runtime-qa/pg/',import.meta.url)
const temp=readFileSync(new URL('isolated-temp-root.txt',root),'utf8').replace(/^\uFEFF/,'').trim()
assert.match(temp,/^[A-Za-z]:\\Users\\[^\\]+\\AppData\\Local\\Temp\\utsc-weekly-pg-[0-9a-f-]+$/i)
const port=Number(readFileSync(new URL('synthetic-port.txt',root),'utf8').trim())
assert(Number.isInteger(port)&&port>1024&&port<65536)
const require=createRequire(new URL('client/package.json',root))
const {Client}=require('pg')
const cfg={host:'127.0.0.1',port,user:'weeklyqa_owner',password:readFileSync(path.join(temp,'synthetic-owner-password.txt'),'utf8').trim(),connectionTimeoutMillis:3000,statement_timeout:10000}
const norm=p=>realpathSync(p).replaceAll('\\','/').toLowerCase()
async function connect(database='postgres'){
 const c=new Client({...cfg,database}); await c.connect()
 const result=await c.query('select current_database() as db, current_user as u, current_setting(\'data_directory\') as dir, inet_server_addr()::text as addr, inet_server_port() as port')
 const a=result.rows[0]
 assert.equal(a.db,database);assert.equal(a.u,'weeklyqa_owner'); assert.equal(norm(a.dir),norm(path.join(temp,'cluster')));assert.equal(a.addr,'127.0.0.1/32');assert.equal(a.port,port)
 return c
}
const dbName='weeklyqa_'+randomUUID().replaceAll('-','').slice(0,20)
const admin=await connect()
try{
 await admin.query('create database '+dbName)
 let roles=(await admin.query("select rolname from pg_roles where rolname in ('anon','authenticated','service_role')")).rows.map(r=>r.rolname)
 for(const r of ['anon','authenticated','service_role']) if(!roles.includes(r)) await admin.query('create role '+r+' nologin'+(r==='service_role'?' bypassrls':''))
}finally{await admin.end()}
const c=await connect(dbName)
const migrationP0=new URL('../../supabase/migrations/20261228000200_weekly_subscription_p0.sql',import.meta.url)
const migrationP1=new URL('../../supabase/migrations/20261228000300_weekly_delivery_p1.sql',import.meta.url)
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222'
const claims=(uuid,email)=>JSON.stringify({sub:uuid,email,role:'authenticated'})
const result=(res)=>res.rows[0]?.out
async function callAs(role,who,email,sql,args=[]){
 const client=await connect(dbName)
 try{await client.query('begin');await client.query('set local role '+role); await client.query("select set_config('request.jwt.claims',$1,true)",[who?claims(who,email):'{}']);const r=await client.query(sql,args);await client.query('commit');return r}
 finally{await client.end()}
}
async function blocked(promise,code){await assert.rejects(promise,e=>e.code===code)}
try{
 await c.query(`create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
 grant usage on schema auth to anon,authenticated,service_role;
 grant execute on function auth.jwt(),auth.uid() to anon,authenticated,service_role;
 `)
 await c.query('insert into auth.users values ($1,$2,now()),($3,$4,null)',[A,'a@example.invalid',B,'b@example.invalid'])
 await c.query(readFileSync(migrationP0,'utf8'))
 const p0=await c.query('select collection_enabled,delivery_mode from weekly_private.settings')
 assert.deepEqual(p0.rows,[{collection_enabled:false,delivery_mode:'off'}])
 await blocked(callAs('anon',null,null,'select public.weekly_subscription_read()'), '42501')
 await blocked(callAs('authenticated',A,'a@example.invalid','select * from weekly_private.subscriptions'),'42501')
 const read=async (id,email)=>result(await callAs('authenticated',id,email,'select public.weekly_subscription_read() out'))
 const consent=async (id,email,on=true,locale='en')=>result(await callAs('authenticated',id,email,'select public.weekly_subscription_set_enabled($1,$2,$3) out',[on,locale,'weekly-v1']))
 assert.equal((await read(A,'a@example.invalid')).enabled,false)
 await blocked(consent(A,'a@example.invalid'),'42501')
 await c.query('update weekly_private.settings set collection_enabled=true')
 await blocked(consent(B,'b@example.invalid'),'42501')
 assert.equal((await consent(A,'a@example.invalid',true,'fr')).enabled,true)
 assert.equal((await read(B,'b@example.invalid')).enabled,false)
 await blocked(consent(A,'stale@example.invalid'),'42501')
 await c.query('update auth.users set email=$1 where id=$2',['new-a@example.invalid',A])
 assert.equal((await read(A,'new-a@example.invalid')).enabled,false)
 await blocked(consent(A,'a@example.invalid'),'42501')
 assert.equal((await consent(A,'new-a@example.invalid')).enabled,true)
 await c.query('delete from auth.users where id=$1',[A])
 assert.equal((await c.query('select count(*)::int from weekly_private.subscriptions where user_id=$1',[A])).rows[0].count,0)
 console.log('P0 isolated physical PG migration / ACL / synthetic consent, off, cross-account, address-change and deletion tests PASS')
 if(process.argv.includes('--p1') || process.argv.includes('--http')) {await c.query(readFileSync(migrationP1,'utf8'));console.log('P1 physical PG migration applied to synthetic-only DB'); if(process.argv.includes('--http')) await runHttp(); else await runP1() }
 console.log('Synthetic QA database',dbName,'port',port)
}finally{await c.end()}

async function runP1(){
 const read=async (id,email)=>result(await callAs('authenticated',id,email,'select public.weekly_subscription_read() out'))
 const consent=async (id,email,on=true,locale='en')=>result(await callAs('authenticated',id,email,'select public.weekly_subscription_set_enabled($1,$2,$3) out',[on,locale,'weekly-v1']))
 const hash=text=>createHash('sha256').update(text).digest('hex')
 const site='https://weekly-qa.example.invalid',supa='https://supabase-qa.example.invalid',sender='weekly@example.invalid',unsubscribe=supa+'/functions/v1/weekly-unsubscribe'
 const ids=Array.from({length:6},()=>randomUUID()).sort(),names=ids.map((_,i)=>'qa-'+i+'@example.invalid')
 const week=(await c.query('select weekly_private.target_week()::text as w')).rows[0].w
 for(const [instant,want] of [['2026-12-28T14:59:59Z',false],['2026-12-28T15:00:00Z',true],['2026-12-30T15:00:00Z',false],['2026-03-09T13:59:59Z',false],['2026-03-09T14:00:00Z',true],['2026-03-11T14:00:00Z',false]]) assert.equal(result(await c.query('select weekly_private.in_dispatch_window($1::timestamptz) out',[instant])),want)
 const expiry=(await c.query("select (now()+interval '180 days')::text as exp")).rows[0].exp
 assert.deepEqual((await c.query('select live_enabled,target,delivery_mode from weekly_private.settings')).rows,[{live_enabled:false,target:null,delivery_mode:'off'}])
 assert.equal(result(await c.query('select weekly_private.trigger_runner() out')),null)
 const rpc=async(name,args=[])=>{assert.match(name,/^weekly_[a-z_]+$/);return result(await callAs('service_role',null,null,'select public.'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') out',args))}
 await blocked(callAs('authenticated',B,'b@example.invalid','select public.weekly_runner_context($1)',['0'.repeat(64)]),'42501')
 await blocked(callAs('service_role',null,null,'select * from weekly_private.deliveries'),'42501')
 for(let i=0;i<ids.length;i++){
  await c.query('insert into auth.users values($1,$2,now())',[ids[i],names[i]])
  assert.equal((await consent(ids[i],names[i],true,i===0?'zh':'en')).enabled,true)
  await c.query("insert into weekly_private.allowlist(user_id,verified_address_digest) values($1,decode($2,'hex'))",[ids[i],hash(names[i])])
 }
 const schemas=Object.fromEntries(['bundle','common','manifest','market-job','skill','course','resource','opportunity','organizer'].map(k=>[k,'a'.repeat(64)]))
 const ds='2.0.20261228041415',bundle='b'.repeat(64), inventory='c'.repeat(64), commit='d'.repeat(40), contract='e'.repeat(40)
 const approval=(await c.query(`insert into weekly_private.approved_releases(target,week_start,dataset_version,bundle_sha256,inventory_sha256,code_commit,contract_commit,schema_sha256s,posting_from,posting_to,site_origin,supabase_origin,artifact_url,template_version,sender,unsubscribe_origin,approval_reference)
 values('staging',$1,$2,$3,$4,$5,$6,$7,$1::date,$1::date+6,$8,$9,$10,'qa-v1',$11,$12,'isolated fixture') returning id`,[week,ds,bundle,inventory,commit,contract,JSON.stringify(schemas),site,supa,site+'/releases/'+ds+'-'+bundle+'/bundle.json',sender,unsubscribe])).rows[0].id
 await c.query(`create schema net;create table net.qa_capture(url text,body jsonb,headers jsonb,timeout_ms int);
 create function net.http_post(url text,body jsonb,headers jsonb,timeout_milliseconds integer) returns bigint language plpgsql as $$ begin insert into net.qa_capture values(url,body,headers,timeout_milliseconds); return 1; end $$`)
 await c.query("update weekly_private.settings set target='staging',delivery_mode='live',live_enabled=true,collection_enabled=true,sender=$1,site_origin=$2,supabase_origin=$3,unsubscribe_origin=$4,runner_endpoint=$5,max_attempts_per_issue=10,max_attempts_per_day=10",[sender,site,supa,unsubscribe,supa+'/functions/v1/weekly-dispatch'])
 const run=result(await c.query('select weekly_private.trigger_runner() out'));assert.ok(run)
 assert.equal(result(await c.query('select weekly_private.trigger_runner() out')),null)
 const caps=(await c.query('select * from net.qa_capture')).rows
 assert.equal(caps.length,1);assert.equal(caps[0].url,supa+'/functions/v1/weekly-dispatch');assert.deepEqual(Object.keys(caps[0].body),['ticket']);assert.match(caps[0].body.ticket,/^[a-f0-9]{64}$/);assert.deepEqual(caps[0].headers,{'Content-Type':'application/json'})
 const race=await Promise.all([rpc('weekly_runner_context',[hash(caps[0].body.ticket)]),rpc('weekly_runner_context',[hash(caps[0].body.ticket)])]);assert.equal(race.filter(Boolean).length,1)
 const ctx=race.find(Boolean);const {run_id,mode,issue_id,...pin}=ctx;assert.equal(run_id,run);assert.equal(mode,'live');assert.equal(issue_id,null)
 assert.equal(await rpc('weekly_runner_context',[hash(caps[0].body.ticket)]),null)
 await blocked(rpc('weekly_issue_register',[run,JSON.stringify({...pin,bundle_sha256:'f'.repeat(64)})]),'22023')
 const issue=await rpc('weekly_issue_register',[run,JSON.stringify(pin)]);assert.ok(issue);assert.equal(await rpc('weekly_issue_register',[run,JSON.stringify(pin)]),issue)
 await blocked(c.query('update weekly_private.approved_releases set bundle_sha256=$1 where id=$2',['f'.repeat(64),approval]),'55000')
 assert.equal((await rpc('weekly_candidates',[run,issue,10])).length,ids.length)
 const rows=[]
 for(let i=0;i<ids.length;i++){
  const d=randomUUID(),token=hash('fixture-'+d),link=unsubscribe+'?token='+token
  const body=JSON.stringify({from:sender,to:[names[i]],subject:'QA-'+i,html:'<p>'+link+'</p>',text:link,headers:{'List-Unsubscribe':'<'+link+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'},tags:[{name:'delivery_id',value:d}]})
  const args=[run,issue,ids[i],d,body,hash(body),hash(token),expiry,i===0?'zh':'en']
  if(!i){const invalid=JSON.stringify({...JSON.parse(body),to:['wrong@example.invalid']});assert.equal(await rpc('weekly_delivery_enqueue',[run,issue,ids[i],d,invalid,hash(invalid),hash(token),expiry,'zh']),null)}
  if(!i){await callAs('authenticated',ids[0],names[0],'select public.weekly_subscription_set_locale($1)',['fr']);assert.equal(await rpc('weekly_delivery_enqueue',args),null);await callAs('authenticated',ids[0],names[0],'select public.weekly_subscription_set_locale($1)',['zh'])}
  assert.equal(await rpc('weekly_delivery_enqueue',args),d);assert.equal(await rpc('weekly_delivery_enqueue',args),d);rows.push({d,token,body})
 }
 const claims=(await Promise.all([rpc('weekly_delivery_claim',[run,issue,2]),rpc('weekly_delivery_claim',[run,issue,2]),rpc('weekly_delivery_claim',[run,issue,2])])).flat()
 assert.equal(claims.length,ids.length);assert.equal(new Set(claims.map(x=>x.delivery_id)).size,ids.length)
 const claimFor=i=>claims.find(x=>x.delivery_id===rows[i].d)
 const authorize=cl=>rpc('weekly_delivery_authorize',[run,cl.delivery_id,cl.lease_id])
 const complete=(cl,outcome,id=null,retry=null)=>rpc('weekly_delivery_complete',[run,cl.delivery_id,cl.lease_id,outcome,id,retry])
 assert.equal(await rpc('weekly_unsubscribe_check',[hash(rows[1].token)]),true);assert.equal((await read(ids[1],names[1])).enabled,true)
 assert.equal(await rpc('weekly_unsubscribe_post',[hash(rows[1].token)]),true);assert.equal(await authorize(claimFor(1)),null);assert.equal((await read(ids[1],names[1])).enabled,false)
 assert.equal(await rpc('weekly_unsubscribe_post',[hash(rows[1].token)]),true)
 const cl0=claimFor(0),dtos=await Promise.all([authorize(cl0),authorize(cl0)]);assert.equal(dtos.filter(Boolean).length,1)
 const first=dtos.find(Boolean);assert.equal(first.payload_text,rows[0].body);assert.equal(first.idempotency_key,'weekly-'+rows[0].d)
 assert.equal(await complete(cl0,'ambiguous'),'retry');assert.equal(await complete(cl0,'ambiguous'),'retry')
 assert.equal((await c.query('select attempts from weekly_private.issue_budget where issue_id=$1',[issue])).rows[0].attempts,1)
 await callAs('authenticated',ids[0],names[0],'select public.weekly_subscription_set_locale($1)',['fr'])
 await c.query("update weekly_private.deliveries set next_retry_at=now()-interval '1 second' where id=$1",[rows[0].d])
 const retry=(await rpc('weekly_delivery_claim',[run,issue,1]))[0];assert.equal(retry.delivery_id,rows[0].d)
 const second=await authorize(retry);assert.equal(second.payload_text,first.payload_text);assert.equal(second.idempotency_key,first.idempotency_key);assert.equal(second.attempt_count,2)
 assert.equal(await complete(retry,'accepted','qa-provider-a'),'accepted')
 assert.equal(await rpc('weekly_delivery_webhook',['fixture-event-1',rows[0].d,'qa-provider-a','complained',new Date().toISOString()]),true)
 assert.equal(await rpc('weekly_delivery_webhook',['fixture-event-1',rows[0].d,'qa-provider-a','complained',new Date().toISOString()]),true)
 assert.equal(await rpc('weekly_delivery_webhook',['fixture-event-2',rows[0].d,'qa-provider-a','delivered',new Date().toISOString()]),true)
 assert.equal((await c.query('select status from weekly_private.deliveries where id=$1',[rows[0].d])).rows[0].status,'suppressed')
 assert.equal(await rpc('weekly_delivery_webhook',['a'.repeat(256),null,'qa-provider-a','delivered',new Date().toISOString()]),true)
 assert.equal(await rpc('weekly_delivery_webhook',['a'.repeat(257),null,'qa-provider-a','delivered',new Date().toISOString()]),false)
 assert.equal(await rpc('weekly_delivery_webhook',['fixture-event-3',rows[5].d,'qa-provider-a','delivered',new Date().toISOString()]),false)
 await c.query('update auth.users set email=$1 where id=$2',['changed@example.invalid',ids[2]]);assert.equal(await authorize(claimFor(2)),null);assert.equal(await rpc('weekly_unsubscribe_post',[hash(rows[2].token)]),false)
 await c.query('delete from auth.users where id=$1',[ids[2]]);assert.equal((await c.query('select count(*)::int from weekly_private.deliveries where user_id=$1',[ids[2]])).rows[0].count,0)
 await c.query('update weekly_private.settings set max_attempts_per_issue=2');assert.equal(await authorize(claimFor(3)),null)
 assert.equal((await c.query('select attempts from weekly_private.issue_budget where issue_id=$1',[issue])).rows[0].attempts,2)
 await c.query('update weekly_private.settings set max_attempts_per_issue=10')
 const cl4=claimFor(4);assert.ok(await authorize(cl4));assert.equal(await complete(cl4,'ambiguous'),'retry')
 await c.query("update weekly_private.deliveries set first_attempt_at=now()-interval '24 hours',next_retry_at=now()-interval '1 second' where id=$1",[rows[4].d])
 assert.deepEqual(await rpc('weekly_delivery_claim',[run,issue,1]),[]);assert.equal((await c.query('select status from weekly_private.deliveries where id=$1',[rows[4].d])).rows[0].status,'unknown')
 await c.query('update weekly_private.settings set max_attempts_per_day=3')
 assert.equal(await authorize(claimFor(5)),null)
 assert.equal((await c.query("select attempts from weekly_private.day_budget where utc_day=(now() at time zone 'UTC')::date")).rows[0].attempts,3)
 assert.equal((await c.query('select attempts from weekly_private.issue_budget where issue_id=$1',[issue])).rows[0].attempts,3)
 assert.equal((await c.query('select status from weekly_private.deliveries where id=$1',[rows[5].d])).rows[0].status,'skipped')
 await c.query("update weekly_private.settings set delivery_mode='off',live_enabled=false");await blocked(authorize(claimFor(5)),'42501')
 await blocked(callAs('service_role',null,null,'select weekly_private.purge_terminal_payloads()'),'42501')
 await c.query("update weekly_private.deliveries set updated_at=now()-interval '25 hours',authorized_at=now()-interval '25 hours',completed_at=now()-interval '25 hours' where id=$1",[rows[0].d])
 assert.equal(result(await c.query('select weekly_private.purge_terminal_payloads() out')),1)
 const purged=(await c.query('select payload_text,payload_sha256,payload_purged_at,status from weekly_private.deliveries where id=$1',[rows[0].d])).rows[0];assert.equal(purged.payload_text,null);assert.equal(purged.payload_sha256,hash(rows[0].body));assert.ok(purged.payload_purged_at);assert.equal(purged.status,'suppressed')
 assert.equal(await rpc('weekly_unsubscribe_check',[hash(rows[0].token)]),true)
 console.log('P1 real PG: ACL, off, immutable release, ticket race/replay, three-way lease claims, double authorize, unsubscribe GET/POST check, deletion/address change, frozen retry, events replay/suppression, independent issue/day budget, unknown 24h PASS')
}

async function runHttp(){
 const {createWeeklyRunner,priorTorontoWeek,inIssuanceWindow,sha256Text}=await import('../../supabase/functions/_shared/weekly-runtime.ts')
 const {createServiceRpc,createResendProvider,createWeeklyUnsubscribe,createWeeklyWebhook}=await import('../../supabase/functions/_shared/weekly-http.ts')
 const {prepareWeeklyIssue}=await import('../../supabase/functions/_shared/weekly-render.generated.mjs')
 const {createServer}=await import('node:http')
 const {createHmac,randomBytes}=await import('node:crypto')
 const {once}=await import('node:events')
 assert.equal(inIssuanceWindow(new Date('2026-03-09T13:59:59Z')),false);assert.equal(inIssuanceWindow(new Date('2026-03-09T14:00:00Z')),true)
 assert.equal(inIssuanceWindow(new Date('2026-12-28T14:59:59Z')),false);assert.equal(inIssuanceWindow(new Date('2026-12-28T15:00:00Z')),true)
 const now=()=>new Date(), week=priorTorontoWeek(now())
 assert(inIssuanceWindow(now()),'physical integration requires current approved test window; no system clock changes')
 const src=new URL('../../../utsc-dot-desktop-home-refine-20261228/artifacts/home-refine-qa/',import.meta.url)
 const input=readFileSync(new URL('staging-bundle.json',src))
 assert.equal(createHash('sha256').update(input).digest('hex'),'2ec620f1b5512431cdc69b55b717e367e01750b97c2e4c9b2579d88c76e2fe76')
 const publicBundle=JSON.parse(input.toString('utf8')), names=['bundle','common','manifest','market-job','skill','course','resource','opportunity','organizer']
 const schemaBytes=Object.fromEntries(names.map(k=>[k,readFileSync(new URL('schemas/'+k+'.schema.json',src))]))
 const schemas=Object.fromEntries(names.map(k=>[k,JSON.parse(schemaBytes[k].toString('utf8'))]))
 assert.equal(prepareWeeklyIssue(publicBundle,schemas,now()),null,'actual published bundle lacks completed week')
 // Deliberately synthetic fixture in memory, never replaces approved package or real data.
 const synthetic=structuredClone(publicBundle);synthetic.market_jobs=[];synthetic.manifest.sample_count=0
 synthetic.manifest.posting_from=week.from;synthetic.manifest.posting_to=week.to
 const preflight=prepareWeeklyIssue(synthetic,schemas,now());assert.ok(preflight,'production AJV/cross-record checks must accept fixture')
 for(const lang of ['en','zh','fr']){const m=preflight.render(lang,'https://fixture.supabase.co/functions/v1/weekly-unsubscribe?token='+'a'.repeat(64),{siteOrigin:'https://weekly-qa.example.invalid',supabaseOrigin:'https://fixture.supabase.co',senderIdentity:'QA only',contactAddress:'Fixture postal address'});assert(m.text.includes('0')&&m.html.includes('0'))}
 const bytes=Buffer.from(JSON.stringify(synthetic)),sha=data=>createHash('sha256').update(data).digest('hex')
 const site='https://weekly-qa.example.invalid',supa='https://fixture.supabase.co',sender='weekly@example.invalid',unsub=supa+'/functions/v1/weekly-unsubscribe'
 const recipient='local-recipient@example.invalid',id=randomUUID()
 await c.query('insert into auth.users values($1,$2,now())',[id,recipient])
 assert.equal(result(await callAs('authenticated',id,recipient,'select public.weekly_subscription_set_enabled(true,$1,$2) out',['zh','weekly-v1'])).enabled,true)
 await c.query("insert into weekly_private.allowlist(user_id,verified_address_digest) values($1,decode($2,'hex'))",[id,sha(recipient)])
 const receipt={target:'staging',supabaseOrigin:supa,datasetVersion:synthetic.manifest.dataset_version,bundleSha256:sha(bytes),inventorySha256:'c'.repeat(64),codeCommit:'d'.repeat(40),contractCommit:'e'.repeat(40)}
 const artifact='/releases/'+receipt.datasetVersion+'-'+receipt.bundleSha256+'/bundle.json'
 const schemaHashes=Object.fromEntries(names.map(k=>[k,sha(schemaBytes[k])]))
 await c.query(`insert into weekly_private.approved_releases(target,week_start,dataset_version,bundle_sha256,inventory_sha256,code_commit,contract_commit,schema_sha256s,posting_from,posting_to,site_origin,supabase_origin,artifact_url,template_version,sender,unsubscribe_origin,approval_reference)
 values('staging',$1,$2,$3,$4,$5,$6,$7,$1::date,$1::date+6,$8,$9,$10,'qa-v1',$11,$12,'local synthetic test only')`,[week.from,receipt.datasetVersion,receipt.bundleSha256,receipt.inventorySha256,receipt.codeCommit,receipt.contractCommit,JSON.stringify(schemaHashes),site,supa,site+artifact,sender,unsub])
 await c.query(`create schema net;create table net.qa_capture(id bigserial,url text,body jsonb,headers jsonb,timeout_ms int);
 create function net.http_post(url text,body jsonb,headers jsonb,timeout_milliseconds integer) returns bigint language plpgsql as $$ begin insert into net.qa_capture(url,body,headers,timeout_ms) values(url,body,headers,timeout_milliseconds); return 1; end $$`)
 await c.query("update weekly_private.settings set target='staging',delivery_mode='live',live_enabled=true,collection_enabled=true,sender=$1,site_origin=$2,supabase_origin=$3,unsubscribe_origin=$4,runner_endpoint=$5",[sender,site,supa,unsub,supa+'/functions/v1/weekly-dispatch'])
 const config={target:'staging',siteOrigin:site,supabaseOrigin:supa,sender,senderIdentity:'QA only',contactAddress:'Fixture postal address',liveEnabled:true,allowedAddressDigests:[sha(recipient)],templateVersion:'qa-v1',batchSize:1}
 let local,runner,unsubscribe,webhook
 const providerRequests=[],rpcTrace=[];let providerResponse=429;let publishedReceipt=receipt
 const rpcNames=new Set(['weekly_runner_context','weekly_issue_register','weekly_candidates','weekly_delivery_enqueue','weekly_delivery_claim','weekly_delivery_authorize','weekly_delivery_complete','weekly_unsubscribe_check','weekly_unsubscribe_post','weekly_delivery_webhook'])
 const serviceKey='local-synthetic-service-test',key='re_fixture_not_real_token';const signingBytes=randomBytes(32),secret='whsec_'+signingBytes.toString('base64')
 const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname
  try{
   const body=Buffer.concat(await Array.fromAsync(req))
   if(path==='/provider'){
    assert.equal(req.method,'POST');assert.equal(req.headers.authorization,'Bearer '+key)
    providerRequests.push({body:body.toString('utf8'),key:req.headers['idempotency-key']})
    res.writeHead(providerResponse,{'content-type':'application/json',...(providerResponse===429?{'retry-after':'1'}:{})});res.end(providerResponse===429?'{}':'{"id":"local-fixture-provider-id"}');return
   }
   if(path.startsWith('/rpc/')){
    const n=path.slice(5);assert(rpcNames.has(n));rpcTrace.push(n);assert.equal(req.headers.authorization,'Bearer '+serviceKey)
    const args=JSON.parse(body.toString('utf8')), keys=Object.keys(args);assert(keys.every(x=>/^p_[a-z0-9_]+$/.test(x)))
    const query='select public.'+n+'('+keys.map((k,i)=>k+' => $'+(i+1)).join(',')+') out'
    const vals=keys.map(k=>typeof args[k]==='object'&&args[k]!==null?JSON.stringify(args[k]):args[k])
    const r=result(await callAs('service_role',null,null,query,vals))
    res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(r));return
   }
   if(path==='/data/deployment.json'){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(publishedReceipt));return}
   if(path==='/data'+artifact){res.writeHead(200,{'content-type':'application/json'});res.end(bytes);return}
   if(path.startsWith('/data/contracts/2.0.0/schemas/')){const k=path.split('/').at(-1).replace('.schema.json','');assert(k in schemaBytes);res.writeHead(200,{'content-type':'application/json'});res.end(schemaBytes[k]);return}
   const route=path==='/dispatch'?runner:path==='/unsubscribe'?unsubscribe:path==='/webhook'?webhook:null
   if(!route){res.writeHead(404);res.end();return}
   const request=new Request(local+req.url,{method:req.method,headers:req.headers,...(req.method==='GET'||req.method==='HEAD'?{}:{body})})
   const answer=await route(request);res.writeHead(answer.status,Object.fromEntries(answer.headers));res.end(Buffer.from(await answer.arrayBuffer()))
  }catch(err){console.error('Local QA bridge failure',path,err?.code??err?.name);res.writeHead(500);res.end('fixture failed')}
 })
 server.listen(0,'127.0.0.1');await once(server,'listening');local='http://127.0.0.1:'+server.address().port
 const http=async(url,init)=>{
  let dest
  if(url=== 'https://api.resend.com/emails')dest=local+'/provider'
  else if(url.startsWith(supa+'/rest/v1/rpc/')&&rpcNames.has(url.slice((supa+'/rest/v1/rpc/').length)))dest=local+'/rpc/'+url.slice((supa+'/rest/v1/rpc/').length)
  else if(url===site+'/deployment.json'||url===site+artifact||names.some(k=>url===site+'/contracts/2.0.0/schemas/'+k+'.schema.json'))dest=local+'/data'+url.slice(site.length)
  else throw Error('Blocked non-local logical destination')
  assert(dest.startsWith(local+'/'));const v=await fetch(dest,{...init,redirect:'error'})
  return new Response(v.status===204?null:await v.arrayBuffer(),{status:v.status,headers:v.headers})
 }
 const rpc=createServiceRpc(supa,serviceKey,http),provider=createResendProvider(key,http,now,true)
 runner=createWeeklyRunner(config,rpc,http,prepareWeeklyIssue,provider,now);unsubscribe=createWeeklyUnsubscribe(rpc);webhook=createWeeklyWebhook(secret,rpc,now)
 const issueTicket=async()=>{const out=result(await c.query('select weekly_private.trigger_runner() out'));assert.ok(out);return (await c.query('select body from net.qa_capture order by id desc limit 1')).rows[0].body.ticket}
 const dispatch=async ticket=>fetch(local+'/dispatch',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({ticket})})
 const nextWake=()=>c.query("update weekly_private.runner_tickets set run_expires_at=now()-interval '1 second',expires_at=now()-interval '1 second'")
 try{
  const disabled=createResendProvider(key,http,now);assert.equal((await disabled('{}','weekly-'+randomUUID())).outcome,'permanent');assert.equal(providerRequests.length,0)
  const t0=await issueTicket();publishedReceipt={...receipt,target:'production'}
  const b0=await dispatch(t0);assert.equal(b0.status,409);assert.equal(providerRequests.length,0)
  await nextWake();publishedReceipt=receipt
  const t1=await issueTicket(),r1=await dispatch(t1);assert.equal(r1.status,200);const j1=await r1.json();assert.equal(j1.retried,1);assert.equal(providerRequests.length,1)
  const oldRequest=providerRequests[0],payload=JSON.parse(oldRequest.body)
  assert.deepEqual(payload.to,[recipient]);assert.match(payload.headers['List-Unsubscribe'],/^<https:\/\/fixture\.supabase\.co\/functions\/v1\/weekly-unsubscribe\?token=[a-f0-9]{64}>$/)
  const tok=payload.headers['List-Unsubscribe'].slice(1,-1).split('token=')[1]
  const scanner=await fetch(local+'/unsubscribe?token='+tok);assert.equal(scanner.status,200)
  assert.equal((await c.query('select enabled from weekly_private.subscriptions where user_id=$1',[id])).rows[0].enabled,true)
  const malformed=await fetch(local+'/unsubscribe?token='+tok,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:'List-Unsubscribe=One-Click&List-Unsubscribe=One-Click'});assert.equal(malformed.status,400)
  await callAs('authenticated',id,recipient,'select public.weekly_subscription_set_locale($1)',['fr'])
  await nextWake();await c.query("update weekly_private.deliveries set next_retry_at=now()-interval '1 second' where user_id=$1",[id]);providerResponse=200
  // A mismatched receipt for the already registered dataset cannot drain even the frozen queue.
  publishedReceipt={...receipt,bundleSha256:'f'.repeat(64)}
  const sameWrong=await issueTicket();assert.equal((await dispatch(sameWrong)).status,409);assert.equal(providerRequests.length,1)
  await nextWake()
  // A recognized later release may drain the existing immutable retry, never register or enqueue.
  publishedReceipt={...receipt,datasetVersion:'2.0.20991231235959',bundleSha256:'f'.repeat(64),inventorySha256:'a'.repeat(64)}
  const traceBefore=rpcTrace.length
  const t2=await issueTicket();const r2=await dispatch(t2);assert.equal(r2.status,200);const j2=await r2.json();assert.equal(j2.accepted,1);assert.equal(providerRequests.length,2);assert.deepEqual(providerRequests[1],oldRequest)
  assert(!rpcTrace.slice(traceBefore).includes('weekly_issue_register'))
  assert(!rpcTrace.slice(traceBefore).includes('weekly_delivery_enqueue'))
  assert.equal((await c.query('select count(*)::int as n from weekly_private.deliveries')).rows[0].n,1)
  assert.equal((await dispatch(t2)).status,403);assert.equal(providerRequests.length,2)
  const delivery=payload.tags[0].value
  const event=(kind)=>JSON.stringify({type:kind,created_at:now().toISOString(),data:{email_id:'local-fixture-provider-id',tags:{delivery_id:delivery}}})
  async function eventReq(kind,valid=true,eventId=randomUUID(),ts=Math.floor(Date.now()/1000)){
   const raw=event(kind),sig=createHmac('sha256',signingBytes).update(eventId+'.'+ts+'.'+raw).digest('base64')
   return fetch(local+'/webhook',{method:'POST',headers:{'svix-id':eventId,'svix-timestamp':String(ts),'svix-signature':'v1,'+(valid?sig:Buffer.alloc(32).toString('base64'))},body:raw})
  }
  assert.equal((await eventReq('email.complained',false)).status,401)
  assert.equal((await eventReq('email.complained',true,randomUUID(),Math.floor(Date.now()/1000)-301)).status,401)
  const same=randomUUID();assert.equal((await eventReq('email.complained',true,same)).status,204);assert.equal((await eventReq('email.complained',true,same)).status,204)
  assert.equal((await eventReq('email.delivered')).status,204)
  assert.equal((await c.query('select status from weekly_private.deliveries where id=$1',[delivery])).rows[0].status,'suppressed')
  const form=new FormData();form.append('List-Unsubscribe','One-Click');form.append('extra','bad')
  assert.equal((await fetch(local+'/unsubscribe?token='+tok,{method:'POST',body:form})).status,400)
  assert.equal((await fetch(local+'/unsubscribe?token='+tok,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:'List-Unsubscribe=One-Click'})).status,200)
  assert.equal((await c.query('select enabled from weekly_private.subscriptions where user_id=$1',[id])).rows[0].enabled,false)
  assert.equal(providerRequests.length,2)
  console.log('Integrated E2E real loopback HTTP: real AJV/renderer + real PG RPC Stub + fake Resend; disabled gate, wrong-pin block, same-version wrong hash rejected, newer receipt frozen-only drain, 429 retry byte-identical, ticket replay, signed/stale/duplicate/late webhook, GET read-only and POST scanner defenses PASS. Fake provider only.')
 } finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
}

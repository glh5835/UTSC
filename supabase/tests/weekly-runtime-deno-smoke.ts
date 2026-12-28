// Loopback only, no env permission, no actual database or provider.
import { createWeeklyUnsubscribe, createResendProvider } from '../functions/_shared/weekly-http.ts'
import { sha256Text } from '../functions/_shared/weekly-runtime.ts'
const token='a'.repeat(64);const digest=await sha256Text(token)
let checks=0,changes=0,providerCalls=0
const unsubscribe=createWeeklyUnsubscribe(async (name,args)=>{
  if(args.p_token_digest!==digest)return false
  if(name==='weekly_unsubscribe_check'){checks++;return true}
  if(name==='weekly_unsubscribe_post'){changes++;return true}
  throw new Error('unexpected RPC')
})
const controller=new AbortController()
const server=Deno.serve({hostname:'127.0.0.1',port:0,signal:controller.signal,onListen:()=>{}},unsubscribe)
const url='http://127.0.0.1:'+server.addr.port+'/?token='+token
function assert(ok:unknown){if(!ok)throw new Error('Deno smoke check failed')}
try{
  const read=await fetch(url);assert(read.status===200);await read.text();assert(checks===1&&changes===0)
  const multipart=new FormData();multipart.set('List-Unsubscribe','One-Click')
  assert((await fetch(url,{method:'POST',body:multipart})).status===200);assert(changes===1)
  assert((await fetch(url,{method:'POST',body:new URLSearchParams({'List-Unsubscribe':'One-Click'})})).status===200);assert(changes===2)
  multipart.append('unsupported',new Blob(['x']),'fixture.txt')
  assert((await fetch(url,{method:'POST',body:multipart})).status===400);assert(changes===2)
  const provider=createResendProvider('re_fixture_only',async()=>{providerCalls++;throw new Error('no provider permitted')})
  assert((await provider('{}','weekly-123e4567-e89b-42d3-a456-426614174000')).outcome==='permanent'&&providerCalls===0)
  console.log('Deno loopback smoke PASS: GET read-only, multipart/urlencoded unsubscribe, file rejection, disabled provider.')
}finally{controller.abort();await server.finished}

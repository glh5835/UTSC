import { readBounded, resendEndpoint, sha256Text, type Http, type Rpc, type Provider, type ProviderResult } from './weekly-runtime.ts'

const enc=new TextEncoder()
const dec=new TextDecoder('utf-8',{fatal:true})
const rpcNames=new Set(['weekly_runner_context','weekly_issue_register','weekly_candidates','weekly_delivery_enqueue','weekly_delivery_claim','weekly_delivery_authorize','weekly_delivery_complete','weekly_unsubscribe_check','weekly_unsubscribe_post','weekly_delivery_webhook'])
const tokenPattern=/^[a-f0-9]{64}$/
const uuidPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const okId=(x:unknown):x is string=>typeof x==='string'&&/^[\w-]{1,128}$/.test(x)

export function createServiceRpc(origin:string,key:string,http:Http):Rpc {
  let u:URL
  try{u=new URL(origin)}catch{throw new Error('invalid service origin')}
  if(u.origin!==origin||u.protocol!=='https:'||!u.hostname.endsWith('.supabase.co')||!key||/[\r\n]/.test(key))throw new Error('invalid server configuration')
  return async(name,args)=>{
    if(!rpcNames.has(name))throw new Error('unknown weekly RPC')
    const res=await http(origin+'/rest/v1/rpc/'+name,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{'content-type':'application/json',apikey:key,authorization:'Bearer '+key},body:JSON.stringify(args)})
    if(!res.ok)throw new Error('weekly RPC rejected')
    const bytes=await readBounded(res,2_000_000)
    return bytes.length?JSON.parse(dec.decode(bytes)):null
  }
}
function retryAfterSeconds(value:string|null,now:Date):number|undefined{
  if(!value)return undefined
  if(/^\d+$/.test(value.trim())){const n=Number(value.trim());return Number.isSafeInteger(n)&&n<=2_147_483_647?n:undefined}
  const date=Date.parse(value)
  if(!Number.isFinite(date))return undefined
  return Math.min(2_147_483_647,Math.max(0,Math.ceil((date-now.getTime())/1000)))
}
/** Deployable Resend API transport. No default network or key. Independent
 * operator gate is false unless explicitly supplied by the Edge runtime. */
export function createResendProvider(apiKey:string,http:Http,clock=()=>new Date(),enabled=false):Provider {
  return async(payloadText,idempotencyKey):Promise<ProviderResult>=>{
    if(!enabled||!/^re_[A-Za-z0-9_-]{8,}$/.test(apiKey)||!/^weekly-[a-f0-9-]{36}$/i.test(idempotencyKey)||
      !uuidPattern.test(idempotencyKey.slice(7))||payloadText.length>1_000_000)return {outcome:'permanent'}
    try{
      const res=await http(resendEndpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
        headers:{'content-type':'application/json',authorization:'Bearer '+apiKey,'Idempotency-Key':idempotencyKey},body:payloadText})
      if(res.status>=200&&res.status<300){
        const body=JSON.parse(dec.decode(await readBounded(res,64_000)))
        return object(body)&&okId(body.id)?{outcome:'accepted',providerId:body.id}:{outcome:'ambiguous'}
      }
      if(res.status===429)return {outcome:'retry',retryAfterSeconds:retryAfterSeconds(res.headers.get('retry-after'),clock())}
      if([400,401,403,404,405,410,413,415,422].includes(res.status))return {outcome:'permanent'}
      return {outcome:'ambiguous'}
    }catch{return {outcome:'ambiguous'}}
  }
}

const plain=(status:number,text:string)=>new Response(text,{status,headers:{'content-type':'text/plain;charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'}})
const page=(status:number,html:string)=>new Response('<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>UTSC Navigator Weekly</title><main>'+html+'</main></html>',{status,
  headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}})
export function createWeeklyUnsubscribe(rpc:Rpc) {
  return async(req:Request):Promise<Response>=>{
    const url=new URL(req.url), params=url.searchParams
    const tokens=params.getAll('token')
    if(tokens.length!==1||Array.from(params.keys()).length!==1||!tokenPattern.test(tokens[0]))return page(400,'<p>Invalid link / 链接无效 / Lien invalide.</p>')
    if(req.method!=='GET'&&req.method!=='POST')return plain(405,'Method not allowed')
    const digest=await sha256Text(tokens[0])
    try{
      if(req.method==='GET'){
        // Read-only. Mail scanners following the link never change consent.
        const known=await rpc('weekly_unsubscribe_check',{p_token_digest:digest})
        if(known!==true)return page(400,'<p>Invalid or expired link / 链接无效或过期 / Lien invalide ou expiré. Use account preferences or contact the sender.</p>')
        return page(200,'<h1>Unsubscribe / 退订 / Se désabonner</h1><p>Confirm that weekly emails should stop. 请确认停止周报邮件。 Confirmez l’arrêt de l’infolettre.</p><form method="post"><input type="hidden" name="List-Unsubscribe" value="One-Click"><button type="submit">Confirm / 确认 / Confirmer</button></form>')
      }
      const contentType=req.headers.get('content-type')??''
      const mime=contentType.split(';')[0].trim().toLowerCase()
      if(mime!=='application/x-www-form-urlencoded'&&mime!=='multipart/form-data')return plain(415,'Unsupported request')
      let fields:URLSearchParams|FormData
      try {
        const body=await readBounded(req,mime==='multipart/form-data'?4096:256)
        fields=mime==='multipart/form-data'
          ?await new Response(body,{headers:{'content-type':contentType}}).formData()
          :new URLSearchParams(dec.decode(body))
      }catch{return plain(400,'Invalid request')}
      const entries=Array.from(fields.entries())
      if(entries.length!==1||entries[0][0]!=='List-Unsubscribe'||entries[0][1]!=='One-Click')return plain(400,'Invalid request')
      const stopped=await rpc('weekly_unsubscribe_post',{p_token_digest:digest})
      if(stopped!==true)return page(400,'<p>Invalid or expired link / 链接无效或过期 / Lien invalide ou expiré.</p>')
      return page(200,'<h1>Unsubscribed / 已退订 / Désabonné</h1><p>No further weekly emails will be authorized. Emails already submitted cannot be recalled. 后续周报停止发送，已交付的邮件无法撤回。 Les envois déjà transmis ne peuvent être rappelés.</p>')
    }catch{return plain(503,'Temporarily unavailable')}
  }
}
function base64Bytes(s:string){
  if(!/^[A-Za-z0-9+/]+={0,2}$/.test(s)||s.length>1024)throw new Error('invalid base64')
  const raw=atob(s);return Uint8Array.from(raw,c=>c.charCodeAt(0))
}
export async function verifySvix(secret:string,headers:Headers,raw:string,now:Date):Promise<boolean>{
  try{
    if(!secret.startsWith('whsec_'))return false
    const keyBytes=base64Bytes(secret.slice(6))
    if(keyBytes.byteLength<16)return false
    const id=headers.get('svix-id'),ts=headers.get('svix-timestamp'),sig=headers.get('svix-signature')
    if(!id||!/^[a-zA-Z0-9_.-]{1,256}$/.test(id)||!ts||!/^\d{1,12}$/.test(ts)||!sig||sig.length>2048||Math.abs(now.getTime()/1000-Number(ts))>300)return false
    const key=await crypto.subtle.importKey('raw',keyBytes,{name:'HMAC',hash:'SHA-256'},false,['verify'])
    const signed=enc.encode(id+'.'+ts+'.'+raw)
    const signatures=sig.split(/\s+/).slice(0,10)
    for(const candidate of signatures){
      if(!candidate.startsWith('v1,'))continue
      try{if(await crypto.subtle.verify('HMAC',key,base64Bytes(candidate.slice(3)),signed))return true}catch{/* invalid signature */}
    }
    return false
  }catch{return false}
}
const kinds:Record<string,string>={'email.sent':'accepted','email.delivered':'delivered','email.bounced':'bounced','email.complained':'complained','email.suppressed':'suppressed','email.failed':'failed'}
export function createWeeklyWebhook(secret:string,rpc:Rpc,clock=()=>new Date()){
  return async(req:Request):Promise<Response>=>{
    if(req.method!=='POST')return plain(405,'Method not allowed')
    try{
      const raw=dec.decode(await readBounded(req,128_000));const now=clock()
      if(!await verifySvix(secret,req.headers,raw,now))return plain(401,'Invalid signature')
      const parsed=JSON.parse(raw)
      if(!object(parsed)||typeof parsed.type!=='string')return plain(400,'Invalid event')
      const kind=kinds[parsed.type]
      if(!kind)return new Response(null,{status:204,headers:{'cache-control':'no-store'}})
      if(!object(parsed.data)||!okId(parsed.data.email_id)||typeof parsed.created_at!=='string'||
         !Number.isFinite(Date.parse(parsed.created_at))||Date.parse(parsed.created_at)>now.getTime()+300_000)return plain(400,'Invalid event')
      let deliveryId:unknown=null
      const tags=parsed.data.tags
      if(object(tags)&&'delivery_id' in tags)deliveryId=tags.delivery_id
      else if(Array.isArray(tags)){
        const candidates=tags.filter(x=>object(x)&&x.name==='delivery_id')
        if(candidates.length>1)return plain(400,'Invalid event')
        deliveryId=candidates.length===1?candidates[0].value:null
      }
      if(deliveryId!==null&&(typeof deliveryId!=='string'||!uuidPattern.test(deliveryId)))return plain(400,'Invalid event')
      const stored=await rpc('weekly_delivery_webhook',{p_event_id:req.headers.get('svix-id'),p_delivery_id:deliveryId,
        p_provider_id:parsed.data.email_id,p_kind:kind,p_occurred_at:new Date(parsed.created_at).toISOString()})
      return stored===true?new Response(null,{status:204,headers:{'cache-control':'no-store'}}):plain(503,'Retry later')
    }catch{return plain(503,'Retry later')}
  }
}

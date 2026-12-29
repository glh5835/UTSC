/** Edge runtime core. Network, clock, secrets and privileged RPC are injectable
 * for local integration tests. No implicit provider transport or environment. */
export type Target = 'staging' | 'production'
export type Locale = 'zh' | 'en' | 'fr'
export type Rpc = (name: string, args: Record<string, unknown>) => Promise<unknown>
export type Http = (url: string, init?: RequestInit) => Promise<Response>
export const schemaFiles = ['bundle','common','manifest','market-job','skill','course','resource','opportunity','organizer'].map(name => name + '.schema.json')
export const resendEndpoint = 'https://api.resend.com/emails'
const shaPattern = /^[a-f0-9]{64}$/
const gitPattern = /^[a-f0-9]{40}$/
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const tokenPattern = shaPattern
const emailPattern = /^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })

export interface RunContext {
  run_id: string; target: Target; mode: 'off' | 'dry_run' | 'live'; week_start: string;
  dataset_version: string; bundle_sha256: string; inventory_sha256: string;
  code_commit: string; contract_commit: string; posting_from: string; posting_to: string;
  site_origin: string; artifact_url: string; supabase_origin: string;
  schema_sha256s: Record<string,string>; template_version: string; sender: string;
  unsubscribe_origin: string; issue_id: string | null;
}
export interface RunnerConfig {
  target: Target; siteOrigin: string; supabaseOrigin: string; sender: string; senderIdentity: string;
  contactAddress: string; liveEnabled: boolean; allowedAddressDigests: readonly string[];
  templateVersion: string; batchSize: number;
}
export interface PreparedIssue {
  from: string; to: string;
  render(lang: Locale, unsubscribeUrl: string, config: RunnerConfig): { subject: string; html: string; text: string };
}
export type PrepareIssue = (bundle: unknown, schemas: Record<string, unknown>, now: Date) => PreparedIssue | null
export interface ProviderResult { outcome: 'accepted' | 'ambiguous' | 'retry' | 'permanent'; providerId?: string; retryAfterSeconds?: number }
export type Provider = (payloadText: string, idempotencyKey: string) => Promise<ProviderResult>

export function hex(bytes: Uint8Array) { return Array.from(bytes, x => x.toString(16).padStart(2,'0')).join('') }
export async function sha256Text(text: string) { return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)))) }
export async function sha256Bytes(bytes: Uint8Array<ArrayBuffer>) { return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))) }
const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const locale = (x: unknown): x is Locale => x === 'zh' || x === 'en' || x === 'fr'
const uuid = (x: unknown): x is string => typeof x === 'string' && uuidPattern.test(x)
const sha = (x: unknown): x is string => typeof x === 'string' && shaPattern.test(x)
const canonicalDay = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)
  && Number.isFinite(Date.parse(x)) && new Date(x + 'T00:00:00Z').toISOString().slice(0,10) === x
const approvedOrigin = (x: string) => {
  try { const u = new URL(x); return u.protocol === 'https:' && u.origin === x && !u.username && !u.password
    && u.hostname.includes('.') && !u.hostname.endsWith('.localhost') && !/^[\d.]+$/.test(u.hostname) } catch { return false }
}
export function priorTorontoWeek(now: Date) {
  const day = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
  const d = new Date(day + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay()+6)%7 - 1)
  const to = d.toISOString().slice(0,10)
  d.setUTCDate(d.getUTCDate()-6)
  return { from:d.toISOString().slice(0,10), to }
}
/** Proposed operational window, Toronto local time. Cron ticks are UTC wakeups. */
export function inIssuanceWindow(now: Date) {
  const date = new Intl.DateTimeFormat('en-US',{timeZone:'America/Toronto',weekday:'short',hour:'2-digit',hourCycle:'h23'}).formatToParts(now)
  const day = date.find(p=>p.type==='weekday')?.value
  const hour = Number(date.find(p=>p.type==='hour')?.value)
  return day === 'Tue' || (day === 'Mon' && hour >= 10) || (day === 'Wed' && hour < 10)
}
export async function readBounded(response: Response | Request, max: number): Promise<Uint8Array<ArrayBuffer>> {
  const declared = response.headers.get('content-length')
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared)>max)) throw new Error('body limit')
  if (!response.body) return new Uint8Array(0)
  const reader = response.body.getReader(); const chunks: Uint8Array[]=[]; let total=0
  try {
    for (;;) { const item=await reader.read(); if(item.done) break; total+=item.value.byteLength
      if(total>max){await reader.cancel();throw new Error('body limit')} chunks.push(item.value) }
  } finally { reader.releaseLock() }
  const all=new Uint8Array(total); let offset=0
  for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.byteLength}
  return all
}
async function fetchBytes(http: Http, url: string, max: number) {
  const res=await http(url,{method:'GET',redirect:'error',signal:AbortSignal.timeout(8000),headers:{Accept:'application/json'}})
  if(!res.ok || (res.url && res.url!==url)) throw new Error('approved resource unavailable')
  return readBounded(res,max)
}
function scope(ctx: unknown, config: RunnerConfig, now: Date): RunContext | null {
  if(!record(ctx) || !uuid(ctx.run_id) || (ctx.mode!=='live' && ctx.mode!=='dry_run') || ctx.target!==config.target ||
    !approvedOrigin(config.siteOrigin) || !approvedOrigin(config.supabaseOrigin) ||
    ctx.site_origin!==config.siteOrigin || ctx.supabase_origin!==config.supabaseOrigin ||
    typeof ctx.dataset_version!=='string' || !/^2\.0\.\d{14}$/.test(ctx.dataset_version) ||
    !sha(ctx.bundle_sha256) || !sha(ctx.inventory_sha256) ||
    typeof ctx.code_commit!=='string' || !gitPattern.test(ctx.code_commit) ||
    typeof ctx.contract_commit!=='string' || !gitPattern.test(ctx.contract_commit) ||
    ctx.template_version!==config.templateVersion || ctx.sender!==config.sender ||
    !emailPattern.test(config.sender) || !config.senderIdentity.trim() || !config.contactAddress.trim() ||
    ctx.unsubscribe_origin!==config.supabaseOrigin+'/functions/v1/weekly-unsubscribe' ||
    !canonicalDay(ctx.week_start) || !canonicalDay(ctx.posting_from) || !canonicalDay(ctx.posting_to) ||
    !(ctx.issue_id===null || uuid(ctx.issue_id)) || !record(ctx.schema_sha256s) ||
    Object.keys(ctx.schema_sha256s).length!==schemaFiles.length || !schemaFiles.every(f=>sha((ctx.schema_sha256s as Record<string,unknown>)[f.replace('.schema.json','')])) ||
    !Number.isInteger(config.batchSize) || config.batchSize<1 || config.batchSize>10 ||
    config.allowedAddressDigests.length>50 || !config.allowedAddressDigests.every(sha)) return null
  const week=priorTorontoWeek(now)
  if(ctx.week_start!==week.from || ctx.posting_from>week.from || ctx.posting_to<week.to ||
    ctx.artifact_url!==config.siteOrigin+'/releases/'+ctx.dataset_version+'-'+ctx.bundle_sha256+'/bundle.json') return null
  return ctx as unknown as RunContext
}
class NewerApprovedSiteRelease extends Error {}
export async function loadApprovedIssue(ctx: RunContext, http: Http, prepare: PrepareIssue, now: Date) {
  const receipt=JSON.parse(decoder.decode(await fetchBytes(http,ctx.site_origin+'/deployment.json',32_768)))
  if(!record(receipt)||receipt.target!==ctx.target||receipt.supabaseOrigin!==ctx.supabase_origin||
    receipt.contractCommit!==ctx.contract_commit||typeof receipt.datasetVersion!=='string'||!/^2\.0\.\d{14}$/.test(receipt.datasetVersion)||
    !sha(receipt.bundleSha256)||!sha(receipt.inventorySha256)||typeof receipt.codeCommit!=='string'||!gitPattern.test(receipt.codeCommit)) throw new Error('receipt mismatch')
  // DB context explicitly retains the approved old issue/pin. A recognized
  // newer dataset on the exact same environment and contract permits only its
  // already frozen queue; never create replacement content from the new site.
  if(receipt.datasetVersion>ctx.dataset_version&&ctx.issue_id)throw new NewerApprovedSiteRelease('newer release, frozen queue only')
  if(receipt.datasetVersion!==ctx.dataset_version||receipt.bundleSha256!==ctx.bundle_sha256||
    receipt.inventorySha256!==ctx.inventory_sha256||receipt.codeCommit!==ctx.code_commit) throw new Error('receipt mismatch')
  const bytes=await fetchBytes(http,ctx.artifact_url,20*1024*1024)
  if(await sha256Bytes(bytes)!==ctx.bundle_sha256) throw new Error('bundle mismatch')
  const bundle=JSON.parse(decoder.decode(bytes))
  if(!record(bundle)||!record(bundle.manifest)||bundle.manifest.dataset_version!==ctx.dataset_version||
     bundle.manifest.schema_version!=='2.0.0'||bundle.manifest.run_status!=='complete') throw new Error('manifest mismatch')
  const schemas:Record<string,unknown>={}
  await Promise.all(schemaFiles.map(async file=>{
    const b=await fetchBytes(http,ctx.site_origin+'/contracts/2.0.0/schemas/'+file,512_000)
    if(await sha256Bytes(b)!==ctx.schema_sha256s[file.replace('.schema.json','')]) throw new Error('schema mismatch')
    schemas[file]=JSON.parse(decoder.decode(b))
  }))
  const issue=prepare(bundle,schemas,now); const week=priorTorontoWeek(now)
  if(!issue||issue.from!==week.from||issue.to!==week.to) throw new Error('incomplete week')
  return issue
}
const response = (status:number, body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'}})
const allowed = async (address:unknown, config:RunnerConfig) => typeof address==='string' && emailPattern.test(address)
  && config.allowedAddressDigests.includes(await sha256Text(address))
const expired = (first:string,now:Date) => !Number.isFinite(Date.parse(first)) || now.getTime()-Date.parse(first)>=24*60*60*1000 || Date.parse(first)>now.getTime()

export function createWeeklyRunner(config:RunnerConfig,rpc:Rpc,http:Http,prepare:PrepareIssue,provider:Provider,clock=()=>new Date()) {
  return async (req:Request):Promise<Response>=>{
    if(req.method!=='POST') return response(405,{status:'method'})
    let ticket:string
    try {
      const body=JSON.parse(decoder.decode(await readBounded(req,512)))
      if(!record(body)||Object.keys(body).length!==1||typeof body.ticket!=='string'||!tokenPattern.test(body.ticket)) return response(400,{status:'invalid'})
      ticket=body.ticket
    } catch { return response(400,{status:'invalid'}) }
    let run:RunContext|null
    const now=clock()
    try{ run=scope(await rpc('weekly_runner_context',{p_ticket_digest:await sha256Text(ticket)}),config,now) }
    catch{return response(503,{status:'unavailable'})}
    if(!run||!inIssuanceWindow(now)) return response(403,{status:'not-authorized'})
    if(run.mode==='live'&&(!config.liveEnabled||!config.allowedAddressDigests.length)) return response(403,{status:'disabled'})
    let issue:PreparedIssue|null=null
    let dataBlocked=false, frozenOnly=false
    try{issue=await loadApprovedIssue(run,http,prepare,now)}catch(error){dataBlocked=true; frozenOnly=error instanceof NewerApprovedSiteRelease && !!run.issue_id}
    if(run.mode==='dry_run') return response(dataBlocked?409:200,{status:dataBlocked?'data-blocked':'dry-run',sent:0})
    if(!issue&&!frozenOnly) return response(409,{status:'data-blocked',sent:0})
    let issueId=run.issue_id
    let enqueued=0,accepted=0,retried=0,unknown=0,failed=0,skipped=0
    const started=Date.now()
    const timeLeft=()=>Date.now()-started<35_000
    try{
      if(!issueId){
        const registered=await rpc('weekly_issue_register',{p_run_id:run.run_id,p_release:Object.fromEntries(Object.entries(run).filter(([k])=>!['run_id','mode','issue_id'].includes(k)))})
        if(!uuid(registered))return response(409,{status:'registration-blocked',sent:0})
        issueId=registered
      }
      if(issue&&timeLeft()){
        const candidates=await rpc('weekly_candidates',{p_run_id:run.run_id,p_issue_id:issueId,p_limit:config.batchSize})
        if(!Array.isArray(candidates)||candidates.length>config.batchSize)throw new Error('candidate contract')
        for(const item of candidates){
          if(!timeLeft())break
          if(!record(item)||!uuid(item.user_id)||!locale(item.locale)||!await allowed(item.address,config)){skipped++;continue}
          const address=item.address as string;const deliveryId=crypto.randomUUID()
          const token=hex(crypto.getRandomValues(new Uint8Array(32)))
          const unsubscribe=run.unsubscribe_origin+'?token='+token
          const message=issue.render(item.locale,unsubscribe,config)
          const payload=JSON.stringify({from:run.sender,to:[address],subject:message.subject,html:message.html,text:message.text,
            headers:{'List-Unsubscribe':'<'+unsubscribe+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'},
            tags:[{name:'delivery_id',value:deliveryId}]})
          const outcome=await rpc('weekly_delivery_enqueue',{p_run_id:run.run_id,p_issue_id:issueId,p_user_id:item.user_id,
            p_delivery_id:deliveryId,p_payload_text:payload,p_payload_sha256:await sha256Text(payload),
            p_token_digest:await sha256Text(token),p_expires_at:new Date(now.getTime()+365*86400000).toISOString(),p_locale:item.locale})
          if(uuid(outcome))enqueued++;else skipped++
        }
      }
      if(!timeLeft())return response(200,{status:'yield',enqueued,accepted,retried,unknown,failed,skipped,dataBlocked})
      const claims=await rpc('weekly_delivery_claim',{p_run_id:run.run_id,p_issue_id:issueId,p_limit:1})
      if(!Array.isArray(claims)||claims.length>1)throw new Error('claim contract')
      // One claimed attempt per wake keeps lease and ephemeral Edge runtime bounded.
      for(const claim of claims){
        if(!record(claim)||!uuid(claim.delivery_id)||!uuid(claim.lease_id))throw new Error('claim contract')
        if(!timeLeft())break
        const dto=await rpc('weekly_delivery_authorize',{p_run_id:run.run_id,p_delivery_id:claim.delivery_id,p_lease_id:claim.lease_id})
        if(!record(dto)){skipped++;continue}
        let outcome:ProviderResult={outcome:'permanent'}
        try{
          if(dto.delivery_id!==claim.delivery_id||dto.lease_id!==claim.lease_id||
            typeof dto.payload_text!=='string'||encoder.encode(dto.payload_text).byteLength>262144||!sha(dto.payload_sha256)||
            await sha256Text(dto.payload_text)!==dto.payload_sha256||dto.idempotency_key!=='weekly-'+claim.delivery_id||
            typeof dto.first_attempt_at!=='string'||expired(dto.first_attempt_at,clock())) throw new Error('frozen payload invalid')
          const saved=JSON.parse(dto.payload_text)
          if(!record(saved)||saved.from!==config.sender||!Array.isArray(saved.to)||saved.to.length!==1||
            !await allowed(saved.to[0],config)||typeof saved.subject!=='string'||/[\r\n]/.test(saved.subject)||
            typeof saved.html!=='string'||typeof saved.text!=='string'||!record(saved.headers)||
            saved.headers['List-Unsubscribe-Post']!=='List-Unsubscribe=One-Click'||typeof saved.headers['List-Unsubscribe']!=='string'||
            !saved.headers['List-Unsubscribe'].startsWith('<'+run.unsubscribe_origin+'?token=')||
            !Array.isArray(saved.tags)||saved.tags.length!==1||!record(saved.tags[0])||saved.tags[0].name!=='delivery_id'||saved.tags[0].value!==claim.delivery_id)
            throw new Error('frozen payload invalid')
          const token=saved.headers['List-Unsubscribe'].slice(1,-1).split('?token=')[1]
          if(!tokenPattern.test(token)||saved.headers['List-Unsubscribe']!=='<'+run.unsubscribe_origin+'?token='+token+'>'||
             !saved.html.includes(run.unsubscribe_origin+'?token='+token)||!saved.text.includes(run.unsubscribe_origin+'?token='+token))throw new Error('frozen unsubscribe invalid')
          if(!config.liveEnabled||!inIssuanceWindow(clock()))throw new Error('live gate closed')
          try{outcome=await provider(dto.payload_text,dto.idempotency_key)}catch{outcome={outcome:'ambiguous'}}
        }catch{/* invalid frozen payload closes delivery; never enters provider */}
        const state=await rpc('weekly_delivery_complete',{p_run_id:run.run_id,p_delivery_id:claim.delivery_id,p_lease_id:claim.lease_id,
          p_outcome:outcome.outcome==='retry'?'rate-limited':outcome.outcome==='permanent'?'permanent-rejection':outcome.outcome,p_provider_id:outcome.providerId??null,p_retry_after_seconds:outcome.retryAfterSeconds??null})
        if(state==='accepted'||state==='delivered')accepted++
        else if(state==='retry')retried++
        else if(state==='unknown')unknown++
        else if(state==='failed'||state==='suppressed')failed++
        else skipped++
      }
    }catch{return response(503,{status:'runner-retry-later',enqueued,accepted,retried,unknown,failed,skipped,dataBlocked})}
    return response(200,{status:'completed',enqueued,accepted,retried,unknown,failed,skipped,dataBlocked})
  }
}

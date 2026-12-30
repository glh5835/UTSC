// Local-only trusted edition endpoint prototype. No Cloudflare binding/deployment.
// Production integration must supply readSealedObject using a dedicated immutable store.
const TARGETS = new Set(['staging', 'production']);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
const HASH40 = /^[a-f0-9]{40}$/;
const HASH64 = /^[a-f0-9]{64}$/;
const MAX_BYTES = 1024 * 1024;
const SEAL_WINDOW = 300000;
const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Toronto',
  year:'numeric', month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',
  second:'2-digit',hourCycle:'h23'});
const exact = (v,keys)=>v!==null && typeof v==='object' && !Array.isArray(v) &&
  Object.keys(v).length===keys.length && keys.every(k=>Object.hasOwn(v,k));
function iso(value) {
  if(typeof value!=='string' || !ISO.test(value)) return NaN;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString() ===
    (value.includes('.') ? value : value.replace('Z','.000Z')) ? ms : NaN;
}
function evidenceKey(value){
  if(typeof value!=='string')return null;
  const m=value.match(/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/);
  if(!m||!Number.isFinite(iso(m[1]+'Z')))return null;
  return m[1]+'.'+(m[2]??'').padEnd(9,'0');
}
function currentEditionId(clock) {
  const p=Object.fromEntries(parts.formatToParts(new Date(clock)).map(x=>[x.type,x.value]));
  const d=new Date([p.year,p.month,p.day].join('-')+'T00:00:00Z');
  const sinceMonday=(d.getUTCDay()+6)%7;
  d.setUTCDate(d.getUTCDate()-(sinceMonday<3?sinceMonday:sinceMonday-3));
  return d.toISOString().slice(0,10);
}
export function cutoffFor(day) {
  if(typeof day!=='string'||!DATE.test(day)) return NaN;
  const d = new Date(day+'T00:00:00.000Z');
  if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==day||![1,4].includes(d.getUTCDay())) return NaN;
  // Toronto midnight is UTC 04:00 or 05:00 in the supported civil calendar.
  for(let off=3;off<=6;off++){
    const n=+d+off*3600000;
    const p=Object.fromEntries(parts.formatToParts(new Date(n)).map(x=>[x.type,x.value]));
    if([p.year,p.month,p.day].join('-')===day && p.hour==='00'&&p.minute==='00'&&p.second==='00') return n;
  }
  return NaN;
}
export function validateManifest(m,target,id) {
  const t = cutoffFor(id);
  if(!TARGETS.has(target)||!Number.isFinite(t)) return false;
  if(!exact(m,['schema_version','target','edition_id','cutoff_at','previous_edition_id','bootstrap','source_pin','source_code_commit','members'])||
     m.schema_version!==1||m.target!==target||m.edition_id!==id||m.cutoff_at!==new Date(t).toISOString().replace('.000Z','Z')||
     typeof m.bootstrap!=='boolean'||typeof m.source_code_commit!=='string'||!HASH40.test(m.source_code_commit)||!Array.isArray(m.members)||m.members.length>20000) return false;
  if(m.bootstrap ? m.previous_edition_id!==null : !(cutoffFor(m.previous_edition_id)<t)) return false;
  const p=m.source_pin;
  if(!exact(p,['datasetVersion','contractCommit','archiveSha256','bundleSha256','inventorySha256'])||
    typeof p.datasetVersion!=='string'||!/^[1-9]\d*\.\d+\.\d+$/.test(p.datasetVersion)||
    typeof p.contractCommit!=='string'||!HASH40.test(p.contractCommit)||![p.archiveSha256,p.bundleSha256,p.inventorySha256].every(x=>typeof x==='string'&&HASH64.test(x))) return false;
  const ids=new Set();
  for(const row of m.members){
    if(!exact(row,['opportunity_id','first_admitted_edition','first_published_at','evidence_available_at'])||
       typeof row.opportunity_id!=='string'||!row.opportunity_id.trim()||row.opportunity_id.trim()!==row.opportunity_id||/\p{Cc}/u.test(row.opportunity_id)||new TextEncoder().encode(row.opportunity_id).length>256||
       ids.has(row.opportunity_id)) return false;
    ids.add(row.opportunity_id);
    if(row.first_admitted_edition===null){
      if(row.first_published_at!==null||row.evidence_available_at!==null) return false;
    }else {
      const a=cutoffFor(row.first_admitted_edition),p=evidenceKey(row.first_published_at),e=evidenceKey(row.evidence_available_at);
      if(m.bootstrap||!(a<=t)||!p||!e||p>e||e>=evidenceKey(new Date(a).toISOString()) || (a!==t&&!(a<=cutoffFor(m.previous_edition_id)))) return false;
    }
  }
  return true;
}
function unavailable(method,status=404){
  return new Response(method==='HEAD'?null:'Edition unavailable', {status,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff'}});
}
/** readSealedObject is an injection point, not a client-supplied source.
 * It must return trustworthy immutable object metadata + exact stored bytes.
 * The writer proves approved deployment receipt, source pin, eligible IDs,
 * first admission history and durable evidence availability before storage.
 * No fallback to current package or arbitrary URL, and no write methods. */
export async function serveEdition(request,{target,readSealedObject,now=()=>new Date()}){
  if(!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405,headers:{Allow:'GET, HEAD','Cache-Control':'no-store'}});
  const url=new URL(request.url);
  const match=/^\/event-editions\/v1\/(\d{4}-\d{2}-\d{2})\.json$/.exec(url.pathname);
  if(!match||url.search||!TARGETS.has(target)||typeof readSealedObject!=='function') return unavailable(request.method);
  const id=match[1],cutoff=cutoffFor(id),clock=+now();
  if(!Number.isFinite(cutoff)||!Number.isFinite(clock)||clock<cutoff||currentEditionId(clock)!==id) return unavailable(request.method);
  try{
    const object=await readSealedObject(`event-editions/v1/${target}/${id}.json`);
    if(!object||!(object.bytes instanceof Uint8Array)||object.bytes.length>MAX_BYTES) return unavailable(request.method);
    const created=iso(object.uploadedAt);
    if(!(created>=cutoff && created<cutoff+SEAL_WINDOW && created<=clock)) return unavailable(request.method);
    const body=new TextDecoder('utf-8',{fatal:true}).decode(object.bytes);
    const parsed=JSON.parse(body);
    if(!validateManifest(parsed,target,id)) return unavailable(request.method);
    return new Response(request.method==='HEAD'?null:object.bytes,{status:200,headers:{
      'Content-Type':'application/json; charset=utf-8','X-Career-Prereq-Edition':'sealed-v1',
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }catch{return unavailable(request.method)}
}

/** Read-only operator/CI candidate generator. No DB, mail, signing-off or config writes. */
import { readFile, stat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { prepareWeeklyIssue } from '../../supabase/functions/_shared/weekly-render.generated.mjs'
const allowed=new Set(['receipt','bundle','schemas','target','site-origin','supabase-origin','sender','template-version','as-of'])
const args={}
for(let i=2;i<process.argv.length;i+=2){
  const k=process.argv[i].replace(/^--/,'')
  if(!allowed.has(k)||!process.argv[i+1]||k in args)throw Error('Invalid option')
  args[k]=process.argv[i+1]
}
for(const k of [...allowed].filter(x=>x!=='as-of'))if(!args[k])throw Error('Missing --'+k)
const origin=x=>{const u=new URL(x);return u.protocol==='https:'&&u.origin===x&&!u.username&&!u.password}
if(!['staging','production'].includes(args.target)||!origin(args['site-origin'])||!origin(args['supabase-origin'])||
  !new URL(args['supabase-origin']).hostname.endsWith('.supabase.co')||!/^\S+@\S+\.\S+$/.test(args.sender)||
  !/^[\w.-]{1,100}$/.test(args['template-version']))throw Error('Invalid target configuration')
const now=args['as-of']?new Date(args['as-of']):new Date()
if(!Number.isFinite(now.getTime()))throw Error('Invalid as-of')
const toronto=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
const end=new Date(toronto+'T00:00:00Z');end.setUTCDate(end.getUTCDate()-(end.getUTCDay()+6)%7-1)
const to=end.toISOString().slice(0,10);end.setUTCDate(end.getUTCDate()-6);const from=end.toISOString().slice(0,10)
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const read=async(path,max)=>{if((await stat(path)).size>max)throw Error('File exceeds approved limit'); return readFile(path)}
const receipt=JSON.parse(await read(args.receipt,32768))
const git=/^[a-f0-9]{40}$/,hash=/^[a-f0-9]{64}$/
if(receipt.target!==args.target||receipt.supabaseOrigin!==args['supabase-origin']||
  !/^2\.0\.\d{14}$/.test(receipt.datasetVersion)||!git.test(receipt.codeCommit)||!git.test(receipt.contractCommit)||
  !hash.test(receipt.bundleSha256)||!hash.test(receipt.inventorySha256))throw Error('Receipt mismatch')
const bundleBytes=await read(args.bundle,20*1024*1024)
if(sha(bundleBytes)!==receipt.bundleSha256)throw Error('Bundle checksum mismatch')
const bundle=JSON.parse(bundleBytes)
if(bundle.manifest?.dataset_version!==receipt.datasetVersion||bundle.manifest?.schema_version!=='2.0.0')throw Error('Manifest mismatch')
const schema_sha256s={},schemas={}
for(const name of ['bundle','common','manifest','market-job','skill','course','resource','opportunity','organizer']){
  const file=name+'.schema.json';const bytes=await read(join(args.schemas,file),512000)
  schema_sha256s[name]=sha(bytes);schemas[file]=JSON.parse(bytes)
}
const issue=prepareWeeklyIssue(bundle,schemas,now)
const eligible=!!issue&&issue.from===from&&issue.to===to
const coverage={run_status:bundle.manifest.run_status,posting_from:bundle.manifest.posting_from,posting_to:bundle.manifest.posting_to}
const candidate=eligible?{target:args.target,week_start:from,dataset_version:receipt.datasetVersion,bundle_sha256:receipt.bundleSha256,
  inventory_sha256:receipt.inventorySha256,code_commit:receipt.codeCommit,contract_commit:receipt.contractCommit,
  schema_sha256s,posting_from:coverage.posting_from,posting_to:coverage.posting_to,site_origin:args['site-origin'],
  supabase_origin:args['supabase-origin'],artifact_url:args['site-origin']+'/releases/'+receipt.datasetVersion+'-'+receipt.bundleSha256+'/bundle.json',
  template_version:args['template-version'],sender:args.sender,unsubscribe_origin:args['supabase-origin']+'/functions/v1/weekly-unsubscribe',
  approval_reference:null}:null
console.log(JSON.stringify({target:args.target,dataset_version:receipt.datasetVersion,requested_week:{from,to},declared_coverage:coverage,
  eligible,automatically_approved:false,reason:eligible?'Candidate only: data owner must independently approve source coverage, archive and release receipt.':'No eligible full week or schema/cross-record validation failed. Never use an older week.',
  candidate},null,2))

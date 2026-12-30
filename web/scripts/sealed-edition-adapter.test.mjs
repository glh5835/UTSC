import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {cutoffFor, validateManifest, serveEdition} from '../worker/sealed-edition-adapter.mjs';
const fixture=JSON.parse(readFileSync(new URL('../tests/fixtures/event-edition-contract.json',import.meta.url),'utf8').replace(/^\uFEFF/,''));
const m=fixture.manifests;
const obj=(manifest,uploadedAt)=>({bytes:new TextEncoder().encode(JSON.stringify(manifest)),uploadedAt});
const request=(id,method='GET')=>new Request('https://fixture.invalid/event-editions/v1/'+id+'.json',{method});
for(const [name,manifest] of Object.entries(m)) test('parses '+name,()=>assert.equal(validateManifest(manifest,'staging',manifest.edition_id),true));
for(const row of fixture.time_boundaries) test('Toronto boundary '+row.local_edition,()=>assert.equal(cutoffFor(row.local_edition),Date.parse(row.cutoff)));
for(const i of fixture.invalid_cases) test('reject '+i.case,()=>{
  const x={...m[i.base],...i.patch}; if(i.replace_members)x.members=i.replace_members;
  assert.equal(validateManifest(x,'staging',i.request_edition??x.edition_id),false);
});
for(const c of fixture.reader_cases) test('endpoint '+c.id,async ()=>{
  const manifest=c.manifest?m[c.manifest]:null;
  const id=manifest?.edition_id??'2027-01-07';
  const res=await serveEdition(request(id),{target:'staging',now:()=>new Date(c.now),
    readSealedObject:async key=>{assert.equal(key,'event-editions/v1/staging/'+id+'.json');return manifest?obj(manifest,c.store_uploaded_at):null;}});
  assert.equal(res.status,c.expected_unavailable?404:200);
  assert.equal(res.headers.get('X-Career-Prereq-Edition'),c.expected_unavailable?null:'sealed-v1');
  assert.equal(res.headers.get('Cache-Control'),'no-store');
  if(!c.expected_unavailable){
    const got=await res.json();
    const live=new Set(c.live_ids??[]);
    const visible=got.members.filter(row=>live.has(row.opportunity_id));
    if(c.expected_visible_ids)assert.deepEqual(visible.map(x=>x.opportunity_id).sort(),[...c.expected_visible_ids].sort());
    if(c.expected_new_ids)assert.deepEqual(visible.filter(x=>x.first_admitted_edition===id).map(x=>x.opportunity_id).sort(),[...c.expected_new_ids].sort());
    if(c.excluded_ids)for(const excluded of c.excluded_ids)assert.equal(visible.some(x=>x.opportunity_id===excluded),false);
  }
});
test('trusted metadata, not forged body: early creation rejected',async()=>{
  const res=await serveEdition(request(m.monday.edition_id),{target:'staging',now:()=>new Date('2027-01-04T05:06:00Z'),
  readSealedObject:async()=>obj(m.monday,'2027-01-04T04:59:59Z')});
  assert.equal(res.status,404);assert.equal(res.headers.get('X-Career-Prereq-Edition'),null);
});
test('storage-read failure and absent binding fail closed',async()=>{
  for(const readSealedObject of [undefined,async()=>{throw Error('offline')}]) {
    const res=await serveEdition(request(m.monday.edition_id),{target:'staging',now:()=>new Date('2027-01-04T05:06:00Z'),readSealedObject});
    assert.equal(res.status,404);
  }
});
test('HEAD empty; POST cannot create; path/query no bypass',async()=>{
  const opts={target:'staging',now:()=>new Date('2027-01-04T05:06:00Z'),readSealedObject:async()=>obj(m.monday,'2027-01-04T05:01:00Z')};
  let res=await serveEdition(request(m.monday.edition_id,'HEAD'),opts);assert.equal(res.status,200);assert.equal(await res.text(),'');
  res=await serveEdition(request(m.monday.edition_id,'POST'),opts);assert.equal(res.status,405);
  res=await serveEdition(new Request('https://fixture.invalid/event-editions/v1/2027-01-04.json?target=production'),opts);assert.equal(res.status,404);
});
test('strict five-minute deadline',async()=>{
  for(const [at,expected] of [['2027-01-04T05:04:59.999Z',200],['2027-01-04T05:05:00.000Z',404]]){
    const res=await serveEdition(request(m.monday.edition_id),{target:'staging',now:()=>new Date('2027-01-04T05:07:00Z'),readSealedObject:async()=>obj(m.monday,at)});
    assert.equal(res.status,expected);
  }
});
test('second-resolution evidence exactly on cutoff excluded',()=>{
  const x={...m.monday,members:[{...m.monday.members.find(x=>x.first_admitted_edition==='2027-01-04'),evidence_available_at:m.monday.cutoff_at}]};
  assert.equal(validateManifest(x,'staging',x.edition_id),false);
});


test('old historical issue route unavailable even with valid seal',async()=>{const res=await serveEdition(request(m.monday.edition_id),{target:'staging',now:()=>new Date('2027-01-07T06:00:00Z'),readSealedObject:async()=>obj(m.monday,'2027-01-04T05:01:00Z')});assert.equal(res.status,404);assert.equal(res.headers.get('X-Career-Prereq-Edition'),null);});
test('bounded UTF8 ID exact trim, no controls',()=>{const row=m.monday.members.find(x=>x.first_admitted_edition==='2027-01-04');for(const id of ['', ' x', 'x\n', 'x\u007f', '学'.repeat(86)])assert.equal(validateManifest({...m.monday,members:[{...row,opportunity_id:id}]},'staging',m.monday.edition_id),false);});
test('fractional evidence precise, conservative equal/late rejects',()=>{const row=m.monday.members.find(x=>x.first_admitted_edition==='2027-01-04');for(const [value,expected] of [['2027-01-04T04:59:59.999999999Z',true],['2027-01-04T05:00:00.000000001Z',false]])assert.equal(validateManifest({...m.monday,members:[{...row,evidence_available_at:value}]},'staging',m.monday.edition_id),expected);});

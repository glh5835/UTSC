import { describe, expect, it, vi } from 'vitest'
import { compareLiveEditionReceipt, checkLiveEditionReceipt } from '../src/features/weekly/liveEditionReceipt'

const pin={datasetVersion:'2.0.20261230000000',contractCommit:'2'.repeat(40),
  bundleSha256:'3'.repeat(64),inventorySha256:'4'.repeat(64)}
const receipt={...pin,target:'staging',codeCommit:'1'.repeat(40)}
describe('live deployment freshness gate',()=>{
  it('accepts active pin, including code-only release, and rejects target mistakes',()=>{
    expect(compareLiveEditionReceipt(receipt,'staging',pin)).toBe('current')
    expect(compareLiveEditionReceipt({...receipt,codeCommit:'a'.repeat(40)},'staging',pin)).toBe('current')
    expect(compareLiveEditionReceipt(receipt,'production',pin)).toBe('unavailable')
  })
  it('detects replacement bundle/contract/inventory before rendering stale weekly rows',()=>{
    for (const patch of [{datasetVersion:'2.0.20261231000000'},{contractCommit:'a'.repeat(40)},
      {bundleSha256:'b'.repeat(64)},{inventorySha256:'c'.repeat(64)}]) {
      expect(compareLiveEditionReceipt({...receipt,...patch},'staging',pin)).toBe('outdated')
    }
    expect(compareLiveEditionReceipt({...receipt,bundleSha256:'invalid'},'staging',pin)).toBe('unavailable')
  })
  it('uses an anonymous same-origin no-store receipt request and refuses SPA/error replies',async()=>{
    const fetcher=vi.fn(async()=>new Response(JSON.stringify(receipt),{headers:{'Content-Type':'application/json'}}))
    expect(await checkLiveEditionReceipt('staging',pin,undefined,fetcher)).toBe('current')
    expect(fetcher).toHaveBeenCalledWith('/deployment.json',expect.objectContaining({credentials:'omit',cache:'no-store',redirect:'error'}))
    for(const response of [new Response('offline',{status:503}),new Response('<html/>',{headers:{'Content-Type':'text/html'}})]) {
      expect(await checkLiveEditionReceipt('staging',pin,undefined,async()=>response)).toBe('unavailable')
    }
  })
})

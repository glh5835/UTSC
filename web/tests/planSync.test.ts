import { describe, expect, it } from 'vitest'
import { createPlannerState, placeCourse } from '../src/features/planner/model'
import { candidates, decodePlans, encodePlans, firstPlanDraft, parseCloudPlan, PRIMARY, sourceKey, visibleGuest } from '../src/features/planner/planSync'
import { encodeBackup } from '../src/features/planner/guestPlanStorage'
import { initialPlans } from '../src/features/planner/planOptions'

const base = createPlannerState(new Date(2026, 11))
const one = {id:'original',name:'Original',plan:placeCourse(base,'CSCA08','1-fall')}
const two = {id:'winter',name:'Winter',plan:placeCourse(one.plan,'CSCA48','1-winter')}
const plans = [one,two]
const set = {activeId:'winter',plans}
const main = {...placeCourse(base,'MATA22','1-fall'),completed:['CSCA08H3']}

describe('local to account options', () => {
  it('continues a fresh single-plan login in an empty account only', () => {
    const empty = { id: PRIMARY, name: '', sourceKey: null, revision: 0, plan: base }
    const read = { kind: 'ok' as const, raw: null, record: null }
    const login = { set: initialPlans(one.plan), revision: 0 }
    expect(firstPlanDraft(read, login, [empty])).toEqual(one.plan)
    expect(firstPlanDraft(read, login, null)).toEqual(one.plan)
    expect(firstPlanDraft(read, null, [empty])).toBeNull()
    expect(firstPlanDraft(read, { ...login, revision: 1 }, [empty])).toBeNull()
    expect(firstPlanDraft(read, { ...login, set }, [empty])).toBeNull()
    expect(firstPlanDraft(read, login, [{ ...empty, revision: 1 }])).toBeNull()
    expect(firstPlanDraft(read, login, [empty, { ...empty, id: 'second' }])).toBeNull()
    expect(firstPlanDraft(read, { ...login, set: initialPlans(base) }, [empty])).toBeNull()
  })

  it('offers every local plan without persisting account identifiers or local history in the transfer', () => {
    const s = encodePlans({...set,plans:plans.map(p => ({...p,history:['private'],email:'unused'}))})
    expect(decodePlans(s)).toEqual(set)
    expect(s).not.toMatch(/private|history|unused|email/)
    expect(decodePlans(encodeBackup(main))).toEqual(initialPlans(main))
  })
  it('rejects a malformed bundle instead of accepting a partial list', () => {
    for(const bad of [[one,one],[one,{...two,plan:{}}],[one,{...two,name:' '}],Array(7).fill(two)]) {
      expect(decodePlans(JSON.stringify({format:'utsc-plans',version:1,activeId:'winter',plans:bad}))).toBeNull()
    }
    expect(decodePlans('{')).toBeNull()
  })
  it('hides retained copies and refuses a stale login handover', () => {
    const read = {kind:'ok' as const,raw:'1',record:{version:1 as const,revision:8,autoSave:false,savedAt:null,plan:one.plan}}
    expect(visibleGuest(read)).toBeNull()
    expect(visibleGuest(read,{set,revision:7})).toBeNull()
    expect(visibleGuest(read,{set,revision:8})?.set.plans).toEqual(plans)
  })
  it('retries unchanged imports without erasing later account edits', async () => {
    const key=await sourceKey(two)
    expect(key).toMatch(/^[a-f0-9]{64}$/)
    const stored=[{...two,plan:base,revision:2,sourceKey:key}]
    const result=await candidates(plans,main,[],stored)
    expect(result.map(r=>r.duplicate)).toEqual([false,true])
    expect(result[1].plan.terms).toEqual({'1-winter':['CSCA48H3']})
    expect(result[1].excluded).toBe(1)
    expect(main.terms).toEqual({'1-fall':['MATA22H3']})
    expect(two.plan.terms['1-fall']).toEqual(['CSCA08H3'])
    expect(await sourceKey({...two,name:'Renamed'})).toBe(key)
    expect(await sourceKey({...two,plan:one.plan})).not.toBe(key)
  })
  it('does not leak profile-only completions into plans and never imports the original schedule',async()=>{
    const [candidate]=await candidates([two],main,['CSCA48H3'],[])
    expect(candidate.plan.terms).toEqual({})
    expect(candidate.plan.completed).toEqual(['CSCA08H3'])
    expect(candidate.excluded).toBe(2)
  })
  it('rejects records for another owner', () => {
    const v={...one,user_id:'a',source_key:null,revision:1}
    expect(parseCloudPlan(v,'a').name).toBe(one.name)
    expect(()=>parseCloudPlan(v,'b')).toThrow()
  })
})

import { createWeeklyRunner, type RunnerConfig, type Http } from '../_shared/weekly-runtime.ts'
import { createServiceRpc, createResendProvider } from '../_shared/weekly-http.ts'
import { prepareWeeklyIssue } from '../_shared/weekly-render.generated.mjs'

declare const Deno: { env: { get(name:string):string|undefined }; serve(handler:(r:Request)=>Promise<Response>):void }
const get=(name:string)=>Deno.env.get(name)??''
const http:Http=(url,init)=>fetch(url,init)
Deno.serve(async req=>{
  try{
    const target=get('UTSC_WEEKLY_TARGET')
    if(target!=='staging'&&target!=='production')return new Response('Disabled',{status:503})
    const origin=get('UTSC_WEEKLY_SUPABASE_ORIGIN')
    if(origin!==get('SUPABASE_URL'))return new Response('Disabled',{status:503})
    const liveEnabled=get('UTSC_WEEKLY_LIVE_ENABLE')==='YES'
    const config:RunnerConfig={
      target,siteOrigin:get('UTSC_WEEKLY_SITE_ORIGIN'),supabaseOrigin:origin,sender:get('UTSC_WEEKLY_SENDER'),
      senderIdentity:get('UTSC_WEEKLY_SENDER_IDENTITY'),contactAddress:get('UTSC_WEEKLY_CONTACT_ADDRESS'),
      templateVersion:get('UTSC_WEEKLY_TEMPLATE_VERSION'),liveEnabled,batchSize:5,
      allowedAddressDigests:get('UTSC_WEEKLY_ALLOWED_ADDRESS_SHA256').split(',').map(s=>s.trim()).filter(Boolean),
    }
    const rpc=createServiceRpc(origin,get('SUPABASE_SERVICE_ROLE_KEY'),http)
    const provider=createResendProvider(liveEnabled?get('RESEND_API_KEY'):'',http,()=>new Date(),liveEnabled)
    return await createWeeklyRunner(config,rpc,http,prepareWeeklyIssue,provider)(req)
  }catch{return new Response('Unavailable',{status:503,headers:{'cache-control':'no-store'}})}
})

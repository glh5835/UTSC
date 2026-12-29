import { createServiceRpc, createWeeklyWebhook } from '../_shared/weekly-http.ts'
declare const Deno: { env: { get(name:string):string|undefined }; serve(handler:(r:Request)=>Promise<Response>):void }
Deno.serve(async req=>{
  try{
    const origin=Deno.env.get('UTSC_WEEKLY_SUPABASE_ORIGIN')??''
    const secret=Deno.env.get('RESEND_WEBHOOK_SECRET')??''
    if(origin!==Deno.env.get('SUPABASE_URL')||!secret)return new Response('Unavailable',{status:503})
    const rpc=createServiceRpc(origin,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'',(url,init)=>fetch(url,init))
    return await createWeeklyWebhook(secret,rpc)(req)
  }catch{return new Response('Unavailable',{status:503,headers:{'cache-control':'no-store'}})}
})

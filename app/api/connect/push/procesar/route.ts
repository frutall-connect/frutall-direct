import { randomUUID, timingSafeEqual } from 'node:crypto'
import { dbPush } from '@/lib/pushConnectServidor'
import { enviarPush } from '@/lib/enviarPush'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=60
function autorizado(req:Request){
 const secret=process.env.CRON_SECRET
 if(!secret) return false
 const a=Buffer.from(req.headers.get('authorization')||''), b=Buffer.from('Bearer '+secret)
 return a.length===b.length && timingSafeEqual(a,b)
}
type Envio={id:number;suscripcion_id:string;endpoint:string;p256dh:string;auth:string}
export async function GET(req:Request){
 if(!autorizado(req)) return Response.json({error:'Sin permiso'},{status:401})
 if(!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY||!process.env.VAPID_PRIVATE_KEY||!process.env.VAPID_SUBJECT) return Response.json({error:'Falta configurar VAPID'},{status:503})
 try{
  const db=dbPush(), token=randomUUID()
  const {data,error}=await db.rpc('h360_reservar_push',{p_token:token})
  if(error) throw error
  let enviados=0,fallidos=0
  const items=(data||[]) as Envio[]
  for(let i=0;i<items.length;i+=8){
   await Promise.all(items.slice(i,i+8).map(async x=>{
    try{
     await enviarPush(x.endpoint,x.p256dh,x.auth)
     const {error:e}=await db.from('h360_push_envios').update({enviado_en:new Date().toISOString(),bloqueo:null}).eq('id',x.id).eq('bloqueo',token)
     if(e) throw e
     enviados++
    }catch(e){
     const status=(e as {statusCode?:number}).statusCode
     if(status===404||status===410) await db.from('h360_push_suscripciones').delete().eq('id',x.suscripcion_id)
     else await db.from('h360_push_envios').update({bloqueo:null,disponible_en:new Date(Date.now()+300000).toISOString()}).eq('id',x.id).eq('bloqueo',token)
     fallidos++
    }
   }))
  }
  return Response.json({enviados,fallidos},{headers:{'Cache-Control':'no-store'}})
 }catch{return Response.json({error:'No se pudo procesar la cola'},{status:500})}
}



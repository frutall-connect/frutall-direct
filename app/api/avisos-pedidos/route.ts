import { createClient } from '@supabase/supabase-js'
import { timingSafeEqual } from 'node:crypto'
export const runtime = 'nodejs'
function autorizado(req:Request, secret:string) {
 const a=Buffer.from(req.headers.get('authorization') || '')
 const b=Buffer.from('Bearer '+secret)
 return a.length===b.length && timingSafeEqual(a,b)
}
type Aviso={id:string;origen:string;referencia:string;creado_en:string;token:string}
export async function GET(req:Request) {
 const secret=process.env.CRON_SECRET
 if(!secret || !autorizado(req,secret)) return Response.json({error:'Sin permiso'},{status:401})
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY
 const api=process.env.RESEND_API_KEY, from=process.env.AVISOS_EMAIL_FROM
 const to=process.env.AVISOS_EMAIL_TO || 'terranostrvm@gmail.com'
 if(!url || !key || !api || !from) return Response.json({error:'Configuración incompleta'},{status:503})
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})
 const {data,error}=await db.rpc('h360_reservar_avisos')
 if(error) return Response.json({error:'No se pudo reservar el lote'},{status:500})
 let enviados=0,fallidos=0
 for(const a of (data || []) as Aviso[]) {
  try {
   const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{
    Authorization:'Bearer '+api,'Content-Type':'application/json','Idempotency-Key':'h360-pedido-'+a.id
   },body:JSON.stringify({from,to:[to],subject:'Hortofrut360 · Nuevo pedido '+a.origen,
    text:'Se ha registrado un pedido en '+a.origen+'.\nReferencia: '+a.referencia+'\nFecha: '+a.creado_en+'\nConsulta los avisos de administración en la aplicación.'}),
    signal:AbortSignal.timeout(15000)})
   const body=await res.json() as {id?:string}
   if(!res.ok || !body.id) throw new Error('envio')
   const {error:guardar}=await db.from('h360_avisos_pedidos').update({email_enviado_en:new Date().toISOString(),email_id:body.id,bloqueado_hasta:null,token:null}).eq('id',a.id).eq('token',a.token)
   if(guardar) throw new Error('registro')
   enviados++
  } catch {
   fallidos++
   await db.from('h360_avisos_pedidos').update({bloqueado_hasta:null,token:null}).eq('id',a.id).eq('token',a.token)
  }
 }
 return Response.json({enviados,fallidos},{status:fallidos?503:200})
}

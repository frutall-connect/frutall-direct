import { endpointPermitido, usuarioPush } from '@/lib/pushConnectServidor'
export const runtime='nodejs'
export async function POST(req:Request){
 try{
  const ctx=await usuarioPush(req)
  if(!ctx) return Response.json({error:'Sin sesión'},{status:401})
  const body=await req.json()
  if(!endpointPermitido(body?.endpoint)||typeof body?.keys?.p256dh!=='string'||typeof body?.keys?.auth!=='string'
   || !/^[A-Za-z0-9_-]{80,100}$/.test(body.keys.p256dh)||!/^[A-Za-z0-9_-]{20,30}$/.test(body.keys.auth))
   return Response.json({error:'Suscripción inválida o proveedor no admitido'},{status:400})
  const [p,a]=await Promise.all([
   ctx.db.from('h360_productores').select('estado').eq('usuario_id',ctx.id).eq('estado','aprobado').maybeSingle(),
   ctx.db.from('h360_almacenes_connect').select('estado').eq('usuario_id',ctx.id).eq('estado','aprobado').maybeSingle()
  ])
  if(p.error||a.error) throw new Error('No se pudo verificar el acceso')
  if(!p.data&&!a.data) return Response.json({error:'Sin acceso aprobado'},{status:403})
  const existente=await ctx.db.from('h360_push_suscripciones').select('id,usuario_id').eq('endpoint',body.endpoint).maybeSingle()
  if(existente.error) throw existente.error
  if(existente.data && existente.data.usuario_id!==ctx.id) return Response.json({error:'Desactiva los avisos con la cuenta anterior en este dispositivo'},{status:409})
  const valores={usuario_id:ctx.id,endpoint:body.endpoint,p256dh:body.keys.p256dh,auth:body.keys.auth}
  const {error}=existente.data
   ? await ctx.db.from('h360_push_suscripciones').update(valores).eq('id',existente.data.id).eq('usuario_id',ctx.id)
   : await ctx.db.from('h360_push_suscripciones').insert(valores)
  if(error) throw error
  return Response.json({ok:true})
 }catch{return Response.json({error:'No se pudo guardar la suscripción'},{status:500})}
}
export async function DELETE(req:Request){
 try{
  const ctx=await usuarioPush(req)
  if(!ctx) return Response.json({error:'Sin sesión'},{status:401})
  const body=await req.json()
  if(!endpointPermitido(body?.endpoint)) return Response.json({error:'Suscripción inválida'},{status:400})
  const {error}=await ctx.db.from('h360_push_suscripciones').delete().eq('usuario_id',ctx.id).eq('endpoint',body.endpoint)
  if(error) throw error
  return Response.json({ok:true})
 }catch{return Response.json({error:'No se pudo eliminar la suscripción'},{status:500})}
}


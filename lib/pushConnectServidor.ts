import { createClient } from '@supabase/supabase-js'
export function dbPush(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY
 if(!url||!key) throw new Error('Configuración incompleta')
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})
}
export function endpointPermitido(valor:unknown):valor is string{
 if(typeof valor!=='string'||valor.length>2048) return false
 try{
  const u=new URL(valor)
  return u.protocol==='https:' && !u.username && !u.password && !u.port &&
   (u.hostname==='fcm.googleapis.com'||u.hostname==='updates.push.services.mozilla.com'||
    u.hostname==='push.services.mozilla.com'||u.hostname==='web.push.apple.com'||u.hostname.endsWith('.push.apple.com'))
 }catch{return false}
}
export async function usuarioPush(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
 if(!token) return null
 const db=dbPush()
 const {data,error}=await db.auth.getUser(token)
 return error||!data.user?null:{db,id:data.user.id}
}

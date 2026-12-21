import { createClient } from '@supabase/supabase-js'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store'}
function responder(data:unknown,status=200){return Response.json(data,{status,headers})}
async function contexto(req:Request){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY
 if(!url||!key) return null
 const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
 if(!token) return null
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})
 const {data,error}=await db.auth.getUser(token)
 if(error||!data.user) return null
 const {data:perfil,error:e}=await db.from('perfiles').select('rol,empresa').eq('id',data.user.id).maybeSingle()
 if(e||!perfil) return null
 return {db,user:data.user,perfil}
}
export async function POST(req:Request){
 const ctx=await contexto(req)
 if(!ctx) return responder({error:'Sin sesión o configuración'},401)
 // Cabecera proporcionada por Vercel. Fuera de Vercel se omite la IP.
 const raw=process.env.VERCEL ? req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() : null
 const ip=raw && /^[0-9a-fA-F:.]{3,45}$/.test(raw) ? raw : null
 const {error}=await ctx.db.from('h360_historial_seguridad').insert({
  usuario_id:ctx.user.id, empresa:ctx.perfil.empresa, evento:'sesion_confirmada', ip
 })
 if(error) return responder({error:'No se pudo registrar el acceso'},500)
 return responder({ok:true})
}
export async function GET(req:Request){
 const ctx=await contexto(req)
 if(!ctx||ctx.perfil.rol!=='superadmin') return responder({error:'Sin permiso'},403)
 const {data,error}=await ctx.db.from('h360_historial_seguridad').select('id,creado_en,usuario_id,empresa,evento,ip').order('creado_en',{ascending:false}).limit(200)
 if(error) return responder({error:'No se pudo consultar el historial'},500)
 return responder({registros:data})
}

import { cookies } from 'next/headers'
import { firmarRevision, iguales, leerRevision, versionRevision } from '@/lib/revisionSesion'
export const runtime='nodejs'
export async function GET() {
 const sesion=leerRevision((await cookies()).get('h360_revision')?.value)
 return Response.json({rol:sesion?.rol || null,version:versionRevision},{headers:{'Cache-Control':'no-store'}})
}
export async function POST(req:Request) {
 // Las solicitudes de la interfaz deben proceder del mismo sitio.
 const origin=req.headers.get('origin')
 if(!origin || origin!==new URL(req.url).origin) return Response.json({error:'Origen no válido'},{status:403})
 let body:unknown
 try {body=await req.json()} catch {return Response.json({error:'Solicitud inválida'},{status:400})}
 if(!body || typeof body!=='object' || !('rol' in body) || !('clave' in body) || !('acepta' in body)
  || typeof body.rol!=='string' || typeof body.clave!=='string' || body.acepta!==true
  || !['minorista','productor','almacen','administrador'].includes(body.rol)) return Response.json({error:'Solicitud inválida'},{status:400})
 const clave=process.env.REVISION_DEMO_PASSWORD
 if(!clave || !process.env.REVISION_SESSION_SECRET || process.env.REVISION_SESSION_SECRET.length<32) return Response.json({error:'Demostración aún no configurada'},{status:503})
 if(!iguales(body.clave,clave)) return Response.json({error:'Clave incorrecta'},{status:401})
 const contenido=Buffer.from(JSON.stringify({rol:body.rol,exp:Date.now()+8*3600000,version:versionRevision})).toString('base64url')
 const store=await cookies()
 store.set('h360_revision',contenido+'.'+firmarRevision(contenido),{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:28800})
 return Response.json({ok:true})
}
export async function DELETE(req:Request) {
 if(req.headers.get('origin')!==new URL(req.url).origin) return Response.json({error:'Origen no válido'},{status:403})
 ;(await cookies()).delete('h360_revision')
 return Response.json({ok:true})
}

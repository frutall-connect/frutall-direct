import { createHmac, timingSafeEqual } from 'node:crypto'
export const versionRevision = '2026-12-21-v1'
export function firmarRevision(contenido:string) {
 const secreto=process.env.REVISION_SESSION_SECRET
 if(!secreto || secreto.length<32) throw new Error('Configuración incompleta')
 return createHmac('sha256',secreto).update(contenido).digest('hex')
}
export function iguales(a:string,b:string) {
 const x=Buffer.from(a), y=Buffer.from(b)
 return x.length===y.length && timingSafeEqual(x,y)
}
export function leerRevision(cookie:string|undefined) {
 if(!cookie) return null
 try {
  const [contenido,firma,...resto]=cookie.split('.')
  if(resto.length || !contenido || !firma || !iguales(firmarRevision(contenido),firma)) return null
  const obj=JSON.parse(Buffer.from(contenido,'base64url').toString('utf8')) as {rol:string;exp:number;version:string}
  if(!['minorista','productor','almacen','administrador'].includes(obj.rol) || obj.exp<Date.now() || obj.version!==versionRevision) return null
  return obj
 } catch {return null}
}

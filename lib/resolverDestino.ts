import { supabase } from '@/lib/supabaseClient'
export type Destino = {rol:string; direct:boolean; connect:boolean; inicio:string; administrador:boolean}
export async function resolverDestino():Promise<Destino>{
 const {data:rol,error}=await supabase.rpc('h360_rol')
 if(error || typeof rol!=='string') throw new Error('No se pudo verificar el perfil.')
 const r=rol.trim().toLowerCase()
 if(['admin','superadmin'].includes(r)) return {rol:r,direct:true,connect:true,inicio:'/admin',administrador:true}
 // Los almacenes proveedores de Direct no disponen de acceso propio.
 if(!['cliente','productor'].includes(r)) return {rol:r,direct:false,connect:false,inicio:'/login?estado=pendiente',administrador:false}
 const [p,a,d]=await Promise.all([
  supabase.rpc('h360_mi_productor'),
  supabase.rpc('h360_mi_almacen'),
  supabase.rpc('frutall_mis_modalidades')
 ])
 if(p.error || a.error || d.error) throw new Error('No se pudieron comprobar las autorizaciones.')
 const aprobado=(x:unknown)=>!!x && typeof x==='object' && 'estado' in x && x.estado==='aprobado'
 const productor=!p.error && aprobado(p.data)
 const almacen=!a.error && aprobado(a.data)
 const direct=!d.error && !!d.data && typeof d.data==='object' && 'autorizado' in d.data && d.data.autorizado===true
 // Si hay autorizaciones incompatibles, administración debe revisar el perfil.
 if(Number(productor)+Number(almacen)+Number(direct)>1) return {rol:r,direct:false,connect:false,inicio:'/login?estado=pendiente',administrador:false}
 return {rol:r,direct,connect:productor||almacen,inicio:direct?'/':productor||almacen?'/connect':'/login?estado=pendiente',administrador:false}
}


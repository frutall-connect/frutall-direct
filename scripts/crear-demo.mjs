// Ejecutar localmente con Node 20+. La clave nunca se incluye en el repositorio.
const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (process.env.H360_CREAR_DEMO !== 'SI') {
 console.error('Confirma que utilizas un proyecto de pruebas mediante H360_CREAR_DEMO=SI.')
 process.exit(1)
}
if (!url || !key || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)) {
  console.error('Define SUPABASE_URL (https://xxx.supabase.co) y SUPABASE_SERVICE_ROLE_KEY en la sesión local.')
  process.exit(1)
}
const cuentas = [
  ['fruteria@example.com','Frutería Demo','direct'],
  ['almacen.direct@example.com','Almacén Direct Demo','direct_almacen'],
  ['almacen.connect@example.com','Almacén Connect Demo','connect_almacen'],
  ['productor@example.com','Huerta Demo Norte','productor'],
  ['productor.sur@example.com','Huerta Demo Sur','productor'],
  ['productor.valle@example.com','Huerta Demo Valle','productor']
]
// example.com está reservado para pruebas y no recibe correo.
const headers = { apikey:key, Authorization:'Bearer '+key, 'Content-Type':'application/json' }
async function call(path, options={}) {
 const res=await fetch(url.replace(/\/$/,'')+path,{...options,headers})
 const data=await res.json()
 if(!res.ok) throw new Error(data.msg || data.message || 'Error HTTP '+res.status)
 return data
}
let existentes=[]
for(let page=1;;page++){
 const data=await call('/auth/v1/admin/users?page='+page+'&per_page=1000')
 existentes.push(...data.users)
 if(data.users.length<1000) break
}
for(const [email,nombre,tipo] of cuentas){
 const previo=existentes.find(u=>u.email?.toLowerCase()===email)
 if(previo){
  if(previo.app_metadata?.h360_demo !== 'revision_v1') {console.error(email+' ya existe y no es una cuenta demo identificada. Se omite.'); continue}
  console.log(email+' ya existe; se conserva.'); continue
 }
 await call('/auth/v1/admin/users',{method:'POST',body:JSON.stringify({
  email,password:'12345678',email_confirm:true,
  app_metadata:{h360_demo:'revision_v1',tipo_demo:tipo,nombre_demo:nombre},
  user_metadata:{datos_comerciales:{empresa:nombre,contacto:'Contacto Demo',telefono:'000000000',direccion:'Calle de Prueba 1',poblacion:'Demo',cif:'DEMO'},espacio_solicitado:tipo==='productor'||tipo==='connect_almacen'?'connect':'direct'}
 })})
 console.log(email+' creada.')
}
console.log('Ahora ejecuta h360_datos_demo.sql en el editor SQL de Supabase.')

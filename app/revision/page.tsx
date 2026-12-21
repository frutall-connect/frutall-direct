'use client'
import { useEffect, useState } from 'react'

const roles = ['minorista','productor','almacen','administrador'] as const
const nombres: Record<string,string> = {minorista:'Minorista · Direct',productor:'Productor · Connect',almacen:'Almacén comprador · Connect',administrador:'Administrador'}
const terminos = [
 ['Titularidad','Fulgencio León Hernández facilita esta demostración de Hortofrut360 y se identifica como titular de los derechos que le correspondan sobre sus aportaciones originales, con respeto a los derechos de terceros.'],
 ['Uso autorizado','Se autoriza un acceso personal, temporal, no exclusivo y gratuito para explorar la demostración con fines informativos y no lucrativos. Cualquier explotación comercial o distribución requerirá autorización expresa, salvo los usos permitidos por ley.'],
 ['Participación voluntaria','La exploración es voluntaria. No se encarga una auditoría, informe, desarrollo ni prestación profesional. Cualquier colaboración o remuneración requerirá un acuerdo separado y expreso. Las sugerencias espontáneas son opcionales.'],
 ['Confidencialidad','Se solicita mantener reservados los materiales no públicos y evitar compartir accesos o capturas con terceros sin autorización. Se respetan las excepciones legales y la información legítimamente pública.'],
 ['Datos','Usa únicamente datos ficticios. La aceptación se conserva en una sesión temporal del navegador durante un máximo de ocho horas. El servidor y sus proveedores pueden conservar registros técnicos de acceso.'],
 ['Legislación','Se aplicará la legislación española y las normas imperativas correspondientes. Estas condiciones no modifican acuerdos previos ni derechos existentes.']
]
type Oferta = {id:number; producto:string; variedad:string; municipio:string; kg:number; precio:number; estado:string}
type Pedido = {id:number; nombre:string; kg:number; importe:number; estado:string; tipo:string}
type Datos = {ofertas:Oferta[]; pedidos:Pedido[]; almacenAprobado:boolean}
const inicial:Datos = {ofertas:[
 {id:1,producto:'Naranja',variedad:'Navel',municipio:'Mérida',kg:2500,precio:0.65,estado:'publicada'},
 {id:2,producto:'Tomate',variedad:'Pera',municipio:'Don Benito',kg:1200,precio:1.10,estado:'publicada'},
 {id:3,producto:'Mandarina',variedad:'Clemenules',municipio:'Almendralejo',kg:1800,precio:0.85,estado:'publicada'}
],pedidos:[],almacenAprobado:false}
const euros=(n:number)=>n.toLocaleString('es-ES',{style:'currency',currency:'EUR'})
export default function Revision(){
 const [rol,setRol]=useState<string|null>(null),[cargando,setCargando]=useState(true)
 const [seleccion,setSeleccion]=useState('minorista'),[clave,setClave]=useState(''),[acepta,setAcepta]=useState(false),[error,setError]=useState('')
 const [datos,setDatos]=useState<Datos>(inicial),[listo,setListo]=useState(false)
 const [busqueda,setBusqueda]=useState(''),[cantidad,setCantidad]=useState('10')
 const [producto,setProducto]=useState(''),[variedad,setVariedad]=useState(''),[municipio,setMunicipio]=useState(''),[precio,setPrecio]=useState(''),[kg,setKg]=useState(''),[editando,setEditando]=useState<number|null>(null)
 useEffect(()=>{
  try {const guardado=sessionStorage.getItem('h360_demo_v1');if(guardado) setDatos(JSON.parse(guardado) as Datos)} catch {}
  setListo(true)
  fetch('/api/revision',{cache:'no-store'}).then(r=>r.json()).then(d=>setRol(d.rol)).catch(()=>setError('No se pudo comprobar la sesión.')).finally(()=>setCargando(false))
 },[])
 useEffect(()=>{if(listo) try{sessionStorage.setItem('h360_demo_v1',JSON.stringify(datos))}catch{}},[datos,listo])
 async function entrar(e:React.FormEvent){
  e.preventDefault();setError('')
  try {const r=await fetch('/api/revision',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rol:seleccion,clave,acepta})})
   const d=await r.json();if(!r.ok) throw new Error(d.error || 'No se pudo acceder')
   setRol(seleccion);setClave('')
  } catch(e){setError(e instanceof Error?e.message:'No se pudo acceder')}
 }
 async function salir(){try{const r=await fetch('/api/revision',{method:'DELETE'});if(!r.ok) throw new Error();setRol(null);setAcepta(false);setError('');setBusqueda('')}catch{setError('No se pudo cerrar la sesión.')}}
 function comprar(o:Oferta){
  const n=Number(cantidad.replace(',','.'))
  if(!Number.isFinite(n)||n<=0||n>o.kg){setError('Indica una cantidad válida dentro del stock disponible.');return}
  setError('');setDatos(d=>({...d,pedidos:[{id:Date.now(),nombre:o.producto+' '+o.variedad,kg:n,importe:n*o.precio,estado:'Pendiente',tipo:'Connect'},...d.pedidos]}))
 }
 function pedirDirect(){setDatos(d=>({...d,pedidos:[{id:Date.now(),nombre:'Naranja Mesa',kg:10,importe:9.5,estado:'Pendiente',tipo:'Direct'},...d.pedidos]}))}
 function guardarOferta(e:React.FormEvent){
  e.preventDefault();const n=Number(kg.replace(',','.')),p=Number(precio.replace(',','.'))
  if(!producto.trim()||!variedad.trim()||!municipio.trim()||!Number.isFinite(n)||n<=0||!Number.isFinite(p)||p<=0){setError('Completa los datos de la producción.');return}
  const o:Oferta={id:editando??Date.now(),producto:producto.trim(),variedad:variedad.trim(),municipio:municipio.trim(),kg:n,precio:p,estado:'publicada'}
  setDatos(d=>({...d,ofertas:editando?d.ofertas.map(x=>x.id===editando?o:x):[o,...d.ofertas]}))
  setEditando(null);setProducto('');setVariedad('');setMunicipio('');setKg('');setPrecio('');setError('')
 }
 function editar(o:Oferta){setEditando(o.id);setProducto(o.producto);setVariedad(o.variedad);setMunicipio(o.municipio);setKg(String(o.kg));setPrecio(String(o.precio))}
 function estado(id:number,valor:string){setDatos(d=>({...d,pedidos:d.pedidos.map(p=>p.id===id?{...p,estado:valor}:p)}))}
 const campo='block w-full rounded-xl border bg-white p-3'
 return <main className="mx-auto max-w-3xl space-y-5 px-4 py-10 pb-24">
  <h1 className="text-3xl font-black text-green-800">Hortofrut360 · Demostración</h1>
  <p>Entorno ficticio y separado de la aplicación operativa.</p>
  {cargando?<p>Comprobando sesión…</p>:!rol?<>
   <section className="space-y-3 rounded-2xl border bg-white p-5"><h2 className="text-xl font-bold">Condiciones de acceso</h2>
    {terminos.map(([t,v])=><div key={t}><h3 className="font-bold">{t}</h3><p className="text-sm">{v}</p></div>)}
    <p className="text-xs">Versión 2026-12-21-v1</p>
   </section>
   <form onSubmit={entrar} className="space-y-3 rounded-2xl border p-5">
    <label className="block">Perfil de prueba<select className={campo} value={seleccion} onChange={e=>setSeleccion(e.target.value)}>{roles.map(r=><option key={r} value={r}>{nombres[r]}</option>)}</select></label>
    <label className="block">Clave de acceso<input className={campo} type="password" autoComplete="current-password" required value={clave} onChange={e=>setClave(e.target.value)}/></label>
    <label className="flex items-start gap-2"><input type="checkbox" required checked={acepta} onChange={e=>setAcepta(e.target.checked)}/>He leído y acepto las condiciones de acceso a la demostración.</label>
    <button className="rounded-xl bg-green-700 px-5 py-3 font-bold text-white">Acceder</button>
   </form>
  </>:<section className="space-y-4 rounded-2xl border p-5">
   <h2 className="text-xl font-bold">{nombres[rol]}</h2>
   <details className="rounded-xl bg-green-50 p-3"><summary className="cursor-pointer font-bold">Guía de uso</summary>
    <p>Elige un perfil al entrar. En Direct simula un pedido. Como productor publica o edita una oferta. Como almacén solicita kilos de una oferta. En administración aprueba el almacén y consulta los pedidos. Cierra la sesión para cambiar de perfil. Los cambios se guardan en este navegador durante la sesión.</p>
   </details>
   {rol==='minorista'&&<><h3 className="font-bold">Catálogo</h3><p>Naranja Mesa · 0,95 €/kg</p><button className="rounded-xl bg-green-700 px-4 py-2 text-white" onClick={pedirDirect}>Simular pedido de 10 kg</button></>}
   {rol==='productor'&&<>
    <form className="space-y-2" onSubmit={guardarOferta}><h3 className="font-bold">{editando?'Editar oferta':'Publicar producción'}</h3>
     {[[ 'Producto',producto,setProducto],['Variedad',variedad,setVariedad],['Municipio',municipio,setMunicipio],['Cantidad (kg)',kg,setKg],['Precio (€/kg)',precio,setPrecio]].map(([label,val,set])=><label className="block" key={label as string}>{label as string}<input className={campo} required value={val as string} onChange={e=>(set as (v:string)=>void)(e.target.value)}/></label>)}
     <button className="rounded-xl bg-green-700 px-4 py-2 text-white">{editando?'Guardar cambios':'Publicar oferta'}</button>
    </form>
    {datos.ofertas.map(o=><p key={o.id}>{o.producto} {o.variedad} · {o.kg} kg <button className="underline" onClick={()=>editar(o)}>Editar</button></p>)}
   </>}
   {rol==='almacen'&&<>
    {!datos.almacenAprobado?<p>El almacén de prueba está pendiente de aprobación. Cambia al perfil administrador para aprobarlo.</p>:<>
     <label className="block">Buscar producto o variedad<input className={campo} value={busqueda} onChange={e=>setBusqueda(e.target.value)}/></label>
     <label className="block">Cantidad a solicitar (kg)<input className={campo} value={cantidad} onChange={e=>setCantidad(e.target.value)}/></label>
     {datos.ofertas.filter(o=>(o.producto+' '+o.variedad).toLowerCase().includes(busqueda.toLowerCase())).map(o=><div className="rounded-xl border p-3" key={o.id}><b>{o.producto} {o.variedad}</b><p>{o.municipio} · {o.kg} kg · {euros(o.precio)}/kg</p><button className="underline" onClick={()=>comprar(o)}>Solicitar cantidad</button></div>)}
    </>}
   </>}
   {rol==='administrador'&&<><h3 className="font-bold">Validación de cuentas</h3><p>Almacén de prueba · {datos.almacenAprobado?'Aprobado':'Pendiente'}</p><button className="underline" onClick={()=>setDatos(d=>({...d,almacenAprobado:true}))}>Aprobar almacén</button></>}
   <h3 className="font-bold">Pedidos y solicitudes de prueba</h3>
   {datos.pedidos.length===0&&<p>No hay operaciones todavía.</p>}
   {datos.pedidos.filter(p=>rol==='administrador'||(rol==='minorista'&&p.tipo==='Direct')||((rol==='almacen'||rol==='productor')&&p.tipo==='Connect')).map(p=><div className="rounded-xl bg-green-50 p-3" key={p.id}><p>{p.nombre} · {p.kg} kg · {euros(p.importe)} · {p.estado}</p>
    {(rol==='productor'||rol==='administrador')&&p.estado==='Pendiente'&&<div className="flex gap-4"><button className="underline" onClick={()=>estado(p.id,'Confirmado')}>Confirmar</button><button className="underline" onClick={()=>estado(p.id,'Rechazado')}>Rechazar</button></div>}
   </div>)}
   <button className="underline" onClick={()=>void salir()}>Cerrar sesión para cambiar de perfil</button>
   <button className="block text-sm underline" onClick={()=>{setDatos(inicial);setEditando(null);setError('')}}>Reiniciar datos ficticios de este navegador</button>
  </section>}
  {error&&<p role="alert" className="text-red-700">{error}</p>}
 </main>
}

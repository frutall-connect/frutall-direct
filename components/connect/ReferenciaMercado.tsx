'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
type Ref = { id:string; producto:string; variedad:string; precio_min:number; precio_max:number; fecha:string; fuente:string; enlace:string; posicion:string }
export default function ReferenciaMercado({producto}:{producto:string}) {
 const [lista,setLista]=useState<Ref[]|null>(null)
 const [consulta,setConsulta]=useState('')
 const [mensaje,setMensaje]=useState('')
 async function buscar(){
  if(!producto.trim()) {setMensaje('Escribe primero el producto.');setLista(null);return}
  setMensaje('Consultando…');setLista(null)
  const {data,error}=await supabase.rpc('h360_referencias',{p_producto:producto.trim()})
  if(error){setMensaje('No se pudo consultar la referencia.');return}
  setConsulta(producto);setLista((data || []) as Ref[]);setMensaje('')
 }
 return <section className="space-y-2 rounded-xl border border-green-200 bg-green-50 p-3">
  <h3 className="font-bold">Referencia de mercado</h3>
  <p className="text-sm">Consulta las últimas referencias registradas. El precio de tu oferta lo decides tú.</p>
  <button type="button" onClick={()=>void buscar()} className="rounded-lg border border-green-700 px-3 py-2 font-bold text-green-800">Consultar referencia</button>
  <a className="block text-sm underline" href="https://www.mapa.gob.es/es/agricultura/temas/producciones-agricolas/frutas-y-hortalizas/boletin_semanal_precios/" target="_blank" rel="noreferrer">Boletín oficial del MAPA</a>
  {mensaje && <p role="status">{mensaje}</p>}
  {lista && consulta!==producto && <p>El producto cambió. Consulta de nuevo.</p>}
  {lista && consulta===producto && (lista.length ? lista.map(r=><article key={r.id} className="rounded-lg bg-white p-3 text-sm">
   <strong>{r.producto} {r.variedad} · {r.precio_min}–{r.precio_max} €/kg</strong>
   <p>{r.posicion} · {r.fecha} · {r.fuente}</p>
   {r.enlace.startsWith('https://') && <a className="underline" href={r.enlace} target="_blank" rel="noreferrer">Ver fuente</a>}
  </article>) : <p>No hay referencias registradas para este producto. Consulta el boletín oficial.</p>)}
 </section>
}

export function GestionReferencias() {
 const [mensaje,setMensaje]=useState('')
 async function guardar(e:React.FormEvent<HTMLFormElement>) {
  e.preventDefault()
  const elemento=e.currentTarget
  const form=new FormData(elemento)
  const texto=(k:string)=>String(form.get(k)||'').trim()
  const {error}=await supabase.rpc('h360_guardar_referencia',{
   p_producto:texto('producto'),p_variedad:texto('variedad'),
   p_min:Number(texto('min')),p_max:Number(texto('max')),p_fecha:texto('fecha'),
   p_fuente:texto('fuente'),p_enlace:texto('enlace'),p_posicion:texto('posicion')
  })
  setMensaje(error ? 'No se pudo guardar. Revisa los datos y permisos.' : 'Referencia guardada.')
  if(!error) elemento.reset()
 }
 return <details className="rounded-xl border p-4"><summary className="cursor-pointer font-bold">Añadir referencia de mercado</summary>
  <form onSubmit={guardar} className="mt-3 space-y-2">
   {([['producto','Producto'],['variedad','Variedad (opcional)'],['fuente','Fuente'],
   ['enlace','Enlace HTTPS'],['posicion','Posición comercial y unidad original']] as const).map(([k,l])=>
    <label key={k} className="block">{l}<input className="block w-full rounded-lg border p-2" name={k} required={k!=='variedad'} type={k==='enlace'?'url':'text'} /></label>)}
   {(['min','max'] as const).map(k=><label key={k} className="block">{k==='min'?'Mínimo €/kg':'Máximo €/kg'}
    <input className="block w-full rounded-lg border p-2" name={k} type="number" step="0.0001" min="0.0001" required /></label>)}
   <label className="block">Fecha de referencia<input name="fecha" className="block rounded-lg border p-2" type="date" required /></label>
   <button className="rounded-lg bg-green-700 px-4 py-2 text-white">Guardar referencia</button>
  </form>{mensaje && <p role="status">{mensaje}</p>}
 </details>
}

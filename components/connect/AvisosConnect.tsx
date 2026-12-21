'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
type Aviso={id:number;solicitud_id:string;tipo:string;creado_en:string;leido_en:string|null}
const etiquetas:Record<string,string>={solicitud:'Nueva solicitud de compra',confirmada:'Compra confirmada',rechazada:'Solicitud rechazada',cancelada:'Solicitud cancelada',mensaje:'Nuevo mensaje'}
export default function AvisosConnect(){
 const [avisos,setAvisos]=useState<Aviso[]>([]),[abierto,setAbierto]=useState(false),[error,setError]=useState('')
 async function cargar(){
  const {data,error}=await supabase.rpc('h360_avisos_connect_mios')
  if(error){setError('No se pudieron consultar los avisos.');return}
  setError('');setAvisos((data||[]) as Aviso[])
 }
 useEffect(()=>{
  void cargar().catch(()=>setError('Error de conexión.'))
  const actualizar=()=>{if(document.visibilityState==='visible') void cargar().catch(()=>{})}
  const t=window.setInterval(actualizar,15000)
  window.addEventListener('focus',actualizar);window.addEventListener('h360-avisos-connect',actualizar)
  return ()=>{window.clearInterval(t);window.removeEventListener('focus',actualizar);window.removeEventListener('h360-avisos-connect',actualizar)}
 },[])
 async function leer(){
  const ids=avisos.filter(a=>!a.leido_en).map(a=>a.id)
  if(!ids.length) return
  const {error}=await supabase.rpc('h360_avisos_connect_leer',{p_ids:ids})
  if(error){setError('No se pudieron marcar los avisos.');return}
  await cargar()
 }
 const nuevos=avisos.filter(a=>!a.leido_en).length
 return <section className="rounded-2xl border bg-white p-4 shadow-sm">
  <button type="button" className="font-bold text-green-800" aria-expanded={abierto} onClick={()=>setAbierto(!abierto)}>🔔 Avisos de Connect {nuevos>0&&<span className="rounded-full bg-green-700 px-2 text-white">{nuevos}</span>}</button>
  {abierto&&<div className="mt-3 space-y-2">
   <button type="button" className="underline" onClick={()=>void leer()}>Marcar como leídos</button>
   {!avisos.length&&<p>No hay avisos.</p>}
   {avisos.map(a=><div key={a.id} className={'rounded-lg p-2 '+(!a.leido_en?'bg-green-50':'bg-slate-50')}><b>{etiquetas[a.tipo]||a.tipo}</b><p className="text-xs">{new Date(a.creado_en).toLocaleString('es-ES')} · Solicitud {a.solicitud_id.slice(0,8)}</p><button type="button" className="text-sm font-bold text-green-800 underline" onClick={()=>{window.dispatchEvent(new CustomEvent('h360-abrir-conversacion', {detail:a.solicitud_id})); setAbierto(false)}}>Ir a la conversación</button></div>)}

  </div>}
  {error&&<p role="status" className="text-sm text-red-700">{error}</p>}
 </section>
}


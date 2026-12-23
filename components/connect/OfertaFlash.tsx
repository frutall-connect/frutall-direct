'use client'
import { confirmar } from '@/lib/avisosApp'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'

export function EtiquetaFlash({fin}:{fin:string}){
 const [ahora,setAhora]=useState(()=>Date.now())
 useEffect(()=>{const t=window.setInterval(()=>setAhora(Date.now()),30000);return ()=>window.clearInterval(t)},[])
 const minutos=Math.ceil((Date.parse(fin)-ahora)/60000)
 if(!Number.isFinite(minutos)) return null
 return <span className={'inline-block rounded-full px-3 py-1 text-xs font-bold '+(minutos>0?'bg-orange-100 text-orange-800':'bg-slate-100 text-slate-700')}>
 {minutos>0?'⚡ Flash · hasta '+new Date(fin).toLocaleString('es-ES'):'Flash caducada'}</span>
}
export function ConfigurarFlash({id,fin,onCambio}:{id:string;fin?:string;onCambio:()=>void}){
 const [abierto,setAbierto]=useState(false),[fecha,setFecha]=useState(''),[mensaje,setMensaje]=useState(''),[busy,setBusy]=useState(false)
 async function guardar(valor:string|null){
  setMensaje('')
  let iso:string|null=null
  if(valor!==null){
   const t=new Date(valor)
   if(!Number.isFinite(t.getTime())||t.getTime()<=Date.now()){setMensaje('Selecciona una fecha futura.');return}
   iso=t.toISOString()
  }
  setBusy(true)
  try {
   const {error}=await supabase.rpc('h360_configurar_flash',{p_oferta:id,p_fin:iso})
   if(error) throw new Error(error.message)
   setAbierto(false);setMensaje(iso?'Flash configurada.':'Oferta convertida en ordinaria.');onCambio()
  }catch(e){setMensaje(e instanceof Error?e.message:'No se pudo guardar.')}
  finally{setBusy(false)}
 }
 return <div className="mt-3 space-y-2">
  {fin&&<EtiquetaFlash fin={fin}/>}
  <button type="button" className="ml-2 font-bold text-orange-800 underline" onClick={()=>setAbierto(!abierto)}>{fin?'Gestionar flash':'Activar oferta flash'}</button>
  {abierto&&<div className="rounded-xl bg-orange-50 p-3">
   <label className="block">Fecha y hora de fin<input type="datetime-local" value={fecha} onChange={e=>setFecha(e.target.value)} className="mt-1 block w-full rounded-lg border p-2"/></label>
   <p className="text-sm">Se aplican el precio y los kilos de la producción. Máximo 30 días.</p>
   <button type="button" disabled={busy||!fecha} className="mt-2 rounded-lg bg-orange-700 px-3 py-2 text-white disabled:opacity-50" onClick={()=>void guardar(fecha)}>Guardar vigencia</button>
   {fin&&<button type="button" disabled={busy} className="ml-3 underline" onClick={async ()=>{if(await confirmar('¿Convertir esta oferta en ordinaria, sin caducidad flash?')) void guardar(null)}}>Quitar flash</button>}
  </div>}
  {mensaje&&<p role="status">{mensaje}</p>}
 </div>
}

'use client'
import { confirmar } from '@/lib/avisosApp'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
import ChatConnect from './ChatConnect'

type Solicitud = { id:string; producto:string; variedad:string; kg:number; precio:number; estado:string; creado_en:string; contraparte:string }
type Props = { modo:'productor'|'comprador'|'solicitar'; ofertaId?:string; producto?:string; disponible?:number; precio?:number; onCambio?:()=>void }
const canal='h360-solicitudes-actualizadas'
export default function ComprasConnect({modo,ofertaId,producto,disponible=0,precio=0,onCambio}:Props) {
 const [kg,setKg]=useState('')
 const [lista,setLista]=useState<Solicitud[]>([])
 const [mensaje,setMensaje]=useState('')
 const [ocupado,setOcupado]=useState(false)
 const [abierto,setAbierto]=useState(false)
 async function cargar(){
  const {data,error}=await supabase.rpc('h360_mis_solicitudes_compra',{p_entrantes:modo==='productor'})
  if(error){setMensaje('No se pudieron consultar las solicitudes.');return}
  setLista((data || []) as Solicitud[])
 }
 useEffect(()=>{
 if(modo==='solicitar') return
  void cargar()
  const actualizar=()=>{if(document.visibilityState === 'visible') void cargar()}
  const timer=window.setInterval(actualizar,30000)
  window.addEventListener('focus',actualizar)
  document.addEventListener('visibilitychange',actualizar)
  window.addEventListener(canal,actualizar)
  return ()=>{window.clearInterval(timer);window.removeEventListener(canal,actualizar);window.removeEventListener('focus',actualizar);document.removeEventListener('visibilitychange',actualizar)}
 },[modo])
  async function cancelar(id:string){
  if(!await confirmar('¿Cancelar esta solicitud pendiente?')) return
  setOcupado(true);setMensaje('')
  try {
   const {error}=await supabase.rpc('h360_cancelar_compra',{p_id:id})
   if(error) throw new Error(error.message)
   setMensaje('Solicitud cancelada.');window.dispatchEvent(new Event(canal));window.dispatchEvent(new Event('h360-avisos-connect'))
  } catch(e){setMensaje(e instanceof Error?e.message:'No se pudo cancelar.')}
  finally{setOcupado(false)}
 }
 async function enviar(){
  const n=Number(kg.replace(',','.'))
  if(!ofertaId || !Number.isFinite(n) || n<=0 || n>disponible){setMensaje('Indica una cantidad válida dentro de los kilos disponibles.');return}
  setOcupado(true);setMensaje('')
  try {
   const {error}=await supabase.rpc('h360_solicitar_compra_v2',{p_oferta:ofertaId,p_kg:n,p_precio:precio})
   if(error) throw new Error(error.message)
   setMensaje('Solicitud enviada al productor. Pendiente de confirmación.');setKg('');setAbierto(false)
   window.dispatchEvent(new Event(canal));window.dispatchEvent(new Event('h360-avisos-connect'));onCambio?.()
  } catch(e){setMensaje(e instanceof Error?e.message:'No se pudo enviar la solicitud. Comprueba los kilos disponibles.')}
  finally{setOcupado(false)}
 }
 async function responder(id:string,aceptar:boolean){
  setOcupado(true);setMensaje('')
  try {
   const {error}=await supabase.rpc('h360_responder_compra',{p_id:id,p_aceptar:aceptar})
   if(error) throw new Error(error.message)
   setMensaje(aceptar?'Compra confirmada.':'Solicitud rechazada.'); window.dispatchEvent(new Event(canal));window.dispatchEvent(new Event('h360-avisos-connect'))
   await cargar()
  } catch(e){setMensaje(e instanceof Error?e.message:'No se pudo responder.')}
  finally{setOcupado(false)}
 }
 if(modo==='solicitar') return <div className="mt-3 space-y-2">
  {!abierto && <button type="button" className="rounded-xl bg-green-700 px-4 py-2 font-bold text-white" onClick={()=>setAbierto(true)}>Solicitar compra</button>}
  {abierto && <form className="space-y-2 rounded-xl bg-green-50 p-3" onSubmit={e=>{e.preventDefault();void enviar()}}>
   <label className="block">Cantidad (kg)<input className="block w-full rounded-lg border p-2" type="number" min="0.001" max={disponible} step="0.001" required value={kg} onChange={e=>setKg(e.target.value)}/></label>
   <p>{producto} · {precio} €/kg</p>
   {Number(kg)>0 && <p>Importe orientativo: {(Number(kg)*precio).toLocaleString('es-ES',{style:'currency',currency:'EUR'})}</p>}
   <button disabled={ocupado} className="rounded-lg bg-green-700 px-3 py-2 text-white">Enviar solicitud</button>
   <button type="button" className="ml-3 underline" onClick={()=>setAbierto(false)}>Cancelar</button>
  </form>}
  {mensaje && <p role="status">{mensaje}</p>}
 </div>
 return <section className="space-y-2 rounded-xl border p-4">
  <button type="button" className="rounded-lg border px-3 py-2" onClick={()=>void cargar()} disabled={ocupado}>Actualizar solicitudes</button>
  <h3 className="font-bold">{modo==='productor'?'Solicitudes recibidas':'Mis solicitudes de compra'}</h3>
  {mensaje && <p role="status">{mensaje}</p>}
  {lista.length===0 && <p>Todavía no hay solicitudes.</p>}
  {lista.map(x=><article id={"solicitud-connect-"+x.id} key={x.id} className="rounded-lg bg-slate-50 p-3">
   <strong>{x.producto} {x.variedad}</strong><p>{modo==='productor'?'Comprador':'Productor'}: {x.contraparte}</p><p>{x.kg} kg · {x.precio} €/kg · {x.estado}</p>
   <ChatConnect id={x.id} />
   {modo==='comprador' && x.estado==='pendiente' && <button type="button" disabled={ocupado} className="mt-2 underline" onClick={()=>void cancelar(x.id)}>Cancelar solicitud</button>}
   {modo==='productor' && x.estado==='pendiente' && <div className="mt-2 flex gap-3">
    <button disabled={ocupado} className="rounded-lg bg-green-700 px-3 py-2 text-white" onClick={()=>void responder(x.id,true)}>Confirmar</button>
    <button disabled={ocupado} className="rounded-lg border px-3 py-2" onClick={()=>void responder(x.id,false)}>Rechazar</button>
   </div>}
  </article>)}
 </section>
}





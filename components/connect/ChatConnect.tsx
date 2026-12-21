'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
type Mensaje={id:number;autor_id:string;texto:string;creado_en:string}
export default function ChatConnect({id}:{id:string}){
 const [abierto,setAbierto]=useState(false),[mensajes,setMensajes]=useState<Mensaje[]>([])
 useEffect(()=>{const abrir=(e:Event)=>{if((e as CustomEvent<string>).detail===id){setAbierto(true);document.getElementById('solicitud-connect-'+id)?.scrollIntoView({behavior:'smooth',block:'center'})}}; window.addEventListener('h360-abrir-conversacion',abrir);return ()=>window.removeEventListener('h360-abrir-conversacion',abrir)},[id])
 const [yo,setYo]=useState(''),[texto,setTexto]=useState(''),[error,setError]=useState(''),[enviando,setEnviando]=useState(false)
 useEffect(()=>{
  if(!abierto) return
  let activo=true
  async function cargar(){
   const {data:sesion}=await supabase.auth.getUser()
   const {data,error:e}=await supabase.rpc('h360_chat_leer',{p_id:id})
   if(!activo) return
   setYo(sesion.user?.id||'')
   if(e){setError('No se pudo abrir la conversación.');return}
   setError('');setMensajes((data||[]) as Mensaje[])
  }
  void cargar().catch(()=>{if(activo) setError('Error de conexión.')})
  const timer=window.setInterval(()=>{if(document.visibilityState==='visible') void cargar().catch(()=>{})},10000)
  return ()=>{activo=false;window.clearInterval(timer)}
 },[abierto,id])
 async function enviar(e:React.FormEvent){
  e.preventDefault();if(!texto.trim()||enviando) return
  setEnviando(true);setError('')
  try{
   const {error:e}=await supabase.rpc('h360_chat_enviar',{p_id:id,p_texto:texto.trim()})
   if(e) throw new Error(e.message)
   setTexto('')
   const r=await supabase.rpc('h360_chat_leer',{p_id:id})
   if(r.error) throw new Error('Mensaje enviado. Actualiza la conversación.')
   setMensajes((r.data||[]) as Mensaje[])
   window.dispatchEvent(new Event('h360-avisos-connect'))
  }catch(e){setError(e instanceof Error?e.message:'No se pudo enviar.')}finally{setEnviando(false)}
 }
 return <div className="mt-3">
  <button type="button" className="rounded-lg border border-green-700 px-3 py-2 font-semibold text-green-800" aria-expanded={abierto} onClick={()=>setAbierto(!abierto)}>{abierto?'Cerrar conversación':'💬 Conversación'}</button>
  {abierto&&<section className="mt-2 space-y-3 rounded-xl bg-white p-3">
   <div className="max-h-64 space-y-2 overflow-y-auto" aria-live="polite">
    {mensajes.length===0&&<p className="text-sm text-slate-600">Todavía no hay mensajes.</p>}
    {mensajes.map(m=><div key={m.id} className={'rounded-xl p-3 '+(m.autor_id===yo?'ml-6 bg-green-100':'mr-6 bg-slate-100')}>
     <p className="whitespace-pre-wrap break-words">{m.texto}</p><p className="text-xs text-slate-500">{m.autor_id===yo?'Tú · ':''}{new Date(m.creado_en).toLocaleString('es-ES')}</p>
    </div>)}
   </div>
   <form onSubmit={enviar} className="space-y-2">
    <label className="block">Mensaje<textarea className="block w-full rounded-lg border p-2" maxLength={2000} required value={texto} onChange={e=>setTexto(e.target.value)}/></label>
    <button disabled={enviando||!texto.trim()} className="rounded-lg bg-green-700 px-4 py-2 text-white disabled:opacity-50">Enviar</button>
   </form>
   {error&&<p role="alert" className="text-red-700">{error}</p>}
  </section>}
 </div>
}


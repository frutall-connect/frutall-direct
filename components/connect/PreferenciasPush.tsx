'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
function claveBytes(s:string):Uint8Array<ArrayBuffer>{
 const b64=(s+'='.repeat((4-s.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/')
 return Uint8Array.from(atob(b64),c=>c.charCodeAt(0))
}
export default function PreferenciasPush(){
 const [mensaje,setMensaje]=useState(''),[ocupado,setOcupado]=useState(false)
 async function api(method:string,body:unknown){
  const {data}=await supabase.auth.getSession()
  if(!data.session) throw new Error('Inicia sesión.')
  const r=await fetch('/api/connect/push/suscripcion',{method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify(body)})
  if(!r.ok) throw new Error('No se pudo guardar la preferencia.')
 }
 async function cambiar(activar:boolean){
  if(ocupado) return
  setOcupado(true);setMensaje('')
  try{
   if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)) throw new Error('Este navegador no admite notificaciones push. En iPhone, instala la app en la pantalla de inicio.')
   const clave=process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
   if(!clave) throw new Error('Las notificaciones aún no están configuradas.')
   if(activar){
    const permiso=await Notification.requestPermission()
    if(permiso!=='granted') throw new Error('Permiso de notificaciones denegado.')
    const reg=await navigator.serviceWorker.register('/push/worker.js',{scope:'/push/'})
    if(!reg.active) await new Promise<void>((resolve,reject)=>{
     const w=reg.installing||reg.waiting
     if(!w){reject(new Error('No se pudo activar el servicio.'));return}
     if(w.state==='activated'){resolve();return}
     w.addEventListener('statechange',()=>{if(w.state==='activated') resolve();if(w.state==='redundant') reject(new Error('Servicio no disponible.'))})
    })
    let sub=await reg.pushManager.getSubscription()
    if(!sub) sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:claveBytes(clave)})
    await api('POST',sub.toJSON());setMensaje('Notificaciones activadas en este dispositivo.')
   }else{
    const reg=await navigator.serviceWorker.getRegistration('/push/')
    const sub=await reg?.pushManager.getSubscription()
    if(sub){await api('DELETE',{endpoint:sub.endpoint});await sub.unsubscribe()}
    setMensaje('Notificaciones desactivadas en este dispositivo.')
   }
  }catch(e){setMensaje(e instanceof Error?e.message:'No se pudo completar la operación.')}
  finally{setOcupado(false)}
 }
 return <section className="rounded-2xl border bg-white p-4">
  <h2 className="font-bold text-green-800">Notificaciones al dispositivo</h2>
  <p className="text-sm text-slate-600">Recibe avisos de Connect cuando esta pantalla esté cerrada.</p>
  <div className="mt-2 flex flex-wrap gap-3">
   <button type="button" disabled={ocupado} className="rounded-lg bg-green-700 px-3 py-2 text-white" onClick={()=>void cambiar(true)}>Activar</button>
   <button type="button" disabled={ocupado} className="rounded-lg border px-3 py-2" onClick={()=>void cambiar(false)}>Desactivar</button>
  </div>
  {mensaje&&<p role="status" className="mt-2 text-sm">{mensaje}</p>}
 </section>
}

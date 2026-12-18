'use client'
import { useState } from 'react'
type Evento = {results: { [n:number]: { [n:number]: {transcript:string} } }}
type Recon = { lang:string; interimResults:boolean; onresult:((e:Evento)=>void)|null; onerror:(()=>void)|null; onend:(()=>void)|null; start:()=>void }
type Constructor = new()=>Recon
export default function BusquedaVoz({onTexto}:{onTexto:(s:string)=>void}) {
 const [activo,setActivo]=useState(false),[mensaje,setMensaje]=useState('')
 function escuchar(){
  const w=window as unknown as {SpeechRecognition?:Constructor;webkitSpeechRecognition?:Constructor}
  const C=w.SpeechRecognition||w.webkitSpeechRecognition
  if(!C){setMensaje('Tu navegador no admite búsqueda por voz. Puedes escribir.');return}
  try {
   const r=new C(); r.lang='es-ES';r.interimResults=false
   r.onresult=e=>{const t=e.results[0][0].transcript.trim();onTexto(t);setMensaje('')}
   r.onerror=()=>{setMensaje('No se pudo usar el micrófono. Revisa sus permisos.');setActivo(false)}
   r.onend=()=>setActivo(false);setActivo(true);setMensaje('');r.start()
  } catch {setActivo(false);setMensaje('No se pudo iniciar el micrófono.')}
 }
 return <span><button type="button" disabled={activo} onClick={escuchar} aria-label={activo?'Escuchando':'Buscar por voz'} title="Buscar por voz" className={'flex h-11 w-11 items-center justify-center rounded-xl border '+(activo?'bg-green-100 text-green-800':'text-green-800')}>
 <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg></button>
 {activo && <small role="status">Escuchando…</small>}
 {mensaje && <small role="status" className="block">{mensaje}</small>}</span>
}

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
 return <span><button type="button" disabled={activo} onClick={escuchar} className="rounded-xl border px-3 py-2">{activo?'Escuchando…':'Buscar por voz'}</button>
 {mensaje && <small role="status" className="block">{mensaje}</small>}</span>
}

'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
export default function FotoProduccion({onSugerencia,onFoto}:{onSugerencia:(p:string,v:string[])=>void;onFoto:(f:File|null)=>void}) {
 const [foto,setFoto]=useState<File|null>(null)
 const [mensaje,setMensaje]=useState('')
 const [ocupado,setOcupado]=useState(false)
 async function reconocer(){
  if(!foto) return
  setOcupado(true); setMensaje('')
  try {
   const {data}=await supabase.auth.getSession()
   if(!data.session) throw new Error('Inicia sesión')
   const form=new FormData(); form.append('foto',foto)
   const res=await fetch('/api/connect/reconocer',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token},body:form})
   const json=await res.json()
   if(!res.ok) throw new Error(json.error || 'Error de reconocimiento')
   if(!json.producto) {setMensaje('No hay una coincidencia segura. Selecciona el producto manualmente.');return}
   onSugerencia(json.producto,json.variedades || [])
   setMensaje('Producto sugerido. Confirma la variedad manualmente.')
  } catch(e){setMensaje(e instanceof Error?e.message:'No se pudo reconocer')}
  finally{setOcupado(false)}
 }
 return <fieldset className="space-y-2 rounded-xl border p-3">
  <legend className="font-bold">Foto de la producción</legend>
  <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={e=>{
   const f=e.target.files?.[0] || null
   if(f && (f.size>3145728 || !['image/jpeg','image/png','image/webp'].includes(f.type))){
    setMensaje('Usa JPG, PNG o WebP de hasta 3 MB.');e.target.value='';setFoto(null);onFoto(null);return
   }
   setFoto(f);onFoto(f);setMensaje('')
  }}/>
  <button type="button" disabled={!foto || ocupado} onClick={()=>void reconocer()} className="rounded-lg border px-3 py-2">
   {ocupado?'Analizando…':'Sugerir producto con IA'}
  </button>
  <p className="text-sm">Al solicitar la sugerencia se envía la foto al servicio de IA. Revisa el resultado.</p>
  {mensaje && <p role="status">{mensaje}</p>}
 </fieldset>
}

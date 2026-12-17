'use client'
import { useRef, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
export default function FotoProduccion({onSugerencia,onFoto}:{onSugerencia:(p:string,v:string[])=>void;onFoto:(f:File|null)=>void}) {
 const archivo=useRef<HTMLInputElement>(null)
 const camara=useRef<HTMLInputElement>(null)
 const [foto,setFoto]=useState<File|null>(null)
 const [mensaje,setMensaje]=useState('')
 const [ocupado,setOcupado]=useState(false)
 function elegir(f:File|null) {
  if(f && (f.size>3145728 || !['image/jpeg','image/png','image/webp'].includes(f.type))){
   setMensaje('Usa JPG, PNG o WebP de hasta 3 MB.');setFoto(null);onFoto(null);return
  }
  setFoto(f);onFoto(f);setMensaje(f?'Foto preparada para guardar.':'')
 }
 async function reconocer(){
  if(!foto) return
  setOcupado(true);setMensaje('Consultando IA…')
  try {
   const {data}=await supabase.auth.getSession()
   if(!data.session) throw new Error('Inicia sesión')
   const form=new FormData(); form.append('foto',foto)
   const res=await fetch('/api/connect/reconocer',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token},body:form})
   const json=await res.json()
   if(!res.ok) throw new Error(json.error || 'IA no disponible')
   if(!json.producto) {setMensaje('Sin coincidencia. Escribe el producto manualmente.');return}
   onSugerencia(json.producto,json.variedades || [])
   setMensaje('Producto sugerido. Confirma la variedad manualmente.')
  } catch(e){setMensaje(e instanceof Error?e.message:'No se pudo consultar la IA')}
  finally{setOcupado(false)}
 }
 return <fieldset className="space-y-3 rounded-xl border border-green-300 bg-white p-4">
  <legend className="font-bold">Foto de la producción</legend>
  <input ref={archivo} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e=>elegir(e.target.files?.[0] || null)} />
  <input ref={camara} type="file" accept="image/*" capture="environment" className="hidden" onChange={e=>elegir(e.target.files?.[0] || null)} />
  <div className="flex flex-wrap gap-2">
   <button type="button" className="rounded-xl bg-green-700 px-4 py-2 font-bold text-white" onClick={()=>archivo.current?.click()}>Subir imagen</button>
   <button type="button" className="rounded-xl border px-4 py-2" onClick={()=>camara.current?.click()}>Hacer foto</button>
  </div>
  {foto && <p className="text-sm">Seleccionada: {foto.name}</p>}
  <button type="button" disabled={!foto || ocupado} onClick={()=>void reconocer()} className="rounded-lg border px-3 py-2 disabled:opacity-50">
   {ocupado?'Analizando…':'Sugerir producto con IA'}
  </button>
  <p className="text-sm">La IA es opcional y requiere activación. Al solicitarla se envía la foto al servicio de IA.</p>
  {mensaje && <p role="status">{mensaje}</p>}
 </fieldset>
}

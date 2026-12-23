'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabaseClient'

export default function DiagnosticoCatalogo() {
 const [lineas,setLineas]=useState<string[]>([])
 const [ocupado,setOcupado]=useState(false)
 async function comprobar() {
  setOcupado(true)
  const salida:string[]=[]
  try {
   const url=process.env.NEXT_PUBLIC_SUPABASE_URL
   salida.push('Proyecto: '+(url?new URL(url).hostname:'sin configurar'))
   const {data:auth,error:ea}=await supabase.auth.getUser()
   salida.push('Sesión verificada: '+(ea?'error '+(ea.code||ea.status):auth.user?'sí':'no'))
   if(ea||!auth.user) return
   const {data:r,error:e}=await supabase.rpc('h360_diagnostico_catalogo_sesion')
   if(e) salida.push('Diagnóstico RPC: error '+e.code+' '+e.message)
   else if(r && typeof r==='object') {
    for(const k of ['rol_sql','usuario','rol_sesion','rls_activo','autorizado','visibles']) salida.push(k+': '+String(r[k]))
   } else salida.push('Diagnóstico RPC sin resultado')
   const {data,count,error}=await supabase.from('productos').select('id',{count:'exact'}).eq('visible_catalogo',true).limit(1)
   salida.push('REST productos: '+(error?'error '+error.code+' '+error.message:String(count??data?.length??0)))
  }catch{salida.push('Error al completar la comprobación.')}
  finally{setLineas(salida);setOcupado(false)}
 }
 return <section className="rounded-xl border bg-white p-3 text-left text-sm">
  <button type="button" className="font-bold text-green-800 underline" disabled={ocupado} onClick={()=>void comprobar()}>{ocupado?'Comprobando…':'Diagnosticar catálogo'}</button>
  <div role="status" className="mt-2 space-y-1 break-all">{lineas.map((l,i)=><p key={i}>{l}</p>)}</div>
 </section>
}

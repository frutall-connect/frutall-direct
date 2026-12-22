'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabaseClient'

export default function DiagnosticoCatalogo() {
  const [resultado,setResultado]=useState<string[]>([])
  const [ocupado,setOcupado]=useState(false)
  async function comprobar() {
    setOcupado(true)
    const lineas:string[]=[]
    try {
      const url=process.env.NEXT_PUBLIC_SUPABASE_URL
      lineas.push('Proyecto: '+(url ? new URL(url).hostname : 'sin configurar'))
      const {data:auth,error:ea}=await supabase.auth.getUser()
      lineas.push('Sesión verificada: '+(ea ? 'error '+(ea.code||ea.status||'auth') : auth.user ? 'sí' : 'no'))
      if (!auth.user || ea) {setResultado(lineas);return}
      lineas.push('ID de cuenta: '+auth.user.id)
      const {data:permiso,error:ep}=await supabase.rpc('frutall_puede_ver_catalogo')
      lineas.push('Acceso catálogo: '+(ep ? 'error '+ep.code : String(permiso)))
      const {data:minimo,error:em,count}=await supabase.from('productos')
        .select('id',{count:'exact'}).eq('visible_catalogo',true).limit(1)
      lineas.push('Lectura básica: '+(em ? 'error '+em.code : (count??minimo?.length??0)+' filas'))
      const {data:detalle,error:ed}=await supabase.from('productos')
        .select('*, categorias ( nombre, color, icono )').eq('visible_catalogo',true).limit(1)
      lineas.push('Lectura con categorías: '+(ed ? 'error '+ed.code : (detalle?.length??0)+' filas'))
      if(em?.message) lineas.push('Detalle básico: '+em.message)
      if(ed?.message) lineas.push('Detalle categorías: '+ed.message)
    } catch {lineas.push('No se pudo completar la comprobación.')}
    finally {setResultado(lineas);setOcupado(false)}
  }
  return <section className="rounded-xl border bg-white p-3 text-left text-sm">
    <button type="button" disabled={ocupado} onClick={()=>void comprobar()} className="font-bold text-green-800 underline">
      {ocupado?'Comprobando…':'Diagnosticar catálogo'}
    </button>
    {resultado.length>0 && <div role="status" className="mt-2 space-y-1 break-all">
      {resultado.map((linea,i)=><p key={i}>{linea}</p>)}
    </div>}
  </section>
}

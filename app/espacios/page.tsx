'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { resolverDestino } from '@/lib/resolverDestino'
export default function Espacios(){
 const router=useRouter()
 const [error,setError]=useState(false)
 useEffect(()=>{
  let activo=true
  async function ir(){
   const {data}=await supabase.auth.getUser()
   if(!data.user){if(activo) router.replace('/login');return}
   const destino=await resolverDestino()
   if(activo) router.replace(destino.inicio)
  }
  void ir().catch(()=>{if(activo) setError(true)})
  return ()=>{activo=false}
 },[router])
 return <main className="p-8" role="status">{error?'No se pudo verificar tu autorización. Vuelve a iniciar sesión.':'Abriendo tu espacio autorizado…'}</main>
}

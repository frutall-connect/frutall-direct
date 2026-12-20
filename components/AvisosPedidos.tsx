'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
type Aviso={id:string;origen:string;referencia:string;creado_en:string;leido_en:string|null}
export default function AvisosPedidos() {
 const [lista,setLista]=useState<Aviso[]>([])
 const [error,setError]=useState('')
 async function cargar(){
  const {data,error}=await supabase.rpc('h360_avisos_admin')
  if(error){setError('No se pudieron consultar los avisos.');return}
  setError('');setLista((data || []) as Aviso[])
 }
 useEffect(()=>{void cargar();const t=window.setInterval(()=>{if(document.visibilityState==='visible') void cargar()},30000);return ()=>window.clearInterval(t)},[])
 async function leer(id:string){
  const {error}=await supabase.rpc('h360_leer_aviso',{p_id:id})
  if(error){setError('No se pudo marcar el aviso.');return}
  await cargar()
 }
 return <section className="space-y-3 rounded-2xl border p-4">
  <h2 className="text-xl font-bold">Avisos de pedidos</h2>
  {error && <p role="status">{error}</p>}
  {lista.length===0 && <p>No hay avisos registrados.</p>}
  {lista.map(a=><article key={a.id} className="rounded-xl bg-green-50 p-3">
   <strong>{a.leido_en?'Pedido':'Nuevo pedido'} · {a.origen==='direct'?'Direct':'Connect'}</strong>
   <p>{new Date(a.creado_en).toLocaleString('es-ES')}</p><p className="break-all text-sm">Referencia {a.referencia}</p>
   {!a.leido_en && <button className="underline" onClick={()=>void leer(a.id)}>Marcar como leído</button>}
  </article>)}
 </section>
}

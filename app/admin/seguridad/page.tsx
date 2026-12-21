'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
type Registro={id:number;creado_en:string;usuario_id:string;empresa:string|null;evento:string;ip:string|null}
export default function Historial(){
 const [datos,setDatos]=useState<Registro[]>([]),[estado,setEstado]=useState('Cargando…')
 async function cargar(){
  setEstado('Cargando…')
  try {
   const {data}=await supabase.auth.getSession()
   if(!data.session) throw new Error('Inicia sesión.')
   const r=await fetch('/api/seguridad/accesos',{headers:{Authorization:'Bearer '+data.session.access_token},cache:'no-store'})
   if(!r.ok) throw new Error(r.status===403?'Acceso reservado al superadministrador.':'No se pudo consultar el historial.')
   const d=await r.json();setDatos(d.registros);setEstado('')
  }catch(e){setDatos([]);setEstado(e instanceof Error?e.message:'Error de consulta')}
 }
 useEffect(()=>{void cargar()},[])
 return <main className="mx-auto max-w-5xl space-y-4 p-4 py-8">
  <h1 className="text-2xl font-bold text-green-800">Historial de seguridad</h1>
  <p>Últimos 200 accesos confirmados. La IP puede ser compartida o cambiar.</p>
  <button className="rounded-xl border px-4 py-2" onClick={()=>void cargar()}>Actualizar</button>
  {estado&&<p role="status">{estado}</p>}
  {!estado&&datos.length===0&&<p>No hay registros.</p>}
  <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['Fecha','Empresa','Usuario','Evento','IP'].map(x=><th className="p-2" key={x}>{x}</th>)}</tr></thead>
  <tbody>{datos.map(x=><tr className="border-t" key={x.id}><td className="p-2">{new Date(x.creado_en).toLocaleString('es-ES')}</td><td>{x.empresa||'—'}</td><td>{x.usuario_id}</td><td>{x.evento}</td><td>{x.ip||'—'}</td></tr>)}</tbody></table></div>
 </main>
}

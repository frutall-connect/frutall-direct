'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabaseClient'

export default function Espacios() {
  const [direct, setDirect] = useState(false)
  const [connect, setConnect] = useState(false)
  const [admin, setAdmin] = useState(false)
  const [estado, setEstado] = useState('Comprobando acceso…')
  useEffect(() => {
    let activo = true
    async function cargar() {
      const { data: rol, error } = await supabase.rpc('h360_rol')
      if (!activo) return
      if (error || !rol) { setEstado('No se pudo comprobar el acceso.'); return }
      const interno = ['admin','superadmin','almacen'].includes(rol)
      let d = interno, c = ['admin','superadmin'].includes(rol)
      if (rol === 'cliente') {
        const { data, error: e } = await supabase.rpc('frutall_mis_modalidades')
        d = !e && Boolean(data && typeof data === 'object' && 'autorizado' in data && data.autorizado === true)
      }
      if (['cliente','productor'].includes(rol)) {
        const { data, error: e } = await supabase.rpc('h360_mi_productor')
        c = !e && Boolean(data && typeof data === 'object' && 'estado' in data && data.estado === 'aprobado')
      }
      const { data: almacen, error: errorAlmacen } = await supabase.rpc('h360_mi_almacen')
      if (!errorAlmacen && almacen && typeof almacen === 'object' && 'estado' in almacen && almacen.estado === 'aprobado') c = true
      if (!activo) return
      setDirect(d); setConnect(c); setAdmin(['admin','superadmin'].includes(rol))
      setEstado(d || c ? '' : 'Tu acceso está pendiente de autorización.')
    }
    void cargar().catch(() => { if (activo) setEstado('No se pudo comprobar el acceso.') })
    return () => { activo = false }
  }, [])
  return <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 pb-24">
    <h1 className="text-3xl font-black text-green-800">Tus espacios Hortofrut360</h1>
    <p>Selecciona el espacio autorizado para tu cuenta.</p>
    {estado && <p role="status">{estado}</p>}
    {direct && <Link href="/" className="block rounded-2xl border bg-white p-5 shadow-sm">
      <h2 className="text-xl font-bold text-green-800">Direct · Compras al almacén</h2>
      <p className="mt-2">Productos, ofertas y pedidos para minoristas.</p>
    </Link>}
    {(connect || direct) && <Link href="/connect" className="block rounded-2xl border bg-white p-5 shadow-sm">
      <h2 className="text-xl font-bold text-green-800">Connect · Producciones en origen</h2>
      <p className="mt-2">{connect ? 'Ofertas y gestión según tu rol.' : 'Solicitar acceso como productor.'}</p>
    </Link>}
    {admin && <Link href="/admin" className="block font-bold text-green-800 underline">Administración</Link>}
  </main>
}

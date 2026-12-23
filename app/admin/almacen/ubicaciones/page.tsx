'use client'

import { confirmar } from '@/lib/avisosApp'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import Link from 'next/link'
import { MapPinned, Pencil, Plus, RefreshCw, Save, Trash2, Warehouse, X } from 'lucide-react'
import AdminGuard from '@/components/auth/AdminGuard'
import { supabase } from '@/lib/supabaseClient'

type Ubicacion = { id: number; codigo: string; tipo: string; productos_asignados: number }
type Formulario = { id: number | null; codigo: string; tipo: string }
const formularioVacio: Formulario = { id: null, codigo: '', tipo: '' }
const natural = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })

export default function UbicacionesAlmacenPage() {
  const [ubicaciones, setUbicaciones] = useState<Ubicacion[]>([])
  const [formulario, setFormulario] = useState<Formulario>(formularioVacio)
  const [busqueda, setBusqueda] = useState('')
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [eliminando, setEliminando] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')

  const cargar = useCallback(async () => {
    setCargando(true)
    setError('')
    const { data, error: errorRPC } = await supabase.rpc('frutall_admin_ubicaciones_listar')
    if (errorRPC || !Array.isArray(data)) {
      console.error('No se pudieron cargar las ubicaciones del almacén', errorRPC)
      setError('No se pudieron cargar las zonas y ubicaciones. Comprueba que el SQL de gestión de ubicaciones esté instalado y que tu usuario sea administrador.')
      setUbicaciones([])
    } else {
      setUbicaciones(data as Ubicacion[])
    }
    setCargando(false)
  }, [])

  useEffect(() => { void cargar() }, [cargar])

  const filtradas = useMemo(() => {
    const termino = busqueda.trim().toLocaleLowerCase('es-ES')
    return ubicaciones
      .filter(item => !termino || `${item.tipo} ${item.codigo}`.toLocaleLowerCase('es-ES').includes(termino))
      .sort((a, b) => natural.compare(a.tipo, b.tipo) || natural.compare(a.codigo, b.codigo))
  }, [busqueda, ubicaciones])

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (guardando) return
    setGuardando(true); setError(''); setMensaje('')
    const { error: errorRPC } = await supabase.rpc('frutall_admin_ubicacion_guardar', {
      p_id: formulario.id,
      p_codigo: formulario.codigo.trim(),
      p_tipo: formulario.tipo.trim()
    })
    setGuardando(false)
    if (errorRPC) {
      console.error('No se pudo guardar la ubicación', errorRPC)
      setError(errorRPC.code === '23505'
        ? 'Ese código ya existe dentro de esa zona o cámara.'
        : errorRPC.message?.includes('No se encontró')
          ? 'La ubicación ya no existe. Actualiza la lista.'
          : 'No se pudo guardar. Comprueba los campos y que el SQL esté instalado.')
      return
    }
    setMensaje(formulario.id === null ? 'Zona y ubicación añadidas.' : 'Cambios guardados.')
    setFormulario(formularioVacio)
    await cargar()
  }

  async function eliminar(item: Ubicacion) {
    if (item.productos_asignados > 0) {
      setError(`No se puede borrar ${item.tipo} · ${item.codigo}: hay ${item.productos_asignados} producto(s) asignado(s). Reasígnalos primero desde Productos.`)
      return
    }
    if (!await confirmar(`¿Eliminar ${item.tipo} · ${item.codigo}?`)) return
    setEliminando(item.id); setError(''); setMensaje('')
    const { data, error: errorRPC } = await supabase.rpc('frutall_admin_ubicacion_eliminar', { p_id: item.id })
    setEliminando(null)
    if (errorRPC) {
      console.error('No se pudo eliminar la ubicación', errorRPC)
      setError('No se pudo eliminar la ubicación. Actualiza la lista e inténtalo de nuevo.')
      return
    }
    const resultado = data as { ok?: boolean; productos_asignados?: number } | null
    if (!resultado?.ok) {
      setError(`No se puede borrar: ${resultado?.productos_asignados ?? 'Hay'} producto(s) siguen usando esa ubicación. Reasígnalos primero.`)
      await cargar()
      return
    }
    setMensaje('Ubicación eliminada.')
    if (formulario.id === item.id) setFormulario(formularioVacio)
    await cargar()
  }

  function editar(item: Ubicacion) {
    setFormulario({ id: item.id, codigo: item.codigo, tipo: item.tipo })
    setError(''); setMensaje('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return <AdminGuard allow={['admin', 'superadmin']}>
    <main className="min-h-screen bg-slate-50 px-4 py-6 pb-32 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-emerald-800">Hortofrut360 · Administración</p>
            <h1 className="mt-1 text-3xl font-black sm:text-4xl">Zonas y cámaras</h1>
            <p className="mt-2 max-w-2xl text-slate-600">Organiza las ubicaciones que aparecen al asignar productos y en la ruta de picking del almacén.</p>
          </div>
          <div className="flex gap-2">
            <Link href="/admin/productos" className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold">Productos</Link>
            <button type="button" onClick={() => void cargar()} disabled={cargando} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"><RefreshCw size={16} className={cargando ? 'animate-spin' : ''} /> Actualizar</button>
          </div>
        </header>

        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{error}</p>}
        {mensaje && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">{mensaje}</p>}

        <section className="grid gap-5 lg:grid-cols-[minmax(280px,.8fr)_minmax(0,1.4fr)]">
          <form onSubmit={guardar} className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-3"><span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-800"><Warehouse size={21} /></span><div><h2 className="text-xl font-black">{formulario.id === null ? 'Añadir ubicación' : 'Editar ubicación'}</h2><p className="text-sm text-slate-500">Se usará en el catálogo interno y el picking.</p></div></div>
            <label className="mt-5 block text-sm font-bold" htmlFor="tipo-ubicacion">Zona o cámara</label>
            <input id="tipo-ubicacion" required maxLength={120} value={formulario.tipo} onChange={event => setFormulario(actual => ({ ...actual, tipo: event.currentTarget.value }))} placeholder="Ej.: Cámara 1 · Fruta" className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3" />
            <p className="mt-1 text-xs text-slate-500">El picking agrupa primero por este nombre.</p>
            <label className="mt-4 block text-sm font-bold" htmlFor="codigo-ubicacion">Código de ubicación</label>
            <input id="codigo-ubicacion" required maxLength={80} value={formulario.codigo} onChange={event => setFormulario(actual => ({ ...actual, codigo: event.currentTarget.value }))} placeholder="Ej.: A-01" className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3" />
            <p className="mt-1 text-xs text-slate-500">Puede ser pasillo, estantería, posición o subzona.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="submit" disabled={guardando} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 font-bold text-white disabled:opacity-60">{formulario.id === null ? <Plus size={17} /> : <Save size={17} />}{guardando ? 'Guardando…' : formulario.id === null ? 'Añadir' : 'Guardar cambios'}</button>
              {formulario.id !== null && <button type="button" onClick={() => { setFormulario(formularioVacio); setError(''); setMensaje('') }} className="inline-flex items-center gap-2 rounded-xl border px-4 py-3 font-bold"><X size={17} /> Cancelar</button>}
            </div>
          </form>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-black">Ubicaciones configuradas</h2><p className="text-sm text-slate-500">{ubicaciones.length} en total · orden de recorrido natural</p></div><MapPinned size={23} className="text-emerald-800" /></div>
            <label htmlFor="buscar-ubicacion" className="sr-only">Buscar zona o ubicación</label>
            <input id="buscar-ubicacion" type="search" value={busqueda} onChange={event => setBusqueda(event.currentTarget.value)} placeholder="Buscar zona, cámara o código…" className="mt-4 w-full rounded-xl border border-slate-300 bg-white p-3" />
            {cargando ? <p className="py-10 text-center text-slate-500">Cargando ubicaciones…</p>
              : filtradas.length === 0 ? <div className="py-10 text-center text-slate-500">{ubicaciones.length ? 'No hay ubicaciones que coincidan con la búsqueda.' : 'Aún no hay zonas ni ubicaciones. Añade la primera en el formulario.'}</div>
                : <div className="mt-4 divide-y divide-slate-100">{filtradas.map(item => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-1">
                  <div className="min-w-0"><p className="break-words font-bold">{item.tipo}</p><p className="mt-0.5 text-sm text-slate-600">Código: <span className="font-semibold">{item.codigo}</span></p><p className="mt-1 text-xs text-slate-500">{item.productos_asignados} producto(s) asignado(s)</p></div>
                  <div className="flex gap-2"><button type="button" onClick={() => editar(item)} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm font-bold"><Pencil size={15} /> Editar</button><button type="button" onClick={() => void eliminar(item)} disabled={eliminando === item.id || item.productos_asignados > 0} title={item.productos_asignados > 0 ? 'Reasigna primero los productos' : 'Eliminar ubicación'} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700 disabled:cursor-not-allowed disabled:opacity-40"><Trash2 size={15} />{eliminando === item.id ? 'Eliminando…' : 'Borrar'}</button></div>
                </article>)}</div>}
          </section>
        </section>
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">Para proteger el catálogo, no se puede borrar una ubicación que tenga productos asignados. Edita esos productos y vuelve aquí para eliminarla.</p>
      </div>
    </main>
  </AdminGuard>
}

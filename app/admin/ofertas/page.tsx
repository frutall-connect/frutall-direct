'use client'

import { avisar as alert, confirmar } from '@/lib/avisosApp'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import AdminGuard from '@/components/auth/AdminGuard'
import { supabase } from '@/lib/supabaseClient'

export default function AdminOfertasPage() {
  const [productos, setProductos] = useState<any[]>([])
  const [ofertas, setOfertas] = useState<any[]>([])
  const [productoId, setProductoId] = useState('')
  const [descuento, setDescuento] = useState('10')
  const [duracion, setDuracion] = useState('24')
  const [finPersonalizado, setFinPersonalizado] = useState('')
  const [guardando, setGuardando] = useState(false)

  const productoSeleccionado = useMemo(
    () => productos.find(producto => producto.id === productoId),
    [productos, productoId]
  )

  useEffect(() => { void cargarDatos() }, [])

  async function cargarDatos() {
    const [{ data: productosData }, { data: ofertasData, error }] = await Promise.all([
      supabase.from('productos').select('*').order('nombre'),
      supabase.from('ofertas_home').select(`
        *, productos ( nombre, precio, stock, unidad, disponible )
      `).order('inicio_at', { ascending: false })
    ])
    if (error) console.error('No se pudieron cargar las ofertas', error)
    setProductos(productosData || [])
    setOfertas(ofertasData || [])
  }

  async function crearOferta() {
    const precioNormal = Number(productoSeleccionado?.precio)
    const stock = Number(productoSeleccionado?.stock)
    const porcentaje = Number(descuento)
    if (!productoSeleccionado) return alert('Selecciona un producto.')
    if (productoSeleccionado.disponible !== true || precioNormal <= 0 || stock < 1 || !productoSeleccionado.unidad) {
      return alert('El producto debe tener precio, stock y unidad y estar habilitado para la venta.')
    }
    if (!Number.isFinite(porcentaje) || porcentaje <= 0 || porcentaje >= 100) {
      return alert('El descuento debe ser mayor que 0 y menor que 100.')
    }

    const precioOferta = Math.round(precioNormal * (1 - porcentaje / 100) * 100) / 100
    const inicio = new Date()
    let fin: Date
    if (duracion === 'custom') {
      fin = new Date(finPersonalizado)
      if (!finPersonalizado || !Number.isFinite(fin.getTime()) || fin <= inicio) {
        return alert('Selecciona una fecha y hora de fin futura.')
      }
    } else {
      fin = new Date(inicio.getTime() + Number(duracion) * 60 * 60 * 1000)
    }

    const anterior = ofertas.find(oferta => oferta.producto_id === productoId && oferta.activa
      && oferta.fin_at && new Date(oferta.fin_at).getTime() > Date.now())
    const valores = {
      producto_id: productoId,
      precio_referencia: Math.round(precioNormal * 100) / 100,
      precio_oferta: precioOferta,
      inicio_at: inicio.toISOString(),
      fin_at: fin.toISOString(),
      activa: true
    }

    setGuardando(true)
    const resultado = anterior
      ? await supabase.from('ofertas_home').update(valores).eq('id', anterior.id)
      : await supabase.from('ofertas_home').insert(valores)
    setGuardando(false)
    if (resultado.error) return alert(`No se pudo guardar la oferta: ${resultado.error.message}`)

    setProductoId('')
    setDescuento('10')
    setFinPersonalizado('')
    await cargarDatos()
  }

  async function alternarOferta(oferta: any) {
    const nuevaActiva = !oferta.activa
    if (nuevaActiva && (!oferta.fin_at || new Date(oferta.fin_at).getTime() <= Date.now())) {
      alert('Esta oferta ya venció. Crea una nueva con su descuento y duración actualizados.')
      return
    }
    const { error } = await supabase.from('ofertas_home')
      .update({ activa: nuevaActiva }).eq('id', oferta.id)
    if (error) return alert(error.message)
    await cargarDatos()
  }

  async function borrarOferta(id: string) {
    if (!await confirmar('¿Eliminar este registro de oferta?')) return
    const { error } = await supabase.from('ofertas_home').delete().eq('id', id)
    if (error) return alert(error.message)
    await cargarDatos()
  }

  function estadoOferta(oferta: any) {
    const ahora = Date.now()
    if (oferta.fin_at && new Date(oferta.fin_at).getTime() <= ahora) return 'Vencida'
    if (!oferta.activa) return 'Desactivada'
    if (oferta.inicio_at && new Date(oferta.inicio_at).getTime() > ahora) return 'Programada'
    return 'En curso'
  }

  return (
    <AdminGuard>
      <main className="min-h-screen bg-gray-50 p-4 sm:p-8">
        <div className="mx-auto max-w-4xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-3xl font-black">Gestión de ofertas</h1>
            <Link href="/admin/productos" className="rounded-xl bg-white px-4 py-2 font-bold text-green-800 shadow-sm">Ir a productos</Link>
          </div>

          <section className="mb-8 rounded-3xl bg-white p-5 shadow-sm sm:p-6">
            <h2 className="mb-2 text-xl font-black">Nueva oferta temporal</h2>
            <p className="mb-4 text-sm text-gray-600">El descuento se calcula sobre la tarifa actual y se guarda como precio promocional. La tarifa del producto no cambia.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">
                Producto
                <select value={productoId} onChange={event => setProductoId(event.currentTarget.value)} className="mt-1 w-full rounded-xl border bg-white p-3">
                  <option value="">Seleccionar producto</option>
                  {productos.map(producto => (
                    <option key={producto.id} value={producto.id}>
                      {producto.nombre} · {Number(producto.precio) > 0 ? `${Number(producto.precio).toFixed(2)} €` : 'sin precio'}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Descuento (%)
                <input type="number" min="0.01" max="99.99" step="0.01" value={descuento} onChange={event => setDescuento(event.currentTarget.value)} className="mt-1 w-full rounded-xl border p-3" />
              </label>
              <label className="text-sm font-semibold">
                Duración
                <select value={duracion} onChange={event => setDuracion(event.currentTarget.value)} className="mt-1 w-full rounded-xl border bg-white p-3">
                  <option value="24">24 horas</option>
                  <option value="48">2 días</option>
                  <option value="168">1 semana</option>
                  <option value="custom">Hasta fecha y hora</option>
                </select>
              </label>
              {duracion === 'custom' && (
                <label className="text-sm font-semibold">
                  Finaliza
                  <input type="datetime-local" value={finPersonalizado} onChange={event => setFinPersonalizado(event.currentTarget.value)} className="mt-1 w-full rounded-xl border p-3" />
                </label>
              )}
            </div>
            {productoSeleccionado && Number(productoSeleccionado.precio) > 0 && (
              <p className="mt-3 text-sm text-gray-700">
                Precio habitual: {Number(productoSeleccionado.precio).toFixed(2)} € · Precio de oferta estimado: {(Math.round(Number(productoSeleccionado.precio) * (1 - (Number(descuento) || 0) / 100) * 100) / 100).toFixed(2)} €
              </p>
            )}
            <button type="button" disabled={guardando} onClick={() => void crearOferta()} className="mt-4 rounded-xl bg-green-700 px-5 py-3 font-bold text-white disabled:opacity-50">
              {guardando ? 'Guardando…' : 'Crear oferta'}
            </button>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-black">Ofertas y su estado</h2>
            {ofertas.length === 0 && <p className="rounded-2xl bg-white p-5 text-gray-600">Todavía no hay ofertas.</p>}
            {ofertas.map(oferta => {
              const estado = estadoOferta(oferta)
              const descuentoActual = Number(oferta.precio_referencia) > Number(oferta.precio_oferta)
                ? Math.round((1 - Number(oferta.precio_oferta) / Number(oferta.precio_referencia)) * 100)
                : null
              return (
                <article key={oferta.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
                  <div>
                    <h3 className="font-black">{oferta.productos?.nombre || 'Producto eliminado'}</h3>
                    <p className="text-sm text-gray-700">
                      Habitual {Number(oferta.precio_referencia || oferta.productos?.precio || 0).toFixed(2)} € → oferta {Number(oferta.precio_oferta).toFixed(2)} €
                      {descuentoActual !== null ? ` · −${descuentoActual}%` : ''}
                    </p>
                    <p className="text-xs text-gray-500">
                      {oferta.inicio_at ? new Date(oferta.inicio_at).toLocaleString('es-ES') : 'Inicio pendiente'}
                      {' — '}{oferta.fin_at ? new Date(oferta.fin_at).toLocaleString('es-ES') : 'Sin vencimiento'}
                      {' · '}{estado}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {estado !== 'Vencida' && (
                      <button type="button" onClick={() => void alternarOferta(oferta)} className="rounded-xl bg-amber-500 px-3 py-2 text-sm font-bold text-white">
                        {oferta.activa ? 'Desactivar' : 'Activar'}
                      </button>
                    )}
                    <button type="button" onClick={() => void borrarOferta(oferta.id)} className="rounded-xl bg-red-600 px-3 py-2 text-sm font-bold text-white">Eliminar</button>
                  </div>
                </article>
              )
            })}
          </section>
        </div>
      </main>
    </AdminGuard>
  )
}

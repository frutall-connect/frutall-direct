'use client'

import { avisar as alert } from '@/lib/avisosApp'

import { useMemo, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'

type Oferta = {
  id: string
  producto_id: string
  precio_oferta: number
  precio_referencia: number | null
  inicio_at: string | null
  fin_at: string | null
  activa: boolean
}

type Producto = {
  id: string
  nombre: string
  precio: number
  stock?: number | null
  unidad?: string | null
  disponible?: boolean | null
}

type Props = {
  producto: Producto
  ofertas: Oferta[]
  alGuardar: () => void
}

export default function OfertaProductoControl({ producto, ofertas, alGuardar }: Props) {
  const [abierto, setAbierto] = useState(false)
  const [descuento, setDescuento] = useState('10')
  const [duracion, setDuracion] = useState('24')
  const [finPersonalizado, setFinPersonalizado] = useState('')
  const [guardando, setGuardando] = useState(false)

  const ahora = Date.now()
  const ofertaActual = useMemo(() => ofertas
    .filter(oferta => oferta.producto_id === producto.id && oferta.activa
      && oferta.inicio_at && oferta.fin_at
      && new Date(oferta.inicio_at).getTime() <= ahora
      && new Date(oferta.fin_at).getTime() > ahora)
    .sort((a, b) => new Date(b.inicio_at || 0).getTime() - new Date(a.inicio_at || 0).getTime())[0],
  [ofertas, producto.id, ahora])

  async function cambiarMarcado(marcado: boolean) {
    if (marcado) {
      setAbierto(true)
      return
    }
    if (abierto && !ofertaActual) {
      setAbierto(false)
      return
    }
    if (!ofertaActual) return

    const { error } = await supabase.from('ofertas_home')
      .update({ activa: false })
      .eq('id', ofertaActual.id)
    if (error) {
      alert(`No se pudo desactivar la oferta: ${error.message}`)
      return
    }
    setAbierto(false)
    alGuardar()
  }

  function editarOfertaActual() {
    if (ofertaActual) {
      const base = Number(ofertaActual.precio_referencia)
      const precio = Number(ofertaActual.precio_oferta)
      if (base > 0 && precio > 0 && precio < base) {
        setDescuento(String(Math.round((1 - precio / base) * 10000) / 100))
      }
      if (ofertaActual.fin_at) {
        const fin = new Date(ofertaActual.fin_at)
        const local = new Date(fin.getTime() - fin.getTimezoneOffset() * 60_000)
        setFinPersonalizado(local.toISOString().slice(0, 16))
        setDuracion('custom')
      }
    }
    setAbierto(true)
  }

  async function guardarOferta() {
    const precioNormal = Number(producto.precio)
    const porcentaje = Number(descuento)
    const stock = Number(producto.stock)
    if (producto.disponible !== true || !producto.unidad || !Number.isFinite(precioNormal)
      || precioNormal <= 0 || !Number.isFinite(stock) || stock <= 0) {
      alert('Antes de crear una oferta, completa precio, stock y unidad y habilita la compra del producto.')
      return
    }
    if (!Number.isFinite(porcentaje) || porcentaje <= 0 || porcentaje >= 100) {
      alert('El descuento debe ser mayor que 0 y menor que 100.')
      return
    }

    const precioOferta = Math.round(precioNormal * (1 - porcentaje / 100) * 100) / 100
    if (precioOferta <= 0 || precioOferta >= precioNormal) {
      alert('El descuento no genera un precio promocional válido.')
      return
    }

    const inicio = new Date()
    let fin: Date
    if (duracion === 'custom') {
      fin = new Date(finPersonalizado)
      if (!finPersonalizado || !Number.isFinite(fin.getTime()) || fin.getTime() <= inicio.getTime()) {
        alert('Selecciona una fecha y hora de fin futura.')
        return
      }
    } else {
      fin = new Date(inicio.getTime() + Number(duracion) * 60 * 60 * 1000)
    }

    setGuardando(true)
    const datos = {
      producto_id: producto.id,
      precio_referencia: Math.round(precioNormal * 100) / 100,
      precio_oferta: precioOferta,
      inicio_at: inicio.toISOString(),
      fin_at: fin.toISOString(),
      activa: true
    }
    const resultado = ofertaActual
      ? await supabase.from('ofertas_home').update(datos).eq('id', ofertaActual.id)
      : await supabase.from('ofertas_home').insert(datos)
    setGuardando(false)

    if (resultado.error) {
      alert(`No se pudo guardar la oferta: ${resultado.error.message}`)
      return
    }
    setAbierto(false)
    alGuardar()
  }

  return (
    <div className="col-span-2 rounded-xl border border-orange-200 bg-orange-50 p-3">
      <label className="flex items-center gap-3 text-sm font-bold text-gray-800">
        <input
          type="checkbox"
          checked={Boolean(ofertaActual) || abierto}
          onChange={event => void cambiarMarcado(event.currentTarget.checked)}
          className="h-5 w-5 accent-orange-600"
        />
        Oferta del día
      </label>

      {ofertaActual && !abierto && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-700">
          <span>
            −{Math.round((1 - Number(ofertaActual.precio_oferta) / Number(ofertaActual.precio_referencia)) * 100)}%
            {' · '}{Number(ofertaActual.precio_oferta).toFixed(2)} €
            {' · hasta '}{new Date(ofertaActual.fin_at!).toLocaleString('es-ES')}
          </span>
          <button type="button" onClick={editarOfertaActual} className="font-bold text-orange-800 underline">
            Cambiar
          </button>
        </div>
      )}

      {abierto && (
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="text-xs font-semibold text-gray-700">
            Descuento (%)
            <input
              type="number"
              min="0.01"
              max="99.99"
              step="0.01"
              value={descuento}
              onChange={event => setDescuento(event.currentTarget.value)}
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs font-semibold text-gray-700">
            Duración
            <select value={duracion} onChange={event => setDuracion(event.currentTarget.value)} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm">
              <option value="24">24 horas</option>
              <option value="48">2 días</option>
              <option value="168">1 semana</option>
              <option value="custom">Hasta fecha y hora</option>
            </select>
          </label>
          {duracion === 'custom' && (
            <label className="col-span-2 text-xs font-semibold text-gray-700">
              Finaliza
              <input type="datetime-local" value={finPersonalizado} onChange={event => setFinPersonalizado(event.currentTarget.value)} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm" />
            </label>
          )}
          <p className="col-span-2 text-xs text-gray-600">
            Precio promocional estimado: {Number(producto.precio) > 0
              ? (Math.round(Number(producto.precio) * (1 - (Number(descuento) || 0) / 100) * 100) / 100).toFixed(2)
              : '—'} € por {producto.unidad || 'unidad'}
          </p>
          <button type="button" onClick={() => setAbierto(false)} className="rounded-lg border px-3 py-2 text-sm font-bold text-gray-700">
            Cancelar
          </button>
          <button type="button" disabled={guardando} onClick={() => void guardarOferta()} className="rounded-lg bg-orange-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">
            {guardando ? 'Guardando…' : ofertaActual ? 'Actualizar oferta' : 'Activar oferta'}
          </button>
        </div>
      )}
    </div>
  )
}

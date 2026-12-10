'use client'

import Link from 'next/link'

import {

  useEffect,
  useState

} from 'react'

import {

  supabase

} from '@/lib/supabaseClient'

import AdminGuard
  from '@/components/auth/AdminGuard'

type TarifaDetalle = {
  linea_original?: string
  texto_no_resuelto?: string
  producto?: string | null
  variedad?: string | null
  formato?: string | null
  calibre?: string | null
  caracteristicas_comerciales?: string[]
}

function leerDetalleTarifa(observaciones: unknown): TarifaDetalle | null {
  if (!observaciones) return null

  if (typeof observaciones === 'object' && !Array.isArray(observaciones)) {
    return observaciones as TarifaDetalle
  }

  if (typeof observaciones !== 'string') return null

  try {
    const detalle: unknown = JSON.parse(observaciones)
    return detalle && typeof detalle === 'object' && !Array.isArray(detalle)
      ? detalle as TarifaDetalle
      : null
  } catch {
    return { linea_original: observaciones }
  }
}

function mostrarPrecio(precio: unknown) {
  if (precio === null || precio === undefined || precio === '') return 'Precio no disponible'
  const numero = Number(precio)
  return Number.isFinite(numero)
    ? new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(numero)
    : 'Precio no disponible'
}

export default function TarifasPage() {

  const [tarifas, setTarifas] =
    useState<any[]>([])
  const [cargando, setCargando] =
    useState(true)
  const [errorCarga, setErrorCarga] =
    useState('')

  useEffect(() => {

    cargar()

  }, [])

  async function cargar() {

    setCargando(true)
    setErrorCarga('')

    const { data, error } = await supabase.rpc('frutall_tarifas_proveedor_admin')

    if (error) {
      console.error('No se pudieron leer las tarifas de proveedor', error)
      setTarifas([])
      const detalle = [error.code ? `Código ${error.code}` : '', error.message || ''].filter(Boolean).join(' — ')
      setErrorCarga(`No se pudieron leer las tarifas de proveedor.${detalle ? ` Detalle técnico: ${detalle}` : ' Comprueba la conexión e inténtalo de nuevo.'}`)
    } else if (!Array.isArray(data)) {
      console.error('La función de tarifas devolvió un formato inesperado', data)
      setTarifas([])
      setErrorCarga('La API no devolvió la lista de tarifas esperada. Comprueba que la app apunta al proyecto Supabase correcto.')
    } else {
      setTarifas(data || [])
    }
    setCargando(false)

  }

  return (

    <AdminGuard
      allow={[
        'admin',
        'superadmin',
        'almacen'
      ]}
    >

    <main
      className="
        min-h-screen
        bg-white
        p-6
      "
    >

      <h1
        className="
          text-4xl
          font-black
          mb-8
        "
      >

        Tarifas importadas

      </h1>

      {errorCarga && <p role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{errorCarga}</p>}

      {cargando && <p role="status" className="mb-6 text-slate-500">Cargando tarifas…</p>}

      <div
        className="
          space-y-4
        "
      >

        {tarifas.map((t) => {
          const detalle = leerDetalleTarifa(t.observaciones)
          const producto = detalle?.producto || 'Producto pendiente de identificar'
          const atributos = [detalle?.variedad, detalle?.formato, detalle?.calibre]
            .filter(Boolean)
          const caracteristicas = Array.isArray(detalle?.caracteristicas_comerciales)
            ? detalle.caracteristicas_comerciales.filter(Boolean)
            : []
          const fecha = t.fecha
            ? new Date(String(t.fecha)).toLocaleDateString('es-ES')
            : null

          return (
            <article
              key={t.id}
              className="rounded-3xl border border-slate-100 bg-white p-5 shadow-lg"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="break-words text-xl font-bold text-slate-900">{producto}</h2>
                  {atributos.length > 0 && (
                    <p className="mt-1 text-sm text-slate-600">{atributos.join(' · ')}</p>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs text-slate-500">Precio de compra</p>
                  <p className="text-xl font-black text-emerald-700">{mostrarPrecio(t.precio_compra)}</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
                <span><strong className="text-slate-800">Proveedor:</strong> {t.proveedor || 'Sin indicar'}</span>
                {fecha && <span><strong className="text-slate-800">Fecha:</strong> {fecha}</span>}
              </div>

              {detalle?.linea_original && (
                <p className="mt-4 break-words rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                  <strong>Línea del proveedor:</strong> {detalle.linea_original}
                </p>
              )}

              {(detalle?.texto_no_resuelto || caracteristicas.length > 0) && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {detalle?.texto_no_resuelto && (
                    <Link
                      href={`/admin/productos?q=${encodeURIComponent(detalle.producto || detalle.texto_no_resuelto || detalle.linea_original || '')}`}
                      className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full bg-amber-50 px-3 py-2 text-sm text-amber-900 hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      aria-label={`Revisar ${detalle.producto || detalle.texto_no_resuelto} en productos`}
                    >
                      <span>Pendiente de revisar: {detalle.texto_no_resuelto}</span>
                      <span className="font-bold underline">Abrir producto →</span>
                    </Link>
                  )}
                  {caracteristicas.map((caracteristica) => (
                    <span key={caracteristica} className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700">
                      {caracteristica}
                    </span>
                  ))}
                </div>
              )}

              {!detalle && t.observaciones && (
                <p className="mt-3 break-words text-sm text-slate-600">{String(t.observaciones)}</p>
              )}
            </article>
          )
        })}

        {!cargando && !errorCarga && tarifas.length === 0 && (
          <p className="rounded-2xl bg-gray-50 p-6 text-gray-600">Todavía no hay tarifas de proveedor importadas.</p>
        )}

      </div>

    </main>

    </AdminGuard>

  )

}

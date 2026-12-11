'use client'

import { useEffect, useState } from 'react'

type ErrorProps = {
  error: Error & { digest?: string }
  reset: () => void
}

const REINTENTO_MIN_MS = 60_000
const ESPERA_REINTENTO_MS = 1_000

export default function ErrorPage({ error, reset }: ErrorProps) {
  const [estadoReintento, setEstadoReintento] = useState<'intentando' | 'fallido'>('intentando')

  useEffect(() => {
    const ruta = window.location.pathname
    // Limitamos por ruta, no por digest: un error cambiante tampoco debe crear
    // una cadena de recargas automáticas.
    const clave = `frutall:error-retry:${ruta}`
    let temporizador: number | undefined

    try {
      const ultimoIntento = Number(window.sessionStorage.getItem(clave) || 0)
      if (Date.now() - ultimoIntento >= REINTENTO_MIN_MS) {
        window.sessionStorage.setItem(clave, String(Date.now()))
        setEstadoReintento('intentando')
        temporizador = window.setTimeout(() => window.location.reload(), ESPERA_REINTENTO_MS)
      } else {
        setEstadoReintento('fallido')
      }
    } catch {
      // Si el almacenamiento del navegador está bloqueado, dejamos disponible
      // el reintento manual sin arriesgar una recarga repetitiva.
      setEstadoReintento('fallido')
    }

    return () => {
      if (temporizador !== undefined) window.clearTimeout(temporizador)
    }
  }, [error.digest, reset])

  return (
    <main className="flex min-h-[65vh] items-center justify-center bg-white p-6">
      <section role="alert" className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-lg">
        <p className="text-sm font-bold uppercase tracking-wide text-emerald-800">FrutALL Direct</p>
        <h1 className="mt-3 text-2xl font-black text-slate-900">No se pudo cargar esta pantalla</h1>
        <p className="mt-3 text-slate-600">
          {estadoReintento === 'intentando'
            ? 'Estamos actualizando la pantalla para intentar recuperarla. Espera un momento.'
            : 'La actualización automática no ha resuelto el problema. Puedes volver a intentarlo o ir al inicio.'}
        </p>
        {error.digest && <p className="mt-3 text-xs text-slate-400">Referencia: {error.digest}</p>}
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white hover:bg-emerald-800"
        >
          Reintentar ahora
        </button>
        <a href="/" className="ml-3 inline-block rounded-xl border border-slate-300 px-5 py-3 font-bold text-slate-700 hover:bg-slate-50">
          Ir al inicio
        </a>
      </section>
    </main>
  )
}

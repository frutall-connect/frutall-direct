'use client'

import { useEffect, useState } from 'react'

type ErrorProps = {
  error: Error & { digest?: string }
  reset: () => void
}

const REINTENTO_MIN_MS = 60_000
const ESPERA_REINTENTO_MS = 1_200

export default function ErrorPage({ error, reset }: ErrorProps) {
  const [reintentoAutomatico, setReintentoAutomatico] = useState(false)

  useEffect(() => {
    const ruta = window.location.pathname
    const clave = `frutall:error-retry:${ruta}:${error.digest || 'sin-digest'}`
    let temporizador: number | undefined

    try {
      const ultimoIntento = Number(window.sessionStorage.getItem(clave) || 0)
      if (Date.now() - ultimoIntento >= REINTENTO_MIN_MS) {
        window.sessionStorage.setItem(clave, String(Date.now()))
        setReintentoAutomatico(true)
        temporizador = window.setTimeout(reset, ESPERA_REINTENTO_MS)
      }
    } catch {
      // Si el almacenamiento del navegador está bloqueado, dejamos disponible
      // el reintento manual sin arriesgar una recarga repetitiva.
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
          {reintentoAutomatico
            ? 'Estamos intentando recuperarla automáticamente. Espera un momento.'
            : 'Puedes volver a intentarlo. Si el problema continúa, vuelve al inicio y avísanos.'}
        </p>
        {error.digest && <p className="mt-3 text-xs text-slate-400">Referencia: {error.digest}</p>}
        <button
          type="button"
          onClick={reset}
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

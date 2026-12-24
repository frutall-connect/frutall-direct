'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'

const LIMITE = 60 * 60 * 1000
const AVISO = 5 * 60 * 1000
const INTERVALO_GUARDADO = 5000
const PUBLICAS = ['/login', '/reset-password', '/auth/confirmar', '/auth/callback', '/documentos-prueba']

export default function CierrePorInactividad() {
  const ruta = usePathname()
  const [restante, setRestante] = useState<number | null>(null)
  const finalizarRef = useRef<() => void>(() => {})
  const continuarRef = useRef<() => void>(() => {})
  const dialogo = useRef<HTMLDialogElement>(null)
  const publica = PUBLICAS.some(p => ruta === p || ruta.startsWith(p + '/'))

  useEffect(() => {
    if (publica) return
    let activo = true
    let usuario: string | null = null
    let ultima = 0
    let guardada = 0
    let cerrando = false
    const clave = () => 'h360-actividad-' + usuario

    function leer() {
      try {
        const valor = Number(localStorage.getItem(clave()))
        return Number.isFinite(valor) && valor > 0 && valor <= Date.now() ? valor : 0
      } catch { return 0 }
    }
    function guardar() {
      try { localStorage.setItem(clave(), String(ultima)); guardada = ultima } catch {}
    }
    function salir() {
      if (!activo || !usuario || cerrando) return
      cerrando = true
      setRestante(0)
      try { localStorage.setItem('h360-sesion-cerrada-' + usuario, String(Date.now())); localStorage.removeItem(clave()) } catch {}
      // El cierre local mantiene independientes las sesiones de otros dispositivos.
      void (async () => {
        await Promise.race([
          supabase.auth.signOut({ scope: 'local' }).catch(() => null),
          new Promise(resolve => window.setTimeout(resolve, 3000))
        ])
        window.location.replace('/login?estado=inactividad')
      })()
    }
    function comprobar() {
      if (!activo || !usuario || cerrando) return false
      ultima = Math.max(ultima, leer())
      const tiempo = LIMITE - (Date.now() - ultima)
      if (tiempo <= 0) { salir(); return false }
      setRestante(tiempo <= AVISO ? tiempo : null)
      return true
    }
    function actividad() {
      if (dialogo.current?.open) return
      if (!comprobar()) return
      ultima = Date.now()
      if (ultima - guardada >= INTERVALO_GUARDADO) guardar()
      setRestante(null)
    }
    function retomar() {
      if (document.visibilityState === 'visible') comprobar()
    }
    function cambioAlmacen(event: StorageEvent) {
      if (!usuario) return
      if (event.key === 'h360-sesion-cerrada-' + usuario && event.newValue) {
        salir()
      } else if (event.key === clave()) comprobar()
    }
    function iniciar(id: string | undefined) {
      if (!activo || cerrando || usuario === (id ?? null)) return
      usuario = id ?? null
      setRestante(null)
      if (!usuario) return
      ultima = leer() || Date.now()
      guardada = ultima
      if (!leer()) guardar()
      comprobar()
    }
    finalizarRef.current = salir
    continuarRef.current = () => {
      if (!comprobar()) return
      ultima = Date.now()
      guardar()
      setRestante(null)
    }
    void supabase.auth.getSession().then(({ data }) => iniciar(data.session?.user.id))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      // No se realizan llamadas a Auth desde su propio callback.
      window.setTimeout(() => iniciar(session?.user.id), 0)
    })
    const eventos = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const
    eventos.forEach(e => window.addEventListener(e, actividad, { passive: true }))
    window.addEventListener('storage', cambioAlmacen)
    window.addEventListener('focus', retomar)
    document.addEventListener('visibilitychange', retomar)
    const timer = window.setInterval(comprobar, 1000)
    return () => {
      activo = false
      subscription.unsubscribe()
      window.clearInterval(timer)
      eventos.forEach(e => window.removeEventListener(e, actividad))
      window.removeEventListener('storage', cambioAlmacen)
      window.removeEventListener('focus', retomar)
      document.removeEventListener('visibilitychange', retomar)
      finalizarRef.current = () => {}
      continuarRef.current = () => {}
    }
  }, [publica])

  useEffect(() => {
    const d = dialogo.current
    if (!d) return
    if (restante !== null && !d.open) d.showModal()
    if (restante === null && d.open) d.close()
  }, [restante])

  return <dialog ref={dialogo} onCancel={e => { e.preventDefault(); continuarRef.current() }}
    aria-labelledby="sesion-titulo"
    className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-md rounded-3xl bg-white p-6 text-slate-900 shadow-2xl backdrop:bg-slate-950/50">
    <p className="text-sm font-bold text-green-700">Hortofrut360</p>
    <h2 id="sesion-titulo" className="mt-2 text-2xl font-black text-green-800">Tu sesión va a cerrarse</h2>
    <p className="mt-3 text-slate-700">Por seguridad, la sesión se cerrará por inactividad en {Math.max(1, Math.ceil((restante ?? 0) / 60000))} min. Guarda los cambios pendientes.</p>
    <div className="mt-6 flex flex-wrap justify-end gap-3">
      <button type="button" onClick={() => finalizarRef.current()} className="rounded-xl border border-slate-300 px-4 py-2 font-semibold">Cerrar sesión</button>
      <button type="button" onClick={() => continuarRef.current()} className="rounded-xl bg-green-700 px-4 py-2 font-bold text-white">Seguir conectado</button>
    </div>
  </dialog>
}

'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'

export default function ConfirmarCuenta() {
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'incompleto' | 'pendiente' | 'error'>('cargando')

  useEffect(() => {
    let cancelado = false

    async function confirmar() {
      const fragmento = new URLSearchParams(window.location.hash.slice(1))
      const parametros = new URLSearchParams(window.location.search)
      const accessToken = fragmento.get('access_token')
      const refreshToken = fragmento.get('refresh_token')

      try {
        if (parametros.has('error') || parametros.has('error_code')
          || fragmento.has('error') || fragmento.has('error_code') || !accessToken || !refreshToken) {
          throw new Error('No hay una confirmación válida')
        }
        const { confirmarRegistro } = await import('@/app/login/registro')
        const resultado = await confirmarRegistro(accessToken)
        const { supabase } = await import('@/lib/supabaseClient')
        await supabase.auth.signOut({ scope: 'local' })
        if (!cancelado) setEstado(resultado)
      } catch {
        if (!cancelado) setEstado('error')
      } finally {
        window.history.replaceState(window.history.state, '', window.location.pathname)
      }
    }

    void confirmar()
    return () => { cancelado = true }
  }, [])

  return (
    <main className="min-h-screen bg-white flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-xl p-8 w-full max-w-md">
        <h1><img src="/logo-hortofrut360.png" alt="Hortofrut360" className="block h-auto w-full max-w-[260px] object-contain" /></h1>
        {estado === 'cargando' && <p className="text-gray-500 mt-6">Confirmando tu cuenta...</p>}
        {estado === 'listo' && (
          <div className="mt-6">
            <p role="status">Cuenta confirmada y perfil disponible.</p>
            <Link href="/login" className="block mt-4 font-bold text-green-700">Iniciar sesión y aceptar los términos</Link>
          </div>
        )}
        {estado === 'incompleto' && (
          <div className="mt-6">
            <p role="status">Cuenta confirmada. Revisa y completa tus datos comerciales.</p>
            <Link href="/login" className="block mt-4 font-bold text-green-700">Iniciar sesión</Link>
          </div>
        )}
        {estado === 'pendiente' && (
          <div className="mt-6">
            <p role="status">Correo confirmado. Un administrador revisará los datos de empresa y autorizará el acceso al catálogo.</p>
            <Link href="/login?estado=pendiente" className="block mt-4 font-bold text-green-700">Volver al acceso</Link>
          </div>
        )}
        {estado === 'error' && (
          <div className="mt-6">
            <p role="alert">No se pudo completar la confirmación o guardar el perfil. Intenta iniciar sesión y revisa tus datos en Mi Cuenta.</p>
            <Link href="/login" className="block mt-4 font-bold text-green-700">Ir a iniciar sesión</Link>
          </div>
        )}
      </div>
    </main>
  )
}

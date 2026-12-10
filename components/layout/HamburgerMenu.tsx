'use client'

import { useEffect, useState } from 'react'

import Link from 'next/link'

import { supabase } from '@/lib/supabaseClient'

export default function HamburgerMenu() {

  const [open, setOpen] = useState(false)
  const [mostrarAdministracion, setMostrarAdministracion] = useState(false)

  useEffect(() => {
    let activo = true
    async function comprobarRol() {
      const { data: authData } = await supabase.auth.getUser()
      const usuario = authData.user
      if (!usuario) return

      const { data: perfil } = await supabase
        .from('perfiles')
        .select('rol')
        .eq('id', usuario.id)
        .maybeSingle()

      if (activo) setMostrarAdministracion(['admin', 'superadmin'].includes(perfil?.rol))
    }
    void comprobarRol()
    return () => { activo = false }
  }, [])

  async function logout() {

    await supabase.auth.signOut()

    window.location.href = '/login'

  }

  return (

    <div className="relative">

      <button
        onClick={() => setOpen(!open)}
        aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
        aria-expanded={open}
        className="
          bg-white
          w-12
          h-12
          rounded-2xl
          shadow
          text-2xl
        "
      >
        ☰
      </button>

      {open && (

        <div
          className="
            absolute
            right-0
            mt-2
            w-56
            bg-white
            rounded-2xl
            shadow-xl
            overflow-hidden
            z-50
          "
        >

          <Link
            href="/"
            onClick={() => setOpen(false)}
            className="block px-4 py-3 hover:bg-gray-100"
          >
            🏠 Inicio
          </Link>

          <Link
            href="/productos"
            onClick={() => setOpen(false)}
            className="block px-4 py-3 hover:bg-gray-100"
          >
            🥬 Productos
          </Link>

          <Link
            href="/carrito"
            onClick={() => setOpen(false)}
            className="block px-4 py-3 hover:bg-gray-100"
          >
            🛒 Carrito
          </Link>

          <Link
            href="/pedidos"
            onClick={() => setOpen(false)}
            className="block px-4 py-3 hover:bg-gray-100"
          >
            📦 Pedidos
          </Link>

          {mostrarAdministracion && (
            <Link
              href="/admin"
              onClick={() => setOpen(false)}
              className="block border-t px-4 py-3 font-bold text-green-800 hover:bg-green-50"
            >
              ⚙️ Administración
            </Link>
          )}

          <button
            onClick={() => { setOpen(false); void logout() }}
            className="
              w-full
              text-left
              px-4
              py-3
              text-red-600
              hover:bg-red-50
            "
          >
            🚪 Cerrar sesión
          </button>

        </div>

      )}

    </div>

  )

}

'use client'

import { avisar as alert, avisarAlLlegar } from '@/lib/avisosApp'

import { useEffect, useState }
  from 'react'

import { supabase }
  from '@/lib/supabaseClient'

export default function AdminGuard({

  children,

  allow = ['admin', 'superadmin']

}: {

  children: React.ReactNode

  allow?: string[]

}) {

  const [loading, setLoading] =
    useState(true)

  const [permitido, setPermitido] =
    useState(false)

  useEffect(() => {

    verificar()

  }, [])

  async function verificar() {

    try {

      const { data: authData } =
        await supabase.auth.getUser()

      const usuario =
        authData.user

      console.log(
        'USUARIO:',
        usuario
      )

      if (!usuario) {

        window.location.href =
          '/login'

        return

      }

      // This SECURITY DEFINER RPC checks the authenticated user's own role,
      // so the guard does not depend on direct SELECT access to perfiles.
      const { data: rol, error } = await supabase.rpc('frutall_rol_comercial')

      if (error) {
        console.error('No se pudo verificar el rol del usuario', error)
        avisarAlLlegar('No se pudo comprobar tu rol. Revisa la función de permisos en Supabase.', 'error')
        window.location.href = '/'
        return
      }

      const rolNormalizado = typeof rol === 'string'
        ? rol.trim().toLowerCase()
        : ''

      if (rolNormalizado && allow.map(role => role.toLowerCase()).includes(rolNormalizado)) {

        setPermitido(true)

      } else {

        avisarAlLlegar('No tienes permisos', 'error')

        window.location.href =
          '/'

      }

    } catch (error) {

      console.error(error)

      window.location.href =
        '/'

    } finally {

      setLoading(false)

    }

  }

  if (loading) {

    return (

      <div
        className="
          min-h-screen
          flex
          items-center
          justify-center
        "
      >

        Cargando...

      </div>

    )

  }

  if (!permitido)
    return null

  return children

}

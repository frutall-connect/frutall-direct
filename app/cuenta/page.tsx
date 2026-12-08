'use client'

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import type { User } from '@supabase/supabase-js'

import MobileLayout from '@/components/layout/MobileLayout'
import BottomNav from '@/components/layout/BottomNav'

import { supabase } from '@/lib/supabaseClient'
import { datosDelRegistro } from '@/app/login/registro'
import {
  cargarPerfilComercial,
  datosComercialesVacios,
  guardarPerfilComercial,
  type DatosComerciales
} from './perfilComercial'

const camposComerciales: { nombre: keyof DatosComerciales; etiqueta: string }[] = [
  { nombre: 'empresa', etiqueta: 'Empresa o razón social' },
  { nombre: 'contacto', etiqueta: 'Persona de contacto' },
  { nombre: 'telefono', etiqueta: 'Teléfono' },
  { nombre: 'direccion', etiqueta: 'Dirección' },
  { nombre: 'cif', etiqueta: 'NIF/CIF' }
]

type PermisosPedido = {
  autorizado: boolean
  tarjeta: boolean
  contra_entrega: boolean
  aplazado: boolean
  predeterminado: 'tarjeta' | 'contra_entrega' | 'aplazado' | null
}

function subscribeToLocation(callback: () => void) {
  window.addEventListener('popstate', callback)
  return () => window.removeEventListener('popstate', callback)
}

function getAvisoPedidoSnapshot() {
  return new URLSearchParams(window.location.search).get('perfil') === 'incompleto'
}

export default function CuentaPage() {

  const [usuario, setUsuario] =
    useState<User | null>(null)

  const [rol, setRol] =
    useState('cliente')

  const [datos, setDatos] = useState<DatosComerciales>(datosComercialesVacios)
  const [perfilExiste, setPerfilExiste] = useState<boolean | null>(null)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const guardandoRef = useRef(false)
  const [errorPerfil, setErrorPerfil] = useState('')
  const [exito, setExito] = useState('')
  const [conflicto, setConflicto] = useState(false)
  const [permisosPedido, setPermisosPedido] = useState<PermisosPedido | null>(null)
  const [errorPermisos, setErrorPermisos] = useState('')
  const [estadoClave, setEstadoClave] = useState('')
  const [solicitandoClave, setSolicitandoClave] = useState(false)
  const sugerencia = datosDelRegistro(usuario?.user_metadata)
  const avisoPedido = useSyncExternalStore(
    subscribeToLocation,
    getAvisoPedidoSnapshot,
    () => false
  )

  useEffect(() => {

    cargarUsuario()

  }, [])

  async function cargarUsuario() {
    setCargando(true)
    setErrorPerfil('')
    try {
      const { data: authData, error } = await supabase.auth.getUser()
      if (error) throw error
      if (!authData.user) {
        window.location.href = '/login'
        return
      }

      const perfil = await cargarPerfilComercial(authData.user.id)
      setUsuario(authData.user)
      setPerfilExiste(perfil !== null)
      setRol(perfil?.rol || 'cliente')
      setDatos(perfil?.datos || datosComercialesVacios)
      if ((perfil?.rol || 'cliente') === 'cliente') {
        const { data: permisos, error: errorModalidades } = await supabase.rpc('frutall_mis_modalidades')
        if (errorModalidades || !permisos || typeof permisos.autorizado !== 'boolean') {
          setPermisosPedido(null)
          setErrorPermisos('No se pudieron consultar tus permisos para hacer pedidos.')
        } else {
          setPermisosPedido(permisos as PermisosPedido)
          setErrorPermisos('')
        }
      } else {
        setPermisosPedido(null)
        setErrorPermisos('')
      }
    } catch (error) {
      console.error('Error al consultar el perfil:', error)
      setErrorPerfil('No se pudieron cargar tus datos. Comprueba tu sesión e inténtalo de nuevo.')
    } finally {
      setCargando(false)
    }
  }

  async function guardarDatos(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!usuario || perfilExiste === null || conflicto || guardandoRef.current) return

    guardandoRef.current = true
    setGuardando(true)
    setErrorPerfil('')
    setExito('')

    try {
      const { data: authData, error } = await supabase.auth.getUser()
      if (error) throw error
      if (authData.user?.id !== usuario.id) {
        setErrorPerfil('La sesión ha cambiado. Recarga la página antes de guardar.')
        return
      }

      const resultado = await guardarPerfilComercial(usuario.id, datos, perfilExiste)
      if (resultado === 'incompleto') {
        setErrorPerfil('Completa los cinco campos obligatorios.')
      } else if (resultado === 'conflicto') {
        setConflicto(true)
        setErrorPerfil('El perfil ya existe. Recarga la página para revisar sus datos antes de guardar; perderás los cambios no guardados.')
      } else if (resultado === 'sin_confirmacion') {
        setErrorPerfil('No se pudo confirmar el guardado. Recarga la página y comprueba tus datos.')
      } else {
        setPerfilExiste(true)
        setExito('Datos comerciales guardados correctamente.')
      }
    } catch (error) {
      console.error('Error al guardar el perfil:', error)
      setErrorPerfil('No se pudieron guardar tus datos. Inténtalo de nuevo.')
    } finally {
      guardandoRef.current = false
      setGuardando(false)
    }
  }

  async function cerrarSesion() {

    await supabase.auth.signOut()

    window.location.href = '/login'

  }

  async function solicitarCambioClave() {
    if (!usuario?.email || solicitandoClave) return
    setSolicitandoClave(true)
    setEstadoClave('')
    const { error } = await supabase.auth.resetPasswordForEmail(usuario.email, {
      redirectTo: `${window.location.origin}/reset-password`
    })
    setSolicitandoClave(false)
    setEstadoClave(error
      ? 'No se pudo enviar el enlace. Inténtalo más tarde.'
      : 'Te hemos enviado un enlace para cambiar la contraseña. Revisa también el correo no deseado.')
  }

  const nombreRol: Record<string, string> = {
    cliente: 'Cliente',
    admin: 'Administrador',
    superadmin: 'Superadministrador',
    almacen: 'Almacén'
  }

  const tarjetaDisponible = process.env.NEXT_PUBLIC_FRUTALL_TARJETA_HABILITADA === 'true'

  return (

    <MobileLayout>

      <div className="min-h-screen bg-white pb-32">

        {/* HEADER */}

        <div
          className="
            bg-white
            px-5
            pt-5
            pb-4
            border-b
          "
        >

          <h1
            className="
              text-3xl
              font-black
              text-black
            "
          >
            Mi Cuenta
          </h1>

          <p
            className="
              text-sm
              text-gray-500
              mt-1
            "
          >
            Gestión de usuario
          </p>

        </div>

        {avisoPedido && (
          <div className="px-4 pt-4">
            <p role="alert" className="bg-amber-50 text-amber-900 rounded-2xl p-4 font-bold">
              Para realizar un pedido, debes completar primero los datos comerciales de tu empresa
            </p>
          </div>
        )}

        {/* PERFIL */}

        <div className="p-4">

          <div
            className="
              bg-white
              rounded-3xl
              shadow-lg
              p-5
            "
          >

            <p
              className="
                text-sm
                text-gray-500
              "
            >
              Usuario
            </p>

            <h2
              className="
                text-xl
                font-black
                mt-2
                break-all
              "
            >
              {usuario?.email}
            </h2>

            <div
              className={`
                inline-block
                mt-4
                px-4
                py-2
                rounded-full
                text-sm
                font-bold

                ${rol === 'admin' || rol === 'superadmin'
                  ? 'bg-green-100 text-green-700'
                  : rol === 'almacen' ? 'bg-purple-100 text-purple-700' : 'bg-gray-100 text-gray-700'}
              `}
            >
              {nombreRol[rol] || rol}
            </div>

          </div>

        </div>

        <div className="px-4 pb-4">
          <section className="rounded-3xl bg-white p-5 shadow-lg">
            <h2 className="text-xl font-black">Seguridad de la cuenta</h2>
            <p className="mt-1 break-all text-sm text-gray-600">{usuario?.email}</p>
            <button
              type="button"
              onClick={() => void solicitarCambioClave()}
              disabled={solicitandoClave || !usuario?.email}
              className="mt-4 rounded-xl bg-gray-100 px-4 py-3 text-sm font-bold text-gray-900 disabled:opacity-50"
            >
              {solicitandoClave ? 'Enviando enlace…' : 'Cambiar contraseña por email'}
            </button>
            {estadoClave && <p role="status" className="mt-3 text-sm text-gray-700">{estadoClave}</p>}
          </section>
        </div>

        {rol === 'cliente' && (
          <div className="px-4 pb-4">
            <section className="bg-white rounded-3xl shadow-lg p-5">
              <h2 className="text-xl font-black">Datos comerciales</h2>
              <p className="text-sm text-gray-500 mt-1">Todos los campos son obligatorios.</p>

              {cargando && <p className="text-sm text-gray-500 mt-4">Cargando datos...</p>}
              {errorPerfil && <p role="alert" className="text-sm text-red-700 mt-4">{errorPerfil}</p>}
              {exito && <p role="status" className="text-sm text-green-700 mt-4">{exito}</p>}

              {!cargando && perfilExiste === null && (
                <button type="button" onClick={cargarUsuario} className="mt-4 font-bold text-green-700">
                  Reintentar
                </button>
              )}

              {!cargando && perfilExiste !== null && (
                <form onSubmit={guardarDatos} noValidate className="mt-4 space-y-4">
                  {sugerencia && Object.values(datos).some(valor => !valor.trim()) && (
                    <button
                      type="button"
                      disabled={guardando || conflicto}
                      onClick={() => setDatos(actual => ({
                        empresa: actual.empresa.trim() ? actual.empresa : sugerencia.empresa,
                        contacto: actual.contacto.trim() ? actual.contacto : sugerencia.contacto,
                        telefono: actual.telefono.trim() ? actual.telefono : sugerencia.telefono,
                        direccion: actual.direccion.trim() ? actual.direccion : sugerencia.direccion,
                        cif: actual.cif.trim() ? actual.cif : sugerencia.cif
                      }))}
                      className="text-sm font-bold text-green-700"
                    >
                      Completar campos vacíos con datos del registro
                    </button>
                  )}
                  {camposComerciales.map(({ nombre, etiqueta }) => (
                    <div key={nombre}>
                      <label htmlFor={`perfil-${nombre}`} className="block text-sm font-bold mb-1">
                        {etiqueta} *
                      </label>
                      <input
                        id={`perfil-${nombre}`}
                        type={nombre === 'telefono' ? 'tel' : 'text'}
                        value={datos[nombre]}
                        required
                        disabled={guardando || conflicto}
                        onChange={(event) => {
                          setDatos({ ...datos, [nombre]: event.target.value })
                          setExito('')
                        }}
                        className="w-full p-4 rounded-2xl bg-gray-100"
                      />
                    </div>
                  ))}
                  <button
                    type="submit"
                    disabled={guardando || conflicto}
                    className="w-full bg-green-700 text-white rounded-2xl py-4 font-black disabled:opacity-50"
                  >
                    {guardando ? 'Guardando...' : 'Guardar datos comerciales'}
                  </button>
                </form>
              )}
              {conflicto && (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="mt-4 font-bold text-green-700"
                >
                  Recargar datos
                </button>
              )}
            </section>
          </div>
        )}

        {rol === 'cliente' && (
          <div className="px-4 pb-4">
            <section className="rounded-3xl bg-white p-5 shadow-lg">
              <h2 className="text-xl font-black">Permisos para pedidos</h2>
              {errorPermisos && <p role="alert" className="mt-3 text-sm text-red-700">{errorPermisos}</p>}
              {!errorPermisos && !permisosPedido && <p className="mt-3 text-sm text-gray-600">Consultando permisos…</p>}
              {permisosPedido && (
                <>
                  <p className={`mt-3 font-bold ${permisosPedido.autorizado ? 'text-green-800' : 'text-amber-800'}`}>
                    {permisosPedido.autorizado ? 'Cuenta autorizada para realizar pedidos' : 'Cuenta pendiente de autorización comercial'}
                  </p>
                  <ul className="mt-3 space-y-2 text-sm text-gray-700">
                    <li>{permisosPedido.contra_entrega ? '✓' : '—'} Contra entrega</li>
                    <li>{permisosPedido.aplazado ? '✓' : '—'} Pago aplazado</li>
                    <li>{permisosPedido.tarjeta && tarjetaDisponible ? '✓ Tarjeta anticipada' : permisosPedido.tarjeta ? '— Tarjeta anticipada (temporalmente desactivada)' : '— Tarjeta anticipada'}</li>
                  </ul>
                  <p className="mt-3 text-sm text-gray-600">
                    Modalidad predeterminada: {permisosPedido.predeterminado === 'contra_entrega'
                      ? 'Contra entrega'
                      : permisosPedido.predeterminado === 'aplazado'
                        ? 'Pago aplazado'
                        : permisosPedido.predeterminado === 'tarjeta'
                          ? 'Tarjeta anticipada'
                          : 'Ninguna'}
                  </p>
                  <p className="mt-2 text-xs text-gray-500">Para cambiar estos permisos, contacta con FRUTALL.</p>
                </>
              )}
            </section>
          </div>
        )}

        {/* LOGOUT */}

        <div className="p-4">

          <button
            onClick={cerrarSesion}
            className="
              w-full
              bg-red-600
              text-white
              rounded-3xl
              py-4
              font-black
              shadow-lg
            "
          >
            Cerrar sesión
          </button>

        </div>

      </div>

      <BottomNav />

    </MobileLayout>

  )

}

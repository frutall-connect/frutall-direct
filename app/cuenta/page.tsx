'use client'

import { confirmar } from '@/lib/avisosApp'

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

const camposContacto: { nombre: 'contacto' | 'telefono'; etiqueta: string }[] = [
  { nombre: 'contacto', etiqueta: 'Persona de contacto' },
  { nombre: 'telefono', etiqueta: 'Teléfono' }
]

type PermisosPedido = {
  autorizado: boolean
  tarjeta: boolean
  contra_entrega: boolean
  aplazado: boolean
  predeterminado: 'tarjeta' | 'contra_entrega' | 'aplazado' | null
}

type DatosEmpresa = { nombre_fiscal: string; nombre_comercial: string; nif_cif: string; direccion_fiscal: string; iban: string }
type DireccionEntrega = { id: string; alias: string; direccion: string; codigo_postal: string; localidad: string; provincia: string; pais: string; indicaciones: string; predeterminada: boolean }
type FormularioDireccion = Omit<DireccionEntrega, 'id'> & { id: string }
const datosEmpresaVacios: DatosEmpresa = { nombre_fiscal: '', nombre_comercial: '', nif_cif: '', direccion_fiscal: '', iban: '' }
const direccionVacia: FormularioDireccion = { id: '', alias: '', direccion: '', codigo_postal: '', localidad: '', provincia: '', pais: 'España', indicaciones: '', predeterminada: false }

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
  const [datosEmpresa, setDatosEmpresa] = useState<DatosEmpresa>(datosEmpresaVacios)
  const [empresaDisponible, setEmpresaDisponible] = useState(false)
  const [direccionesEntrega, setDireccionesEntrega] = useState<DireccionEntrega[]>([])
  const [formularioDireccion, setFormularioDireccion] = useState<FormularioDireccion>(direccionVacia)
  const [guardandoEmpresa, setGuardandoEmpresa] = useState(false)
  const [guardandoDireccion, setGuardandoDireccion] = useState(false)
  const [errorEmpresa, setErrorEmpresa] = useState('')
  const [exitoEmpresa, setExitoEmpresa] = useState('')
  const [errorDireccion, setErrorDireccion] = useState('')
  const [exitoDireccion, setExitoDireccion] = useState('')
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
    setErrorEmpresa('')
    setExitoEmpresa('')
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
        await cargarDatosEmpresa()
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

  async function cargarDatosEmpresa() {
    const { data, error } = await supabase.rpc('frutall_cuenta_empresa')
    setEmpresaDisponible(!error)
    if (error || !data || typeof data !== 'object') {
      setErrorEmpresa('No se pudieron cargar los datos fiscales y direcciones. Hay que instalar su SQL seguro en Supabase.')
      setDatosEmpresa(datosEmpresaVacios)
      setDireccionesEntrega([])
      return
    }
    const respuesta = data as Record<string, unknown>
    const campos = respuesta.datos_fiscales && typeof respuesta.datos_fiscales === 'object'
      ? respuesta.datos_fiscales as Record<string, unknown>
      : respuesta
    setDatosEmpresa({
      nombre_fiscal: typeof campos.nombre_fiscal === 'string' ? campos.nombre_fiscal : '',
      nombre_comercial: typeof campos.nombre_comercial === 'string' ? campos.nombre_comercial : '',
      nif_cif: typeof campos.nif_cif === 'string' ? campos.nif_cif : '',
      direccion_fiscal: typeof campos.direccion_fiscal === 'string' ? campos.direccion_fiscal : '',
      iban: typeof campos.iban === 'string' ? campos.iban : ''
    })
    // Los campos históricos siguen siendo necesarios para algunas validaciones
    // del checkout; mantenerlos alineados con los datos fiscales evita bloquear
    // las cuentas actuales al actualizar esta sección.
    setDatos(actual => ({
      ...actual,
      empresa: (typeof campos.nombre_comercial === 'string' && campos.nombre_comercial.trim())
        || (typeof campos.nombre_fiscal === 'string' ? campos.nombre_fiscal : actual.empresa),
      direccion: typeof campos.direccion_fiscal === 'string' && campos.direccion_fiscal.trim()
        ? campos.direccion_fiscal : actual.direccion,
      cif: typeof campos.nif_cif === 'string' && campos.nif_cif.trim() ? campos.nif_cif : actual.cif
    }))
    setDireccionesEntrega(Array.isArray(respuesta.direcciones) ? respuesta.direcciones as DireccionEntrega[] : [])
    setErrorEmpresa('')
  }

  async function guardarEmpresa(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!usuario || !empresaDisponible || guardandoEmpresa) return
    setGuardandoEmpresa(true)
    setErrorEmpresa('')
    setExitoEmpresa('')
    try {
      const { data: authData, error: errorSesion } = await supabase.auth.getUser()
      if (errorSesion) throw errorSesion
      if (authData.user?.id !== usuario.id) {
        setErrorEmpresa('La sesión ha cambiado. Recarga la página antes de guardar.')
        return
      }
      const { error } = await supabase.rpc('frutall_cuenta_empresa_guardar', {
        p_nombre_fiscal: datosEmpresa.nombre_fiscal,
        p_nombre_comercial: datosEmpresa.nombre_comercial,
        p_nif_cif: datosEmpresa.nif_cif,
        p_direccion_fiscal: datosEmpresa.direccion_fiscal,
        p_iban: datosEmpresa.iban
      })
      if (error) {
        setErrorEmpresa(error.code === '22023'
          ? error.message?.includes('IBAN') ? 'El IBAN no parece válido. Revisa el país y los dígitos.' : 'Completa el nombre fiscal, NIF/CIF y dirección fiscal.'
          : 'No se pudieron guardar los datos. Comprueba que el SQL de datos de empresa esté instalado.')
        return
      }
      setDatos(actual => ({
        ...actual,
        empresa: datosEmpresa.nombre_comercial.trim() || datosEmpresa.nombre_fiscal.trim(),
        direccion: datosEmpresa.direccion_fiscal.trim(),
        cif: datosEmpresa.nif_cif.trim().toUpperCase()
      }))
      await cargarDatosEmpresa()
      setExitoEmpresa('Datos fiscales, comerciales y bancarios guardados.')
    } catch (error) {
      console.error('Error al guardar los datos fiscales:', error)
      setErrorEmpresa('No se pudieron guardar los datos. Inténtalo de nuevo.')
    } finally {
      setGuardandoEmpresa(false)
    }
  }

  async function guardarDireccion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!empresaDisponible || guardandoDireccion) return
    setGuardandoDireccion(true); setErrorDireccion(''); setExitoDireccion('')
    const { data, error } = await supabase.rpc('frutall_cuenta_direccion_guardar', {
      p_id: formularioDireccion.id || null,
      p_alias: formularioDireccion.alias,
      p_direccion: formularioDireccion.direccion,
      p_codigo_postal: formularioDireccion.codigo_postal,
      p_localidad: formularioDireccion.localidad,
      p_provincia: formularioDireccion.provincia,
      p_pais: formularioDireccion.pais,
      p_indicaciones: formularioDireccion.indicaciones,
      p_predeterminada: formularioDireccion.predeterminada
    })
    setGuardandoDireccion(false)
    if (error || typeof data !== 'string') {
      setErrorDireccion('No se pudo guardar esta dirección. Comprueba los datos e inténtalo de nuevo.')
      return
    }
    setFormularioDireccion(direccionVacia)
    setExitoDireccion('Dirección guardada.')
    await cargarDatosEmpresa()
  }

  async function eliminarDireccion(id: string) {
    if (!await confirmar('¿Quieres quitar esta dirección de entrega? Los pedidos anteriores conservarán la dirección que tenían.')) return
    setErrorDireccion(''); setExitoDireccion('')
    const { error } = await supabase.rpc('frutall_cuenta_direccion_eliminar', { p_id: id })
    if (error) { setErrorDireccion('No se pudo quitar la dirección. Actualiza la página e inténtalo de nuevo.'); return }
    setExitoDireccion('Dirección retirada de la cuenta.')
    await cargarDatosEmpresa()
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

    await supabase.auth.signOut({ scope: 'local' })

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
              <h2 className="text-xl font-black">Datos de contacto</h2>
              <p className="text-sm text-gray-500 mt-1">El contacto y teléfono se usan para coordinar tus pedidos. Los datos fiscales se editan por separado.</p>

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
                  {sugerencia && (!datos.contacto.trim() || !datos.telefono.trim()) && (
                    <button
                      type="button"
                      disabled={guardando || conflicto}
                      onClick={() => setDatos(actual => ({
                        empresa: actual.empresa.trim() ? actual.empresa : sugerencia.empresa,
                        contacto: actual.contacto.trim() ? actual.contacto : sugerencia.contacto,
                        telefono: actual.telefono.trim() ? actual.telefono : sugerencia.telefono,
                        direccion: actual.direccion.trim() ? actual.direccion : sugerencia.direccion,
                        poblacion: actual.poblacion.trim() ? actual.poblacion : sugerencia.poblacion,
                        cif: actual.cif.trim() ? actual.cif : sugerencia.cif
                      }))}
                      className="text-sm font-bold text-green-700"
                    >
                      Completar campos vacíos con datos del registro
                    </button>
                  )}
                  {camposContacto.map(({ nombre, etiqueta }) => (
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
                  <div>
                    <label htmlFor="perfil-poblacion" className="block text-sm font-bold mb-1">Población *</label>
                    <input
                      id="perfil-poblacion"
                      type="text"
                      autoComplete="address-level2"
                      maxLength={120}
                      value={datos.poblacion}
                      required
                      disabled={guardando || conflicto}
                      onChange={(event) => {
                        setDatos({ ...datos, poblacion: event.currentTarget.value })
                        setExito('')
                      }}
                      className="w-full p-4 rounded-2xl bg-gray-100"
                    />
                  </div>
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
          <div className="space-y-4 px-4 pb-4">
            <section className="rounded-3xl bg-white p-5 shadow-lg">
              <h2 className="text-xl font-black">Datos fiscales, comerciales y bancarios</h2>
              <p className="mt-1 text-sm text-gray-600">El nombre fiscal y el NIF/CIF se utilizarán para facturar. El nombre comercial puede ser distinto. Si es el mismo, puedes dejarlo vacío.</p>
              {!empresaDisponible && !errorEmpresa && <p className="mt-4 text-sm text-gray-500">Cargando los datos de empresa…</p>}
              {errorEmpresa && <p role="alert" className="mt-4 text-sm text-red-700">{errorEmpresa}</p>}
              {exitoEmpresa && <p role="status" className="mt-4 text-sm text-green-700">{exitoEmpresa}</p>}
              <form onSubmit={guardarEmpresa} className="mt-4 space-y-3">
                <label className="block text-sm font-bold">Nombre fiscal o razón social *<input required maxLength={200} value={datosEmpresa.nombre_fiscal} disabled={!empresaDisponible || guardandoEmpresa} onChange={event => setDatosEmpresa(actual => ({ ...actual, nombre_fiscal: event.currentTarget.value }))} className="mt-1 w-full rounded-2xl bg-gray-100 p-4 disabled:opacity-60" /></label>
                <label className="block text-sm font-bold">Nombre comercial (opcional)<input maxLength={200} value={datosEmpresa.nombre_comercial} disabled={!empresaDisponible || guardandoEmpresa} onChange={event => setDatosEmpresa(actual => ({ ...actual, nombre_comercial: event.currentTarget.value }))} className="mt-1 w-full rounded-2xl bg-gray-100 p-4 disabled:opacity-60" /><span className="mt-1 block text-xs font-normal text-gray-500">El que conocen tus clientes; por ejemplo, «Frutas de la O».</span></label>
                <label className="block text-sm font-bold">NIF/CIF para facturación *<input required maxLength={40} autoCapitalize="characters" value={datosEmpresa.nif_cif} disabled={!empresaDisponible || guardandoEmpresa} onChange={event => setDatosEmpresa(actual => ({ ...actual, nif_cif: event.currentTarget.value.toUpperCase() }))} className="mt-1 w-full rounded-2xl bg-gray-100 p-4 disabled:opacity-60" /><span className="mt-1 block text-xs font-normal text-gray-500">Introduce el identificador fiscal que debe figurar en la factura: NIF/CIF de empresa o autónomo, o DNI/NIE si corresponde.</span></label>
                <label className="block text-sm font-bold">Dirección fiscal *<textarea required maxLength={1000} rows={3} value={datosEmpresa.direccion_fiscal} disabled={!empresaDisponible || guardandoEmpresa} onChange={event => setDatosEmpresa(actual => ({ ...actual, direccion_fiscal: event.currentTarget.value }))} placeholder="Calle, número, código postal, localidad y provincia" className="mt-1 w-full rounded-2xl bg-gray-100 p-4 disabled:opacity-60" /></label>
                <div className="border-t pt-3">
                  <label className="block text-sm font-bold">IBAN para domiciliación (opcional)<input type="text" inputMode="text" autoComplete="off" autoCapitalize="characters" maxLength={42} value={datosEmpresa.iban} disabled={!empresaDisponible || guardandoEmpresa} onChange={event => setDatosEmpresa(actual => ({ ...actual, iban: event.currentTarget.value.toUpperCase() }))} placeholder="ES12 1234 5678 9012 3456 7890" className="mt-1 w-full rounded-2xl bg-gray-100 p-4 disabled:opacity-60" /></label>
                  <p className="mt-1 text-xs text-gray-500">Puedes dejarlo vacío o borrarlo. Guardarlo no autoriza ni activa cargos bancarios; solo lo verás tú y el personal administrativo autorizado.</p>
                </div>
                <button type="submit" disabled={!empresaDisponible || guardandoEmpresa} className="w-full rounded-2xl bg-green-700 py-4 font-black text-white disabled:cursor-not-allowed disabled:opacity-50">{guardandoEmpresa ? 'Guardando…' : 'Guardar datos de empresa'}</button>
              </form>
            </section>

            <section className="rounded-3xl bg-white p-5 shadow-lg">
              <h2 className="text-xl font-black">Direcciones de entrega</h2>
              <p className="mt-1 text-sm text-gray-600">Guarda cada establecimiento con un nombre reconocible. En cada pedido podrás seleccionar dónde entregarlo; la dirección elegida quedará guardada en ese pedido.</p>
              {direccionesEntrega.length > 0 && <div className="mt-4 space-y-2">{direccionesEntrega.map(direccion => <article key={direccion.id} className="rounded-2xl border border-gray-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-black">{direccion.alias}</h3>{direccion.predeterminada && <span className="rounded-full bg-green-100 px-2 py-1 text-xs font-bold text-green-800">Principal</span>}</div><p className="mt-1 text-sm">{direccion.direccion}</p><p className="text-sm text-gray-600">{[direccion.codigo_postal, direccion.localidad, direccion.provincia, direccion.pais].filter(Boolean).join(', ')}</p>{direccion.indicaciones && <p className="mt-1 text-xs text-gray-500">Indicaciones: {direccion.indicaciones}</p>}</div><div className="flex gap-3 text-sm font-bold"><button type="button" onClick={() => { setFormularioDireccion(direccion); setErrorDireccion(''); setExitoDireccion('') }} className="text-green-800 underline">Editar</button><button type="button" onClick={() => void eliminarDireccion(direccion.id)} className="text-red-700 underline">Quitar</button></div></div>
              </article>)}</div>}
              {!direccionesEntrega.length && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Añade al menos una dirección antes de formalizar un pedido.</p>}
              {errorDireccion && <p role="alert" className="mt-4 text-sm text-red-700">{errorDireccion}</p>}
              {exitoDireccion && <p role="status" className="mt-4 text-sm text-green-700">{exitoDireccion}</p>}
              <form onSubmit={guardarDireccion} className="mt-5 space-y-3 border-t pt-4">
                <h3 className="font-black">{formularioDireccion.id ? 'Editar establecimiento' : 'Añadir establecimiento'}</h3>
                <label className="block text-sm font-bold">Nombre del establecimiento *<input required maxLength={120} value={formularioDireccion.alias} onChange={event => setFormularioDireccion(actual => ({ ...actual, alias: event.currentTarget.value }))} placeholder="Tienda centro, almacén, restaurante…" className="mt-1 w-full rounded-2xl bg-gray-100 p-4" /></label>
                <label className="block text-sm font-bold">Dirección *<input required maxLength={500} value={formularioDireccion.direccion} onChange={event => setFormularioDireccion(actual => ({ ...actual, direccion: event.currentTarget.value }))} placeholder="Calle, número, nave, puerta…" className="mt-1 w-full rounded-2xl bg-gray-100 p-4" /></label>
                <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-bold">Código postal<input maxLength={20} value={formularioDireccion.codigo_postal} onChange={event => setFormularioDireccion(actual => ({ ...actual, codigo_postal: event.currentTarget.value }))} className="mt-1 w-full rounded-2xl bg-gray-100 p-4" /></label><label className="block text-sm font-bold">Localidad<input maxLength={120} value={formularioDireccion.localidad} onChange={event => setFormularioDireccion(actual => ({ ...actual, localidad: event.currentTarget.value }))} className="mt-1 w-full rounded-2xl bg-gray-100 p-4" /></label><label className="block text-sm font-bold">Provincia<input maxLength={120} value={formularioDireccion.provincia} onChange={event => setFormularioDireccion(actual => ({ ...actual, provincia: event.currentTarget.value }))} className="mt-1 w-full rounded-2xl bg-gray-100 p-4" /></label><label className="block text-sm font-bold">País<input maxLength={120} value={formularioDireccion.pais} onChange={event => setFormularioDireccion(actual => ({ ...actual, pais: event.currentTarget.value }))} className="mt-1 w-full rounded-2xl bg-gray-100 p-4" /></label></div>
                <label className="block text-sm font-bold">Indicaciones para el reparto<textarea maxLength={1000} rows={2} value={formularioDireccion.indicaciones} onChange={event => setFormularioDireccion(actual => ({ ...actual, indicaciones: event.currentTarget.value }))} placeholder="Horario, acceso, muelle, persona de recepción…" className="mt-1 w-full rounded-2xl bg-gray-100 p-4" /></label>
                <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={formularioDireccion.predeterminada} onChange={event => setFormularioDireccion(actual => ({ ...actual, predeterminada: event.currentTarget.checked }))} /> Usar como dirección principal</label>
                <div className="flex flex-wrap gap-3"><button type="submit" disabled={!empresaDisponible || guardandoDireccion} className="rounded-2xl bg-green-700 px-5 py-3 font-black text-white disabled:opacity-50">{guardandoDireccion ? 'Guardando…' : formularioDireccion.id ? 'Guardar cambios' : 'Añadir dirección'}</button>{formularioDireccion.id && <button type="button" onClick={() => setFormularioDireccion(direccionVacia)} className="rounded-2xl border px-5 py-3 font-bold">Cancelar edición</button>}</div>
              </form>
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
                  <p className="mt-2 text-xs text-gray-500">Para cambiar estos permisos, contacta con Hortofrut360.</p>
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

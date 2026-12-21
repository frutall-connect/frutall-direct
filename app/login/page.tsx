'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import CampoPassword from '@/components/CampoPassword'
import { resolverDestino } from '@/lib/resolverDestino'
import { registrarAccesoSeguridad } from '@/lib/registrarAccesoSeguridad'
import AvisoSeguridadAcceso from '@/components/AvisoSeguridadAcceso'
import TerminosAcceso from '@/components/TerminosAcceso'

import { supabase } from '@/lib/supabaseClient'
import { iniciarSesion, registrarCliente } from './registro'

export default function LoginPage() {

  const [aceptaAcceso, setAceptaAcceso] = useState(false)
  const [tipoEspacio, setTipoEspacio] = useState<'direct' | 'connect' | null>(null)
  const [modoRegistro, setModoRegistro] =
    useState(false)

  const [email, setEmail] =
    useState('')

  const [password, setPassword] =
    useState('')

  const [empresa, setEmpresa] =
    useState('')

  const [contacto, setContacto] =
    useState('')

  const [telefono, setTelefono] =
    useState('')

  const [direccion, setDireccion] =
    useState('')

  const [poblacion, setPoblacion] =
    useState('')

  const [cif, setCif] =
    useState('')

  const [aceptaCondicionesPrueba, setAceptaCondicionesPrueba] = useState(false)
  const [confirmaPrivacidadPrueba, setConfirmaPrivacidadPrueba] = useState(false)

  const [mensaje, setMensaje] = useState('')
  const [errorAcceso, setErrorAcceso] = useState('')
  const [registroEnviado, setRegistroEnviado] = useState<'confirmar-correo' | 'pendiente' | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const ocupadoRef = useRef(false)

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('estado') === 'pendiente') {
      setRegistroEnviado('pendiente')
    }
  }, [])

  async function login() {
    if (!aceptaAcceso) { setErrorAcceso('Acepta los términos de acceso para continuar.'); return }
    if (ocupadoRef.current) return
    ocupadoRef.current = true
    setOcupado(true)
    setMensaje('')
    setErrorAcceso('')
    try {
      const resultado = await iniciarSesion(email, password)
      if (resultado !== 'pendiente') { const registrado = await registrarAccesoSeguridad(); if (!registrado) console.warn('No se pudo registrar el acceso de seguridad') }
      if (resultado === 'pendiente') {
        setRegistroEnviado('pendiente')
      } else {
        window.location.href = resultado === 'incompleto' ? '/cuenta' : (await resolverDestino()).inicio
      }
    } catch {
      console.error('Error al iniciar sesión o preparar el perfil')
      setErrorAcceso('No se pudo iniciar sesión o preparar el perfil. Comprueba tus credenciales y vuelve a intentarlo; si ya tienes sesión, revisa Mi Cuenta.')
    } finally {
      ocupadoRef.current = false
      setOcupado(false)
    }
  }

  async function register() {
    if (!aceptaAcceso) { setErrorAcceso('Acepta los términos de acceso para continuar.'); return }
    if (ocupadoRef.current) return
    if (!tipoEspacio) {
      setErrorAcceso('Selecciona Direct o Connect para solicitar el acceso.')
      return
    }
    if (!aceptaCondicionesPrueba || !confirmaPrivacidadPrueba) {
      setErrorAcceso('Para continuar en esta demostración, revisa y marca las dos casillas de documentación de prueba.')
      return
    }
    ocupadoRef.current = true
    setOcupado(true)
    setMensaje('')
    setErrorAcceso('')
    try {
      const resultado = await registrarCliente(
        email,
        password,
        { empresa, contacto, telefono, direccion, poblacion, cif },
        `${window.location.origin}/auth/confirmar`,
        { condiciones: aceptaCondicionesPrueba, avisoPrivacidadLeido: confirmaPrivacidadPrueba },
        tipoEspacio
      )
      if (resultado === 'incompleto_registro') {
        setErrorAcceso('Completa los seis datos comerciales obligatorios.')
      } else if (resultado === 'documentos_no_aceptados') {
        setErrorAcceso('Marca las casillas de prueba para continuar.')
      } else if (resultado === 'confirmacion_pendiente') {
        setRegistroEnviado('confirmar-correo')
      } else if (resultado === 'pendiente') {
        setRegistroEnviado('pendiente')
      } else {
        window.location.href = resultado === 'incompleto' ? '/cuenta' : (await resolverDestino()).inicio
      }
    } catch (error) {
      const fallo = error as { code?: string; message?: string }
      console.error('Error al registrar o preparar el perfil:', { code: fallo?.code, message: fallo?.message })
      const codigo = fallo?.code ? ` (código ${fallo.code})` : ''
      const explicacion = fallo?.code === 'signup_disabled'
        ? 'Las altas de usuario están desactivadas en Supabase. Un administrador debe habilitarlas para esta prueba.'
        : 'Si la cuenta ya se creó, inicia sesión y completa los datos en Mi Cuenta.'
      setErrorAcceso(`No se pudo completar el registro o guardar el perfil${codigo}. ${explicacion}`)
    } finally {
      ocupadoRef.current = false
      setOcupado(false)
    }
  }

  async function recuperarPassword() {

    if (!email) {

      alert('Introduce tu email')

      return

    }

    const { error } =

      await supabase.auth.resetPasswordForEmail(

        email,

        {
          redirectTo:
            window.location.origin + '/reset-password'
        }

      )

    if (error) {

      alert(error.message)

      return

    }

    alert(
      'Te hemos enviado un email'
    )

  }

  if (registroEnviado) {
    return (
      <main className="min-h-screen bg-white flex items-center justify-center p-4">
        <section className="w-full max-w-md rounded-3xl bg-white p-8 shadow-xl">
          <p className="text-sm font-black uppercase tracking-wide text-green-700">Hortofrut360</p>
          <h1 className="mt-3 text-3xl font-black text-slate-950">
            {registroEnviado === 'confirmar-correo' ? 'Solicitud enviada' : 'Solicitud recibida'}
          </h1>
          <p role="status" className="mt-5 text-lg leading-relaxed text-slate-700">
            {registroEnviado === 'confirmar-correo'
              ? 'Hemos recibido tus datos. Revisa tu correo y confirma la cuenta. Después, un administrador comprobará los datos de empresa y autorizará el acceso al espacio solicitado.'
              : 'Hemos recibido tus datos. Un administrador comprobará la empresa y autorizará el acceso al espacio solicitado. Hasta entonces no podrás ver los productos, precios ni ofertas.'}
          </p>
          <p className="mt-4 text-sm text-slate-500">No hace falta volver a enviar el formulario.</p>
          <Link href="/documentos-prueba" className="mt-5 inline-block font-bold text-emerald-800 underline">Consultar documentos de demostración</Link>
          <Link href="/login" className="mt-6 block w-full rounded-2xl bg-green-700 px-5 py-4 text-center font-black text-white">Volver al acceso</Link>
        </section>
      </main>
    )
  }

  return (

    <main
      className="
        min-h-screen
        bg-white
        flex
        items-center
        justify-center
        p-4
      "
    >

      <div
        className="
          bg-white
          rounded-3xl
          shadow-xl
          p-8
          w-full
          max-w-md
        "
      >

        <h1>
          {/* El logotipo mantiene su proporción en pantallas estrechas. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-hortofrut360.png" alt="Hortofrut360" className="block h-auto w-full max-w-[260px] object-contain" />
        </h1>

        <p
          className="
            text-gray-500
            mt-2
            mb-8
          "
        >
          {
            modoRegistro

              ? 'Crear cuenta empresa'

              : 'Accede a tu cuenta'
          }
        </p>

        <div className="space-y-4">

          {mensaje && <p role="status" className="text-sm text-green-700">{mensaje}</p>}
          {errorAcceso && (
            <p role="alert" className="text-sm text-red-700">
              {errorAcceso} <Link href="/cuenta" className="underline">Mi Cuenta</Link>
            </p>
          )}

          {modoRegistro && <fieldset className="space-y-2">
            <legend className="mb-2 font-bold text-slate-800">¿Qué espacio deseas utilizar?</legend>
            {(['direct','connect'] as const).map(tipo => <button key={tipo} type="button" onClick={() => setTipoEspacio(tipo)}
              aria-pressed={tipoEspacio === tipo} className={`w-full rounded-xl border p-3 text-left ${tipoEspacio === tipo ? 'border-green-700 bg-green-50' : 'border-slate-200'}`}>
              <strong>{tipo === 'direct' ? 'Direct' : 'Connect'}</strong>
              <span className="block text-sm text-slate-600">{tipo === 'direct' ? 'Compras de minoristas y gestión de almacenes' : 'Producciones de agricultores para almacenes'}</span>
            </button>)}
          </fieldset>}
          {modoRegistro && (

            <>
              <p className="text-sm text-gray-500">Necesitamos estos datos para abrir tu cuenta. Después podrás completar por separado los datos fiscales y añadir uno o varios establecimientos de entrega.</p>

              <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                <p className="font-black">Documentos de prueba · sin valor jurídico</p>
                <p className="mt-1">Estos borradores son solo para enseñar el flujo a Justo. No son condiciones legales vigentes ni una base válida para contratar o tratar datos.</p>
                <Link href="/documentos-prueba" target="_blank" rel="noreferrer" className="mt-2 inline-block font-bold underline">Ver todos los documentos de prueba</Link>
                <label className="mt-4 flex items-start gap-3">
                  <input type="checkbox" checked={aceptaCondicionesPrueba} onChange={event => setAceptaCondicionesPrueba(event.currentTarget.checked)} className="mt-1" />
                  <span>Para probar la pantalla, acepto las <a href="/documentos-prueba/02_Condiciones_plataforma.docx" target="_blank" rel="noreferrer" className="font-bold underline">condiciones de uso de prueba</a>. Esta marca no tiene efecto legal. *</span>
                </label>
                <label className="mt-3 flex items-start gap-3">
                  <input type="checkbox" checked={confirmaPrivacidadPrueba} onChange={event => setConfirmaPrivacidadPrueba(event.currentTarget.checked)} className="mt-1" />
                  <span>Para probar la pantalla, confirmo que he abierto el <a href="/documentos-prueba/05_Aviso_privacidad.docx" target="_blank" rel="noreferrer" className="font-bold underline">aviso de privacidad de prueba</a>. No es un consentimiento válido de protección de datos. *</span>
                </label>
              </section>

              <input
                type="text"
                placeholder="Nombre comercial o de empresa"
                aria-label="Nombre comercial o de empresa, obligatorio"
                required
                value={empresa}
                onChange={(e) =>
                  setEmpresa(
                    e.target.value
                  )
                }
                className="
                  w-full
                  p-4
                  rounded-2xl
                  bg-gray-100
                "
              />

              <input
                type="text"
                placeholder="Persona contacto"
                aria-label="Persona de contacto, obligatorio"
                required
                value={contacto}
                onChange={(e) =>
                  setContacto(
                    e.target.value
                  )
                }
                className="
                  w-full
                  p-4
                  rounded-2xl
                  bg-gray-100
                "
              />

              <input
                type="tel"
                placeholder="Teléfono"
                aria-label="Teléfono, obligatorio"
                required
                value={telefono}
                onChange={(e) =>
                  setTelefono(
                    e.target.value
                  )
                }
                className="
                  w-full
                  p-4
                  rounded-2xl
                  bg-gray-100
                "
              />

              <input
                type="text"
                placeholder="Dirección fiscal o principal"
                aria-label="Dirección fiscal o principal, obligatorio"
                required
                value={direccion}
                onChange={(e) =>
                  setDireccion(
                    e.target.value
                  )
                }
                className="
                  w-full
                  p-4
                  rounded-2xl
                  bg-gray-100
                "
              />

              <input
                type="text"
                placeholder="Población"
                aria-label="Población, obligatoria"
                autoComplete="address-level2"
                required
                maxLength={120}
                value={poblacion}
                onChange={(e) => setPoblacion(e.target.value)}
                className="w-full p-4 rounded-2xl bg-gray-100"
              />

              <input
                type="text"
                placeholder="NIF/CIF para facturación"
                aria-label="NIF o CIF para facturación, obligatorio"
                required
                value={cif}
                onChange={(e) =>
                  setCif(
                    e.target.value
                  )
                }
                className="
                  w-full
                  p-4
                  rounded-2xl
                  bg-gray-100
                "
              />

            </>

          )}

          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) =>
              setEmail(e.target.value)
            }
            className="
              w-full
              p-4
              rounded-2xl
              bg-gray-100
            "
          />

          <CampoPassword value={password} onChange={setPassword} autoComplete={modoRegistro ? 'new-password' : 'current-password'} />

          <AvisoSeguridadAcceso />
          <TerminosAcceso aceptado={aceptaAcceso} alCambiar={setAceptaAcceso} />

          {!modoRegistro ? (

            <button
              onClick={login}
              disabled={ocupado}
              className="
                w-full
                bg-green-600
                text-white
                py-4
                rounded-2xl
                font-black
              "
            >
              Entrar
            </button>

          ) : (

            <button
              onClick={register}
              disabled={ocupado}
              className="
                w-full
                bg-black
                text-white
                py-4
                rounded-2xl
                font-black
              "
            >
              Crear cuenta
            </button>

          )}

          <button
            onClick={() =>
              setModoRegistro(
                !modoRegistro
              )
            }
            className="
              w-full
              text-green-700
              font-bold
            "
          >
            {
              modoRegistro

                ? 'Ya tengo cuenta'

                : 'Crear cuenta empresa'
            }
          </button>

          {!modoRegistro && (

            <button
              onClick={recuperarPassword}
              className="
                w-full
                text-sm
                text-gray-500
              "
            >
              He olvidado mi contraseña
            </button>

          )}

          <Link href="/documentos-prueba" className="block w-full text-center text-sm font-bold text-green-700 underline">
            Ver documentos de prueba de la aplicación
          </Link>

        </div>

      </div>

    </main>

  )

}




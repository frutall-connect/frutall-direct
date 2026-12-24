import { supabase } from '@/lib/supabaseClient'
import {
  cargarPerfilComercial,
  guardarPerfilComercial,
  validarDatosComerciales,
  type DatosComerciales
} from '@/app/cuenta/perfilComercial'

export function datosDelRegistro(metadata: unknown): DatosComerciales | null {
  if (!metadata || typeof metadata !== 'object' || !('datos_comerciales' in metadata)) return null
  const datos = metadata.datos_comerciales
  if (!datos || typeof datos !== 'object') return null
  if (!('empresa' in datos) || typeof datos.empresa !== 'string'
    || !('contacto' in datos) || typeof datos.contacto !== 'string'
    || !('telefono' in datos) || typeof datos.telefono !== 'string'
    || !('direccion' in datos) || typeof datos.direccion !== 'string'
    || !('poblacion' in datos) || typeof datos.poblacion !== 'string'
    || !('cif' in datos) || typeof datos.cif !== 'string') {
    return null
  }
  const valores = {
    empresa: datos.empresa.trim(),
    contacto: datos.contacto.trim(),
    telefono: datos.telefono.trim(),
    direccion: datos.direccion.trim(),
    poblacion: datos.poblacion.trim(),
    cif: datos.cif.trim()
  }
  return Object.values(valores).every(Boolean) ? valores : null
}

async function prepararPerfil(): Promise<'listo' | 'incompleto' | 'pendiente'> {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  if (!data.user) throw new Error('No hay una sesión autenticada')

  const perfil = await cargarPerfilComercial(data.user.id)
  if (perfil) {
    const { resolverDestino } = await import('@/lib/resolverDestino')
    const destino = await resolverDestino()
    if (destino.connect || destino.administrador) return 'listo'
    if (perfil.rol === 'cliente' && validarDatosComerciales(perfil.datos).length > 0) return 'incompleto'
    return comprobarAutorizacion(perfil.rol)
  }

  const datos = datosDelRegistro(data.user.user_metadata)
  if (!datos) return 'incompleto'

  const resultado = await guardarPerfilComercial(data.user.id, datos, false)
  if (resultado === 'guardado') return comprobarAutorizacion('cliente')
  if (resultado === 'conflicto') {
    const existente = await cargarPerfilComercial(data.user.id)
    if (!existente) throw new Error('No se pudo consultar el perfil creado')
    if (existente.rol === 'cliente' && validarDatosComerciales(existente.datos).length > 0) return 'incompleto'
    return comprobarAutorizacion(existente.rol)
  }
  throw new Error('No se pudo confirmar la creación del perfil')
}

async function comprobarAutorizacion(rol: string): Promise<'listo' | 'pendiente'> {
  if (['admin', 'superadmin'].includes(rol.trim().toLowerCase())) return 'listo'
  const { resolverDestino } = await import('@/lib/resolverDestino')
  const destino = await resolverDestino()
  return destino.direct || destino.connect ? 'listo' : 'pendiente'
}

async function cerrarSesionPendiente(resultado: 'listo' | 'incompleto' | 'pendiente') {
  if (resultado === 'pendiente') await supabase.auth.signOut({ scope: 'local' })
  return resultado
}

export async function registrarCliente(
  email: string,
  password: string,
  datos: DatosComerciales,
  redirectTo: string,
  aceptacionPrueba: { condiciones: boolean; avisoPrivacidadLeido: boolean }
) {
  if (!aceptacionPrueba.condiciones || !aceptacionPrueba.avisoPrivacidadLeido) return 'documentos_no_aceptados'
  const comerciales = datosDelRegistro({ datos_comerciales: datos })
  if (!comerciales) return 'incompleto_registro'

  const fechaAceptacionDemo = new Date().toISOString()

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        datos_comerciales: comerciales,
        aceptacion_documentos_prueba: {
          version: 'demo-2026-12-12',
          condiciones_uso_aceptadas_solo_demo: true,
          aviso_privacidad_abierto_solo_demo: true,
          fecha: fechaAceptacionDemo
        }
      },
      emailRedirectTo: redirectTo
    }
  })
  if (error) throw error
  if (!data.session) return 'confirmacion_pendiente'
  await registrarAceptacionAcceso()
  return cerrarSesionPendiente(await prepararPerfil())
}

async function registrarAceptacionAcceso() {
  const { error } = await supabase.rpc('h360_aceptar_terminos')
  if (error) {
    await supabase.auth.signOut({ scope: 'local' })
    throw new Error('No se pudo registrar la aceptación de los términos')
  }
}

export async function iniciarSesion(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
  await registrarAceptacionAcceso()
  return cerrarSesionPendiente(await prepararPerfil())
}

export async function confirmarRegistro(accessToken: string) {
  const { data, error } = await supabase.auth.getUser(accessToken)
  if (error) throw error
  if (!data.user?.email_confirmed_at) throw new Error('No se pudo confirmar el correo')

  const { data: sesion, error: errorSesion } = await supabase.auth.getUser()
  if (errorSesion) throw errorSesion
  if (!sesion.user || sesion.user.id !== data.user.id) {
    throw new Error('La sesión no coincide con la confirmación')
  }
  return cerrarSesionPendiente(await prepararPerfil())
}

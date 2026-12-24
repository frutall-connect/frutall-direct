import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  signOut: vi.fn(),
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  getUser: vi.fn(),
  cargarPerfilComercial: vi.fn(),
  guardarPerfilComercial: vi.fn()
}))

vi.mock('@/lib/supabaseClient', () => ({
  supabase: {
    rpc: mocks.rpc,
    auth: {
      signOut: mocks.signOut,
      signUp: mocks.signUp,
      signInWithPassword: mocks.signInWithPassword,
      getUser: mocks.getUser
    }
  }
}))
vi.mock('@/app/cuenta/perfilComercial', () => ({
  cargarPerfilComercial: mocks.cargarPerfilComercial,
  guardarPerfilComercial: mocks.guardarPerfilComercial,
  validarDatosComerciales: (perfil: Record<string, string | null>) =>
    ['empresa', 'contacto', 'telefono', 'direccion', 'poblacion', 'cif'].filter(campo => !perfil[campo]?.trim())
}))

import { confirmarRegistro, datosDelRegistro, iniciarSesion, registrarCliente } from './registro'

const datos = {
  empresa: 'Empresa',
  contacto: 'Contacto',
  telefono: '123456789',
  direccion: 'Dirección',
  poblacion: 'Cáceres',
  cif: 'CIF'
}
const aceptacionPrueba = { condiciones: true, avisoPrivacidadLeido: true }
const user = {
  id: 'usuario-1',
  email_confirmed_at: '2026-01-01T00:00:00Z',
  user_metadata: { datos_comerciales: datos }
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.rpc.mockResolvedValue({ data: { autorizado: true }, error: null })
  mocks.signOut.mockResolvedValue({ error: null })
  mocks.getUser.mockResolvedValue({ data: { user }, error: null })
  mocks.cargarPerfilComercial.mockResolvedValue(null)
  mocks.guardarPerfilComercial.mockResolvedValue('guardado')
})

describe('registro y autenticación', () => {
  it('valida los campos obligatorios antes de crear la cuenta', async () => {
    for (const campo of Object.keys(datos) as (keyof typeof datos)[]) {
      expect(await registrarCliente('correo', 'clave', { ...datos, [campo]: ' ' }, 'https://example.test/auth/confirmar', aceptacionPrueba))
        .toBe('incompleto_registro')
    }
    expect(mocks.signUp).not.toHaveBeenCalled()
  })

  it('conserva los datos en metadatos y no escribe el perfil sin sesión', async () => {
    mocks.signUp.mockResolvedValue({ data: { user, session: null }, error: null })
    expect(await registrarCliente('correo', 'clave', { ...datos, empresa: ' Empresa ' }, 'https://example.test/auth/confirmar', aceptacionPrueba))
      .toBe('confirmacion_pendiente')
    expect(mocks.signUp).toHaveBeenCalledWith({
      email: 'correo',
      password: 'clave',
      options: {
        data: {
          datos_comerciales: datos,
          aceptacion_documentos_prueba: {
            version: 'demo-2026-12-12',
            condiciones_uso_aceptadas_solo_demo: true,
            aviso_privacidad_abierto_solo_demo: true,
            fecha: expect.any(String)
          }
        },
        emailRedirectTo: 'https://example.test/auth/confirmar'
      }
    })
    expect(mocks.getUser).not.toHaveBeenCalled()
    expect(mocks.guardarPerfilComercial).not.toHaveBeenCalled()
  })

  it('recupera metadatos al iniciar sesión y crea solo el perfil ausente', async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: null })
    expect(await iniciarSesion('correo', 'clave')).toBe('listo')
    expect(mocks.guardarPerfilComercial).toHaveBeenCalledWith('usuario-1', datos, false)
  })

  it('prepara el perfil si el alta devuelve inmediatamente una sesión autenticada', async () => {
    mocks.signUp.mockResolvedValue({ data: { user, session: { user } }, error: null })
    expect(await registrarCliente('correo', 'clave', datos, 'https://example.test', aceptacionPrueba)).toBe('listo')
    expect(mocks.guardarPerfilComercial).toHaveBeenCalledWith('usuario-1', datos, false)
  })

  it('no sobrescribe perfiles existentes y dirige los incompletos a Mi Cuenta', async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: null })
    mocks.cargarPerfilComercial.mockResolvedValue({ rol: 'cliente', datos: { ...datos, cif: '' } })
    expect(await iniciarSesion('correo', 'clave')).toBe('incompleto')
    expect(mocks.guardarPerfilComercial).not.toHaveBeenCalled()
  })

  it('respeta perfiles administrativos sin exigir datos comerciales', async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: null })
    mocks.cargarPerfilComercial.mockResolvedValue({ rol: 'admin', datos: { ...datos, cif: '' } })
    expect(await iniciarSesion('correo', 'clave')).toBe('listo')
    expect(mocks.guardarPerfilComercial).not.toHaveBeenCalled()
  })

  it('no escribe sin usuario autenticado y gestiona metadatos ausentes', async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: null })
    mocks.getUser.mockResolvedValueOnce({ data: { user: null }, error: null })
    await expect(iniciarSesion('correo', 'clave')).rejects.toThrow()
    expect(mocks.guardarPerfilComercial).not.toHaveBeenCalled()
    mocks.getUser.mockResolvedValueOnce({ data: { user: { ...user, user_metadata: {} } }, error: null })
    expect(await iniciarSesion('correo', 'clave')).toBe('incompleto')
    expect(datosDelRegistro({ datos_comerciales: { ...datos, cif: null } })).toBeNull()
  })

  it('resuelve conflictos concurrentes sin actualizar el perfil existente', async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: null })
    mocks.guardarPerfilComercial.mockResolvedValue('conflicto')
    mocks.cargarPerfilComercial
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ rol: 'cliente', datos: { ...datos, contacto: '' } })
    expect(await iniciarSesion('correo', 'clave')).toBe('incompleto')
    expect(mocks.guardarPerfilComercial).toHaveBeenCalledTimes(1)
  })

  it('valida confirmación y sesión antes de recuperar el perfil', async () => {
    expect(await confirmarRegistro('token-confirmacion')).toBe('listo')
    expect(mocks.getUser).toHaveBeenNthCalledWith(1, 'token-confirmacion')
    expect(mocks.guardarPerfilComercial).toHaveBeenCalledWith('usuario-1', datos, false)

    mocks.guardarPerfilComercial.mockClear()
    mocks.getUser.mockResolvedValueOnce({ data: { user }, error: null })
      .mockResolvedValueOnce({ data: { user: { ...user, id: 'otro' } }, error: null })
    await expect(confirmarRegistro('token-confirmacion')).rejects.toThrow()
    expect(mocks.guardarPerfilComercial).not.toHaveBeenCalled()

    mocks.getUser.mockResolvedValueOnce({ data: { user: { ...user, email_confirmed_at: null } }, error: null })
    await expect(confirmarRegistro('token-confirmacion')).rejects.toThrow()
    expect(mocks.guardarPerfilComercial).not.toHaveBeenCalled()
  })

  it('propaga errores de autenticación y de perfil', async () => {
    const error = new Error('fallo')
    mocks.signUp.mockResolvedValue({ data: { session: null }, error })
    await expect(registrarCliente('correo', 'clave', datos, 'https://example.test', aceptacionPrueba)).rejects.toThrow('fallo')
    mocks.signInWithPassword.mockResolvedValue({ error: null })
    mocks.cargarPerfilComercial.mockRejectedValue(error)
    await expect(iniciarSesion('correo', 'clave')).rejects.toThrow('fallo')
  })
})

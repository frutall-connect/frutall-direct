import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), cargarPerfilComercial: vi.fn() }))
vi.mock('@/lib/supabaseClient', () => ({
  supabase: { auth: { getUser: mocks.getUser } }
}))
vi.mock('@/app/cuenta/perfilComercial', () => ({
  cargarPerfilComercial: mocks.cargarPerfilComercial,
  validarDatosComerciales: (datos: Record<string, string | null> | null) => {
    const campos = ['empresa', 'contacto', 'telefono', 'direccion', 'cif']
    return campos.filter(campo => !datos || !datos[campo]?.trim())
  }
}))

import { validarPerfilAntesDePedido } from './validarPerfilPedido'

const datos = {
  empresa: 'Empresa',
  contacto: 'Contacto',
  telefono: '123',
  direccion: 'Calle',
  poblacion: 'Cáceres',
  cif: 'CIF'
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.getUser.mockResolvedValue({ data: { user: { id: 'usuario-1' } }, error: null })
  mocks.cargarPerfilComercial.mockResolvedValue({ rol: 'cliente', datos })
})

describe('validación del perfil antes del pedido', () => {
  it('permite continuar solo con el usuario autenticado y datos completos', async () => {
    await expect(validarPerfilAntesDePedido()).resolves.toEqual({
      estado: 'valido',
      usuarioId: 'usuario-1'
    })
    expect(mocks.cargarPerfilComercial).toHaveBeenCalledWith('usuario-1')
  })

  it('distingue sesión ausente de error de autenticación', async () => {
    mocks.getUser.mockResolvedValueOnce({ data: { user: null }, error: null })
    await expect(validarPerfilAntesDePedido()).resolves.toEqual({ estado: 'no_autenticado' })

    mocks.getUser.mockResolvedValueOnce({ data: { user: null }, error: new Error('auth') })
    await expect(validarPerfilAntesDePedido()).resolves.toEqual({ estado: 'error_autenticacion' })

    mocks.getUser.mockRejectedValueOnce(new Error('network'))
    await expect(validarPerfilAntesDePedido()).resolves.toEqual({ estado: 'error_autenticacion' })
    expect(mocks.cargarPerfilComercial).not.toHaveBeenCalled()
  })

  it('detiene pedidos para un perfil inexistente o con datos NULL, vacíos o espacios', async () => {
    mocks.cargarPerfilComercial.mockResolvedValueOnce(null)
    await expect(validarPerfilAntesDePedido()).resolves.toMatchObject({ estado: 'incompleto' })

    mocks.cargarPerfilComercial.mockResolvedValueOnce({
      rol: 'cliente',
      datos: { ...datos, empresa: null, contacto: '', telefono: '   ' }
    })
    await expect(validarPerfilAntesDePedido()).resolves.toEqual({
      estado: 'incompleto',
      campos: ['empresa', 'contacto', 'telefono']
    })
  })

  it('distingue un error al consultar el perfil', async () => {
    mocks.cargarPerfilComercial.mockRejectedValueOnce(new Error('query'))
    await expect(validarPerfilAntesDePedido()).resolves.toEqual({ estado: 'error_perfil' })
  })
})

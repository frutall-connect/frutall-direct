import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const maybeSingle = vi.fn()
  const select = vi.fn(() => ({ maybeSingle }))
  const eq = vi.fn(() => ({ select, maybeSingle }))
  const update = vi.fn(() => ({ eq }))
  const insert = vi.fn(() => ({ select }))
  const from = vi.fn(() => ({ select: vi.fn(() => ({ eq })), update, insert }))
  return { from, eq, insert, update, select, maybeSingle }
})

vi.mock('@/lib/supabaseClient', () => ({ supabase: { from: mocks.from } }))

import {
  cargarPerfilComercial,
  guardarPerfilComercial,
  validarDatosComerciales
} from './perfilComercial'

const datos = {
  empresa: ' Empresa ',
  contacto: 'Contacto',
  telefono: '123456789',
  direccion: 'Dirección',
  poblacion: 'Cáceres',
  cif: 'CIF'
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('perfil comercial', () => {
  it('considera incompletos valores nulos, vacíos y solo espacios', () => {
    expect(validarDatosComerciales({
      empresa: null,
      contacto: '',
      telefono: '   ',
      direccion: ' Calle 1 ',
      poblacion: '',
      cif: '123'
    })).toEqual(['empresa', 'contacto', 'telefono', 'poblacion'])
    expect(validarDatosComerciales(datos)).toEqual([])
    expect(validarDatosComerciales(null)).toEqual([
      'empresa', 'contacto', 'telefono', 'direccion', 'poblacion', 'cif'
    ])
  })

  it('carga el perfil propio y presenta los campos nulos vacíos', async () => {
    mocks.maybeSingle.mockResolvedValueOnce({
      data: { rol: 'cliente', empresa: 'Empresa', contacto: null, telefono: null, direccion: null, poblacion: null, cif: null },
      error: null
    })
    expect(await cargarPerfilComercial('usuario-1')).toEqual({
      rol: 'cliente',
      datos: { empresa: 'Empresa', contacto: '', telefono: '', direccion: '', poblacion: '', cif: '' }
    })
    expect(mocks.from).toHaveBeenCalledWith('perfiles')
    expect(mocks.eq).toHaveBeenCalledWith('id', 'usuario-1')
  })

  it('distingue un perfil inexistente de un fallo de consulta', async () => {
    mocks.maybeSingle.mockResolvedValueOnce({ data: null, error: null })
    expect(await cargarPerfilComercial('usuario-1')).toBeNull()
    const error = { code: 'error_consulta' }
    mocks.maybeSingle.mockResolvedValueOnce({ data: null, error })
    await expect(cargarPerfilComercial('usuario-1')).rejects.toEqual(error)
  })

  it('rechaza cada campo obligatorio vacío sin escribir', async () => {
    for (const campo of Object.keys(datos) as (keyof typeof datos)[]) {
      expect(await guardarPerfilComercial('usuario-1', { ...datos, [campo]: '  ' }, true))
        .toBe('incompleto')
    }
    expect(mocks.from).not.toHaveBeenCalled()
  })

  it('actualiza solo los datos comerciales del usuario y exige confirmación', async () => {
    mocks.maybeSingle.mockResolvedValueOnce({ data: { id: 'usuario-1' }, error: null })
    expect(await guardarPerfilComercial('usuario-1', datos, true)).toBe('guardado')
    expect(mocks.update).toHaveBeenCalledWith({ ...datos, empresa: 'Empresa' })
    expect(mocks.eq).toHaveBeenCalledWith('id', 'usuario-1')
    expect(mocks.insert).not.toHaveBeenCalled()

    mocks.maybeSingle.mockResolvedValueOnce({ data: null, error: null })
    expect(await guardarPerfilComercial('usuario-1', datos, true)).toBe('sin_confirmacion')
  })

  it('crea el perfil sin rol y no sobrescribe ante una creación concurrente', async () => {
    mocks.maybeSingle.mockResolvedValueOnce({ data: { id: 'usuario-1' }, error: null })
    expect(await guardarPerfilComercial('usuario-1', datos, false)).toBe('guardado')
    expect(mocks.insert).toHaveBeenCalledWith({ id: 'usuario-1', ...datos, empresa: 'Empresa' })

    mocks.maybeSingle.mockResolvedValueOnce({ data: null, error: { code: '23505' } })
    mocks.maybeSingle.mockResolvedValueOnce({ data: { id: 'usuario-1' }, error: null })
    expect(await guardarPerfilComercial('usuario-1', datos, false)).toBe('conflicto')
    expect(mocks.update).not.toHaveBeenCalled()
  })

  it('no confunde otros conflictos únicos con un perfil existente', async () => {
    const error = { code: '23505' }
    mocks.maybeSingle.mockResolvedValueOnce({ data: null, error })
    mocks.maybeSingle.mockResolvedValueOnce({ data: null, error: null })
    await expect(guardarPerfilComercial('usuario-1', datos, false)).rejects.toEqual(error)
    expect(mocks.update).not.toHaveBeenCalled()
  })

  it('propaga errores de escritura y no confirma otra fila', async () => {
    const error = { code: '42501' }
    mocks.maybeSingle.mockResolvedValueOnce({ data: null, error })
    await expect(guardarPerfilComercial('usuario-1', datos, true)).rejects.toEqual(error)
    mocks.maybeSingle.mockResolvedValueOnce({ data: { id: 'otro' }, error: null })
    expect(await guardarPerfilComercial('usuario-1', datos, false)).toBe('sin_confirmacion')
  })
})

import { supabase } from '@/lib/supabaseClient'

export type DatosComerciales = {
  empresa: string
  contacto: string
  telefono: string
  direccion: string
  poblacion: string
  cif: string
}

export const datosComercialesVacios: DatosComerciales = {
  empresa: '',
  contacto: '',
  telefono: '',
  direccion: '',
  poblacion: '',
  cif: ''
}

export function validarDatosComerciales(
  datos: Partial<Record<keyof DatosComerciales, string | null | undefined>> | null | undefined
): (keyof DatosComerciales)[] {
  const campos: (keyof DatosComerciales)[] = [
    'empresa',
    'contacto',
    'telefono',
    'direccion',
    'poblacion',
    'cif'
  ]

  return campos.filter(campo => {
    const valor = datos?.[campo]
    return typeof valor !== 'string' || valor.trim().length === 0
  })
}

export async function cargarPerfilComercial(usuarioId: string) {
  const { data, error } = await supabase
    .from('perfiles')
    .select('rol, empresa, contacto, telefono, direccion, poblacion, cif')
    .eq('id', usuarioId)
    .maybeSingle()

  if (error) throw error
  if (!data) return null

  return {
    rol: typeof data.rol === 'string' ? data.rol : 'cliente',
    datos: {
      empresa: typeof data.empresa === 'string' ? data.empresa : '',
      contacto: typeof data.contacto === 'string' ? data.contacto : '',
      telefono: typeof data.telefono === 'string' ? data.telefono : '',
      direccion: typeof data.direccion === 'string' ? data.direccion : '',
      poblacion: typeof data.poblacion === 'string' ? data.poblacion : '',
      cif: typeof data.cif === 'string' ? data.cif : ''
    }
  }
}

export async function guardarPerfilComercial(
  usuarioId: string,
  datos: DatosComerciales,
  perfilExiste: boolean
): Promise<'guardado' | 'incompleto' | 'conflicto' | 'sin_confirmacion'> {
  const comerciales: DatosComerciales = {
    empresa: datos.empresa.trim(),
    contacto: datos.contacto.trim(),
    telefono: datos.telefono.trim(),
    direccion: datos.direccion.trim(),
    poblacion: datos.poblacion.trim(),
    cif: datos.cif.trim()
  }

  if (validarDatosComerciales(comerciales).length > 0) {
    return 'incompleto'
  }

  const query = perfilExiste
    ? supabase.from('perfiles').update(comerciales).eq('id', usuarioId)
    : supabase.from('perfiles').insert({ id: usuarioId, ...comerciales })
  const { data, error } = await query.select('id').maybeSingle()

  if (error) {
    if (!perfilExiste && error.code === '23505') {
      const { data: existente, error: consultaError } = await supabase
        .from('perfiles')
        .select('id')
        .eq('id', usuarioId)
        .maybeSingle()
      if (consultaError) throw consultaError
      if (existente?.id === usuarioId) return 'conflicto'
    }
    throw error
  }
  if (!data || data.id !== usuarioId) return 'sin_confirmacion'
  return 'guardado'
}

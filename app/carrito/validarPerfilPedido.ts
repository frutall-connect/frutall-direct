import { supabase } from '@/lib/supabaseClient'
import { cargarPerfilComercial, validarDatosComerciales } from '@/app/cuenta/perfilComercial'

export type ValidacionPerfilPedido =
  | { estado: 'valido'; usuarioId: string }
  | { estado: 'no_autenticado' }
  | { estado: 'error_autenticacion' }
  | { estado: 'error_perfil' }
  | { estado: 'incompleto'; campos: string[] }

export async function validarPerfilAntesDePedido(): Promise<ValidacionPerfilPedido> {
  let usuarioId: string | null = null
  try {
    const resultado = await supabase.auth.getUser()
    if (resultado.error) return { estado: 'error_autenticacion' }
    usuarioId = resultado.data.user?.id || null
  } catch {
    return { estado: 'error_autenticacion' }
  }

  if (!usuarioId) return { estado: 'no_autenticado' }

  let perfil
  try {
    perfil = await cargarPerfilComercial(usuarioId)
  } catch {
    return { estado: 'error_perfil' }
  }

  const campos = validarDatosComerciales(perfil?.datos)
  if (campos.length > 0) return { estado: 'incompleto', campos }

  return { estado: 'valido', usuarioId }
}

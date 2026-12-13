import { supabase } from '@/lib/supabaseClient'

/** True only for staff or a customer explicitly authorized by an administrator. */
export async function verificarAccesoCatalogo(): Promise<boolean> {
  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError || !authData.user) return false

  const { data, error } = await supabase.rpc('frutall_puede_ver_catalogo')
  return !error && data === true
}

'use client'
import { supabase } from '@/lib/supabaseClient'
export async function registrarAccesoSeguridad(){
 try {
  const {data}=await supabase.auth.getSession()
  if(!data.session) return false
  const r=await fetch('/api/seguridad/accesos',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token}})
  return r.ok
 } catch {return false}
}

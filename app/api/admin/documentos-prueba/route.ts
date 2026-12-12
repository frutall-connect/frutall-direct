import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const archivosPermitidos = new Set([
  '00_Guia_revision.docx',
  '01_Aviso_legal.docx',
  '02_Condiciones_plataforma.docx',
  '03_Condiciones_venta_Frutas_de_la_O.docx',
  '04_Acuerdo_colaboracion.docx',
  '05_Aviso_privacidad.docx',
  '06_Mandato_SEPA_Core.docx',
  '07_Correo_aprobacion.docx',
  '08_Modelo_albaran.docx'
])

export async function GET(request: Request) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim()
  if (!token) return NextResponse.json({ error: 'Inicia sesión con una cuenta administradora.' }, { status: 401 })

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !anonKey) return NextResponse.json({ error: 'No está disponible la configuración de autenticación.' }, { status: 503 })

  const supabase = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  })

  const { data: userData, error: userError } = await supabase.auth.getUser(token)
  if (userError || !userData.user) return NextResponse.json({ error: 'La sesión no es válida. Vuelve a iniciar sesión.' }, { status: 401 })

  const { data: role, error: roleError } = await supabase.rpc('frutall_rol_comercial')
  if (roleError) return NextResponse.json({ error: 'No se pudo verificar el permiso de administración.' }, { status: 503 })
  if (!['admin', 'superadmin'].includes(typeof role === 'string' ? role.trim().toLowerCase() : '')) {
    return NextResponse.json({ error: 'No tienes permiso para consultar estos documentos.' }, { status: 403 })
  }

  const { searchParams } = new URL(request.url)
  const file = searchParams.get('documento') || ''
  if (!archivosPermitidos.has(file)) return NextResponse.json({ error: 'Documento no encontrado.' }, { status: 404 })

  try {
    const filepath = path.join(process.cwd(), 'documentos-prueba', file)
    const bytes = await readFile(filepath)
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${file}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff'
      }
    })
  } catch {
    return NextResponse.json({ error: 'El documento todavía no está disponible en este despliegue.' }, { status: 404 })
  }
}

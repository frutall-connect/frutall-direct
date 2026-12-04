import { createClient } from '@supabase/supabase-js'
import twilio from 'twilio'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return Response.json({ error: 'Autenticación requerida' }, { status: 401 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Solicitud no válida' }, { status: 400 })
  }
  if (!body || typeof body !== 'object' || !('pedidoId' in body)
    || typeof body.pedidoId !== 'string' || !uuid.test(body.pedidoId)) {
    return Response.json({ error: 'Pedido no válido' }, { status: 400 })
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const sid = process.env.TWILIO_ACCOUNT_SID
  const authToken = process.env.TWILIO_AUTH_TOKEN
  const from = process.env.TWILIO_WHATSAPP_FROM
  const to = process.env.ADMIN_WHATSAPP
  if (!url || !key || !sid || !authToken || !from || !to) {
    console.error('Configuración incompleta de notificaciones')
    return Response.json({ error: 'No se pudo enviar la notificación' }, { status: 503 })
  }

  try {
    const cliente = createClient(url, key, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false }
    })
    const { data: auth, error: authError } = await cliente.auth.getUser(token)
    if (authError || !auth.user) {
      return Response.json({ error: 'Autenticación no válida' }, { status: 401 })
    }

    const { data: pedido, error } = await cliente.rpc('frutall_pedido_notificable', {
      p_pedido_id: body.pedidoId
    })
    if (error) {
      console.error('No se pudo verificar el pedido para notificación')
      return Response.json({ error: 'No se pudo verificar el pedido' }, { status: 503 })
    }
    if (!pedido || pedido.pedido_id !== body.pedidoId
      || !Number.isSafeInteger(pedido.total_cents) || pedido.total_cents <= 0
      || !['tarjeta', 'contra_entrega', 'aplazado'].includes(pedido.metodo_pago)) {
      return Response.json({ error: 'Pedido no autorizado para preparación' }, { status: 403 })
    }

    await twilio(sid, authToken).messages.create({
      from,
      to,
      body: `Pedido autorizado #${pedido.pedido_id}\nTotal: ${(pedido.total_cents / 100).toFixed(2)} €\nMétodo: ${pedido.metodo_pago}`
    })
    return Response.json({ ok: true })
  } catch {
    console.error('No se pudo enviar la notificación')
    return Response.json({ error: 'No se pudo enviar la notificación' }, { status: 503 })
  }
}

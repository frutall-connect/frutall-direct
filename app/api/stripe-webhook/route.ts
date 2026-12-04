import Stripe from 'stripe'
import { headers } from 'next/headers'
import { createClient } from '@supabase/supabase-js'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const estadosPosteriores = ['pagado', 'preparando', 'enviado', 'entregado']

function recibido() {
  return Response.json({ received: true })
}

function errorInterno(eventId: string, motivo: string) {
  console.error('Error procesando webhook de Stripe', { eventId, motivo })
  return new Response('No se pudo procesar el evento', { status: 500 })
}

export async function POST(request: Request) {
  const stripeKey = process.env.STRIPE_SECRET_KEY
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

  if (!stripeKey || !webhookSecret) {
    return errorInterno('no_identificado', 'configuracion_incompleta')
  }

  let stripe: Stripe
  try {
    stripe = new Stripe(stripeKey, { apiVersion: '2026-04-22.dahlia' })
  } catch {
    return errorInterno('no_identificado', 'inicializacion_stripe')
  }

  let event: Stripe.Event
  try {
    const body = await request.text()
    const signature = (await headers()).get('stripe-signature') || ''
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret)
  } catch {
    console.error('Firma o contenido del webhook de Stripe no válidos')
    return new Response('Webhook no válido', { status: 400 })
  }

  if (!event || typeof event !== 'object' || typeof event.type !== 'string') {
    return errorInterno('no_identificado', 'evento_no_verificable')
  }

  const eventId = typeof event.id === 'string' && /^evt_[a-z0-9_]{1,200}$/i.test(event.id)
    ? event.id : 'no_identificado'

  if (event.type !== 'checkout.session.completed') return recibido()

  const session = event.data?.object
  const orderId = session?.metadata?.order_id
  const attemptId = session?.metadata?.checkout_attempt_id
  const amount = session?.amount_total

  if (
    typeof session?.id !== 'string' || session.id.length === 0 || session.id.length > 255 ||
    typeof orderId !== 'string' || !uuid.test(orderId) ||
    typeof attemptId !== 'string' || !uuid.test(attemptId) ||
    session.mode !== 'payment' || session.status !== 'complete' ||
    session.payment_status !== 'paid' || session.currency !== 'eur' ||
    typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0 ||
    session.metadata?.total_cents !== String(amount)
  ) {
    return errorInterno(eventId, 'sesion_no_verificable')
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceRoleKey) {
    return errorInterno(eventId, 'configuracion_incompleta')
  }

  try {
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    })

    const { data: pedido, error: consultaError } = await supabase
      .from('pedidos')
      .select('usuario_id')
      .eq('id', orderId)
      .eq('stripe_session_id', session.id)
      .eq('checkout_attempt_id', attemptId)
      .eq('checkout_total_cents', amount)
      .eq('metodo_pago', 'tarjeta')
      .maybeSingle()

    if (consultaError) return errorInterno(eventId, 'consulta_pedido')
    if (!pedido || typeof pedido.usuario_id !== 'string' || !uuid.test(pedido.usuario_id)) {
      return errorInterno(eventId, 'asociacion_no_verificable')
    }

    const usuarioId = pedido.usuario_id
    const actualizar = (cambios: { pagado: boolean; estado?: string }) => supabase
      .from('pedidos')
      .update(cambios)
      .eq('id', orderId)
      .eq('usuario_id', usuarioId)
      .eq('stripe_session_id', session.id)
      .eq('checkout_attempt_id', attemptId)
      .eq('checkout_total_cents', amount)
      .eq('metodo_pago', 'tarjeta')
      .not('pagado', 'is', true)

    const pendiente = await actualizar({ pagado: true, estado: 'pagado' })
      .eq('estado', 'pendiente').select('id')
    if (pendiente.error || !pendiente.data) return errorInterno(eventId, 'actualizacion_pendiente')
    if (pendiente.data.length === 1) return recibido()
    if (pendiente.data.length !== 0) return errorInterno(eventId, 'filas_inesperadas')

    const posterior = await actualizar({ pagado: true })
      .in('estado', estadosPosteriores).select('id')
    if (posterior.error || !posterior.data) return errorInterno(eventId, 'actualizacion_posterior')
    if (posterior.data.length === 1) return recibido()
    if (posterior.data.length !== 0) return errorInterno(eventId, 'filas_inesperadas')

    const duplicado = await supabase
      .from('pedidos')
      .select('id')
      .eq('id', orderId)
      .eq('usuario_id', usuarioId)
      .eq('stripe_session_id', session.id)
      .eq('checkout_attempt_id', attemptId)
      .eq('checkout_total_cents', amount)
      .eq('metodo_pago', 'tarjeta')
      .eq('pagado', true)
      .in('estado', ['pendiente', ...estadosPosteriores])
      .maybeSingle()

    if (duplicado.error) return errorInterno(eventId, 'consulta_duplicado')
    if (duplicado.data) return recibido()
    return errorInterno(eventId, 'pedido_no_actualizado')
  } catch {
    return errorInterno(eventId, 'persistencia')
  }
}

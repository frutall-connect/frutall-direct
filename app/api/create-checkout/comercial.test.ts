import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  authRpc: vi.fn(),
  serviceRpc: vi.fn(),
  create: vi.fn(),
  retrieve: vi.fn()
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: (_url: string, key: string) => key === 'anon-ficticio'
    ? { auth: { getUser: mocks.getUser }, rpc: mocks.authRpc }
    : { rpc: mocks.serviceRpc }
}))
vi.mock('stripe', () => ({
  default: class {
    checkout = { sessions: { create: mocks.create, retrieve: mocks.retrieve } }
  }
}))

import { POST } from './route'

const pedidoId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const intentoId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const usuarioId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'

function request() {
  return new Request('http://localhost/api/create-checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-ficticio' },
    body: JSON.stringify({ pedidoId })
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-ficticio')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'servicio-ficticio')
  vi.stubEnv('STRIPE_SECRET_KEY', 'stripe-ficticio')
  vi.stubEnv('FRUTALL_TARJETA_HABILITADA', 'true')
  mocks.getUser.mockResolvedValue({ data: { user: { id: usuarioId } }, error: null })
  mocks.authRpc.mockResolvedValue({ data: true, error: null })
  mocks.serviceRpc.mockImplementation(async (name: string) => ({
    data: name === 'frutall_claim_checkout'
      ? {
          ok: true, code: 'claimed', attempt_id: intentoId, total_cents: 500,
          stripe_session_id: null,
          snapshot: [{ product_id: pedidoId, name: 'Producto', quantity: 2, unit_amount: 250 }]
        }
      : { ok: true, code: 'associated' },
    error: null
  }))
  mocks.create.mockResolvedValue({ id: 'cs_ficticia' })
  mocks.retrieve.mockResolvedValue({
    id: 'cs_ficticia', mode: 'payment', status: 'open', payment_status: 'unpaid',
    amount_total: 500, currency: 'eur', url: 'https://example.test/checkout',
    metadata: { order_id: pedidoId, checkout_attempt_id: intentoId, total_cents: '500' }
  })
})

afterEach(() => vi.unstubAllEnvs())

describe('autorización comercial de checkout', () => {
  it.each([undefined, '', 'false', 'TRUE', '1'])(
    'no crea sesiones ni consulta nada con el interruptor de tarjeta en %j',
    async valor => {
      vi.stubEnv('FRUTALL_TARJETA_HABILITADA', valor as string)
      if (valor === undefined) delete process.env.FRUTALL_TARJETA_HABILITADA
      const response = await POST(request())
      expect(response.status).toBe(503)
      expect(await response.json()).toMatchObject({ code: 'card_disabled' })
      expect(mocks.getUser).not.toHaveBeenCalled()
      expect(mocks.authRpc).not.toHaveBeenCalled()
      expect(mocks.serviceRpc).not.toHaveBeenCalled()
      expect(mocks.create).not.toHaveBeenCalled()
      expect(mocks.retrieve).not.toHaveBeenCalled()
    }
  )

  it('rechaza pedidos sin autorización sin llamar a Stripe ni reclamar el checkout', async () => {
    mocks.authRpc.mockResolvedValue({ data: false, error: null })
    const response = await POST(request())
    expect(response.status).toBe(403)
    expect(mocks.serviceRpc).not.toHaveBeenCalled()
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it('detiene el checkout si falla la comprobación de autorización', async () => {
    mocks.authRpc.mockResolvedValue({ data: null, error: { code: 'error-ficticio' } })
    const response = await POST(request())
    expect(response.status).toBe(503)
    expect(mocks.serviceRpc).not.toHaveBeenCalled()
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it('mantiene el flujo de checkout para un pedido autorizado', async () => {
    const response = await POST(request())
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ url: 'https://example.test/checkout' })
    expect(mocks.authRpc).toHaveBeenCalledWith('frutall_checkout_permitido', { p_pedido_id: pedidoId })
    expect(mocks.serviceRpc).toHaveBeenCalledWith('frutall_complete_checkout', expect.objectContaining({
      p_pedido_id: pedidoId, p_user_id: usuarioId, p_attempt_id: intentoId
    }))
  })

  it('devuelve 409 price_changed sin llamar a Stripe si el precio cambió', async () => {
    mocks.serviceRpc.mockResolvedValue({
      data: null,
      error: { message: 'Checkout no autorizado o precio cambiado; cree un pedido nuevo' }
    })
    const response = await POST(request())
    expect(response.status).toBe(409)
    expect(await response.json()).toMatchObject({ code: 'price_changed' })
    expect(mocks.create).not.toHaveBeenCalled()
  })
})

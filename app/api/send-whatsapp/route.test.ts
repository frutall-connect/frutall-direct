import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
  send: vi.fn()
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { getUser: mocks.getUser }, rpc: mocks.rpc })
}))
vi.mock('twilio', () => ({
  default: () => ({ messages: { create: mocks.send } })
}))

import { POST } from './route'

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

function request(body: unknown, token = 'token-ficticio') {
  return new Request('http://localhost/api/send-whatsapp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body)
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  for (const key of [
    'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_WHATSAPP_FROM', 'ADMIN_WHATSAPP'
  ]) vi.stubEnv(key, 'valor-ficticio')
  mocks.getUser.mockResolvedValue({ data: { user: { id: 'cliente-ficticio' } }, error: null })
  mocks.rpc.mockResolvedValue({ data: null, error: null })
  mocks.send.mockResolvedValue({})
})

afterEach(() => vi.unstubAllEnvs())

describe('notificación de pedidos', () => {
  it('rechaza solicitudes sin autenticación sin enviar mensajes', async () => {
    const response = await POST(request({ pedidoId: id }, ''))
    expect(response.status).toBe(401)
    expect(mocks.send).not.toHaveBeenCalled()
  })

  it('no envía pedidos que el servidor no autoriza para preparación', async () => {
    const response = await POST(request({ pedidoId: id }))
    expect(response.status).toBe(403)
    expect(mocks.rpc).toHaveBeenCalledWith('frutall_pedido_notificable', { p_pedido_id: id })
    expect(mocks.send).not.toHaveBeenCalled()
  })

  it('utiliza los importes y método verificados, no los enviados por el cliente', async () => {
    mocks.rpc.mockResolvedValue({
      data: { pedido_id: id, total_cents: 725, metodo_pago: 'contra_entrega' },
      error: null
    })
    const response = await POST(request({ pedidoId: id, total: 0.01, metodoPago: 'tarjeta' }))
    expect(response.status).toBe(200)
    expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({
      body: expect.stringContaining('Total: 7.25 €')
    }))
    expect(mocks.send.mock.calls[0][0].body).toContain('contra_entrega')
  })
})

import { describe, expect, it } from 'vitest'
import { GET } from './route'

describe('callback de autenticación', () => {
  it('redirige sin utilizar el id recibido ni escribir perfiles', async () => {
    const response = await GET(new Request('https://example.test/auth/callback?id=otro'))
    expect(response.headers.get('location')).toBe('https://example.test/auth/confirmar')
  })

  it('transmite un indicador genérico cuando hay un error de confirmación', async () => {
    const response = await GET(new Request('https://example.test/auth/callback?error_code=expired'))
    expect(response.headers.get('location')).toBe('https://example.test/auth/confirmar?error=1')
  })
})

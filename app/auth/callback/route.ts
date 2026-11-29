export async function GET(request: Request) {
  const url = new URL(request.url)
  const destino = new URL('/auth/confirmar', url.origin)
  if (url.searchParams.has('error') || url.searchParams.has('error_code')) {
    destino.searchParams.set('error', '1')
  }
  return Response.redirect(destino)
}

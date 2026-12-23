export type TipoAviso = 'exito' | 'error' | 'info'
export type PeticionDialogo = {
  tipo: 'confirmar' | 'texto'
  mensaje: string
  resolver: (valor: boolean | string | null) => void
}

export function avisar(mensaje: string, tipo?: TipoAviso) {
  if (typeof window === 'undefined') return
  const clase = tipo ?? (/no se pudo|no se pudieron|error|fall[oó]|denegad|sin permisos/i.test(mensaje) ? 'error' : /añadido|actualizad|realizado|guardad|copiado|subida|enviado|cargado/i.test(mensaje) ? 'exito' : 'info')
  window.dispatchEvent(new CustomEvent('h360-aviso', { detail: { mensaje, tipo: clase } }))
}

export function confirmar(mensaje: string): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false)
  return new Promise(resolve => {
    window.dispatchEvent(new CustomEvent<PeticionDialogo>('h360-dialogo', { detail: {
      tipo: 'confirmar', mensaje, resolver: valor => resolve(valor === true)
    } }))
  })
}

export function solicitarTexto(mensaje: string): Promise<string | null> {
  if (typeof window === 'undefined') return Promise.resolve(null)
  return new Promise(resolve => {
    window.dispatchEvent(new CustomEvent<PeticionDialogo>('h360-dialogo', { detail: {
      tipo: 'texto', mensaje, resolver: valor => resolve(typeof valor === 'string' ? valor : null)
    } }))
  })
}

// Conserva un aviso cuando la siguiente pantalla se carga mediante navegación completa.
export function avisarAlLlegar(mensaje: string, tipo: TipoAviso = 'info') {
  try { sessionStorage.setItem('h360-aviso-siguiente', JSON.stringify({ mensaje, tipo })) } catch {}
}

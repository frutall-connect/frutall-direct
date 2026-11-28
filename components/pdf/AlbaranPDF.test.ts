import React from 'react'
import { describe, expect, it } from 'vitest'
import AlbaranPDF from './AlbaranPDF'

function textContent(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textContent).join(' ')
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return textContent(node.props.children)
  }
  return ''
}

function renderText(
  cliente: { empresa: string | null; contacto: string | null } | null,
  precio: unknown
) {
  const pedido = {
    id: 'pedido-123456789',
    usuario_id: 'usuario-1',
    estado: 'pendiente',
    total: 3,
    lineas_pedido: [{ nombre_producto: 'Producto', cantidad: 2, precio, subtotal: 3 }]
  }
  return textContent(AlbaranPDF({ pedido, cliente })).replace(/\s+/g, ' ')
}

describe('AlbaranPDF', () => {
  it('identifica el pedido asociado con su id completo, no con el id del usuario', () => {
    const texto = renderText(null, 1.5)
    expect(texto).toContain('Pedido asociado: pedido-123456789')
    expect(texto).not.toContain('usuario-1')
  })

  it('muestra la empresa y el contacto, o el contacto como alternativa', () => {
    expect(renderText({ empresa: ' Empresa ', contacto: ' Contacto ' }, 1.5))
      .toContain('Empresa Contacto')
    expect(renderText({ empresa: ' ', contacto: 'Contacto' }, 1.5))
      .toContain('Contacto')
    expect(renderText({ empresa: null, contacto: null }, 1.5))
      .toContain('Cliente no identificado')
    expect(renderText(null, 1.5)).toContain('Cliente no identificado')
  })

  it('formatea el precio almacenado y señala valores no disponibles', () => {
    expect(renderText(null, 1.5)).toContain('1,50 €')
    expect(renderText(null, '12.30')).toContain('12,30 €')
    expect(renderText(null, 0)).toContain('0,00 €')
    for (const precio of [null, undefined, '', 'no numérico', Infinity]) {
      expect(renderText(null, precio)).toContain('No disponible')
    }
  })
})

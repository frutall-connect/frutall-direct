'use client'

import { create } from 'zustand'

import { persist } from 'zustand/middleware'

interface CartItem {

  id: string

  nombre: string

  precio: number

  cantidad: number

  unidad?: string

}

interface CartStore {

  items: CartItem[]

  setItems: (items: CartItem[]) => void

  addItem: (producto: any) => void

  removeItem: (id: string) => void

  clearCart: () => void

}

export const useCartStore = create<CartStore>()(

  persist(

    (set) => ({

      items: [],

      addItem: (producto) =>

        set((state) => {

          const cantidadSolicitada = Number(producto.cantidad)
          const stockDisponible = Number(producto.stock)
          const cantidadEnCarrito = state.items
            .filter(item => item.id === producto.id)
            .reduce((total, item) => total + item.cantidad, 0)

          if (
            producto.disponible === false
            || !Number.isFinite(Number(producto.precio))
            || Number(producto.precio) <= 0
            || (producto.stock !== undefined && (
              !Number.isFinite(Number(producto.stock))
              || Number(producto.stock) < 1
            ))
            || !Number.isFinite(cantidadSolicitada)
            || cantidadSolicitada < 1
            || (producto.stock !== undefined && cantidadEnCarrito + cantidadSolicitada > Math.floor(stockDisponible))
          ) {
            return state
          }

          // La fila de productos ya identifica la variedad vendible. No se
          // separan líneas por opciones genéricas que no existen en el SKU.
          const existente = state.items.find(item => item.id === producto.id)
          if (existente) {
            return {
              items: state.items.map(item => item.id === producto.id
                ? {
                    ...item,
                    nombre: producto.nombre,
                    precio: producto.precio,
                    unidad: producto.unidad ?? item.unidad,
                    cantidad: item.cantidad + cantidadSolicitada
                  }
                : item)
            }
          }

          // SI NO EXISTE → NUEVA LÍNEA

          return {

            items: [

              ...state.items,

              {

                id: producto.id,

                nombre: producto.nombre,

                precio: producto.precio,

                cantidad: producto.cantidad,

                unidad: producto.unidad

              }

            ]

          }

        }),

      removeItem: (id) =>

        set((state) => ({

          items: state.items.filter(
            (item) => item.id !== id
          )

        })),

      clearCart: () =>

        set({
          items: []
        }),

setItems: (items) =>

  set({
    items
  })

    }),

    {
      name: 'frutall-cart',
      merge: (persistedState, currentState) => {
        const persisted = persistedState && typeof persistedState === 'object'
          ? persistedState as { items?: unknown }
          : {}
        const grouped = new Map<string, CartItem>()
        if (Array.isArray(persisted.items)) {
          for (const value of persisted.items) {
            if (!value || typeof value !== 'object') continue
            const row = value as Record<string, unknown>
            const id = typeof row.id === 'string' ? row.id : ''
            const nombre = typeof row.nombre === 'string' ? row.nombre : ''
            const precio = Number(row.precio)
            const cantidad = Number(row.cantidad)
            if (!id || !nombre || !Number.isFinite(precio) || precio <= 0
              || !Number.isSafeInteger(cantidad) || cantidad < 1) continue
            const existing = grouped.get(id)
            if (existing) {
              existing.cantidad += cantidad
            } else {
              grouped.set(id, {
                id,
                nombre,
                precio,
                cantidad,
                unidad: typeof row.unidad === 'string' ? row.unidad : undefined
              })
            }
          }
        }
        return { ...currentState, items: [...grouped.values()] }
      }
    }

  )

)

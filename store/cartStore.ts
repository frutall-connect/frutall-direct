'use client'

import { create } from 'zustand'

import { persist } from 'zustand/middleware'

interface CartItem {

  id: string

  nombre: string

  precio: number

  cantidad: number

  envase?: string

  variedad?: string

  precio_tipo?: 'tarifa' | 'oferta'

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

          // MISMO PRODUCTO + MISMA VARIEDAD + MISMO ENVASE

          const existente = state.items.find(

            (item) =>

              item.id === producto.id

              && item.envase === producto.envase

              && item.variedad === producto.variedad

              && (item.precio_tipo ?? 'tarifa') === (producto.precio_tipo === 'oferta' ? 'oferta' : 'tarifa')

          )

          // SI YA EXISTE → SUMAR CANTIDAD

          if (existente) {

            return {

              items: state.items.map((item) =>

                item.id === producto.id
                && item.envase === producto.envase
                && item.variedad === producto.variedad
                && (item.precio_tipo ?? 'tarifa') === (producto.precio_tipo === 'oferta' ? 'oferta' : 'tarifa')

                  ? {

                      ...item,

                      cantidad:
                        item.cantidad + producto.cantidad

                    }

                  : item

              )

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

                envase: producto.envase,

                variedad: producto.variedad,
                precio_tipo: producto.precio_tipo === 'oferta' ? 'oferta' : 'tarifa'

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
      name: 'frutall-cart'
    }

  )

)

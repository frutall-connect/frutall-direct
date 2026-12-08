'use client'

import { useState } from 'react'

import { useCartStore } from '@/store/cartStore'
import ProductImage from './ProductImage'

interface Props {
  producto: any
}

export default function ProductHorizontalCard({
  producto
}: Props) {

  const addItem = useCartStore(
    (state) => state.addItem
  )
  const items = useCartStore(state => state.items)

  const [cantidad, setCantidad] = useState(1)

  const [envase, setEnvase] = useState('Caja')

  const [variedad, setVariedad] = useState('Normal')

  const precio = Number(producto.precio)
  const stock = Number(producto.stock)
  const stockMaximo = Number.isFinite(stock) ? Math.floor(stock) : 0
  const stockEnCarrito = items
    .filter(item => item.id === producto.id)
    .reduce((total, item) => total + item.cantidad, 0)
  const puedeComprar = producto.disponible === true
    && Number.isFinite(precio)
    && precio > 0
    && Number.isFinite(stock)
    && stockMaximo > 0
    && Boolean(producto.unidad)
  const puedeAñadir = puedeComprar && stockEnCarrito + cantidad <= stockMaximo

  function sumar() {
    if (cantidad >= stockMaximo) return
    setCantidad((prev) => prev + 1)
  }

  function restar() {

    if (cantidad <= 1) return

    setCantidad((prev) => prev - 1)

  }

  return (

    <div
      className="
        bg-white
        rounded-3xl
        shadow-md
        overflow-hidden
        flex
        gap-4
        p-3
      "
    >

      {/* IMAGEN */}

      <div
        className="
          w-28
          h-28
          rounded-2xl
          overflow-hidden
          shrink-0
          relative
        "
      >

        <ProductImage
          producto={producto}
          className="w-full h-full object-cover"
        />

        <div
          className="
            absolute
            top-2
            left-2
            bg-white/90
            rounded-xl
            px-2
            py-1
            text-xs
            font-bold
          "
        >
          {producto.categorias?.icono}
        </div>

      </div>

      {/* INFO */}

      <div className="flex-1">

        {/* TOP */}

        <div className="flex justify-between">

          <div>

            <h2
              className="
                text-lg
                font-black
                text-gray-800
                leading-tight
              "
            >
              {producto.nombre}
            </h2>

            <div className="mt-1 flex flex-wrap gap-1">
              {producto.es_de_temporada === true && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">Temporada</span>
              )}
              {Number(producto.precio_oferta) > 0 && Number(producto.precio_referencia_oferta) > Number(producto.precio_oferta) && (
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                  Oferta −{Math.round((1 - Number(producto.precio_oferta) / Number(producto.precio_referencia_oferta)) * 100)}%
                </span>
              )}
            </div>

            {producto.imagen_credito && (
              <p className="mt-1 text-[10px] leading-tight text-gray-500">
                Foto: {producto.imagen_credito}{' '}
                {producto.imagen_licencia_url && (
                  <a href={producto.imagen_licencia_url} target="_blank" rel="noreferrer" className="underline">
                    Licencia
                  </a>
                )}
                {producto.imagen_fuente_url && (
                  <a href={producto.imagen_fuente_url} target="_blank" rel="noreferrer" className="ml-1 underline">
                    Fuente
                  </a>
                )}
              </p>
            )}

            <p
              className="
                text-sm
                text-gray-500
                mt-1
              "
            >
              {stock > 0 ? `${stock} disponibles` : 'Sin stock'}
            </p>

          </div>

          <div className="text-right">

            <p
              className="
                text-xl
                font-black
                text-green-700
              "
            >
              {precio > 0 ? `${precio.toFixed(2)} €` : 'Precio pendiente'}
            </p>

            {Number(producto.precio_oferta) > 0 && (
              <p className="text-xs text-gray-400 line-through">
                {Number(producto.precio_referencia_oferta).toFixed(2)} €
              </p>
            )}

            {producto.unidad && (
              <p className="text-xs text-gray-400">
                / {producto.unidad}
              </p>
            )}

          </div>

        </div>

        {/* CHIPS */}

        <div className="flex gap-2 mt-3">

          <select
            value={envase}
            onChange={(e) =>
              setEnvase(e.target.value)
            }
            className="
              bg-gray-100
              rounded-xl
              px-3
              py-2
              text-sm
            "
          >
            <option>Caja</option>
            <option>Bolsa</option>
            <option>Granel</option>
          </select>

          <select
            value={variedad}
            onChange={(e) =>
              setVariedad(e.target.value)
            }
            className="
              bg-gray-100
              rounded-xl
              px-3
              py-2
              text-sm
            "
          >
            <option>Normal</option>
            <option>Premium</option>
            <option>Extra</option>
          </select>

        </div>

        {/* BOTTOM */}

        <div
          className="
            flex
            items-center
            justify-between
            mt-4
          "
        >

          {/* CANTIDAD */}

          <div
            className="
              flex
              items-center
              gap-2
            "
          >

            <button
              onClick={restar}
              className="
                w-8
                h-8
                rounded-full
                bg-gray-200
                font-bold
              "
            >
              −
            </button>

            <span className="font-bold">
              {cantidad}
            </span>

            <button
              onClick={sumar}
              disabled={!puedeComprar || cantidad >= stockMaximo}
              aria-label="Aumentar cantidad"
              className="
                w-8
                h-8
                rounded-full
                bg-gray-200
                font-bold
                disabled:cursor-not-allowed
                disabled:opacity-40
              "
            >
              +
            </button>

          </div>

          {/* BOTÓN */}

          <button

            onClick={() => {

              if (!puedeComprar) return

              addItem({

                ...producto,

                cantidad,

                envase,

                variedad

              })

              alert('Añadido')

            }}

            disabled={!puedeAñadir}
            title={!puedeComprar ? 'Se habilitará cuando tenga precio y stock' : stockEnCarrito + cantidad > stockMaximo ? 'La cantidad supera el stock disponible' : undefined}
            className={`rounded-2xl px-4 py-2 font-bold ${puedeAñadir
              ? 'bg-green-600 text-white'
              : 'cursor-not-allowed bg-gray-300 text-gray-600'}`}
          >
            {!puedeComprar ? 'No disponible' : puedeAñadir ? 'Añadir' : 'Stock máximo'}
          </button>

        </div>

      </div>

    </div>

  )

}

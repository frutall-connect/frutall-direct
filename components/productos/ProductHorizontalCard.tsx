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

  const [cantidad, setCantidad] = useState(1)

  const [envase, setEnvase] = useState('Caja')

  const [variedad, setVariedad] = useState('Normal')

  const precio = Number(producto.precio)
  const stock = Number(producto.stock)
  const puedeComprar = producto.disponible === true
    && Number.isFinite(precio)
    && precio > 0
    && Number.isFinite(stock)
    && stock > 0

  function sumar() {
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
              className="
                w-8
                h-8
                rounded-full
                bg-gray-200
                font-bold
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

            disabled={!puedeComprar}
            title={!puedeComprar ? 'Se habilitará cuando tenga precio y stock' : undefined}
            className={`rounded-2xl px-4 py-2 font-bold ${puedeComprar
              ? 'bg-green-600 text-white'
              : 'cursor-not-allowed bg-gray-300 text-gray-600'}`}
          >
            {puedeComprar ? 'Añadir' : 'No disponible'}
          </button>

        </div>

      </div>

    </div>

  )

}

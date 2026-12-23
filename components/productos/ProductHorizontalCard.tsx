'use client'

import { avisar as alert } from '@/lib/avisosApp'

import { useState } from 'react'
import Link from 'next/link'

import { useCartStore } from '@/store/cartStore'
import ProductImage from './ProductImage'

interface Props {
  producto: any
  autenticado: boolean
  favorito?: boolean
  onAlternarFavorito?: (productoId: string) => void
}

export default function ProductHorizontalCard({
  producto,
  autenticado,
  favorito = false,
  onAlternarFavorito
}: Props) {

  const addItem = useCartStore(
    (state) => state.addItem
  )
  const items = useCartStore(state => state.items)

  const [cantidad, setCantidad] = useState(1)

  const precio = Number(producto.precio)
  const stock = Number(producto.stock)
  const stockMaximo = Number.isFinite(stock) ? Math.floor(stock) : 0
  const stockEnCarrito = items
    .filter(item => item.id === producto.id)
    .reduce((total, item) => total + item.cantidad, 0)
  const puedeComprar = autenticado
    && producto.disponible === true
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
        w-full
        min-w-0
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

      <div className="min-w-0 flex-1">

        {/* TOP */}

        <div className="grid min-w-0 grid-cols-1 gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,1fr)_7rem]">

          <div className="min-w-0 sm:col-start-1 sm:row-start-1">
            <div className="flex min-w-0 items-start gap-1">
              <h2 className="min-w-0 flex-1 break-words text-lg font-black leading-tight text-gray-800 [overflow-wrap:anywhere]">
                {producto.nombre}
              </h2>
              {onAlternarFavorito && (
                <button
                  type="button"
                  aria-label={favorito ? `Quitar ${producto.nombre} de favoritos` : `Añadir ${producto.nombre} a favoritos`}
                  aria-pressed={favorito}
                  onClick={() => onAlternarFavorito(producto.id)}
                  className="-mt-1 shrink-0 rounded-full px-1.5 py-1 text-xl leading-none text-amber-600 hover:bg-amber-50"
                >
                  {favorito ? '★' : '☆'}
                </button>
              )}
            </div>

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
          </div>

          <div className="min-w-0 text-left sm:col-start-2 sm:row-start-1 sm:w-28 sm:text-right">
            {autenticado ? <>
              <p className="break-words text-sm font-black leading-tight text-green-700 sm:text-xl">
                {precio > 0
                  ? <span className="whitespace-nowrap">{precio.toFixed(2)} €</span>
                  : <><span className="block">Precio</span><span className="block">pendiente</span></>}
              </p>
              {Number(producto.precio_oferta) > 0 && (
                <p className="mt-1 text-xs text-gray-400 line-through">
                  {Number(producto.precio_referencia_oferta).toFixed(2)} €
                </p>
              )}
            </> : <Link href="/login" className="inline-block text-left text-xs font-bold leading-tight text-emerald-800 underline sm:text-right">Inicia sesión para ver el precio</Link>}
            {producto.unidad && (
              <p className="text-xs text-gray-400">/ {producto.unidad}</p>
            )}
          </div>

          {producto.imagen_credito && (
            <details className="col-span-1 mt-1 min-w-0 text-[10px] leading-tight text-gray-500 sm:col-span-2">
              <summary className="w-fit cursor-pointer rounded-md py-1 underline decoration-dotted underline-offset-2">
                Crédito y licencia de la foto
              </summary>
              <p className="mt-1 break-words">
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
            </details>
          )}

          <p className="col-span-1 mt-1 text-sm text-gray-500 sm:col-span-2">
            {stock > 0 ? `${stock} disponibles` : 'Sin stock'}
          </p>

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

          {autenticado && <div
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

          </div>}

          {/* BOTÓN */}

          {!autenticado ? <Link href="/login" className="rounded-2xl bg-emerald-700 px-4 py-2 text-center text-sm font-bold text-white">Inicia sesión para comprar</Link> : <button
            onClick={() => {
              if (!puedeComprar) return
              addItem({ ...producto, cantidad })
              alert('Añadido')
            }}
            disabled={!puedeAñadir}
            title={!puedeComprar ? 'Se habilitará cuando tenga precio y stock' : stockEnCarrito + cantidad > stockMaximo ? 'La cantidad supera el stock disponible' : undefined}
            className={`rounded-2xl px-4 py-2 font-bold ${puedeAñadir
              ? 'bg-green-600 text-white'
              : 'cursor-not-allowed bg-gray-300 text-gray-600'}`}
          >
            {!puedeComprar ? 'No disponible' : puedeAñadir ? 'Añadir' : 'Stock máximo'}
          </button>}

        </div>

      </div>

    </div>

  )

}

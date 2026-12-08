'use client'

import {
  Suspense,
  useEffect,
  useMemo,
  useState
} from 'react'

import Link from 'next/link'

import BackButton
  from '@/components/ui/BackButton'

import { useSearchParams } from 'next/navigation'

import MobileLayout from '@/components/layout/MobileLayout'
import BottomNav from '@/components/layout/BottomNav'

import { supabase } from '@/lib/supabaseClient'

import { useCartStore } from '@/store/cartStore'

import ProductHorizontalCard from '@/components/productos/ProductHorizontalCard'

export default function ProductosPage() {

  return (
    <Suspense>
      <ProductosContenido />
    </Suspense>
  )

}

function ProductosContenido() {

  const [productos, setProductos] =
    useState<any[]>([])

  const [categoriasTienda, setCategoriasTienda] =
    useState<any[]>([])

  const [busqueda, setBusqueda] =
    useState('')

  const searchParams =
    useSearchParams()

  const categoriaActual =
  searchParams.get('categoria')

const busquedaUrl =
  searchParams.get('q') || ''

  const items = useCartStore(
    (state) => state.items
  )

  useEffect(() => {

  cargarProductos()

  if (busquedaUrl) {
    setBusqueda(busquedaUrl)
  }

}, [busquedaUrl])

  async function cargarProductos() {

    const { data: categorias } = await supabase
      .from('categorias')
      .select('id, nombre, icono')
      .order('nombre')

    if (categorias) setCategoriasTienda(categorias)

    const { data, error } =
      await supabase

        .from('productos')

        .select(`
          *,
          categorias (
            nombre,
            color,
            icono
          )
        `)

        .eq('visible_catalogo', true)

    if (!error && data) {
      const { data: preciosCliente, error: errorPrecios } = await supabase.rpc('frutall_mis_precios')
      if (errorPrecios) {
        // El catálogo también puede consultarse sin sesión; en ese caso se muestra la tarifa.
        setProductos(data)
        return
      }
      const precios = new Map<string, number>()
      if (Array.isArray(preciosCliente)) {
        for (const fila of preciosCliente as { producto_id?: unknown; precio?: unknown }[]) {
          const precio = Number(fila.precio)
          if (typeof fila.producto_id === 'string' && Number.isFinite(precio) && precio > 0) {
            precios.set(fila.producto_id, precio)
          }
        }
      }
      setProductos(data.map(producto => ({
        ...producto,
        precio: precios.get(producto.id) ?? producto.precio
      })))
    }

  }

  const categoriasOrdenadas = useMemo(() => {
    const prioridad = [
      'Frutas',
      'Verduras',
      'Tubérculos',
      'Tropicales y exóticas',
      'Setas',
      'Frutos secos',
      'Temporada'
    ]
    const iconos: Record<string, string> = {
      'Frutas': '🍎',
      'Verduras': '🥦',
      'Tubérculos': '🥔',
      'Tropicales y exóticas': '🥭',
      'Setas': '🍄',
      'Frutos secos': '🌰',
      'Temporada': '🗓️'
    }
    return [...categoriasTienda].sort((a, b) => {
      const ai = prioridad.indexOf(a.nombre)
      const bi = prioridad.indexOf(b.nombre)
      return (ai < 0 ? prioridad.length : ai) - (bi < 0 ? prioridad.length : bi)
        || a.nombre.localeCompare(b.nombre, 'es')
    }).map(categoria => ({
      ...categoria,
      icono: categoria.icono || iconos[categoria.nombre] || '🧺'
    }))
  }, [categoriasTienda])

  const productosFiltrados = useMemo(() => {

    return productos.filter((producto) => {

      const coincideBusqueda =

        producto.nombre
          .toLowerCase()
          .includes(
            busqueda.toLowerCase()
          )

      const coincideCategoria =

        categoriaActual

          ? producto.categorias?.nombre
              ?.toLowerCase() ===
            categoriaActual.toLowerCase()

          : true

      return (
        coincideBusqueda &&
        coincideCategoria
      )

    })

  }, [
    productos,
    busqueda,
    categoriaActual
  ])

  const productosTemporada = useMemo(
    () => busqueda.trim()
      ? []
      : productosFiltrados.filter(producto => producto.es_de_temporada === true),
    [productosFiltrados, busqueda]
  )

  const productosRestoCatalogo = useMemo(
    () => busqueda.trim()
      ? productosFiltrados
      : productosFiltrados.filter(producto => producto.es_de_temporada !== true),
    [productosFiltrados, busqueda]
  )

  const totalProductos = items.reduce(

    (acc, item) =>

      acc + item.cantidad,

    0

  )

  const totalImporte = items.reduce(

    (acc, item) =>

      acc + item.precio * item.cantidad,

    0

  )

  return (

    <MobileLayout>

     <BackButton />

      <div className="min-h-screen bg-white pb-44">

        {/* HEADER */}

        <div
          className="
            bg-white
            px-5
            pt-5
            pb-4
            border-b
            sticky
            top-0
            z-40
          "
        >

          <div className="flex items-center justify-between">

            <div>

              <h1
                className="
                  text-3xl
                  font-black
                  text-black
                "
              >
                Productos
              </h1>

              <p
                className="
                  text-sm
                  text-gray-500
                  mt-1
                "
              >
                Catálogo actualizado
              </p>

            </div>

            <Link href="/carrito">

              <button
                className="
                  bg-green-600
                  text-white
                  rounded-2xl
                  px-4
                  py-3
                  font-bold
                "
              >
                🛒 {totalProductos}
              </button>

            </Link>

          </div>

          {/* BUSCADOR */}

          <div className="mt-4">

            <input
              type="text"
              placeholder="Buscar productos..."
              value={busqueda}
              onChange={(e) =>
                setBusqueda(e.target.value)
              }
              className="
                w-full
                bg-white
                rounded-2xl
                px-5
                py-4
                outline-none
                text-base
              "
            />

          </div>

          {/* FILTROS */}

          <div
            className="
              flex
              gap-2
              overflow-x-auto
              mt-4
              pb-1
            "
          >

            <Link
              href="/productos"
              aria-current={!categoriaActual ? 'page' : undefined}
              className={`rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap inline-flex items-center ${!categoriaActual ? 'bg-green-700 text-white' : 'bg-white text-gray-800'}`}
            >
              Todos
            </Link>

            {categoriasOrdenadas.map(categoria => (
              <Link
                key={categoria.id}
                href={`/productos?categoria=${encodeURIComponent(categoria.nombre)}`}
                aria-current={categoriaActual?.toLowerCase() === categoria.nombre.toLowerCase() ? 'page' : undefined}
                className={`rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap inline-flex items-center ${categoriaActual?.toLowerCase() === categoria.nombre.toLowerCase() ? 'bg-green-700 text-white' : 'bg-white text-gray-800'}`}
              >
                {categoria.icono} {categoria.nombre}
              </Link>
            ))}

          </div>

        </div>

        {/* PRODUCTOS */}

        <div className="p-4 space-y-4">
          {productosTemporada.length > 0 && (
            <section aria-labelledby="productos-temporada-titulo" className="space-y-4">
              <h2 id="productos-temporada-titulo" className="text-xl font-black text-gray-900">
                Productos de temporada
              </h2>
              {productosTemporada.map(producto => (
                <ProductHorizontalCard key={producto.id} producto={producto} />
              ))}
            </section>
          )}

          {productosTemporada.length > 0 && productosRestoCatalogo.length > 0 && (
            <h2 className="pt-3 text-xl font-black text-gray-900">Resto del catálogo</h2>
          )}

          {productosRestoCatalogo.map(producto => (
            <ProductHorizontalCard key={producto.id} producto={producto} />
          ))}
        </div>

        {/* BARRA FLOTANTE */}

        {items.length > 0 && (

          <div
            className="
              fixed
              bottom-24
              left-1/2
              -translate-x-1/2
              w-[92%]
              max-w-md
              z-50
            "
          >

            <Link href="/carrito">

              <div
                className="
                  bg-green-700
                  text-white
                  rounded-3xl
                  shadow-2xl
                  px-5
                  py-4
                  flex
                  items-center
                  justify-between
                "
              >

                <div>

                  <p className="text-sm text-green-100">
                    {totalProductos} productos
                  </p>

                  <p className="font-black text-xl">
                    {totalImporte.toFixed(2)} €
                  </p>

                </div>

                <button
                  className="
                    bg-white
                    text-green-700
                    px-5
                    py-3
                    rounded-2xl
                    font-black
                  "
                >
                  Ver carrito
                </button>

              </div>

            </Link>

          </div>

        )}

      </div>

      <BottomNav />

    </MobileLayout>

  )

}

'use client'

import {
  Suspense,
  useEffect,
  useMemo,
  useState
} from 'react'

import Link from 'next/link'

import { useSearchParams } from 'next/navigation'

import MobileLayout from '@/components/layout/MobileLayout'
import BottomNav from '@/components/layout/BottomNav'

import { supabase } from '@/lib/supabaseClient'

import { useCartStore } from '@/store/cartStore'

import ProductHorizontalCard from '@/components/productos/ProductHorizontalCard'

function sePuedeComprar(producto: any) {
  return producto.disponible === true
    && Number(producto.precio) > 0
    && Number(producto.stock) >= 1
    && Boolean(producto.unidad)
}

function normalizarTextoBusqueda(valor: string) {
  return valor.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/\s+/g, ' ')
    .trim()
}

type SinonimoCatalogo = {
  producto: string
  sinonimo: string
  variedad: string | null
}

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

  const [cargando, setCargando] = useState(true)
  const [errorCatalogo, setErrorCatalogo] = useState('')
  const [sinonimosCatalogo, setSinonimosCatalogo] = useState<SinonimoCatalogo[]>([])
  const [usuarioFavoritosId, setUsuarioFavoritosId] = useState<string | null>(null)
  const [idsFavoritos, setIdsFavoritos] = useState<Set<string>>(() => new Set())
  const [mostrarSoloFavoritos, setMostrarSoloFavoritos] = useState(false)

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

  useEffect(() => {
    let vigente = true
    async function cargarSinonimos() {
      try {
        const respuesta = await fetch('/catalogo-sinonimos.json')
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`)
        const data: unknown = await respuesta.json()
        if (vigente && Array.isArray(data)) {
          setSinonimosCatalogo(data.filter((fila): fila is SinonimoCatalogo => Boolean(
            fila && typeof fila.producto === 'string'
            && typeof fila.sinonimo === 'string'
            && (fila.variedad === null || typeof fila.variedad === 'string')
          )))
        }
      } catch (error) {
        console.error('No se pudieron cargar los sinónimos de búsqueda', error)
      }
    }
    void cargarSinonimos()
    return () => { vigente = false }
  }, [])

  useEffect(() => {
    let vigente = true
    async function cargarFavoritos() {
      const { data } = await supabase.auth.getUser()
      if (!vigente || !data.user?.id) return
      const usuarioId = data.user.id
      setUsuarioFavoritosId(usuarioId)
      try {
        const guardados: unknown = JSON.parse(localStorage.getItem(`frutall-favoritos:${usuarioId}`) || '[]')
        if (vigente && Array.isArray(guardados)) {
          setIdsFavoritos(new Set(guardados.filter((id): id is string => typeof id === 'string')))
        }
      } catch (error) {
        console.error('No se pudieron cargar los favoritos del dispositivo', error)
      }
    }
    void cargarFavoritos()
    return () => { vigente = false }
  }, [])

  function alternarFavorito(productoId: string) {
    if (!usuarioFavoritosId) return
    const siguientes = new Set(idsFavoritos)
    if (siguientes.has(productoId)) siguientes.delete(productoId)
    else siguientes.add(productoId)
    setIdsFavoritos(siguientes)
    try {
      localStorage.setItem(`frutall-favoritos:${usuarioFavoritosId}`, JSON.stringify([...siguientes]))
    } catch (error) {
      console.error('No se pudieron guardar los favoritos en este dispositivo', error)
    }
  }

  async function cargarProductos() {
    setCargando(true)
    setErrorCatalogo('')
    try {
      const { data: categorias, error: errorCategorias } = await supabase
        .from('categorias')
        .select('id, nombre, icono')
        .order('nombre')

      if (errorCategorias) console.error('No se pudieron cargar las categorías', errorCategorias)
      if (categorias) setCategoriasTienda(categorias)

      const { data, error } = await supabase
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

      if (error) {
        console.error('No se pudo cargar el catálogo', error)
        setProductos([])
        setErrorCatalogo('No se pudo cargar el catálogo. Comprueba la conexión e inténtalo de nuevo.')
        return
      }

      if (!data) {
        setProductos([])
        return
      }

      const instante = new Date().toISOString()
      const { data: ofertasActivas } = await supabase
        .from('ofertas_home')
        .select('producto_id, precio_oferta, precio_referencia, inicio_at, fin_at')
        .eq('activa', true)
        .lte('inicio_at', instante)
        .gt('fin_at', instante)
        .order('inicio_at', { ascending: false })

      const ofertasPorProducto = new Map<string, any>()
      for (const oferta of ofertasActivas || []) {
        if (!ofertasPorProducto.has(oferta.producto_id)) ofertasPorProducto.set(oferta.producto_id, oferta)
      }

      const { data: preciosCliente, error: errorPrecios } = await supabase.rpc('frutall_mis_precios')
      if (errorPrecios) {
        // Sin sesión, se aplica el precio promocional público mientras siga vigente.
        setProductos(data.map(producto => {
          const oferta = ofertasPorProducto.get(producto.id)
          const ofertaUtilizable = oferta && producto.disponible === true
            && Number(producto.stock) >= 1 && Boolean(producto.unidad)
            && Number(producto.precio) > Number(oferta.precio_oferta)
          return {
            ...producto,
            precio: ofertaUtilizable ? oferta.precio_oferta : producto.precio,
            precio_oferta: ofertaUtilizable ? oferta.precio_oferta : null,
            precio_referencia_oferta: ofertaUtilizable ? oferta.precio_referencia : null,
            precio_tipo: ofertaUtilizable ? 'oferta' : 'tarifa'
          }
        }))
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
      setProductos(data.map(producto => {
        const oferta = ofertasPorProducto.get(producto.id)
        const precioAplicado = precios.get(producto.id) ?? Number(producto.precio)
        const ofertaAplicada = oferta
          && Math.abs(precioAplicado - Number(oferta.precio_oferta)) < 0.005
        return {
          ...producto,
          precio: precioAplicado,
          precio_oferta: ofertaAplicada ? oferta.precio_oferta : null,
          precio_referencia_oferta: ofertaAplicada ? oferta.precio_referencia : null,
          precio_tipo: ofertaAplicada ? 'oferta' : 'tarifa'
        }
      }))
    } catch (error) {
      console.error('Error inesperado al cargar el catálogo', error)
      setProductos([])
      setErrorCatalogo('No se pudo cargar el catálogo. Comprueba la conexión e inténtalo de nuevo.')
    } finally {
      setCargando(false)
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

    const consulta = normalizarTextoBusqueda(busqueda)

    return productos.filter((producto) => {

      const contenido = [
        producto.nombre,
        producto.descripcion,
        producto.categoria,
        producto.categorias?.nombre
      ].filter((valor): valor is string => typeof valor === 'string').join(' ')
      const nombreNormalizado = normalizarTextoBusqueda(producto.nombre)
      const coincideSinonimo = consulta.length >= 2 && sinonimosCatalogo.some(alias =>
        normalizarTextoBusqueda(alias.sinonimo).includes(consulta)
        && nombreNormalizado.includes(normalizarTextoBusqueda(alias.producto))
        && (!alias.variedad || nombreNormalizado.includes(normalizarTextoBusqueda(alias.variedad)))
      )
      const coincideBusqueda = !consulta
        || normalizarTextoBusqueda(contenido).includes(consulta)
        || coincideSinonimo

      const coincideCategoria =

        categoriaActual

          ? normalizarTextoBusqueda(producto.categorias?.nombre || '') ===
            normalizarTextoBusqueda(categoriaActual)

          : true

      const coincideFavorito = !mostrarSoloFavoritos || idsFavoritos.has(producto.id)

      return (
        coincideBusqueda &&
        coincideCategoria &&
        coincideFavorito
      )

    })

  }, [
    productos,
    busqueda,
    categoriaActual,
    sinonimosCatalogo,
    mostrarSoloFavoritos,
    idsFavoritos
  ])

  const productosFiltradosOrdenados = useMemo(() => [...productosFiltrados].sort((a, b) => {
    const disponibles = Number(sePuedeComprar(b)) - Number(sePuedeComprar(a))
    return disponibles
      || a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })
  }), [productosFiltrados])

  const productosTemporada = useMemo(
    () => busqueda.trim()
      ? []
      : productosFiltradosOrdenados.filter(producto => producto.es_de_temporada === true && sePuedeComprar(producto)),
    [productosFiltradosOrdenados, busqueda]
  )

  const productosRestoCatalogo = useMemo(
    () => busqueda.trim()
      ? productosFiltradosOrdenados
      : productosFiltradosOrdenados.filter(producto => !(producto.es_de_temporada === true && sePuedeComprar(producto))),
    [productosFiltradosOrdenados, busqueda]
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
            top-16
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
              onClick={() => setMostrarSoloFavoritos(false)}
              aria-current={!categoriaActual ? 'page' : undefined}
              className={`rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap inline-flex items-center ${!categoriaActual ? 'bg-green-700 text-white' : 'bg-white text-gray-800'}`}
            >
              Todos
            </Link>

            {usuarioFavoritosId && (
              <button
                type="button"
                aria-pressed={mostrarSoloFavoritos}
                title="La lista de favoritos se guarda en este dispositivo."
                onClick={() => setMostrarSoloFavoritos(true)}
                className={`rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap ${mostrarSoloFavoritos ? 'bg-green-700 text-white' : 'bg-white text-gray-800'}`}
              >
                ★ Favoritos{idsFavoritos.size > 0 ? ` (${idsFavoritos.size})` : ''}
              </button>
            )}

            {categoriasOrdenadas.map(categoria => (
              <Link
                key={categoria.id}
                href={`/productos?categoria=${encodeURIComponent(categoria.nombre)}`}
                onClick={() => setMostrarSoloFavoritos(false)}
                aria-current={categoriaActual && normalizarTextoBusqueda(categoriaActual) === normalizarTextoBusqueda(categoria.nombre) ? 'page' : undefined}
                className={`rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap inline-flex items-center ${categoriaActual && normalizarTextoBusqueda(categoriaActual) === normalizarTextoBusqueda(categoria.nombre) ? 'bg-green-700 text-white' : 'bg-white text-gray-800'}`}
              >
                {categoria.icono} {categoria.nombre}
              </Link>
            ))}

          </div>

        </div>

        {/* PRODUCTOS */}

        <div className="p-4 space-y-4">
          {cargando && (
            <p role="status" className="rounded-2xl bg-gray-50 p-5 text-center text-gray-600">
              Cargando catálogo…
            </p>
          )}
          {!cargando && errorCatalogo && (
            <div className="rounded-2xl bg-amber-50 p-5 text-center">
              <p role="alert" className="text-amber-900">{errorCatalogo}</p>
              <button
                type="button"
                onClick={() => void cargarProductos()}
                className="mt-3 rounded-xl bg-green-700 px-4 py-2 font-bold text-white"
              >
                Reintentar
              </button>
            </div>
          )}
          {!cargando && !errorCatalogo && productosFiltradosOrdenados.length === 0 && (
            <p className="rounded-2xl bg-gray-50 p-5 text-center text-gray-600">
              {productos.length === 0
                ? 'Todavía no hay productos visibles en el catálogo.'
                : mostrarSoloFavoritos
                  ? 'No tienes productos favoritos que coincidan con esta búsqueda.'
                : 'No encontramos productos con esa búsqueda o categoría.'}
            </p>
          )}
          {!cargando && !errorCatalogo && productosFiltradosOrdenados.length > 0 && <>
          {productosTemporada.length > 0 && (
            <section aria-labelledby="productos-temporada-titulo" className="space-y-4">
              <h2 id="productos-temporada-titulo" className="text-xl font-black text-gray-900">
                Productos de temporada
              </h2>
              {productosTemporada.map(producto => (
                <ProductHorizontalCard key={producto.id} producto={producto} favorito={idsFavoritos.has(producto.id)} onAlternarFavorito={usuarioFavoritosId ? alternarFavorito : undefined} />
              ))}
            </section>
          )}

          {productosTemporada.length > 0 && productosRestoCatalogo.some(sePuedeComprar) && (
            <h2 className="pt-3 text-xl font-black text-gray-900">Otros productos disponibles</h2>
          )}
          {productosRestoCatalogo.filter(sePuedeComprar).map(producto => (
            <ProductHorizontalCard key={producto.id} producto={producto} favorito={idsFavoritos.has(producto.id)} onAlternarFavorito={usuarioFavoritosId ? alternarFavorito : undefined} />
          ))}

          {productosRestoCatalogo.some(producto => !sePuedeComprar(producto)) && (
            <section aria-labelledby="productos-pendientes-titulo" className="space-y-4 pt-3">
              <h2 id="productos-pendientes-titulo" className="text-xl font-black text-gray-900">
                Resto del catálogo · precio o stock pendiente
              </h2>
              {productosRestoCatalogo.filter(producto => !sePuedeComprar(producto)).map(producto => (
                <ProductHorizontalCard key={producto.id} producto={producto} favorito={idsFavoritos.has(producto.id)} onAlternarFavorito={usuarioFavoritosId ? alternarFavorito : undefined} />
              ))}
            </section>
          )}
          </>}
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

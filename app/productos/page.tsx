'use client'

import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'

import Link from 'next/link'

import { useSearchParams } from 'next/navigation'

import MobileLayout from '@/components/layout/MobileLayout'
import BottomNav from '@/components/layout/BottomNav'

import { supabase } from '@/lib/supabaseClient'
import { verificarAccesoCatalogo } from '@/lib/catalogAccess'

import { useCartStore } from '@/store/cartStore'

import ProductHorizontalCard from '@/components/productos/ProductHorizontalCard'
import DiagnosticoCatalogo from '@/components/productos/DiagnosticoCatalogo'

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

type EventoReconocimientoVoz = {
  results: ArrayLike<ArrayLike<{ transcript: string }>>
}

type ReconocimientoVoz = {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((event: EventoReconocimientoVoz) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type ConstructorReconocimientoVoz = new () => ReconocimientoVoz

function constructorReconocimientoVoz(): ConstructorReconocimientoVoz | undefined {
  if (typeof window === 'undefined') return undefined
  const navegador = window as Window & {
    SpeechRecognition?: ConstructorReconocimientoVoz
    webkitSpeechRecognition?: ConstructorReconocimientoVoz
  }
  return navegador.SpeechRecognition || navegador.webkitSpeechRecognition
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
  const [usuarioAutenticado, setUsuarioAutenticado] = useState(false)
  const [errorCatalogo, setErrorCatalogo] = useState('')
  const [sinonimosCatalogo, setSinonimosCatalogo] = useState<SinonimoCatalogo[]>([])
  const [usuarioFavoritosId, setUsuarioFavoritosId] = useState<string | null>(null)
  const [idsFavoritos, setIdsFavoritos] = useState<Set<string>>(() => new Set())
  const [mostrarSoloFavoritos, setMostrarSoloFavoritos] = useState(false)
  const [vozDisponible, setVozDisponible] = useState<boolean | null>(null)
  const [escuchandoVoz, setEscuchandoVoz] = useState(false)
  const [errorVoz, setErrorVoz] = useState('')
  const reconocimientoVoz = useRef<ReconocimientoVoz | null>(null)

  const searchParams =
    useSearchParams()

  const categoriaActual =
  searchParams.get('categoria')
  const verTodos = searchParams.get('todos') === '1'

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
    let activo = true
    let temporizador: ReturnType<typeof setTimeout> | undefined
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!activo) return
      setUsuarioAutenticado(Boolean(session?.user))
      if (!session) setProductos([])
      if (temporizador) clearTimeout(temporizador)
      // Las consultas se ejecutan después de que Supabase termine el evento de sesión.
      temporizador = setTimeout(() => { if (activo) void cargarProductos() }, 0)
    })
    return () => { activo = false; if (temporizador) clearTimeout(temporizador); subscription.unsubscribe() }
  }, [])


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
    setVozDisponible(Boolean(constructorReconocimientoVoz()))
    return () => reconocimientoVoz.current?.stop()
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

  function buscarPorVoz() {
    if (escuchandoVoz) {
      reconocimientoVoz.current?.stop()
      return
    }
    const Constructor = constructorReconocimientoVoz()
    if (!Constructor) {
      setVozDisponible(false)
      setErrorVoz('Este navegador no admite búsqueda por voz. Puedes dictar con el teclado del dispositivo.')
      return
    }

    setErrorVoz('')
    const reconocimiento = new Constructor()
    reconocimiento.lang = 'es-ES'
    reconocimiento.continuous = false
    reconocimiento.interimResults = false
    reconocimiento.maxAlternatives = 1
    reconocimiento.onresult = (evento) => {
      const texto = evento.results[0]?.[0]?.transcript.trim()
      if (texto) {
        setBusqueda(texto)
        setMostrarSoloFavoritos(false)
      }
    }
    reconocimiento.onerror = (evento) => {
      setEscuchandoVoz(false)
      if (evento.error === 'not-allowed' || evento.error === 'service-not-allowed') {
        setErrorVoz('No se pudo acceder al micrófono. Revisa el permiso del navegador.')
      } else if (evento.error === 'no-speech') {
        setErrorVoz('No se detectó voz. Pulsa el micrófono e inténtalo de nuevo.')
      } else {
        setErrorVoz('No se reconoció la búsqueda. Puedes escribirla en el campo.')
      }
    }
    reconocimiento.onend = () => {
      setEscuchandoVoz(false)
      if (reconocimientoVoz.current === reconocimiento) reconocimientoVoz.current = null
    }
    reconocimientoVoz.current = reconocimiento
    try {
      reconocimiento.start()
      setEscuchandoVoz(true)
    } catch (error) {
      console.error('No se pudo iniciar la búsqueda por voz', error)
      setEscuchandoVoz(false)
      setErrorVoz('No se pudo iniciar el micrófono. Inténtalo de nuevo.')
    }
  }

  async function cargarProductos() {
    setCargando(true)
    setErrorCatalogo('')
    try {
      const { data: authData } = await supabase.auth.getUser()
      const conSesion = Boolean(authData.user)
      setUsuarioAutenticado(conSesion)
      const autorizado = await verificarAccesoCatalogo()
      if (!autorizado) {
        setProductos([])
        setCategoriasTienda([])
        setErrorCatalogo(conSesion
          ? 'Tu cuenta está pendiente de autorización administrativa. El catálogo, los precios y las ofertas estarán disponibles cuando se apruebe.'
          : 'Inicia sesión con una cuenta autorizada para consultar el catálogo, los precios y las ofertas.')
        return
      }
      setErrorCatalogo('')

      const { data: categorias, error: errorCategorias } = await supabase
        .from('categorias')
        .select('id, nombre, icono')
        .order('nombre')

      if (errorCategorias) console.error('No se pudieron cargar las categorías', errorCategorias)
      if (categorias) setCategoriasTienda(categorias)

      const { data, error } = await supabase
        .from('productos')
        .select(conSesion ? `
            *,
            categorias ( nombre, color, icono )
          ` : `
            id, nombre, descripcion, categoria, imagen, disponible, categoria_id, imagen_url,
            visible_catalogo, es_de_temporada, stock, unidad,
            imagen_credito, imagen_licencia_url, imagen_fuente_url,
            categorias ( nombre, color, icono )
          `)
        .eq('visible_catalogo', true)

      if (error) {
        console.error('No se pudo cargar el catálogo', error)
        setProductos([])
        setErrorCatalogo('No se pudo cargar el catálogo. Comprueba la conexión e inténtalo de nuevo.')
        return
      }

      if (!data || data.length === 0) {
        setProductos([])
        setErrorCatalogo('Supabase no devolvió productos para esta sesión. Reintenta o consulta con administración.')
        return
      }
      // Supabase's query-string parser cannot infer the two public/authenticated
      // select shapes from this runtime branch. Keep a single normalized row type.
      const productosCatalogo = data as unknown as any[]

      const instante = new Date().toISOString()
      const { data: ofertasActivasRaw } = await supabase
        .from('ofertas_home')
        .select(conSesion
          ? 'producto_id, precio_oferta, precio_referencia, inicio_at, fin_at'
          : 'producto_id, inicio_at, fin_at')
        .eq('activa', true)
        .lte('inicio_at', instante)
        .gt('fin_at', instante)
        .order('inicio_at', { ascending: false })

      const ofertasActivas = (ofertasActivasRaw || []) as unknown as any[]
      const ofertasPorProducto = new Map<string, any>()
      for (const oferta of ofertasActivas) {
        if (!ofertasPorProducto.has(oferta.producto_id)) ofertasPorProducto.set(oferta.producto_id, oferta)
      }

      const { data: preciosCliente, error: errorPrecios } = await supabase.rpc('frutall_mis_precios')
      if (errorPrecios) {
        // Con sesión se puede mostrar la tarifa general si el usuario no tiene reglas propias.
        setProductos(productosCatalogo.map(producto => {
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
      setProductos(productosCatalogo.map(producto => {
        const oferta = ofertasPorProducto.get(producto.id)
        const precioAplicado = precios.get(producto.id) ?? Number(producto.precio)
        const ofertaAplicada = oferta
          && Math.abs(precioAplicado - Number(oferta.precio_oferta)) < 0.005
        return {
          ...producto,
          precio: precioAplicado,
          precio_oferta: ofertaAplicada ? oferta.precio_oferta : null,
          precio_referencia_oferta: ofertaAplicada ? oferta.precio_referencia : null,
          precio_tipo: ofertaAplicada ? 'oferta' : 'tarifa',
          es_oferta_activa: Boolean(oferta)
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

        categoriaActual && !busqueda.trim()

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

  const mostrarInicioCompacto = !busqueda.trim() && !categoriaActual && !mostrarSoloFavoritos && !verTodos

  const productosOfertasDia = useMemo(
    () => mostrarInicioCompacto
      ? productosFiltradosOrdenados.filter(producto => usuarioAutenticado
        ? Number(producto.precio_oferta) > 0
        : producto.es_oferta_activa === true)
      : [],
    [productosFiltradosOrdenados, mostrarInicioCompacto, usuarioAutenticado]
  )

  const idsOfertasDia = useMemo(
    () => new Set(productosOfertasDia.map(producto => producto.id)),
    [productosOfertasDia]
  )

  const productosTemporada = useMemo(
    () => busqueda.trim()
      ? []
      : productosFiltradosOrdenados.filter(producto => producto.es_de_temporada === true
        && (!mostrarInicioCompacto || !idsOfertasDia.has(producto.id))),
    [productosFiltradosOrdenados, busqueda, mostrarInicioCompacto, idsOfertasDia]
  )

  const productosRestoCatalogo = useMemo(
    () => mostrarInicioCompacto
      ? []
      : busqueda.trim()
        ? productosFiltradosOrdenados
        : productosFiltradosOrdenados.filter(producto => producto.es_de_temporada !== true),
    [productosFiltradosOrdenados, busqueda, mostrarInicioCompacto]
  )

  const productosVisibles = mostrarInicioCompacto
    ? [...productosOfertasDia, ...productosTemporada]
    : productosFiltradosOrdenados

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
            <div className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 shadow-sm transition focus-within:border-green-600 focus-within:ring-2 focus-within:ring-green-100">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-5 w-5 shrink-0 text-gray-500">
                <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.8" />
                <path d="m16 16 4.2 4.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                aria-label="Buscar productos"
                placeholder="Buscar productos..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="min-w-0 flex-1 bg-transparent py-4 text-base outline-none placeholder:text-gray-500"
              />
              {busqueda && (
                <button
                  type="button"
                  aria-label="Borrar búsqueda"
                  onClick={() => setBusqueda('')}
                  className="rounded-full px-2 py-1 text-xl leading-none text-gray-500 hover:bg-gray-100"
                >
                  ×
                </button>
              )}
              {vozDisponible && (
                <button
                  type="button"
                  aria-label={escuchandoVoz ? 'Detener búsqueda por voz' : 'Buscar productos por voz'}
                  aria-pressed={escuchandoVoz}
                  title={escuchandoVoz ? 'Detener escucha' : 'Buscar por voz'}
                  onClick={buscarPorVoz}
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition ${escuchandoVoz ? 'bg-red-100 text-red-700 ring-2 ring-red-200' : 'bg-gray-100 text-gray-700 hover:bg-green-50 hover:text-green-800'}`}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-5 w-5">
                    <rect x="9" y="3" width="6" height="12" rx="3" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3m-4 0h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </button>
              )}
            </div>
            <p className="mt-1 px-1 text-xs text-gray-500">
              {mostrarInicioCompacto ? 'Busca para consultar el catálogo completo.' : 'Busca por nombre, categoría o variedad.'}
            </p>
            {vozDisponible === true && (
              <p className="mt-1 px-1 text-xs text-gray-500">
                La búsqueda por voz requiere permiso de micrófono. El audio se procesa según el servicio que use tu navegador.
              </p>
            )}
            {vozDisponible === false && (
              <p className="mt-1 px-1 text-xs text-gray-500">
                Este navegador no admite búsqueda por voz; puedes usar el dictado del teclado del dispositivo.
              </p>
            )}
            {escuchandoVoz && (
              <p role="status" className="mt-2 px-1 text-sm font-medium text-red-700">
                Escuchando… Pulsa el micrófono para terminar.
              </p>
            )}
            {errorVoz && <p role="alert" className="mt-2 px-1 text-sm text-amber-800">{errorVoz}</p>}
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
              href="/productos?todos=1"
              onClick={() => { setMostrarSoloFavoritos(false); setBusqueda('') }}
              aria-current={!categoriaActual && !busqueda.trim() ? 'page' : undefined}
              className={`rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap inline-flex items-center ${!categoriaActual && !busqueda.trim() ? 'bg-green-700 text-white' : 'bg-white text-gray-800'}`}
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
                onClick={() => { setMostrarSoloFavoritos(false); setBusqueda('') }}
                aria-current={!busqueda.trim() && categoriaActual && normalizarTextoBusqueda(categoriaActual) === normalizarTextoBusqueda(categoria.nombre) ? 'page' : undefined}
                className={`rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap inline-flex items-center ${!busqueda.trim() && categoriaActual && normalizarTextoBusqueda(categoriaActual) === normalizarTextoBusqueda(categoria.nombre) ? 'bg-green-700 text-white' : 'bg-white text-gray-800'}`}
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
              <div className="mt-3"><DiagnosticoCatalogo /></div>
            </div>
          )}
          {!cargando && !errorCatalogo && productosVisibles.length === 0 && (
            <p className="rounded-2xl bg-gray-50 p-5 text-center text-gray-600">
              {productos.length === 0
                ? 'El catálogo no tiene productos disponibles para mostrar.'
                : mostrarInicioCompacto
                  ? 'Ahora no hay ofertas del día ni productos de temporada. Busca un producto o elige una categoría.'
                : mostrarSoloFavoritos
                  ? 'No tienes productos favoritos que coincidan con esta búsqueda.'
                : 'No encontramos productos con esa búsqueda o categoría.'}
            </p>
          )}
          {!cargando && !errorCatalogo && mostrarInicioCompacto && productosVisibles.length === 0 && productos.length > 0 && (
            <Link href="/productos?todos=1" className="block text-center font-bold text-green-700 underline">
              Consultar todo el catálogo
            </Link>
          )}
          {!cargando && !errorCatalogo && productosVisibles.length > 0 && <>
          {productosOfertasDia.length > 0 && (
            <section aria-labelledby="productos-ofertas-titulo" className="space-y-4">
              <h2 id="productos-ofertas-titulo" className="text-xl font-black text-gray-900">
                Ofertas del día
              </h2>
              {productosOfertasDia.map(producto => (
                <ProductHorizontalCard key={producto.id} producto={producto} autenticado={usuarioAutenticado} favorito={idsFavoritos.has(producto.id)} onAlternarFavorito={usuarioFavoritosId ? alternarFavorito : undefined} />
              ))}
            </section>
          )}
          {productosTemporada.length > 0 && (
            <section aria-labelledby="productos-temporada-titulo" className="space-y-4">
              <h2 id="productos-temporada-titulo" className="text-xl font-black text-gray-900">
                Productos de temporada
              </h2>
              {productosTemporada.map(producto => (
                <ProductHorizontalCard key={producto.id} producto={producto} autenticado={usuarioAutenticado} favorito={idsFavoritos.has(producto.id)} onAlternarFavorito={usuarioFavoritosId ? alternarFavorito : undefined} />
              ))}
            </section>
          )}

          {usuarioAutenticado && productosTemporada.length > 0 && productosRestoCatalogo.some(sePuedeComprar) && (
            <h2 className="pt-3 text-xl font-black text-gray-900">Otros productos disponibles</h2>
          )}
          {!usuarioAutenticado && !mostrarInicioCompacto && productosFiltradosOrdenados.map(producto => (
            <ProductHorizontalCard key={producto.id} producto={producto} autenticado={false} favorito={idsFavoritos.has(producto.id)} />
          ))}
          {usuarioAutenticado && productosRestoCatalogo.filter(sePuedeComprar).map(producto => (
            <ProductHorizontalCard key={producto.id} producto={producto} autenticado favorito={idsFavoritos.has(producto.id)} onAlternarFavorito={usuarioFavoritosId ? alternarFavorito : undefined} />
          ))}

          {usuarioAutenticado && productosRestoCatalogo.some(producto => !sePuedeComprar(producto)) && (
            <section aria-labelledby="productos-pendientes-titulo" className="space-y-4 pt-3">
              <h2 id="productos-pendientes-titulo" className="text-xl font-black text-gray-900">
                Resto del catálogo · precio o stock pendiente
              </h2>
              {productosRestoCatalogo.filter(producto => !sePuedeComprar(producto)).map(producto => (
                <ProductHorizontalCard key={producto.id} producto={producto} autenticado favorito={idsFavoritos.has(producto.id)} onAlternarFavorito={usuarioFavoritosId ? alternarFavorito : undefined} />
              ))}
            </section>
          )}
          </>}
        </div>

        {/* BARRA FLOTANTE */}

        {usuarioAutenticado && items.length > 0 && (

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

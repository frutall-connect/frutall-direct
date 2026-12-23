'use client'

import { avisar as alert, confirmar } from '@/lib/avisosApp'

import { useEffect, useMemo, useState } from 'react'

import MobileLayout from '@/components/layout/MobileLayout'
import BottomNav from '@/components/layout/BottomNav'

import { supabase } from '@/lib/supabaseClient'

import AdminGuard from '@/components/auth/AdminGuard'
import ProductImage from '@/components/productos/ProductImage'
import OfertaProductoControl from '@/components/admin/OfertaProductoControl'

export default function AdminProductosPage() {

  const [productos, setProductos] =
    useState<any[]>([])

  const [busquedaProductos, setBusquedaProductos] = useState('')
  const [filtroProductos, setFiltroProductos] = useState<'todos' | 'pendientes' | 'compra' | 'temporada' | 'ofertas'>('todos')

  const [ofertas, setOfertas] =
    useState<any[]>([])

  const [categorias, setCategorias] =
    useState<any[]>([])

  const [catalogoCategorias, setCatalogoCategorias] =
    useState<any[]>([])

  const [productosBase, setProductosBase] =
    useState<any[]>([])

  const [variedades, setVariedades] =
    useState<any[]>([])

  const productosFiltrados = useMemo(() => {
    const termino = busquedaProductos.trim().toLocaleLowerCase('es-ES')
    const ahora = Date.now()
    const ofertasActivas = new Set(ofertas
      .filter(oferta => oferta.activa === true
        && oferta.inicio_at && new Date(oferta.inicio_at).getTime() <= ahora
        && oferta.fin_at && new Date(oferta.fin_at).getTime() > ahora)
      .map(oferta => oferta.producto_id))

    return productos.filter(producto => {
      const coincideTexto = !termino
        || `${producto.nombre || ''} ${producto.categorias?.nombre || ''}`.toLocaleLowerCase('es-ES').includes(termino)
      if (!coincideTexto) return false

      const precio = Number(producto.precio)
      const stock = Number(producto.stock)
      const pendiente = !Number.isFinite(precio) || precio <= 0
        || !Number.isFinite(stock) || stock <= 0 || !producto.unidad
      const comprable = producto.disponible === true && !pendiente

      if (filtroProductos === 'pendientes') return pendiente
      if (filtroProductos === 'compra') return comprable
      if (filtroProductos === 'temporada') return producto.es_de_temporada === true
      if (filtroProductos === 'ofertas') return ofertasActivas.has(producto.id)
      return true
    })
  }, [busquedaProductos, filtroProductos, ofertas, productos])

const [previewImagen, setPreviewImagen] =
  useState('')

  const [categoriaCatalogoId, setCategoriaCatalogoId] =
    useState('')

  const [productoBaseId, setProductoBaseId] =
    useState('')

  const [variedadId, setVariedadId] =
    useState('')

  const [ubicaciones, setUbicaciones] =
    useState<any[]>([])

  const [ubicacionId, setUbicacionId] =
    useState('')

  const [subiendo, setSubiendo] =
    useState(false)

  const [cargandoCatalogo, setCargandoCatalogo] =
    useState(false)

  const [nuevoProducto, setNuevoProducto] =
    useState({

      precio: '',

      stock: '',

      unidad: 'kg',

      categoria_id: '',

      activo: true

    })

  useEffect(() => {

    const terminoInicial = new URLSearchParams(window.location.search).get('q')
    if (terminoInicial) setBusquedaProductos(terminoInicial)

    cargarProductos()

    cargarCategorias()

    cargarUbicaciones()

    cargarCatalogoCategorias()

  }, [])

  async function cargarProductos() {

    const { data, error } =
      await supabase

        .from('productos')

        .select(`
          *,
          categorias (
            nombre
          )
        `)

        .order(
          'created_at',
          {
            ascending: false
          }
        )

    if (!error && data) {

      setProductos(data)

      const { data: ofertasData, error: errorOfertas } = await supabase
        .from('ofertas_home')
        .select('id, producto_id, precio_oferta, precio_referencia, inicio_at, fin_at, activa')
        .order('inicio_at', { ascending: false })

      if (!errorOfertas && ofertasData) setOfertas(ofertasData)

    }

  }

  async function cargarCatalogoMaestro() {
    if (!await confirmar('Se mostrarán en la tienda todas las bases y variedades del catálogo. Los artículos quedarán sin precio, sin stock y bloqueados para compra. ¿Continuar?')) return

    setCargandoCatalogo(true)
    const { data, error } = await supabase.rpc('frutall_admin_cargar_catalogo_visible')
    setCargandoCatalogo(false)

    if (error) {
      console.error('No se pudo cargar el catálogo visible', error)
      alert(`No se pudo cargar el catálogo: ${error.message}`)
      return
    }

    const resumen = data as { insertados?: number; ya_existentes?: number; sin_imagen?: number } | null
    alert(`Catálogo cargado. Artículos nuevos: ${resumen?.insertados ?? 0}; ya existentes: ${resumen?.ya_existentes ?? 0}; sin imagen: ${resumen?.sin_imagen ?? 0}. Todos los artículos sin precio o stock quedan bloqueados para compra.`)
    await cargarProductos()
  }

  async function cargarCategorias() {

    const { data } =
      await supabase

        .from('categorias')

        .select('*')

    if (data) {

      setCategorias(data)

    }

  }

  async function cargarCatalogoCategorias() {

    const { data } =
      await supabase

        .from('categorias_producto')

        .select('*')

        .order('nombre')

    setCatalogoCategorias(
      data || []
    )

  }

  async function cargarProductosBase(
    categoriaId: string
  ) {

    const { data } =
      await supabase

        .from('productos_base')

        .select('*')

        .eq(
          'categoria_id',
          categoriaId
        )

        .order('nombre')

    setProductosBase(
      data || []
    )

  }

  async function cargarVariedades(
    productoBaseId: string
  ) {

    const { data } =
      await supabase

        .from('variedades_producto')

        .select('*')

        .eq(
          'producto_base_id',
          productoBaseId
        )

        .order('nombre')

    setVariedades(
      data || []
    )

  }

  async function cargarUbicaciones() {

    const { data } =
      await supabase

        .from('ubicaciones')

        .select('*')

        .order('codigo')

    setUbicaciones(
      data || []
    )

  }

  async function crearProducto() {

    if (

      !variedadId
      ||

      !Number.isFinite(Number(nuevoProducto.precio))
      || Number(nuevoProducto.precio) <= 0
      || !Number.isFinite(Number(nuevoProducto.stock))
      || Number(nuevoProducto.stock) <= 0
      ||

      !nuevoProducto.categoria_id

    ) {

      alert(
        'Completa todos los campos'
      )

      return

    }

    const variedadSeleccionada =

      variedades.find(
        (v) => v.id === variedadId
      )

    const productoBaseSeleccionado =
      productosBase.find(
        (producto) => producto.id === productoBaseId
      )

    const categoriaSeleccionada =
      categorias.find(
        (categoria) => categoria.id === nuevoProducto.categoria_id
      )

    const { error } =
      await supabase

        .from('productos')

        .insert([{

          nombre:
            [productoBaseSeleccionado?.nombre, variedadSeleccionada?.nombre]
              .filter(Boolean)
              .join(' '),

          producto_base_id:
            productoBaseId,

          variedad_id:
            variedadId,

          categoria:
            categoriaSeleccionada?.nombre || null,

          imagen_url:
            variedadSeleccionada?.imagen_url || '',

          ubicacion_id:
            ubicacionId || null,

          precio:
            Number(
              nuevoProducto.precio
            ),

          stock:
            Number(
              nuevoProducto.stock
            ),

          unidad:
            nuevoProducto.unidad,

          categoria_id:
            nuevoProducto.categoria_id,

          disponible:
            nuevoProducto.activo,

          visible_catalogo:
            true

        }])

    if (!error) {

      alert(
        'Producto creado'
      )

      setNuevoProducto({

        precio: '',

        stock: '',

        unidad: 'kg',

        categoria_id: '',

        activo: true

      })

      setCategoriaCatalogoId('')

      setProductoBaseId('')

      setVariedadId('')

      cargarProductos()

    }

  }

  async function actualizarProducto(

    id: string,

    campo: string,

    valor: any

  ) {

    const { error } =
      await supabase

        .from('productos')

        .update({

          [campo]: valor

        })

        .eq('id', id)

    if (!error) {

      cargarProductos()

    } else {

      console.error('No se pudo actualizar el artículo', error)
      alert(`No se pudo guardar el cambio: ${error.message}`)

    }

  }

  async function cambiarDisponibilidad(producto: any) {
    const nuevoEstado = producto.disponible !== true
    if (nuevoEstado && (
      Number(producto.precio) <= 0
      || Number(producto.stock) <= 0
      || !producto.unidad
    )) {
      alert('Para habilitar la compra, completa un precio positivo, stock positivo y unidad de venta.')
      return
    }
    await actualizarProducto(producto.id, 'disponible', nuevoEstado)
  }

  async function subirImagen(

    e: any,

    productoId: string

  ) {

    try {

      setSubiendo(true)

      const file =
        e.target.files[0]

      if (!file) return

      const fileExt =
        file.name
          .split('.')
          .pop()

      const fileName =

        `${productoId}-${Date.now()}.${fileExt}`

      const filePath =
        `productos/${fileName}`

      const {
        error: uploadError
      } = await supabase.storage

        .from(
          'producto-imagenes'
        )

        .upload(
          filePath,
          file
        )

      if (uploadError) {

        console.error(
          uploadError
        )

        alert(
          'Error subiendo imagen'
        )

        return

      }

      const { data } =
        supabase.storage

          .from(
            'producto-imagenes'
          )

          .getPublicUrl(
            filePath
          )

      await actualizarProducto(

        productoId,

        'imagen_url',

        data.publicUrl

      )

      alert('Imagen subida')

    } catch (error) {

      console.error(error)

    } finally {

      setSubiendo(false)

    }

  }

  return (

    <AdminGuard allow={['admin', 'superadmin']}>

      <MobileLayout>

        <div
          className="
            min-h-screen
            bg-white
            pb-32
          "
        >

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

            <h1
              className="
                text-3xl
                font-black
                text-black
              "
            >
              Admin Productos
            </h1>

            <p
              className="
                text-sm
                text-gray-500
                mt-1
              "
            >
              Gestión del catálogo
            </p>

            <button
              type="button"
              onClick={cargarCatalogoMaestro}
              disabled={cargandoCatalogo}
              className="mt-3 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:cursor-wait disabled:opacity-60"
            >
              {cargandoCatalogo ? 'Cargando catálogo…' : 'Mostrar catálogo completo'}
            </button>

          </div>

          <div className="p-4">

            <div
              className="
                bg-white
                rounded-3xl
                shadow-lg
                p-5
              "
            >

              <h2
                className="
                  text-xl
                  font-black
                  mb-4
                "
              >
                Nuevo Producto
              </h2>

              <div className="space-y-3">

                <select

                  value={
                    categoriaCatalogoId
                  }

                  onChange={(e) => {

                    setCategoriaCatalogoId(
                      e.target.value
                    )

                    cargarProductosBase(
                      e.target.value
                    )

                  }}

                  className="
                    w-full
                    bg-white
                    rounded-2xl
                    px-4
                    py-3
                  "
                >

                  <option value="">
                    Categoría catálogo
                  </option>

                  {catalogoCategorias.map(
                    (cat) => (

                      <option
                        key={cat.id}
                        value={cat.id}
                      >

                        {cat.nombre}

                      </option>

                    )
                  )}

                </select>

                <select

                  value={
                    productoBaseId
                  }

                  onChange={(e) => {

                    setProductoBaseId(
                      e.target.value
                    )

                    cargarVariedades(
                      e.target.value
                    )

                  }}

                  className="
                    w-full
                    bg-white
                    rounded-2xl
                    px-4
                    py-3
                  "
                >

                  <option value="">
                    Producto base
                  </option>

                  {productosBase.map(
                    (prod) => (

                      <option
                        key={prod.id}
                        value={prod.id}
                      >

                        {prod.nombre}

                      </option>

                    )
                  )}

                </select>

                <select

  value={variedadId}

  onChange={(e) => {

    setVariedadId(
      e.target.value
    )

    const variedad =

      variedades.find(
        (v) => v.id === e.target.value
      )

    setPreviewImagen(
      variedad?.imagen_url || ''
    )

  }}

  className="
    w-full
    bg-white
    rounded-2xl
    px-4
    py-3
  "
>

                  <option value="">
                    Variedad
                  </option>

                  {variedades.map(
                    (v) => (

                      <option
                        key={v.id}
                        value={v.id}
                      >

                        {v.nombre}

                      </option>

                    )
                  )}

                </select>

{previewImagen && (

  <div
    className="
      w-full
      flex
      justify-center
      mt-3
    "
  >

    <img

      src={previewImagen}

      className="
        w-48
        h-48
        object-cover
        rounded-3xl
        shadow-lg
        bg-white
      "

    />

  </div>

)}

                <input
                  type="number"
                  placeholder="Precio"
                  value={
                    nuevoProducto.precio
                  }
                  onChange={(e) =>
                    setNuevoProducto({

                      ...nuevoProducto,

                      precio:
                        e.target.value

                    })
                  }
                  className="
                    w-full
                    bg-white
                    rounded-2xl
                    px-4
                    py-3
                  "
                />

                <input
                  type="number"
                  placeholder="Stock"
                  value={
                    nuevoProducto.stock
                  }
                  onChange={(e) =>
                    setNuevoProducto({

                      ...nuevoProducto,

                      stock:
                        e.target.value

                    })
                  }
                  className="
                    w-full
                    bg-white
                    rounded-2xl
                    px-4
                    py-3
                  "
                />

                <select
                  value={
                    nuevoProducto.unidad
                  }
                  onChange={(e) =>
                    setNuevoProducto({

                      ...nuevoProducto,

                      unidad:
                        e.target.value

                    })
                  }
                  className="
                    w-full
                    bg-white
                    rounded-2xl
                    px-4
                    py-3
                  "
                >

                  <option value="kg">
                    kg
                  </option>

                  <option value="unidad">
                    unidad
                  </option>

                  <option value="caja">
                    caja
                  </option>

                </select>

                <select
                  value={
                    nuevoProducto.categoria_id
                  }
                  onChange={(e) =>
                    setNuevoProducto({

                      ...nuevoProducto,

                      categoria_id:
                        e.target.value

                    })
                  }
                  className="
                    w-full
                    bg-white
                    rounded-2xl
                    px-4
                    py-3
                  "
                >

                  <option value="">
                    Categoría
                  </option>

                  {categorias.map(
                    (categoria) => (

                      <option
                        key={categoria.id}
                        value={categoria.id}
                      >

                        {categoria.nombre}

                      </option>

                    )
                  )}

                </select>

                <select

                  value={ubicacionId}

                  onChange={(e) =>

                    setUbicacionId(
                      e.target.value
                    )

                  }

                  className="
                    w-full
                    p-4
                    rounded-2xl
                    bg-gray-100
                  "
                >

                  <option value="">
                    Seleccionar ubicación
                  </option>

                  {ubicaciones.map(
                    (ubicacion) => (

                      <option
                        key={ubicacion.id}
                        value={ubicacion.id}
                      >

                        {ubicacion.codigo}
                        {' · '}
                        {ubicacion.tipo}

                      </option>

                    )
                  )}

                </select>

                <button
                  onClick={crearProducto}
                  className="
                    w-full
                    bg-green-700
                    text-white
                    rounded-2xl
                    py-4
                    font-black
                  "
                >
                  Crear Producto
                </button>

              </div>

            </div>

          </div>

          <div className="px-4 space-y-4">

            <section aria-label="Buscar y filtrar productos" className="rounded-2xl bg-gray-50 p-4">
              <label htmlFor="buscar-admin-productos" className="sr-only">Buscar producto por nombre o categoría</label>
              <input
                id="buscar-admin-productos"
                type="search"
                value={busquedaProductos}
                onChange={event => setBusquedaProductos(event.currentTarget.value)}
                placeholder="Buscar producto o categoría…"
                className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
              />
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filtrar catálogo">
                {([
                  ['todos', 'Todos'],
                  ['pendientes', 'Pendiente precio/stock'],
                  ['compra', 'Compra habilitada'],
                  ['temporada', 'Temporada'],
                  ['ofertas', 'Oferta activa']
                ] as const).map(([valor, etiqueta]) => (
                  <button
                    key={valor}
                    type="button"
                    aria-pressed={filtroProductos === valor}
                    onClick={() => setFiltroProductos(valor)}
                    className={`shrink-0 rounded-full px-3 py-2 text-xs font-bold ${filtroProductos === valor ? 'bg-green-700 text-white' : 'bg-white text-gray-700'}`}
                  >
                    {etiqueta}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-gray-500" aria-live="polite">
                {productosFiltrados.length} de {productos.length} productos
              </p>
            </section>

            {productosFiltrados.map(
              (producto) => (

                <div
                  key={producto.id}
                  className="
                    bg-white
                    rounded-3xl
                    shadow-lg
                    p-5
                  "
                >

                  <div className="flex gap-4">

                    <div
                      className="
                        w-24
                        h-24
                        rounded-2xl
                        overflow-hidden
                        bg-white
                        shrink-0
                      "
                    >

                      <ProductImage
                        producto={producto}
                        className="w-full h-full object-cover"
                      />

                    </div>

                    <div className="flex-1">

                      <div
                        className="
                          flex
                          justify-between
                          items-start
                        "
                      >

                        <div>

                          <h2
                            className="
                              text-xl
                              font-black
                            "
                          >
                            {
                              producto.nombre
                            }
                          </h2>

                          <p
                            className="
                              text-sm
                              text-gray-500
                              mt-1
                            "
                          >
                            {
                              producto.categorias?.nombre
                            }
                          </p>

                        </div>

                      </div>

                    </div>

                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <label className="col-span-2 flex items-center gap-3 rounded-xl bg-amber-50 px-3 py-3 text-sm font-semibold text-gray-800">
                      <input
                        type="checkbox"
                        checked={producto.es_de_temporada === true}
                        onChange={event => actualizarProducto(producto.id, 'es_de_temporada', event.currentTarget.checked)}
                        className="h-5 w-5 accent-amber-600"
                      />
                      Producto de temporada
                    </label>
                    <OfertaProductoControl
                      producto={producto}
                      ofertas={ofertas.filter(oferta => oferta.producto_id === producto.id)}
                      alGuardar={cargarProductos}
                    />
                    <label className="text-xs font-semibold text-gray-600">
                      Precio (€)
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        defaultValue={Number(producto.precio) > 0 ? producto.precio : ''}
                        onBlur={event => actualizarProducto(producto.id, 'precio', Number(event.currentTarget.value) || 0)}
                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                      />
                    </label>
                    <label className="text-xs font-semibold text-gray-600">
                      Stock
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        defaultValue={producto.stock ?? 0}
                        onBlur={event => actualizarProducto(producto.id, 'stock', Number(event.currentTarget.value) || 0)}
                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm text-gray-900"
                      />
                    </label>
                    <label className="text-xs font-semibold text-gray-600">
                      Unidad de venta
                      <select
                        defaultValue={producto.unidad || ''}
                        onChange={event => actualizarProducto(producto.id, 'unidad', event.currentTarget.value || null)}
                        className="mt-1 w-full rounded-xl border bg-white px-3 py-2 text-sm text-gray-900"
                      >
                        <option value="">Pendiente</option>
                        <option value="kg">kg</option>
                        <option value="unidad">unidad</option>
                        <option value="caja">caja</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => cambiarDisponibilidad(producto)}
                      className={`self-end rounded-xl px-3 py-2 text-sm font-bold text-white ${producto.disponible ? 'bg-gray-600' : 'bg-emerald-700'}`}
                    >
                      {producto.disponible ? 'Bloquear compra' : 'Habilitar compra'}
                    </button>
                  </div>

                </div>

              )
            )}

            {productosFiltrados.length === 0 && (
              <p className="rounded-2xl bg-gray-50 p-5 text-sm text-gray-600">
                No hay productos que coincidan con esta búsqueda y filtro.
              </p>
            )}

          </div>

        </div>

        <BottomNav />

      </MobileLayout>

    </AdminGuard>

  )

}

'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { supabase } from '@/lib/supabaseClient'
import { verificarAccesoCatalogo } from '@/lib/catalogAccess'
import { useCartStore } from '@/store/cartStore'
import { avisar } from '@/lib/avisosApp'
import ProductImage from '@/components/productos/ProductImage'

type OfertaVisible = {
  id: string
  producto_id: string
  precio_oferta: number | null
  precio_referencia: number | null
  inicio_at: string
  fin_at: string
  producto: any
  precio_actual: number | null
  oferta_aplicada: boolean
}

type Props = { modo?: 'carrusel' | 'lista' }

export default function AppleOffer({ modo = 'carrusel' }: Props) {
  const [ofertas, setOfertas] = useState<OfertaVisible[]>([])
  const [autenticado, setAutenticado] = useState(false)
  const [reloj, setReloj] = useState(() => Date.now())
  const carrusel = useRef<HTMLDivElement>(null)
  const addItem = useCartStore(state => state.addItem)

  useEffect(() => {
    let activa = true

    async function cargarOfertas() {
      const instante = new Date().toISOString()
      const { data: authData } = await supabase.auth.getUser()
      const conSesion = Boolean(authData.user)
      if (!activa) return
      const autorizado = await verificarAccesoCatalogo()
      if (!activa) return
      setAutenticado(autorizado)
      if (!autorizado) {
        setOfertas([])
        return
      }
      const columnas = conSesion
        ? `id, producto_id, precio_oferta, precio_referencia, inicio_at, fin_at,
           productos ( id, nombre, precio, stock, unidad, disponible, visible_catalogo, imagen, imagen_url )`
        : `id, producto_id, inicio_at, fin_at,
           productos ( id, nombre, stock, unidad, disponible, visible_catalogo, imagen, imagen_url )`
      const { data, error } = await supabase.from('ofertas_home')
        .select(columnas)
        .eq('activa', true)
        .lte('inicio_at', instante)
        .gt('fin_at', instante)
        .order('inicio_at', { ascending: false })

      if (!activa || error || !data) return

      let preciosResult: { data: unknown; error: unknown } | null = null
      if (conSesion) preciosResult = await supabase.rpc('frutall_mis_precios')
      const precios = new Map<string, number>()
      if (preciosResult && !preciosResult.error && Array.isArray(preciosResult.data)) {
        for (const fila of preciosResult.data as { producto_id?: unknown; precio?: unknown }[]) {
          const precio = Number(fila.precio)
          if (typeof fila.producto_id === 'string' && Number.isFinite(precio) && precio > 0) {
            precios.set(fila.producto_id, precio)
          }
        }
      }

      const porProducto = new Map<string, OfertaVisible>()
      for (const fila of data as any[]) {
        const producto = Array.isArray(fila.productos) ? fila.productos[0] : fila.productos
        if (!producto || producto.visible_catalogo !== true) continue
        if (!conSesion) {
          if (porProducto.has(fila.producto_id)) continue
          porProducto.set(fila.producto_id, {
            id: fila.id, producto_id: fila.producto_id,
            precio_oferta: null, precio_referencia: null,
            inicio_at: fila.inicio_at, fin_at: fila.fin_at, producto,
            precio_actual: null, oferta_aplicada: false
          })
          continue
        }
        const oferta = Number(fila.precio_oferta)
        const referencia = Number(fila.precio_referencia)
        if (!producto || producto.disponible !== true || Number(producto.stock) < 1
          || Number(producto.precio) <= 0 || !producto.unidad
          || !Number.isFinite(oferta) || oferta <= 0
          || oferta >= Number(producto.precio)
          || !Number.isFinite(referencia) || referencia <= oferta) continue

        if (porProducto.has(fila.producto_id)) continue
        const precioPersonalizado = precios.get(fila.producto_id)
        porProducto.set(fila.producto_id, {
          id: fila.id,
          producto_id: fila.producto_id,
          precio_oferta: oferta,
          precio_referencia: referencia,
          inicio_at: fila.inicio_at,
          fin_at: fila.fin_at,
          producto,
          precio_actual: precioPersonalizado ?? oferta,
          oferta_aplicada: precioPersonalizado === undefined
            || Math.abs(precioPersonalizado - oferta) < 0.005
        })
      }
      setOfertas([...porProducto.values()])
    }

    void cargarOfertas()
    return () => { activa = false }
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setReloj(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        setAutenticado(false)
        setOfertas([])
      }
      void cargarOfertasActualizadas()
    })
    return () => subscription.unsubscribe()
  }, [])

  async function cargarOfertasActualizadas() {
    const instante = new Date().toISOString()
    const { data: authData } = await supabase.auth.getUser()
    const conSesion = Boolean(authData.user)
    const autorizado = await verificarAccesoCatalogo()
    setAutenticado(autorizado)
    if (!autorizado) { setOfertas([]); return }
    const columnas = conSesion
      ? 'id, producto_id, precio_oferta, precio_referencia, inicio_at, fin_at, productos ( id, nombre, precio, stock, unidad, disponible, visible_catalogo, imagen, imagen_url )'
      : 'id, producto_id, inicio_at, fin_at, productos ( id, nombre, stock, unidad, disponible, visible_catalogo, imagen, imagen_url )'
    const { data, error } = await supabase.from('ofertas_home').select(columnas)
      .eq('activa', true).lte('inicio_at', instante).gt('fin_at', instante).order('inicio_at', { ascending: false })
    if (error || !data) { setOfertas([]); return }
    let preciosResult: { data: unknown; error: unknown } | null = null
    if (conSesion) preciosResult = await supabase.rpc('frutall_mis_precios')
    const precios = new Map<string, number>()
    if (preciosResult && !preciosResult.error && Array.isArray(preciosResult.data)) {
      for (const fila of preciosResult.data as { producto_id?: unknown; precio?: unknown }[]) {
        const precio = Number(fila.precio)
        if (typeof fila.producto_id === 'string' && Number.isFinite(precio) && precio > 0) precios.set(fila.producto_id, precio)
      }
    }
    const porProducto = new Map<string, OfertaVisible>()
    for (const fila of data as any[]) {
      const producto = Array.isArray(fila.productos) ? fila.productos[0] : fila.productos
      if (!producto || producto.visible_catalogo !== true) continue
      if (!conSesion) {
        if (!porProducto.has(fila.producto_id)) porProducto.set(fila.producto_id, {
          id: fila.id, producto_id: fila.producto_id, precio_oferta: null, precio_referencia: null,
          inicio_at: fila.inicio_at, fin_at: fila.fin_at, producto, precio_actual: null, oferta_aplicada: false
        })
        continue
      }
      const oferta = Number(fila.precio_oferta), referencia = Number(fila.precio_referencia)
      if (producto.disponible !== true || Number(producto.stock) < 1 || Number(producto.precio) <= 0 || !producto.unidad
        || !Number.isFinite(oferta) || oferta <= 0 || oferta >= Number(producto.precio)
        || !Number.isFinite(referencia) || referencia <= oferta || porProducto.has(fila.producto_id)) continue
      const precioPersonalizado = precios.get(fila.producto_id)
      porProducto.set(fila.producto_id, {
        id: fila.id, producto_id: fila.producto_id, precio_oferta: oferta, precio_referencia: referencia,
        inicio_at: fila.inicio_at, fin_at: fila.fin_at, producto,
        precio_actual: precioPersonalizado ?? oferta,
        oferta_aplicada: precioPersonalizado === undefined || Math.abs(precioPersonalizado - oferta) < 0.005
      })
    }
    setOfertas([...porProducto.values()])
  }

  const ofertasVigentes = ofertas.filter(oferta => new Date(oferta.fin_at).getTime() > reloj)

  if (ofertasVigentes.length === 0) {
    return modo === 'lista'
      ? <p className="rounded-2xl bg-gray-50 p-5 text-gray-600">No hay ofertas vigentes ahora mismo.</p>
      : null
  }

  function desplazar(direccion: -1 | 1) {
    carrusel.current?.scrollBy({ left: direccion * 320, behavior: 'smooth' })
  }

  function agregar(oferta: OfertaVisible) {
    if (!autenticado || oferta.precio_actual === null) {
      avisar('Inicia sesión con una cuenta autorizada para comprar.', 'error')
      return
    }
    const producto = oferta.producto
    const stock = Number(producto.stock)
    const enCarrito = useCartStore.getState().items
      .filter(item => item.id === producto.id)
      .reduce((total, item) => total + item.cantidad, 0)
    if (producto.disponible !== true || !producto.unidad || !Number.isFinite(stock)
      || stock < enCarrito + 1 || !Number.isFinite(oferta.precio_actual) || oferta.precio_actual <= 0) {
      avisar('No quedan unidades disponibles para añadir al carrito.', 'error')
      return
    }
    addItem({
      id: oferta.producto.id,
      nombre: oferta.producto.nombre,
      precio: oferta.precio_actual,
      cantidad: 1,
      envase: 'Caja',
      variedad: 'Normal',
      precio_tipo: oferta.oferta_aplicada ? 'oferta' : 'tarifa',
      disponible: oferta.producto.disponible,
      stock: oferta.producto.stock,
      unidad: oferta.producto.unidad
    })
    avisar(`${producto.nombre} añadido al carrito.`, 'exito')
  }

  const tarjeta = (oferta: OfertaVisible) => {
    const descuento = oferta.precio_oferta && oferta.precio_referencia
      ? Math.round((1 - oferta.precio_oferta / oferta.precio_referencia) * 100) : null
    return (
      <article key={oferta.id} className={`flex gap-3 rounded-3xl border border-orange-100 bg-white p-3 shadow-sm ${modo === 'carrusel' ? 'w-[min(88vw,360px)] shrink-0 snap-start' : ''}`}>
        <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-gray-50 sm:h-28 sm:w-28">
          <ProductImage producto={oferta.producto} className="h-full w-full object-cover" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-between">
          <div>
            {!autenticado ? (
              <span className="inline-flex rounded-full bg-orange-100 px-2.5 py-1 text-xs font-black text-orange-900">Oferta vigente</span>
            ) : oferta.oferta_aplicada ? (
              <span className="inline-flex rounded-full bg-red-600 px-2.5 py-1 text-xs font-black text-white">−{descuento}%</span>
            ) : (
              <span className="inline-flex rounded-full bg-blue-100 px-2.5 py-1 text-xs font-black text-blue-900">Precio pactado</span>
            )}
            <h3 className="mt-1 line-clamp-2 font-black leading-tight text-gray-900">{oferta.producto.nombre}</h3>
          </div>
          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              {autenticado && oferta.precio_actual !== null ? <>
                <p className="text-lg font-black text-green-700">{oferta.precio_actual.toFixed(2)} €</p>
                {oferta.oferta_aplicada && oferta.precio_referencia !== null && <p className="text-xs text-gray-400 line-through">{oferta.precio_referencia.toFixed(2)} €</p>}
                {!oferta.oferta_aplicada && oferta.precio_oferta !== null && <p className="text-[10px] leading-tight text-gray-500">Oferta general: {oferta.precio_oferta.toFixed(2)} €</p>}
              </> : <Link href="/login" className="text-sm font-bold text-emerald-800 underline">Inicia sesión para ver el precio</Link>}
              <p className="text-[10px] text-gray-500">/{oferta.producto.unidad} · hasta {new Date(oferta.fin_at).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</p>
            </div>
            {autenticado && <button type="button" onClick={() => agregar(oferta)} className="shrink-0 rounded-xl bg-green-700 px-3 py-2 text-sm font-bold text-white">Añadir</button>}
          </div>
        </div>
      </article>
    )
  }

  if (modo === 'lista') {
    return (
      <section className="mt-4">
        <h1 className="mb-4 text-3xl font-black text-gray-950">Ofertas vigentes</h1>
        <div className="grid gap-4 sm:grid-cols-2">{ofertasVigentes.map(tarjeta)}</div>
      </section>
    )
  }

  return (
    <section className="mt-6" aria-labelledby="ofertas-titulo">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 id="ofertas-titulo" className="text-[1.3rem] font-black tracking-tight text-black">Ofertas del día</h2>
          <p className="text-xs text-gray-500">Promociones con fecha de finalización</p>
        </div>
        <div className="flex items-center gap-2">
          {ofertasVigentes.length > 1 && (
            <>
              <button type="button" onClick={() => desplazar(-1)} aria-label="Ver ofertas anteriores" className="rounded-full border bg-white p-2 text-gray-800 shadow-sm"><ChevronLeft size={20} /></button>
              <button type="button" onClick={() => desplazar(1)} aria-label="Ver más ofertas" className="rounded-full border bg-white p-2 text-gray-800 shadow-sm"><ChevronRight size={20} /></button>
            </>
          )}
          {ofertasVigentes.length > 1 && <Link href="/ofertas" className="whitespace-nowrap text-sm font-bold text-green-800 underline">Ver todas</Link>}
        </div>
      </div>
      <div ref={carrusel} className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pb-3">
        {ofertasVigentes.map(tarjeta)}
      </div>
    </section>
  )
}

'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '@/lib/supabaseClient'

type ProductoPrecio = {
  id: string
  nombre: string
  unidad: string | null
  disponible: boolean
  precio: number
}

type AjustePorcentual = {
  id: string
  porcentaje: number
  valido_desde: string
  valido_hasta: string | null
  activo: boolean
}

type PrecioExacto = {
  id: string
  producto_id: string
  producto: string
  precio: number
  unidad: string
  valido_desde: string
  valido_hasta: string | null
  activo: boolean
}

type CondicionesPrecio = {
  ajustes: AjustePorcentual[]
  precios: PrecioExacto[]
}

function fechaHoy() {
  const fecha = new Date()
  const local = new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

function rango(validoDesde: string, validoHasta: string | null) {
  return validoHasta ? `${validoDesde} a ${validoHasta}` : `Desde ${validoDesde}`
}

function dinero(valor: number) {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(valor)
}

export default function PreciosCliente({ clienteId }: { clienteId: string }) {
  const [productos, setProductos] = useState<ProductoPrecio[]>([])
  const [condiciones, setCondiciones] = useState<CondicionesPrecio>({ ajustes: [], precios: [] })
  const [porcentaje, setPorcentaje] = useState('')
  const [desdePorcentaje, setDesdePorcentaje] = useState(fechaHoy())
  const [hastaPorcentaje, setHastaPorcentaje] = useState('')
  const [productoId, setProductoId] = useState('')
  const [precio, setPrecio] = useState('')
  const [desdePrecio, setDesdePrecio] = useState(fechaHoy())
  const [hastaPrecio, setHastaPrecio] = useState('')
  const [abierto, setAbierto] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [reglasDisponibles, setReglasDisponibles] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')

  useEffect(() => {
    if (abierto) void cargar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteId, abierto])

  async function cargar() {
    setCargando(true)
    setReglasDisponibles(false)
    const [productosResult, reglasResult] = await Promise.all([
      supabase.from('productos').select('id,nombre,unidad,disponible,precio').order('nombre'),
      supabase.rpc('frutall_admin_precios_cliente', { p_cliente_id: clienteId })
    ])

    const articulos = (productosResult.data || []) as ProductoPrecio[]
    setProductos(articulos)
    if (productosResult.error) {
      console.error('No se pudieron cargar los artículos para precios personalizados', productosResult.error)
    }

    if (reglasResult.error || !reglasResult.data) {
      console.error('No se pudieron cargar las reglas de precios del cliente', reglasResult.error)
      setCondiciones({ ajustes: [], precios: [] })
    } else {
      setReglasDisponibles(true)
      const datos = reglasResult.data as Partial<CondicionesPrecio>
      setCondiciones({
        ajustes: Array.isArray(datos.ajustes) ? datos.ajustes : [],
        precios: Array.isArray(datos.precios) ? datos.precios : []
      })
    }

    const articulosVendibles = articulos.filter(producto => producto.disponible && producto.unidad)
    if (productosResult.error) {
      setMensaje('No se pudo leer el catálogo de artículos. Comprueba la conexión y los permisos de lectura de productos.')
    } else if (articulos.length === 0) {
      setMensaje('La consulta al catálogo devolvió 0 artículos. Comprueba la conexión de Supabase y el acceso de lectura a productos.')
    } else if (articulosVendibles.length === 0) {
      setMensaje(`Se cargaron ${articulos.length} artículos, pero ninguno está disponible y tiene unidad de tarifa.`)
    } else if (reglasResult.error || !reglasResult.data) {
      setMensaje('El catálogo sí se cargó, pero faltan las reglas de precios personalizados en Supabase.')
    } else {
      setMensaje('')
    }
    setCargando(false)
  }

  async function guardarPorcentaje(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!reglasDisponibles) {
      setMensaje('Las reglas de precios personalizados aún no están preparadas en Supabase.')
      return
    }
    const valor = Number(porcentaje.replace(',', '.'))
    if (!porcentaje.trim() || !Number.isFinite(valor) || valor <= -100 || valor > 10000 || !desdePorcentaje) {
      setMensaje('Indica un ajuste superior a -100 %, hasta 10.000 %, y su fecha de inicio.')
      return
    }
    setGuardando(true)
    setMensaje('')
    const { error } = await supabase.rpc('frutall_guardar_ajuste_cliente', {
      p_cliente_id: clienteId,
      p_porcentaje: valor,
      p_valido_desde: desdePorcentaje,
      p_valido_hasta: hastaPorcentaje || null
    })
    if (error) {
      console.error('No se pudo guardar el ajuste porcentual', error)
      setMensaje('No se pudo guardar. Puede que ya exista otra regla activa con fechas que se solapan.')
    } else {
      setPorcentaje('')
      await cargar()
      setMensaje('Ajuste porcentual guardado.')
    }
    setGuardando(false)
  }

  async function guardarPrecio(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!reglasDisponibles) {
      setMensaje('Las reglas de precios personalizados aún no están preparadas en Supabase.')
      return
    }
    const producto = productos.find(item => item.id === productoId)
    const valor = Number(precio.replace(',', '.'))
    if (!producto || !Number.isFinite(valor) || valor < 0.01 || !desdePrecio) {
      setMensaje('Selecciona un artículo e indica un precio válido y su fecha de inicio.')
      return
    }
    setGuardando(true)
    setMensaje('')
    const { error } = await supabase.rpc('frutall_guardar_precio_cliente', {
      p_cliente_id: clienteId,
      p_producto_id: producto.id,
      p_precio: valor,
      p_unidad: producto.unidad || '',
      p_valido_desde: desdePrecio,
      p_valido_hasta: hastaPrecio || null
    })
    if (error) {
      console.error('No se pudo guardar el precio exacto', error)
      setMensaje('No se pudo guardar. Comprueba que la unidad coincide y que no hay otro precio activo en ese periodo.')
    } else {
      setPrecio('')
      await cargar()
      setMensaje('Precio exacto guardado. Este precio prevalece sobre el porcentaje mientras esté vigente.')
    }
    setGuardando(false)
  }

  async function desactivar(tipo: 'porcentaje' | 'exacto', id: string) {
    setGuardando(true)
    setMensaje('')
    const { error } = await supabase.rpc('frutall_desactivar_regla_precio_cliente', {
      p_tipo: tipo,
      p_regla_id: id
    })
    if (error) {
      console.error('No se pudo desactivar la regla de precio', error)
      setMensaje('No se pudo desactivar la regla.')
    } else {
      await cargar()
      setMensaje('Regla desactivada; su historial se conserva.')
    }
    setGuardando(false)
  }

  return (
    <section className="border-t p-5 space-y-5 bg-amber-50/50">
      <button type="button" aria-expanded={abierto} onClick={() => setAbierto(value => !value)}
        className="flex w-full items-center justify-between text-left font-bold text-lg">
        <span>Precios para este cliente</span>
        <span aria-hidden="true">{abierto ? '−' : '+'}</span>
      </button>
      {abierto && <div className="space-y-5">
      <div>
        <p className="text-sm text-gray-600 mt-1">
          El precio exacto de un artículo tiene prioridad sobre el ajuste porcentual. Los pedidos guardan el precio aplicado.
        </p>
      </div>

      {cargando ? <p className="text-sm text-gray-600">Cargando condiciones…</p> : (
        <>
          <form onSubmit={guardarPorcentaje} className="rounded-2xl bg-white p-4 space-y-3">
            <h4 className="font-semibold">Ajuste general sobre la tarifa</h4>
            <label className="block text-sm">
              Variación (%)
              <input aria-label="Variación porcentual" type="number" step="0.01" min="-99.99" max="10000"
                value={porcentaje} onChange={event => setPorcentaje(event.target.value)} placeholder="Ej.: 5 o -3,5"
                className="mt-1 block w-full rounded-xl border p-3" disabled={guardando} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">Desde
                <input aria-label="Inicio del ajuste porcentual" type="date" required value={desdePorcentaje}
                  onChange={event => setDesdePorcentaje(event.target.value)} className="mt-1 block w-full rounded-xl border p-3" disabled={guardando} />
              </label>
              <label className="text-sm">Hasta (opcional)
                <input aria-label="Fin del ajuste porcentual" type="date" min={desdePorcentaje} value={hastaPorcentaje}
                  onChange={event => setHastaPorcentaje(event.target.value)} className="mt-1 block w-full rounded-xl border p-3" disabled={guardando} />
              </label>
            </div>
            <button type="submit" disabled={guardando || !reglasDisponibles} className="rounded-xl bg-gray-900 px-4 py-2 font-semibold text-white disabled:opacity-50">
              Guardar ajuste porcentual
            </button>
          </form>

          <div className="space-y-2">
            {condiciones.ajustes.map(regla => (
              <div key={regla.id} className="flex items-center justify-between gap-3 rounded-xl bg-white p-3 text-sm">
                <span>{regla.porcentaje > 0 ? '+' : ''}{regla.porcentaje}% · {rango(regla.valido_desde, regla.valido_hasta)} · {regla.activo ? 'Activa' : 'Histórica'}</span>
                {regla.activo && <button type="button" disabled={guardando} onClick={() => void desactivar('porcentaje', regla.id)} className="text-red-700 underline">Desactivar</button>}
              </div>
            ))}
          </div>

          <form onSubmit={guardarPrecio} className="rounded-2xl bg-white p-4 space-y-3">
            <h4 className="font-semibold">Precio exacto por artículo</h4>
            <p className="text-xs text-gray-600">El precio se aplica al artículo vendible y a su unidad de tarifa actual.</p>
            <label className="block text-sm">Artículo
              <select aria-label="Artículo para precio exacto" required value={productoId} onChange={event => setProductoId(event.target.value)}
                className="mt-1 block w-full rounded-xl border p-3" disabled={guardando}>
                <option value="">Selecciona un artículo…</option>
                {productos.filter(item => item.disponible && item.unidad).map(producto => (
                  <option key={producto.id} value={producto.id}>{producto.nombre} · {producto.unidad || 'unidad'}</option>
                ))}
              </select>
            </label>
            {productoId && (() => {
              const seleccionado = productos.find(item => item.id === productoId)
              return seleccionado ? <p className="text-sm text-gray-600">
                Tarifa actual: {dinero(Number(seleccionado.precio))}/{seleccionado.unidad}
              </p> : null
            })()}
            <label className="block text-sm">Precio acordado (€ por {productos.find(item => item.id === productoId)?.unidad || 'unidad'})
              <input aria-label="Precio exacto en euros" type="number" step="0.01" min="0.01" required value={precio}
                onChange={event => setPrecio(event.target.value)} placeholder="Ej.: 3,82" className="mt-1 block w-full rounded-xl border p-3" disabled={guardando} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">Desde
                <input aria-label="Inicio del precio exacto" type="date" required value={desdePrecio}
                  onChange={event => setDesdePrecio(event.target.value)} className="mt-1 block w-full rounded-xl border p-3" disabled={guardando} />
              </label>
              <label className="text-sm">Hasta (opcional)
                <input aria-label="Fin del precio exacto" type="date" min={desdePrecio} value={hastaPrecio}
                  onChange={event => setHastaPrecio(event.target.value)} className="mt-1 block w-full rounded-xl border p-3" disabled={guardando} />
              </label>
            </div>
            <button type="submit" disabled={guardando || !reglasDisponibles || !productos.some(item => item.disponible && item.unidad)} className="rounded-xl bg-green-700 px-4 py-2 font-semibold text-white disabled:opacity-50">
              Guardar precio exacto
            </button>
          </form>

          <div className="space-y-2">
            {condiciones.precios.map(regla => (
              <div key={regla.id} className="flex items-center justify-between gap-3 rounded-xl bg-white p-3 text-sm">
                <span>{regla.producto}: {dinero(Number(regla.precio))}/{regla.unidad} · {rango(regla.valido_desde, regla.valido_hasta)} · {regla.activo ? 'Activo' : 'Histórico'}</span>
                {regla.activo && <button type="button" disabled={guardando} onClick={() => void desactivar('exacto', regla.id)} className="text-red-700 underline">Desactivar</button>}
              </div>
            ))}
          </div>
        </>
      )}
      {mensaje && <p role="status" className="text-sm text-gray-700">{mensaje}</p>}
      </div>}
    </section>
  )
}

'use client'

import { solicitarTexto } from '@/lib/avisosApp'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, MapPin, Package, Printer, RefreshCw, Warehouse } from 'lucide-react'
import BottomNav from '@/components/layout/BottomNav'
import { supabase } from '@/lib/supabaseClient'

type Ubicacion = { codigo?: string; tipo?: string }
type ProductoPicking = {
  clave: string
  pedido_id: string
  producto_id: string
  producto_original_id: string
  nombre: string
  nombre_original: string
  cantidad: number
  ubicacion: string
  tipo: string
  preparado: boolean
  incidencia_id?: string | null
  incidencia_tipo?: string | null
  incidencia_estado?: string | null
  incidencia_motivo?: string | null
  bloqueado?: boolean
}
type Incidencia = {
  id: string; pedido_id: string; cliente_id: string; producto_id: string; producto: string
  tipo: string; cantidad_solicitada: number; cantidad_propuesta: number
  producto_sustituto_id: string | null; producto_sustituto: string | null; motivo: string
  subtotal_original: number; subtotal_propuesto: number; diferencia_estimada: number
  estado: string; creado_en: string; respondido_en: string | null; resolucion: string | null
}
type ProductoSustitucion = { id: string; nombre: string; unidad: string | null; stock: number }

const comparadorNatural = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })

export default function PickingPage() {
  const [productos, setProductos] = useState<ProductoPicking[]>([])
  const [preparados, setPreparados] = useState<Record<string, boolean>>({})
  const [guardando, setGuardando] = useState<Record<string, boolean>>({})
  const [errorPicking, setErrorPicking] = useState('')
  const [cargando, setCargando] = useState(true)
  const [actualizando, setActualizando] = useState(false)
  const [pedidosActivos, setPedidosActivos] = useState(0)
  const [zonaActiva, setZonaActiva] = useState('Todas')
  const [soloPendientes, setSoloPendientes] = useState(false)
  const [incidencias, setIncidencias] = useState<Incidencia[]>([])
  const [incidenciaProducto, setIncidenciaProducto] = useState<ProductoPicking | null>(null)
  const [tipoIncidencia, setTipoIncidencia] = useState('sin_stock')
  const [cantidadPropuesta, setCantidadPropuesta] = useState('')
  const [sustitutoId, setSustitutoId] = useState('')
  const [motivoIncidencia, setMotivoIncidencia] = useState('')
  const [productosSustitucion, setProductosSustitucion] = useState<ProductoSustitucion[]>([])
  const [guardandoIncidencia, setGuardandoIncidencia] = useState(false)

  const cargarPicking = useCallback(async (actualizacionManual = false) => {
    setCargando(!actualizacionManual)
    setActualizando(actualizacionManual)
    setErrorPicking('')

    const { data, error } = await supabase.rpc('frutall_picking_detalle_autorizado')

    if (error || !Array.isArray(data)) {
      console.error('No se pudo cargar el detalle de picking', error)
      setErrorPicking('No se pudieron consultar los pedidos autorizados para preparación.')
      setProductos([])
      setPreparados({})
      setPedidosActivos(0)
      setIncidencias([])
      setCargando(false)
      setActualizando(false)
      return
    }
    const autorizados = data as (ProductoPicking & { tipo?: string })[]
    const { data: incidenciasData, error: errorIncidencias } = await supabase.rpc('frutall_incidencias_preparacion_admin')
    if (errorIncidencias) {
      console.error('No se pudieron cargar las incidencias', errorIncidencias)
      setErrorPicking('No se pudieron cargar las incidencias de preparación. Ejecuta el SQL de incidencias antes de usar este flujo.')
    } else {
      setIncidencias(Array.isArray(incidenciasData) ? incidenciasData as Incidencia[] : [])
    }
    setPedidosActivos(new Set(autorizados.map(producto => producto.pedido_id)).size)
    const ubicaciones = new Map<string, Ubicacion>()
    if (autorizados.length > 0) {
      const productoIds = [...new Set(autorizados.map(producto => producto.producto_id))]
      const { data: filas, error: errorUbicaciones } = await supabase
        .from('productos')
        .select('id, ubicaciones ( codigo, tipo )')
        .in('id', productoIds)
      if (errorUbicaciones) {
        console.error('No se pudieron leer las ubicaciones de picking', errorUbicaciones)
        setErrorPicking('No se pudieron leer las zonas y ubicaciones. La lista se muestra igualmente, pero comprueba las ubicaciones antes de iniciar el recorrido.')
      }
      for (const fila of (filas ?? []) as unknown as { id: string; ubicaciones: Ubicacion | Ubicacion[] | null }[]) {
        const ubicacion = Array.isArray(fila.ubicaciones) ? fila.ubicaciones[0] : fila.ubicaciones
        if (ubicacion) ubicaciones.set(fila.id, ubicacion)
      }
    }

    const filasPicking = autorizados.map(producto => {
      const ubicacion = ubicaciones.get(producto.producto_id)
      const codigo = ubicacion?.codigo?.trim() || 'SIN UBICACIÓN'
      return {
        clave: `${producto.pedido_id}::${producto.producto_id}`,
        pedido_id: producto.pedido_id,
        producto_id: producto.producto_id,
        producto_original_id: producto.producto_original_id || producto.producto_id,
        nombre: producto.nombre,
        nombre_original: producto.nombre_original || producto.nombre,
        cantidad: Number(producto.cantidad),
        ubicacion: codigo,
        tipo: ubicacion?.tipo?.trim() || 'Sin zona',
        preparado: Boolean(producto.preparado),
        incidencia_id: producto.incidencia_id,
        incidencia_tipo: producto.incidencia_tipo,
        incidencia_estado: producto.incidencia_estado,
        incidencia_motivo: producto.incidencia_motivo,
        bloqueado: producto.bloqueado
      }
    }).sort((a, b) => {
      const zona = comparadorNatural.compare(a.tipo, b.tipo)
      if (zona !== 0) return zona
      const pasillo = comparadorNatural.compare(a.ubicacion, b.ubicacion)
      return pasillo || comparadorNatural.compare(a.nombre, b.nombre)
    })

    setProductos(filasPicking)
    setPreparados(Object.fromEntries(filasPicking.map(producto => [producto.clave, producto.preparado])))
    setCargando(false)
    setActualizando(false)
  }, [])

  useEffect(() => { void cargarPicking() }, [cargarPicking])

  useEffect(() => {
    const intervalo = window.setInterval(() => void cargarPicking(true), 20_000)
    return () => window.clearInterval(intervalo)
  }, [cargarPicking])

  const zonas = useMemo(() => ['Todas', ...new Set(productos.map(producto => producto.tipo))], [productos])
  const productosFiltrados = productos.filter(producto =>
    (zonaActiva === 'Todas' || producto.tipo === zonaActiva)
    && (!soloPendientes || !preparados[producto.clave])
  )
  const gruposZona = useMemo(() => {
    const grupos = new Map<string, Map<string, ProductoPicking[]>>()
    for (const producto of productosFiltrados) {
      if (!grupos.has(producto.tipo)) grupos.set(producto.tipo, new Map())
      const ubicaciones = grupos.get(producto.tipo)!
      if (!ubicaciones.has(producto.ubicacion)) ubicaciones.set(producto.ubicacion, [])
      ubicaciones.get(producto.ubicacion)!.push(producto)
    }
    return [...grupos.entries()].map(([tipo, ubicaciones]) => ({
      tipo,
      ubicaciones: [...ubicaciones.entries()]
    }))
  }, [productosFiltrados])

  const totalPreparados = productos.filter(producto => preparados[producto.clave]).length
  const productosSinUbicacion = useMemo(
    () => [...new Map(productos
      .filter(producto => producto.ubicacion === 'SIN UBICACIÓN' || producto.tipo === 'Sin zona')
      .map(producto => [producto.producto_id, producto])).values()],
    [productos]
  )
  const progreso = productos.length ? Math.round(totalPreparados / productos.length * 100) : 0
  const resumenPedidos = useMemo(() => {
    const resumen = new Map<string, { pedido_id: string; referencias: number; preparadas: number }>()
    for (const producto of productos) {
      const actual = resumen.get(producto.pedido_id) ?? { pedido_id: producto.pedido_id, referencias: 0, preparadas: 0 }
      actual.referencias += 1
      if (preparados[producto.clave]) actual.preparadas += 1
      resumen.set(producto.pedido_id, actual)
    }
    return [...resumen.values()].sort((a, b) => a.pedido_id.localeCompare(b.pedido_id))
  }, [productos, preparados])

  async function alternarPreparado(producto: ProductoPicking) {
    if (producto.bloqueado) {
      setErrorPicking('Esta referencia está bloqueada hasta que el cliente responda a la incidencia.')
      return
    }
    const siguiente = !preparados[producto.clave]
    setGuardando(actual => ({ ...actual, [producto.clave]: true }))
    setErrorPicking('')
    const { error } = await supabase.rpc('frutall_guardar_picking_item', {
      p_pedido_id: producto.pedido_id,
      p_producto_id: producto.producto_id,
      p_preparado: siguiente
    })
    setGuardando(actual => ({ ...actual, [producto.clave]: false }))
    if (error) {
      console.error('No se pudo guardar el avance de picking', error)
      setErrorPicking('No se pudo guardar la confirmación. Comprueba la conexión e inténtalo de nuevo.')
      return
    }
    setPreparados(actual => ({ ...actual, [producto.clave]: siguiente }))
    setProductos(actual => actual.map(fila => fila.clave === producto.clave ? { ...fila, preparado: siguiente } : fila))
  }

  async function abrirIncidencia(producto: ProductoPicking) {
    setIncidenciaProducto(producto)
    setTipoIncidencia('sin_stock')
    setCantidadPropuesta('')
    setSustitutoId('')
    setMotivoIncidencia('')
    if (productosSustitucion.length === 0) {
      const { data, error } = await supabase.from('productos')
        .select('id, nombre, unidad, stock').eq('disponible', true)
        .eq('visible_catalogo', true).gt('stock', 0).order('nombre')
      if (error) {
        setErrorPicking('No se pudo cargar el catálogo para proponer una sustitución.')
        return
      }
      setProductosSustitucion((data || []) as ProductoSustitucion[])
    }
  }

  async function guardarIncidencia(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!incidenciaProducto || guardandoIncidencia) return
    setGuardandoIncidencia(true)
    setErrorPicking('')
    const { error } = await supabase.rpc('frutall_reportar_incidencia_preparacion', {
      p_pedido_id: incidenciaProducto.pedido_id,
      p_producto_id: incidenciaProducto.producto_original_id,
      p_tipo: tipoIncidencia,
      p_cantidad_propuesta: tipoIncidencia === 'sin_stock' ? 0 : Number(cantidadPropuesta),
      p_producto_sustituto_id: tipoIncidencia === 'sustitucion' ? sustitutoId || null : null,
      p_motivo: motivoIncidencia.trim()
    })
    setGuardandoIncidencia(false)
    if (error) {
      setErrorPicking(error.message.includes('incidencia_abierta')
        ? 'Ya hay una incidencia activa para esta línea.'
        : `No se pudo registrar la incidencia: ${error.message}`)
      return
    }
    setIncidenciaProducto(null)
    await cargarPicking(true)
  }

  async function cerrarIncidencia(incidencia: Incidencia) {
    const resolucion = await solicitarTexto('Describe la resolución aplicada (por ejemplo, sustituto preparado y ajuste pendiente de facturación):')
    if (!resolucion?.trim()) return
    const { error } = await supabase.rpc('frutall_cerrar_incidencia_preparacion', {
      p_incidencia_id: incidencia.id,
      p_resolucion: resolucion.trim()
    })
    if (error) {
      setErrorPicking(`No se pudo cerrar la incidencia: ${error.message}`)
      return
    }
    await cargarPicking(true)
  }

  return <>
    <main className="min-h-screen bg-slate-50 px-4 py-6 pb-32 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-emerald-800">Hortofrut360 · Operaciones</p>
            <h1 className="mt-1 text-3xl font-black sm:text-4xl">Picking por zonas</h1>
            <p className="mt-2 text-slate-600">Recorre primero cada zona y sigue las ubicaciones en orden natural.</p>
          </div>
          <div className="print-hidden flex gap-2">
            <Link href="/almacen" className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold">Panel de almacén</Link>
            <button type="button" onClick={() => window.print()} disabled={cargando || productos.length === 0} className="inline-flex items-center gap-2 rounded-xl border border-emerald-700 bg-white px-4 py-2 text-sm font-bold text-emerald-800 disabled:opacity-50"><Printer size={16} /> Imprimir lista</button>
            <button type="button" onClick={() => void cargarPicking(true)} disabled={actualizando} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"><RefreshCw size={16} className={actualizando ? 'animate-spin' : ''} /> Actualizar</button>
          </div>
        </header>

        {errorPicking && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{errorPicking}</p>}
        {!cargando && !errorPicking && productosSinUbicacion.length > 0 && <section role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
          <h2 className="font-black">Hay productos sin ubicación configurada</h2>
          <p className="mt-1 text-sm">{productosSinUbicacion.length} producto(s) de esta preparación no tienen zona/cámara o código de ubicación. Aparecen al final del recorrido y conviene asignarles ubicación antes de empezar.</p>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
            {productosSinUbicacion.slice(0, 6).map(producto => <li key={producto.producto_id}>{producto.nombre}</li>)}
            {productosSinUbicacion.length > 6 && <li>y {productosSinUbicacion.length - 6} más</li>}
          </ul>
        </section>}

        <section aria-label="Resumen del picking" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Pedidos en preparación', pedidosActivos.toLocaleString('es-ES'), <Warehouse key="warehouse" size={19} />],
            ['Referencias', productos.length.toLocaleString('es-ES'), <Package key="package" size={19} />],
            ['Referencias recogidas', `${totalPreparados.toLocaleString('es-ES')} / ${productos.length.toLocaleString('es-ES')}`, <CheckCircle2 key="check" size={19} />],
            ['Avance del recorrido', `${progreso}%`, <MapPin key="map" size={19} />]
          ].map(([label, valor, icono]) => <article key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center gap-2 text-emerald-800">{icono}<span className="text-sm text-slate-500">{label}</span></div><p className="mt-2 text-2xl font-black">{cargando ? '…' : valor}</p></article>)}
        </section>

        <section className="print-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por zona">
              {zonas.map(zona => <button key={zona} type="button" aria-pressed={zonaActiva === zona} onClick={() => setZonaActiva(zona)} className={`rounded-full px-3 py-2 text-sm font-bold ${zonaActiva === zona ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>{zona}</button>)}
            </div>
            <label className="inline-flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={soloPendientes} onChange={event => setSoloPendientes(event.currentTarget.checked)} className="h-4 w-4 accent-emerald-700" /> Mostrar solo pendientes</label>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${progreso}%` }} /></div>
          <p className="mt-2 text-xs text-slate-500">{totalPreparados} de {productos.length} referencias confirmadas</p>
        </section>

        {cargando ? <div className="rounded-2xl bg-white p-12 text-center text-slate-500">Preparando la ruta de recogida…</div>
          : productos.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center"><Package size={36} className="mx-auto text-slate-300" /><h2 className="mt-3 text-xl font-black">No hay productos pendientes de preparación</h2><p className="mt-1 text-slate-500">Los artículos de los pedidos autorizados aparecerán agrupados por zona y ubicación.</p></div>
            : gruposZona.length === 0 ? <div className="rounded-2xl bg-white p-8 text-center text-slate-500">No quedan referencias pendientes en este filtro.</div>
              : <div className="space-y-5">
                {gruposZona.map(grupo => {
                  const productosZona = grupo.ubicaciones.flatMap(([, filas]) => filas)
                  const referenciasZona = productosZona.length
                  const preparadasZona = productosZona.filter(producto => preparados[producto.clave]).length
                  return <section key={grupo.tipo} className="print-zone overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <header className="flex flex-wrap items-center justify-between gap-2 border-b bg-emerald-50/70 px-4 py-3 sm:px-5"><div><h2 className="text-lg font-black">{grupo.tipo}</h2><p className="text-xs text-slate-600">{referenciasZona} referencias</p></div><span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-emerald-800">{preparadasZona}/{referenciasZona} listas</span></header>
                    <div className="divide-y divide-slate-100">{grupo.ubicaciones.map(([ubicacion, filas]) => <div key={ubicacion} className="p-4 sm:px-5"><div className="mb-3 flex items-center gap-2 text-xs font-black uppercase tracking-wide text-slate-500"><MapPin size={15} className="text-emerald-700" /> Ubicación {ubicacion}</div><div className="grid gap-2 md:grid-cols-2">{filas.map(producto => <article key={producto.clave} className={`print-card rounded-xl border p-3 ${preparados[producto.clave] ? 'border-emerald-200 bg-emerald-50/70' : 'border-slate-200'}`}><label className="flex cursor-pointer items-center justify-between gap-3"><span className="flex min-w-0 items-start gap-3"><input type="checkbox" checked={Boolean(preparados[producto.clave])} disabled={Boolean(guardando[producto.clave]) || Boolean(producto.bloqueado)} onChange={() => void alternarPreparado(producto)} className="mt-1 h-5 w-5 shrink-0 accent-emerald-700 disabled:opacity-50" /><span className="min-w-0"><span className={`block break-words font-bold ${preparados[producto.clave] ? 'text-emerald-900 line-through opacity-60' : ''}`}>{producto.nombre}</span>{producto.nombre_original !== producto.nombre && <span className="block text-xs text-slate-500">Sustituye a {producto.nombre_original}</span>}<span className="mt-1 block text-xs text-slate-500">Pedido {producto.pedido_id.slice(0, 8)} · Ref. {producto.producto_id.slice(0, 8)}</span></span></span><span className="shrink-0 rounded-xl bg-emerald-700 px-3 py-2 text-lg font-black text-white">×{producto.cantidad}</span></label>{producto.incidencia_estado && <p className={`mt-2 text-xs font-semibold ${producto.bloqueado ? 'text-amber-900' : 'text-emerald-800'}`}>{producto.bloqueado ? 'Bloqueado: espera respuesta del cliente o resolución de la incidencia.' : `Propuesta aceptada · ${producto.incidencia_motivo || 'preparación ajustada'}`}</p>}{(!producto.incidencia_id || producto.incidencia_estado === 'resuelta') && !preparados[producto.clave] && <button type="button" onClick={() => void abrirIncidencia(producto)} className="print-hidden mt-2 rounded-lg border border-amber-400 px-3 py-1.5 text-xs font-bold text-amber-900">Registrar incidencia</button>}</article>)}</div></div>)}</div>
                  </section>
                })}
              </div>}

        {resumenPedidos.length > 0 && <section className="print-zone rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-label="Resumen de preparación por pedido">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div><h2 className="text-xl font-black">Control por pedido</h2><p className="mt-1 text-sm text-slate-600">Comprueba que todas las referencias estén recogidas antes de gestionar el envío.</p></div>
            <Link href="/almacen" className="print-hidden rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold">Abrir panel de almacén</Link>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {resumenPedidos.map(pedido => {
              const completo = pedido.preparadas === pedido.referencias
              const avancePedido = pedido.referencias ? Math.round(pedido.preparadas / pedido.referencias * 100) : 0
              return <article key={pedido.pedido_id} className="print-card rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2"><h3 className="font-bold">Pedido {pedido.pedido_id.slice(0, 8)}</h3><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${completo ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>{completo ? 'Listo para revisar' : 'En preparación'}</span></div>
                <p className="mt-2 text-sm text-slate-600">{pedido.preparadas} de {pedido.referencias} referencias recogidas</p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${completo ? 'bg-emerald-600' : 'bg-amber-500'}`} style={{ width: `${avancePedido}%` }} /></div>
              </article>
            })}
          </div>
        </section>}

        {incidencias.length > 0 && <section className="print-hidden rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-sm sm:p-5">
          <h2 className="text-xl font-black text-amber-950">Incidencias y respuestas de clientes</h2>
          <p className="mt-1 text-sm text-amber-900">La diferencia estimada se registra como referencia; este flujo no modifica el pedido ni cobra o devuelve importes automáticamente.</p>
          <div className="mt-4 space-y-3">{incidencias.map(incidencia => <article key={incidencia.id} className="rounded-xl border border-amber-200 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-black">{incidencia.producto} · pedido {incidencia.pedido_id.slice(0, 8)}</p><p className="mt-1 text-sm text-slate-600">{incidencia.tipo === 'sin_stock' ? 'Falta de stock' : incidencia.tipo === 'cantidad_distinta' ? 'Cantidad/peso distinto' : `Sustitución: ${incidencia.producto_sustituto || 'artículo propuesto'}`}</p><p className="mt-1 text-sm">{incidencia.motivo}</p></div><span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold">{incidencia.estado.replace('_', ' ')}</span></div>
            <p className="mt-2 text-sm">Solicitado {incidencia.cantidad_solicitada} · propuesta {incidencia.cantidad_propuesta} · diferencia estimada {Number(incidencia.diferencia_estimada).toFixed(2)} €</p>
            {incidencia.resolucion && <p className="mt-2 text-sm text-slate-600">Resolución: {incidencia.resolucion}</p>}
            {['aceptada','rechazada'].includes(incidencia.estado) && <button type="button" onClick={() => void cerrarIncidencia(incidencia)} className="mt-3 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white">Registrar resolución y cerrar</button>}
          </article>)}</div>
        </section>}

        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">El avance de recogida se guarda por producto y pedido para compartirlo entre operarios. No cambia el stock ni el estado del pedido; los pedidos completos quedan señalados para revisión en el Panel de almacén.</p>
      </div>
    </main>
    {incidenciaProducto && <div className="print-hidden fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4" role="presentation">
      <form onSubmit={event => void guardarIncidencia(event)} className="w-full max-w-lg space-y-4 rounded-3xl bg-white p-5 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="incidencia-titulo">
        <div><h2 id="incidencia-titulo" className="text-xl font-black">Registrar incidencia</h2><p className="mt-1 text-sm text-slate-600">{incidenciaProducto.nombre_original} · pedido {incidenciaProducto.pedido_id.slice(0, 8)} · solicitado {incidenciaProducto.cantidad}</p></div>
        <label className="block text-sm font-bold">Tipo<select value={tipoIncidencia} onChange={event => setTipoIncidencia(event.currentTarget.value)} className="mt-1 w-full rounded-xl border p-3"><option value="sin_stock">No hay stock · proponer retirar la línea</option><option value="cantidad_distinta">Peso/cantidad real diferente</option><option value="sustitucion">Proponer sustitución</option></select></label>
        {tipoIncidencia !== 'sin_stock' && <label className="block text-sm font-bold">Cantidad propuesta<input required type="number" min="0.001" step="0.001" value={cantidadPropuesta} onChange={event => setCantidadPropuesta(event.currentTarget.value)} className="mt-1 w-full rounded-xl border p-3" /></label>}
        {tipoIncidencia === 'sustitucion' && <label className="block text-sm font-bold">Producto sustituto<select required value={sustitutoId} onChange={event => setSustitutoId(event.currentTarget.value)} className="mt-1 w-full rounded-xl border p-3"><option value="">Selecciona producto…</option>{productosSustitucion.filter(producto => producto.id !== incidenciaProducto.producto_original_id).map(producto => <option key={producto.id} value={producto.id}>{producto.nombre} · {producto.unidad || 'sin unidad'} · stock {producto.stock}</option>)}</select><span className="mt-1 block text-xs font-normal text-slate-500">Debe tener unidad compatible, precio y stock suficiente.</span></label>}
        <label className="block text-sm font-bold">Motivo<textarea required minLength={3} maxLength={500} value={motivoIncidencia} onChange={event => setMotivoIncidencia(event.currentTarget.value)} placeholder="Explica qué ha ocurrido y qué se propone" className="mt-1 min-h-20 w-full rounded-xl border p-3 font-normal" /></label>
        <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-950">El cliente debe responder antes de seguir preparando esta línea. El importe estimado no cambia el total ni ejecuta cargos o devoluciones.</p>
        <div className="flex justify-end gap-2"><button type="button" onClick={() => setIncidenciaProducto(null)} className="rounded-xl border px-4 py-2 font-bold">Cancelar</button><button type="submit" disabled={guardandoIncidencia} className="rounded-xl bg-emerald-700 px-4 py-2 font-bold text-white disabled:opacity-50">{guardandoIncidencia ? 'Enviando…' : 'Enviar propuesta'}</button></div>
      </form>
    </div>}
    <style>{`@media print { body { background: white !important; } main { min-height: 0 !important; padding: 0 !important; } .print-hidden { display: none !important; } .print-zone { break-inside: auto; page-break-inside: auto; box-shadow: none !important; border-color: #9ca3af !important; } .print-card { break-inside: avoid; page-break-inside: avoid; box-shadow: none !important; } .print-zone + .print-zone { break-before: page; page-break-before: always; } }`}</style>
    <div className="print-hidden"><BottomNav /></div>
  </>
}

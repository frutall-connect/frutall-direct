'use client'

import { avisar as alert, confirmar } from '@/lib/avisosApp'

import { useEffect, useState } from 'react'

import Link from 'next/link'
import MobileLayout from '@/components/layout/MobileLayout'

import BottomNav from '@/components/layout/BottomNav'

import { supabase } from '@/lib/supabaseClient'
import { useCartStore } from '@/store/cartStore'

import {
  generarAlbaran
} from '@/lib/generarAlbaran'

export default function PedidosPage() {

  type CambioEstado = {
    estado_anterior: string | null
    estado_nuevo: string | null
    responsable_id: string | null
    responsable: string | null
    creado_en: string
  }
  type IncidenciaPreparacion = {
    id: string; pedido_id: string; producto_id: string; producto: string; tipo: string
    cantidad_solicitada: number; cantidad_propuesta: number; producto_sustituto: string | null
    motivo: string; subtotal_original: number; subtotal_propuesto: number
    diferencia_estimada: number; estado: string; creado_en: string; resolucion: string | null
  }

  const [pedidos, setPedidos] =
    useState<any[]>([])
  const [esCliente, setEsCliente] = useState(false)
  const [pedidoRepitiendo, setPedidoRepitiendo] = useState<string | null>(null)
  const [resultadoRepeticion, setResultadoRepeticion] = useState<{ pedidoId: string; texto: string } | null>(null)
  const [seguimientoAbierto, setSeguimientoAbierto] = useState<string | null>(null)
  const [historialEstados, setHistorialEstados] = useState<Record<string, CambioEstado[]>>({})
  const [cargandoHistorial, setCargandoHistorial] = useState<string | null>(null)
  const [errorHistorial, setErrorHistorial] = useState<Record<string, string>>({})
  const [incidencias, setIncidencias] = useState<IncidenciaPreparacion[]>([])
  const [respondiendoIncidencia, setRespondiendoIncidencia] = useState<string | null>(null)
  const addItem = useCartStore(state => state.addItem)

  useEffect(() => {

    cargarPedidos()

    cargarIncidencias()

    escucharCambios()

    const intervalo = window.setInterval(() => void cargarIncidencias(), 20000)
    return () => window.clearInterval(intervalo)

  }, [])

  async function cargarPedidos() {

    const { data: authData } =
      await supabase.auth.getUser()

    const usuario = authData.user

    if (!usuario) return

    // ===== PERFIL =====

    const { data: perfil } =
      await supabase

        .from('perfiles')

        .select('rol')

        .eq('id', usuario.id)

        .single()

    setEsCliente(perfil?.rol === 'cliente')

    // ===== QUERY =====

    let query =
      supabase

        .from('pedidos')

        .select(`
          *,
          lineas_pedido (*)
        `)

        .order('created_at', {
          ascending: false
        })

    // ===== CLIENTE =====

    // Supabase permite que admin y superadmin consulten todos los pedidos.
    // Mantén este filtro alineado con frutall_admin_select_pedidos.
    if (!['admin', 'superadmin'].includes(perfil?.rol)) {

      query = query.eq(
        'usuario_id',
        usuario.id
      )

    }

    const {
      data,
      error
    } = await query

    if (!error && data) {

      setPedidos(data)

    }

    if (perfil?.rol !== 'cliente') setIncidencias([])

  }

  async function cargarIncidencias() {
    const { data, error } = await supabase.rpc('frutall_mis_incidencias_preparacion')
    if (!error && Array.isArray(data)) setIncidencias(data as IncidenciaPreparacion[])
  }

  async function responderIncidencia(incidenciaId: string, aceptar: boolean) {
    if (respondiendoIncidencia) return
    const confirmacion = aceptar
      ? '¿Aceptas esta propuesta para que el almacén continúe la preparación? El importe final deberá confirmarse por separado.'
      : '¿Rechazas esta propuesta? El almacén tendrá que contactar contigo o presentar otra opción.'
    if (!await confirmar(confirmacion)) return
    setRespondiendoIncidencia(incidenciaId)
    const { error } = await supabase.rpc('frutall_responder_incidencia_preparacion', {
      p_incidencia_id: incidenciaId,
      p_aceptar: aceptar
    })
    setRespondiendoIncidencia(null)
    if (error) {
      alert(`No se pudo guardar tu respuesta: ${error.message}`)
      return
    }
    await cargarIncidencias()
  }

  async function repetirPedido(pedido: any) {
    if (!esCliente || pedidoRepitiendo) return
    const lineasPedido = Array.isArray(pedido.lineas_pedido) ? pedido.lineas_pedido : []
    const cantidades = new Map<string, number>()
    for (const linea of lineasPedido) {
      const productoId = typeof linea.producto_id === 'string' ? linea.producto_id : ''
      const cantidad = Number(linea.cantidad)
      if (!productoId || !Number.isSafeInteger(cantidad) || cantidad < 1) continue
      cantidades.set(productoId, (cantidades.get(productoId) || 0) + cantidad)
    }
    if (cantidades.size === 0) {
      setResultadoRepeticion({ pedidoId: String(pedido.id), texto: 'Este pedido no tiene artículos que se puedan volver a cargar.' })
      return
    }

    setPedidoRepitiendo(String(pedido.id))
    setResultadoRepeticion(null)
    try {
      const ids = [...cantidades.keys()]
      const [{ data: productos, error: errorProductos }, { data: precios, error: errorPrecios }] = await Promise.all([
        supabase.from('productos').select('*').in('id', ids),
        supabase.rpc('frutall_mis_precios')
      ])
      if (errorProductos || errorPrecios || !Array.isArray(productos) || !Array.isArray(precios)) {
        setResultadoRepeticion({ pedidoId: String(pedido.id), texto: 'No se pudieron comprobar los precios y el stock actuales. Inténtalo de nuevo.' })
        return
      }

      const productosPorId = new Map<string, any>(productos.map(producto => [producto.id, producto]))
      const preciosPorId = new Map<string, number>()
      for (const fila of precios as { producto_id?: unknown; precio?: unknown }[]) {
        const precio = Number(fila.precio)
        if (typeof fila.producto_id === 'string' && Number.isFinite(precio) && precio > 0) {
          preciosPorId.set(fila.producto_id, precio)
        }
      }

      let añadidos = 0
      const omitidos: string[] = []
      for (const [id, cantidad] of cantidades) {
        const producto = productosPorId.get(id)
        const precio = preciosPorId.get(id)
        const stock = Number(producto?.stock)
        const cantidadEnCarrito = useCartStore.getState().items
          .filter(item => item.id === id)
          .reduce((total, item) => total + item.cantidad, 0)
        if (!producto || producto.disponible !== true || precio === undefined
          || !Number.isFinite(stock) || stock < 1
          || cantidadEnCarrito + cantidad > Math.floor(stock)) {
          omitidos.push(producto?.nombre || id)
          continue
        }
        const cantidadAntes = cantidadEnCarrito
        addItem({ ...producto, precio, cantidad })
        const cantidadDespués = useCartStore.getState().items
          .filter(item => item.id === id)
          .reduce((total, item) => total + item.cantidad, 0)
        if (cantidadDespués === cantidadAntes + cantidad) añadidos += 1
        else omitidos.push(producto.nombre)
      }

      if (añadidos === 0) {
        setResultadoRepeticion({ pedidoId: String(pedido.id), texto: 'No se añadió ningún artículo: revisa el stock y los precios actuales.' })
      } else if (omitidos.length > 0) {
        setResultadoRepeticion({ pedidoId: String(pedido.id), texto: `Se añadieron ${añadidos} artículos al carrito. No disponibles o sin stock suficiente: ${omitidos.join(', ')}.` })
      } else {
        setResultadoRepeticion({ pedidoId: String(pedido.id), texto: `Se añadieron ${añadidos} artículos al carrito con los precios actuales.` })
      }
    } catch (error) {
      console.error('No se pudo repetir el pedido', error)
      setResultadoRepeticion({ pedidoId: String(pedido.id), texto: 'No se pudo volver a cargar el pedido. Inténtalo de nuevo.' })
    } finally {
      setPedidoRepitiendo(null)
    }
  }

  async function verSeguimiento(pedidoId: string) {
    if (seguimientoAbierto === pedidoId) {
      setSeguimientoAbierto(null)
      return
    }
    setSeguimientoAbierto(pedidoId)
    if (historialEstados[pedidoId] || cargandoHistorial === pedidoId) return
    setCargandoHistorial(pedidoId)
    setErrorHistorial(actual => ({ ...actual, [pedidoId]: '' }))
    const { data, error } = await supabase.rpc('frutall_historial_pedido', { p_pedido_id: pedidoId })
    if (error || !Array.isArray(data)) {
      console.error('No se pudo consultar el historial del pedido', error)
      setErrorHistorial(actual => ({ ...actual, [pedidoId]: 'No se pudo cargar el seguimiento del pedido.' }))
    } else {
      setHistorialEstados(actual => ({ ...actual, [pedidoId]: data as CambioEstado[] }))
    }
    setCargandoHistorial(null)
  }

  function etiquetaEstado(estado: string | null | undefined) {
    const etiquetas: Record<string, string> = {
      pendiente: 'Pedido recibido',
      preparando: 'En preparación',
      enviado: 'En reparto',
      entregado: 'Entregado',
      cancelado: 'Cancelado'
    }
    return estado ? etiquetas[estado] || estado : 'Estado actualizado'
  }

  function escucharCambios() {

    const channel = supabase

      .channel('pedidos-channel')

      .on(

        'postgres_changes',

        {
          event: '*',
          schema: 'public',
          table: 'pedidos'
        },

        () => {

          cargarPedidos()

        }

      )

      .subscribe()

    return () => {

      supabase.removeChannel(channel)

    }

  }

  function colorEstado(
    estado: string
  ) {

    switch (estado) {

      case 'pendiente':
        return 'bg-yellow-100 text-yellow-800'

      case 'preparando':
        return 'bg-blue-100 text-blue-800'

      case 'enviado':
        return 'bg-purple-100 text-purple-800'

      case 'entregado':
        return 'bg-green-100 text-green-800'

      default:
        return 'bg-gray-100 text-gray-800'

    }

  }

  function iconoEstado(
    estado: string
  ) {

    switch (estado) {

      case 'pendiente':
        return '🟡'

      case 'preparando':
        return '🔵'

      case 'enviado':
        return '🟣'

      case 'entregado':
        return '🟢'

      default:
        return '⚪'

    }

  }

  return (

    <MobileLayout>

      <div className="min-h-screen bg-white pb-32">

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

          <h1
            className="
              text-3xl
              font-black
              text-black
            "
          >
            Mis Pedidos
          </h1>

          <p
            className="
              text-sm
              text-gray-500
              mt-1
            "
          >
            Seguimiento en tiempo real
          </p>

        </div>

        {/* PEDIDOS */}

        <div className="p-4 space-y-5">

          {pedidos.length === 0 && (

            <div
              className="
                bg-white
                rounded-3xl
                shadow-lg
                p-8
                text-center
              "
            >

              <p
                className="
                  text-lg
                  text-gray-500
                "
              >
                No tienes pedidos todavía
              </p>

            </div>

          )}

          {pedidos.map((pedido) => (

            <div
              key={pedido.id}
              className="
                bg-white
                rounded-3xl
                shadow-lg
                overflow-hidden
              "
            >

              <div className="p-5">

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
                        text-2xl
                        font-black
                      "
                    >
                      Pedido #{pedido.id}
                    </h2>

                    <p
                      className="
                        text-sm
                        text-gray-500
                        mt-1
                      "
                    >
                      {new Date(
                        pedido.created_at
                      ).toLocaleString()}
                    </p>

                  </div>

                  <div
                    className={`
                      px-4
                      py-2
                      rounded-full
                      text-sm
                      font-bold
                      ${colorEstado(
                        pedido.estado
                      )}
                    `}
                  >

                    {iconoEstado(
                      pedido.estado
                    )}

                    {' '}

                    {pedido.estado}

                  </div>

                </div>

              </div>

              {/* PRODUCTOS */}

              <div
                className="
                  bg-[#f9f8f4]
                  px-5
                  py-4
                  border-t
                "
              >

                <div className="space-y-3">

                  {pedido.lineas_pedido?.map(
                    (
                      linea: any,
                      index: number
                    ) => (

                      <div
                        key={index}
                        className="
                          flex
                          justify-between
                          items-center
                        "
                      >

                        <div>

                          <p className="font-bold">
                            {
                              linea.nombre_producto
                            }
                          </p>

                          <p
                            className="
                              text-sm
                              text-gray-500
                            "
                          >
                            Cantidad:
                            {' '}
                            {linea.cantidad}
                          </p>

                        </div>

                        <p
                          className="
                            font-black
                            text-green-700
                          "
                        >
                          {
                            linea.subtotal
                              ?.toFixed(2)
                          } €
                        </p>

                      </div>

                    )
                  )}

                </div>

                {/* TOTAL */}

                <div
                  className="
                    flex
                    justify-between
                    items-center
                    mt-5
                    pt-4
                    border-t
                  "
                >

                  <span
                    className="
                      text-lg
                      font-bold
                    "
                  >
                    Total
                  </span>

                  <span
                    className="
                      text-2xl
                      font-black
                      text-green-700
                    "
                  >
                    {
                      pedido.total
                        ?.toFixed(2)
                    } €
                  </span>

                </div>

                {/* PDF */}

                {esCliente && incidencias.filter(incidencia => incidencia.pedido_id === String(pedido.id)).map(incidencia => (
                  <article key={incidencia.id} className={`mt-4 rounded-2xl border p-4 ${incidencia.estado === 'pendiente_cliente' ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white'}`}>
                    <p className="font-black">{incidencia.estado === 'pendiente_cliente' ? 'El almacén necesita tu respuesta' : `Incidencia ${incidencia.estado.replace('_', ' ')}`}</p>
                    <p className="mt-1 text-sm font-bold">{incidencia.tipo === 'sin_stock' ? `Sin stock: ${incidencia.producto}` : incidencia.tipo === 'cantidad_distinta' ? `Cantidad real de ${incidencia.producto}` : `Sustitución de ${incidencia.producto}`}</p>
                    <p className="mt-1 text-sm text-slate-700">{incidencia.motivo}</p>
                    {incidencia.producto_sustituto && <p className="mt-1 text-sm">Artículo propuesto: <strong>{incidencia.producto_sustituto}</strong></p>}
                    <p className="mt-1 text-sm">Solicitado: {incidencia.cantidad_solicitada} · Propuesto: {incidencia.cantidad_propuesta}</p>
                    <p className="mt-1 text-sm font-bold">Total estimado de esta línea: {Number(incidencia.subtotal_original).toFixed(2)} € → {Number(incidencia.subtotal_propuesto).toFixed(2)} € ({Number(incidencia.diferencia_estimada) > 0 ? '+' : ''}{Number(incidencia.diferencia_estimada).toFixed(2)} €)</p>
                    <p className="mt-2 text-xs text-slate-600">Tu respuesta autoriza la decisión de preparación, pero no cambia el total cobrado ni ejecuta cargos o devoluciones. El ajuste final debe confirmarse por separado.</p>
                    {incidencia.estado === 'pendiente_cliente' ? <div className="mt-3 grid grid-cols-2 gap-2">
                      <button type="button" disabled={respondiendoIncidencia === incidencia.id} onClick={() => void responderIncidencia(incidencia.id, false)} className="rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-800 disabled:opacity-50">Rechazar propuesta</button>
                      <button type="button" disabled={respondiendoIncidencia === incidencia.id} onClick={() => void responderIncidencia(incidencia.id, true)} className="rounded-xl bg-emerald-700 px-3 py-2 font-bold text-white disabled:opacity-50">{respondiendoIncidencia === incidencia.id ? 'Guardando…' : 'Aceptar propuesta'}</button>
                    </div> : incidencia.resolucion && <p className="mt-2 text-sm text-slate-600">Resolución del almacén: {incidencia.resolucion}</p>}
                  </article>
                ))}

                <button

                  onClick={() =>
                    generarAlbaran(
                      pedido
                    )
                  }

                  className="
                    w-full
                    mt-5
                    bg-black
                    text-white
                    rounded-2xl
                    py-3
                    font-bold
                  "
                >

                  Descargar albarán

                </button>

                {esCliente && (
                  <>
                    <button
                      type="button"
                      aria-expanded={seguimientoAbierto === String(pedido.id)}
                      onClick={() => void verSeguimiento(String(pedido.id))}
                      className="w-full mt-3 rounded-2xl border border-gray-300 py-3 font-bold text-gray-800"
                    >
                      {seguimientoAbierto === String(pedido.id)
                        ? 'Ocultar seguimiento'
                        : 'Ver seguimiento del pedido'}
                    </button>
                    {seguimientoAbierto === String(pedido.id) && (
                      <div className="mt-3 rounded-2xl bg-white p-4">
                        {cargandoHistorial === String(pedido.id) && (
                          <p className="text-sm text-gray-600">Cargando seguimiento…</p>
                        )}
                        {errorHistorial[String(pedido.id)] && (
                          <p role="alert" className="text-sm text-red-700">{errorHistorial[String(pedido.id)]}</p>
                        )}
                        {!cargandoHistorial && !errorHistorial[String(pedido.id)] && historialEstados[String(pedido.id)] && (
                          <ol className="space-y-3 border-l-2 border-green-200 pl-4">
                            <li className="relative text-sm">
                              <span className="absolute -left-[1.34rem] top-1 h-2.5 w-2.5 rounded-full bg-green-700" />
                              <p className="font-bold">Pedido recibido</p>
                              <p className="text-gray-500">{new Date(pedido.created_at).toLocaleString('es-ES')}</p>
                            </li>
                            {historialEstados[String(pedido.id)].map((cambio, indice) => (
                              <li key={`${cambio.creado_en}-${indice}`} className="relative text-sm">
                                <span className="absolute -left-[1.34rem] top-1 h-2.5 w-2.5 rounded-full bg-green-700" />
                                <p className="font-bold">{etiquetaEstado(cambio.estado_nuevo)}</p>
                                <p className="text-gray-500">{new Date(cambio.creado_en).toLocaleString('es-ES')}</p>
                                {cambio.responsable && <p className="text-gray-500">{cambio.responsable}</p>}
                              </li>
                            ))}
                            {historialEstados[String(pedido.id)].length === 0 && pedido.estado !== 'pendiente' && (
                              <li className="text-sm text-gray-600">Estado actual: {etiquetaEstado(pedido.estado)}. Los cambios anteriores a la activación del seguimiento pueden no figurar.</li>
                            )}
                          </ol>
                        )}
                      </div>
                    )}
                  </>
                )}

                {esCliente && pedido.estado === 'entregado' && (
                  <button
                    type="button"
                    onClick={() => void repetirPedido(pedido)}
                    disabled={pedidoRepitiendo !== null}
                    className="w-full mt-3 rounded-2xl bg-green-700 py-3 font-bold text-white disabled:opacity-50"
                  >
                    {pedidoRepitiendo === String(pedido.id) ? 'Comprobando disponibilidad…' : 'Repetir pedido en el carrito'}
                  </button>
                )}

                {resultadoRepeticion?.pedidoId === String(pedido.id) && pedidoRepitiendo === null && (
                  <p role="status" className="mt-3 text-sm text-gray-700">{resultadoRepeticion.texto}</p>
                )}

                {resultadoRepeticion?.pedidoId === String(pedido.id) && pedidoRepitiendo === null && esCliente && (
                  <Link href="/carrito" className="mt-2 inline-block font-bold text-green-800 underline">
                    Revisar carrito
                  </Link>
                )}

              </div>

            </div>

          ))}

        </div>

      </div>

      <BottomNav />

    </MobileLayout>

  )

}

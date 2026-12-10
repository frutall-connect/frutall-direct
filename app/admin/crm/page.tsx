'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import AdminGuard from '@/components/auth/AdminGuard'
import { supabase } from '@/lib/supabaseClient'

type Cliente = {
  id: string
  empresa: string | null
  contacto: string | null
  telefono: string | null
  email: string | null
  fecha_cumpleanos: string | null
  fecha_proxima_visita: string | null
  notas: string | null
}

type Linea = { producto_id: string | null; nombre_producto: string; cantidad: number; subtotal: number | null }
type Pedido = {
  id: string
  usuario_id: string
  created_at: string
  estado: string
  total: number | null
  pagado: boolean | null
  lineas_pedido: Linea[]
}
type Recordatorio = {
  id: string
  cliente_id: string
  empresa: string | null
  contacto: string | null
  titulo: string
  tipo: string
  fecha_recordatorio: string
  completado: boolean
}
type Alerta = { clienteId: string; empresa: string; producto: string; anterior: number; actual: number; caida: number }
type DatosCRM = { clientes?: Cliente[]; recordatorios?: Recordatorio[] }

const DIAS = 86_400_000
const fechaCorta = (value?: string | null) => value
  ? new Date(value).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' })
  : '—'
const euros = (value: number) => `${value.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`

export default function AdminCRMPage() {
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [recordatorios, setRecordatorios] = useState<Recordatorio[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [errorCRM, setErrorCRM] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [seleccionadoId, setSeleccionadoId] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [fechaCumpleanos, setFechaCumpleanos] = useState('')
  const [fechaVisita, setFechaVisita] = useState('')
  const [notas, setNotas] = useState('')
  const [tituloRecordatorio, setTituloRecordatorio] = useState('')
  const [tipoRecordatorio, setTipoRecordatorio] = useState('seguimiento')
  const [fechaRecordatorio, setFechaRecordatorio] = useState('')

  const cargar = useCallback(async () => {
    setCargando(true)
    setError('')
    const [{ data: clientesData, error: errorClientes }, { data: crmData, error: errorCRMData }] = await Promise.all([
      supabase.rpc('frutall_clientes_comerciales'),
      supabase.rpc('frutall_crm_listar')
    ])

    if (errorClientes || !Array.isArray(clientesData)) {
      setError('No se pudieron cargar los clientes comerciales. Comprueba el acceso de administración.')
      setCargando(false)
      return
    }

    let pedidosCargados: Pedido[] = []
    let inicio = 0
    const tamanoPagina = 500
    while (true) {
      const { data, error: errorPedidos } = await supabase
        .from('pedidos')
        .select('id, usuario_id, created_at, estado, total, pagado, lineas_pedido(producto_id, nombre_producto, cantidad, subtotal)')
        .order('created_at', { ascending: false })
        .range(inicio, inicio + tamanoPagina - 1)
      if (errorPedidos) {
        setError('No se pudieron cargar los pedidos para calcular las estadísticas del CRM.')
        break
      }
      const pagina = (data || []) as unknown as Pedido[]
      pedidosCargados = pedidosCargados.concat(pagina)
      if (pagina.length < tamanoPagina) break
      inicio += tamanoPagina
    }

    const clientesBase = clientesData as Cliente[]
    const datosCRM = !errorCRMData && crmData && typeof crmData === 'object' ? crmData as DatosCRM : null
    const datosCompletos = datosCRM?.clientes?.length ? datosCRM.clientes : clientesBase
    setClientes(datosCompletos)
    setPedidos(pedidosCargados)
    setRecordatorios(Array.isArray(datosCRM?.recordatorios) ? datosCRM.recordatorios : [])
    setErrorCRM(errorCRMData ? 'Los datos de cumpleaños, visitas, notas y recordatorios necesitan instalar la ampliación CRM en Supabase.' : '')
    setSeleccionadoId(actual => datosCompletos.some(cliente => cliente.id === actual) ? actual : datosCompletos[0]?.id || '')
    setCargando(false)
  }, [])

  useEffect(() => { void cargar() }, [cargar])

  const seleccionado = clientes.find(cliente => cliente.id === seleccionadoId) || null

  useEffect(() => {
    setFechaCumpleanos(seleccionado?.fecha_cumpleanos || '')
    setFechaVisita(seleccionado?.fecha_proxima_visita || '')
    setNotas(seleccionado?.notas || '')
    setMensaje('')
  }, [seleccionado?.id, seleccionado?.fecha_cumpleanos, seleccionado?.fecha_proxima_visita, seleccionado?.notas])

  const estadisticas = useMemo(() => {
    const ahora = Date.now()
    const compraValida = (pedido: Pedido) => {
      const fecha = new Date(pedido.created_at).getTime()
      return pedido.estado !== 'cancelado' && (pedido.pagado === true || pedido.estado === 'entregado')
        && Number.isFinite(fecha) && fecha <= ahora
    }
    const compras = pedidos.filter(compraValida)
    const ultimos30 = compras.filter(pedido => ahora - new Date(pedido.created_at).getTime() <= 30 * DIAS)
    const ultimos90 = compras.filter(pedido => ahora - new Date(pedido.created_at).getTime() <= 90 * DIAS)
    const fechaUltima = new Map<string, number>()
    for (const pedido of compras) {
      const fecha = new Date(pedido.created_at).getTime()
      fechaUltima.set(pedido.usuario_id, Math.max(fechaUltima.get(pedido.usuario_id) || 0, fecha))
    }

    const alertas: Alerta[] = []
    const analisis = clientes.map(cliente => {
      const comprasCliente = compras.filter(pedido => pedido.usuario_id === cliente.id)
      const importe = comprasCliente.reduce((sum, pedido) => sum + Number(pedido.total || 0), 0)
      const compras30 = comprasCliente.filter(pedido => {
        const dias = (ahora - new Date(pedido.created_at).getTime()) / DIAS
        return dias >= 0 && dias <= 30
      })
      const productos: Record<string, { nombre: string; cantidad: number; pedidos: Set<string> }> = {}
      for (const pedido of comprasCliente) {
        for (const linea of pedido.lineas_pedido || []) {
          const key = linea.producto_id || linea.nombre_producto
          if (!productos[key]) productos[key] = { nombre: linea.nombre_producto, cantidad: 0, pedidos: new Set() }
          productos[key].cantidad += Number(linea.cantidad || 0)
          productos[key].pedidos.add(pedido.id)
        }
      }
      const habituales = Object.values(productos).sort((a, b) => b.cantidad - a.cantidad).slice(0, 3)

      const baseProductos: Record<string, { nombre: string; cantidad: number; pedidos: Set<string> }> = {}
      const actuales: Record<string, { nombre: string; cantidad: number }> = {}
      for (const pedido of comprasCliente) {
        const dias = (ahora - new Date(pedido.created_at).getTime()) / DIAS
        for (const linea of pedido.lineas_pedido || []) {
          const key = linea.producto_id || linea.nombre_producto
          if (dias > 30 && dias <= 90) {
            if (!baseProductos[key]) baseProductos[key] = { nombre: linea.nombre_producto, cantidad: 0, pedidos: new Set() }
            baseProductos[key].cantidad += Number(linea.cantidad || 0)
            baseProductos[key].pedidos.add(pedido.id)
          } else if (dias >= 0 && dias <= 30) {
            if (!actuales[key]) actuales[key] = { nombre: linea.nombre_producto, cantidad: 0 }
            actuales[key].cantidad += Number(linea.cantidad || 0)
          }
        }
      }
      for (const [key, base] of Object.entries(baseProductos)) {
        const mediaMensual = base.cantidad / 2
        const actual = actuales[key]?.cantidad || 0
        if (base.pedidos.size >= 2 && mediaMensual >= 1 && actual < mediaMensual * 0.7 && mediaMensual - actual >= 1) {
          const caida = Math.round((1 - actual / mediaMensual) * 100)
          alertas.push({ clienteId: cliente.id, empresa: cliente.empresa || cliente.contacto || 'Cliente', producto: base.nombre, anterior: mediaMensual, actual, caida })
        }
      }

      const ultima = fechaUltima.get(cliente.id) || 0
      const diasSinCompra = ultima ? Math.floor((ahora - ultima) / DIAS) : null
      const fechasCompras = comprasCliente.map(pedido => new Date(pedido.created_at).getTime()).sort((a, b) => a - b)
      const frecuenciaMediaDias = fechasCompras.length > 1
        ? fechasCompras.slice(1).reduce((suma, fecha, index) => suma + (fecha - fechasCompras[index]), 0) / (fechasCompras.length - 1) / DIAS
        : null
      return {
        cliente,
        pedidos: comprasCliente.length,
        importe,
        ticketMedio: comprasCliente.length ? importe / comprasCliente.length : 0,
        importe30: compras30.reduce((sum, pedido) => sum + Number(pedido.total || 0), 0),
        pedidos30: compras30.length,
        ultimaCompra: ultima ? new Date(ultima).toISOString() : null,
        diasSinCompra,
        frecuenciaMediaDias,
        habituales
      }
    })

    return {
      analisis,
      alertas: alertas.sort((a, b) => b.caida - a.caida),
      ventas30: ultimos30.reduce((sum, pedido) => sum + Number(pedido.total || 0), 0),
      pedidos30: ultimos30.length,
      ventas90: ultimos90.reduce((sum, pedido) => sum + Number(pedido.total || 0), 0),
      activos30: new Set(ultimos30.map(pedido => pedido.usuario_id)).size,
      inactivos60: analisis.filter(item => item.diasSinCompra === null || item.diasSinCompra >= 60).length,
      productos90: Object.entries(ultimos90.flatMap(pedido => pedido.lineas_pedido || []).reduce<Record<string, number>>((acc, linea) => {
        const key = linea.producto_id || linea.nombre_producto
        acc[key] = (acc[key] || 0) + Number(linea.cantidad || 0)
        return acc
      }, {})).map(([key, cantidad]) => ({ key, cantidad, nombre: ultimos90.flatMap(pedido => pedido.lineas_pedido || []).find(linea => (linea.producto_id || linea.nombre_producto) === key)?.nombre_producto || key })).sort((a, b) => b.cantidad - a.cantidad).slice(0, 8)
    }
  }, [clientes, pedidos])

  const clientesFiltrados = estadisticas.analisis.filter(item =>
    `${item.cliente.empresa || ''} ${item.cliente.contacto || ''} ${item.cliente.email || ''} ${item.cliente.telefono || ''}`
      .toLocaleLowerCase('es-ES').includes(busqueda.toLocaleLowerCase('es-ES'))
  ).sort((a, b) => b.importe - a.importe)

  async function guardarFicha(event: React.FormEvent) {
    event.preventDefault()
    if (!seleccionado) return
    setGuardando(true)
    setMensaje('')
    const { error: errorGuardar } = await supabase.rpc('frutall_crm_guardar_cliente', {
      p_cliente_id: seleccionado.id,
      p_fecha_cumpleanos: fechaCumpleanos || null,
      p_fecha_proxima_visita: fechaVisita || null,
      p_notas: notas
    })
    setGuardando(false)
    if (errorGuardar) {
      setMensaje('No se pudo guardar. Comprueba que la ampliación CRM esté instalada en Supabase.')
      return
    }
    setMensaje('Ficha CRM guardada.')
    await cargar()
  }

  async function crearRecordatorio(event: React.FormEvent) {
    event.preventDefault()
    if (!seleccionado || !tituloRecordatorio.trim() || !fechaRecordatorio) return
    setGuardando(true)
    setMensaje('')
    const { error: errorGuardar } = await supabase.rpc('frutall_crm_crear_recordatorio', {
      p_cliente_id: seleccionado.id,
      p_titulo: tituloRecordatorio.trim(),
      p_tipo: tipoRecordatorio,
      p_fecha_recordatorio: new Date(fechaRecordatorio).toISOString()
    })
    setGuardando(false)
    if (errorGuardar) {
      setMensaje('No se pudo crear el recordatorio. Comprueba que la ampliación CRM esté instalada en Supabase.')
      return
    }
    setTituloRecordatorio('')
    setFechaRecordatorio('')
    setMensaje('Recordatorio añadido.')
    await cargar()
  }

  async function completarRecordatorio(id: string) {
    const { error: errorCompletar } = await supabase.rpc('frutall_crm_completar_recordatorio', { p_recordatorio_id: id })
    if (errorCompletar) return
    await cargar()
  }

  const recordatoriosPendientes = recordatorios.filter(recordatorio => !recordatorio.completado)
    .sort((a, b) => new Date(a.fecha_recordatorio).getTime() - new Date(b.fecha_recordatorio).getTime())
  const proximosCumpleanos = clientes.filter(cliente => cliente.fecha_cumpleanos)
    .map(cliente => {
      const [, month, day] = (cliente.fecha_cumpleanos || '').split('-').map(Number)
      const hoy = new Date()
      let proximo = new Date(hoy.getFullYear(), month - 1, day)
      if (proximo < new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) proximo = new Date(hoy.getFullYear() + 1, month - 1, day)
      return { cliente, proximo }
    }).sort((a, b) => a.proximo.getTime() - b.proximo.getTime()).slice(0, 8)
  const visitasPendientes = clientes.filter(cliente => cliente.fecha_proxima_visita)
    .map(cliente => ({ cliente, fecha: new Date(`${cliente.fecha_proxima_visita}T00:00:00`) }))
    .sort((a, b) => a.fecha.getTime() - b.fecha.getTime()).slice(0, 8)

  return (
    <AdminGuard allow={['admin', 'superadmin']}>
      <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-screen-2xl space-y-6">
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold uppercase tracking-wide text-emerald-800">FRUTALL · Gestión comercial</p>
              <h1 className="mt-1 text-3xl font-black sm:text-4xl">CRM de clientes</h1>
              <p className="mt-2 text-slate-600">Compras, hábitos, actividad y seguimiento comercial, reunidos en un panel.</p>
            </div>
            <div className="flex gap-2">
              <Link href="/admin/clientes" className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold hover:bg-slate-100">Condiciones y precios</Link>
              <button type="button" onClick={() => void cargar()} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800">Actualizar datos</button>
            </div>
          </header>

          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{error}</p>}
          {errorCRM && <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">{errorCRM} Las estadísticas de compra ya están disponibles; los campos comerciales se habilitarán cuando se aplique el SQL del paquete.</p>}

          <section aria-label="Indicadores generales" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {[
              ['Clientes', clientes.length.toLocaleString('es-ES'), 'Registrados en la app'],
              ['Compradores 30 días', estadisticas.activos30.toLocaleString('es-ES'), 'Con compra completada'],
              ['Sin compra ≥60 días', estadisticas.inactivos60.toLocaleString('es-ES'), 'Incluye clientes sin historial'],
              ['Ventas 30 días', euros(estadisticas.ventas30), `${estadisticas.pedidos30} compras completadas`],
              ['Ventas 90 días', euros(estadisticas.ventas90), 'Ventana móvil de 90 días']
            ].map(([label, valor, nota]) => (
              <article key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-black">{cargando ? '…' : valor}</p><p className="mt-1 text-xs text-slate-500">{nota}</p>
              </article>
            ))}
          </section>

          <section className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(360px,.9fr)]">
            <div className="space-y-5">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div><h2 className="text-xl font-black">Cartera de clientes</h2><p className="mt-1 text-sm text-slate-500">Ordenada por volumen histórico de compra completada.</p></div>
                  <p className="text-sm text-slate-500">{clientesFiltrados.length} clientes</p>
                </div>
                <label htmlFor="crm-buscar" className="sr-only">Buscar cliente</label>
                <input id="crm-buscar" type="search" value={busqueda} onChange={event => setBusqueda(event.currentTarget.value)} placeholder="Buscar empresa, contacto, email o teléfono…" className="mt-4 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-3 pr-3">Cliente</th><th className="py-3 px-3">Compras</th><th className="py-3 px-3">Volumen total</th><th className="py-3 px-3">Ticket medio</th><th className="py-3 px-3">Última compra</th><th className="py-3 pl-3">Alertas</th></tr></thead>
                    <tbody>
                      {clientesFiltrados.map(item => {
                        const numAlertas = estadisticas.alertas.filter(alerta => alerta.clienteId === item.cliente.id).length
                        return <tr key={item.cliente.id} onClick={() => setSeleccionadoId(item.cliente.id)} className={`cursor-pointer border-b last:border-0 hover:bg-emerald-50 ${seleccionadoId === item.cliente.id ? 'bg-emerald-50' : ''}`}>
                          <td className="py-3 pr-3"><p className="font-bold">{item.cliente.empresa || 'Sin empresa'}</p><p className="text-xs text-slate-500">{item.cliente.contacto || item.cliente.email || 'Sin contacto'}</p></td>
                          <td className="px-3 py-3">{item.pedidos}</td><td className="px-3 py-3 font-semibold">{euros(item.importe)}</td><td className="px-3 py-3">{euros(item.ticketMedio)}</td><td className="px-3 py-3">{fechaCorta(item.ultimaCompra)}</td>
                          <td className="py-3 pl-3">{numAlertas ? <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900">{numAlertas} revisar</span> : <span className="text-slate-400">—</span>}</td>
                        </tr>
                      })}
                    </tbody>
                  </table>
                  {!cargando && clientesFiltrados.length === 0 && <p className="py-8 text-center text-sm text-slate-500">No hay clientes que coincidan.</p>}
                </div>
              </section>

              <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
                <div className="flex items-start justify-between gap-3"><div><h2 className="text-xl font-black">Alertas de compra habitual</h2><p className="mt-1 text-sm text-slate-600">Señales para revisar: compara los últimos 30 días con la media mensual de los 60 anteriores. No generan acciones automáticas.</p></div><span className="rounded-full bg-amber-200 px-3 py-1 text-sm font-black">{estadisticas.alertas.length}</span></div>
                <div className="mt-4 divide-y divide-amber-200">
                  {estadisticas.alertas.slice(0, 12).map((alerta, index) => <button key={`${alerta.clienteId}-${alerta.producto}-${index}`} type="button" onClick={() => setSeleccionadoId(alerta.clienteId)} className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left hover:bg-amber-100/60">
                    <span><strong>{alerta.empresa}</strong><span className="text-slate-600"> · {alerta.producto}</span></span>
                    <span className="text-sm font-bold text-amber-900">−{alerta.caida}% · {alerta.anterior.toFixed(1)} → {alerta.actual}</span>
                  </button>)}
                  {!estadisticas.alertas.length && <p className="py-5 text-sm text-slate-600">Todavía no hay suficientes compras repetidas para detectar cambios de hábito.</p>}
                </div>
              </section>
            </div>

            <aside className="space-y-5">
              {seleccionado ? <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Ficha del cliente</p>
                <h2 className="mt-1 text-2xl font-black">{seleccionado.empresa || 'Sin empresa'}</h2>
                <p className="text-slate-600">{seleccionado.contacto || 'Contacto no indicado'}</p>
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Email</p><p className="mt-1 break-all font-semibold">{seleccionado.email || '—'}</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Teléfono</p><p className="mt-1 font-semibold">{seleccionado.telefono || '—'}</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Compras</p><p className="mt-1 font-semibold">{estadisticas.analisis.find(item => item.cliente.id === seleccionado.id)?.pedidos || 0}</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Días sin comprar</p><p className="mt-1 font-semibold">{estadisticas.analisis.find(item => item.cliente.id === seleccionado.id)?.diasSinCompra ?? 'Sin historial'}</p></div>
                  <div className="col-span-2 rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Frecuencia media entre compras</p><p className="mt-1 font-semibold">{estadisticas.analisis.find(item => item.cliente.id === seleccionado.id)?.frecuenciaMediaDias?.toFixed(0) || 'Aún no calculable'} días</p></div>
                </div>
                <div className="mt-4"><h3 className="font-bold">Productos habituales</h3><div className="mt-2 flex flex-wrap gap-2">{(estadisticas.analisis.find(item => item.cliente.id === seleccionado.id)?.habituales || []).map(producto => <span key={producto.nombre} className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900">{producto.nombre} · {producto.cantidad}</span>)}{!estadisticas.analisis.find(item => item.cliente.id === seleccionado.id)?.habituales.length && <span className="text-sm text-slate-500">Sin compras completadas todavía.</span>}</div></div>
                <form onSubmit={guardarFicha} className="mt-5 space-y-3 border-t pt-4">
                  <h3 className="font-bold">Seguimiento comercial</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="text-xs font-semibold text-slate-600">Cumpleaños<input type="date" value={fechaCumpleanos} onChange={event => setFechaCumpleanos(event.currentTarget.value)} className="mt-1 w-full rounded-lg border px-2 py-2 text-sm" /></label>
                    <label className="text-xs font-semibold text-slate-600">Próxima visita<input type="date" value={fechaVisita} onChange={event => setFechaVisita(event.currentTarget.value)} className="mt-1 w-full rounded-lg border px-2 py-2 text-sm" /></label>
                  </div>
                  <label className="block text-xs font-semibold text-slate-600">Notas internas<textarea value={notas} maxLength={5000} onChange={event => setNotas(event.currentTarget.value)} rows={4} placeholder="Preferencias, acuerdos, incidencias, datos de visita…" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" /></label>
                  <button disabled={guardando || Boolean(errorCRM)} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">Guardar ficha</button>
                  {mensaje && <p role="status" className="text-sm text-slate-600">{mensaje}</p>}
                </form>
                <form onSubmit={crearRecordatorio} className="mt-5 space-y-3 border-t pt-4">
                  <h3 className="font-bold">Añadir recordatorio</h3>
                  <label className="block text-xs font-semibold text-slate-600">Motivo<input required maxLength={200} value={tituloRecordatorio} onChange={event => setTituloRecordatorio(event.currentTarget.value)} placeholder="Llamar para revisar la próxima compra" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" /></label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="text-xs font-semibold text-slate-600">Tipo<select value={tipoRecordatorio} onChange={event => setTipoRecordatorio(event.currentTarget.value)} className="mt-1 w-full rounded-lg border bg-white px-2 py-2 text-sm"><option value="seguimiento">Seguimiento</option><option value="llamada">Llamada</option><option value="visita">Visita</option><option value="cumpleanos">Cumpleaños</option><option value="otro">Otro</option></select></label>
                    <label className="text-xs font-semibold text-slate-600">Fecha y hora<input type="datetime-local" required value={fechaRecordatorio} onChange={event => setFechaRecordatorio(event.currentTarget.value)} className="mt-1 w-full rounded-lg border px-2 py-2 text-sm" /></label>
                  </div>
                  <button disabled={guardando || Boolean(errorCRM)} className="rounded-xl border border-emerald-700 px-4 py-2 text-sm font-bold text-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">Crear recordatorio</button>
                </form>
              </section> : <section className="rounded-2xl border bg-white p-8 text-center text-slate-500">Selecciona un cliente para ver su ficha.</section>}

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-lg font-black">Próximos cumpleaños</h2>
                <div className="mt-3 space-y-2">{proximosCumpleanos.map(item => <button type="button" key={item.cliente.id} onClick={() => setSeleccionadoId(item.cliente.id)} className="flex w-full justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-slate-50"><span>{item.cliente.empresa || item.cliente.contacto || 'Cliente'}</span><span className="font-semibold">{item.proximo.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' })}</span></button>)}{!proximosCumpleanos.length && <p className="text-sm text-slate-500">Se mostrarán cuando completes las fechas de cumpleaños.</p>}</div>
                <h2 className="mt-6 border-t pt-4 text-lg font-black">Visitas programadas y atrasadas</h2>
                <div className="mt-3 space-y-2">{visitasPendientes.map(item => <button type="button" key={item.cliente.id} onClick={() => setSeleccionadoId(item.cliente.id)} className="flex w-full justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-slate-50"><span>{item.cliente.empresa || item.cliente.contacto || 'Cliente'}</span><span className={`font-semibold ${item.fecha.getTime() < new Date(new Date().toDateString()).getTime() ? 'text-red-700' : ''}`}>{item.fecha.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' })}</span></button>)}{!visitasPendientes.length && <p className="text-sm text-slate-500">Se mostrarán las visitas programadas en las fichas.</p>}</div>
                <h2 className="mt-6 border-t pt-4 text-lg font-black">Recordatorios pendientes</h2>
                <div className="mt-3 space-y-2">{recordatoriosPendientes.slice(0, 10).map(recordatorio => <div key={recordatorio.id} className="flex items-start justify-between gap-3 rounded-lg bg-slate-50 p-3"><button type="button" onClick={() => setSeleccionadoId(recordatorio.cliente_id)} className="min-w-0 text-left"><p className="font-semibold">{recordatorio.titulo}</p><p className="text-xs text-slate-500">{recordatorio.empresa || recordatorio.contacto} · {fechaCorta(recordatorio.fecha_recordatorio)}</p></button><button type="button" onClick={() => void completarRecordatorio(recordatorio.id)} className="shrink-0 text-xs font-bold text-emerald-800 underline">Hecho</button></div>)}{!recordatoriosPendientes.length && <p className="text-sm text-slate-500">No hay recordatorios pendientes.</p>}</div>
              </section>
            </aside>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-black">Productos más comprados</h2><p className="text-sm text-slate-500">Cantidades registradas en compras completadas de los últimos 90 días.</p></div><span className="text-xs text-slate-500">Actualizado al abrir o pulsar «Actualizar datos»</span></div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {estadisticas.productos90.map((producto, index) => <article key={producto.key} className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-bold text-emerald-800">#{index + 1}</p><h3 className="mt-1 font-bold">{producto.nombre}</h3><p className="mt-2 text-2xl font-black">{producto.cantidad.toLocaleString('es-ES')}</p><p className="text-xs text-slate-500">cantidad registrada</p></article>)}
              {!estadisticas.productos90.length && <p className="text-sm text-slate-500">Todavía no hay compras completadas en los últimos 90 días.</p>}
            </div>
          </section>
        </div>
      </main>
    </AdminGuard>
  )
}

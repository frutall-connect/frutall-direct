'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Activity, AlertTriangle, CalendarDays, Euro, Package, ShoppingCart, TrendingUp, Users } from 'lucide-react'
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import AdminGuard from '@/components/auth/AdminGuard'
import ProductImage from '@/components/productos/ProductImage'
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
  fecha_alta?: string | null
}

type Linea = { producto_id: string | null; nombre_producto: string; cantidad: number; subtotal: number | null }
type Pedido = {
  id: string
  usuario_id: string
  created_at: string
  estado: string
  total: number | null
  pagado: boolean | null
  metodo_pago?: string | null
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
const COLORES = ['#15803d', '#f59e0b', '#ef4444', '#2563eb', '#8b5cf6', '#14b8a6']

export default function AdminCRMPage() {
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [recordatorios, setRecordatorios] = useState<Recordatorio[]>([])
  const [imagenesProducto, setImagenesProducto] = useState<Record<string, { nombre: string; imagen: string | null; imagen_url: string | null }>>({})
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
  const [periodoDias, setPeriodoDias] = useState<30 | 90 | 365>(30)

  const cargar = useCallback(async () => {
    setCargando(true)
    setError('')
    const [{ data: clientesData, error: errorClientes }, { data: crmData, error: errorCRMData }, { data: productosData }] = await Promise.all([
      supabase.rpc('frutall_clientes_comerciales'),
      supabase.rpc('frutall_crm_listar'),
      supabase.from('productos').select('id,nombre,imagen,imagen_url')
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
        .select('id, usuario_id, created_at, estado, total, pagado, metodo_pago, lineas_pedido(producto_id, nombre_producto, cantidad, subtotal)')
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
    setImagenesProducto(Object.fromEntries((productosData || []).map(producto => [producto.id, producto])))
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
    const comprasPeriodo = compras.filter(pedido => {
      const dias = (ahora - new Date(pedido.created_at).getTime()) / DIAS
      return dias >= 0 && dias <= periodoDias
    })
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

    const hoy = new Date()
    const ventasPorMes = Array.from({ length: 12 }, (_, index) => {
      const mes = new Date(hoy.getFullYear(), hoy.getMonth() - 11 + index, 1)
      const siguiente = new Date(mes.getFullYear(), mes.getMonth() + 1, 1)
      const delMes = compras.filter(pedido => {
        const fecha = new Date(pedido.created_at)
        return fecha >= mes && fecha < siguiente
      })
      return {
        mes: mes.toLocaleDateString('es-ES', { month: 'short', year: '2-digit' }),
        ventas: delMes.reduce((sum, pedido) => sum + Number(pedido.total || 0), 0),
        pedidos: delMes.length,
        clientes: new Set(delMes.map(pedido => pedido.usuario_id)).size
      }
    })
    const segmentos = [
      { nombre: 'Activos · 30 días', valor: analisis.filter(item => item.diasSinCompra !== null && item.diasSinCompra < 30).length },
      { nombre: 'En riesgo · 30–59 días', valor: analisis.filter(item => item.diasSinCompra !== null && item.diasSinCompra >= 30 && item.diasSinCompra < 60).length },
      { nombre: 'Inactivos · 60+ días', valor: analisis.filter(item => item.diasSinCompra !== null && item.diasSinCompra >= 60).length },
      { nombre: 'Sin compras completadas', valor: analisis.filter(item => item.diasSinCompra === null).length }
    ].filter(segmento => segmento.valor > 0)
    const pagos = Object.entries(compras.reduce<Record<string, number>>((acc, pedido) => {
      const metodo = pedido.metodo_pago || 'No especificado'
      acc[metodo] = (acc[metodo] || 0) + 1
      return acc
    }, {})).map(([metodo, valor]) => ({
      metodo: metodo === 'tarjeta' ? 'Tarjeta' : metodo === 'contra_entrega' ? 'Contra entrega' : metodo === 'aplazado' ? 'Aplazado' : metodo,
      valor
    })).sort((a, b) => b.valor - a.valor)
    const altas30 = clientes.filter(cliente => cliente.fecha_alta
      && ahora - new Date(cliente.fecha_alta).getTime() >= 0
      && ahora - new Date(cliente.fecha_alta).getTime() <= 30 * DIAS).length
    const topClientes = [...analisis].filter(item => item.importe > 0).sort((a, b) => b.importe - a.importe).slice(0, 5)
    const ventasPeriodo = comprasPeriodo.reduce((sum, pedido) => sum + Number(pedido.total || 0), 0)
    const pedidosPeriodo = comprasPeriodo.length

    return {
      analisis,
      alertas: alertas.sort((a, b) => b.caida - a.caida),
      ventas30: ultimos30.reduce((sum, pedido) => sum + Number(pedido.total || 0), 0),
      pedidos30: ultimos30.length,
      ventas90: ultimos90.reduce((sum, pedido) => sum + Number(pedido.total || 0), 0),
      activos30: new Set(ultimos30.map(pedido => pedido.usuario_id)).size,
      inactivos60: analisis.filter(item => item.diasSinCompra !== null && item.diasSinCompra >= 60).length,
      ventasPeriodo,
      pedidosPeriodo,
      ticketPeriodo: pedidosPeriodo ? ventasPeriodo / pedidosPeriodo : 0,
      totalPedidos: compras.length,
      ventasTotales: compras.reduce((sum, pedido) => sum + Number(pedido.total || 0), 0),
      ticketTotal: compras.length ? compras.reduce((sum, pedido) => sum + Number(pedido.total || 0), 0) / compras.length : 0,
      altas30,
      ventasPorMes,
      segmentos,
      pagos,
      topClientes,
      actividad: pedidos.filter(pedido => pedido.estado !== 'cancelado').slice(0, 6),
      productos90: Object.entries(ultimos90.flatMap(pedido => pedido.lineas_pedido || []).reduce<Record<string, number>>((acc, linea) => {
        const key = linea.producto_id || linea.nombre_producto
        acc[key] = (acc[key] || 0) + Number(linea.cantidad || 0)
        return acc
      }, {})).map(([key, cantidad]) => ({
        key,
        cantidad,
        nombre: imagenesProducto[key]?.nombre || ultimos90.flatMap(pedido => pedido.lineas_pedido || []).find(linea => (linea.producto_id || linea.nombre_producto) === key)?.nombre_producto || key,
        imagen: imagenesProducto[key] || null
      })).sort((a, b) => b.cantidad - a.cantidad).slice(0, 8)
    }
  }, [clientes, imagenesProducto, pedidos, periodoDias])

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

  function exportarClientes() {
    const escapar = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`
    const encabezados = ['Empresa', 'Contacto', 'Email', 'Teléfono', 'Pedidos completados', 'Importe total', 'Ticket medio', 'Última compra', 'Días sin compra', 'Productos habituales']
    const filas = clientesFiltrados.map(item => [
      item.cliente.empresa,
      item.cliente.contacto,
      item.cliente.email,
      item.cliente.telefono,
      item.pedidos,
      item.importe.toFixed(2),
      item.ticketMedio.toFixed(2),
      item.ultimaCompra ? fechaCorta(item.ultimaCompra) : '',
      item.diasSinCompra ?? '',
      item.habituales.map(producto => producto.nombre).join(', ')
    ])
    const csv = [encabezados, ...filas].map(fila => fila.map(escapar).join(';')).join('\r\n')
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = 'frutall-crm-clientes.csv'
    enlace.click()
    URL.revokeObjectURL(url)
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
      <main className="min-h-screen bg-[#f7f8fa] px-4 py-6 text-slate-900 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-screen-2xl space-y-6">
          <nav aria-label="Secciones del CRM" className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
            <Link href="/admin/crm" aria-current="page" className="rounded-full bg-emerald-100 px-4 py-2 text-sm font-bold text-emerald-800">Dashboard</Link>
            <Link href="/admin/clientes" className="rounded-full px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-white">Clientes y precios</Link>
            <Link href="/admin/pedidos" className="rounded-full px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-white">Pedidos</Link>
            <Link href="/admin/productos" className="rounded-full px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-white">Productos</Link>
            <Link href="/admin/dashboard" className="rounded-full px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-white">Indicadores</Link>
          </nav>

          <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold uppercase tracking-wide text-emerald-800">Hortofrut360 · Conecta cada venta</p>
              <h1 className="mt-1 text-3xl font-black sm:text-4xl">Dashboard CRM</h1>
              <p className="mt-2 text-slate-600">Resumen de clientes, compras, hábitos y oportunidades de seguimiento.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">
                <CalendarDays size={17} className="text-emerald-800" />
                <span className="sr-only">Período de estadísticas</span>
                <select value={periodoDias} onChange={event => setPeriodoDias(Number(event.currentTarget.value) as 30 | 90 | 365)} className="bg-transparent outline-none">
                  <option value={30}>Últimos 30 días</option><option value={90}>Últimos 90 días</option><option value={365}>Últimos 12 meses</option>
                </select>
              </label>
              <button type="button" onClick={exportarClientes} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold hover:bg-slate-100">Exportar clientes</button>
              <button type="button" onClick={() => void cargar()} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800">Actualizar</button>
            </div>
          </header>

          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{error}</p>}
          {errorCRM && <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">{errorCRM} Las estadísticas de compra ya están disponibles; los campos comerciales se habilitarán cuando se aplique el SQL del paquete.</p>}

          <section aria-label="Indicadores generales" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {[
              { label: 'Total clientes', value: clientes.length.toLocaleString('es-ES'), note: `${estadisticas.activos30} con compra en 30 días`, icon: <Users size={20} /> },
              { label: `Pedidos · ${periodoDias} días`, value: estadisticas.pedidosPeriodo.toLocaleString('es-ES'), note: 'Compras pagadas o entregadas', icon: <ShoppingCart size={20} /> },
              { label: `Facturación · ${periodoDias} días`, value: euros(estadisticas.ventasPeriodo), note: 'Pedidos completados', icon: <Euro size={20} /> },
              { label: 'Ticket medio', value: euros(estadisticas.ticketPeriodo), note: `Período de ${periodoDias} días`, icon: <TrendingUp size={20} /> },
              { label: 'Nuevos clientes', value: estadisticas.altas30.toLocaleString('es-ES'), note: 'Altas de los últimos 30 días', icon: <CalendarDays size={20} /> }
            ].map(card => (
              <article key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-800">{card.icon}</span><p className="text-sm text-slate-500">{card.label}</p></div>
                <p className="mt-3 text-2xl font-black">{cargando ? '…' : card.value}</p><p className="mt-1 text-xs text-slate-500">{card.note}</p>
              </article>
            ))}
          </section>

          <section className="grid gap-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(300px,1fr)]">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-black">Evolución de ventas</h2><p className="text-sm text-slate-500">Facturación y pedidos completados · últimos 12 meses</p></div><span className="flex items-center gap-2 text-xs text-emerald-800"><Activity size={16} /> Tendencia mensual</span></div>
              <div className="mt-4 h-[290px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={estadisticas.ventasPorMes} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
                    <defs><linearGradient id="crmVentasArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#15803d" stopOpacity={0.22} /><stop offset="95%" stopColor="#15803d" stopOpacity={0.02} /></linearGradient></defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="mes" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis yAxisId="ventas" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={value => `${Math.round(Number(value) / 1000)}k`} />
                    <YAxis yAxisId="pedidos" orientation="right" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip formatter={(value, name) => [name === 'Facturación' ? euros(Number(value)) : value, name]} labelStyle={{ color: '#0f172a' }} />
                    <Legend />
                    <Area yAxisId="ventas" type="monotone" dataKey="ventas" name="Facturación" stroke="#15803d" strokeWidth={2.5} fill="url(#crmVentasArea)" />
                    <Bar yAxisId="pedidos" dataKey="pedidos" name="Pedidos" fill="#f59e0b" fillOpacity={0.75} radius={[4, 4, 0, 0]} />
                    <Line yAxisId="pedidos" type="monotone" dataKey="clientes" name="Clientes compradores" stroke="#2563eb" strokeWidth={2} dot={{ r: 3 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-black">Distribución de clientes</h2><p className="text-sm text-slate-500">Segmentación por recencia de compra</p>
              <div className="mt-3 h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart><Pie data={estadisticas.segmentos} dataKey="valor" nameKey="nombre" innerRadius={62} outerRadius={94} paddingAngle={3} stroke="white" strokeWidth={3}>{estadisticas.segmentos.map((item, index) => <Cell key={item.nombre} fill={COLORES[index % COLORES.length]} />)}</Pie><Tooltip formatter={(value, name) => [value, name]} /></PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2">{estadisticas.segmentos.map((item, index) => <div key={item.nombre} className="flex items-center justify-between gap-2 text-sm"><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLORES[index % COLORES.length] }} />{item.nombre}</span><strong>{item.valor}</strong></div>)}{!estadisticas.segmentos.length && <p className="text-sm text-slate-500">Aún no hay compras para segmentar.</p>}</div>
            </article>
          </section>

          <section className="grid gap-5 xl:grid-cols-3">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-black">Actividad reciente</h2><span className="rounded-full bg-emerald-50 p-2 text-emerald-800"><Activity size={17} /></span></div>
              <div className="mt-3 divide-y divide-slate-100">{estadisticas.actividad.map(pedido => {
                const cliente = clientes.find(item => item.id === pedido.usuario_id)
                return <div key={pedido.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-bold">Pedido · {cliente?.empresa || cliente?.contacto || 'Cliente'}</p><p className="text-xs text-slate-500">{fechaCorta(pedido.created_at)} · {pedido.estado}</p></div><strong className="shrink-0 text-sm">{euros(Number(pedido.total || 0))}</strong></div>
              })}{!estadisticas.actividad.length && <p className="py-5 text-sm text-slate-500">Todavía no hay actividad de pedidos.</p>}</div>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-black">Top clientes por facturación</h2><span className="rounded-full bg-emerald-50 p-2 text-emerald-800"><Euro size={17} /></span></div>
              <div className="mt-3 space-y-3">{estadisticas.topClientes.map((item, index) => <button key={item.cliente.id} type="button" onClick={() => setSeleccionadoId(item.cliente.id)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-slate-50"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xs font-black text-emerald-800">{index + 1}</span><span className="min-w-0 flex-1 truncate text-sm font-semibold">{item.cliente.empresa || item.cliente.contacto || 'Cliente'}</span><strong className="shrink-0 text-sm">{euros(item.importe)}</strong></button>)}{!estadisticas.topClientes.length && <p className="py-5 text-sm text-slate-500">El ranking aparecerá tras las primeras compras completadas.</p>}</div>
              <Link href="/admin/clientes" className="mt-3 inline-block text-sm font-bold text-emerald-800 hover:underline">Ver condiciones y precios →</Link>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-black">Métodos de pago</h2><span className="rounded-full bg-emerald-50 p-2 text-emerald-800"><ShoppingCart size={17} /></span></div>
              <div className="mt-2 h-[190px] w-full"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={estadisticas.pagos} dataKey="valor" nameKey="metodo" innerRadius={52} outerRadius={82} paddingAngle={3}>{estadisticas.pagos.map((item, index) => <Cell key={item.metodo} fill={COLORES[index % COLORES.length]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div>
              <div className="space-y-2">{estadisticas.pagos.map((item, index) => <div key={item.metodo} className="flex items-center justify-between text-sm"><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLORES[index % COLORES.length] }} />{item.metodo}</span><strong>{item.valor}</strong></div>)}{!estadisticas.pagos.length && <p className="text-sm text-slate-500">Aún no hay pagos completados.</p>}</div>
            </article>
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
                <div className="flex items-start justify-between gap-3"><div><h2 className="flex items-center gap-2 text-xl font-black"><AlertTriangle size={20} className="text-amber-700" /> Alertas de compra habitual</h2><p className="mt-1 text-sm text-slate-600">Señales para revisar: compara los últimos 30 días con la media mensual de los 60 anteriores. No generan acciones automáticas.</p></div><span className="rounded-full bg-amber-200 px-3 py-1 text-sm font-black">{estadisticas.alertas.length}</span></div>
                <div className="mt-4 divide-y divide-amber-200">
                  {estadisticas.alertas.slice(0, 12).map((alerta, index) => <Link key={`${alerta.clienteId}-${alerta.producto}-${index}`} href={`/admin/crm/${alerta.clienteId}`} className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left hover:bg-amber-100/60">
                    <span><strong>{alerta.empresa}</strong><span className="text-slate-600"> · {alerta.producto}</span></span>
                    <span className="flex flex-wrap items-center gap-x-3 text-sm"><strong className="text-amber-900">−{alerta.caida}% · {alerta.anterior.toFixed(1)} → {alerta.actual}</strong><span className="font-bold text-emerald-800">Abrir ficha →</span></span>
                  </Link>)}
                  {!estadisticas.alertas.length && <p className="py-5 text-sm text-slate-600">Todavía no hay suficientes compras repetidas para detectar cambios de hábito.</p>}
                </div>
              </section>
            </div>

            <aside className="space-y-5">
              {seleccionado ? <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Ficha del cliente</p>
                <h2 className="mt-1 text-2xl font-black">{seleccionado.empresa || 'Sin empresa'}</h2>
                <p className="text-slate-600">{seleccionado.contacto || 'Contacto no indicado'}</p>
                <Link href={`/admin/crm/${seleccionado.id}`} className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-emerald-800 hover:underline">Abrir ficha completa →</Link>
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
                <p className="mt-1 text-xs text-slate-500">Los vencidos aparecen primero. Abre uno para ir a la ficha del cliente.</p>
                <div className="mt-3 space-y-2">{recordatoriosPendientes.slice(0, 10).map(recordatorio => {
                  const fechaAviso = new Date(recordatorio.fecha_recordatorio)
                  const vencido = fechaAviso.getTime() < Date.now()
                  const esHoy = fechaAviso.toDateString() === new Date().toDateString()
                  return <div key={recordatorio.id} className="flex items-start justify-between gap-3 rounded-lg bg-slate-50 p-3">
                    <Link href={`/admin/crm/${recordatorio.cliente_id}`} className="min-w-0 text-left hover:text-emerald-800">
                      <p className="font-semibold">{recordatorio.titulo}</p>
                      <p className="text-xs text-slate-500">{recordatorio.empresa || recordatorio.contacto} · {fechaAviso.toLocaleString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                      <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-bold ${vencido ? 'bg-red-100 text-red-800' : esHoy ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'}`}>{vencido ? 'Vencido' : esHoy ? 'Hoy' : 'Pendiente'}</span>
                    </Link>
                    <button type="button" onClick={() => void completarRecordatorio(recordatorio.id)} className="shrink-0 text-xs font-bold text-emerald-800 underline">Hecho</button>
                  </div>
                })}{!recordatoriosPendientes.length && <p className="text-sm text-slate-500">No hay recordatorios pendientes.</p>}</div>
              </section>
            </aside>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="flex items-center gap-2 text-xl font-black"><Package size={20} className="text-emerald-800" /> Productos más comprados</h2><p className="text-sm text-slate-500">Cantidades registradas en compras completadas de los últimos 90 días.</p></div><span className="text-xs text-slate-500">Actualizado al abrir o pulsar «Actualizar»</span></div>
            <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(280px,.8fr)]">
              <div className="h-[320px] w-full">
                {estadisticas.productos90.length > 0 ? <ResponsiveContainer width="100%" height="100%"><BarChart data={estadisticas.productos90.slice(0, 6)} layout="vertical" margin={{ top: 4, right: 12, bottom: 4, left: 8 }}><CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" /><XAxis type="number" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} /><YAxis type="category" dataKey="nombre" width={130} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#475569' }} /><Tooltip formatter={value => [value, 'Cantidad registrada']} /><Bar dataKey="cantidad" name="Cantidad" fill="#15803d" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer> : <div className="flex h-full items-center justify-center text-sm text-slate-500">Aún no hay compras completadas en los últimos 90 días.</div>}
              </div>
              <div className="space-y-2">
                {estadisticas.productos90.slice(0, 5).map((producto, index) => <article key={producto.key} className="flex items-center gap-3 rounded-xl bg-slate-50 p-2.5">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-white">{producto.imagen ? <ProductImage producto={producto.imagen} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-xl" aria-hidden="true">🍎</div>}</div>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{producto.nombre}</p><p className="text-xs text-slate-500">Top {index + 1} · cantidad registrada</p></div><strong className="text-sm">{producto.cantidad.toLocaleString('es-ES')}</strong>
                </article>)}
              </div>
            </div>
          </section>
        </div>
      </main>
    </AdminGuard>
  )
}

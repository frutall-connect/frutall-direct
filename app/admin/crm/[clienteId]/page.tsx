'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, CalendarDays, Euro, Mail, Phone, ShoppingCart, TrendingUp } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import AdminGuard from '@/components/auth/AdminGuard'
import ProductImage from '@/components/productos/ProductImage'
import { supabase } from '@/lib/supabaseClient'

type Cliente = {
  id: string; empresa: string | null; contacto: string | null; telefono: string | null
  email: string | null; direccion: string | null; poblacion: string | null; cif: string | null; fecha_alta?: string | null
  fecha_cumpleanos: string | null; fecha_proxima_visita: string | null; notas: string | null
  autorizado?: boolean; tarjeta?: boolean; contra_entrega?: boolean; aplazado?: boolean; predeterminado?: string | null
}
type Linea = { producto_id: string | null; nombre_producto: string; cantidad: number; precio: number; subtotal: number }
type Pedido = { id: string; created_at: string; estado: string; total: number; pagado: boolean; metodo_pago: string | null; lineas_pedido: Linea[] }
type Recordatorio = { id: string; cliente_id: string; titulo: string; tipo: string; fecha_recordatorio: string; completado: boolean }
type DatosEmpresaCRM = { nombre_fiscal: string; nombre_comercial: string; nif_cif: string; direccion_fiscal: string; iban: string; direcciones: { id: string; alias: string; direccion: string; codigo_postal: string; localidad: string; provincia: string; pais: string; indicaciones: string; predeterminada: boolean }[] }
type Tab = 'resumen' | 'pedidos' | 'estadisticas' | 'seguimiento'
const DIA = 86_400_000
const fecha = (value?: string | null) => value ? new Date(value).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
const dinero = (value: number) => `${value.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`

export default function CRMClientePage() {
  const { clienteId } = useParams<{ clienteId: string }>()
  const [cliente, setCliente] = useState<Cliente | null>(null)
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [recordatorios, setRecordatorios] = useState<Recordatorio[]>([])
  const [productos, setProductos] = useState<Record<string, { nombre: string; imagen: string | null; imagen_url: string | null }>>({})
  const [tab, setTab] = useState<Tab>('resumen')
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [crmDisponible, setCrmDisponible] = useState(true)
  const [datosEmpresaCliente, setDatosEmpresaCliente] = useState<DatosEmpresaCRM | null>(null)
  const [errorDatosEmpresaCliente, setErrorDatosEmpresaCliente] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [fechaCumpleanos, setFechaCumpleanos] = useState('')
  const [fechaVisita, setFechaVisita] = useState('')
  const [notas, setNotas] = useState('')
  const [titulo, setTitulo] = useState('')
  const [tipo, setTipo] = useState('seguimiento')
  const [fechaRecordatorio, setFechaRecordatorio] = useState('')

  const cargar = useCallback(async () => {
    setCargando(true)
    setError('')
    const [{ data: crmData, error: errorCRM }, { data: clientesBase, error: errorClientes }] = await Promise.all([
      supabase.rpc('frutall_crm_listar'),
      supabase.rpc('frutall_clientes_comerciales')
    ])
    const crm = !errorCRM && crmData && typeof crmData === 'object' ? crmData as { clientes?: Cliente[]; recordatorios?: Recordatorio[] } : null
    setCrmDisponible(Boolean(crm))
    const listaClientes = crm?.clientes || (Array.isArray(clientesBase) ? clientesBase as Cliente[] : [])
    const actual = listaClientes.find(item => item.id === clienteId) || null
    if (errorClientes || !actual) {
      setError('No se pudo encontrar este cliente en el CRM.')
      setCargando(false)
      return
    }
    setCliente(actual)
    setDatosEmpresaCliente(null)
    const { data: datosEmpresaData, error: errorDatosEmpresa } = await supabase.rpc('frutall_crm_datos_empresa_cliente', { p_cliente_id: clienteId })
    setDatosEmpresaCliente(!errorDatosEmpresa && datosEmpresaData && typeof datosEmpresaData === 'object' ? datosEmpresaData as DatosEmpresaCRM : null)
    setErrorDatosEmpresaCliente(errorDatosEmpresa ? 'No se pudieron consultar los datos fiscales y bancarios. Comprueba que el SQL de datos de empresa esté instalado.' : '')
    setFechaCumpleanos(actual.fecha_cumpleanos || '')
    setFechaVisita(actual.fecha_proxima_visita || '')
    setNotas(actual.notas || '')
    setRecordatorios((crm?.recordatorios || []).filter(item => item.cliente_id === clienteId))

    let pedidosCliente: Pedido[] = []
    let desde = 0
    const porPagina = 300
    while (true) {
      const { data, error: errorPedidos } = await supabase.from('pedidos')
        .select('id, created_at, estado, total, pagado, metodo_pago, lineas_pedido(producto_id, nombre_producto, cantidad, precio, subtotal)')
        .eq('usuario_id', clienteId).order('created_at', { ascending: false }).range(desde, desde + porPagina - 1)
      if (errorPedidos) {
        setError('El cliente está cargado, pero no se pudo consultar su historial de pedidos.')
        break
      }
      const pagina = (data || []) as unknown as Pedido[]
      pedidosCliente = pedidosCliente.concat(pagina)
      if (pagina.length < porPagina) break
      desde += porPagina
    }
    setPedidos(pedidosCliente)
    const idsProductos = [...new Set(pedidosCliente.flatMap(pedido => pedido.lineas_pedido || []).map(linea => linea.producto_id).filter((id): id is string => Boolean(id)))]
    if (idsProductos.length) {
      const { data } = await supabase.from('productos').select('id,nombre,imagen,imagen_url').in('id', idsProductos)
      setProductos(Object.fromEntries((data || []).map(producto => [producto.id, producto])))
    } else setProductos({})
    setCargando(false)
  }, [clienteId])

  useEffect(() => { void cargar() }, [cargar])

  const compras = useMemo(() => pedidos.filter(pedido => pedido.estado !== 'cancelado' && (pedido.pagado || pedido.estado === 'entregado')), [pedidos])
  const estadisticas = useMemo(() => {
    const total = compras.reduce((sum, pedido) => sum + Number(pedido.total || 0), 0)
    const ahora = Date.now()
    const ultimaFecha = compras.length ? new Date(compras[0].created_at).getTime() : 0
    const fechas = compras.map(pedido => new Date(pedido.created_at).getTime()).sort((a, b) => a - b)
    const frecuencia = fechas.length > 1 ? fechas.slice(1).reduce((sum, value, index) => sum + value - fechas[index], 0) / (fechas.length - 1) / DIA : null
    const ventasMes = Array.from({ length: 12 }, (_, index) => {
      const inicio = new Date(new Date().getFullYear(), new Date().getMonth() - 11 + index, 1)
      const fin = new Date(inicio.getFullYear(), inicio.getMonth() + 1, 1)
      const pedidosMes = compras.filter(pedido => { const date = new Date(pedido.created_at); return date >= inicio && date < fin })
      return { mes: inicio.toLocaleDateString('es-ES', { month: 'short', year: '2-digit' }), importe: pedidosMes.reduce((sum, pedido) => sum + Number(pedido.total || 0), 0), pedidos: pedidosMes.length }
    })
    const productos: Record<string, { nombre: string; cantidad: number; importe: number; pedidos: Set<string> }> = {}
    for (const pedido of compras) for (const linea of pedido.lineas_pedido || []) {
      const key = linea.producto_id || linea.nombre_producto
      if (!productos[key]) productos[key] = { nombre: linea.nombre_producto, cantidad: 0, importe: 0, pedidos: new Set() }
      productos[key].cantidad += Number(linea.cantidad || 0)
      productos[key].importe += Number(linea.subtotal || 0)
      productos[key].pedidos.add(pedido.id)
    }
    const topProductos = Object.entries(productos).map(([id, item]) => ({ id, ...item, numeroPedidos: item.pedidos.size }))
      .sort((a, b) => b.cantidad - a.cantidad).slice(0, 8)
    const ahora30 = compras.filter(pedido => ahora - new Date(pedido.created_at).getTime() <= 30 * DIA)
    const anteriores = compras.filter(pedido => { const age = (ahora - new Date(pedido.created_at).getTime()) / DIA; return age > 30 && age <= 90 })
    const recientePorProducto: Record<string, number> = {}
    const anteriorPorProducto: Record<string, { nombre: string; cantidad: number; pedidos: Set<string> }> = {}
    for (const pedido of compras) {
      const age = (ahora - new Date(pedido.created_at).getTime()) / DIA
      for (const linea of pedido.lineas_pedido || []) {
        const key = linea.producto_id || linea.nombre_producto
        if (age >= 0 && age <= 30) recientePorProducto[key] = (recientePorProducto[key] || 0) + Number(linea.cantidad || 0)
        else if (age > 30 && age <= 90) {
          if (!anteriorPorProducto[key]) anteriorPorProducto[key] = { nombre: linea.nombre_producto, cantidad: 0, pedidos: new Set() }
          anteriorPorProducto[key].cantidad += Number(linea.cantidad || 0)
          anteriorPorProducto[key].pedidos.add(pedido.id)
        }
      }
    }
    const alertas = Object.entries(anteriorPorProducto).flatMap(([key, previo]) => {
      const base = previo.cantidad / 2
      const actual = recientePorProducto[key] || 0
      if (previo.pedidos.size < 2 || base < 1 || actual >= base * 0.7 || base - actual < 1) return []
      return [{ nombre: previo.nombre, anterior: base, actual, caida: Math.round((1 - actual / base) * 100) }]
    }).sort((a, b) => b.caida - a.caida)
    const importe30 = ahora30.reduce((sum, pedido) => sum + Number(pedido.total || 0), 0)
    const importe90 = compras.filter(pedido => ahora - new Date(pedido.created_at).getTime() <= 90 * DIA).reduce((sum, pedido) => sum + Number(pedido.total || 0), 0)
    return { total, ticket: compras.length ? total / compras.length : 0, ultimaFecha, frecuencia, ventasMes, topProductos, alertas, importe30, importe90, pedidos30: ahora30.length, pedidos90: compras.filter(pedido => ahora - new Date(pedido.created_at).getTime() <= 90 * DIA).length, antiguas90: anteriores.length }
  }, [compras])

  const edadCliente = cliente?.fecha_alta ? Math.max(0, Math.floor((Date.now() - new Date(cliente.fecha_alta).getTime()) / DIA)) : null
  const activo = estadisticas.ultimaFecha > 0 && Date.now() - estadisticas.ultimaFecha < 30 * DIA
  const statusCliente = activo ? 'Activo' : estadisticas.ultimaFecha > 0 && Date.now() - estadisticas.ultimaFecha < 60 * DIA ? 'En riesgo' : 'Inactivo'
  const nombre = cliente?.empresa || cliente?.contacto || 'Cliente'

  async function guardarFicha(event: FormEvent) {
    event.preventDefault()
    if (!cliente) return
    setGuardando(true); setMensaje('')
    const { error: saveError } = await supabase.rpc('frutall_crm_guardar_cliente', {
      p_cliente_id: cliente.id, p_fecha_cumpleanos: fechaCumpleanos || null,
      p_fecha_proxima_visita: fechaVisita || null, p_notas: notas
    })
    setGuardando(false)
    if (saveError) { setMensaje('No se pudo guardar la ficha. Comprueba que el SQL de CRM esté instalado.'); return }
    setMensaje('Ficha guardada.'); await cargar()
  }

  async function agregarRecordatorio(event: FormEvent) {
    event.preventDefault()
    if (!cliente || !titulo.trim() || !fechaRecordatorio) return
    setGuardando(true); setMensaje('')
    const { error: saveError } = await supabase.rpc('frutall_crm_crear_recordatorio', {
      p_cliente_id: cliente.id, p_titulo: titulo.trim(), p_tipo: tipo,
      p_fecha_recordatorio: new Date(fechaRecordatorio).toISOString()
    })
    setGuardando(false)
    if (saveError) { setMensaje('No se pudo crear el recordatorio. Comprueba que el SQL de CRM esté instalado.'); return }
    setTitulo(''); setFechaRecordatorio(''); setMensaje('Recordatorio añadido.'); await cargar()
  }

  async function cerrarRecordatorio(id: string) {
    const { error: closeError } = await supabase.rpc('frutall_crm_completar_recordatorio', { p_recordatorio_id: id })
    if (!closeError) await cargar()
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'resumen', label: 'Resumen' }, { id: 'pedidos', label: 'Pedidos' },
    { id: 'estadisticas', label: 'Estadísticas' }, { id: 'seguimiento', label: 'Comunicación y seguimiento' }
  ]

  return <AdminGuard allow={['admin', 'superadmin']}>
    <main className="min-h-screen bg-[#f7f8fa] px-4 py-6 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-screen-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/admin/crm" className="inline-flex items-center gap-2 text-sm font-bold text-emerald-800 hover:underline"><ArrowLeft size={17} /> Volver al dashboard CRM</Link>
          <div className="flex gap-2"><Link href="/admin/clientes" className="rounded-xl border bg-white px-4 py-2 text-sm font-bold">Precios y condiciones</Link><button type="button" onClick={() => void cargar()} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white">Actualizar</button></div>
        </div>
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{error}</p>}
        {!crmDisponible && <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">Las notas, fechas y recordatorios se activarán al instalar el SQL CRM. El resto de la ficha se lee de los datos comerciales existentes.</p>}
        {cargando ? <div className="rounded-2xl bg-white p-12 text-center text-slate-500">Cargando ficha del cliente…</div> : cliente && <>
          <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4"><div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-2xl font-black text-emerald-800">{nombre.split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase()}</div><div><div className="flex flex-wrap items-center gap-3"><h1 className="text-3xl font-black">{nombre}</h1><span className={`rounded-full px-3 py-1 text-xs font-bold ${statusCliente === 'Activo' ? 'bg-emerald-100 text-emerald-800' : statusCliente === 'En riesgo' ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700'}`}>{statusCliente}</span></div><p className="mt-1 text-sm text-slate-500">{cliente.contacto || 'Sin contacto'} · Cliente desde {fecha(cliente.fecha_alta)}</p></div></div>
              <div className="flex gap-2"><Link href="/admin/clientes" className="rounded-xl border px-4 py-2 text-sm font-semibold hover:bg-slate-50">Editar condiciones</Link></div>
            </div>
            <nav aria-label="Secciones de ficha de cliente" className="mt-6 flex flex-wrap gap-2 border-b pb-3">{tabs.map(item => <button key={item.id} type="button" aria-current={tab === item.id ? 'page' : undefined} onClick={() => setTab(item.id)} className={`rounded-full px-4 py-2 text-sm font-bold ${tab === item.id ? 'bg-emerald-100 text-emerald-800' : 'text-slate-600 hover:bg-slate-50'}`}>{item.label}</button>)}</nav>
          </header>

          {tab === 'resumen' && <>
            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: 'Pedidos completados', value: compras.length.toLocaleString('es-ES'), note: 'Histórico', icon: <ShoppingCart size={20} /> },
                { label: 'Importe total', value: dinero(estadisticas.total), note: 'Pagados o entregados', icon: <Euro size={20} /> },
                { label: 'Ticket medio', value: dinero(estadisticas.ticket), note: 'Por pedido completado', icon: <TrendingUp size={20} /> },
                { label: 'Última compra', value: estadisticas.ultimaFecha ? `${Math.floor((Date.now() - estadisticas.ultimaFecha) / DIA)} días` : 'Sin compras', note: estadisticas.ultimaFecha ? fecha(new Date(estadisticas.ultimaFecha).toISOString()) : 'Historial vacío', icon: <CalendarDays size={20} /> }
              ].map(item => <article key={item.label} className="rounded-2xl border bg-white p-4 shadow-sm"><div className="flex items-center gap-3"><span className="rounded-full bg-emerald-50 p-2.5 text-emerald-800">{item.icon}</span><p className="text-sm text-slate-500">{item.label}</p></div><p className="mt-3 text-2xl font-black">{cargando ? '…' : item.value}</p><p className="mt-1 text-xs text-slate-500">{item.note}</p></article>)}
            </section>
            <section className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,.8fr)]">
              <article className="rounded-2xl border bg-white p-5 shadow-sm"><h2 className="text-lg font-black">Información general</h2><dl className="mt-4 grid gap-3 sm:grid-cols-2">{[
                ['Persona de contacto', cliente.contacto], ['Teléfono', cliente.telefono], ['Email', cliente.email], ['CIF / NIF', cliente.cif], ['Dirección', cliente.direccion], ['Población', cliente.poblacion], ['Antigüedad', edadCliente === null ? null : `${Math.floor(edadCliente / 365)} años`]
              ].map(([label, valor]) => <div key={label} className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-semibold">{valor || 'No disponible'}</dd></div>)}</dl><div className="mt-4 flex flex-wrap gap-2">{cliente.telefono && <a href={`tel:${cliente.telefono}`} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold"><Phone size={15} /> Llamar</a>}{cliente.email && <a href={`mailto:${cliente.email}`} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold"><Mail size={15} /> Email</a>}</div><div className="mt-5 border-t pt-4"><h3 className="font-bold">Datos fiscales y comerciales</h3>{errorDatosEmpresaCliente ? <p className="mt-2 text-sm text-amber-800">{errorDatosEmpresaCliente}</p> : datosEmpresaCliente ? <dl className="mt-2 grid gap-2 text-sm"><div><dt className="text-xs text-slate-500">Nombre fiscal</dt><dd className="font-semibold">{datosEmpresaCliente.nombre_fiscal || '—'}</dd></div><div><dt className="text-xs text-slate-500">Nombre comercial</dt><dd className="font-semibold">{datosEmpresaCliente.nombre_comercial || '—'}</dd></div><div><dt className="text-xs text-slate-500">NIF/CIF</dt><dd className="font-semibold">{datosEmpresaCliente.nif_cif || '—'}</dd></div><div><dt className="text-xs text-slate-500">Dirección fiscal</dt><dd className="font-semibold">{datosEmpresaCliente.direccion_fiscal || '—'}</dd></div><div><dt className="text-xs text-slate-500">IBAN</dt><dd className="select-all break-all font-mono font-semibold">{datosEmpresaCliente.iban || 'No facilitado'}</dd><p className="text-xs text-slate-500">El IBAN no acredita una autorización de cargo.</p></div></dl> : <p className="mt-2 text-sm text-slate-500">Cargando datos fiscales…</p>}</div><div className="mt-5 border-t pt-4"><h3 className="font-bold">Direcciones de entrega</h3>{datosEmpresaCliente?.direcciones?.length ? <div className="mt-2 space-y-2">{datosEmpresaCliente.direcciones.map(direccion => <div key={direccion.id} className="rounded-xl bg-slate-50 p-3"><div className="flex items-center gap-2 font-semibold">{direccion.alias}{direccion.predeterminada && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800">Principal</span>}</div><p className="mt-1 text-sm">{direccion.direccion}</p><p className="text-xs text-slate-500">{[direccion.codigo_postal,direccion.localidad,direccion.provincia,direccion.pais].filter(Boolean).join(', ')}</p>{direccion.indicaciones && <p className="mt-1 text-xs text-slate-600">{direccion.indicaciones}</p>}</div>)}</div> : !errorDatosEmpresaCliente && <p className="mt-2 text-sm text-slate-500">El cliente aún no tiene direcciones de entrega.</p>}</div><div className="mt-5 border-t pt-4"><h3 className="font-bold">Condiciones comerciales</h3><div className="mt-2 flex flex-wrap gap-2 text-xs">{cliente.autorizado !== undefined && <span className={`rounded-full px-3 py-1 font-bold ${cliente.autorizado ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{cliente.autorizado ? 'Autorizado para comprar' : 'No autorizado'}</span>}{cliente.predeterminado && <span className="rounded-full bg-blue-50 px-3 py-1 font-bold text-blue-800">Pago predeterminado: {cliente.predeterminado}</span>}{!cliente.autorizado && <span className="text-slate-500">Ver permisos de compra y precios pactados en Clientes y precios.</span>}</div></div></article>
              <article className="rounded-2xl border bg-white p-5 shadow-sm"><h2 className="text-lg font-black">Evolución de compras</h2><p className="text-sm text-slate-500">Importe mensual · 12 meses</p><div className="mt-3 h-[250px]"><ResponsiveContainer width="100%" height="100%"><AreaChart data={estadisticas.ventasMes}><defs><linearGradient id="detalleCompras" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#15803d" stopOpacity={0.24} /><stop offset="95%" stopColor="#15803d" stopOpacity={0.02} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" /><XAxis dataKey="mes" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10 }} tickFormatter={value => `${Math.round(Number(value) / 1000)}k`} /><Tooltip formatter={value => [dinero(Number(value)), 'Importe']} /><Area type="monotone" dataKey="importe" stroke="#15803d" strokeWidth={2.5} fill="url(#detalleCompras)" /></AreaChart></ResponsiveContainer></div></article>
            </section>
            <section className="grid gap-5 xl:grid-cols-2">
              <article className="rounded-2xl border bg-white p-5 shadow-sm"><h2 className="text-lg font-black">Productos más comprados</h2><div className="mt-3 space-y-2">{estadisticas.topProductos.slice(0, 5).map((producto, index) => { const image = productos[producto.id] || null; return <div key={producto.id} className="flex items-center gap-3 rounded-xl bg-slate-50 p-2"><div className="h-12 w-12 overflow-hidden rounded-lg bg-white">{image ? <ProductImage producto={image} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center">🍎</div>}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{producto.nombre}</p><p className="text-xs text-slate-500">{producto.numeroPedidos} pedidos · {producto.importe.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €</p></div><span className="rounded-full bg-white px-3 py-1 text-sm font-bold">#{index + 1}</span></div> })}{!estadisticas.topProductos.length && <p className="text-sm text-slate-500">Sin compras completadas todavía.</p>}</div></article>
              <article className="rounded-2xl border bg-white p-5 shadow-sm"><h2 className="text-lg font-black">Alertas de hábitos</h2><p className="text-sm text-slate-500">Cambios importantes en productos que este cliente compraba de forma repetida.</p><div className="mt-3 space-y-2">{estadisticas.alertas.map(alerta => <div key={alerta.nombre} className="flex justify-between gap-2 rounded-xl bg-amber-50 p-3 text-sm"><span className="font-semibold">{alerta.nombre}</span><span className="font-bold text-amber-900">−{alerta.caida}% · {alerta.anterior.toFixed(1)} → {alerta.actual}</span></div>)}{!estadisticas.alertas.length && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">No hay caídas que superen el umbral orientativo.</p>}</div></article>
            </section>
          </>}

          {tab === 'pedidos' && <section className="rounded-2xl border bg-white p-5 shadow-sm"><h2 className="text-xl font-black">Historial de pedidos</h2><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="py-3">Pedido</th><th className="py-3">Fecha</th><th className="py-3">Artículos</th><th className="py-3">Importe</th><th className="py-3">Estado</th><th className="py-3">Pago</th></tr></thead><tbody>{pedidos.map(pedido => <tr key={pedido.id} className="border-b last:border-0"><td className="py-3"><Link className="font-bold text-emerald-800 hover:underline" href={`/admin/pedidos/${pedido.id}`}>{pedido.id.slice(0, 8).toUpperCase()}</Link></td><td className="py-3">{fecha(pedido.created_at)}</td><td className="py-3">{pedido.lineas_pedido?.length || 0}</td><td className="py-3 font-semibold">{dinero(Number(pedido.total || 0))}</td><td className="py-3">{pedido.estado}</td><td className="py-3">{pedido.pagado ? 'Pagado' : pedido.metodo_pago || 'Pendiente'}</td></tr>)}</tbody></table>{!pedidos.length && <p className="py-10 text-center text-slate-500">Este cliente todavía no tiene pedidos.</p>}</div></section>}

          {tab === 'estadisticas' && <section className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,.8fr)]"><article className="rounded-2xl border bg-white p-5 shadow-sm"><h2 className="text-xl font-black">Comportamiento de compra</h2><div className="mt-4 grid gap-3 sm:grid-cols-3">{[['Últimos 30 días', estadisticas.pedidos30, dinero(estadisticas.importe30)], ['Últimos 90 días', estadisticas.pedidos90, dinero(estadisticas.importe90)], ['Frecuencia media', estadisticas.frecuencia ? `${estadisticas.frecuencia.toFixed(0)} días` : 'No calculable', 'Entre pedidos']].map(([label, value, note]) => <div key={label} className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-xl font-black">{value}</p><p className="mt-1 text-xs text-slate-500">{note}</p></div>)}</div><div className="mt-5 h-[320px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={estadisticas.ventasMes}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="mes" tick={{ fontSize: 10 }} /><YAxis tick={{ fontSize: 10 }} /><Tooltip formatter={value => [dinero(Number(value)), 'Importe']} /><Bar dataKey="importe" fill="#15803d" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div></article><article className="rounded-2xl border bg-white p-5 shadow-sm"><h2 className="text-xl font-black">Frecuencia y hábitos</h2><p className="mt-2 text-sm text-slate-500">Un intervalo más corto entre compras suele indicar una relación activa. Las alertas necesitan pedidos repetidos para reducir falsos positivos.</p><div className="mt-5 space-y-3">{estadisticas.topProductos.map(producto => <div key={producto.id} className="flex items-center justify-between gap-3 border-b pb-3"><span className="min-w-0 truncate font-semibold">{producto.nombre}</span><span className="shrink-0 text-sm text-slate-600">{producto.numeroPedidos} compras · {producto.cantidad} cantidad</span></div>)}{!estadisticas.topProductos.length && <p className="text-sm text-slate-500">Aún no hay datos para analizar hábitos.</p>}</div></article></section>}

          {tab === 'seguimiento' && <section className="grid gap-5 xl:grid-cols-2"><article className="rounded-2xl border bg-white p-5 shadow-sm"><h2 className="text-xl font-black">Datos de seguimiento</h2><form onSubmit={guardarFicha} className="mt-4 space-y-4"><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold">Cumpleaños<input type="date" value={fechaCumpleanos} onChange={event => setFechaCumpleanos(event.currentTarget.value)} className="mt-1 w-full rounded-xl border p-3" /></label><label className="text-sm font-semibold">Próxima visita<input type="date" value={fechaVisita} onChange={event => setFechaVisita(event.currentTarget.value)} className="mt-1 w-full rounded-xl border p-3" /></label></div><label className="block text-sm font-semibold">Notas internas<textarea rows={7} maxLength={5000} value={notas} onChange={event => setNotas(event.currentTarget.value)} placeholder="Preferencias, acuerdos, incidencias, resultado de visitas…" className="mt-1 w-full rounded-xl border p-3 font-normal" /></label><button disabled={guardando || !crmDisponible} className="rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white disabled:opacity-50">Guardar ficha</button>{mensaje && <p role="status" className="text-sm text-slate-600">{mensaje}</p>}</form></article><article className="rounded-2xl border bg-white p-5 shadow-sm"><h2 className="text-xl font-black">Recordatorios</h2><form onSubmit={agregarRecordatorio} className="mt-4 space-y-3"><label className="block text-sm font-semibold">Motivo<input required maxLength={200} value={titulo} onChange={event => setTitulo(event.currentTarget.value)} placeholder="Llamar para preparar el próximo pedido" className="mt-1 w-full rounded-xl border p-3 font-normal" /></label><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold">Tipo<select value={tipo} onChange={event => setTipo(event.currentTarget.value)} className="mt-1 w-full rounded-xl border bg-white p-3 font-normal"><option value="seguimiento">Seguimiento</option><option value="llamada">Llamada</option><option value="visita">Visita</option><option value="cumpleanos">Cumpleaños</option><option value="otro">Otro</option></select></label><label className="text-sm font-semibold">Fecha y hora<input type="datetime-local" required value={fechaRecordatorio} onChange={event => setFechaRecordatorio(event.currentTarget.value)} className="mt-1 w-full rounded-xl border p-3 font-normal" /></label></div><button disabled={guardando || !crmDisponible} className="rounded-xl border border-emerald-700 px-5 py-3 font-bold text-emerald-800 disabled:opacity-50">Crear recordatorio</button></form><div className="mt-5 space-y-2">{recordatorios.filter(item => !item.completado).sort((a, b) => new Date(a.fecha_recordatorio).getTime() - new Date(b.fecha_recordatorio).getTime()).map(item => <div key={item.id} className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 p-3"><div><p className="font-semibold">{item.titulo}</p><p className="text-xs text-slate-500">{item.tipo} · {fecha(item.fecha_recordatorio)}</p></div><button type="button" onClick={() => void cerrarRecordatorio(item.id)} className="text-sm font-bold text-emerald-800 underline">Hecho</button></div>)}{!recordatorios.some(item => !item.completado) && <p className="text-sm text-slate-500">No hay recordatorios pendientes.</p>}</div></article></section>}
        </>}
      </div>
    </main>
  </AdminGuard>
}

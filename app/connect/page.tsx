'use client'

import { useEffect, useState } from 'react'

import { supabase } from '@/lib/supabaseClient'
import ComprasConnect from '@/components/connect/ComprasConnect'
import AvisosConnect from '@/components/connect/AvisosConnect'
import PreferenciasPush from '@/components/connect/PreferenciasPush'
import NavegacionConnect from '@/components/connect/NavegacionConnect'
import BusquedaVoz from '@/components/connect/BusquedaVoz'
import { ConfigurarFlash, EtiquetaFlash } from '@/components/connect/OfertaFlash'
import { zonas, zonaDe, distancia } from '@/lib/connectGeografia'
import FotoProduccion from '@/components/connect/FotoProduccion'
import ReferenciaMercado, { GestionReferencias } from '@/components/connect/ReferenciaMercado'

type Productor = { usuario_id: string; nombre: string; estado: string }
type Oferta = { foto_path?: string | null; id: string; producto: string; variedad: string; municipio: string; cantidad_kg: number; precio_kg: number; estado: string; productor_id: string }
function coincideCategoria(o:Oferta,filtro:string,fechas:Record<string,string>,ahora:number) {
  if(filtro==='todas') return true
  if(filtro==='flash') return !!fechas[o.id] && Date.parse(fechas[o.id])>ahora
  const p=o.producto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  const grupos:Record<string,string[]>={
    frutas:['naranja','mandarina','manzana','pera','uva','melon','sandia','aguacate','limon','fresa','melocoton','nectarina','ciruela','cereza','platano','kiwi','granada','higo','caqui','albaricoque'],
    verduras:['tomate','pimiento','cebolla','ajo','lechuga','calabacin','berenjena','zanahoria','pepino','judia','brocoli','col','espinaca','esparrago','puerro','alcachofa'],
    'tubérculos':['patata','boniato','batata','yuca','nabo']
  }
  const grupo=Object.keys(grupos).find(g=>grupos[g].some(x=>p.includes(x))) || 'otros'
  return grupo===filtro
}
export default function Connect() {
  const [seccion, setSeccion] = useState('inicio')
  const [filtro, setFiltro] = useState('todas')
  const [rol, setRol] = useState('')
  const [productor, setProductor] = useState<Productor | null>(null)
  const [almacenConnect, setAlmacenConnect] = useState<Productor | null>(null)
  const [almacenes, setAlmacenes] = useState<Productor[]>([])
  const [productores, setProductores] = useState<Productor[]>([])
  const [ofertas, setOfertas] = useState<Oferta[]>([])
  const [fechasFlash, setFechasFlash] = useState<Record<string,string>>({})
  const [ahora, setAhora] = useState(()=>Date.now())
  const [flashDisponible, setFlashDisponible] = useState(false)
  const [producto, setProducto] = useState('')
  const [variedad, setVariedad] = useState('')
  const [municipio, setMunicipio] = useState('')
  const [kg, setKg] = useState('')
  const [precio, setPrecio] = useState('')
  const [foto, setFoto] = useState<File | null>(null)
  const [sugeridas, setSugeridas] = useState<string[]>([])
  const [editId, setEditId] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState('')
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [fotos, setFotos] = useState<Record<string,string>>({})
  const [poblacionComprador, setPoblacionComprador] = useState('')
  const [radio, setRadio] = useState(0)
  const [zonaOrigen, setZonaOrigen] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const esAdmin = ['admin','superadmin'].includes(rol)
  const dual = !!productor && !!almacenConnect && !((productor.estado === 'suspendido' && almacenConnect.estado === 'aprobado') || (almacenConnect.estado === 'suspendido' && productor.estado === 'aprobado'))
  const esProductor = !esAdmin && !dual && productor?.estado === 'aprobado'
  const esComprador = !esAdmin && !dual && almacenConnect?.estado === 'aprobado'
  const origenComprador = zonaDe(poblacionComprador)
  const distanciaOferta = (o: Oferta) => {
    const origen = zonaDe(o.municipio)
    return origenComprador && origen ? distancia(origenComprador, origen) : null
  }
  const normalizarBusqueda = (texto:string) => texto.toLocaleLowerCase('es')
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()
    .replace(/\b(naranjas|mandarinas|manzanas|peras|tomates|aguacates|limones|patatas|cebollas)\b/g, palabra => palabra.slice(0,-1))
  const palabras = normalizarBusqueda(busqueda).split(/\s+/).filter(Boolean)
  const visibles = ofertas.filter(o => !esComprador || ((!fechasFlash[o.id] || Date.parse(fechasFlash[o.id]) > ahora) && palabras.every(p => normalizarBusqueda([o.producto, o.variedad].join(' ')).includes(p))
    && (!radio || !origenComprador || distanciaOferta(o) === null || distanciaOferta(o)! <= radio)))
    .sort((a,b) => origenComprador ? (distanciaOferta(a) ?? 99999) - (distanciaOferta(b) ?? 99999) : 0)
  const municipios = [...new Set([...zonas.flatMap(z => z.municipios), ...ofertas.map(o => o.municipio)])].sort((a,b) => a.localeCompare(b, 'es'))

  async function cargar() {
    const { data: r, error: er } = await supabase.rpc('h360_rol')
    if (er || typeof r !== 'string' || !r) throw new Error('No se pudo verificar el acceso a Connect.')
    setRol(r)
    const { data: poblacion } = await supabase.rpc('h360_mi_ubicacion')
    if (typeof poblacion === 'string') setPoblacionComprador(poblacion)
    const { data: p, error: ep } = await supabase.rpc('h360_mi_productor')
    if (ep) throw new Error(ep.message)
    setProductor(p as Productor | null)
    const { data: a, error: ea } = await supabase.rpc('h360_mi_almacen')
    if (ea) throw new Error(ea.message)
    setAlmacenConnect(a as Productor | null)
    if (['admin','superadmin'].includes(r)) {
      const { data, error } = await supabase.rpc('h360_productores_admin')
      if (error) throw new Error(error.message)
      setProductores((data || []) as Productor[])
      const { data: compradores, error: errorCompradores } = await supabase.rpc('h360_almacenes_admin')
      if (errorCompradores) throw new Error(errorCompradores.message)
      setAlmacenes((compradores || []) as Productor[])
    }
    const admin = ['admin','superadmin'].includes(r)
    const comprador = (!p || (p as Productor).estado === 'suspendido') && a && (a as Productor).estado === 'aprobado'
    if (admin || comprador || (p && (!a || (a as Productor).estado === 'suspendido') && (p as Productor).estado === 'aprobado')) {
      const { data, error } = await supabase.rpc('h360_listar_ofertas', { p_propias: !admin && !comprador })
      if (error) throw new Error(error.message)
      const lista = (data || []) as Oferta[]
      setOfertas(lista)
      const {data: fechas, error: errorFechas} = await supabase.rpc('h360_fechas_flash', {p_propias: !admin && !comprador})
      setFlashDisponible(!errorFechas)
      setFechasFlash(!errorFechas && fechas && typeof fechas === 'object' ? fechas as Record<string,string> : {})
      const enlaces: Record<string,string> = {}
      await Promise.all(lista.filter(o => o.foto_path).map(async o => {
        const { data: fotoFirmada } = await supabase.storage.from('h360-producciones').createSignedUrl(o.foto_path!, 600)
        if (fotoFirmada?.signedUrl) enlaces[o.id] = fotoFirmada.signedUrl
      }))
      setFotos(enlaces)
    }
    setLoaded(true)
  }
  useEffect(() => {
    void cargar().catch(e => { setMensaje(String(e.message)); setLoaded(true) })
  }, [])
  useEffect(() => {
    const abrir = () => setSeccion('solicitudes')
    window.addEventListener('h360-abrir-conversacion', abrir)
    return () => window.removeEventListener('h360-abrir-conversacion', abrir)
  }, [])
  useEffect(() => {
    if (!esComprador) return
    let activo = true
    let consultando = false
    async function actualizarDisponibilidad() {
      if (document.visibilityState !== 'visible' || consultando) return
      consultando = true
      try {
        const { data, error } = await supabase.rpc('h360_listar_ofertas', { p_propias: false })
        if (!activo || error) return
        const lista = (data || []) as Oferta[]
        setOfertas(lista)
        const {data: fechas, error: errorFechas} = await supabase.rpc('h360_fechas_flash',{p_propias:false})
        if(activo) {
          setFlashDisponible(!errorFechas)
          if(!errorFechas && fechas && typeof fechas === 'object') setFechasFlash(fechas as Record<string,string>)
        }

        const enlaces: Record<string,string> = {}
        await Promise.all(lista.filter(o => o.foto_path).map(async o => {
          const { data: fotoFirmada } = await supabase.storage.from('h360-producciones').createSignedUrl(o.foto_path!, 600)
          if (fotoFirmada?.signedUrl) enlaces[o.id] = fotoFirmada.signedUrl
        }))
        if (activo) setFotos(enlaces)
      } catch {
        // La siguiente actualización volverá a intentarlo.
      } finally { consultando = false }
    }
    const actualizar = () => { void actualizarDisponibilidad() }
    const timer = window.setInterval(actualizar, 30000)
    window.addEventListener('focus', actualizar)
    document.addEventListener('visibilitychange', actualizar)
    window.addEventListener('h360-solicitudes-actualizadas', actualizar)
    return () => {
      activo = false
      window.clearInterval(timer)
      window.removeEventListener('focus', actualizar)
      document.removeEventListener('visibilitychange', actualizar)
      window.removeEventListener('h360-solicitudes-actualizadas', actualizar)
    }
  }, [esComprador])
  async function ejecutar(nombreFuncion: string, args: Record<string, unknown>, limpiar = false) {
    if (busy) return
    setBusy(true); setMensaje('')
    try {
      const { data: resultado, error } = await supabase.rpc(nombreFuncion, args)
      if (error) throw new Error(error.message)
      if (nombreFuncion === 'h360_guardar_oferta' && foto && typeof resultado === 'string') {
        setEditId(resultado)
        const { data: sesion } = await supabase.auth.getUser()
        if (!sesion.user) throw new Error('Oferta guardada, pero falta la sesión para subir la foto.')
        const extension = foto.type === 'image/png' ? 'png' : foto.type === 'image/webp' ? 'webp' : 'jpg'
        const path = sesion.user.id+'/'+crypto.randomUUID()+'.'+extension
        const subida = await supabase.storage.from('h360-producciones').upload(path,foto,{contentType:foto.type})
        if (subida.error) throw new Error('Oferta guardada; no se pudo subir la foto. Edítala para reintentar.')
        const vinculo = await supabase.rpc('h360_vincular_foto',{p_id:resultado,p_path:path})
        if (vinculo.error) throw new Error('Oferta guardada; no se pudo vincular la foto. Edítala para reintentar.')
        setFoto(null)
      }
      if (limpiar) { setZonaOrigen(''); setFoto(null); setSugeridas([]); setProducto(''); setVariedad(''); setMunicipio(''); setKg(''); setPrecio(''); setEditId(null) }
      await cargar()
      setMensaje('Cambios guardados.')
    } catch (e) { setMensaje(e instanceof Error ? e.message : 'No se pudo completar la operación.') }
    finally { setBusy(false) }
  }
  function editar(o: Oferta) {
    setFoto(null); setSugeridas([]); setEditId(o.id); setProducto(o.producto); setVariedad(o.variedad); setMunicipio(o.municipio); setZonaOrigen(zonaDe(o.municipio)?.nombre || '')
    window.scrollTo({top:0,behavior:'smooth'})
    setKg(String(o.cantidad_kg)); setPrecio(String(o.precio_kg))
  }
  const input = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2'
  const boton = 'rounded-xl bg-green-700 px-4 py-2 font-bold text-white disabled:opacity-50'
  return <main className="mx-auto max-w-6xl space-y-5 px-4 py-8 pb-24">
        <header className="overflow-hidden rounded-3xl bg-gradient-to-br from-green-900 via-green-700 to-emerald-500 p-6 text-white shadow-md sm:p-8">
      <p className="text-xs font-bold uppercase tracking-widest text-green-100">Hortofrut360 · Connect</p>
      <h1 className="mt-2 text-3xl font-black sm:text-4xl">{esProductor ? 'Mis producciones' : esComprador ? 'Mercado de origen' : esAdmin ? 'Gestión de Connect' : 'Producciones en origen'}</h1>
      <p className="mt-2 text-green-50">{esProductor ? 'Publica tus cosechas y gestiona las solicitudes.' : esComprador ? 'Encuentra producciones próximas y solicita mercancía.' : 'Gestión profesional de producciones y compradores.'}</p>
    </header>
    {loaded && (esProductor || esComprador) && <NavegacionConnect productor={esProductor} seccion={seccion} cambiar={setSeccion} />}
    {loaded && (esProductor || esComprador) && <div hidden={seccion!=='avisos'}><AvisosConnect /><div className="mt-3"><PreferenciasPush /></div></div>}
    {loaded && (esProductor || esComprador) && seccion==='inicio' && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div className="rounded-2xl border bg-white p-4 shadow-sm"><p className="text-sm text-slate-600">{esProductor ? 'Mis ofertas' : 'Ofertas disponibles'}</p><p className="text-3xl font-black text-green-800">{esProductor ? ofertas.length : visibles.length}</p></div>
      <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4"><p className="text-sm text-orange-800">Flash vigentes</p><p className="text-3xl font-black text-orange-800">{ofertas.filter(o=>fechasFlash[o.id] && Date.parse(fechasFlash[o.id])>ahora).length}</p></div>
      <div className="rounded-2xl border bg-white p-4 shadow-sm"><p className="text-sm text-slate-600">{esProductor ? 'Producciones publicadas' : 'Población asignada'}</p><p className="text-lg font-bold text-green-800">{esProductor ? ofertas.filter(o=>o.estado==='publicada').length : poblacionComprador || 'Sin asignar'}</p></div>
    </div>}

    {!loaded && <p>Cargando tu espacio…</p>}
    {mensaje && <p role="status" className="rounded-xl bg-amber-50 p-3">{mensaje}</p>}
    {loaded && rol && !esAdmin && dual && <p className="rounded-xl bg-amber-50 p-4">Esta cuenta tiene dos perfiles de Connect. Un administrador debe revisar cuál corresponde antes de continuar.</p>}
    {loaded && rol && !esAdmin && !dual && !esProductor && !esComprador && <section className="rounded-xl bg-amber-50 p-4">
      <h2 className="font-bold">Acceso a Connect pendiente</h2>
      <p>{productor ? 'Productor · '+productor.estado : almacenConnect ? 'Almacén comprador · '+almacenConnect.estado : 'No consta un perfil de Connect. Contacta con administración para revisar el tipo de cuenta.'}</p>
    </section>}
    {esAdmin && <section className="space-y-4">
      <h2 className="text-2xl font-bold">Administración de Connect</h2>
      <GestionReferencias />
    {esAdmin && <details className="rounded-xl border p-3">
      <summary className="font-bold">Asignar población a un almacén comprador</summary>
      {almacenes.map(a=><form key={a.usuario_id} className="mt-3 space-y-2" onSubmit={e=>{
        e.preventDefault()
        const form=new FormData(e.currentTarget)
        void ejecutar('h360_asignar_poblacion',{p_id:a.usuario_id,p_poblacion:String(form.get('poblacion') || '')})
      }}>
        <label>{a.nombre}<input className={input} name="poblacion" placeholder="Población" required /></label>
        <button className={boton} disabled={busy}>Guardar población</button>
      </form>)}
    </details>}
    {esAdmin && <section className="space-y-3">
      <h2 className="text-xl font-bold">Validación de almacenes compradores</h2>
      {almacenes.length === 0 && <p>No hay solicitudes de almacenes.</p>}
      {almacenes.map(a => <article key={a.usuario_id} className="rounded-xl border p-3">
        <p>{a.nombre} · {a.estado}</p>
        <div className="mt-2 flex gap-2">
          <button className={boton} disabled={busy} onClick={() => void ejecutar('h360_revisar_almacen', { p_id: a.usuario_id, p_estado: 'aprobado' })}>Aprobar</button>
          <button className="rounded-xl border px-3 py-2" disabled={busy} onClick={() => void ejecutar('h360_revisar_almacen', { p_id: a.usuario_id, p_estado: 'suspendido' })}>Suspender</button>
        </div>
      </article>)}
    </section>}
    {esAdmin && <section className="space-y-3">
      <h2 className="text-xl font-bold">Validación de productores</h2>
      {productores.length === 0 && <p>No hay solicitudes de productores.</p>}
      {productores.map(p => <article key={p.usuario_id} className="rounded-xl border p-3">
        <p>{p.nombre} · {p.estado}</p>
        <div className="mt-2 flex gap-2">
          <button className={boton} disabled={busy} onClick={() => void ejecutar('h360_revisar_productor', { p_id: p.usuario_id, p_estado: 'aprobado' })}>Aprobar</button>
          <button className="rounded-xl border px-3 py-2" disabled={busy} onClick={() => void ejecutar('h360_revisar_productor', { p_id: p.usuario_id, p_estado: 'suspendido' })}>Suspender</button>
        </div>
      </article>)}
    </section>}

      <h3 className="font-bold">Ofertas publicadas</h3>
      {ofertas.length === 0 && <p>No hay ofertas publicadas.</p>}
      {ofertas.map(o=><article key={o.id} className="rounded-xl border p-3"><strong>{o.producto} {o.variedad}</strong><p>{o.municipio} · {o.cantidad_kg} kg · {o.precio_kg} €/kg</p></article>)}
    </section>}
    {esProductor && <section className="space-y-4">
      <div hidden={seccion!=='publicar'}>
      <h2 className="text-2xl font-bold">Mi espacio de productor</h2>
      <p>{productor?.nombre} · Aprobado</p>
    <form className="space-y-3 rounded-2xl bg-slate-50 p-4" onSubmit={e => {
      e.preventDefault()
      if (!municipio.trim() || (zonaOrigen && zonaDe(municipio)?.nombre !== zonaOrigen)) {
        setMensaje('Revisa el municipio y la zona seleccionada.'); return
      }
      void ejecutar('h360_guardar_oferta', { p_producto: producto, p_variedad: variedad, p_municipio: municipio, p_kg: Number(kg), p_precio: Number(precio), p_publicar: true, p_id: editId }, true)
    }}>
      <h2 className="text-xl font-bold">{editId ? 'Editar oferta' : 'Publicar producción'}</h2>
      <FotoProduccion key={editId || 'nueva'} onFoto={setFoto} onSugerencia={(p,v)=>{setProducto(p);setVariedad('');setSugeridas(v)}} />
      {sugeridas.length > 0 && <label>Variedades del catálogo<select className={input} value={variedad} onChange={e=>setVariedad(e.target.value)}>
        <option value="">Selecciona o escribe la variedad</option>{[...new Set(sugeridas)].map(v=><option key={v}>{v}</option>)}
      </select></label>}
      <label>Producto<input className={input} value={producto} onChange={e => setProducto(e.target.value)} required /></label>
      <ReferenciaMercado producto={producto} />
      <label>Variedad<input className={input} value={variedad} onChange={e => setVariedad(e.target.value)} /></label>
      <label className="block">Zona de origen
        <select className={input} value={zonaOrigen} onChange={e => setZonaOrigen(e.target.value)}>
          <option value="">Sin zona / municipio no listado</option>{zonas.map(z=><option key={z.nombre}>{z.nombre}</option>)}
        </select>
      </label>
      <label className="block">Municipio de origen
        <input className={input} list="municipios-connect" value={municipio} onChange={e => {
          setMunicipio(e.target.value); setZonaOrigen(zonaDe(e.target.value)?.nombre || '')
        }} required />
        <datalist id="municipios-connect">{municipios.map(m=><option key={m} value={m} />)}</datalist>
      </label>
      <label>Cantidad (kg)<input className={input} type="number" step="0.001" min="0.001" value={kg} onChange={e => setKg(e.target.value)} required /></label>
      <label>Precio (€/kg)<input className={input} type="number" step="0.0001" min="0.0001" value={precio} onChange={e => setPrecio(e.target.value)} required /></label>
      <button className={boton} disabled={busy}>{editId ? 'Guardar cambios' : 'Publicar oferta'}</button>
      {editId && <button type="button" className="ml-3 underline" onClick={() => { setEditId(null); setFoto(null); setZonaOrigen(''); setSugeridas([]); setProducto(''); setVariedad(''); setMunicipio(''); setKg(''); setPrecio('') }}>Cancelar</button>}
    </form>

      </div>
      <div hidden={seccion!=='solicitudes'}><ComprasConnect modo="productor" /></div>
      <div hidden={seccion!=='ofertas'}>
      <h3 className="text-xl font-bold">Mis producciones</h3>
      {ofertas.length === 0 && <p>Aún no has publicado producciones.</p>}
      {ofertas.map(o=><article key={o.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {fotos[o.id] && <img src={fotos[o.id]} alt={'Producción de '+o.producto} className="mb-3 h-40 w-full rounded-xl object-cover" />}
        {fechasFlash[o.id] && <EtiquetaFlash fin={fechasFlash[o.id]} />}
        <h3 className="text-xl font-black text-green-900">{o.producto} {o.variedad}</h3>
        <p>{o.municipio} · {o.cantidad_kg} kg · {o.precio_kg} €/kg</p><p>{o.estado}</p>
        {flashDisponible && o.estado==='publicada' && <ConfigurarFlash id={o.id} fin={fechasFlash[o.id]} onCambio={()=>void cargar().catch(e=>setMensaje(String(e.message)))} />}
        <div className="mt-2 flex gap-4">
          <button type="button" className="underline" onClick={()=>editar(o)}>Editar</button>
          <button type="button" disabled={busy} className="text-red-700 underline" onClick={()=>void ejecutar('h360_retirar_oferta',{p_id:o.id})}>Retirar</button>
        </div>
      </article>)}
      </div>
    </section>}
    {esComprador && <section className="space-y-4">
      <div hidden={seccion!=='mercado'}>
      <h2 className="text-2xl font-bold">Buscar producciones</h2>
      <p>{almacenConnect?.nombre} · Almacén comprador aprobado</p>
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Buscar producto o variedad" className={input+' flex-1 min-w-0'} placeholder="Producto o variedad" value={busqueda} onChange={e=>setBusqueda(e.target.value)} />
        <BusquedaVoz onTexto={setBusqueda} />
        {busqueda && <button type="button" className="rounded-xl border px-3 py-2" onClick={()=>setBusqueda('')}>Limpiar</button>}
      </div>
      <p>Las ofertas se ordenan por cercanía desde la población asignada a tu empresa.</p>
      {origenComprador ? <label className="block">Distancia desde {poblacionComprador}
        <select className={input} value={radio} onChange={e=>setRadio(Number(e.target.value))}>
          <option value={0}>Todas las distancias</option>
          {[25,50,100,200,500].map(k=><option key={k} value={k}>{k} km</option>)}
        </select>
      </label> : <p className="text-sm">Tu población aún no está asociada a una zona. Administración puede revisarla.</p>}
      <p className="text-sm">Distancias orientativas en línea recta entre centros de zona. Las ofertas sin zona reconocida quedan al final.</p>
      <div className="flex flex-wrap gap-2">
        {['todas','flash','frutas','verduras','tubérculos','otros'].map(f=><button type="button" key={f} aria-pressed={filtro===f} onClick={()=>setFiltro(f)} className={'rounded-full border px-4 py-2 font-semibold '+(filtro===f?'bg-green-700 text-white':'bg-white text-green-900')}><span aria-hidden="true">{({todas:'▦',flash:'⚡',frutas:'🍎',verduras:'🥬','tubérculos':'🥔',otros:'📦'} as Record<string,string>)[f]}</span> {f}</button>)}
      </div>
      <p className="text-sm">La disponibilidad se actualiza cada 30 segundos mientras esta pantalla está abierta.</p>
      {!flashDisponible && <p role="status" className="text-sm text-slate-600">Promociones flash pendientes de configuración.</p>}
      <h3 className="font-bold">{visibles.filter(o=>coincideCategoria(o,filtro,fechasFlash,ahora)).length} ofertas encontradas</h3>
      {visibles.filter(o=>coincideCategoria(o,filtro,fechasFlash,ahora)).length === 0 && <p>No hay ofertas que coincidan.</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {visibles.filter(o=>coincideCategoria(o,filtro,fechasFlash,ahora)).map(o=><article key={o.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {fotos[o.id] ? <img src={fotos[o.id]} alt={'Producción de '+o.producto} className="h-44 w-full object-cover" /> :
          <div className="flex h-28 items-center justify-center bg-green-50 text-5xl" aria-label="Sin fotografía">🌱</div>}
        <div className="space-y-2 p-4">
        {fechasFlash[o.id] && <EtiquetaFlash fin={fechasFlash[o.id]} />}
        <h3 className="text-xl font-black text-green-900">{o.producto} {o.variedad}</h3>
        <p className="text-2xl font-black text-green-700">{Number(o.precio_kg).toLocaleString('es-ES')} €/kg</p>
        <p className="text-sm text-slate-600">📍 {o.municipio}{distanciaOferta(o) !== null ? ' · ≈ '+distanciaOferta(o)+' km' : ''}</p>
        <p className="font-semibold">{Number(o.cantidad_kg).toLocaleString('es-ES')} kg disponibles</p>
        <ComprasConnect modo="solicitar" ofertaId={o.id} producto={o.producto+' '+o.variedad} disponible={o.cantidad_kg} precio={o.precio_kg} onCambio={()=>void cargar().catch(e=>setMensaje(String(e.message)))} />
        </div>
      </article>)}
      </div>
      </div>
      <div hidden={seccion!=='solicitudes'}><ComprasConnect modo="comprador" /></div>
    </section>}

  </main>
}









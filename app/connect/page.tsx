'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabaseClient'
import BusquedaVoz from '@/components/connect/BusquedaVoz'
import { zonas, zonaDe, distancia } from '@/lib/connectGeografia'
import FotoProduccion from '@/components/connect/FotoProduccion'
import ReferenciaMercado, { GestionReferencias } from '@/components/connect/ReferenciaMercado'

type Productor = { usuario_id: string; nombre: string; estado: string }
type Oferta = { foto_path?: string | null; id: string; producto: string; variedad: string; municipio: string; cantidad_kg: number; precio_kg: number; estado: string; productor_id: string }
export default function Connect() {
  const [rol, setRol] = useState('')
  const [productor, setProductor] = useState<Productor | null>(null)
  const [almacenConnect, setAlmacenConnect] = useState<Productor | null>(null)
  const [almacenes, setAlmacenes] = useState<Productor[]>([])
  const [productores, setProductores] = useState<Productor[]>([])
  const [ofertas, setOfertas] = useState<Oferta[]>([])
  const [nombre, setNombre] = useState('')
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
  const [zonaComprador, setZonaComprador] = useState('')
  const [radio, setRadio] = useState(100)
  const [zonaOrigen, setZonaOrigen] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [municipioFiltro, setMunicipioFiltro] = useState('')
  const origenComprador = zonaDe(zonaComprador)
  const distanciaOferta = (o: Oferta) => {
    const origen = zonaDe(o.municipio)
    return origenComprador && origen ? distancia(origenComprador, origen) : null
  }
  const visibles = ofertas.filter(o => [o.producto, o.variedad, o.municipio].join(' ').toLocaleLowerCase('es').includes(busqueda.toLocaleLowerCase('es'))
    && (!municipioFiltro || o.municipio === municipioFiltro)
    && (!origenComprador || distanciaOferta(o) === null || distanciaOferta(o)! <= radio))
    .sort((a,b) => origenComprador ? (distanciaOferta(a) ?? 99999) - (distanciaOferta(b) ?? 99999) : 0)
  const municipios = [...new Set([...zonas.flatMap(z => z.municipios), ...ofertas.map(o => o.municipio)])].sort((a,b) => a.localeCompare(b, 'es'))

  async function cargar() {
    const { data: r, error: er } = await supabase.rpc('h360_rol')
    if (er || typeof r !== 'string' || !r) throw new Error('No se pudo verificar el acceso a Connect.')
    setRol(r)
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
    const comprador = a && (a as Productor).estado === 'aprobado'
    if (admin || comprador || (p && (p as Productor).estado === 'aprobado')) {
      const { data, error } = await supabase.rpc('h360_listar_ofertas', { p_propias: !admin && !comprador })
      if (error) throw new Error(error.message)
      const lista = (data || []) as Oferta[]
      setOfertas(lista)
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
  return <main className="mx-auto max-w-4xl space-y-5 px-4 py-8 pb-24">
    <h1 className="text-3xl font-black text-green-800">Hortofrut360 Connect</h1>
    <p>Producciones en origen para profesionales.</p>
    <p className="text-xs text-green-800">Connect · versión fotos y zonas 2</p>
    {loaded && rol && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div className="rounded-2xl bg-green-50 p-4"><p className="text-sm text-green-900">Ofertas visibles</p><p className="text-2xl font-black text-green-800">{ofertas.length}</p></div>
      {['admin','superadmin'].includes(rol) && <div className="rounded-2xl bg-orange-50 p-4"><p className="text-sm">Solicitudes pendientes</p><p className="text-2xl font-black">{productores.filter(p => p.estado === 'pendiente').length}</p></div>}
      {productor && <div className="rounded-2xl bg-slate-50 p-4"><p className="text-sm">Estado de productor</p><p className="font-bold">{productor.estado}</p></div>}
    </div>}
    {['admin','superadmin'].includes(rol) && <GestionReferencias />}
    {mensaje && <p role="status" className="rounded-xl bg-amber-50 p-3">{mensaje}</p>}
    {!loaded && <p>Cargando…</p>}
    {loaded && ['cliente','productor'].includes(rol) && !productor && <form className="space-y-3 rounded-2xl bg-slate-50 p-4" onSubmit={e => { e.preventDefault(); void ejecutar('h360_productor_solicitar', { p_nombre: nombre }) }}>
      <h2 className="text-xl font-bold">Solicitar acceso como productor</h2>
      <label>Nombre de empresa<input className={input} value={nombre} onChange={e => setNombre(e.target.value)} required minLength={2} maxLength={200} /></label>
      <button className={boton} disabled={busy}>Enviar solicitud</button>
    </form>}
    {loaded && ['cliente','almacen'].includes(rol) && !almacenConnect && <form className="space-y-3 rounded-2xl bg-slate-50 p-4" onSubmit={e => {
      e.preventDefault(); void ejecutar('h360_almacen_solicitar', { p_nombre: nombre })
    }}>
      <h2 className="text-xl font-bold">Solicitar acceso como almacén comprador</h2>
      <label>Empresa<input className={input} value={nombre} onChange={e => setNombre(e.target.value)} required minLength={2} maxLength={200} /></label>
      <button className={boton} disabled={busy}>Enviar solicitud</button>
    </form>}
    {almacenConnect && <p>Almacén Connect · {almacenConnect.nombre} · {almacenConnect.estado}</p>}
    {['admin','superadmin'].includes(rol) && <section className="space-y-3">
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
    {productor && <p>Productor {productor.nombre} · {productor.estado}</p>}
    {['admin','superadmin'].includes(rol) && <section className="space-y-3">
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
    {productor?.estado === 'aprobado' && !['admin','superadmin','almacen'].includes(rol) && <form className="space-y-3 rounded-2xl bg-slate-50 p-4" onSubmit={e => {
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
    </form>}
    <section className="space-y-3"><h2 className="text-xl font-bold">Ofertas de origen</h2>
      {ofertas.length === 0 && <p>No hay ofertas disponibles para esta cuenta.</p>}
      <div className="space-y-2 rounded-xl border p-3">
        <label className="block">Zona del comprador
          <select className={input} value={zonaComprador} onChange={e=>setZonaComprador(e.target.value)}>
            <option value="">Todas las zonas</option>{zonas.map(z=><option key={z.nombre}>{z.nombre}</option>)}
          </select>
        </label>
        {zonaComprador && <label className="block">Radio aproximado
          <select className={input} value={radio} onChange={e=>setRadio(Number(e.target.value))}>
            {[25,50,100,200,500].map(k=><option key={k} value={k}>{k} km</option>)}
          </select>
        </label>}
        <p className="text-sm">Las ofertas sin zona reconocida quedan al final. Distancias orientativas entre centros de zona, en línea recta.</p>
        <BusquedaVoz onTexto={setBusqueda} />
      </div>
      {ofertas.length > 0 && <div className="grid gap-2 sm:grid-cols-2">
        <input aria-label="Buscar producto o variedad" className={input} placeholder="Buscar producto o variedad" value={busqueda} onChange={e => setBusqueda(e.target.value)} />
        <select aria-label="Filtrar por municipio" className={input} value={municipioFiltro} onChange={e => setMunicipioFiltro(e.target.value)}>
          <option value="">Todos los municipios</option>{municipios.map(m => <option key={m}>{m}</option>)}
        </select>
      </div>}
      {ofertas.length > 0 && visibles.length === 0 && <p>No hay resultados para estos filtros.</p>}
      {visibles.map(o => <article key={o.id} className="rounded-2xl border p-4">
        {fotos[o.id] && <img src={fotos[o.id]} alt={'Producción de '+o.producto} className="mb-3 h-40 w-full rounded-xl object-cover" />}
        <h3 className="font-bold">{o.producto} {o.variedad}</h3>
        {distanciaOferta(o) !== null && <p>≈ {distanciaOferta(o)} km entre centros de zona</p>}
        <p>{o.municipio} · {o.cantidad_kg} kg · {o.precio_kg} €/kg</p>
        <p>{o.estado}</p>
        {productor?.estado === 'aprobado' && o.productor_id === productor.usuario_id && <div className="mt-2 flex gap-4">
          <button type="button" className="underline" onClick={() => editar(o)}>Editar</button>
          <button disabled={busy} className="text-red-700 underline" onClick={() => void ejecutar('h360_retirar_oferta', { p_id: o.id })}>Retirar</button>
        </div>}
      </article>)}
    </section>
    <Link href="/espacios" className="text-green-800 underline">Volver a mis espacios</Link>
  </main>
}

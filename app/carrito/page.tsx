'use client'

import { avisar as alert, avisarAlLlegar } from '@/lib/avisosApp'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'

import MobileLayout
  from '@/components/layout/MobileLayout'

import BottomNav
  from '@/components/layout/BottomNav'

import { useCartStore }
  from '@/store/cartStore'

import { supabase }
  from '@/lib/supabaseClient'
import { validarPerfilAntesDePedido } from './validarPerfilPedido'

type MetodoPago = 'tarjeta' | 'contra_entrega' | 'aplazado'
type DireccionEntrega = { id: string; alias: string; direccion: string; codigo_postal: string; localidad: string; provincia: string; pais: string; indicaciones: string; predeterminada: boolean }
type Modalidades = {
  autorizado: boolean
  tarjeta: boolean
  contra_entrega: boolean
  aplazado: boolean
  predeterminado: MetodoPago | null
}

function modalidadesValidas(value: unknown): value is Modalidades {
  if (!value || typeof value !== 'object') return false
  const datos = value as Record<string, unknown>
  return typeof datos.autorizado === 'boolean'
    && typeof datos.tarjeta === 'boolean'
    && typeof datos.contra_entrega === 'boolean'
    && typeof datos.aplazado === 'boolean'
    && (datos.predeterminado === null
      || datos.predeterminado === 'tarjeta'
      || datos.predeterminado === 'contra_entrega'
      || datos.predeterminado === 'aplazado')
}

export default function CarritoPage() {

  const [sesionVerificada, setSesionVerificada] = useState<boolean | null>(null)
  const [modalidades, setModalidades] = useState<Modalidades | null>(null)
  const [metodoPago, setMetodoPago] = useState<MetodoPago | ''>('')
  const [errorModalidades, setErrorModalidades] = useState('')
  const [procesando, setProcesando] = useState(false)
  const enCurso = useRef(false)
  const importeConfirmado = useRef<number | null>(null)
  const reintentoPrecio = useRef(false)
  const [cambioPrecio, setCambioPrecio] = useState<{ anterior: number; nuevo: number } | null>(null)
  const [direccionesEntrega, setDireccionesEntrega] = useState<DireccionEntrega[]>([])
  const [direccionEntregaId, setDireccionEntregaId] = useState('')
  const [cargandoDirecciones, setCargandoDirecciones] = useState(true)
  const [errorDirecciones, setErrorDirecciones] = useState('')

  const items = useCartStore(
    (state) => state.items
  )

  const removeItem = useCartStore(
    (state) => state.removeItem
  )

  const clearCart = useCartStore(
    (state) => state.clearCart
  )

  const setItems = useCartStore(
    (state) => state.setItems
  )

  const setQuantity = useCartStore(
    (state) => state.setQuantity
  )

  const total = items.reduce(

    (acc, item) =>

      acc + item.precio * item.cantidad,

    0

  )

  const hayCantidadSobreStock = items.some(item =>
    item.stock !== undefined && Number.isFinite(item.stock) && item.cantidad > Math.floor(item.stock)
  )

  useEffect(() => {
    let vigente = true
    async function verificarSesion() {
      const { data } = await supabase.auth.getUser()
      if (vigente) setSesionVerificada(Boolean(data.user))
    }
    void verificarSesion()
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (vigente) setSesionVerificada(Boolean(session?.user))
    })
    return () => { vigente = false; subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    let activo = true
    async function actualizarPreciosCliente() {
      if (sesionVerificada !== true || items.length === 0) return
      const { data, error } = await supabase.rpc('frutall_mis_precios')
      if (!activo || error || !Array.isArray(data)) return
      const precios = new Map<string, number>()
      for (const fila of data as { producto_id?: unknown; precio?: unknown }[]) {
        const precio = Number(fila.precio)
        if (typeof fila.producto_id === 'string' && Number.isFinite(precio) && precio > 0) {
          precios.set(fila.producto_id, precio)
        }
      }
      let cambio = false
      const actualizados = items.map(item => {
        const precio = precios.get(item.id)
        if (precio === undefined || precio === item.precio) return item
        cambio = true
        return { ...item, precio }
      })
      if (cambio) setItems(actualizados)
    }
    void actualizarPreciosCliente()
    return () => { activo = false }
  }, [items, setItems, sesionVerificada])

  useEffect(() => {
    let activo = true
    async function cargarModalidades() {
      const { data, error } = await supabase.rpc('frutall_mis_modalidades')
      if (!activo) return
      if (error || !modalidadesValidas(data)) {
        console.error('No se pudieron consultar las modalidades de pago', error)
        setErrorModalidades('No se pudieron consultar las modalidades de pago. Inicia sesión e inténtalo de nuevo.')
        return
      }
      // Interruptor global de tarjeta: se ignora la modalidad aunque el servidor la devuelva.
      const tarjetaHabilitada = process.env.NEXT_PUBLIC_FRUTALL_TARJETA_HABILITADA === 'true'
      const permitidas: Modalidades = tarjetaHabilitada ? data : {
        ...data,
        tarjeta: false,
        predeterminado: data.predeterminado === 'tarjeta' ? null : data.predeterminado
      }
      setModalidades(permitidas)
      setMetodoPago(permitidas.predeterminado && permitidas[permitidas.predeterminado] ? permitidas.predeterminado : '')
    }
    void cargarModalidades()
    return () => { activo = false }
  }, [])

  useEffect(() => {
    let activo = true
    async function cargarDireccionesEntrega() {
      const { data, error } = await supabase.rpc('frutall_cuenta_empresa')
      if (!activo) return
      if (error || !data || typeof data !== 'object') {
        setErrorDirecciones('No se pudieron cargar las direcciones. Actualiza la app y guarda al menos una en Cuenta.')
        setCargandoDirecciones(false)
        return
      }
      const filas = (data as { direcciones?: unknown }).direcciones
      const direcciones = Array.isArray(filas) ? filas as DireccionEntrega[] : []
      setDireccionesEntrega(direcciones)
      setDireccionEntregaId(actual => direcciones.some(item => item.id === actual)
        ? actual
        : direcciones.find(item => item.predeterminada)?.id || direcciones[0]?.id || '')
      setErrorDirecciones('')
      setCargandoDirecciones(false)
    }
    void cargarDireccionesEntrega()
    return () => { activo = false }
  }, [])

  async function pagar() {
    if (enCurso.current || items.length === 0 || hayCantidadSobreStock || !metodoPago || !direccionEntregaId || !modalidades?.autorizado || !modalidades[metodoPago]) return
    enCurso.current = true
    setProcesando(true)
    try {
      const validacion = await validarPerfilAntesDePedido()
      if (validacion.estado === 'incompleto') {
        window.location.assign('/cuenta?perfil=incompleto')
        return
      }
      if (validacion.estado !== 'valido') {
        alert('No se pudieron verificar tu sesión y tus datos comerciales.')
        return
      }
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
      const accessToken = sessionData.session?.access_token
      if (sessionError || !accessToken || sessionData.session?.user.id !== validacion.usuarioId) {
        alert('Debes iniciar sesión de nuevo')
        return
      }
      const cantidades = new Map<string, number>()
      for (const item of items) {
        cantidades.set(item.id, (cantidades.get(item.id) ?? 0) + item.cantidad)
      }
      const lineas = Array.from(cantidades, ([producto_id, cantidad]) => ({ producto_id, cantidad }))
      const contenido = JSON.stringify({ usuario: validacion.usuarioId, metodoPago, direccionEntregaId, lineas })
      const almacenada = sessionStorage.getItem('frutall-solicitud-pedido')
      const anterior: unknown = almacenada ? JSON.parse(almacenada) : null
      const registro = anterior && typeof anterior === 'object'
        && 'contenido' in anterior && anterior.contenido === contenido
        && 'id' in anterior && typeof anterior.id === 'string'
        ? { contenido, id: anterior.id }
        : { contenido, id: crypto.randomUUID() }
      sessionStorage.setItem('frutall-solicitud-pedido', JSON.stringify(registro))

      const aceptadoCents = importeConfirmado.current
        ?? items.reduce((acc, item) => acc + Math.round(item.precio * 100) * item.cantidad, 0)
      const { data: pedido, error } = await supabase.rpc('frutall_crear_pedido_con_entrega', {
        p_solicitud_id: registro.id,
        p_metodo_pago: metodoPago,
        p_lineas: lineas,
        p_total_aceptado_cents: aceptadoCents,
        p_direccion_entrega_id: direccionEntregaId
      })
      if (!error && pedido?.ok === false && pedido.code === 'price_changed'
        && Number.isSafeInteger(pedido.total_cents) && pedido.total_cents > 0) {
        setCambioPrecio({ anterior: aceptadoCents, nuevo: pedido.total_cents })
        reintentoPrecio.current = false
        return
      }
      if (error || !pedido || pedido.ok !== true || typeof pedido.pedido_id !== 'string'
        || !Number.isSafeInteger(pedido.total_cents) || pedido.total_cents <= 0) {
        console.error('No se pudo crear el pedido', error)
        alert('No se pudo validar el pedido. Comprueba los productos y tus modalidades autorizadas.')
        return
      }
      importeConfirmado.current = null
      setCambioPrecio(null)

      if (metodoPago === 'tarjeta') {
        const response = await fetch('/api/create-checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({ pedidoId: pedido.pedido_id, totalCentsAceptado: pedido.total_cents })
        })
        const data = await response.json()
        if (!response.ok || typeof data?.url !== 'string') {
          if (data?.code === 'price_changed') {
            sessionStorage.removeItem('frutall-solicitud-pedido')
            importeConfirmado.current = null
            if (Number.isSafeInteger(data.totalCents)) {
              setCambioPrecio({ anterior: pedido.total_cents, nuevo: data.totalCents })
              return
            }
            // Re-validate once with a new request id so the server reports the new total.
            if (!reintentoPrecio.current) {
              reintentoPrecio.current = true
              setTimeout(() => { void pagar() }, 0)
              return
            }
            reintentoPrecio.current = false
          }
          alert(typeof data?.error === 'string' ? data.error : 'No se pudo iniciar el pago')
          return
        }
        sessionStorage.removeItem('frutall-solicitud-pedido')
        clearCart()
        window.location.assign(data.url)
        return
      }

      const response = await fetch('/api/send-whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ pedidoId: pedido.pedido_id })
      })
      if (!response.ok) {
        console.error('No se pudo notificar el pedido', response.status)
        avisarAlLlegar('Pedido registrado, pero no se pudo enviar la notificación. Contacta con Hortofrut360.', 'error')
      } else {
        avisarAlLlegar('Pedido realizado', 'exito')
      }
      sessionStorage.removeItem('frutall-solicitud-pedido')
      clearCart()
      window.location.assign('/pedidos')
    } catch (error) {
      console.error('Error al formalizar el pedido', error)
      alert('No se pudo completar la operación. Puedes volver a intentarlo.')
    } finally {
      enCurso.current = false
      setProcesando(false)
    }
  }

  if (sesionVerificada !== true) {
    return <MobileLayout>
      <main className="mx-auto min-h-[65vh] max-w-xl px-5 py-16 text-center">
        <h1 className="text-3xl font-black">Tu carrito</h1>
        <p className="mt-3 text-gray-600">Inicia sesión para consultar tus precios y continuar con la compra.</p>
        <Link href="/login" className="mt-6 inline-flex rounded-2xl bg-green-700 px-6 py-3 font-black text-white">Iniciar sesión</Link>
      </main>
      <BottomNav />
    </MobileLayout>
  }

  return (

    <MobileLayout>

      <div className="pb-28">

        {/* HEADER */}

        <div
          className="
            bg-gradient-to-b
            from-green-700
            to-green-600
            px-5
            pt-6
            pb-8
            rounded-b-[2rem]
            shadow-lg
          "
        >

          <h1
            className="
              text-4xl
              font-black
              text-white
            "
          >
            Carrito
          </h1>

          <p
            className="
              text-green-100
              mt-2
            "
          >
            Revisa tu pedido antes de finalizar
          </p>

        </div>

        {/* ITEMS */}

        <div
          className="
            p-4
            space-y-4
            -mt-5
          "
        >

          {items.length === 0 && (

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
                  text-gray-500
                  text-lg
                "
              >
                Tu carrito está vacío
              </p>

            </div>

          )}

          {items.map(
            (item, index) => (

              <div
                key={`${item.id}-${index}`}
                className="
                  bg-white
                  rounded-3xl
                  shadow-lg
                  p-5
                "
              >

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
                        text-gray-800
                      "
                    >
                      {item.nombre}
                    </h2>

                    <div
                      className="
                        mt-2
                        space-y-1
                      "
                    >

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-gray-500">Cantidad{item.unidad ? ` (${item.unidad})` : ''}</p>
                        <div className="flex items-center gap-3 rounded-xl bg-gray-100 p-1">
                          <button type="button" aria-label={`Reducir cantidad de ${item.nombre}`} disabled={procesando || item.cantidad <= 1} onClick={() => setQuantity(item.id, item.cantidad - 1)} className="h-9 w-9 rounded-lg bg-white font-black shadow-sm disabled:opacity-40">−</button>
                          <span aria-live="polite" className="min-w-8 text-center font-bold">{item.cantidad}</span>
                          <button type="button" aria-label={`Aumentar cantidad de ${item.nombre}`} disabled={procesando || (item.stock !== undefined && Number.isFinite(item.stock) && item.cantidad >= Math.floor(item.stock))} onClick={() => setQuantity(item.id, item.cantidad + 1)} className="h-9 w-9 rounded-lg bg-white font-black shadow-sm disabled:opacity-40">+</button>
                        </div>
                      </div>
                      {item.stock !== undefined && Number.isFinite(item.stock) && item.cantidad > Math.floor(item.stock) && (
                        <p role="alert" className="text-sm font-semibold text-red-700">La cantidad supera el stock registrado. Redúcela para continuar.</p>
                      )}

                    </div>

                  </div>

                  <div className="text-right">

                    <p
                      className="
                        text-2xl
                        font-black
                        text-green-700
                      "
                    >
                      {(
                        item.precio
                        * item.cantidad
                      ).toFixed(2)} €
                    </p>

                    <p
                      className="
                        text-sm
                        text-gray-400
                      "
                    >
                      {item.precio} €{item.unidad ? ` / ${item.unidad}` : ' / unidad'}
                    </p>

                  </div>

                </div>

                <button
                  type="button"
                  disabled={procesando}
                  onClick={() =>
                    removeItem(item.id)
                  }

                  className="
                    w-full
                    mt-5
                    bg-red-500
                    hover:bg-red-600
                    disabled:cursor-not-allowed
                    disabled:opacity-50
                    text-white
                    py-3
                    rounded-2xl
                    font-bold
                  "
                >

                  Eliminar

                </button>

              </div>

            )
          )}

          {/* TOTAL */}

          {items.length > 0 && (

            <div
              className="
                bg-white
                rounded-3xl
                shadow-lg
                p-6
              "
            >

              <div
                className="
                  flex
                  justify-between
                  items-center
                "
              >

                <span
                  className="
                    text-2xl
                    font-black
                  "
                >
                  Total estimado
                </span>

                <span
                  className="
                    text-3xl
                    font-black
                    text-green-700
                  "
                >
                  {total.toFixed(2)} €
                </span>

              </div>

              <p className="text-sm text-gray-500 mt-2">
                El precio final se calcula al validar el pedido.
              </p>
              {hayCantidadSobreStock && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800">Hay cantidades superiores al stock guardado. Ajusta los artículos antes de formalizar el pedido.</p>}
              {errorModalidades && <p role="alert" className="text-red-700 mt-4">{errorModalidades}</p>}
              <label htmlFor="direccion-entrega-pedido" className="mt-4 block font-bold">Dirección de entrega</label>
              {errorDirecciones && <p role="alert" className="mt-2 text-sm text-red-700">{errorDirecciones} <a href="/cuenta" className="font-bold underline">Gestionar direcciones</a></p>}
              <select id="direccion-entrega-pedido" value={direccionEntregaId} onChange={event => setDireccionEntregaId(event.currentTarget.value)} disabled={procesando || cargandoDirecciones || !direccionesEntrega.length} className="mt-2 w-full rounded-xl border bg-white p-3 disabled:opacity-60">
                <option value="">{cargandoDirecciones ? 'Cargando direcciones…' : 'Selecciona un establecimiento'}</option>
                {direccionesEntrega.map(direccion => <option key={direccion.id} value={direccion.id}>{direccion.alias}{direccion.predeterminada ? ' · Principal' : ''} — {[direccion.direccion, direccion.localidad].filter(Boolean).join(', ')}</option>)}
              </select>
              {!cargandoDirecciones && !errorDirecciones && !direccionesEntrega.length && <p className="mt-2 text-sm text-amber-900">Añade una dirección de entrega en <a href="/cuenta" className="font-bold underline">Mi Cuenta</a> para continuar.</p>}
              {direccionEntregaId && direccionesEntrega.find(direccion => direccion.id === direccionEntregaId)?.indicaciones && <p className="mt-2 text-sm text-gray-600">Indicaciones: {direccionesEntrega.find(direccion => direccion.id === direccionEntregaId)?.indicaciones}</p>}
              {cambioPrecio && (
                <div role="alert" className="mt-4 border border-amber-500 rounded-xl p-3 text-sm">
                  <p>
                    El importe ha cambiado: de {(cambioPrecio.anterior / 100).toFixed(2)} € a{' '}
                    {(cambioPrecio.nuevo / 100).toFixed(2)} €. No se ha realizado ningún cobro.
                  </p>
                  <button
                    disabled={procesando}
                    className="mt-2 mr-2 border rounded-lg px-3 py-1"
                    onClick={() => {
                      importeConfirmado.current = cambioPrecio.nuevo
                      setCambioPrecio(null)
                      void pagar()
                    }}
                  >Confirmar nuevo importe</button>
                  <button
                    className="mt-2 border rounded-lg px-3 py-1"
                    onClick={() => { importeConfirmado.current = null; setCambioPrecio(null) }}
                  >Cancelar</button>
                </div>
              )}
              {modalidades && !modalidades.autorizado && (
                <p role="alert" className="text-red-700 mt-4">Tu cuenta no está autorizada para realizar pedidos. Contacta con Hortofrut360.</p>
              )}
              {modalidades?.autorizado && !modalidades.tarjeta && !modalidades.contra_entrega && !modalidades.aplazado && (
                <p role="alert" className="text-red-700 mt-4">No tienes modalidades de pago autorizadas. Contacta con Hortofrut360.</p>
              )}
              {modalidades?.autorizado && (modalidades.tarjeta || modalidades.contra_entrega || modalidades.aplazado) && (
                <>
                  <label htmlFor="metodo-pago" className="block font-bold mt-4">Forma de pago</label>
                  <select id="metodo-pago" value={metodoPago}
                    onChange={event => setMetodoPago(event.target.value as MetodoPago | '')}
                    disabled={procesando} className="w-full border rounded-xl p-3 mt-2">
                    <option value="">Selecciona una modalidad</option>
                    {modalidades.tarjeta && <option value="tarjeta">Tarjeta anticipada</option>}
                    {modalidades.contra_entrega && <option value="contra_entrega">Contra entrega</option>}
                    {modalidades.aplazado && <option value="aplazado">Pago aplazado</option>}
                  </select>
                  <button onClick={pagar} disabled={!metodoPago || !direccionEntregaId || cargandoDirecciones || procesando || hayCantidadSobreStock}
                    className="w-full mt-4 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white py-4 rounded-2xl font-black text-lg">
                    {procesando ? 'Validando pedido…' : 'Formalizar pedido'}
                  </button>
                </>
              )}

            </div>

          )}

        </div>

      </div>

      <BottomNav />

    </MobileLayout>

  )

}

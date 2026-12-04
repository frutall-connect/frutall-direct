'use client'

import Header
  from '@/components/layout/Header'

import BottomNav
  from '@/components/layout/BottomNav'

import { useEffect, useState }
  from 'react'

import { supabase }
  from '@/lib/supabaseClient'

import AdminGuard
  from '@/components/auth/AdminGuard'

export default function AlmacenPage() {

  const [pedidos, setPedidos] =
    useState<{
      id: string
      created_at: string
      estado: string
      total: number
      metodo_pago: string
      pagado: boolean
      lineas_pedido: { nombre_producto: string; cantidad: number; subtotal: number }[]
    }[]>([])

  const [errorPedidos, setErrorPedidos] = useState('')

  const [historial, setHistorial] = useState<Record<string, {
    estado_anterior: string | null
    estado_nuevo: string | null
    responsable_id: string | null
    responsable: string | null
    creado_en: string
  }[]>>({})

  async function verHistorial(id: string) {
    const { data, error } = await supabase.rpc('frutall_historial_pedido', { p_pedido_id: id })
    if (error || !Array.isArray(data)) {
      alert('No se pudo consultar el historial del pedido')
      return
    }
    setHistorial(actual => ({ ...actual, [id]: data }))
  }

  async function cargarPedidos() {

    const { data, error } =
      await supabase
        .rpc('frutall_pedidos_preparables')

    if (error || !Array.isArray(data)) {
      console.error('Error al consultar pedidos autorizados', error)
      setErrorPedidos('No se pudieron consultar los pedidos autorizados para preparación.')
      return
    }
    setErrorPedidos('')
    setPedidos(data)

  }

  useEffect(() => {
    let activo = true
    async function iniciar() {
      const { data, error } = await supabase.rpc('frutall_pedidos_preparables')
      if (!activo) return
      if (error || !Array.isArray(data)) {
        console.error('Error al consultar pedidos autorizados', error)
        setErrorPedidos('No se pudieron consultar los pedidos autorizados para preparación.')
        return
      }
      setPedidos(data)
    }
    void iniciar()
    return () => { activo = false }
  }, [])

  async function cambiarEstado(
    id: string,
    estado: string
  ) {

    const {
      error
    } = await supabase.rpc(
      'frutall_cambiar_estado_pedido',
      { p_pedido_id: id, p_estado: estado }
    )

    if (error) {

      alert(
        error.message || 'No se pudo actualizar el estado del pedido'
      )

      return

    }

    cargarPedidos()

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

  return (

<AdminGuard allow={['admin', 'superadmin', 'almacen']}>

<>

<Header />

    <div
      className="
        min-h-screen
        bg-white
        p-5
        pb-32
      "
    >

      <div
        className="
          mb-8
        "
      >

        <h1
          className="
            text-4xl
            font-black
          "
        >
          Panel Almacén
        </h1>

        <p
          className="
            text-gray-500
            mt-2
          "
        >
          Gestión operativa de pedidos
        </p>

      </div>

      {errorPedidos && <p role="alert" className="text-red-700">{errorPedidos}</p>}
      <div className="space-y-5">

        {pedidos.map((pedido) => (

          <div

            key={pedido.id}

            className="
              bg-white
              rounded-3xl
              shadow-lg
              p-5
            "
          >

            {/* TOP */}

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

                {pedido.estado}

              </div>

            </div>

            <p className="text-sm text-gray-600 mt-2">
              Económico: {pedido.metodo_pago.replace('_', ' ')} ·{' '}
              {pedido.pagado ? 'cobrado' : 'cobro pendiente'}
            </p>

            {/* PRODUCTOS */}

            <div
              className="
                mt-5
                space-y-3
              "
            >

              {pedido.lineas_pedido?.map(

                (
                  linea: { nombre_producto: string; cantidad: number; subtotal: number },
                  index: number
                ) => (

                  <div

                    key={index}

                    className="
                      bg-white
                      rounded-2xl
                      p-3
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

            {/* BOTONES */}

            <div
              className="
                grid
                grid-cols-2
                gap-3
                mt-5
              "
            >

              {['pendiente', 'pagado'].includes(pedido.estado) && <button

                onClick={() =>
                  cambiarEstado(
                    pedido.id,
                    'preparando'
                  )
                }

                className="
                  col-span-2
                  bg-blue-600
                  text-white
                  rounded-2xl
                  py-3
                  font-bold
                "
              >

                Preparando

              </button>}

              {pedido.estado === 'preparando' && <button

                onClick={() =>
                  cambiarEstado(
                    pedido.id,
                    'enviado'
                  )
                }

                className="
                  col-span-2
                  bg-purple-600
                  text-white
                  rounded-2xl
                  py-3
                  font-bold
                "
              >

                Enviado

              </button>}

              {pedido.estado === 'enviado' && <button

                onClick={() =>
                  cambiarEstado(
                    pedido.id,
                    'entregado'
                  )
                }

                className="
                  col-span-2
                  bg-green-700
                  text-white
                  rounded-2xl
                  py-4
                  font-black
                "
              >

                Marcar Entregado

              </button>}

              <button
                onClick={() => void verHistorial(pedido.id)}
                className="col-span-2 border rounded-2xl py-2 text-sm"
              >
                {historial[pedido.id] ? 'Actualizar historial' : 'Ver historial de estados'}
              </button>

              {historial[pedido.id] && (
                <ul className="col-span-2 text-sm text-gray-600 space-y-1">
                  {historial[pedido.id].length === 0 && <li>Sin cambios de estado registrados.</li>}
                  {historial[pedido.id].map((h, i) => (
                    <li key={i}>
                      {new Date(h.creado_en).toLocaleString('es-ES')}: {h.estado_anterior ?? '—'} → {h.estado_nuevo ?? '—'}
                      {' '}({h.responsable ?? (h.responsable_id ? 'usuario' : 'sistema')})
                    </li>
                  ))}
                </ul>
              )}

            </div>

          </div>

        ))}

      </div>
           <BottomNav />

    </div>

  </>

  </AdminGuard>

  )

}
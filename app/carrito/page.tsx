'use client'

import MobileLayout
  from '@/components/layout/MobileLayout'

import BackButton
  from '@/components/ui/BackButton'

import BottomNav
  from '@/components/layout/BottomNav'

import { useCartStore }
  from '@/store/cartStore'

import { supabase }
  from '@/lib/supabaseClient'
import { validarPerfilAntesDePedido } from './validarPerfilPedido'

export default function CarritoPage() {

  const items = useCartStore(
    (state) => state.items
  )

  const removeItem = useCartStore(
    (state) => state.removeItem
  )

  const clearCart = useCartStore(
    (state) => state.clearCart
  )

  const total = items.reduce(

    (acc, item) =>

      acc + item.precio * item.cantidad,

    0

  )

  async function pagar(
    metodoPago: string
  ) {

    console.log('PAGAR CLICK')

    if (items.length === 0) return

    const validacion = await validarPerfilAntesDePedido()

    if (validacion.estado === 'no_autenticado') {
      alert('Debes iniciar sesión')
      return
    }

    if (validacion.estado === 'error_autenticacion') {
      alert('No se pudo verificar tu sesión. Inicia sesión de nuevo e inténtalo.')
      return
    }

    if (validacion.estado === 'error_perfil') {
      alert('No se pudieron consultar tus datos comerciales. Inténtalo de nuevo.')
      return
    }

    if (validacion.estado === 'incompleto') {
      window.location.assign('/cuenta?perfil=incompleto')
      return
    }

    // ===== CREAR PEDIDO =====

    const {
      data: pedidoData,
      error: pedidoError
    } = await supabase

      .from('pedidos')

      .insert([{

        usuario_id: validacion.usuarioId,

        metodo_pago: metodoPago,

        estado: 'pendiente',

        total

      }])

      .select()

      .single()

    console.log(pedidoData)
    console.log(pedidoError)

    if (pedidoError || !pedidoData) {

      console.error(pedidoError)

      alert('Error creando pedido')

      return

    }

    // ===== LINEAS =====

    const lineas = items.map(
      (item) => ({

        pedido_id: pedidoData.id,

        producto_id: item.id,

        nombre_producto: item.nombre,

        precio: item.precio,

        cantidad: item.cantidad,

        subtotal:
          item.precio * item.cantidad

      })
    )

    const { error: lineasError } =
      await supabase

        .from('lineas_pedido')

        .insert(lineas)

    if (lineasError) {

      console.error(lineasError)

      alert('Error creando líneas')

      return

    }

try {

  const waResponse = await fetch(

    '/api/send-whatsapp',

    {

      method: 'POST',

      headers: {

        'Content-Type':
          'application/json'

      },

      body: JSON.stringify({

        pedidoId:
          pedidoData.id,

        total,

        metodoPago

      })

    }

  )

  const waData =
    await waResponse.json()

  console.log(
    'WHATSAPP RESPONSE:',
    waData
  )

} catch (error) {

  console.error(
    'ERROR WHATSAPP:',
    error
  )

}    // ===== PEDIDO SIN PAGO =====

    if (metodoPago === 'pendiente') {

      clearCart()

      alert('Pedido realizado')

      window.location.assign('/pedidos')

      return

    }

    // ===== STRIPE =====

    try {

      const {
        data: sessionData,
        error: sessionError
      } = await supabase.auth.getSession()

      const accessToken =
        sessionData.session?.access_token

      if (
        sessionError
        || !accessToken
        || sessionData.session?.user.id !== validacion.usuarioId
      ) {

        alert('Debes iniciar sesión de nuevo')

        return

      }

      const response = await fetch(

        '/api/create-checkout',

        {

          method: 'POST',

          headers: {

            'Content-Type':
              'application/json',

            Authorization:
              `Bearer ${accessToken}`

          },

          body: JSON.stringify({

            pedidoId:
              pedidoData.id

          })

        }

      )

      console.log(response)

      const text =
        await response.text()

      console.log(text)

      let data = null

      try {

        data = JSON.parse(text)

      } catch {

        console.log(
          'Respuesta no JSON'
        )

      }

      console.log(data)

      if (data?.url) {

        clearCart()

        window.location.assign(data.url)

        return

      }

      if (data?.ok) {

        alert('API funcionando')

        return

      }

      console.log(data)

      alert(
  data?.error ||
  'Error iniciando pago'
)

    } catch (error) {

      console.error(error)

      alert(
        'Fetch Stripe roto'
      )

    }

  }

  return (

    <MobileLayout>

     <BackButton />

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

                      <p className="text-gray-500">
                        📦 {item.envase}
                      </p>

                      <p className="text-gray-500">
                        ⭐ {item.variedad}
                      </p>

                      <p className="text-gray-500">
                        🔢 Cantidad:
                        {' '}
                        {item.cantidad}
                      </p>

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
                      {item.precio}
                      {' '}
                      € unidad
                    </p>

                  </div>

                </div>

                <button

                  onClick={() =>
                    removeItem(item.id)
                  }

                  className="
                    w-full
                    mt-5
                    bg-red-500
                    hover:bg-red-600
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
                  Total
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

              <button

                onClick={() => pagar('tarjeta')}

                className="
                  w-full
                  mt-6
                  bg-black
                  hover:bg-gray-900
                  text-white
                  py-4
                  rounded-2xl
                  font-black
                  text-lg
                "
              >

                Pagar con tarjeta

              </button>

              <button

                onClick={() => pagar('pendiente')}

                className="
                  w-full
                  mt-4
                  bg-green-600
                  hover:bg-green-700
                  text-white
                  py-4
                  rounded-2xl
                  font-black
                  text-lg
                "
              >

                Hacer pedido sin pagar

              </button>

            </div>

          )}

        </div>

      </div>

      <BottomNav />

    </MobileLayout>

  )

}
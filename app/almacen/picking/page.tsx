'use client'

import { useEffect, useState }
  from 'react'

import Header
  from '@/components/layout/Header'

import BottomNav
  from '@/components/layout/BottomNav'

import { supabase }
  from '@/lib/supabaseClient'

export default function PickingPage() {

  const [productos, setProductos] =
    useState<{ nombre: string; cantidad: number; ubicacion: string; tipo: string }[]>([])

  const [preparados, setPreparados] =
  useState<Record<string, boolean>>({})

  const [errorPicking, setErrorPicking] = useState('')

  useEffect(() => {
    type Ubicacion = { codigo?: string; tipo?: string }
    async function cargarPicking() {
      const { data, error } = await supabase.rpc('frutall_picking_autorizado')
      if (error || !Array.isArray(data)) {
        console.error(error)
        setErrorPicking('No se pudieron consultar los pedidos autorizados para preparación.')
        return
      }
      const autorizados = data as { producto_id: string; nombre: string; cantidad: number }[]
      const ubicaciones = new Map<string, Ubicacion>()
      if (autorizados.length > 0) {
        const { data: filas, error: errorUbicaciones } = await supabase
          .from('productos')
          .select('id, ubicaciones ( codigo, tipo )')
          .in('id', autorizados.map((p) => p.producto_id))
        if (errorUbicaciones) console.error(errorUbicaciones)
        for (const fila of (filas ?? []) as unknown as { id: string; ubicaciones: Ubicacion | Ubicacion[] | null }[]) {
          const u = Array.isArray(fila.ubicaciones) ? fila.ubicaciones[0] : fila.ubicaciones
          if (u) ubicaciones.set(fila.id, u)
        }
      }
      const agrupado = new Map<string, { nombre: string; cantidad: number; ubicacion: string; tipo: string }>()
      for (const p of autorizados) {
        const u = ubicaciones.get(p.producto_id)
        const actual = agrupado.get(p.nombre)
        if (actual) actual.cantidad += Number(p.cantidad)
        else agrupado.set(p.nombre, {
          nombre: p.nombre,
          cantidad: Number(p.cantidad),
          ubicacion: u?.codigo || 'SIN UBICACIÓN',
          tipo: u?.tipo || ''
        })
      }
      setErrorPicking('')
      setProductos([...agrupado.values()].sort((a, b) => a.ubicacion.localeCompare(b.ubicacion)))
    }
    void cargarPicking()
  }, [])

function togglePreparado(
  nombre: string
) {

  setPreparados({

    ...preparados,

    [nombre]:
      !preparados[nombre]

  })

}

  return (

    <>

      <Header />

      <main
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
            Picking
          </h1>

          <p
            className="
              text-gray-500
              mt-2
            "
          >
            Preparación agrupada
            de pedidos
          </p>

        </div>

        {errorPicking && <p role="alert" className="text-red-700">{errorPicking}</p>}
        <div className="space-y-4">

          {productos.map(

            (
              producto,
              index
            ) => (

              <div

                key={index}

                className="
                  bg-white
                  rounded-3xl
                  shadow-lg
                  p-6
                  flex
                  justify-between
                  items-center
                "
              >

               <div
  className="
    flex
    items-start
    gap-4
  "
>

  <input

    type="checkbox"

    checked={
      preparados[
        producto.nombre
      ] || false
    }

    onChange={() =>

      togglePreparado(
        producto.nombre
      )

    }

    className="
      w-6
      h-6
      mt-2
    "

  />

  <div>

    <h2
      className={`
        text-2xl
        font-black

        ${

          preparados[
            producto.nombre
          ]

            ? 'line-through opacity-40'

            : ''

        }
      `}
    >

      {producto.nombre}

    </h2>

    <p
      className="
        text-gray-500
        mt-2
        font-bold
      "
    >

      📍
      {producto.ubicacion}

      {' · '}

      {producto.tipo}

    </p>

  </div>

</div>

                <div
                  className="
                    bg-green-700
                    text-white
                    rounded-2xl
                    px-6
                    py-3
                    text-3xl
                    font-black
                  "
                >

                  {
                    producto.cantidad
                  }

                </div>

              </div>

            )

          )}

        </div>

      </main>

      <BottomNav />

    </>

  )

}
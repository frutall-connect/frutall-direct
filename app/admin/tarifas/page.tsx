'use client'

import {

  useEffect,
  useState

} from 'react'

import {

  supabase

} from '@/lib/supabaseClient'

import AdminGuard
  from '@/components/auth/AdminGuard'

export default function TarifasPage() {

  const [tarifas, setTarifas] =
    useState<any[]>([])
  const [cargando, setCargando] =
    useState(true)
  const [errorCarga, setErrorCarga] =
    useState('')

  useEffect(() => {

    cargar()

  }, [])

  async function cargar() {

    setCargando(true)
    setErrorCarga('')

    const { data, error } =
      await supabase

        .from(
          'tarifas_proveedor'
        )

        .select('*')

        .order(
          'fecha',
          {
            ascending: false
          }
        )

    if (error) {
      console.error('No se pudieron leer las tarifas de proveedor', error)
      setTarifas([])
      setErrorCarga('No se pudieron leer las tarifas. El acceso de tu rol ya está autorizado; revisa los permisos de lectura de tarifas_proveedor en Supabase.')
    } else {
      setTarifas(data || [])
    }
    setCargando(false)

  }

  return (

    <AdminGuard
      allow={[
        'admin',
        'superadmin',
        'almacen'
      ]}
    >

    <main
      className="
        min-h-screen
        bg-white
        p-6
      "
    >

      <h1
        className="
          text-4xl
          font-black
          mb-8
        "
      >

        Tarifas importadas

      </h1>

      {errorCarga && <p role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{errorCarga}</p>}

      {cargando && <p role="status" className="mb-6 text-slate-500">Cargando tarifas…</p>}

      <div
        className="
          space-y-4
        "
      >

        {tarifas.map(
          (t) => (

            <div

              key={t.id}

              className="
                bg-white
                rounded-3xl
                p-5
                shadow-lg
              "
            >

              <p
                className="
                  font-bold
                "
              >

                💰 {t.precio_compra}€

              </p>

              <p
                className="
                  text-sm
                  mt-2
                  opacity-70
                "
              >

                {t.proveedor}

              </p>

              <pre
                className="
                  mt-4
                  text-xs
                  overflow-auto
                "
              >

                {t.observaciones}

              </pre>

            </div>

          )
        )}

        {!cargando && !errorCarga && tarifas.length === 0 && (
          <p className="rounded-2xl bg-gray-50 p-6 text-gray-600">Todavía no hay tarifas de proveedor importadas.</p>
        )}

      </div>

    </main>

    </AdminGuard>

  )

}

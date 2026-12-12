'use client'

import { useState } from 'react'
import { supabase } from '@/lib/supabaseClient'

type Modalidad = 'tarjeta' | 'contra_entrega' | 'aplazado'

export type CondicionesCliente = {
  id: string
  empresa: string | null
  contacto: string | null
  telefono: string | null
  direccion: string | null
  poblacion: string | null
  cif: string | null
  email?: string | null
  autorizado: boolean
  tarjeta: boolean
  contra_entrega: boolean
  aplazado: boolean
  predeterminado: Modalidad | null
}

export default function CondicionesPago({ cliente, alGuardar }: {
  cliente: CondicionesCliente
  alGuardar: () => void
}) {
  const [condiciones, setCondiciones] = useState(cliente)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const tarjetaHabilitada = process.env.NEXT_PUBLIC_FRUTALL_TARJETA_HABILITADA === 'true'

  function cambiarAutorizacion(autorizado: boolean) {
    setCondiciones(actual => autorizado && !actual.autorizado
      ? { ...actual, autorizado, contra_entrega: true, predeterminado: 'contra_entrega' }
      : { ...actual, autorizado })
  }

  function cambiarModalidad(modalidad: Modalidad, activa: boolean) {
    setCondiciones(actual => ({
      ...actual,
      [modalidad]: activa,
      predeterminado: !activa && actual.predeterminado === modalidad ? null : actual.predeterminado
    }))
  }

  async function guardar() {
    const tarjeta = tarjetaHabilitada && condiciones.tarjeta
    const predeterminado = tarjetaHabilitada || condiciones.predeterminado !== 'tarjeta'
      ? condiciones.predeterminado : null
    if ((tarjeta || condiciones.contra_entrega || condiciones.aplazado) && !predeterminado) {
      setMensaje('Selecciona una modalidad predeterminada entre las activas.')
      return
    }
    setGuardando(true)
    setMensaje('')
    try {
      const { error } = await supabase.rpc('frutall_configurar_cliente', {
        p_cliente_id: cliente.id,
        p_autorizado: condiciones.autorizado,
        p_tarjeta: tarjeta,
        p_contra_entrega: condiciones.contra_entrega,
        p_aplazado: condiciones.aplazado,
        p_predeterminado: predeterminado
      })
      if (error) {
        console.error('Error al guardar condiciones comerciales', error)
        setMensaje('No se pudieron guardar las condiciones comerciales.')
        return
      }
      setMensaje('Condiciones guardadas.')
      alGuardar()
    } catch (error) {
      console.error('Error al guardar condiciones comerciales', error)
      setMensaje('No se pudieron guardar las condiciones comerciales.')
    } finally {
      setGuardando(false)
    }
  }

  const opciones: { valor: Modalidad; etiqueta: string }[] = [
    ...(tarjetaHabilitada ? [{ valor: 'tarjeta' as const, etiqueta: 'Tarjeta anticipada' }] : []),
    { valor: 'contra_entrega', etiqueta: 'Contra entrega' },
    { valor: 'aplazado', etiqueta: 'Pago aplazado' }
  ]

  return (
    <section className="border-t p-5 space-y-3">
      <h3 className="font-bold">Condiciones de pago</h3>
      <label className="block">
        <input type="checkbox" checked={condiciones.autorizado} disabled={guardando}
          onChange={event => cambiarAutorizacion(event.target.checked)} /> Cliente autorizado
      </label>
      {opciones.map(opcion => (
        <label key={opcion.valor} className="block">
          <input type="checkbox" checked={condiciones[opcion.valor]} disabled={guardando || !condiciones.autorizado}
            onChange={event => cambiarModalidad(opcion.valor, event.target.checked)} /> {opcion.etiqueta}
        </label>
      ))}
      <label className="block">
        Modalidad predeterminada
        <select value={condiciones.predeterminado ?? ''} disabled={guardando || !condiciones.autorizado}
          onChange={event => {
            const seleccion = opciones.find(opcion => opcion.valor === event.target.value)
            setCondiciones(actual => ({ ...actual, predeterminado: seleccion?.valor ?? null }))
          }}
          className="block w-full border rounded-xl p-2 mt-1">
          <option value="">Ninguna</option>
          {opciones.filter(opcion => condiciones[opcion.valor]).map(opcion => (
            <option key={opcion.valor} value={opcion.valor}>{opcion.etiqueta}</option>
          ))}
        </select>
      </label>
      <button onClick={guardar} disabled={guardando} className="bg-green-700 text-white rounded-xl px-4 py-2 disabled:opacity-50">
        {guardando ? 'Guardando…' : 'Guardar condiciones'}
      </button>
      {mensaje && <p role="status">{mensaje}</p>}
    </section>
  )
}

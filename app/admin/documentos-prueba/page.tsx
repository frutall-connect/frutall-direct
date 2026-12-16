'use client'

import Link from 'next/link'
import { useState } from 'react'

import AdminGuard from '@/components/auth/AdminGuard'
import { supabase } from '@/lib/supabaseClient'

const documentos = [
  { id: '00_Guia_revision.docx', nombre: 'Guía de revisión y datos pendientes', detalle: 'Modelo de trabajo, decisiones asumidas y datos por completar.' },
  { id: '01_Aviso_legal.docx', nombre: 'Aviso legal', detalle: 'Identificación del titular de la plataforma y condiciones del servicio.' },
  { id: '02_Condiciones_plataforma.docx', nombre: 'Condiciones de uso de la plataforma', detalle: 'Borrador de condiciones B2B para el uso de Hortofrut360.' },
  { id: '03_Condiciones_venta_Frutas_de_la_O.docx', nombre: 'Condiciones de venta y suministro · Frutas de la O', detalle: 'Borrador del flujo de venta, preparación, entrega y cobro por el almacén.' },
  { id: '04_Acuerdo_colaboracion.docx', nombre: 'Acuerdo de colaboración Hortofrut360–almacén', detalle: 'Borrador de funciones, atribución de clientes y comisiones.' },
  { id: '05_Aviso_privacidad.docx', nombre: 'Aviso de privacidad', detalle: 'Borrador sobre datos tratados por la plataforma y el almacén.' },
  { id: '06_Mandato_SEPA_Core.docx', nombre: 'Mandato SEPA Core de muestra', detalle: 'Plantilla de prueba; no usar para ordenar adeudos.' },
  { id: '07_Correo_aprobacion.docx', nombre: 'Correo de aprobación y aceptación', detalle: 'Propuesta de comunicación tras revisar y autorizar una cuenta.' },
  { id: '08_Modelo_albaran.docx', nombre: 'Modelo de albarán', detalle: 'Borrador identificando al almacén como vendedor y a Hortofrut360 como plataforma.' }
]

export default function DocumentosPruebaPage() {
  const [descargando, setDescargando] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function descargar(id: string) {
    setDescargando(id)
    setError('')
    try {
      const { data, error: errorSesion } = await supabase.auth.getSession()
      const token = data.session?.access_token
      if (errorSesion || !token) throw new Error('Tu sesión ha caducado. Vuelve a iniciar sesión.')

      const response = await fetch(`/api/admin/documentos-prueba?documento=${encodeURIComponent(id)}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        throw new Error(body?.error || 'No se pudo descargar el documento.')
      }

      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = id
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo descargar el documento.')
    } finally {
      setDescargando(null)
    }
  }

  return <AdminGuard allow={['admin', 'superadmin']}>
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-4xl">
        <Link href="/admin" className="text-sm font-bold text-emerald-800 hover:underline">← Administración</Link>
        <header className="mt-5 border-b border-slate-200 pb-5">
          <p className="text-sm font-bold uppercase tracking-wide text-emerald-800">Hortofrut360 · Administración</p>
          <h1 className="mt-2 text-3xl font-black text-slate-950">Documentos de prueba</h1>
          <p className="mt-2 text-slate-600">Borradores para revisar la experiencia interna con Justo antes de completar los datos reales y validarlos.</p>
        </header>

        <div role="note" className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-semibold text-amber-950">
          DOCUMENTO DE PRUEBA · SIN VALOR JURÍDICO. No firmar, enviar a clientes ni utilizar para facturar o girar recibos. Los documentos contienen campos pendientes y requieren revisión profesional.
        </div>

        {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

        <ul className="mt-6 grid gap-3">
          {documentos.map(documento => <li key={documento.id} className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-bold text-slate-950">{documento.nombre}</h2>
              <p className="mt-1 text-sm text-slate-600">{documento.detalle}</p>
            </div>
            <button type="button" onClick={() => void descargar(documento.id)} disabled={Boolean(descargando)} className="shrink-0 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:cursor-wait disabled:opacity-60">
              {descargando === documento.id ? 'Descargando…' : 'Descargar DOCX'}
            </button>
          </li>)}
        </ul>

        <p className="mt-6 text-xs leading-5 text-slate-500">El acceso a las descargas se comprueba en el servidor para cada petición y está limitado a perfiles admin y superadmin.</p>
      </div>
    </main>
  </AdminGuard>
}

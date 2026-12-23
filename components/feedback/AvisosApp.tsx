'use client'

import { useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Info, MessageSquare, X } from 'lucide-react'
import type { PeticionDialogo, TipoAviso } from '@/lib/avisosApp'

type Aviso = { id: number; mensaje: string; tipo: TipoAviso }

export default function AvisosApp() {
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const [dialogos, setDialogos] = useState<PeticionDialogo[]>([])
  const [texto, setTexto] = useState('')
  const contador = useRef(0)
  const dialogoRef = useRef<HTMLDialogElement>(null)
  const focoAnterior = useRef<HTMLElement | null>(null)
  const actual = dialogos[0]

  useEffect(() => {
    function agregar(mensaje: string, tipo: TipoAviso) {
      const id = ++contador.current
      setAvisos(prev => [...prev.slice(-2), { id, mensaje, tipo }])
    }
    function recibir(event: Event) {
      const { mensaje, tipo } = (event as CustomEvent<{ mensaje: string; tipo: TipoAviso }>).detail
      agregar(mensaje, tipo)
    }
    function abrir(event: Event) {
      setDialogos(prev => [...prev, (event as CustomEvent<PeticionDialogo>).detail])
    }
    window.addEventListener('h360-aviso', recibir)
    window.addEventListener('h360-dialogo', abrir)
    try {
      const pendiente = sessionStorage.getItem('h360-aviso-siguiente')
      if (pendiente) {
        sessionStorage.removeItem('h360-aviso-siguiente')
        const dato = JSON.parse(pendiente)
        if (typeof dato.mensaje === 'string') agregar(dato.mensaje, dato.tipo)
      }
    } catch {}
    return () => {
      window.removeEventListener('h360-aviso', recibir)
      window.removeEventListener('h360-dialogo', abrir)
    }
  }, [])

  useEffect(() => {
    if (!avisos.length) return
    const timers = avisos.map(aviso => window.setTimeout(
      () => setAvisos(prev => prev.filter(a => a.id !== aviso.id)),
      aviso.tipo === 'error' ? 10000 : 4500
    ))
    return () => timers.forEach(window.clearTimeout)
  }, [avisos])

  useEffect(() => {
    const dialog = dialogoRef.current
    if (!dialog) return
    if (actual && !dialog.open) {
      focoAnterior.current = document.activeElement as HTMLElement | null
      dialog.showModal()
    } else if (!actual && dialog.open) {
      dialog.close()
      focoAnterior.current?.focus()
    }
  }, [actual])

  function responder(valor: boolean | string | null) {
    if (!actual) return
    actual.resolver(valor)
    setTexto('')
    setDialogos(prev => prev.slice(1))
  }

  return <>
    <div className="pointer-events-none fixed inset-x-3 top-3 z-[1000] mx-auto flex max-w-md flex-col gap-2 sm:left-auto sm:right-5 sm:mx-0" aria-live="polite">
      {avisos.map(aviso => {
        const Icono = aviso.tipo === 'exito' ? CheckCircle2 : aviso.tipo === 'error' ? AlertCircle : Info
        const color = aviso.tipo === 'exito' ? 'bg-green-100 text-green-800' : aviso.tipo === 'error' ? 'bg-red-100 text-red-800' : 'bg-orange-100 text-orange-800'
        const titulo = aviso.tipo === 'exito' ? 'Todo listo' : aviso.tipo === 'error' ? 'Atención' : 'Hortofrut360'
        return <div key={aviso.id} role={aviso.tipo === 'error' ? 'alert' : 'status'} className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-green-800/15 bg-white p-4 text-slate-900 shadow-xl">
          <span className={`rounded-xl p-2 ${color}`}><Icono size={22} aria-hidden="true" /></span>
          <div className="min-w-0 flex-1"><p className="font-bold text-green-800">{titulo}</p><p className="mt-1 break-words text-sm leading-relaxed">{aviso.mensaje}</p></div>
          <button type="button" aria-label="Cerrar aviso" onClick={() => setAvisos(prev => prev.filter(a => a.id !== aviso.id))} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"><X size={18} /></button>
        </div>
      })}
    </div>
    <dialog ref={dialogoRef} onCancel={event => { event.preventDefault(); responder(actual?.tipo === 'texto' ? null : false) }}
      aria-labelledby="h360-dialogo-titulo" aria-describedby="h360-dialogo-mensaje"
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md rounded-3xl border border-green-800/15 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/45">
      {actual && <form className="p-6" onSubmit={event => { event.preventDefault(); responder(actual.tipo === 'texto' ? texto : true) }}>
        <div className="mb-4 flex items-center justify-between">
          <span className="rounded-xl bg-green-100 p-2 text-green-800"><MessageSquare size={24} aria-hidden="true" /></span>
          <button type="button" aria-label="Cerrar" onClick={() => responder(actual.tipo === 'texto' ? null : false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={20} /></button>
        </div>
        <h2 id="h360-dialogo-titulo" className="text-xl font-black text-green-800">{actual.tipo === 'texto' ? 'Completar información' : 'Confirmar acción'}</h2>
        <p id="h360-dialogo-mensaje" className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{actual.mensaje}</p>
        {actual.tipo === 'texto' && <textarea autoFocus value={texto} onChange={event => setTexto(event.target.value)} className="mt-4 w-full rounded-xl border border-slate-300 p-3 focus:border-green-700 focus:outline-green-700" rows={4} aria-label="Respuesta" />}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={() => responder(actual.tipo === 'texto' ? null : false)} className="rounded-xl border border-slate-300 px-4 py-2 font-semibold">Cancelar</button>
          <button type="submit" className="rounded-xl bg-green-700 px-5 py-2 font-bold text-white hover:bg-green-800">{actual.tipo === 'texto' ? 'Guardar' : 'Confirmar'}</button>
        </div>
      </form>}
    </dialog>
  </>
}

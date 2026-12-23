'use client'

import { avisar as alert } from '@/lib/avisosApp'

import { useEffect, useMemo, useState } from 'react'

import AdminGuard from '@/components/auth/AdminGuard'
import { supabase } from '@/lib/supabaseClient'

type Variedad = {
  id: string
  nombre: string
  producto_base_id?: string | null
  imagen_url?: string | null
  productos_base?: { nombre?: string | null } | null
}

type AliasVariedad = {
  alias: string
  variedad_id: string
}

export default function AdminVariedadesPage() {
  const [variedades, setVariedades] = useState<Variedad[]>([])
  const [aliases, setAliases] = useState<AliasVariedad[]>([])
  const [busqueda, setBusqueda] = useState('')
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [nombreEditado, setNombreEditado] = useState('')
  const [aliasNuevo, setAliasNuevo] = useState<Record<string, string>>({})
  const [guardandoId, setGuardandoId] = useState<string | null>(null)
  const [guardandoAliasId, setGuardandoAliasId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    void cargar()
  }, [])

  async function cargar() {
    const [variedadesResult, aliasesResult] = await Promise.all([
      supabase
        .from('variedades_producto')
        .select(`
          *,
          productos_base (
            nombre
          )
        `)
        .order('nombre'),
      supabase
        .from('aliases_producto')
        .select('alias, variedad_id')
        .order('alias'),
    ])

    if (variedadesResult.error) {
      console.error('No se pudieron cargar las variedades', variedadesResult.error)
      setError(`No se pudieron cargar las variedades: ${variedadesResult.error.message}`)
      return
    }

    setVariedades((variedadesResult.data || []) as Variedad[])

    if (aliasesResult.error) {
      console.error('No se pudieron cargar las equivalencias de proveedor', aliasesResult.error)
      setError(`Se cargaron las variedades, pero no las equivalencias: ${aliasesResult.error.message}`)
    } else {
      setAliases((aliasesResult.data || []) as AliasVariedad[])
    }
  }

  const variedadesFiltradas = useMemo(() => {
    const termino = busqueda.trim().toLocaleLowerCase('es-ES')
    if (!termino) return variedades
    return variedades.filter(variedad =>
      `${variedad.nombre} ${variedad.productos_base?.nombre || ''} ${aliases
        .filter(item => item.variedad_id === variedad.id)
        .map(item => item.alias)
        .join(' ')}`
        .toLocaleLowerCase('es-ES')
        .includes(termino)
    )
  }, [aliases, busqueda, variedades])

  function iniciarEdicion(variedad: Variedad) {
    setEditandoId(variedad.id)
    setNombreEditado(variedad.nombre)
    setError('')
    setAviso('')
  }

  function cancelarEdicion() {
    setEditandoId(null)
    setNombreEditado('')
  }

  async function guardarNombre(variedad: Variedad) {
    const nombre = nombreEditado.trim()
    if (!nombre) {
      setError('El nombre de la variedad no puede quedar vacío.')
      return
    }
    if (nombre.length > 120) {
      setError('El nombre no puede superar los 120 caracteres.')
      return
    }
    setGuardandoId(variedad.id)
    setError('')
    setAviso('')

    const { error: errorGuardado } = await supabase.rpc('frutall_admin_actualizar_variedad', {
      p_variedad_id: variedad.id,
      p_nombre: nombre,
    })

    setGuardandoId(null)
    if (errorGuardado) {
      console.error('No se pudo actualizar la variedad', errorGuardado)
      setError(`No se pudo guardar el cambio: ${errorGuardado.message}`)
      return
    }

    setVariedades(actuales => actuales.map(item =>
      item.id === variedad.id ? { ...item, nombre } : item
    ))
    setEditandoId(null)
    setNombreEditado('')
    setAviso(`Variedad guardada. Se sincronizaron los nombres de los productos vinculados cuando correspondía.`)
  }

  async function guardarAlias(variedad: Variedad) {
    const alias = (aliasNuevo[variedad.id] || '').trim()
    if (alias.length < 2 || alias.length > 100) {
      setError('La equivalencia debe tener entre 2 y 100 caracteres.')
      return
    }

    setGuardandoAliasId(variedad.id)
    setError('')
    setAviso('')

    const { error: errorAlias } = await supabase.rpc('frutall_admin_guardar_alias_variedad', {
      p_variedad_id: variedad.id,
      p_alias: alias,
    })

    setGuardandoAliasId(null)
    if (errorAlias) {
      console.error('No se pudo guardar la equivalencia', errorAlias)
      setError(`No se pudo guardar la equivalencia: ${errorAlias.message}`)
      return
    }

    setAliases(actuales => actuales.some(item =>
      item.variedad_id === variedad.id
      && item.alias.trim().toLocaleLowerCase('es-ES') === alias.toLocaleLowerCase('es-ES')
    ) ? actuales : [...actuales, { alias, variedad_id: variedad.id }])
    setAliasNuevo(actual => ({ ...actual, [variedad.id]: '' }))
    setAviso(`Equivalencia «${alias}» asociada a ${variedad.nombre}. El importador la usará en futuras tarifas.`)
  }

  function generarPrompt(variedad: Variedad) {
    return `Ultra realistic studio product photo of ${variedad.nombre} ${variedad.productos_base?.nombre || ''}, white seamless background, premium grocery ecommerce style, soft shadow, centered composition, high detail, fresh organic appearance`
  }

  return (
    <AdminGuard allow={['admin', 'superadmin']}>
      <main className="min-h-screen bg-white p-5 pb-24">
        <h1 className="mb-2 text-4xl font-black">Variedades</h1>
        <p className="mb-6 text-sm text-slate-600">Busca y corrige los nombres del catálogo maestro.</p>

        <label htmlFor="buscar-variedad" className="sr-only">Buscar variedad o producto base</label>
        <input
          id="buscar-variedad"
          type="search"
          value={busqueda}
          onChange={event => setBusqueda(event.currentTarget.value)}
          placeholder="Buscar variedad o producto…"
          className="mb-3 w-full rounded-2xl border border-slate-300 px-4 py-3 outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
        />
        <p className="mb-5 text-sm text-slate-500" aria-live="polite">
          {variedadesFiltradas.length} de {variedades.length} variedades
        </p>

        {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{error}</p>}
        {aviso && <p role="status" className="mb-4 rounded-xl border border-green-200 bg-green-50 p-4 text-green-800">{aviso}</p>}

        <div className="space-y-4">
          {variedadesFiltradas.map(variedad => {
            const estaEditando = editandoId === variedad.id
            const guardando = guardandoId === variedad.id
            const aliasesVariedad = aliases.filter(item => item.variedad_id === variedad.id)

            return (
              <article key={variedad.id} className="flex flex-col gap-4 rounded-3xl bg-white p-5 shadow-lg sm:flex-row sm:items-center">
                <img
                  src={variedad.imagen_url || 'https://images.unsplash.com/photo-1542838132-92c53300491e?q=80&w=1200'}
                  alt={variedad.nombre}
                  className="h-24 w-24 shrink-0 rounded-2xl object-cover"
                />

                <div className="min-w-0 flex-1">
                  {estaEditando ? (
                    <label className="block text-sm font-semibold text-slate-700">
                      Nombre de la variedad
                      <input
                        autoFocus
                        value={nombreEditado}
                        onChange={event => setNombreEditado(event.currentTarget.value)}
                        onKeyDown={event => {
                          if (event.key === 'Enter') void guardarNombre(variedad)
                          if (event.key === 'Escape') cancelarEdicion()
                        }}
                        maxLength={120}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-lg font-bold text-slate-900 outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                      />
                    </label>
                  ) : (
                    <h2 className="break-words text-2xl font-black">{variedad.nombre}</h2>
                  )}
                  <p className="mt-1 text-slate-500">{variedad.productos_base?.nombre || 'Producto base sin indicar'}</p>

                  <details className="mt-4 rounded-xl bg-slate-50 p-3">
                    <summary className="cursor-pointer font-semibold text-slate-700">
                      Equivalencias de proveedor ({aliasesVariedad.length})
                    </summary>
                    <div className="mt-3 space-y-3">
                      <p className="text-sm text-slate-600">
                        Guarda aquí otros nombres con los que el proveedor identifica esta variedad.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {aliasesVariedad.map(item => (
                          <span key={`${item.variedad_id}-${item.alias}`} className="rounded-full bg-white px-3 py-1 text-sm text-slate-700">
                            {item.alias}
                          </span>
                        ))}
                        {aliasesVariedad.length === 0 && (
                          <span className="text-sm text-slate-500">Todavía no hay equivalencias guardadas.</span>
                        )}
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <label className="sr-only" htmlFor={`alias-${variedad.id}`}>Nueva equivalencia para {variedad.nombre}</label>
                        <input
                          id={`alias-${variedad.id}`}
                          value={aliasNuevo[variedad.id] || ''}
                          onChange={event => setAliasNuevo(actual => ({ ...actual, [variedad.id]: event.currentTarget.value }))}
                          onKeyDown={event => {
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              void guardarAlias(variedad)
                            }
                          }}
                          maxLength={100}
                          placeholder="Ej.: nombre usado por el proveedor"
                          className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
                        />
                        <button
                          type="button"
                          onClick={() => void guardarAlias(variedad)}
                          disabled={guardandoAliasId === variedad.id}
                          className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                        >
                          {guardandoAliasId === variedad.id ? 'Guardando…' : 'Guardar equivalencia'}
                        </button>
                      </div>
                    </div>
                  </details>

                  {estaEditando ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void guardarNombre(variedad)}
                        disabled={guardando}
                        className="rounded-xl bg-green-700 px-4 py-2 font-bold text-white disabled:opacity-50"
                      >
                        {guardando ? 'Guardando…' : 'Guardar y sincronizar'}
                      </button>
                      <button
                        type="button"
                        onClick={cancelarEdicion}
                        disabled={guardando}
                        className="rounded-xl bg-slate-100 px-4 py-2 font-semibold text-slate-700 disabled:opacity-50"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => iniciarEdicion(variedad)}
                      className="mt-3 rounded-xl border border-green-700 px-4 py-2 font-bold text-green-800 hover:bg-green-50"
                    >
                      Editar nombre
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(generarPrompt(variedad))
                    alert('Prompt copiado')
                  }}
                  className="shrink-0 rounded-2xl bg-black px-5 py-3 font-bold text-white"
                >
                  Generar IA
                </button>
              </article>
            )
          })}
        </div>

        {variedadesFiltradas.length === 0 && !error && (
          <p className="rounded-2xl bg-slate-50 p-5 text-slate-600">No hay variedades que coincidan con la búsqueda.</p>
        )}
      </main>
    </AdminGuard>
  )
}

'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ChevronDown, Menu, X } from 'lucide-react'
import { FaArrowLeft, FaWhatsapp } from 'react-icons/fa'
import { supabase } from '@/lib/supabaseClient'

type MenuLink = { href: string; label: string; icon: string }
type MenuGroupId = 'comprar' | 'cuenta' | 'admin' | 'almacen'

const linksCompra: MenuLink[] = [
  { href: '/productos', label: 'Productos', icon: '🍎' },
  { href: '/ofertas', label: 'Ofertas del día', icon: '🔥' },
  { href: '/pedidos', label: 'Mis pedidos', icon: '📦' },
  { href: '/carrito', label: 'Carrito', icon: '🛒' }
]

const linksAdmin: MenuLink[] = [
  { href: '/connect', label: 'Connect · Productores y ofertas', icon: '🌱' },
  { href: '/admin', label: 'Panel de administración', icon: '🏠' },
  { href: '/admin/dashboard', label: 'Indicadores', icon: '📊' },
  { href: '/admin/crm', label: 'CRM de clientes', icon: '📈' },
  { href: '/admin/productos', label: 'Productos, precios y stock', icon: '🍅' },
  { href: '/admin/ofertas', label: 'Ofertas', icon: '🔥' },
  { href: '/admin/clientes', label: 'Clientes y precios pactados', icon: '👥' },
  { href: '/admin/importar-tarifa', label: 'Importar tarifas', icon: '📥' },
  { href: '/admin/variedades', label: 'Variedades', icon: '🌱' },
  { href: '/admin/home', label: 'Portada y campañas', icon: '🖼️' },
  { href: '/admin/pedidos', label: 'Gestión de pedidos', icon: '🧾' },
  { href: '/admin/tarifas', label: 'Tarifas de proveedor', icon: '💶' },
  { href: '/admin/almacen/ubicaciones', label: 'Zonas y cámaras', icon: '🧊' },
  { href: '/almacen', label: 'Almacén', icon: '📦' },
  { href: '/almacen/picking', label: 'Preparación de pedidos', icon: '✅' }
]

const linksAlmacen: MenuLink[] = [
  { href: '/almacen', label: 'Pedidos para preparar', icon: '📦' },
  { href: '/almacen/picking', label: 'Picking', icon: '✅' }
]

function rutaActiva(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
}

export default function AppChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [grupoAbierto, setGrupoAbierto] = useState<MenuGroupId | null>(null)
  const [autenticado, setAutenticado] = useState(false)
  const [rol, setRol] = useState('')
  const [directPermitido, setDirectPermitido] = useState(false)
  const [connectPermitido, setConnectPermitido] = useState(false)
  const [accesoCargado, setAccesoCargado] = useState(false)
  const [accesoPermitido, setAccesoPermitido] = useState(false)
  const [incidenciasPendientes, setIncidenciasPendientes] = useState(0)

  useEffect(() => {
    setMenuAbierto(false)
    setGrupoAbierto(null)
  }, [pathname])

  useEffect(() => {
    let vigente = true
    const rutasPublicas = ['/login', '/reset-password', '/auth/confirmar', '/auth/callback', '/documentos-prueba', '/revision']
    const esRutaPublica = rutasPublicas.some(ruta => pathname === ruta || pathname.startsWith(`${ruta}/`))

    async function validarAcceso() {
      if (esRutaPublica) {
        setAccesoPermitido(true)
        setAccesoCargado(true)
        const { data } = await supabase.auth.getUser()
        if (vigente) setAutenticado(Boolean(data.user))
        return
      }

      setAccesoCargado(false)
      setAccesoPermitido(false)
      const { data: authData } = await supabase.auth.getUser()
      if (!vigente) return
      if (!authData.user) {
        setAutenticado(false)
        setRol('')
        setAccesoCargado(true)
        router.replace('/login')
        return
      }

      setAutenticado(true)
      const { data: rolActual, error: errorRol } = await supabase.rpc('frutall_rol_comercial')
      if (!vigente) return
      if (errorRol || typeof rolActual !== 'string') {
        await supabase.auth.signOut()
        if (vigente) {
          setAccesoCargado(true)
          router.replace('/login')
        }
        return
      }

      const normalizado = rolActual.trim().toLowerCase()
      let directo = ['admin', 'superadmin', 'almacen'].includes(normalizado)
      let productorAprobado = false
      if (normalizado === 'cliente') {
        const { data: permisos, error: errorPermisos } = await supabase.rpc('frutall_mis_modalidades')
        directo = !errorPermisos && Boolean(permisos && typeof permisos === 'object'
          && 'autorizado' in permisos && permisos.autorizado === true)
      }
      if (['cliente', 'productor'].includes(normalizado)) {
        const { data: productor, error } = await supabase.rpc('h360_mi_productor')
        productorAprobado = !error && Boolean(productor && typeof productor === 'object'
          && 'estado' in productor && productor.estado === 'aprobado')
      }
      const { data: almacenConnect, error: errorAlmacen } = await supabase.rpc('h360_mi_almacen')
      const compradorConnect = !errorAlmacen && Boolean(almacenConnect && typeof almacenConnect === 'object'
        && 'estado' in almacenConnect && almacenConnect.estado === 'aprobado')
      const connect = ['admin', 'superadmin'].includes(normalizado) || productorAprobado || compradorConnect
      const rutaConnect = pathname === '/connect' || pathname.startsWith('/connect/')
      const selector = pathname === '/espacios'
      const autorizado = selector ? (directo || connect) : rutaConnect ? (connect || (directo && ['cliente','almacen'].includes(normalizado))) : directo
      if (vigente) { setDirectPermitido(directo); setConnectPermitido(connect || (directo && ['cliente','almacen'].includes(normalizado))) }
      if (!vigente) return
      if (!autorizado) {
        await supabase.auth.signOut()
        if (vigente) {
          setAutenticado(false)
          setRol('')
          setAccesoCargado(true)
          router.replace(directo || connect ? '/espacios' : '/login?estado=pendiente')
        }
        return
      }

      setRol(normalizado)
      setAccesoPermitido(true)
      setAccesoCargado(true)
    }

    void validarAcceso()
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      window.setTimeout(() => { if (vigente) void validarAcceso() }, 0)
    })

    return () => {
      vigente = false
      subscription.unsubscribe()
    }
  }, [pathname, router])

  useEffect(() => {
    let vigente = true
    if (rol !== 'cliente') {
      setIncidenciasPendientes(0)
      return () => { vigente = false }
    }
    async function cargarIncidenciasPendientes() {
      const { data, error } = await supabase.rpc('frutall_mis_incidencias_preparacion')
      if (!vigente || error || !Array.isArray(data)) return
      setIncidenciasPendientes(data.filter((incidencia: { estado?: unknown }) => incidencia?.estado === 'pendiente_cliente').length)
    }
    void cargarIncidenciasPendientes()
    const intervalo = window.setInterval(() => void cargarIncidenciasPendientes(), 20000)
    return () => {
      vigente = false
      window.clearInterval(intervalo)
    }
  }, [rol])

  useEffect(() => {
    if (!menuAbierto) return
    function cerrarConEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuAbierto(false)
    }
    window.addEventListener('keydown', cerrarConEscape)
    return () => window.removeEventListener('keydown', cerrarConEscape)
  }, [menuAbierto])

  const rutasSinCabecera = ['/login', '/reset-password', '/auth/confirmar', '/auth/callback', '/documentos-prueba', '/revision']
  const mostrarCabecera = !rutasSinCabecera.some(ruta => pathname === ruta || pathname.startsWith(`${ruta}/`))
  const esAdmin = rol === 'admin' || rol === 'superadmin'
  const esAlmacen = rol === 'almacen'

  const rutasPublicas = ['/login', '/reset-password', '/auth/confirmar', '/auth/callback', '/documentos-prueba', '/revision']
  const esRutaPublica = rutasPublicas.some(ruta => pathname === ruta || pathname.startsWith(`${ruta}/`))

  if (!esRutaPublica && (!accesoCargado || !accesoPermitido)) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-white p-6 text-center text-slate-600">
        Comprobando autorización de acceso…
      </main>
    )
  }

  async function cerrarSesion() {
    await supabase.auth.signOut()
    setMenuAbierto(false)
    router.replace('/login')
  }

  function volver() {
    if (window.history.length > 1) router.back()
    else router.push('/')
  }

  function grupo(id: MenuGroupId, titulo: string, icono: string, enlaces: MenuLink[]) {
    const abierto = grupoAbierto === id
    return (
      <section key={id} className="border-b border-gray-100 last:border-b-0">
        <button
          type="button"
          aria-expanded={abierto}
          onClick={() => setGrupoAbierto(abierto ? null : id)}
          className="flex w-full items-center justify-between px-4 py-3 text-left font-bold text-gray-900 hover:bg-gray-50"
        >
          <span>{icono} {titulo}</span>
          <ChevronDown size={18} className={`transition-transform ${abierto ? 'rotate-180' : ''}`} />
        </button>
        {abierto && (
          <div className="pb-2">
            {enlaces.map(enlace => (
              <Link
                key={enlace.href}
                href={enlace.href}
                onClick={() => setMenuAbierto(false)}
                aria-current={rutaActiva(pathname, enlace.href) ? 'page' : undefined}
                className={`block px-7 py-2.5 text-sm ${rutaActiva(pathname, enlace.href) ? 'bg-green-50 font-bold text-green-800' : 'text-gray-700 hover:bg-gray-50'}`}
              >
                <span className="mr-2">{enlace.icon}</span>{enlace.label}
              </Link>
            ))}
          </div>
        )}
      </section>
    )
  }

  return (
    <>
      {mostrarCabecera && (
        <header className="sticky top-0 z-[100] border-b border-black/10 bg-[#f5f3eb]/95 shadow-sm backdrop-blur">
          <div className="relative mx-auto flex h-16 max-w-screen-lg items-center justify-between px-4">
            <Link href="/espacios" aria-label="Hortofrut360, mis espacios" className="min-w-0 shrink">
              <Image src="/logo-hortofrut360.png" alt="Hortofrut360" width={640} height={130} priority className="block h-auto max-h-8 w-[min(43vw,180px)] object-contain sm:max-h-10 sm:w-[200px]" />
            </Link>

            <div className="flex items-center gap-2 sm:gap-4">
              <a
                href="https://wa.me/34619627250"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Contactar con Hortofrut360 por WhatsApp"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white"
              >
                <FaWhatsapp size={23} className="text-[#25D366]" />
              </a>
              <button type="button" onClick={volver} aria-label="Volver a la página anterior" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5">
                <FaArrowLeft size={19} className="text-gray-900" />
              </button>
              <button
                type="button"
                aria-label={menuAbierto ? 'Cerrar menú' : 'Abrir menú'}
                aria-expanded={menuAbierto}
                aria-controls="menu-principal-frutall"
                onClick={() => setMenuAbierto(abierto => !abierto)}
                className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-black/5"
              >
                {menuAbierto ? <X size={25} /> : <Menu size={26} />}
              </button>
            </div>

            {menuAbierto && (
              <>
                <button type="button" aria-label="Cerrar menú" onClick={() => setMenuAbierto(false)} className="fixed inset-16 z-40 cursor-default" />
                <nav id="menu-principal-frutall" aria-label="Menú principal" className="absolute right-3 top-full z-50 mt-2 max-h-[80vh] w-[min(92vw,24rem)] overflow-y-auto rounded-2xl border border-gray-200 bg-white py-2 shadow-2xl">
                  <Link href="/espacios" onClick={() => setMenuAbierto(false)} className="block border-b px-4 py-3 font-bold text-green-800">🌐 Mis espacios</Link>
                  {directPermitido && <Link href="/" onClick={() => setMenuAbierto(false)} aria-current={pathname === '/' ? 'page' : undefined} className="block border-b border-gray-100 px-4 py-3 font-bold text-gray-900 hover:bg-gray-50">🏠 Inicio</Link>}
                  {directPermitido && grupo('comprar', 'Compra', '🛍️', autenticado ? linksCompra : linksCompra.filter(enlace => enlace.href === '/productos' || enlace.href === '/ofertas' || enlace.href === '/carrito'))}
                  {autenticado && directPermitido && grupo('cuenta', 'Mi cuenta', '👤', [{ href: '/cuenta', label: 'Datos de mi cuenta', icon: '⚙️' }])}
                  {esAdmin && grupo('admin', 'Administración', '🛠️', linksAdmin)}
                  {connectPermitido && <Link href="/connect" onClick={() => setMenuAbierto(false)} className="block px-4 py-3 font-bold text-green-800">🌱 Connect · Mi producción</Link>}
                  {esAlmacen && grupo('almacen', 'Almacén', '📦', linksAlmacen)}
                  {autenticado ? (
                    <button type="button" onClick={() => void cerrarSesion()} className="w-full px-4 py-3 text-left font-bold text-red-700 hover:bg-red-50">🚪 Cerrar sesión</button>
                  ) : (
                    <Link href="/login" onClick={() => setMenuAbierto(false)} className="block px-4 py-3 font-bold text-green-800 hover:bg-green-50">Iniciar sesión</Link>
                  )}
                </nav>
              </>
            )}
          </div>
        </header>
      )}
      {rol === 'cliente' && incidenciasPendientes > 0 && (
        <div role="status" className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-950">
          <div className="mx-auto flex max-w-screen-lg flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">Tienes {incidenciasPendientes} incidencia(s) de preparación pendiente(s) de respuesta.</span>
            <Link href="/pedidos" className="font-black underline">Revisar en Mis pedidos</Link>
          </div>
        </div>
      )}
      {children}
    </>
  )
}

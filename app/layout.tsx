import './globals.css'

import CierrePorInactividad from '@/components/auth/CierrePorInactividad'
import AvisosApp from '@/components/feedback/AvisosApp'
import AppChrome from '@/components/layout/AppChrome'

export const metadata = {

  title: 'Hortofrut360',

  description: 'Pedidos directos al almacén',

  manifest: '/manifest.json',

  themeColor: '#15803d',

  appleWebApp: {

    capable: true,

    statusBarStyle: 'default',

    title: 'Hortofrut360',

  },

  icons: {

    apple: '/apple-touch-icon.png',

  },

}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {

  return (

    <html lang="es">

      <body className="bg-white">

        <CierrePorInactividad />
        <AvisosApp />
        <AppChrome>{children}</AppChrome>

      </body>

    </html>

  )

}

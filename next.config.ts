import withPWA from 'next-pwa'

const nextConfig = {

  reactStrictMode: true,

  // Keep the draft DOCX files in the server bundle for the protected
  // administrator download route; they are deliberately outside /public.
  outputFileTracingIncludes: {
    '/api/admin/documentos-prueba': ['./documentos-prueba/*.docx']
  },

  turbopack: {},

}

export default withPWA({

  dest: 'public',

  register: true,

  skipWaiting: true,

})(nextConfig)

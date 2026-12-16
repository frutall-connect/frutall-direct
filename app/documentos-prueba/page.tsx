const documentos = [
  { nombre: 'Guía de revisión y datos pendientes', archivo: '00_Guia_revision.docx', tipo: 'Revisión interna' },
  { nombre: 'Aviso legal', archivo: '01_Aviso_legal.docx', tipo: 'Información de plataforma' },
  { nombre: 'Condiciones de uso de la plataforma', archivo: '02_Condiciones_plataforma.docx', tipo: 'Cliente y plataforma' },
  { nombre: 'Condiciones de venta y suministro · Frutas de la O', archivo: '03_Condiciones_venta_Frutas_de_la_O.docx', tipo: 'Cliente y almacén' },
  { nombre: 'Acuerdo de colaboración Hortofrut360–almacén', archivo: '04_Acuerdo_colaboracion.docx', tipo: 'Revisión interna' },
  { nombre: 'Aviso de privacidad', archivo: '05_Aviso_privacidad.docx', tipo: 'Protección de datos' },
  { nombre: 'Mandato SEPA Core de muestra', archivo: '06_Mandato_SEPA_Core.docx', tipo: 'Solo para revisión interna' },
  { nombre: 'Correo de aprobación y aceptación', archivo: '07_Correo_aprobacion.docx', tipo: 'Flujo de alta' },
  { nombre: 'Modelo de albarán', archivo: '08_Modelo_albaran.docx', tipo: 'Entrega' }
]

export default function DocumentosPruebaPage() {
  return <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-8">
    <div className="mx-auto max-w-3xl">
      <a href="/login" className="text-sm font-bold text-emerald-800 underline">← Volver al acceso</a>
      <header className="mt-5">
        <p className="text-sm font-black uppercase tracking-wide text-emerald-800">Hortofrut360 · demostración</p>
        <h1 className="mt-2 text-3xl font-black text-slate-950">Documentos de prueba</h1>
        <p className="mt-3 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm font-bold text-red-900">Todos los archivos están marcados «DOCUMENTO DE PRUEBA — SIN VALOR JURÍDICO». Son borradores para que Justo vea el flujo de la aplicación. No deben firmarse, presentarse a clientes ni usarse para contratar, facturar o girar recibos.</p>
      </header>
      <ul className="mt-6 space-y-3">
        {documentos.map(documento => <li key={documento.archivo} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{documento.tipo}</p>
            <h2 className="mt-1 font-bold text-slate-950">{documento.nombre}</h2>
          </div>
          <a href={`/documentos-prueba/${documento.archivo}`} target="_blank" rel="noreferrer" className="shrink-0 rounded-xl bg-emerald-700 px-4 py-2.5 text-center text-sm font-bold text-white">Abrir borrador</a>
        </li>)}
      </ul>
      <p className="mt-6 text-xs leading-5 text-slate-500">La versión futura requerirá datos mercantiles reales, revisión profesional y aprobación antes de que pueda presentarse a clientes.</p>
    </div>
  </main>
}

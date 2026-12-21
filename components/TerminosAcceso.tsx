'use client'
import { useRef } from 'react'

export default function TerminosAcceso({aceptado, alCambiar}:{aceptado:boolean; alCambiar:(v:boolean)=>void}) {
 const dialogo=useRef<HTMLDialogElement>(null)
 return <div className="space-y-2 rounded-2xl border border-slate-200 p-4 text-sm">
  <div className="flex items-start gap-2">
   <input id="aceptacion-acceso" className="mt-1" type="checkbox" checked={aceptado} onChange={e=>alCambiar(e.target.checked)}/>
   <div><label htmlFor="aceptacion-acceso">He leído y acepto los </label>
    <a href="#terminos-y-condiciones" aria-haspopup="dialog" className="font-bold text-green-800 underline" onClick={e=>{e.preventDefault();dialogo.current?.showModal()}}>términos y condiciones</a>.
   </div>
  </div>
  <dialog id="terminos-y-condiciones" aria-labelledby="titulo-terminos" ref={dialogo} className="m-auto max-h-[85vh] w-[92%] max-w-lg overflow-auto rounded-2xl bg-white p-6 text-slate-900 backdrop:bg-black/50">
   <h2 id="titulo-terminos" className="text-xl font-bold">Términos y condiciones</h2>
   <p className="mt-2 text-xs text-slate-500">Versión de revisión 1</p>
   <div className="space-y-3 py-4">
    <p>Hortofrut360 se facilita para conocer sus funcionalidades. Fulgencio León Hernández se identifica como titular de los derechos que le correspondan sobre sus aportaciones originales, con respeto a los derechos de terceros.</p>
    <p>El acceso de revisión es personal, temporal y gratuito, para fines informativos y no lucrativos. Las operaciones que se realicen en la aplicación pueden afectar a sus datos. Utiliza únicamente las cuentas y datos de prueba facilitados.</p>
    <p>La exploración es voluntaria. No se encarga una auditoría, informe, desarrollo ni prestación profesional. Cualquier colaboración o remuneración requerirá un acuerdo separado y expreso.</p>
    <p>Se solicita mantener reservados los materiales no públicos y los accesos, respetando las excepciones legales. La explotación comercial o distribución requiere autorización expresa, salvo los usos permitidos por ley.</p>
    <p>Estos términos se interpretarán conforme a la legislación española y las normas imperativas aplicables. No modifican acuerdos previos ni sustituyen la información de privacidad que corresponda.</p>
   </div>
   <button type="button" className="rounded-xl bg-green-700 px-4 py-2 font-bold text-white" onClick={()=>dialogo.current?.close()}>Cerrar</button>
  </dialog>
 </div>
}


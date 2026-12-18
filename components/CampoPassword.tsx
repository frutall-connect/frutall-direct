'use client'
import { useState } from 'react'

export default function CampoPassword({value,onChange,placeholder='Contraseña',autoComplete='current-password'}: {
  value:string; onChange:(value:string)=>void; placeholder?:string; autoComplete?:string
}) {
  const [visible,setVisible]=useState(false)
  return <div className="relative my-2">
    <input type={visible?'text':'password'} value={value}
      onChange={e=>onChange(e.target.value)} placeholder={placeholder}
      aria-label={placeholder} autoComplete={autoComplete} spellCheck={false}
      className="w-full rounded-2xl bg-gray-100 p-4 pr-14" />
    <button type="button" onClick={()=>setVisible(v=>!v)} aria-label={visible?'Ocultar contraseña':'Mostrar contraseña'}
      aria-pressed={visible} title={visible?'Ocultar contraseña':'Mostrar contraseña'}
      className="absolute inset-y-0 right-1 flex w-12 items-center justify-center rounded-xl text-gray-600 focus-visible:outline-2">
      <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {visible ? <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></>
        : <><path d="m3 3 18 18"/><path d="M10.6 5.1A12 12 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-3.1 3.9M6.2 6.3A19 19 0 0 0 2 12s3.5 7 10 7a12 12 0 0 0 4.1-.7M10 10a3 3 0 0 0 4 4"/></>}
      </svg>
    </button>
  </div>
}

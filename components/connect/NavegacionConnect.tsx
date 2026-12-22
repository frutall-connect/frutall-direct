'use client'
import { useState } from 'react'
type Props={productor:boolean;seccion:string;cambiar:(s:string)=>void}
const rutas:Record<string,string>={
 inicio:'M3 10 12 3l9 7v11h-7v-7h-4v7H3z',
 publicar:'M12 5v14M5 12h14',
 ofertas:'M4 7h16v13H4z M4 7l4-4h8l4 4 M9 11h6',
 mercado:'M3 10l2-7h14l2 7 M4 10v11h16V10 M9 21v-7h6v7',
 solicitudes:'M6 3h12v18H6z M9 8h6 M9 12h6 M9 16h4',
 avisos:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M9 20c1 2 5 2 6 0'
}
export function IconoConnect({nombre}:{nombre:string}){
 return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-7 w-7"><path d={rutas[nombre]||rutas.inicio}/></svg>
}
export default function NavegacionConnect({productor,seccion,cambiar}:Props){
 const items=productor?[['inicio','Inicio'],['publicar','Publicar'],['ofertas','Mis ofertas'],['solicitudes','Solicitudes'],['avisos','Avisos y móvil']]:
 [['inicio','Inicio'],['mercado','Mercado'],['solicitudes','Mis compras'],['avisos','Avisos y móvil']]
 return <nav aria-label="Espacios de Connect" className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
 {items.map(([id,nombre])=><button key={id} type="button" aria-current={seccion===id?'page':undefined} onClick={()=>{cambiar(id);window.scrollTo({top:0,behavior:'smooth'})}}
 className={'flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border p-3 font-bold shadow-sm transition '+(seccion===id?'border-green-700 bg-green-700 text-white':'border-green-100 bg-white text-green-900 hover:bg-green-50')}>
 <IconoConnect nombre={id}/><span>{nombre}</span></button>)}
 </nav>
}

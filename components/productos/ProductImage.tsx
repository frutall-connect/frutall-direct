'use client'

import { useEffect, useState } from 'react'

type Props = {
  producto: {
    nombre?: string | null
    imagen_url?: string | null
    imagen?: string | null
  }
  className: string
}

export default function ProductImage({ producto, className }: Props) {
  const imagenes = [producto.imagen_url, producto.imagen]
    .filter((imagen): imagen is string => typeof imagen === 'string' && imagen.trim().length > 0)
    .map(imagen => imagen.trim())
    .filter((imagen, index, lista) => lista.indexOf(imagen) === index)
  const claveImagenes = imagenes.join('\u0000')
  const [indiceImagen, setIndiceImagen] = useState(0)

  useEffect(() => {
    setIndiceImagen(0)
  }, [claveImagenes])

  const src = imagenes[indiceImagen]

  if (!src) {
    return (
      <div
        role="img"
        aria-label={`Imagen no disponible para ${producto.nombre || 'este artículo'}`}
        className={`${className} flex items-center justify-center bg-gray-100 text-sm text-gray-500`}
      >
        Sin imagen
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={`Imagen de ${producto.nombre || 'producto'}`}
      loading="lazy"
      decoding="async"
      onError={() => setIndiceImagen(indice => indice + 1)}
      className={className}
    />
  )
}

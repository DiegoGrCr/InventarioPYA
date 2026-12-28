'use client'

import { useState, type ComponentProps } from 'react'
import Image from 'next/image'

// Foto de producto con sus copias reducidas. Si a una foto le falta la copia,
// se muestra la original en vez de quedar en blanco.
export default function Foto({ src, alt, onError, ...props }: Omit<ComponentProps<typeof Image>, 'src'> & { src: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const useOriginal = failedSrc === src

  return (
    <Image
      {...props}
      key={useOriginal ? 'original' : 'copia'}
      src={src}
      alt={alt}
      unoptimized={useOriginal}
      onError={e => {
        if (useOriginal) onError?.(e)
        else setFailedSrc(src)
      }}
    />
  )
}

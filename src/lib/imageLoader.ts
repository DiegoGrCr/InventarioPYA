'use client'

import { fotoUrl } from './fotos'

// Loader global de next/image (ver next.config.ts).
export default function imageLoader({ src, width }: { src: string; width: number }) {
  return fotoUrl(src, width)
}

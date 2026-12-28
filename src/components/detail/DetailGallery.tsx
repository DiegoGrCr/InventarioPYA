'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Foto from '@/components/Foto'
import { DETAIL_SIZES } from '@/lib/fotos'
import { Maximize2, X } from 'lucide-react'

interface DetailGalleryProps {
  src: string | null
  alt: string
  /** Medida u otra etiqueta que se muestra sobre la foto */
  badge?: string | null
  /** Ícono a mostrar cuando no hay foto */
  placeholder: ReactNode
}

// Foto principal del producto; al tocarla se abre a pantalla completa
// para ver el acabado/veta del piso con detalle.
export default function DetailGallery({ src, alt, badge, placeholder }: DetailGalleryProps) {
  const [zoomed, setZoomed] = useState(false)

  useEffect(() => {
    if (!zoomed) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setZoomed(false) }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [zoomed])

  return (
    <>
      <div className="detail-gallery">
        {src ? (
          <button type="button" className="detail-image" onClick={() => setZoomed(true)} aria-label="Ver foto en grande">
            <Foto src={src} alt={alt} fill sizes={DETAIL_SIZES} priority className="detail-image-img" />
            <span className="detail-zoom-hint"><Maximize2 size={14} /> Ampliar</span>
          </button>
        ) : (
          <div className="detail-image is-empty">{placeholder}</div>
        )}
        {badge && <span className="detail-size-badge">{badge}</span>}
      </div>

      {zoomed && src && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={alt} onClick={() => setZoomed(false)}>
          <button type="button" className="lightbox-close" onClick={() => setZoomed(false)} aria-label="Cerrar">
            <X size={20} />
          </button>
          <div className="lightbox-img">
            <Foto src={src} alt={alt} fill sizes="100vw" style={{ objectFit: 'contain' }} />
          </div>
          {badge && <span className="lightbox-caption">{alt} · {badge}</span>}
        </div>
      )}
    </>
  )
}

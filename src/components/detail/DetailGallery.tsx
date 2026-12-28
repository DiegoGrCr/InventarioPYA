'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Foto from '@/components/Foto'
import { DETAIL_SIZES } from '@/lib/fotos'
import { ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react'

interface DetailGalleryProps {
  src: string | null
  /** Otras caras del mismo modelo */
  extra?: string[] | null
  alt: string
  /** Medida u otra etiqueta que se muestra sobre la foto */
  badge?: string | null
  /** Ícono a mostrar cuando no hay foto */
  placeholder: ReactNode
}

// Foto principal del producto; al tocarla se abre a pantalla completa
// para ver el acabado/veta del piso con detalle. Si el modelo tiene varias
// caras, se eligen con las miniaturas o con las flechas del visor.
export default function DetailGallery({ src, extra, alt, badge, placeholder }: DetailGalleryProps) {
  const faces = [src, ...(extra || [])].filter((u): u is string => !!u)
  const count = faces.length
  const [selected, setSelected] = useState(0)
  const [zoomed, setZoomed] = useState(false)
  const index = Math.min(selected, Math.max(0, count - 1))
  const current = faces[index]
  const faceAlt = count > 1 ? `${alt}, cara ${index + 1} de ${count}` : alt
  const step = (by: number) => setSelected((index + by + count) % count)

  useEffect(() => {
    if (!zoomed) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomed(false)
      if (count > 1 && e.key === 'ArrowRight') setSelected(s => (s + 1) % count)
      if (count > 1 && e.key === 'ArrowLeft') setSelected(s => (s - 1 + count) % count)
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [zoomed, count])

  return (
    <>
      <div className="detail-gallery">
        <div className="detail-stage">
          {current ? (
            <button type="button" className="detail-image" onClick={() => setZoomed(true)} aria-label="Ver foto en grande">
              <Foto key={current} src={current} alt={faceAlt} fill sizes={DETAIL_SIZES} priority className="detail-image-img" />
              <span className="detail-zoom-hint"><Maximize2 size={14} /> Ampliar</span>
            </button>
          ) : (
            <div className="detail-image is-empty">{placeholder}</div>
          )}
          {badge && <span className="detail-size-badge">{badge}</span>}
        </div>

        {count > 1 && (
          <div className="faces">
            <span className="faces-label">{count} caras</span>
            <div className="faces-row">
              {faces.map((f, i) => (
                <button key={f} type="button" onClick={() => setSelected(i)} aria-label={`Ver cara ${i + 1}`} aria-pressed={i === index}>
                  <Foto src={f} alt="" fill sizes="64px" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {zoomed && current && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={faceAlt} onClick={() => setZoomed(false)}>
          <button type="button" className="lightbox-close" onClick={() => setZoomed(false)} aria-label="Cerrar">
            <X size={20} />
          </button>
          <div className="lightbox-img">
            <Foto key={current} src={current} alt={faceAlt} fill sizes="100vw" style={{ objectFit: 'contain' }} />
          </div>
          {count > 1 && (
            <>
              <button type="button" className="lightbox-arrow is-prev" onClick={e => { e.stopPropagation(); step(-1) }} aria-label="Cara anterior"><ChevronLeft size={24} /></button>
              <button type="button" className="lightbox-arrow is-next" onClick={e => { e.stopPropagation(); step(1) }} aria-label="Cara siguiente"><ChevronRight size={24} /></button>
            </>
          )}
          <span className="lightbox-caption">{[alt, badge, count > 1 ? `Cara ${index + 1} de ${count}` : null].filter(Boolean).join(' · ')}</span>
        </div>
      )}
    </>
  )
}

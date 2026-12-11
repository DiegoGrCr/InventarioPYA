'use client'

import { useRef } from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'

interface ShelfProps {
  title: string
  subtitle?: string
  href: string
  children: React.ReactNode
}

// Fila horizontal de productos que el usuario desliza a su ritmo
// (en lugar de un carrusel automático que no se puede controlar).
export default function Shelf({ title, subtitle, href, children }: ShelfProps) {
  const trackRef = useRef<HTMLDivElement>(null)

  const scrollBy = (dir: 1 | -1) => {
    const el = trackRef.current
    if (!el) return
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' })
  }

  return (
    <section className="home-section">
      <div className="home-section-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <Link href={href} className="home-section-link">Ver todo <ArrowRight size={15} /></Link>
          <div className="shelf-nav">
            <button type="button" onClick={() => scrollBy(-1)} aria-label="Anterior"><ChevronLeft size={16} /></button>
            <button type="button" onClick={() => scrollBy(1)} aria-label="Siguiente"><ChevronRight size={16} /></button>
          </div>
        </div>
      </div>
      <div className="shelf" ref={trackRef}>
        {children}
      </div>
    </section>
  )
}

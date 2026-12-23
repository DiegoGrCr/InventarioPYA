'use client'

import { useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

// Exhibición de piezas que se desliza a lo largo de la pared, con botones
// para quien usa mouse (en celular se desliza con el dedo).
export default function Exhibit({ children }: { children: React.ReactNode }) {
  const track = useRef<HTMLUListElement>(null)
  const move = (dir: 1 | -1) => {
    const el = track.current
    el?.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' })
  }

  return (
    <div className="ex">
      <div className="ex-marks" aria-hidden="true">
        <span style={{ '--cm': 120 } as React.CSSProperties}>120 cm</span>
        <span style={{ '--cm': 60 } as React.CSSProperties}>60 cm</span>
      </div>
      <ul className="ex-track" ref={track}>{children}</ul>
      <div className="ex-nav">
        <button type="button" onClick={() => move(-1)} aria-label="Ver piezas anteriores"><ChevronLeft size={20} /></button>
        <button type="button" onClick={() => move(1)} aria-label="Ver más piezas"><ChevronRight size={20} /></button>
      </div>
    </div>
  )
}

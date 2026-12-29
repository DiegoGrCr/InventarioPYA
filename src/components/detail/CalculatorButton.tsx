'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { Calculator, X } from 'lucide-react'

const CLOSE_DISTANCE = 110 // px arrastrados para cerrar
const CLOSE_SPEED = 0.5 // px/ms: un deslizón rápido también cierra

// Botón de calculadora a un lado del precio; abre la calculadora encima de la
// ficha sin perder de vista el producto. En celular sube desde abajo y se
// quita arrastrándola hacia abajo.
export default function CalculatorButton({ title, children }: { title: string; children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  const open = () => {
    const dialog = dialogRef.current
    if (!dialog) return
    dialog.style.transform = ''
    dialog.style.transition = ''
    dialog.showModal()
    dialog.scrollTop = 0
    dialog.querySelector<HTMLInputElement>('input[type="number"]')?.focus()
  }

  // Se escucha con addEventListener porque touchmove debe poder frenar el
  // desplazamiento de la página (React lo registra como pasivo).
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    let startX = 0, startY = 0, lastY = 0, lastTime = 0, speed = 0
    let state: 'idle' | 'maybe' | 'dragging' = 'idle'

    const onStart = (e: TouchEvent) => {
      const sheet = window.matchMedia('(max-width: 768px)').matches
      const onHeader = (e.target as Element).closest('header') !== null
      state = sheet && e.touches.length === 1 && (onHeader || dialog.scrollTop <= 0) ? 'maybe' : 'idle'
      startX = e.touches[0].clientX
      startY = lastY = e.touches[0].clientY
      lastTime = e.timeStamp
      speed = 0
    }
    const onMove = (e: TouchEvent) => {
      if (state === 'idle') return
      const { clientX, clientY } = e.touches[0]
      const dy = clientY - startY
      if (state === 'maybe') {
        if (Math.abs(dy) < 6 && Math.abs(clientX - startX) < 6) return
        // Hacia arriba o de lado es desplazamiento normal, no cerrar
        if (dy <= 0 || Math.abs(clientX - startX) > dy) { state = 'idle'; return }
        state = 'dragging'
        dialog.style.transition = 'none'
      }
      if (e.cancelable) e.preventDefault()
      const elapsed = e.timeStamp - lastTime
      if (elapsed > 0) speed = (clientY - lastY) / elapsed
      lastY = clientY
      lastTime = e.timeStamp
      dialog.style.transform = `translateY(${Math.max(0, dy)}px)`
    }
    const onEnd = (e: TouchEvent) => {
      if (state !== 'dragging') { state = 'idle'; return }
      state = 'idle'
      const flick = speed > CLOSE_SPEED && e.timeStamp - lastTime < 100
      const shouldClose = e.type === 'touchend' && (lastY - startY > CLOSE_DISTANCE || flick)
      dialog.style.transition = 'transform 200ms ease-out'
      dialog.style.transform = shouldClose ? 'translateY(100%)' : ''
      if (shouldClose) window.setTimeout(() => dialog.close(), 200)
    }

    dialog.addEventListener('touchstart', onStart, { passive: true })
    dialog.addEventListener('touchmove', onMove, { passive: false })
    dialog.addEventListener('touchend', onEnd)
    dialog.addEventListener('touchcancel', onEnd)
    return () => {
      dialog.removeEventListener('touchstart', onStart)
      dialog.removeEventListener('touchmove', onMove)
      dialog.removeEventListener('touchend', onEnd)
      dialog.removeEventListener('touchcancel', onEnd)
    }
  }, [])

  return (
    <>
      <button type="button" className="calc-open" onClick={open} aria-haspopup="dialog" aria-label="Calcular material" title="Calcular material">
        <Calculator size={21} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <dialog
        ref={dialogRef}
        className="calc-dialog"
        aria-label={`Calculadora de ${title}`}
        onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close() }}
      >
        <div className="calc-dialog-box">
          <header>
            <div>
              <strong>Calculadora</strong>
              <span>{title}</span>
            </div>
            <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Cerrar calculadora"><X size={20} /></button>
          </header>
          {children}
        </div>
      </dialog>
    </>
  )
}

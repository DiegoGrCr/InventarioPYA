'use client'

import { useRef, type ReactNode } from 'react'
import { Calculator, X } from 'lucide-react'

// Botón de calculadora a un lado del precio; abre la calculadora encima de la
// ficha (en celular sube desde abajo) sin perder de vista el producto.
export default function CalculatorButton({ title, children }: { title: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)

  const open = () => {
    dialog.current?.showModal()
    dialog.current?.querySelector<HTMLInputElement>('input[type="number"]')?.focus()
  }

  return (
    <>
      <button type="button" className="calc-open" onClick={open} aria-haspopup="dialog">
        <Calculator size={26} strokeWidth={1.75} aria-hidden="true" />
        <span>Calcular</span>
      </button>
      <dialog
        ref={dialog}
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
            <button type="button" onClick={() => dialog.current?.close()} aria-label="Cerrar calculadora"><X size={20} /></button>
          </header>
          {children}
        </div>
      </dialog>
    </>
  )
}

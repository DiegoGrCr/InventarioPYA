'use client'

import { useState } from 'react'
import { Plus, Check, X, Loader2 } from 'lucide-react'
import { createSize } from '@/actions/brands'
import { sizeAreaM2 } from '@/lib/pricing'
import type { Size } from '@/lib/types'

const NEW = '__new__'

interface SizeSelectProps {
  sizes: Size[]
  defaultValue?: string | null
  name?: string
  onChange?: (size: Size | null) => void
}

// Selector de medida para el registro de pisos/mallas/cenefas, con la opción
// de dar de alta ahí mismo una medida nueva (con decimales, ej. 60.5 x 60.5).
export default function SizeSelect({ sizes: initialSizes, defaultValue, name = 'size_id', onChange }: SizeSelectProps) {
  const [sizes, setSizes] = useState(initialSizes)
  const [value, setValue] = useState(defaultValue || '')
  const [adding, setAdding] = useState(false)
  const [width, setWidth] = useState('')
  const [height, setHeight] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const sorted = [...sizes].sort((a, b) => a.width * a.height - b.width * b.height || a.width - b.width)
  const selected = sizes.find(s => s.id === value) || null
  const area = selected ? sizeAreaM2(selected.width, selected.height) : null

  const select = (id: string) => {
    setValue(id)
    onChange?.(sizes.find(s => s.id === id) || null)
  }

  const save = async () => {
    const w = parseFloat(width.replace(',', '.'))
    const h = parseFloat(height.replace(',', '.'))
    if (!(w > 0 && h > 0)) { setError('Escribe ancho y alto en cm'); return }
    setSaving(true)
    setError('')
    const res = await createSize(w, h).catch(() => ({ error: 'No hay conexión. Intenta de nuevo.' }))
    setSaving(false)
    if ('error' in res) { setError(res.error); return }
    setSizes(prev => (prev.some(s => s.id === res.size.id) ? prev : [...prev, res.size]))
    setValue(res.size.id)
    onChange?.(res.size)
    setAdding(false)
    setWidth('')
    setHeight('')
  }

  const cancel = () => { setAdding(false); setError(''); setWidth(''); setHeight('') }

  return (
    <>
      <input type="hidden" name={name} value={value} />
      {!adding ? (
        <select
          className="form-select"
          value={value}
          onChange={e => (e.target.value === NEW ? setAdding(true) : select(e.target.value))}
        >
          <option value="">Seleccionar...</option>
          {sorted.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          <option value={NEW}>+ Agregar nueva medida…</option>
        </select>
      ) : (
        <div className="size-new">
          <div className="size-new-inputs is-size">
            <input
              type="number" inputMode="decimal" step="0.1" min="0" className="form-input" autoFocus
              placeholder="Ancho" aria-label="Ancho en cm" value={width} onChange={e => setWidth(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); save() } if (e.key === 'Escape') cancel() }}
            />
            <span aria-hidden>×</span>
            <input
              type="number" inputMode="decimal" step="0.1" min="0" className="form-input"
              placeholder="Alto" aria-label="Alto en cm" value={height} onChange={e => setHeight(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); save() } if (e.key === 'Escape') cancel() }}
            />
            <span className="size-new-unit">cm</span>
          </div>
          <div className="size-new-actions">
            <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
              {saving ? <Loader2 size={15} className="spin" /> : <Check size={15} />} Guardar
            </button>
            <button type="button" className="btn btn-secondary btn-icon" onClick={cancel} aria-label="Cancelar">
              <X size={15} />
            </button>
          </div>
          <small className="size-new-hint">Medida real de la pieza, ej. 60.5 × 60.5</small>
        </div>
      )}
      {error && <small className="size-new-error">{error}</small>}
      {!adding && area && (
        <small className="size-new-hint">Una pieza cubre {area.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')} m²</small>
      )}
      {!adding && !value && (
        <button type="button" className="size-new-link" onClick={() => setAdding(true)}><Plus size={13} /> Agregar nueva medida</button>
      )}
    </>
  )
}

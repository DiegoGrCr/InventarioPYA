'use client'

import { useState } from 'react'
import { Plus, Check, X, Loader2 } from 'lucide-react'
import { createBrand } from '@/actions/brands'
import type { Brand } from '@/lib/types'

const NEW = '__new__'

// Selector de marca para el registro de pisos/mallas/cenefas, con la opción
// de dar de alta ahí mismo una marca que todavía no existe.
export default function BrandSelect({ brands: initialBrands, defaultValue, name = 'brand_id' }: { brands: Brand[]; defaultValue?: string | null; name?: string }) {
  const [brands, setBrands] = useState(initialBrands)
  const [value, setValue] = useState(defaultValue || '')
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [imported, setImported] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const sorted = [...brands].sort((a, b) => a.name.localeCompare(b.name))

  const cancel = () => { setAdding(false); setError(''); setNewName(''); setImported(false) }

  const save = async () => {
    if (!newName.trim()) { setError('Escribe el nombre de la marca'); return }
    setSaving(true)
    setError('')
    const res = await createBrand(newName, imported).catch(() => ({ error: 'No hay conexión. Intenta de nuevo.' }))
    setSaving(false)
    if ('error' in res) { setError(res.error); return }
    setBrands(prev => (prev.some(b => b.id === res.brand.id) ? prev : [...prev, res.brand]))
    setValue(res.brand.id)
    cancel()
  }

  return (
    <>
      <input type="hidden" name={name} value={value} />
      {!adding ? (
        <select className="form-select" value={value} onChange={e => (e.target.value === NEW ? setAdding(true) : setValue(e.target.value))}>
          <option value="">Sin marca</option>
          {sorted.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          <option value={NEW}>+ Agregar nueva marca…</option>
        </select>
      ) : (
        <div className="size-new">
          <div className="size-new-inputs">
            <input
              type="text" className="form-input" autoFocus placeholder="Nombre de la marca" aria-label="Nombre de la marca"
              value={newName} onChange={e => setNewName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); save() } if (e.key === 'Escape') cancel() }}
            />
            <button type="button" className="btn btn-primary btn-icon" onClick={save} disabled={saving} aria-label="Guardar marca">
              {saving ? <Loader2 size={15} className="spin" /> : <Check size={15} />}
            </button>
            <button type="button" className="btn btn-secondary btn-icon" onClick={cancel} aria-label="Cancelar">
              <X size={15} />
            </button>
          </div>
          <label className="size-new-check">
            <input type="checkbox" checked={imported} onChange={e => setImported(e.target.checked)} /> Es marca importada
          </label>
        </div>
      )}
      {error && <small className="size-new-error">{error}</small>}
      {!adding && !value && (
        <button type="button" className="size-new-link" onClick={() => setAdding(true)}><Plus size={13} /> Agregar nueva marca</button>
      )}
    </>
  )
}

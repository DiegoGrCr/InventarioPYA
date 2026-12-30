'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Check, X } from 'lucide-react'
import { COLORS, colorTerms, parseColors } from '@/lib/colors'
import { Brand, Size } from '@/lib/types'

interface ProductFiltersProps {
  brands: Brand[]
  sizes: Size[]
}

export default function ProductFilters({ brands, sizes }: ProductFiltersProps) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Lo elegido se refleja al instante y sobre eso se suma el siguiente filtro,
  // sin esperar a que termine de cargar la página anterior
  const url = searchParams.toString()
  const [prevUrl, setPrevUrl] = useState(url)
  const [selected, setSelected] = useState(url)
  const [metros, setMetros] = useState(searchParams.get('m2') || '')
  if (url !== prevUrl) {
    setPrevUrl(url)
    // Si cambió por fuera (atrás, un enlace del asistente) se toma lo de la página;
    // si es lo que se acaba de elegir aquí, no se toca lo que se esté escribiendo
    if (url !== selected) {
      setSelected(url)
      setMetros(searchParams.get('m2') || '')
    }
  }

  const current = new URLSearchParams(selected)
  const get = (key: string) => current.get(key) || ''

  const setFilter = (key: string, value: string) => {
    const params = new URLSearchParams(selected)
    // Los metros recién escritos se incluyen aunque todavía no se hayan aplicado
    if (timer.current) clearTimeout(timer.current)
    if (Number(metros) > 0) params.set('m2', String(Number(metros)))
    else params.delete('m2')
    if (value) params.set(key, value)
    else params.delete(key)
    params.delete('page')
    setSelected(params.toString())
    router.replace(`/pisos?${params.toString()}`)
  }

  // Metros: se aplica solo al dejar de escribir
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const applyMetros = (value: string) => {
    if (timer.current) clearTimeout(timer.current)
    const clean = Number(value) > 0 ? String(Number(value)) : ''
    if (clean !== get('m2')) setFilter('m2', clean)
  }
  const onMetros = (value: string) => {
    setMetros(value)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => applyMetros(value), 700)
  }

  // El color puede venir de un enlace como "gris" o "cafe": se reconoce igual
  const chosen = parseColors(get('color'))
  const isChosen = (label: string) => chosen.some(c => colorTerms(c) === colorTerms(label))
  const toggleColor = (label: string) => setFilter('color', (isChosen(label)
    ? chosen.filter(c => colorTerms(c) !== colorTerms(label))
    : [...chosen, label]).join(','))
  // Búsquedas que no son un color de la lista (ej. "madera" desde el inicio)
  const others = chosen.filter(c => !COLORS.some(f => f.terms === colorTerms(c)))

  const clearFilters = () => { if (timer.current) clearTimeout(timer.current); setMetros(''); setSelected(''); router.replace('/pisos') }

  const hasFilters = ['material', 'brand_id', 'size_id', 'sort', 'color', 'finish', 'format', 'search', 'm2'].some(get)

  return (
    <div className="pisos-filters">
    <div className="filters-bar">
      <label className={`filter-m2${get('m2') ? ' active' : ''}`}>
        <span>Necesito</span>
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          placeholder="0"
          value={metros}
          onChange={e => onMetros(e.target.value)}
          onBlur={e => applyMetros(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
          aria-label="Metros cuadrados que necesito en existencia"
        />
        <span>m²</span>
      </label>

      <select
        className="form-select"
        value={get('material')}
        onChange={e => setFilter('material', e.target.value)}
        style={{ maxWidth: '160px' }}
      >
        <option value="">Material</option>
        <option value="ceramica">Cerámica</option>
        <option value="porcelana">Porcelana</option>
      </select>

      <select
        className="form-select"
        value={get('brand_id')}
        onChange={e => setFilter('brand_id', e.target.value)}
        style={{ maxWidth: '180px' }}
      >
        <option value="">Marca</option>
        {brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>

      <select
        className="form-select"
        value={get('size_id')}
        onChange={e => setFilter('size_id', e.target.value)}
        style={{ maxWidth: '150px' }}
      >
        <option value="">Medida</option>
        {sizes.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>

      <select
        className="form-select"
        value={get('sort')}
        onChange={e => setFilter('sort', e.target.value)}
        style={{ maxWidth: '190px' }}
      >
        <option value="">Más recientes</option>
        <option value="price_asc">Precio: menor a mayor</option>
        <option value="price_desc">Precio: mayor a menor</option>
      </select>

      {hasFilters && (
        <button className="btn btn-ghost btn-sm" onClick={clearFilters}><X size={14} /> Limpiar</button>
      )}
    </div>

    <div className="color-filter" role="group" aria-label="Colores">
      {others.map(o => (
        <button key={o} type="button" className="filter-chip active" onClick={() => setFilter('color', chosen.filter(c => c !== o).join(','))} aria-label={`Quitar ${o}`}>
          {o} <X size={13} />
        </button>
      ))}
      {COLORS.map(c => {
        const on = isChosen(c.label)
        return (
          <button key={c.label} type="button" className={`color-chip${on ? ' active' : ''}`} aria-pressed={on} onClick={() => toggleColor(c.label)}>
            <i className={c.swatch ? undefined : 'is-multi'} style={c.swatch ? { background: c.swatch } : undefined}>
              {on && <Check size={11} strokeWidth={3.5} color={['Blanco', 'Hueso', 'Beige', 'Multicolor'].includes(c.label) ? '#1b201f' : '#fff'} />}
            </i>
            {c.label}
          </button>
        )
      })}
    </div>
    </div>
  )
}

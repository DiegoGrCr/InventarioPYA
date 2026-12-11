'use client'

import { useState } from 'react'
import { Warehouse, Minus, Plus } from 'lucide-react'
import { useIsAdmin } from '@/contexts/AdminContext'
import { getStockStatus, getStockLabel } from '@/lib/utils'

type Row = { bodega: string; stock: number }

interface StockPanelProps {
  /** Existencias por bodega. Si se omite, el producto maneja un solo total (ej. Baños). */
  rows?: Row[]
  total: number
  /** Unidad en plural: "cajas", "piezas", "bultos"... */
  unit: string
  onAdjustBodega?: (bodega: string, newStock: number) => Promise<unknown>
  onAdjustTotal?: (newStock: number) => Promise<unknown>
  /** Bodegas donde está el producto, cuando no se lleva existencia por bodega (ej. Baños) */
  locations?: string[] | null
}

// "1 unidades" → "1 unidad", "1 cajas" → "1 caja"
const SINGULAR: Record<string, string> = { cajas: 'caja', piezas: 'pieza', bultos: 'bulto', unidades: 'unidad' }
const unitFor = (n: number, unit: string) => (n === 1 ? SINGULAR[unit] ?? unit : unit)

function Stepper({ value, saving, onChange, label }: { value: number; saving: boolean; onChange: (n: number) => void; label: string }) {
  return (
    <div className="stock-control" aria-label={`Ajustar ${label}`}>
      <button className="stock-btn" onClick={() => onChange(value - 1)} disabled={saving || value <= 0} aria-label="Restar uno"><Minus size={14} /></button>
      <span className="stock-value" style={{ opacity: saving ? 0.5 : 1 }}>{value}</span>
      <button className="stock-btn" onClick={() => onChange(value + 1)} disabled={saving} aria-label="Sumar uno"><Plus size={14} /></button>
    </div>
  )
}

export default function StockPanel({ rows: initialRows, total: initialTotal, unit, onAdjustBodega, onAdjustTotal, locations }: StockPanelProps) {
  const isAdmin = useIsAdmin()
  const byBodega = initialRows !== undefined
  // La bodega con más existencias va primero: es la que el personal busca
  const [rows, setRows] = useState<Row[]>(() => [...(initialRows || [])].sort((a, b) => b.stock - a.stock))
  const [single, setSingle] = useState(initialTotal)
  const [saving, setSaving] = useState<string | null>(null)

  // El total por bodega se recalcula al ajustar, para que la cifra grande no quede desfasada
  const total = byBodega && rows.length > 0 ? rows.reduce((s, r) => s + r.stock, 0) : byBodega ? initialTotal : single
  const status = getStockStatus(total)
  const max = Math.max(1, ...rows.map(r => r.stock))

  // Resumen de dónde hay existencia, visible junto al total sin hacer scroll
  const withStock = rows.filter(r => r.stock > 0)
  const where = !byBodega
    ? (locations && locations.length > 0 ? (locations.length === 1 ? `en ${locations[0]}` : `en ${locations.length} bodegas`) : null)
    : withStock.length === 0 ? null
    : withStock.length <= 2 ? `en ${withStock.map(r => r.bodega).join(' y ')}`
    : `en ${withStock.length} bodegas`

  const adjustBodega = async (bodega: string, n: number) => {
    if (n < 0 || !onAdjustBodega) return
    setRows(prev => prev.map(r => (r.bodega === bodega ? { ...r, stock: n } : r)))
    setSaving(bodega)
    await onAdjustBodega(bodega, n)
    setSaving(null)
  }

  const adjustTotal = async (n: number) => {
    if (n < 0 || !onAdjustTotal) return
    setSingle(n)
    setSaving('total')
    await onAdjustTotal(n)
    setSaving(null)
  }

  return (
    <div className="stock-panel">
      <div className="stock-panel-head">
        <div>
          <div className="stock-panel-label">Existencias</div>
          <div className="stock-panel-total">{total} <span>{unitFor(total, unit)}</span></div>
          {where && <div className="stock-panel-where"><Warehouse size={13} /> {where}</div>}
        </div>
        <span className={`stock-pill is-${status}`}>{getStockLabel(total)}</span>
      </div>

      {!byBodega && isAdmin && onAdjustTotal && (
        <div className="bodega-row">
          <span className="bodega-name">Ajustar existencias</span>
          <Stepper value={single} saving={saving === 'total'} onChange={adjustTotal} label="existencias" />
        </div>
      )}

      {byBodega && rows.length > 0 && (
        <ul className="bodega-list">
          {rows.map(r => (
            <li key={r.bodega} className={`bodega-row${r.stock <= 0 ? ' is-empty' : ''}`}>
              <div className="bodega-info">
                <span className="bodega-name"><Warehouse size={15} /> {r.bodega}</span>
                <span className="bodega-bar" aria-hidden="true"><i style={{ width: `${(r.stock / max) * 100}%` }} /></span>
              </div>
              {isAdmin && onAdjustBodega ? (
                <Stepper value={r.stock} saving={saving === r.bodega} onChange={n => adjustBodega(r.bodega, n)} label={r.bodega} />
              ) : (
                <span className="bodega-qty">{r.stock} <small>{unitFor(r.stock, unit)}</small></span>
              )}
            </li>
          ))}
        </ul>
      )}

      {!byBodega && locations && locations.length > 0 && (
        <ul className="bodega-list">
          {locations.map(b => (
            <li key={b} className="bodega-row">
              <span className="bodega-name"><Warehouse size={15} /> {b}</span>
            </li>
          ))}
        </ul>
      )}

      {byBodega && rows.length === 0 && (
        <p className="stock-panel-empty">Sin bodega asignada</p>
      )}
    </div>
  )
}

'use client'

import { updateBanoStock } from '@/actions/banos'
import StockPanel from '@/components/detail/StockPanel'

interface BanoStockControlProps {
  banoId: string
  initialStock: number
  locations?: string[] | null
}

export default function BanoStockControl({ banoId, initialStock, locations }: BanoStockControlProps) {
  return (
    <StockPanel
      total={initialStock}
      unit="piezas"
      locations={locations}
      onAdjustTotal={n => updateBanoStock(banoId, n)}
    />
  )
}

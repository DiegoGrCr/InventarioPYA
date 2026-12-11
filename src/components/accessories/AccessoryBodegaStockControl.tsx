'use client'

import { adjustAccessoryBodegaStock } from '@/actions/accessories'
import StockPanel from '@/components/detail/StockPanel'

interface AccessoryBodegaStockControlProps {
  accessoryId: string
  initialStock: { bodega: string; stock: number }[]
  total: number
  unit: string
}

export default function AccessoryBodegaStockControl({ accessoryId, initialStock, total, unit }: AccessoryBodegaStockControlProps) {
  return (
    <StockPanel
      rows={initialStock}
      total={total}
      unit={unit}
      onAdjustBodega={(bodega, n) => adjustAccessoryBodegaStock(accessoryId, bodega, n)}
    />
  )
}

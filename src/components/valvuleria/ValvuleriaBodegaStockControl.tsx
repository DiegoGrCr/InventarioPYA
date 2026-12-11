'use client'

import { adjustValvuleriaBodegaStock } from '@/actions/valvuleria'
import StockPanel from '@/components/detail/StockPanel'

interface ValvuleriaBodegaStockControlProps {
  valvuleriaId: string
  initialStock: { bodega: string; stock: number }[]
  total: number
  unit: string
}

export default function ValvuleriaBodegaStockControl({ valvuleriaId, initialStock, total, unit }: ValvuleriaBodegaStockControlProps) {
  return (
    <StockPanel
      rows={initialStock}
      total={total}
      unit={unit}
      onAdjustBodega={(bodega, n) => adjustValvuleriaBodegaStock(valvuleriaId, bodega, n)}
    />
  )
}

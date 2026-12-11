'use client'

import { adjustCenefaBodegaStock } from '@/actions/cenefas'
import StockPanel from '@/components/detail/StockPanel'

interface CenefaBodegaStockControlProps {
  cenefaId: string
  initialStock: { bodega: string; stock: number }[]
  total: number
  unit: string
}

export default function CenefaBodegaStockControl({ cenefaId, initialStock, total, unit }: CenefaBodegaStockControlProps) {
  return (
    <StockPanel
      rows={initialStock}
      total={total}
      unit={unit}
      onAdjustBodega={(bodega, n) => adjustCenefaBodegaStock(cenefaId, bodega, n)}
    />
  )
}

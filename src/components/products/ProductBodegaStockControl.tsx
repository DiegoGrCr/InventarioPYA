'use client'

import { adjustProductBodegaStock } from '@/actions/products'
import StockPanel from '@/components/detail/StockPanel'

interface ProductBodegaStockControlProps {
  productId: string
  initialStock: { bodega: string; stock: number }[]
  total: number
  unit: string
}

export default function ProductBodegaStockControl({ productId, initialStock, total, unit }: ProductBodegaStockControlProps) {
  return (
    <StockPanel
      rows={initialStock}
      total={total}
      unit={unit}
      onAdjustBodega={(bodega, n) => adjustProductBodegaStock(productId, bodega, n)}
    />
  )
}

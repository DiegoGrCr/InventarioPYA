'use client'

import { adjustMeshBodegaStock } from '@/actions/meshes'
import StockPanel from '@/components/detail/StockPanel'

interface MeshBodegaStockControlProps {
  meshId: string
  initialStock: { bodega: string; stock: number }[]
  total: number
  unit: string
}

export default function MeshBodegaStockControl({ meshId, initialStock, total, unit }: MeshBodegaStockControlProps) {
  return (
    <StockPanel
      rows={initialStock}
      total={total}
      unit={unit}
      onAdjustBodega={(bodega, n) => adjustMeshBodegaStock(meshId, bodega, n)}
    />
  )
}

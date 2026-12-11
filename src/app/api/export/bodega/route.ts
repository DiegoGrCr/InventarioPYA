import { NextRequest, NextResponse } from 'next/server'
import { isAdminSession } from '@/lib/auth'
import { WAREHOUSES } from '@/lib/types'
import { buildBodegaWorkbook } from '@/lib/bodegaExcel'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Descarga el inventario de una bodega en Excel, con el mismo formato que su
// archivo de Google Sheets. Solo administradores.
export async function GET(req: NextRequest) {
  if (!(await isAdminSession())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const bodega = req.nextUrl.searchParams.get('bodega') || ''
  if (!(WAREHOUSES as readonly string[]).includes(bodega)) {
    return NextResponse.json({ error: 'Bodega inválida' }, { status: 400 })
  }

  const workbook = await buildBodegaWorkbook(bodega)
  const buffer = await workbook.xlsx.writeBuffer()
  const date = new Date().toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City' }).replace(/\//g, '-')
  const filename = `Inventario ${bodega} ${date}.xlsx`

  return new NextResponse(buffer as ArrayBuffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="inventario.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'Cache-Control': 'no-store',
    },
  })
}

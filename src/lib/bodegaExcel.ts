import ExcelJS from 'exceljs'
import sharp from 'sharp'
import { createPlainSupabaseClient } from './supabase/plainClient'
import { groupByBrand, sortByFormatoThenName, sanitizeTabName } from './inventoryGrouping'
import { fetchMasterData, stockToBoxesAndPieces } from './sheetSync'
import { fetchMeshMasterData, sortMeshRows } from './meshSheetSync'
import { fetchCenefaMasterData, sortCenefaRows } from './cenefaSheetSync'
import { fetchAccessoryMasterData, sortAccessoryRows } from './accessorySheetSync'
import { fetchValvuleriaMasterData, sortValvuleriaRows } from './valvuleriaSheetSync'

// Excel del inventario de UNA bodega con el mismo formato que su archivo de
// Google Sheets (el de Arroyo de Cañas): una pestaña por marca de pisos y
// luego Adhesivos, Mallas, Cenefas y Valvulería; mismos encabezados, anchos,
// orden, celdas combinadas y colores de stock en 0 / stock bajo. Usa las
// mismas consultas que la sincronización, así que el contenido coincide.

const COLORS = { headerBg: 'FFD9E2F3', headerText: 'FF1E293B', zeroBg: 'FFF8D7DA', lowBg: 'FFFFF3CD', border: 'FFB0B8C1' }
const LOW_STOCK_THRESHOLD = 7
const THIN = { style: 'thin' as const, color: { argb: COLORS.border } }
const BORDERS = { top: THIN, left: THIN, bottom: THIN, right: THIN }
const MONEY = '"$"#,##0.##'
const PHOTO_PX = 100
const PHOTO_ROW_PT = 81

type Cell = string | number | null | undefined

interface ColSpec {
  header: string
  width: number
  numFmt?: string
  center?: boolean
  wrap?: boolean
}

interface SheetSpec {
  title: string
  cols: ColSpec[]
  rows: Cell[][]
  /** índice (0) de la columna con la cantidad, para pintar 0 / stock bajo */
  stockCol: number
  /** desde qué columna (0) se pinta la fila cuando no hay stock */
  highlightFrom: number
  /** columnas (0) cuyas corridas de valores iguales se combinan */
  mergeCols?: number[]
  /** columna (0) de foto + URL de cada fila */
  photoCol?: number
  photos?: (string | null)[]
}

function addSheet(wb: ExcelJS.Workbook, used: Set<string>, spec: SheetSpec) {
  const ws = wb.addWorksheet(sanitizeTabName(spec.title, used, 31))
  const n = spec.cols.length

  ws.columns = spec.cols.map(c => ({ width: c.width }))
  const head = ws.getRow(1)
  spec.cols.forEach((c, i) => {
    const cell = head.getCell(i + 1)
    cell.value = c.header
    cell.font = { bold: true, color: { argb: COLORS.headerText } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerBg } }
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
    cell.border = BORDERS
  })
  head.height = 31.5

  spec.rows.forEach((values, r) => {
    const row = ws.getRow(r + 2)
    const stock = Number(values[spec.stockCol] ?? 0)
    const bg = stock === 0 ? COLORS.zeroBg : stock <= LOW_STOCK_THRESHOLD ? COLORS.lowBg : null
    spec.cols.forEach((c, i) => {
      const cell = row.getCell(i + 1)
      const v = values[i]
      cell.value = v === null || v === undefined ? '' : v
      if (c.numFmt) cell.numFmt = c.numFmt
      cell.alignment = { vertical: 'middle', horizontal: c.center ? 'center' : undefined, wrapText: c.wrap }
      cell.border = BORDERS
      if (bg && i >= spec.highlightFrom) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } }
    })
    if (spec.photoCol !== undefined) row.height = PHOTO_ROW_PT
  })

  for (const col of spec.mergeCols || []) {
    let start = 0
    for (let r = 1; r <= spec.rows.length; r++) {
      if (r === spec.rows.length || spec.rows[r][col] !== spec.rows[start][col]) {
        if (r - start > 1) ws.mergeCells(start + 2, col + 1, r + 1, col + 1)
        start = r
      }
    }
  }

  ws.views = [{ state: 'frozen', ySplit: 1 }]
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: n } }
  return ws
}

// Las fotos originales pesan varios MB: se piden reducidas y se convierten a
// una miniatura JPEG antes de meterlas al archivo, para que pese poco.
async function download(url: string): Promise<Response | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000), cache: 'no-store' })
    return res.ok ? res : null
  } catch {
    return null
  }
}

async function fetchPhoto(url: string): Promise<ArrayBuffer | null> {
  try {
    // Primero la versión ya reducida que genera Supabase; si no, la original.
    const small = url.includes('/storage/v1/object/public/')
      ? `${url.replace('/storage/v1/object/public/', '/storage/v1/render/image/public/')}?width=${PHOTO_PX * 2}&height=${PHOTO_PX * 2}&resize=contain`
      : null
    const res = (small && (await download(small))) || (await download(url))
    if (!res) return null
    const out = await sharp(Buffer.from(await res.arrayBuffer()))
      .rotate()
      .resize(PHOTO_PX * 2, PHOTO_PX * 2, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 78 })
      .toBuffer()
    return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer
  } catch {
    return null
  }
}

async function addPhotos(wb: ExcelJS.Workbook, ws: ExcelJS.Worksheet, col: number, urls: (string | null)[]) {
  const jobs = urls.map((u, i) => ({ u, i })).filter((j): j is { u: string; i: number } => !!j.u)
  let next = 0
  const worker = async () => {
    while (next < jobs.length) {
      const { u, i } = jobs[next++]
      const img = await fetchPhoto(u)
      if (!img) continue
      const id = wb.addImage({ buffer: img as unknown as ExcelJS.Buffer, extension: 'jpeg' })
      ws.addImage(id, { tl: { col: col + 0.05, row: i + 1 + 0.04 }, ext: { width: PHOTO_PX, height: PHOTO_PX }, editAs: 'oneCell' })
    }
  }
  await Promise.all(Array.from({ length: 12 }, worker))
}

export async function buildBodegaWorkbook(bodega: string) {
  const supabase = createPlainSupabaseClient()
  const [p, m, c, a, v] = await Promise.all([
    fetchMasterData(supabase, [bodega]),
    fetchMeshMasterData(supabase, [bodega]),
    fetchCenefaMasterData(supabase, [bodega]),
    fetchAccessoryMasterData(supabase, [bodega]),
    fetchValvuleriaMasterData(supabase, [bodega]),
  ])
  const pisos = p.get(bodega) || []
  const mallas = m.get(bodega) || []
  const cenefas = c.get(bodega) || []
  const adhesivos = a.get(bodega) || []
  const valvuleria = v.get(bodega) || []

  const wb = new ExcelJS.Workbook()
  wb.creator = 'Pisos y Azulejos de Jalpan'
  wb.created = new Date()
  const used = new Set<string>()

  // Pisos: una pestaña por marca
  const byBrand = groupByBrand(pisos)
  const brands = Array.from(byBrand.keys()).sort((a, b) => a.localeCompare(b))
  for (const brand of brands) {
    const rows = sortByFormatoThenName(byBrand.get(brand)!)
    addSheet(wb, used, {
      title: brand,
      cols: [
        { header: 'FORMATO', width: 10.13, center: true },
        { header: 'SKU', width: 13.88, center: true },
        { header: 'DESCRIPCIÓN', width: 30.13 },
        { header: 'PIEZAS X CAJA', width: 12.63, numFmt: '0' },
        { header: 'M² X CAJA', width: 11.38, numFmt: '0.00' },
        { header: 'CAJAS EN EXISTENCIA', width: 16.38, numFmt: '0' },
        { header: 'PIEZAS SUELTAS', width: 15.13, numFmt: '0' },
        { header: 'PRECIO', width: 12.63, numFmt: MONEY },
        { header: 'FECHA ACTUALIZACIÓN', width: 17.63, numFmt: 'dd/mm/yyyy' },
      ],
      rows: rows.map(it => {
        const { cajas, piezasSueltas } = stockToBoxesAndPieces(it)
        return [it.formato, it.sku, it.name, it.piezas, it.m2, cajas, piezasSueltas, it.precio, '']
      }),
      stockCol: 5,
      highlightFrom: 1,
      mergeCols: [0],
    })
  }

  {
    const rows = sortAccessoryRows(adhesivos)
    addSheet(wb, used, {
      title: 'Adhesivos',
      cols: [
        { header: 'CATEGORÍA', width: 16.38, center: true },
        { header: 'MARCA', width: 13.88, center: true },
        { header: 'SKU', width: 13.88, center: true },
        { header: 'DESCRIPCIÓN', width: 30.13 },
        { header: 'CANTIDAD', width: 16.38, numFmt: '0' },
        { header: 'PRECIO', width: 12.63, numFmt: MONEY },
        { header: 'FECHA ACTUALIZACIÓN', width: 17.63, numFmt: 'dd/mm/yyyy' },
      ],
      rows: rows.map(it => [it.category === 'adhesivo' ? 'Adhesivo' : 'Boquilla', it.brand || 'Sin marca', it.sku, it.name, it.stock, it.precio, '']),
      stockCol: 4,
      highlightFrom: 2,
      mergeCols: [0],
    })
    // MARCA se combina por corridas, pero sin cruzar de una categoría a otra
    const ws = wb.getWorksheet(wb.worksheets.length)!
    let start = 0
    for (let r = 1; r <= rows.length; r++) {
      const same = r < rows.length && rows[r].category === rows[start].category && (rows[r].brand || '') === (rows[start].brand || '')
      if (!same) {
        if (r - start > 1) ws.mergeCells(start + 2, 2, r + 1, 2)
        start = r
      }
    }
  }

  {
    const rows = sortMeshRows(mallas)
    const ws = addSheet(wb, used, {
      title: 'Mallas',
      cols: [
        { header: 'FOTO', width: 14.38 },
        { header: 'MARCA', width: 13.88 },
        { header: 'FORMATO', width: 10.13, center: true },
        { header: 'SKU', width: 13.88, center: true },
        { header: 'DESCRIPCIÓN', width: 27.63, wrap: true },
        { header: 'PIEZAS X CAJA', width: 12.63, numFmt: '0' },
        { header: 'M² X CAJA', width: 11.38, numFmt: '0.00' },
        { header: 'CAJAS EN EXISTENCIA', width: 18.88, numFmt: '0' },
        { header: 'PRECIO', width: 12.63, numFmt: MONEY },
        { header: 'FECHA ACTUALIZACIÓN', width: 17.63, numFmt: 'dd/mm/yyyy' },
      ],
      rows: rows.map(it => ['', it.brand || 'Sin marca', it.formato, it.sku, it.name, it.piezas, it.m2, it.stock, it.precio, '']),
      stockCol: 7,
      highlightFrom: 1,
      photoCol: 0,
    })
    await addPhotos(wb, ws, 0, rows.map(r => r.imageUrl))
  }

  {
    const rows = sortCenefaRows(cenefas)
    addSheet(wb, used, {
      title: 'Cenefas',
      cols: [
        { header: 'MARCA', width: 13.88 },
        { header: 'FORMATO', width: 10.13, center: true },
        { header: 'SKU', width: 13.88, center: true },
        { header: 'DESCRIPCIÓN', width: 27.63 },
        { header: 'PIEZAS X CAJA', width: 12.63, numFmt: '0' },
        { header: 'M² X CAJA', width: 11.38, numFmt: '0.00' },
        { header: 'CAJAS EN EXISTENCIA', width: 18.88, numFmt: '0' },
        { header: 'PRECIO', width: 12.63, numFmt: MONEY },
        { header: 'FECHA ACTUALIZACIÓN', width: 17.63, numFmt: 'dd/mm/yyyy' },
      ],
      rows: rows.map(it => [it.brand || 'Sin marca', it.formato, it.sku, it.name, it.piezas, it.m2, it.stock, it.precio, '']),
      stockCol: 6,
      highlightFrom: 0,
    })
  }

  {
    const rows = sortValvuleriaRows(valvuleria)
    const ws = addSheet(wb, used, {
      title: 'Valvulería',
      cols: [
        { header: 'FOTO', width: 14.38 },
        { header: 'MARCA', width: 13.88 },
        { header: 'SKU', width: 13.88 },
        { header: 'DESCRIPCIÓN', width: 27.63, wrap: true },
        { header: 'CANTIDAD', width: 16.38, numFmt: '0' },
        { header: 'PRECIO', width: 12.63, numFmt: MONEY },
        { header: 'FECHA ACTUALIZACIÓN', width: 17.63, numFmt: 'dd/mm/yyyy' },
        { header: 'COMENTARIOS', width: 30.13, wrap: true },
      ],
      rows: rows.map(it => ['', it.brand || 'Sin marca', it.sku, it.name, it.stock, it.precio, '', it.comments]),
      stockCol: 4,
      highlightFrom: 1,
      photoCol: 0,
    })
    await addPhotos(wb, ws, 0, rows.map(r => r.imageUrl))
  }

  return wb
}

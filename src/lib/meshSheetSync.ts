import { sheets_v4 } from 'googleapis'
import { createPlainSupabaseClient } from './supabase/plainClient'
import type { BodegaConfig } from './sheetSync'
import { isFullyEditableBodega } from './sheetSync'
import {
  listTabs, batchGetTabValues, batchWriteCells, batchClearTabs,
  applyStructuralRequests, createMissingTabs, buildMeshProtectionRequests,
  buildMeshHideColumnsRequest, buildFreezeHeaderRequest, buildMeshZeroStockHighlightRequest, buildMeshLowStockHighlightRequest,
  buildMeshRepeatableStyleRequests, cellRange, rowRangeMesh, colRange,
  getSheetProtectionState, buildClearProtectionsAndFormatsRequests,
  COL_MESH, HEADERS_MESH, MESH_TAB_NAME, TabInfo, CellValue,
} from './googleSheets'

// -------- Datos maestros (BDD → qué DEBERÍA haber en la pestaña "Mallas" de cada bodega) --------

interface MeshMasterRow {
  meshId: string
  name: string
  brand: string
  formato: string
  sku: string | null
  piezas: number | null
  m2: number | null
  precio: number | null
  stock: number
  imageUrl: string | null
}

export async function fetchMeshMasterData(supabase: ReturnType<typeof createPlainSupabaseClient>, bodegas: string[]): Promise<Map<string, MeshMasterRow[]>> {
  const result = new Map<string, MeshMasterRow[]>()
  bodegas.forEach(b => result.set(b, []))
  if (bodegas.length === 0) return result

  const { data, error } = await supabase
    .from('mesh_bodega_stock')
    .select('bodega, stock, mesh:meshes!inner(id, name, sku, price_per_sqm, pieces_per_box, sqm_per_box, sale_unit, is_active, image_url, brand:brands(name), size:sizes(label))')
    .in('bodega', bodegas)
    .eq('mesh.is_active', true)

  if (error) throw new Error(`Error leyendo mesh_bodega_stock: ${error.message}`)

  interface MeshJoin {
    id: string; name: string; sku: string | null; price_per_sqm: number | null; pieces_per_box: number | null
    sqm_per_box: number | null; image_url: string | null; brand: { name: string } | null; size: { label: string } | null
  }

  ;(data || []).forEach(row => {
    const m = row.mesh as unknown as MeshJoin | null
    if (!m) return
    const list = result.get(row.bodega)
    if (!list) return
    list.push({
      meshId: m.id, name: m.name, brand: m.brand?.name || '', formato: m.size?.label || '', sku: m.sku,
      piezas: m.pieces_per_box, m2: m.sqm_per_box, precio: m.price_per_sqm, stock: row.stock, imageUrl: m.image_url,
    })
  })
  return result
}

// mode 4 = tamaño fijo en píxeles, para que todas las fotos midan lo mismo en
// la tabla sin importar el tamaño real de la imagen subida en la página.
function imageFormula(url: string | null): string {
  return url ? `=IMAGE("${url}",4,100,100)` : ''
}

export function sortMeshRows(rows: MeshMasterRow[]): MeshMasterRow[] {
  return [...rows].sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name))
}

// -------- Fase A: leer la pestaña y detectar qué cambió del lado del personal --------
// Mismas reglas de valor inválido ya probadas para Pisos/Adhesivos.

interface ParsedMeshRow {
  meshId: string
  marca: string
  formato: string
  rowIndex1: number
  name: string
  price: number | null
  priceInvalid: boolean
  stock: number
  stockInvalid: boolean
  trackedName: string
  trackedPrice: number | null
  sku: string
  trackedSku: string
  piezas: number | null
  piezasInvalid: boolean
  trackedPiezas: number | null
  m2: number | null
  m2Invalid: boolean
  trackedM2: number | null
  // Control 100% manual del encargado de inventarios — ver el mismo campo
  // en sheetSync.ts (Pisos). Solo se lee para preservarla en una
  // reconstrucción completa, el sync nunca la compara ni la escribe.
  fechaActualizacion: string
}

function cellRaw(v: CellValue | undefined): string {
  return String(v ?? '')
}

function cellIdText(v: CellValue | undefined): string {
  return cellRaw(v).trim()
}

function cellNum(v: CellValue | undefined): number | null {
  if (typeof v === 'number') return v
  const s = cellIdText(v)
  if (s === '') return null
  const n = parseFloat(s)
  return Number.isFinite(n) ? n : null
}

function parseMeshTabRows(rows: CellValue[][]): ParsedMeshRow[] {
  const out: ParsedMeshRow[] = []
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i]
    const meshId = cellIdText(r[COL_MESH.MESH_ID])
    if (!meshId) continue

    const priceText = cellIdText(r[COL_MESH.PRECIO])
    const priceNum = cellNum(r[COL_MESH.PRECIO])
    const priceInvalid = (priceText !== '' && priceNum === null) || (priceNum !== null && priceNum < 0)

    const stockText = cellIdText(r[COL_MESH.CAJAS_EN_EXISTENCIA])
    const stockNum = cellNum(r[COL_MESH.CAJAS_EN_EXISTENCIA])
    const stockInvalid = (stockText !== '' && stockNum === null) || (stockNum !== null && stockNum < 0)

    const piezasText = cellIdText(r[COL_MESH.PIEZAS_X_CAJA])
    const piezasNum = cellNum(r[COL_MESH.PIEZAS_X_CAJA])
    const piezasInvalid = (piezasText !== '' && piezasNum === null) || (piezasNum !== null && piezasNum < 0)

    const m2Text = cellIdText(r[COL_MESH.M2_X_CAJA])
    const m2Num = cellNum(r[COL_MESH.M2_X_CAJA])
    const m2Invalid = (m2Text !== '' && m2Num === null) || (m2Num !== null && m2Num < 0)

    out.push({
      meshId,
      marca: cellRaw(r[COL_MESH.MARCA]).trim(),
      formato: cellRaw(r[COL_MESH.FORMATO]).trim(),
      rowIndex1: i + 1,
      name: cellRaw(r[COL_MESH.DESCRIPCION]),
      price: priceNum,
      priceInvalid,
      stock: stockInvalid ? 0 : (stockNum ?? 0),
      stockInvalid,
      trackedName: cellRaw(r[COL_MESH.LAST_SYNCED_NAME]),
      trackedPrice: cellNum(r[COL_MESH.LAST_SYNCED_PRICE]),
      sku: cellIdText(r[COL_MESH.SKU]),
      trackedSku: cellIdText(r[COL_MESH.LAST_SYNCED_SKU]),
      piezas: piezasNum,
      piezasInvalid,
      trackedPiezas: cellNum(r[COL_MESH.LAST_SYNCED_PIEZAS]),
      m2: m2Num,
      m2Invalid,
      trackedM2: cellNum(r[COL_MESH.LAST_SYNCED_M2]),
      fechaActualizacion: cellRaw(r[COL_MESH.FECHA_ACTUALIZACION]),
    })
  }
  return out
}

interface MeshBodegaSheetState {
  config: BodegaConfig
  tab: TabInfo | null
  rows: ParsedMeshRow[]
}

interface MeshPullMapEntry { name?: string; price?: number | null; sku?: string | null; piezas?: number | null; m2?: number | null }

interface MeshPullOutcome {
  pullMap: Map<string, MeshPullMapEntry>
  stockPushes: { meshId: string; bodega: string; stock: number }[]
  conflicts: { meshId: string; field: 'name' | 'price' | 'sku' | 'piezas' | 'm2' }[]
  sheetStates: MeshBodegaSheetState[]
}

async function pullMeshPhase(
  sheets: sheets_v4.Sheets,
  configs: BodegaConfig[],
  masterBefore: Map<string, MeshMasterRow[]>,
  invocationId: string,
): Promise<MeshPullOutcome> {
  const pullMap = new Map<string, MeshPullMapEntry>()
  const stockPushes: MeshPullOutcome['stockPushes'] = []
  const conflicts: MeshPullOutcome['conflicts'] = []
  const sheetStates: MeshBodegaSheetState[] = []

  for (const config of configs) {
    const validIds = new Set((masterBefore.get(config.bodega) || []).map(r => r.meshId))

    console.log(`[sync-mesh ${invocationId}] listTabs bodega=${config.bodega} spreadsheetId=${config.spreadsheetId}`)
    const tabs = await listTabs(sheets, config.spreadsheetId)
    const tab = tabs.find(t => t.title === MESH_TAB_NAME) || null

    let rows: ParsedMeshRow[] = []
    if (tab) {
      const values = await batchGetTabValues(sheets, config.spreadsheetId, [MESH_TAB_NAME])
      rows = parseMeshTabRows(values.get(MESH_TAB_NAME) || [])
      for (const row of rows) {
        if (!validIds.has(row.meshId)) continue

        if (!row.stockInvalid) {
          stockPushes.push({ meshId: row.meshId, bodega: config.bodega, stock: row.stock })
        }

        if (row.name && row.name !== row.trackedName) {
          const existing = pullMap.get(row.meshId)
          if (existing?.name !== undefined && existing.name !== row.name) conflicts.push({ meshId: row.meshId, field: 'name' })
          pullMap.set(row.meshId, { ...existing, name: row.name })
        }
        if (!row.priceInvalid && row.price !== row.trackedPrice) {
          const existing = pullMap.get(row.meshId)
          if (existing?.price !== undefined && existing.price !== row.price) conflicts.push({ meshId: row.meshId, field: 'price' })
          pullMap.set(row.meshId, { ...existing, price: row.price })
        }
        if (row.sku !== row.trackedSku) {
          const existing = pullMap.get(row.meshId)
          if (existing?.sku !== undefined && existing.sku !== (row.sku || null)) conflicts.push({ meshId: row.meshId, field: 'sku' })
          pullMap.set(row.meshId, { ...existing, sku: row.sku || null })
        }
        if (!row.piezasInvalid && row.piezas !== row.trackedPiezas) {
          const existing = pullMap.get(row.meshId)
          if (existing?.piezas !== undefined && existing.piezas !== row.piezas) conflicts.push({ meshId: row.meshId, field: 'piezas' })
          pullMap.set(row.meshId, { ...existing, piezas: row.piezas })
        }
        if (!row.m2Invalid && row.m2 !== row.trackedM2) {
          const existing = pullMap.get(row.meshId)
          if (existing?.m2 !== undefined && existing.m2 !== row.m2) conflicts.push({ meshId: row.meshId, field: 'm2' })
          pullMap.set(row.meshId, { ...existing, m2: row.m2 })
        }
      }
    }
    sheetStates.push({ config, tab, rows })
  }

  return { pullMap, stockPushes, conflicts, sheetStates }
}

async function recomputeMeshStockTotal(supabase: ReturnType<typeof createPlainSupabaseClient>, meshId: string) {
  const { data } = await supabase.from('mesh_bodega_stock').select('stock').eq('mesh_id', meshId)
  const total = (data || []).reduce((sum: number, r: { stock: number }) => sum + r.stock, 0)
  await supabase.from('meshes').update({ stock: total }).eq('id', meshId)
}

async function applyMeshPulls(
  supabase: ReturnType<typeof createPlainSupabaseClient>,
  master: Map<string, MeshMasterRow[]>,
  pullMap: MeshPullOutcome['pullMap'],
  stockPushes: MeshPullOutcome['stockPushes'],
) {
  const sqmByMesh = new Map<string, number | null>()
  const priceByMesh = new Map<string, number | null>()
  master.forEach(rows => rows.forEach(r => {
    if (!sqmByMesh.has(r.meshId)) sqmByMesh.set(r.meshId, r.m2)
    if (!priceByMesh.has(r.meshId)) priceByMesh.set(r.meshId, r.precio)
  }))

  await Promise.all(Array.from(pullMap.entries()).map(async ([id, changes]) => {
    const patch: Record<string, unknown> = {}
    if (changes.name !== undefined) patch.name = changes.name
    if (changes.sku !== undefined) patch.sku = changes.sku
    if (changes.piezas !== undefined) patch.pieces_per_box = changes.piezas
    if (changes.price !== undefined) patch.price_per_sqm = changes.price
    if (changes.m2 !== undefined) patch.sqm_per_box = changes.m2

    if (changes.price !== undefined || changes.m2 !== undefined) {
      const finalPrice = changes.price !== undefined ? changes.price : (priceByMesh.get(id) ?? null)
      const finalSqm = changes.m2 !== undefined ? changes.m2 : (sqmByMesh.get(id) ?? null)
      patch.price_per_box = (finalPrice != null && finalSqm) ? parseFloat((finalPrice * finalSqm).toFixed(2)) : null
    }

    if (Object.keys(patch).length > 0) {
      const { error } = await supabase.from('meshes').update(patch).eq('id', id)
      if (error) console.error(`[sync-mesh] no se pudo aplicar el cambio de Sheets a la malla ${id}: ${error.message}`)
    }
  }))

  await Promise.all(stockPushes.map(s =>
    supabase.from('mesh_bodega_stock').upsert({ mesh_id: s.meshId, bodega: s.bodega, stock: s.stock }, { onConflict: 'mesh_id,bodega' })
  ))

  const affected = new Set<string>([...pullMap.keys(), ...stockPushes.map(s => s.meshId)])
  await Promise.all(Array.from(affected).map(id => recomputeMeshStockTotal(supabase, id)))
}

// -------- Fase B: reconciliar la pestaña contra los datos ya actualizados --------

function buildMeshTabContentValues(rows: MeshMasterRow[], preservedFechas: Map<string, string>): (string | number)[][] {
  // FOTO (col 0) va en blanco aquí a propósito: este arreglo se escribe con
  // RAW (ver batchWriteCells), que guardaría la fórmula =IMAGE(...) como
  // texto literal en vez de evaluarla. Se llena aparte con
  // buildMeshFotoValues() en una llamada separada con USER_ENTERED.
  return sortMeshRows(rows).map(it => [
    '', it.brand || 'Sin marca', it.formato || '', it.sku ?? '', it.name, it.piezas ?? '', it.m2 ?? '', it.stock, it.precio ?? '', preservedFechas.get(it.meshId) || '',
    it.meshId, it.name, it.precio ?? '', it.sku ?? '', it.piezas ?? '', it.m2 ?? '',
  ])
}

function buildMeshFotoValues(rows: MeshMasterRow[]): string[][] {
  return sortMeshRows(rows).map(it => [imageFormula(it.imageUrl)])
}

export interface MeshBodegaResult { bodega: string; rebuilt: boolean; cellsWritten: number; error?: string; needsReview?: boolean }

async function reconcileMeshBodega(
  sheets: sheets_v4.Sheets,
  state: MeshBodegaSheetState,
  freshRows: MeshMasterRow[],
  allowStructural: boolean,
  invocationId: string,
): Promise<MeshBodegaResult> {
  const { config, tab, rows: actualRows } = state
  const serviceAccountEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL!

  const isNewTab = !tab
  let sheetId = tab?.sheetId

  if (isNewTab) {
    if (!allowStructural) return { bodega: config.bodega, rebuilt: false, cellsWritten: 0, needsReview: true }
    const created = await createMissingTabs(sheets, config.spreadsheetId, [MESH_TAB_NAME])
    sheetId = created.get(MESH_TAB_NAME)
    if (sheetId == null) return { bodega: config.bodega, rebuilt: false, cellsWritten: 0, error: 'No se pudo crear la pestaña Mallas' }
  }

  const desiredIds = new Set(freshRows.map(r => r.meshId))
  const actualIds = new Set(actualRows.map(r => r.meshId))
  // Marca o medida cambiadas desde la app: la fila cambia de lugar (se ordena
  // por marca) y de valor en columnas que el sync incremental no toca, así
  // que se reconstruye la pestaña completa.
  const freshById = new Map(freshRows.map(r => [r.meshId, r]))
  const brandOrSizeChanged = actualRows.some(row => {
    const fresh = freshById.get(row.meshId)
    return !!fresh && ((fresh.brand || 'Sin marca').trim() !== row.marca || (fresh.formato || '').trim() !== row.formato)
  })
  const structurallyDifferent = isNewTab || brandOrSizeChanged || desiredIds.size !== actualIds.size || [...desiredIds].some(id => !actualIds.has(id))

  if (structurallyDifferent && !allowStructural) {
    return { bodega: config.bodega, rebuilt: false, cellsWritten: 0, needsReview: true }
  }

  const structural: sheets_v4.Schema$Request[] = []
  const writes: { range: string; values: (string | number)[][] }[] = []
  // Aparte del resto: =IMAGE(...) solo se evalúa como fórmula si se escribe
  // con USER_ENTERED, pero eso mismo arriesgaría que Sheets "interprete" mal
  // el resto de las columnas (ej. un SKU o nombre que por casualidad se vea
  // como fecha/número) — así que estas van en su propia llamada.
  const fotoWrites: { range: string; values: string[][] }[] = []
  const toClear: string[] = []
  let rebuilt = false

  if (isNewTab || structurallyDifferent) {
    if (!isNewTab) {
      const { protectedRangeIds, conditionalFormatCount } = await getSheetProtectionState(sheets, config.spreadsheetId, sheetId!)
      structural.push(...buildClearProtectionsAndFormatsRequests(sheetId!, protectedRangeIds, conditionalFormatCount))
    }
    structural.push(...buildMeshProtectionRequests(sheetId!, serviceAccountEmail, freshRows.length, isFullyEditableBodega(config.bodega)))
    structural.push(buildFreezeHeaderRequest(sheetId!))
    structural.push(buildMeshZeroStockHighlightRequest(sheetId!))
    structural.push(buildMeshLowStockHighlightRequest(sheetId!))
    writes.push({ range: rowRangeMesh(MESH_TAB_NAME, 1, 1), values: [HEADERS_MESH] })
  }
  structural.push(...buildMeshHideColumnsRequest(sheetId!))
  structural.push(...buildMeshRepeatableStyleRequests(sheetId!))

  if (structurallyDifferent) {
    if (!isNewTab) toClear.push(MESH_TAB_NAME)
    const preservedFechas = new Map(actualRows.map(r => [r.meshId, r.fechaActualizacion]))
    const values = buildMeshTabContentValues(freshRows, preservedFechas)
    if (values.length > 0) {
      writes.push({ range: rowRangeMesh(MESH_TAB_NAME, 2, 1 + values.length), values })
      fotoWrites.push({ range: colRange(MESH_TAB_NAME, COL_MESH.FOTO, 2, 1 + values.length), values: buildMeshFotoValues(freshRows) })
    }
    rebuilt = true
  } else {
    const byId = new Map(freshRows.map(r => [r.meshId, r]))
    for (const row of actualRows) {
      const authoritative = byId.get(row.meshId)
      if (!authoritative) continue
      // La foto no se lee de vuelta de la hoja (es de solo escritura, como
      // MARCA), así que se reaplica siempre en vez de compararla — barato y
      // garantiza que quede al día si la imagen cambió en la página sin que
      // hubiera altas/bajas que dispararan una reconstrucción completa.
      fotoWrites.push({ range: cellRange(MESH_TAB_NAME, COL_MESH.FOTO, row.rowIndex1), values: [[imageFormula(authoritative.imageUrl)]] })
      if (row.name !== authoritative.name) {
        writes.push({ range: cellRange(MESH_TAB_NAME, COL_MESH.DESCRIPCION, row.rowIndex1), values: [[authoritative.name]] })
      }
      if (row.trackedName !== authoritative.name) {
        writes.push({ range: cellRange(MESH_TAB_NAME, COL_MESH.LAST_SYNCED_NAME, row.rowIndex1), values: [[authoritative.name]] })
      }
      if (row.price !== authoritative.precio) {
        writes.push({ range: cellRange(MESH_TAB_NAME, COL_MESH.PRECIO, row.rowIndex1), values: [[authoritative.precio ?? '']] })
      }
      if (row.trackedPrice !== authoritative.precio) {
        writes.push({ range: cellRange(MESH_TAB_NAME, COL_MESH.LAST_SYNCED_PRICE, row.rowIndex1), values: [[authoritative.precio ?? '']] })
      }
      if (row.stock !== authoritative.stock) {
        writes.push({ range: cellRange(MESH_TAB_NAME, COL_MESH.CAJAS_EN_EXISTENCIA, row.rowIndex1), values: [[authoritative.stock]] })
      }
      if (row.sku !== (authoritative.sku ?? '')) {
        writes.push({ range: cellRange(MESH_TAB_NAME, COL_MESH.SKU, row.rowIndex1), values: [[authoritative.sku ?? '']] })
      }
      if (row.trackedSku !== (authoritative.sku ?? '')) {
        writes.push({ range: cellRange(MESH_TAB_NAME, COL_MESH.LAST_SYNCED_SKU, row.rowIndex1), values: [[authoritative.sku ?? '']] })
      }
      if (row.piezas !== authoritative.piezas) {
        writes.push({ range: cellRange(MESH_TAB_NAME, COL_MESH.PIEZAS_X_CAJA, row.rowIndex1), values: [[authoritative.piezas ?? '']] })
      }
      if (row.trackedPiezas !== authoritative.piezas) {
        writes.push({ range: cellRange(MESH_TAB_NAME, COL_MESH.LAST_SYNCED_PIEZAS, row.rowIndex1), values: [[authoritative.piezas ?? '']] })
      }
      if (row.m2 !== authoritative.m2) {
        writes.push({ range: cellRange(MESH_TAB_NAME, COL_MESH.M2_X_CAJA, row.rowIndex1), values: [[authoritative.m2 ?? '']] })
      }
      if (row.trackedM2 !== authoritative.m2) {
        writes.push({ range: cellRange(MESH_TAB_NAME, COL_MESH.LAST_SYNCED_M2, row.rowIndex1), values: [[authoritative.m2 ?? '']] })
      }
    }
  }

  console.log(`[sync-mesh ${invocationId}] write bodega=${config.bodega} spreadsheetId=${config.spreadsheetId} rebuilt=${rebuilt} writes=${writes.length + fotoWrites.length}`)
  await batchClearTabs(sheets, config.spreadsheetId, toClear)
  await applyStructuralRequests(sheets, config.spreadsheetId, structural)
  await batchWriteCells(sheets, config.spreadsheetId, writes)
  await batchWriteCells(sheets, config.spreadsheetId, fotoWrites, 'USER_ENTERED')

  return { bodega: config.bodega, rebuilt, cellsWritten: writes.length + fotoWrites.length }
}

// Mismo criterio de seguridad que assertBodegaMembership en sheetSync.ts: antes
// de escribir, se vuelve a consultar mesh_bodega_stock desde cero para esta
// bodega específica y se confirma que coincide con lo que se va a escribir.
async function assertMeshBodegaMembership(supabase: ReturnType<typeof createPlainSupabaseClient>, bodega: string, rows: MeshMasterRow[]) {
  const { data, error } = await supabase.from('mesh_bodega_stock').select('mesh_id').eq('bodega', bodega)
  if (error) throw new Error(`Verificación de seguridad falló (mallas, ${bodega}): ${error.message}`)
  const realIds = new Set((data || []).map(r => r.mesh_id))
  const extra = rows.map(r => r.meshId).filter(id => !realIds.has(id))
  if (extra.length > 0) {
    throw new Error(`Verificación de seguridad falló (mallas, ${bodega}): ${extra.length} malla(s) no pertenecen realmente a esta bodega (ej. ${extra[0]}) — se aborta.`)
  }
}

export async function syncMeshesForBodegas(
  sheets: sheets_v4.Sheets,
  supabase: ReturnType<typeof createPlainSupabaseClient>,
  configs: BodegaConfig[],
  allowStructural: boolean,
  invocationId: string,
): Promise<MeshBodegaResult[]> {
  const bodegaNames = configs.map(c => c.bodega)

  const masterBeforePulls = await fetchMeshMasterData(supabase, bodegaNames)
  const { pullMap, stockPushes, sheetStates } = await pullMeshPhase(sheets, configs, masterBeforePulls, invocationId)

  await applyMeshPulls(supabase, masterBeforePulls, pullMap, stockPushes)

  const freshMaster = await fetchMeshMasterData(supabase, bodegaNames)

  const results: MeshBodegaResult[] = []
  for (const state of sheetStates) {
    try {
      const rowsForBodega = freshMaster.get(state.config.bodega) || []
      await assertMeshBodegaMembership(supabase, state.config.bodega, rowsForBodega)
      results.push(await reconcileMeshBodega(sheets, state, rowsForBodega, allowStructural, invocationId))
    } catch (err) {
      results.push({ bodega: state.config.bodega, rebuilt: false, cellsWritten: 0, error: err instanceof Error ? err.message : String(err) })
    }
  }
  return results
}

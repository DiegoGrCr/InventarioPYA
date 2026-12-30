// Catálogo completo en memoria para el asistente: todas las categorías con la
// misma forma, para buscar sin importar acentos, plurales ni género.

import { createServerSupabaseClient } from '@/lib/supabase/server'
import { colorTerms, findColor } from '@/lib/colors'
import { normalize, searchStems } from '@/lib/search'
import { boxesAndPieces, boxPrice, calcGroutKgPerSqm, pieceAreaM2, piecePrice, stockM2, unitsToCover } from '@/lib/pricing'
import { formatPrice } from '@/lib/utils'

export const CATEGORIES = ['piso', 'malla', 'cenefa', 'bano', 'adhesivo', 'boquilla', 'valvuleria'] as const
export type Category = typeof CATEGORIES[number]

// Contacto de WhatsApp por bodega. "Plomería" todavía no tiene número — si
// se agrega después, solo hay que añadirlo aquí.
export const BODEGA_CONTACTS: Record<string, { sucursal: string; whatsapp: string; ciudad: string }> = {
  'Matriz': { sucursal: 'Matriz', whatsapp: '4411302143', ciudad: 'Jalpan de Serra' },
  'Arroyo de Cañas': { sucursal: 'Daltile Store', whatsapp: '4411235096', ciudad: 'Jalpan de Serra' },
  'La Playita': { sucursal: 'Acabados y Materiales El Puente', whatsapp: '4411196933', ciudad: 'Jalpan de Serra' },
  'Lagunita': { sucursal: 'Cedis Lagunita', whatsapp: '4411543158', ciudad: 'Landa de Matamoros' },
}
const branchName = (bodega: string) => BODEGA_CONTACTS[bodega]?.sucursal || bodega

export interface Item {
  id: string
  category: Category
  name: string
  href: string
  image: string | null
  brand: string | null
  brandId: string | null
  size: string | null
  sizeId: string | null
  width: number | null
  height: number | null
  material: string | null
  color: string | null
  finish: string | null
  description: string | null
  weight: string | null
  kind: string | null
  price: number | null
  priceUnit: string
  pricePerSqm: number | null
  saleUnit: string | null
  sqmPerBox: number | null
  piecesPerBox: number | null
  stock: number
  unit: string
  m2: number
  bodegas: { bodega: string; stock: number | null }[]
  /** Todo el texto donde se busca, normalizado y con espacios a los lados */
  hay: string
}

type Row = Record<string, unknown> & { id: string; name: string; stock: number }
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
const num = (v: unknown) => (typeof v === 'number' ? v : null)

const TILE = 'id, name, description, brand_id, size_id, sku, image_url, finish, color, stock, sale_unit, pieces_per_box, sqm_per_box, price_per_sqm, price_per_box, brand:brands(name), size:sizes(label, width, height)'

function tileItem(row: Row, category: Category, path: string, bodegas: Item['bodegas']): Item {
  const brand = row.brand as { name: string } | null
  const size = row.size as { label: string; width: number; height: number } | null
  const byPiece = row.sale_unit === 'pieza'
  const perPiecePrice = byPiece ? num(row.price_per_box) : null
  return finishItem({
    id: row.id, category, name: row.name.trim(), href: `${path}/${row.id}`, image: str(row.image_url),
    brand: brand?.name ?? null, brandId: str(row.brand_id), size: size?.label ?? null, sizeId: str(row.size_id),
    width: size?.width ?? null, height: size?.height ?? null,
    material: row.material === 'ceramica' ? 'Cerámica' : row.material === 'porcelana' ? 'Porcelana' : null,
    color: str(row.color), finish: str(row.finish), description: str(row.description), weight: null, kind: null,
    price: perPiecePrice ?? num(row.price_per_sqm), priceUnit: perPiecePrice ? 'pieza' : 'm²',
    pricePerSqm: num(row.price_per_sqm), saleUnit: byPiece ? 'pieza' : 'caja',
    sqmPerBox: num(row.sqm_per_box), piecesPerBox: num(row.pieces_per_box),
    stock: row.stock, unit: byPiece ? 'piezas' : 'cajas', m2: stockM2({ stock: row.stock, sqm_per_box: num(row.sqm_per_box) }),
    bodegas, hay: '',
  }, str(row.sku))
}

function simpleItem(row: Row, category: Category, path: string, bodegas: Item['bodegas'], unit: string, kind: string | null = null): Item {
  return finishItem({
    id: row.id, category, name: row.name.trim(), href: `${path}/${row.id}`, image: str(row.image_url),
    brand: str(row.brand), brandId: null, size: null, sizeId: null, width: null, height: null, material: null,
    color: str(row.color), finish: null, description: str(row.description), weight: str(row.weight), kind,
    price: num(row.price), priceUnit: unit === 'bultos' ? 'bulto' : 'pieza', pricePerSqm: null, saleUnit: null,
    sqmPerBox: null, piecesPerBox: null, stock: row.stock, unit, m2: 0, bodegas, hay: '',
  }, str(row.sku) || str(row.model))
}

const CATEGORY_WORDS: Record<Category, string> = {
  piso: 'piso azulejo loseta', malla: 'malla mosaico', cenefa: 'cenefa', bano: 'bano mueble',
  adhesivo: 'adhesivo pegapiso pegazulejo pegamento', boquilla: 'boquilla junta', valvuleria: 'valvuleria accesorio llave',
}

function finishItem(item: Item, code: string | null): Item {
  const text = [CATEGORY_WORDS[item.category], item.name, item.brand, item.size, item.material, item.color, item.finish, item.kind, item.description, code]
  return { ...item, hay: ` ${normalize(text.filter(Boolean).join(' '))} ` }
}

function bathKind(row: Row): string | null {
  const text = normalize(`${row.name} ${row.description ?? ''}`)
  if (/lavabo/.test(normalize(row.name))) return 'Lavabo'
  if (/sanitari|descarga|asiento|evacuacion|taza/.test(text)) return 'Sanitario (WC)'
  return null
}

async function loadCatalog(): Promise<Item[]> {
  const db = await createServerSupabaseClient()
  const active = (table: string, columns: string) => db.from(table).select(columns).eq('is_active', true).limit(1000)
  const perBodega = (table: string, key: string) => db.from(table).select(`${key}, bodega, stock`).limit(1000)

  const results = await Promise.all([
    active('products', `${TILE}, material`), active('meshes', TILE), active('cenefas', TILE),
    active('bano_products', 'id, name, brand, model, color, bodegas, description, image_url, stock, price'),
    active('accessories', 'id, name, description, category, brand, weight, color, image_url, sku, stock, price'),
    active('valvuleria', 'id, name, description, brand, sku, image_url, stock, price'),
    perBodega('product_bodega_stock', 'product_id'), perBodega('mesh_bodega_stock', 'mesh_id'),
    perBodega('cenefa_bodega_stock', 'cenefa_id'), perBodega('accessory_bodega_stock', 'accessory_id'),
    perBodega('valvuleria_bodega_stock', 'valvuleria_id'),
  ])
  const failed = results.find(r => r.error)
  if (failed?.error) throw new Error(`Catálogo del asistente: ${failed.error.message}`)
  const rows = results.map(r => (r.data || []) as unknown as Row[])

  const stockMap = (list: Row[], key: string) => {
    const map = new Map<string, Item['bodegas']>()
    for (const r of list) {
      const id = r[key] as string
      map.set(id, [...(map.get(id) || []), { bodega: r.bodega as string, stock: r.stock }])
    }
    return (id: string) => map.get(id) || []
  }
  const [inProducts, inMeshes, inCenefas, inAccessories, inValves] = [
    stockMap(rows[6], 'product_id'), stockMap(rows[7], 'mesh_id'), stockMap(rows[8], 'cenefa_id'),
    stockMap(rows[9], 'accessory_id'), stockMap(rows[10], 'valvuleria_id'),
  ]

  return [
    ...rows[0].map(r => tileItem(r, 'piso', '/pisos', inProducts(r.id))),
    ...rows[1].map(r => tileItem(r, 'malla', '/mallas', inMeshes(r.id))),
    ...rows[2].map(r => tileItem(r, 'cenefa', '/cenefas', inCenefas(r.id))),
    // Baños no lleva existencia por bodega, solo dónde está
    ...rows[3].map(r => simpleItem(r, 'bano', '/banos', ((r.bodegas as string[] | null) || []).map(bodega => ({ bodega, stock: null })), 'piezas', bathKind(r))),
    ...rows[4].map(r => simpleItem(r, r.category === 'boquilla' ? 'boquilla' : 'adhesivo', '/complementos', inAccessories(r.id), r.category === 'boquilla' ? 'piezas' : 'bultos')),
    ...rows[5].map(r => simpleItem(r, 'valvuleria', '/valvuleria', inValves(r.id), 'piezas')),
  ]
}

// Dos minutos en memoria: una conversación hace varias búsquedas seguidas y no
// hace falta volver a leer todo el catálogo en cada una.
const TTL = 2 * 60 * 1000
let cache: { at: number; items: Promise<Item[]> } | null = null

export function getCatalog(): Promise<Item[]> {
  if (!cache || Date.now() - cache.at > TTL) {
    const items = loadCatalog()
    cache = { at: Date.now(), items }
    items.catch(() => { cache = null })
  }
  return cache.items
}

// -------- Búsqueda --------

export interface SearchArgs {
  categoria?: string
  texto?: string
  colores?: string[]
  marca?: string
  medida?: string
  formato?: string
  material?: string
  acabado?: string
  antiderrapante?: boolean
  metros_minimos?: number
  precio_minimo?: number
  precio_maximo?: number
  sucursal?: string
  incluir_agotados?: boolean
  orden?: string
}

// Distintas formas de pedir lo mismo (ya sin terminación, como las deja searchStems)
const SYNONYMS = [
  ['wc', 'sanitari', 'inodor', 'taz', 'excusad', 'escusad'],
  ['lavab', 'lavaman', 'ovalin'],
  ['antiderrapant', 'antideslizant'],
  ['llave', 'monomand', 'mezclador', 'grif'],
  ['pegapis', 'pegazulej', 'pegament', 'adhesiv'],
  ['mader', 'duel'],
  ['porcelanic', 'porcelan', 'porcelanat'],
  ['marmol', 'marmolead', 'carrar'],
]
const alternatives = (stem: string) => SYNONYMS.find(g => g.includes(stem)) || [stem]
const has = (item: Item, stem: string) => alternatives(stem).some(s => item.hay.includes(` ${s}`))

const SLIPPERY = /brillant|pulid|satinad/
export const isNonSlip = (i: Item) => /antiderrap|antidesliz/.test(i.hay) && !SLIPPERY.test(normalize(i.finish || ''))

function hasColor(item: Item, color: string): boolean {
  // En pisos el color va en su campo o en la descripción; en lo demás suele ir en el nombre
  const text = item.category === 'piso' ? ` ${normalize(`${item.color ?? ''} ${item.description ?? ''}`)}` : item.hay
  return colorTerms(normalize(color)).some(t => text.includes(` ${normalize(t)}`))
}

const sizeKey = (s: string) => normalize(s).replace(/[^\dx.]/g, '')
function hasSize(item: Item, size: string): boolean {
  if (!item.size) return false
  const wanted = sizeKey(size)
  return sizeKey(item.size) === wanted || sizeKey(item.size) === wanted.split('x').reverse().join('x')
}

const inBranch = (item: Item, branch: string) => {
  const b = normalize(branch)
  return item.bodegas.filter(x => normalize(x.bodega).includes(b) || normalize(branchName(x.bodega)).includes(b))
}

/** "Daltile Store" es una sucursal, no la marca Daltile: se corrige si llega en el campo equivocado. */
export function fixBranch(args: SearchArgs): SearchArgs {
  const name = normalize(args.marca || '')
  const isBranch = Object.entries(BODEGA_CONTACTS).some(([bodega, c]) => [normalize(bodega), normalize(c.sucursal)].includes(name))
  return isBranch ? { ...args, marca: undefined, sucursal: args.sucursal || args.marca } : args
}

export function search(items: Item[], args: SearchArgs): { found: Item[]; approximate: boolean } {
  const stems = searchStems(args.texto || '')
    // "piso gris" dentro de pisos: la palabra "piso" no distingue nada
    .filter(s => args.categoria !== 'piso' || !['pis', 'azulej', 'loset'].includes(s))
  const metros = Number(args.metros_minimos) || 0

  const base = items.filter(i => {
    if (args.categoria && i.category !== args.categoria) return false
    if (args.colores?.length && !args.colores.some(c => hasColor(i, c))) return false
    if (args.marca && !normalize(i.brand || '').includes(normalize(args.marca))) return false
    if (args.medida && !hasSize(i, args.medida)) return false
    if (args.formato === 'cuadrado' && (!i.width || i.width !== i.height)) return false
    if (args.formato === 'rectangular' && (!i.width || i.width === i.height)) return false
    if (args.material && normalize(i.material || '') !== normalize(args.material)) return false
    if (args.acabado && !normalize(i.finish || '').includes(normalize(args.acabado))) return false
    if (args.antiderrapante && !isNonSlip(i)) return false
    if (args.precio_maximo && (!i.price || i.price > args.precio_maximo)) return false
    if (args.precio_minimo && (!i.price || i.price < args.precio_minimo)) return false
    if (args.sucursal) {
      const there = inBranch(i, args.sucursal)
      if (!there.some(b => b.stock === null ? i.stock > 0 : b.stock > 0)) return false
      if (metros && !there.some(b => (b.stock || 0) * (i.sqmPerBox || 0) >= metros)) return false
    }
    if (metros && i.m2 < metros) return false
    return args.incluir_agotados || i.stock > 0
  })

  let found = base.filter(i => stems.every(s => has(i, s)))
  let approximate = false
  if (found.length === 0 && stems.length > 1) {
    // Nada tiene todas las palabras: lo más parecido, con al menos la mitad
    const scored = base.map(i => ({ i, n: stems.filter(s => has(i, s)).length })).filter(x => x.n >= stems.length / 2)
    const best = Math.max(0, ...scored.map(x => x.n))
    found = scored.filter(x => x.n === best).map(x => x.i)
    approximate = found.length > 0
  }

  const price = (i: Item, missing: number) => i.price ?? missing
  const phrase = normalize(args.texto || '')
  const nameScore = (i: Item) => {
    const name = normalize(i.name)
    return phrase && name === phrase ? 2 : stems.length > 0 && stems.every(s => ` ${name}`.includes(` ${s}`)) ? 1 : 0
  }
  found = [...found].sort((a, b) =>
    args.orden === 'precio_menor' ? price(a, Infinity) - price(b, Infinity)
    : args.orden === 'precio_mayor' ? price(b, -1) - price(a, -1)
    : nameScore(b) - nameScore(a) || Number(b.stock > 0) - Number(a.stock > 0) || b.m2 - a.m2 || b.stock - a.stock)
  return { found, approximate }
}

const qty = (n: number, unit: string) => `${n} ${n === 1 ? unit.replace(/s$/, '') : unit}`
export const priceText = (i: Item) => (i.price ? `${formatPrice(i.price)} por ${i.priceUnit}` : 'Sin precio registrado')
export const stockText = (i: Item) => (i.stock <= 0 ? 'Agotado' : qty(i.stock, i.unit) + (i.m2 ? ` (${i.m2} m²)` : ''))

/** Lo que ve el modelo de cada producto. */
export function describe(i: Item, detailed = false) {
  const area = pieceAreaM2(pricing(i))
  return Object.fromEntries(Object.entries({
    nombre: i.name, categoria: i.category, tipo: i.kind, marca: i.brand, medida: i.size, material: i.material,
    color: i.color, acabado: i.finish, contenido: i.weight ? (/^[\d.]+$/.test(i.weight) ? `${i.weight} kg` : i.weight) : null,
    antiderrapante_confirmado: i.category === 'piso' ? isNonSlip(i) : null,
    precio: priceText(i),
    precio_por_caja: i.saleUnit === 'caja' && boxPrice(pricing(i)) ? formatPrice(boxPrice(pricing(i))) : null,
    precio_por_pieza: i.saleUnit === 'caja' && piecePrice(pricing(i)) ? formatPrice(piecePrice(pricing(i))) : null,
    caja: i.sqmPerBox && i.saleUnit === 'caja' ? `${i.sqmPerBox} m²${i.piecesPerBox ? `, ${i.piecesPerBox} piezas` : ''}` : null,
    m2_por_pieza: area ? Math.round(area * 10000) / 10000 : null,
    existencia: stockText(i),
    sucursales: i.bodegas.filter(b => b.stock === null || b.stock > 0)
      .map(b => branchName(b.bodega) + (b.stock === null ? '' : `: ${qty(b.stock, i.unit)}${i.sqmPerBox ? ` (${stockM2({ stock: b.stock, sqm_per_box: i.sqmPerBox })} m²)` : ''}`)),
    descripcion: i.description?.replace(/\s+/g, ' ').slice(0, detailed ? 900 : 160),
  }).filter(([, v]) => v !== null && v !== undefined && v !== ''))
}

const pricing = (i: Item) => ({
  sale_unit: i.saleUnit, price_per_sqm: i.pricePerSqm, sqm_per_box: i.sqmPerBox,
  pieces_per_box: i.piecesPerBox, width: i.width, height: i.height,
})

/** Enlace al catálogo con los mismos filtros; null si la página no puede repetir esa búsqueda. */
export function catalogUrl(args: SearchArgs, found: Item[]): string | null {
  if (args.precio_maximo || args.precio_minimo || args.sucursal || found.length === 0) return null
  if (args.categoria !== 'piso') {
    if (args.texto || args.colores?.length || args.marca || args.medida) return null
    return args.categoria === 'boquilla' ? '/complementos?tab=boquilla' : args.categoria === 'adhesivo' ? '/complementos'
      : args.categoria === 'bano' ? '/banos' : args.categoria === 'malla' ? '/mallas' : args.categoria === 'cenefa' ? '/cenefas'
      : args.categoria === 'valvuleria' ? '/valvuleria' : null
  }
  const qs = new URLSearchParams()
  const text = [args.texto, args.antiderrapante ? 'antiderrapante' : ''].filter(Boolean).join(' ').trim()
  if (text) qs.set('search', text)
  if (args.colores?.length) qs.set('color', args.colores.map(c => findColor(normalize(c))?.label ?? c).join(','))
  if (args.metros_minimos) qs.set('m2', String(args.metros_minimos))
  if (args.material) qs.set('material', normalize(args.material))
  if (args.acabado) qs.set('finish', args.acabado)
  if (args.formato) qs.set('format', args.formato)
  if (args.marca) {
    const brands = new Set(found.map(i => i.brandId))
    if (brands.size !== 1) return null
    qs.set('brand_id', found[0].brandId!)
  }
  if (args.medida) {
    if (new Set(found.map(i => i.sizeId)).size !== 1) return null
    qs.set('size_id', found[0].sizeId!)
  }
  if (args.orden === 'precio_menor') qs.set('sort', 'price_asc')
  if (args.orden === 'precio_mayor') qs.set('sort', 'price_desc')
  return `/pisos?${qs}`
}

// -------- Cálculo de material (los mismos números que la calculadora) --------

export function calculate(items: Item[], args: { producto?: string; medida?: string; metros?: number; desperdicio?: number }): { result: object; item: Item | null } {
  const net = Number(args.metros) || 0
  if (!(net > 0)) return { result: { error: 'Faltan los metros cuadrados. Pregúntaselos al cliente.' }, item: null }

  const tiles = items.filter(i => i.sqmPerBox && (!args.medida || hasSize(i, args.medida)))
  const { found, approximate } = search(tiles, { texto: args.producto, incluir_agotados: true })
  const exact = found.filter(i => normalize(i.name) === normalize(args.producto || ''))
  const options = exact.length > 0 ? exact : found
  if (!args.producto || options.length === 0) return { result: { error: 'No encontré ese producto con m² por caja registrados.' }, item: null }
  if (options.length > 1 || approximate) {
    return { result: { error: 'Hay varios parecidos: pregunta cuál es o usa el nombre exacto y la medida.', opciones: options.slice(0, 8).map(i => `${i.name} ${i.size ?? ''}`.trim()) }, item: null }
  }

  const i = options[0]
  const waste = Math.min(50, Math.max(0, Number(args.desperdicio) || 0))
  const m2 = Math.round(net * (1 + waste / 100) * 10000) / 10000
  const perUnit = i.sqmPerBox!
  const r2 = (n: number) => Math.round(n * 100) / 100
  const extras: Record<string, unknown> = {}
  let enough: boolean

  if (i.saleUnit === 'pieza') {
    const n = unitsToCover(m2, perUnit)
    enough = i.stock >= n
    extras.piezas = n
    extras.cubren_m2 = r2(n * perUnit)
    if (i.price) extras.costo = formatPrice(n * (i.priceUnit === 'pieza' ? i.price : i.price * perUnit))
  } else {
    const p = pricing(i)
    const area = pieceAreaM2(p) || 0
    const box = boxPrice(p)
    const piece = piecePrice(p)
    const full = unitsToCover(m2, perUnit)
    enough = r2(i.stock * perUnit) >= m2 - 0.0051
    extras.solo_cajas_completas = { cajas: full, cubren_m2: r2(full * perUnit), costo: box ? formatPrice(full * box) : 'sin precio' }
    const mix = boxesAndPieces(m2, perUnit, area, i.piecesPerBox || 0)
    if (mix.pieces > 0 && i.piecesPerBox) {
      extras.cajas_mas_piezas_sueltas = {
        cajas: mix.boxes, piezas_sueltas: mix.pieces, cubren_m2: r2(mix.boxes * perUnit + mix.pieces * area),
        costo: box && piece ? formatPrice(mix.boxes * box + mix.pieces * piece) : 'sin precio',
      }
    }
  }
  if (i.category === 'piso') {
    extras.pegapiso = `${Math.ceil(m2 / 2)} bultos de 20 kg (1 bulto rinde unos 2 m²)`
    if (i.width && i.height) extras.boquilla_junta_3mm = `${r2(calcGroutKgPerSqm(i.width, i.height, 3) * m2)} kg (se vende en presentación de 5 kg)`
  }
  return {
    item: i,
    result: {
      producto: i.name, medida: i.size, metros_pedidos: net, desperdicio_incluido: `${waste}%`, metros_calculados: r2(m2),
      ...extras, alcanza_la_existencia: enough, existencia: stockText(i), sucursales: describe(i).sucursales,
    },
  }
}

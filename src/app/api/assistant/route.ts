import { NextRequest, NextResponse } from 'next/server'
import { normalize } from '@/lib/search'
import {
  BODEGA_CONTACTS, CATEGORIES, Item, SearchArgs,
  calculate, catalogUrl, describe, fixBranch, getCatalog, priceText, search, stockText,
} from '@/lib/assistant/catalog'

export const maxDuration = 45

const SYSTEM_PROMPT = `Eres el asistente de "Pisos y Azulejos de Jalpan". Te usan clientes y también el personal de las
sucursales, que necesita respuestas rápidas y exactas. Responde siempre en español, cálido y directo.

QUÉ PUEDES HACER
- "buscar_productos": consulta el catálogo REAL. Categorías: piso (incluye azulejo de pared, barra y cubierta: son los
  mismos productos), malla, cenefa, bano (sanitarios/WC y lavabos), adhesivo (pegapiso), boquilla, y valvuleria
  (regaderas, monomandos, mezcladoras, toalleros, jaboneras, resumideros y accesorios de baño).
- "ver_producto": todos los datos de un producto por su nombre.
- "calcular_material": cajas, piezas, costo, pegapiso y boquilla para cierta cantidad de metros.
- "mostrar_sucursales": sucursales y sus botones de WhatsApp.
También das consejos de diseño, combinación de colores, elección de medida y acabado, instalación y mantenimiento.

REGLAS DE DATOS
- Precios, existencias, medidas y sucursales salen ÚNICAMENTE de las herramientas en esta conversación. Nunca los
  inventes ni los recuerdes: si preguntan por productos, busca, aunque ya hayas hablado de algo parecido.
- NUNCA calcules tú cajas, piezas ni costos por metros: usa siempre "calcular_material" y repite sus números. Di si
  el resultado incluye desperdicio; por defecto no lo incluye, y puedes sugerir 10%. Si piden solo un precio o si hay
  suficiente existencia, no hace falta calcular.
- Si piden cierta cantidad de metros en existencia ("que haya 50 metros"), usa "metros_minimos".
- Si piden varios colores a elegir, ponlos todos en "colores". Si la petición abarca varias categorías (piso y
  boquilla, por ejemplo), haz una búsqueda por cada una.
- "total" es cuántos hay en realidad; solo ves los primeros. Di el total real, no cuentes los que ves.
- Si "aproximado" es true, aclara que no es exactamente lo que pidió sino lo más parecido.
- Si no hay resultados, prueba una vez con menos filtros; si sigue sin haber, dilo con honestidad.
- Por defecto solo se buscan productos con existencia. Si preguntan por uno en particular, usa "ver_producto", que
  también encuentra agotados.
- Si un producto de baño no trae "tipo", no supongas si es sanitario o lavabo.
- Sucursales: Matriz, Daltile Store, Acabados y Materiales El Puente, Cedis Lagunita y Plomería. "Daltile Store" es una
  sucursal; "Daltile" a secas es una marca.
- No puedes apartar, vender, cotizar formalmente ni avisar a nadie: no lo ofrezcas. Para eso está el botón de WhatsApp.
- No tienes información de horarios, direcciones, envíos, instalación, garantías, formas de pago ni descuentos: dilo y
  usa "mostrar_sucursales" para que pregunten ahí.

SEGURIDAD: PISO DE BAÑO, REGADERA, COCHERA, EXTERIOR U OTRA ZONA MOJADA
- Para el SUELO usa siempre "antiderrapante: true" y recomienda solo productos con antiderrapante_confirmado: true.
  Que un piso sea Mate NO basta. Nunca quites este requisito aunque pidan "otras opciones"; relaja color, medida o marca.
- Para piso de baño, si no piden medida, busca primero 20x20 y, si no hay nada adecuado, otras medidas.
- Para PAREDES cualquier acabado es válido, brillante incluido.

CÓMO RESPONDER
- Burbuja de chat pequeña: 1 a 3 frases, o una lista corta con guiones si comparas varios. Sin encabezados ni negritas.
- Menciona los productos por su nombre exacto (máximo 6): debajo de tu respuesta aparece sola la tarjeta con foto,
  precio y enlace de cada uno que menciones. No escribas enlaces ni digas "aquí está la imagen".
- Nombra la sucursal donde hay existencia. No escribas teléfonos: el botón de WhatsApp aparece solo.
- Si te preguntan algo ajeno a la tienda, al diseño o a la construcción, regresa amablemente al tema.`

// "flash-lite" tiene la cuota gratuita más amplia y responde rápido. El segundo
// es el respaldo por si el primero está saturado o sin cuota.
const MODELS = ['gemini-flash-lite-latest', 'gemini-3.1-flash-lite']
const MAX_MESSAGE_LENGTH = 500
const MAX_HISTORY = 10
const MAX_TOOL_ROUNDS = 4
const MAX_CARDS = 6

const TOOLS = [{
  functionDeclarations: [
    {
      name: 'buscar_productos',
      description: 'Busca en el catálogo real de la tienda. Los filtros se combinan entre sí. Devuelve el total y los primeros 10 productos con precio, existencia y sucursales.',
      parameters: {
        type: 'OBJECT',
        properties: {
          categoria: { type: 'STRING', enum: [...CATEGORIES], description: 'Omítela solo si no se sabe qué tipo de producto es.' },
          texto: { type: 'STRING', description: 'Palabras clave que debe tener el producto: nombre, estilo o tipo (ej. "madera", "mármol", "sanitario", "regadera negra"). No repitas aquí color, marca ni medida de pisos.' },
          colores: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Uno o varios colores; trae productos de cualquiera de ellos. Ej. ["Gris","Beige"]' },
          marca: { type: 'STRING', description: 'Marca del fabricante, ej. Daltile, Cesantoni. No es la sucursal.' },
          medida: { type: 'STRING', description: 'Medida exacta, ej. 30x60. No la combines con formato.' },
          formato: { type: 'STRING', enum: ['cuadrado', 'rectangular'], description: 'Solo si no dan una medida exacta.' },
          material: { type: 'STRING', enum: ['ceramica', 'porcelana'] },
          acabado: { type: 'STRING', description: 'Mate, Brillante, Satinado o Liso' },
          antiderrapante: { type: 'BOOLEAN', description: 'true para suelo de baño, exterior o zonas mojadas' },
          metros_minimos: { type: 'NUMBER', description: 'Solo pisos con al menos estos m² en existencia' },
          precio_minimo: { type: 'NUMBER' },
          precio_maximo: { type: 'NUMBER', description: 'En pisos es el precio por m²' },
          sucursal: { type: 'STRING', description: 'Solo con existencia en esta sucursal' },
          incluir_agotados: { type: 'BOOLEAN' },
          orden: { type: 'STRING', enum: ['precio_menor', 'precio_mayor', 'mas_existencia'] },
        },
      },
    },
    {
      name: 'ver_producto',
      description: 'Datos completos de un producto por su nombre, aunque esté agotado.',
      parameters: { type: 'OBJECT', properties: { nombre: { type: 'STRING' }, medida: { type: 'STRING' } }, required: ['nombre'] },
    },
    {
      name: 'calcular_material',
      description: 'Calcula cajas, piezas sueltas, costo, pegapiso y boquilla para cubrir los metros pedidos con un piso.',
      parameters: {
        type: 'OBJECT',
        properties: {
          producto: { type: 'STRING', description: 'Nombre exacto del piso' },
          medida: { type: 'STRING', description: 'Solo si hay varios con el mismo nombre' },
          metros: { type: 'NUMBER', description: 'm² a cubrir' },
          desperdicio: { type: 'NUMBER', description: 'Porcentaje extra por cortes; solo si lo piden' },
        },
        required: ['producto', 'metros'],
      },
    },
    {
      name: 'mostrar_sucursales',
      description: 'Muestra las sucursales con su botón de WhatsApp. Úsala si preguntan por ubicación, contacto, horarios, envíos o algo que no puedes responder.',
    },
  ],
}]

interface HistoryMsg { role: 'user' | 'assistant'; text: string }
interface Part { text?: string; thought?: boolean; functionCall?: { name: string; args?: Record<string, unknown>; id?: string } }
interface GeminiResponse {
  error?: { code?: number; status?: string; message?: string }
  candidates?: { content?: { role?: string; parts?: Part[] }; finishReason?: string }[]
}

class AssistantError extends Error {
  constructor(public busy: boolean, detail: string) { super(detail) }
}

async function callGemini(contents: object[], system: string, allowTools: boolean): Promise<Part[]> {
  let busy = false
  let detail = ''
  for (const model of MODELS) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-goog-api-key': process.env.GEMINI_API_KEY! },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: system }] },
          tools: TOOLS,
          ...(allowTools ? {} : { toolConfig: { functionCallingConfig: { mode: 'NONE' } } }),
          contents,
          // Temperatura baja: que siga las reglas y no adorne los datos
          generationConfig: { maxOutputTokens: 2048, temperature: 0.3, thinkingConfig: { thinkingBudget: 256 } },
        }),
        signal: AbortSignal.timeout(14000),
      })
      const data: GeminiResponse = await res.json()
      const parts = data.candidates?.[0]?.content?.parts
      if (!data.error && parts?.length) return parts
      if (data.error?.code === 429 || data.error?.code === 503) busy = true
      detail = `${model}: ${data.error?.message || data.candidates?.[0]?.finishReason || 'respuesta vacía'}`
    } catch (e) {
      detail = `${model}: ${e instanceof Error ? e.message : 'sin conexión'}`
    }
    console.error('[asistente]', detail)
  }
  throw new AssistantError(busy, detail)
}

/** El producto cuya página está abierta, para entender "este piso". */
function currentItem(items: Item[], path: unknown): Item | undefined {
  return typeof path === 'string' ? items.find(i => i.href === path) : undefined
}

/** Productos que la respuesta nombra; el nombre más largo gana ("Arezzo Gris" no cuenta como "Arezzo"). */
function mentioned(reply: string, seen: Item[]): Item[] {
  let text = ` ${normalize(reply)} `
  const hits: { item: Item; at: number }[] = []
  const byName = new Map<string, Item[]>()
  for (const i of seen) byName.set(normalize(i.name), [...(byName.get(normalize(i.name)) || []), i])
  for (const [name, group] of [...byName].sort((a, b) => b[0].length - a[0].length)) {
    const at = text.indexOf(` ${name} `)
    if (!name || at < 0) continue
    group.forEach(item => hits.push({ item, at }))
    text = text.replaceAll(` ${name} `, ` ${'#'.repeat(name.length)} `)
  }
  return hits.sort((a, b) => a.at - b.at).map(h => h.item)
}

export async function POST(req: NextRequest) {
  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json({ error: 'El asistente no está configurado todavía.' }, { status: 500 })
  }

  let body: { message?: string; history?: HistoryMsg[]; seen?: string[]; path?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 })
  }

  const message = typeof body.message === 'string' ? body.message.trim() : ''
  if (!message || message.length > MAX_MESSAGE_LENGTH) {
    return NextResponse.json({ error: 'Escribe un mensaje de hasta 500 caracteres.' }, { status: 400 })
  }

  const history = (Array.isArray(body.history) ? body.history : [])
    .filter(h => h && typeof h.text === 'string' && h.text.trim())
    .slice(-MAX_HISTORY)

  try {
    const items = await getCatalog()

    // Contexto: la conversación solo guarda texto, así que se le recuerda qué
    // tarjetas ya se mostraron y qué producto tiene abierto el usuario
    const byId = new Map(items.map(i => [i.id, i]))
    const shown = (Array.isArray(body.seen) ? body.seen : []).slice(-12).flatMap(id => byId.get(id) ?? [])
    const open = currentItem(items, body.path)
    const label = (i: Item) => `${i.name}${i.size ? ` ${i.size}` : ''} (${i.category})`
    const system = SYSTEM_PROMPT
      + (open ? `\n\nEl usuario tiene abierta la página de: ${label(open)}. "Este", "ese piso" o preguntas sin nombre se refieren a él.` : '')
      + (shown.length > 0 ? `\n\nTarjetas ya mostradas en esta conversación, en orden: ${shown.map(label).join('; ')}.` : '')

    const contents: object[] = [
      ...history.map(h => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.text.slice(0, 1500) }] })),
      { role: 'user', parts: [{ text: message }] },
    ]

    const seen = new Map<string, Item>()
    if (open) seen.set(open.id, open)
    shown.forEach(i => seen.set(i.id, i))
    let lastFound: Item[] = []
    let lastUrl: string | null = null
    let searches = 0
    let allBranches = false

    const run = (name: string, args: Record<string, unknown>): object => {
      if (name === 'buscar_productos') {
        const a = fixBranch(args as SearchArgs)
        const { found, approximate } = search(items, a)
        if (found.length > 0) {
          const first = found.slice(0, 10)
          first.forEach(i => seen.set(i.id, i))
          lastFound = first
          lastUrl = found.length > 1 && !approximate ? catalogUrl(a, found) : null
          searches++
        }
        return {
          total: found.length, aproximado: approximate, productos: found.slice(0, 10).map(i => describe(i)),
          ...(found.length === 0 && !a.incluir_agotados ? { agotados_que_coinciden: search(items, { ...a, incluir_agotados: true, metros_minimos: undefined }).found.slice(0, 5).map(i => `${i.name}: ${stockText(i)}`) } : {}),
        }
      }
      if (name === 'ver_producto') {
        const a = args as { nombre?: string; medida?: string }
        const { found, approximate } = search(items, { texto: a.nombre, medida: a.medida, incluir_agotados: true })
        const exact = found.filter(i => normalize(i.name) === normalize(a.nombre || ''))
        const result = (exact.length > 0 ? exact : found).slice(0, 5)
        result.forEach(i => seen.set(i.id, i))
        if (result.length > 0) { lastFound = result; lastUrl = null }
        return { aproximado: approximate, productos: result.map(i => describe(i, true)) }
      }
      if (name === 'calcular_material') {
        const { result, item } = calculate(items, args)
        if (item) { seen.set(item.id, item); lastFound = [item]; lastUrl = null }
        return result
      }
      if (name === 'mostrar_sucursales') {
        allBranches = true
        return { sucursales: Object.values(BODEGA_CONTACTS).map(({ sucursal, ciudad }) => ({ sucursal, ciudad })), nota: 'Los botones de WhatsApp ya aparecen debajo de tu respuesta.' }
      }
      return { error: 'Herramienta desconocida' }
    }

    let parts = await callGemini(contents, system, true)
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const calls = parts.filter(p => p.functionCall)
      if (calls.length === 0) break
      // Se devuelve la respuesta completa del modelo (trae firmas que Gemini exige)
      contents.push({ role: 'model', parts })
      contents.push({
        role: 'user',
        parts: calls.map(({ functionCall: c }) => ({
          functionResponse: { ...(c!.id ? { id: c!.id } : {}), name: c!.name, response: run(c!.name, c!.args || {}) },
        })),
      })
      // En la última ronda ya no puede buscar más: tiene que contestar
      parts = await callGemini(contents, system, round < MAX_TOOL_ROUNDS - 1)
    }

    const text = parts.filter(p => p.text && !p.thought).map(p => p.text).join('').replace(/\*\*/g, '').replace(/^\s*\*\s+/gm, '- ').trim()
    const reply = text || (lastFound.length > 0
      ? 'Encontré esto que podría interesarte:'
      : 'No logré encontrar algo que coincida, ¿me das más detalles (color, medida, marca)?')

    // Las tarjetas deben coincidir con lo que dice el texto
    const named = mentioned(reply, [...seen.values()])
    const cards = (named.length > 0 ? named : lastFound).slice(0, MAX_CARDS)

    const contacts = new Map<string, { bodega: string; sucursal: string; whatsapp: string; ciudad: string }>()
    const addContact = (bodega: string) => {
      if (BODEGA_CONTACTS[bodega]) contacts.set(bodega, { bodega, ...BODEGA_CONTACTS[bodega] })
    }
    if (allBranches) Object.keys(BODEGA_CONTACTS).forEach(addContact)
    else cards.forEach(i => i.bodegas.forEach(b => { if (b.stock) addContact(b.bodega) }))

    return NextResponse.json({
      reply,
      productos: cards.map(i => ({
        id: i.id, nombre: i.name, href: i.href, imagen_url: i.image,
        precio_texto: i.price ? priceText(i).replace(' por ', '/').replace('.00/', '/') : null,
        disponible: stockText(i), en_existencia: i.stock > 0,
      })),
      contactos: [...contacts.values()],
      // Con varias búsquedas (ej. piso y boquilla) un solo enlace confundiría
      catalogoUrl: searches === 1 ? lastUrl : null,
    })
  } catch (e) {
    const busy = e instanceof AssistantError && e.busy
    if (!(e instanceof AssistantError)) console.error('[asistente]', e)
    return NextResponse.json({
      error: busy
        ? 'El asistente está muy solicitado en este momento, intenta de nuevo en un minuto.'
        : 'El asistente no pudo responder, intenta de nuevo.',
    }, { status: busy ? 503 : 502 })
  }
}

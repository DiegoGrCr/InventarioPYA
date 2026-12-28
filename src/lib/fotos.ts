// Fotos de producto: junto a cada original del bucket hay tres copias WebP ya
// reducidas (w400/, w800/ y w1600/ + ruta original + ".webp"). La página usa
// esas copias directo desde Supabase, sin pasar por el optimizador de Vercel,
// que cobra cada transformación y las repite cada vez que vence su caché.

export const FOTO_BUCKET = 'product-images'
export const FOTO_WIDTHS = [400, 800, 1600] as const

const PUBLIC_PATH = `/storage/v1/object/public/${FOTO_BUCKET}/`

/** Ruta dentro del bucket de la copia de `width` px de una foto original. */
export function fotoCopyPath(path: string, width: number) {
  return `w${width}/${path}.webp`
}

/** URL de la copia más chica que cubre `width`; si no es una foto del bucket, la deja igual. */
export function fotoUrl(src: string, width: number) {
  const at = src.indexOf(PUBLIC_PATH)
  if (at === -1) return src
  const start = at + PUBLIC_PATH.length
  const fit = FOTO_WIDTHS.find(w => w >= width) ?? FOTO_WIDTHS[FOTO_WIDTHS.length - 1]
  return src.slice(0, start) + fotoCopyPath(src.slice(start), fit)
}

// En celular se pide a propósito algo menos que la densidad total de la
// pantalla (sobre 2x se ve igual): así una tarjeta usa la copia de 400 px y la
// ficha la de 800 px. Al ampliar la foto se carga la de 1600 px.
export const CARD_SIZES = '(max-width: 360px) 60vw, (max-width: 480px) 30vw, (max-width: 768px) 50vw, 280px'
export const DETAIL_SIZES = '(max-width: 768px) 60vw, 640px'

/** Máximo de fotos por modelo: la principal más sus otras caras. */
export const MAX_CARAS = 10

/**
 * Otras caras que manda el formulario. Solo se incluye la columna si el modelo
 * tiene o tenía caras extra, para no tocarla en los demás.
 */
export function extraImagesFrom(formData: FormData): { extra_images?: string[] } {
  if (!formData.has('extra_images_sent')) return {}
  const urls = formData.getAll('extra_images')
    .filter((u): u is string => typeof u === 'string' && u.startsWith('https://') && u.includes(PUBLIC_PATH))
  return { extra_images: urls.slice(0, MAX_CARAS - 1) }
}

// Utilidades para las imágenes de producto: sacar una imagen del portapapeles
// (Ctrl+V) y dejarla lista para subir.

const MAX_SIDE = 1600
const SAFE_SIZE = 1.5 * 1024 * 1024 // por debajo de esto y en formato aceptado, se sube tal cual
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

/** Devuelve la imagen del evento de pegado, si la hay (captura, "Copiar imagen" o archivo copiado). */
export function getPastedImage(e: ClipboardEvent): File | null {
  const data = e.clipboardData
  if (!data) return null
  const fromFiles = Array.from(data.files || []).find(f => f.type.startsWith('image/'))
  if (fromFiles) return fromFiles
  const item = Array.from(data.items || []).find(i => i.kind === 'file' && i.type.startsWith('image/'))
  return item?.getAsFile() ?? null
}

/**
 * Reduce la imagen (máx. 1600px por lado) y la convierte a JPEG cuando pesa
 * mucho o viene en un formato que el servidor no acepta. Las capturas pegadas
 * suelen ser PNG de varios MB, que excedían el límite de subida.
 */
export async function prepareImage(file: File): Promise<File> {
  if (OK_TYPES.includes(file.type) && file.size <= SAFE_SIZE) return file

  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const w = Math.round(bitmap.width * scale)
    const h = Math.round(bitmap.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.fillStyle = '#ffffff' // fondo blanco para PNG con transparencia
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close()
    const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', 0.86))
    if (!blob) return file
    const base = (file.name || 'imagen').replace(/\.[^.]+$/, '') || 'imagen'
    return new File([blob], `${base}.jpg`, { type: 'image/jpeg' })
  } catch {
    return file
  }
}

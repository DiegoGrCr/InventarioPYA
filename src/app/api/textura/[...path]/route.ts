import { NextRequest, NextResponse } from 'next/server'
import sharp from 'sharp'

export const runtime = 'nodejs'

// Devuelve la foto de una pieza SIN el borde blanco que traen muchas fotos de
// catálogo, recortada a la proporción real de la pieza (?cm=18x60.6). Así se
// puede mostrar el material a escala. Solo lee del bucket público propio.
const BUCKET = '/storage/v1/object/public/product-images/'
const LONG_SIDE = 640

async function load(path: string): Promise<Buffer | null> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const original = base + BUCKET + path
  const reduced = original.replace('/object/public/', '/render/image/public/') + '?width=900&height=900&resize=contain'
  for (const url of [reduced, original]) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(12000), cache: 'no-store' })
      if (res.ok) return Buffer.from(await res.arrayBuffer())
    } catch { /* se intenta la siguiente */ }
  }
  return null
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join('/')
  const [w, h] = (req.nextUrl.searchParams.get('cm') || '').split('x').map(Number)
  if (!/^[\w-]+\/[\w.-]+$/.test(path) || path.includes('..') || !(w >= 1 && h >= 1 && w <= 400 && h <= 400)) {
    return NextResponse.json({ error: 'Parámetros inválidos' }, { status: 400 })
  }

  const source = await load(path)
  if (!source) return NextResponse.json({ error: 'Imagen no disponible' }, { status: 404 })

  try {
    const flat = await sharp(source).rotate().flatten({ background: '#ffffff' }).png().toBuffer()
    // Una pieza totalmente blanca no tiene borde que recortar: se usa completa
    const cut = await sharp(flat).trim({ background: '#ffffff', threshold: 22 }).toBuffer({ resolveWithObject: true })
      .catch(() => sharp(flat).toBuffer({ resolveWithObject: true }))

    let img = cut.data
    let { width, height } = cut.info
    // Quita el filo claro que queda pegado a la pieza
    const inset = Math.max(1, Math.round(Math.min(width, height) * 0.015))
    if (width > 40 && height > 40) {
      img = await sharp(img).extract({ left: inset, top: inset, width: width - inset * 2, height: height - inset * 2 }).toBuffer()
      width -= inset * 2
      height -= inset * 2
    }
    // Si la foto está acostada y la pieza va parada (o al revés), se gira
    const turned = (width > height * 1.15 && h > w) || (height > width * 1.15 && w > h)
    if (turned) img = await sharp(img).rotate(90).toBuffer()

    const scale = LONG_SIDE / Math.max(w, h)
    const out = await sharp(img)
      .resize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)), { fit: 'cover' })
      .webp({ quality: 80 })
      .toBuffer()

    // El nombre del archivo cambia con cada foto nueva: se puede guardar para siempre
    return new NextResponse(new Uint8Array(out), {
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable' },
    })
  } catch {
    return NextResponse.json({ error: 'No se pudo procesar la imagen' }, { status: 500 })
  }
}

import { createServerSupabaseClient } from '@/lib/supabase/server'
import Link from 'next/link'
import Foto from '@/components/Foto'
import { Search, ArrowRight } from 'lucide-react'
import Exhibit from '@/components/home/Exhibit'
import { formatPrice } from '@/lib/utils'

export const revalidate = 60

const BRAND_LOGOS: Record<string, string> = {
  daltile: '/brands/daltile.png',
  porcelanite: '/brands/porcelanite.png',
  cesantoni: '/brands/cesantoni.png',
  interceramic: '/brands/interceramic.png',
  tecnopiso: '/brands/tecnopiso.png',
  vitromex: '/brands/vitromex.png',
}

// "q" es lo que se busca en color/descripción (mismo criterio que /pisos?color=)
const LOOKS = [
  { label: 'Madera', q: 'madera' },
  { label: 'Gris', q: 'gris' },
  { label: 'Beige', q: 'beige' },
  { label: 'Café', q: 'cafe' },
  { label: 'Blanco', q: 'blanco' },
  { label: 'Negro', q: 'negro' },
  { label: 'Azul', q: 'azul' },
  { label: 'Rojo', q: 'rojo' },
]

const WALL_CM = 122 // altura de la pared de exhibición
const SIZES_MAX = 10

interface Piso {
  id: string
  name: string
  image_url: string | null
  color: string | null
  description: string | null
  stock: number
  price_per_sqm: number | null
  size: { id: string; label: string; width: number; height: number } | null
}
interface Item { id: string; name: string; image_url: string }

/** Foto sin borde blanco, a la proporción dada en cm (ver api/textura). */
function texture(imageUrl: string, w: number, h: number): string {
  const path = imageUrl.split('/product-images/')[1]
  return path ? `/api/textura/${path}?cm=${w}x${h}` : imageUrl
}

/** "ARIZPE CAOBA 1RA " → "Arizpe Caoba 1ra": los nombres vienen mezclados. */
function tidy(name: string): string {
  return name.trim().toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
}

const dims = (p: Piso) => ({
  w: Math.min(p.size!.width, p.size!.height),
  h: Math.max(p.size!.width, p.size!.height),
})

/** Cuántas piezas forman el tramo de muestra: unos 45–60 cm de ancho y 60 de alto. */
function layout(w: number, h: number) {
  return { cols: Math.max(1, Math.round(52 / w)), rows: Math.max(1, Math.round(60 / h)) }
}

/** Piezas recientes con existencia, sin repetir demasiado una misma medida. */
function pickExhibit(pisos: Piso[]): Piso[] {
  const perSize = new Map<string, number>()
  const names = new Set<string>()
  const large: Piso[] = []
  const rest: Piso[] = []
  for (const p of pisos) {
    if (!p.image_url || !p.size || p.stock <= 0 || !p.price_per_sqm) continue
    const { w, h } = dims(p)
    if (h > WALL_CM || w < 14) continue
    const isLarge = h >= 85
    const list = isLarge ? large : rest
    const n = perSize.get(p.size.label) || 0
    const key = tidy(p.name)
    if (list.length >= (isLarge ? 6 : 10) || n >= (isLarge ? 3 : 2) || names.has(key)) continue
    perSize.set(p.size.label, n + 1)
    names.add(key)
    list.push(p)
  }
  // Un formato grande por cada dos chicos, para que la pared tenga ritmo
  const out: Piso[] = []
  while (large.length || rest.length) out.push(...rest.splice(0, 1), ...large.splice(0, 1), ...rest.splice(0, 1))
  return out
}

export default async function HomePage() {
  const supabase = await createServerSupabaseClient()

  const dept = (table: string) =>
    supabase
      .from(table)
      .select('id, name, image_url', { count: 'exact' })
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(40)

  const [pisosRes, mallasRes, banosRes, accRes, cenefasRes, valvRes, brandsRes] = await Promise.all([
    supabase
      .from('products')
      .select('id, name, image_url, color, description, stock, price_per_sqm, size:sizes(id, label, width, height)')
      .eq('is_active', true)
      .order('created_at', { ascending: false }),
    dept('meshes'),
    dept('bano_products'),
    dept('accessories'),
    dept('cenefas'),
    dept('valvuleria'),
    supabase.from('brands').select('id, name').order('name'),
  ])

  const pisos = (pisosRes.data as unknown as Piso[] | null) || []
  const exhibit = pickExhibit(pisos)

  const usedPhotos = new Set<string>()
  const looks = LOOKS.map(l => {
    const has = (t: string | null) => !!t && t.toLowerCase().includes(l.q)
    const matches = pisos.filter(p => has(p.color) || has(p.description))
    const sample = matches.find(p => p.image_url && !usedPhotos.has(p.image_url) && p.color?.toLowerCase() === l.q)
      ?? matches.find(p => p.image_url && !usedPhotos.has(p.image_url))
    if (sample?.image_url) usedPhotos.add(sample.image_url)
    return { ...l, count: matches.length, img: sample?.image_url ?? null }
  }).filter(l => l.count > 0 && l.img)

  const bySize = new Map<string, { id: string; label: string; w: number; h: number; count: number }>()
  pisos.forEach(({ size: s }) => {
    if (!s) return
    const e = bySize.get(s.id) || { id: s.id, label: s.label, w: Math.min(s.width, s.height), h: Math.max(s.width, s.height), count: 0 }
    e.count++
    bySize.set(s.id, e)
  })
  const sizes = [...bySize.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, SIZES_MAX)
    .sort((a, b) => a.w * a.h - b.w * b.h)

  const items = (r: { data: unknown }) => ((r.data as Item[] | null) || [])
    .filter((i, n, all) => i.image_url && all.findIndex(o => o.image_url && tidy(o.name).slice(0, 9) === tidy(i.name).slice(0, 9)) === n)
    .slice(0, 4)
  const departments = [
    { label: 'Mallas', href: '/mallas', count: mallasRes.count || 0, items: items(mallasRes), cover: true },
    { label: 'Cenefas', href: '/cenefas', count: cenefasRes.count || 0, items: items(cenefasRes), cover: true },
    { label: 'Baños', href: '/banos', count: banosRes.count || 0, items: items(banosRes), cover: false },
    { label: 'Adhesivos y boquillas', href: '/complementos', count: accRes.count || 0, items: items(accRes), cover: false },
    { label: 'Valvulería', href: '/valvuleria', count: valvRes.count || 0, items: items(valvRes), cover: false },
  ].filter(d => d.count > 0)

  const brands = (brandsRes.data || [])
    .map(b => ({ ...b, logo: BRAND_LOGOS[b.name.toLowerCase()] }))
    .filter(b => b.logo)

  return (
    <div className="hm">
      <section className="hm-top">
        <h1>¿Qué piso estás buscando?</h1>
        <form action="/buscar" method="GET" className="hm-search" role="search">
          <Search size={20} aria-hidden="true" />
          <input
            id="home-search"
            type="search"
            name="q"
            placeholder="Nombre, color, medida o SKU"
            autoComplete="off"
            enterKeyHint="search"
            aria-label="Buscar en el catálogo"
          />
          <button type="submit" className="btn btn-primary">Buscar</button>
        </form>
      </section>

      <section className="hm-calc">
        <div>
          <h2>¿Cuántas cajas necesitas?</h2>
          <p>Escribe los metros a cubrir y elige el piso: te da cajas, piezas, costo y pegapiso.</p>
        </div>
        <form action="/calculadora" method="GET">
          <label htmlFor="home-m2">Metros a cubrir</label>
          <span className="hm-calc-field">
            <input id="home-m2" aria-label="Metros a cubrir" name="m2" type="number" inputMode="decimal" min="0" step="0.01" placeholder="12" required />
            <span aria-hidden="true">m²</span>
          </span>
          <button type="submit" className="btn btn-primary">Calcular</button>
        </form>
      </section>

      {exhibit.length > 0 && (
        <section className="hm-wall" aria-labelledby="hm-wall-title">
          <div className="hm-wall-head">
            <h2 id="hm-wall-title">Lo más nuevo con existencia, a escala</h2>
            <Link href="/pisos" className="hm-more">Ver los {pisos.length} pisos <ArrowRight size={16} /></Link>
          </div>
          <Exhibit>
            {exhibit.map((p, i) => {
              const { w, h } = dims(p)
              const { cols, rows } = layout(w, h)
              const src = texture(p.image_url!, w, h)
              return (
                <li key={p.id} className="ex-item" style={{ '--w': w, '--h': h, '--cols': cols } as React.CSSProperties}>
                  <Link href={`/pisos/${p.id}`}>
                    <span className="ex-stand">
                      <span className="ex-panel">
                        {Array.from({ length: cols * rows }, (_, k) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={k} src={src} alt="" loading={i < 8 ? 'eager' : 'lazy'} />
                        ))}
                      </span>
                    </span>
                    <span className="ex-label">
                      <strong>{formatPrice(p.price_per_sqm).replace(/\.00$/, '')}<small>/m²</small></strong>
                      <span className="ex-name">{tidy(p.name)}</span>
                      <span className="ex-size">{p.size!.label.replace('x', ' × ')} cm</span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </Exhibit>
        </section>
      )}

      {looks.length > 0 && (
        <section>
          <h2 className="hm-h2">Pisos por color</h2>
          <div className="hm-looks">
            {looks.map(l => (
              <Link key={l.q} href={`/pisos?color=${l.q}`} className="hm-look">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={texture(l.img!, 30, 30)} alt="" loading="lazy" />
                <span><strong>{l.label}</strong> {l.count}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {sizes.length > 0 && (
        <section>
          <h2 className="hm-h2">Pisos por medida</h2>
          <div className="hm-sizes">
            {sizes.map(s => (
              <Link key={s.id} href={`/pisos?size_id=${s.id}`} className="hm-size">
                <span className="hm-size-stand" aria-hidden="true">
                  <i style={{ '--w': s.w, '--h': s.h } as React.CSSProperties} />
                </span>
                <strong>{s.label.replace('x', ' × ')}</strong>
                <span>{s.count} {s.count === 1 ? 'piso' : 'pisos'}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="hm-h2">Además de pisos</h2>
        <div className="hm-depts">
          {departments.map(d => (
            <div key={d.href} className="hm-dept">
              <Link href={d.href} className="hm-dept-head">
                <strong>{d.label}</strong>
                <span>{d.count} {d.count === 1 ? 'producto' : 'productos'} <ArrowRight size={16} /></span>
              </Link>
              <div className="hm-dept-items">
                {d.items.map(i => (
                  <Link key={i.id} href={`${d.href}/${i.id}`} className={d.cover ? 'is-cover' : undefined} title={tidy(i.name)}>
                    <Foto src={i.image_url} alt={tidy(i.name)} fill sizes="(max-width: 768px) 24vw, 150px" />
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {brands.length > 0 && (
        <section>
          <h2 className="hm-h2">Marcas que manejamos</h2>
          <div className="hm-brands">
            {brands.map(b => (
              <Link key={b.id} href={`/pisos?brand_id=${b.id}`} aria-label={`Pisos ${b.name}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={b.logo} alt={b.name} loading="lazy" />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

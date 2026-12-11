import { createServerSupabaseClient } from '@/lib/supabase/server'
import Link from 'next/link'
import Image from 'next/image'
import {
  Search, Layers, Grid3x3, Toilet, Package, ArrowRight,
  Calculator, Rows3, Wrench,
} from 'lucide-react'
import Shelf from '@/components/home/Shelf'

export const revalidate = 60

const BRAND_LOGOS: Record<string, string> = {
  daltile: '/brands/daltile.png',
  porcelanite: '/brands/porcelanite.png',
  cesantoni: '/brands/cesantoni.png',
  interceramic: '/brands/interceramic.png',
  tecnopiso: '/brands/tecnopiso.png',
  vitromex: '/brands/vitromex.png',
}

const QUICK_SEARCHES = ['Madera', 'Mármol', 'Gris', 'Exterior', 'Porcelanato']

type Row = { id: string; name: string; image_url: string | null; size?: unknown; brand?: string | null; category?: string | null }
type ShelfItem = { id: string; name: string; image_url: string | null; sub?: string | null }

function ShelfCard({ item, href }: { item: ShelfItem; href: string }) {
  return (
    <Link href={href} className="card shelf-card">
      <div className="card-image-wrapper">
        <Image src={item.image_url!} alt={item.name} fill sizes="(max-width: 768px) 46vw, 220px" className="card-image" />
      </div>
      <div className="card-body">
        <h3 className="card-title">{item.name}</h3>
        {item.sub && <p className="card-sub">{item.sub}</p>}
      </div>
    </Link>
  )
}

export default async function HomePage() {
  const supabase = await createServerSupabaseClient()

  const withImage = (table: string, cols: string) =>
    supabase
      .from(table)
      .select(cols)
      .eq('is_active', true)
      .not('image_url', 'is', null)
      .order('created_at', { ascending: false })
      .limit(14)

  // Conteos del catálogo REAL (sin exigir foto): un catálogo sin fotos aún
  // no debe aparecer con "0" productos.
  const countOf = (table: string) =>
    supabase.from(table).select('id', { count: 'exact', head: true }).eq('is_active', true)

  const [
    pisosRes, mallasRes, banosRes, accRes, cenefasRes, valvRes, brandsRes,
    pisosCnt, mallasCnt, banosCnt, accCnt, cenefasCnt, valvCnt,
  ] = await Promise.all([
    withImage('products', 'id, name, image_url, size:sizes(label)'),
    withImage('meshes', 'id, name, image_url, size:sizes(label)'),
    withImage('bano_products', 'id, name, image_url, brand'),
    withImage('accessories', 'id, name, image_url, category'),
    withImage('cenefas', 'id, name, image_url'),
    withImage('valvuleria', 'id, name, image_url'),
    supabase.from('brands').select('id, name').order('name'),
    countOf('products'),
    countOf('meshes'),
    countOf('bano_products'),
    countOf('accessories'),
    countOf('cenefas'),
    countOf('valvuleria'),
  ])

  const rows = (r: { data: unknown }) => ((r.data as Row[] | null) || [])
  const sizeLabel = (r: Row) => (r.size as { label?: string } | null)?.label ?? null

  const pisos = rows(pisosRes)
  const mallas = rows(mallasRes)
  const banos = rows(banosRes)
  const accesorios = rows(accRes)
  const cenefas = rows(cenefasRes)
  const valvuleria = rows(valvRes)

  const brandsWithLogo = (brandsRes.data || [])
    .map(b => ({ ...b, logo: BRAND_LOGOS[b.name.toLowerCase()] }))
    .filter(b => b.logo)

  // "cover" para texturas (pisos, mallas, cenefas); "contain" para productos con fondo
  const categories = [
    { label: 'Pisos',      href: '/pisos',        icon: Layers,  count: pisosCnt.count || 0,   img: pisos[1]?.image_url ?? pisos[0]?.image_url, fit: 'cover' },
    { label: 'Baños',      href: '/banos',        icon: Toilet,  count: banosCnt.count || 0,   img: banos[0]?.image_url,      fit: 'contain' },
    { label: 'Mallas',     href: '/mallas',       icon: Grid3x3, count: mallasCnt.count || 0,  img: mallas[0]?.image_url,     fit: 'cover' },
    { label: 'Cenefas',    href: '/cenefas',      icon: Rows3,   count: cenefasCnt.count || 0, img: cenefas[0]?.image_url,    fit: 'cover' },
    { label: 'Adhesivos',  href: '/complementos', icon: Package, count: accCnt.count || 0,     img: accesorios[0]?.image_url, fit: 'contain' },
    { label: 'Valvulería', href: '/valvuleria',   icon: Wrench,  count: valvCnt.count || 0,    img: valvuleria[0]?.image_url, fit: 'contain' },
  ]
  const totalProducts = categories.reduce((s, c) => s + c.count, 0)

  // Muro de azulejos: los 9 pisos más recientes con foto
  const wall = pisos.slice(0, 9)

  return (
    <div className="hm">
      {/* ===== HERO ===== */}
      <section className="hm-hero">
        <div>
          <span className="hm-eyebrow">Pisos y Azulejos de Jalpan</span>
          <h1 className="hm-title">
            Pisos y acabados <em>para cada espacio</em>
          </h1>
          <p className="hm-lead">
            Consulta precio, medidas y existencias por bodega de más de {Math.floor(totalProducts / 10) * 10} productos.
          </p>

          <form action="/buscar" method="GET" className="hm-search" role="search">
            <Search size={19} />
            <input
              type="text"
              name="q"
              placeholder="Nombre, marca, color, medida o SKU"
              autoComplete="off"
              enterKeyHint="search"
              aria-label="Buscar en el catálogo"
            />
            <button type="submit" className="btn btn-primary">Buscar</button>
          </form>

          <div className="hm-quick">
            <span>Populares</span>
            {QUICK_SEARCHES.map(q => (
              <Link key={q} href={`/buscar?q=${encodeURIComponent(q)}`}>{q}</Link>
            ))}
          </div>
        </div>

        {wall.length >= 6 && (
          <div className="hm-wall">
            {wall.map((p, i) => (
              <Link key={p.id} href={`/pisos/${p.id}`} className="hm-tile" title={p.name}>
                <Image src={p.image_url!} alt={p.name} fill sizes="(max-width: 1023px) 33vw, 200px" priority={i < 3} />
                <span className="hm-tile-label">{sizeLabel(p) ?? p.name}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* ===== CATÁLOGOS ===== */}
      <section className="home-section">
        <div className="home-section-head">
          <div>
            <h2>Catálogo</h2>
            <p>Todo lo que necesitas para tu obra, en un solo lugar</p>
          </div>
        </div>
        <div className="hm-cats">
          {categories.map(c => {
            const Icon = c.icon
            return (
              <Link key={c.href} href={c.href} className="hm-cat">
                <div className="hm-cat-img">
                  {c.img ? (
                    <Image
                      src={c.img}
                      alt=""
                      fill
                      sizes="(max-width: 1023px) 50vw, 33vw"
                      className={c.fit === 'cover' ? 'is-cover' : 'is-contain'}
                    />
                  ) : (
                    <Icon size={40} strokeWidth={1.2} />
                  )}
                </div>
                <div className="hm-cat-body">
                  <div>
                    <h3>{c.label}</h3>
                    <p>{c.count > 0 ? `${c.count} ${c.count === 1 ? 'producto' : 'productos'}` : 'Próximamente'}</p>
                  </div>
                  <span className="hm-cat-arrow"><ArrowRight size={16} /></span>
                </div>
              </Link>
            )
          })}
        </div>
      </section>

      {/* ===== RECIENTES ===== */}
      {pisos.length > 0 && (
        <Shelf title="Pisos recién agregados" subtitle="Lo más nuevo en el catálogo" href="/pisos">
          {pisos.map(p => <ShelfCard key={p.id} item={{ ...p, sub: sizeLabel(p) }} href={`/pisos/${p.id}`} />)}
        </Shelf>
      )}

      {/* ===== CALCULADORA + MARCAS ===== */}
      <section className="hm-duo">
        <Link href="/calculadora" className="hm-calc">
          <span className="hm-calc-icon"><Calculator size={22} /></span>
          <h3>¿Cuánto material necesitas?</h3>
          <p>Calcula cajas, piezas, costo y pegapiso para tu proyecto en segundos.</p>
          <span className="home-section-link">Abrir calculadora <ArrowRight size={15} /></span>
        </Link>

        {brandsWithLogo.length > 0 && (
          <div className="hm-brands">
            <div className="hm-brands-title">Marcas que manejamos</div>
            <div className="hm-brands-grid">
              {brandsWithLogo.map(b => (
                <Link key={b.id} href={`/pisos?brand_id=${b.id}`} className="hm-brand" aria-label={`Pisos ${b.name}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={b.logo} alt={b.name} />
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      {banos.length > 0 && (
        <Shelf title="Baños" subtitle="Sanitarios, lavabos y accesorios" href="/banos">
          {banos.map(b => <ShelfCard key={b.id} item={{ ...b, sub: b.brand }} href={`/banos/${b.id}`} />)}
        </Shelf>
      )}

      {mallas.length > 0 && (
        <Shelf title="Mallas" href="/mallas">
          {mallas.map(m => <ShelfCard key={m.id} item={{ ...m, sub: sizeLabel(m) }} href={`/mallas/${m.id}`} />)}
        </Shelf>
      )}

      {accesorios.length > 0 && (
        <Shelf title="Adhesivos y boquillas" href="/complementos">
          {accesorios.map(a => (
            <ShelfCard key={a.id} item={{ ...a, sub: a.category === 'boquilla' ? 'Boquilla' : 'Adhesivo' }} href={`/complementos/${a.id}`} />
          ))}
        </Shelf>
      )}
    </div>
  )
}

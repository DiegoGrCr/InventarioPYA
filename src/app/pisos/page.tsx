import { createServerSupabaseClient } from '@/lib/supabase/server'
import { SearchX, Plus } from 'lucide-react'
import { isAdminSession } from '@/lib/auth'
import { likeSafe } from '@/lib/utils'
import { colorTerms, findColor, parseColors } from '@/lib/colors'
import { searchStems } from '@/lib/search'
import { stockM2 } from '@/lib/pricing'
import { Product } from '@/lib/types'
import Link from 'next/link'
import { Suspense } from 'react'
import ProductFilters from '@/components/products/ProductFilters'
import ProductCard from '@/components/products/ProductCard'
import ScrollReveal from '@/components/ScrollReveal'
import Pagination from '@/components/products/Pagination'

const PAGE_SIZE = 20

export default async function PisosPage({ searchParams }: { searchParams: Promise<{ material?: string; brand_id?: string; size_id?: string; search?: string; color?: string; finish?: string; format?: string; sort?: string; m2?: string; page?: string }> }) {
  const params = await searchParams
  const isAdmin = await isAdminSession()
  const supabase = await createServerSupabaseClient()

  const page = Math.max(1, parseInt(params.page || '1') || 1)
  const from = (page - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE - 1

  // "format" (cuadrado/rectangular) no es una columna directa — se resuelve
  // comparando ancho y alto de cada medida (igual que en el asistente de IA,
  // que genera enlaces a este catálogo con este mismo filtro).
  let formatSizeIds: string[] | null = null
  if (params.format === 'cuadrado' || params.format === 'rectangular') {
    const { data: allSizes } = await supabase.from('sizes').select('id, width, height')
    formatSizeIds = (allSizes || [])
      .filter(s => params.format === 'cuadrado' ? s.width === s.height : s.width !== s.height)
      .map(s => s.id)
  }

  const colors = parseColors(params.color)
  const metros = Math.max(0, parseFloat(params.m2 || '') || 0)

  // Mismos filtros para la página, el conteo y la búsqueda por metros
  const filtered = (columns: string, options?: { count: 'exact'; head: true }) => {
    let q = supabase.from('products').select(columns, options).eq('is_active', true)
    if (params.material) q = q.eq('material', params.material)
    if (params.brand_id) q = q.eq('brand_id', params.brand_id)
    if (params.size_id) q = q.eq('size_id', params.size_id)
    for (const stem of searchStems(params.search || '')) {
      const like = likeSafe(stem)
      q = q.or(`name.ilike.${like},description.ilike.${like},finish.ilike.${like}`)
    }
    // Cualquiera de los colores elegidos; pisos con veta a veces solo
    // mencionan el segundo color en la descripción
    const known = colors.filter(findColor)
    // Lo que no es color ("madera" desde el inicio) es una condición aparte
    for (const terms of [known.flatMap(colorTerms), ...colors.filter(c => !findColor(c)).map(colorTerms)]) {
      if (terms.length > 0) q = q.or(terms.map(t => `color.ilike.${likeSafe(t)},description.ilike.${likeSafe(t)}`).join(','))
    }
    if (params.finish) q = q.ilike('finish', `%${params.finish}%`)
    if (formatSizeIds) q = q.in('size_id', formatSizeIds)
    return q
  }

  const sorted = (q: ReturnType<typeof filtered>) =>
    params.sort === 'price_asc' ? q.order('price_per_sqm', { ascending: true, nullsFirst: false }).order('id')
    : params.sort === 'price_desc' ? q.order('price_per_sqm', { ascending: false, nullsFirst: false }).order('id')
    : q.order('created_at', { ascending: false }).order('id')

  const FULL = '*, brand:brands(*), size:sizes(*)'

  const fetchPage = async (): Promise<{ items: Product[]; total: number }> => {
    if (metros > 0) {
      // Los m² en existencia no son una columna: se calculan (existencia × m²
      // por caja o pieza) y después se piden completos solo los de esta página
      const { data } = await sorted(filtered('id, stock, sqm_per_box').gt('stock', 0))
      const enough = ((data || []) as unknown as Pick<Product, 'id' | 'stock' | 'sqm_per_box'>[])
        .filter(p => stockM2(p) >= metros)
      const ids = enough.slice(from, to + 1).map(p => p.id)
      if (ids.length === 0) return { items: [], total: enough.length }
      const { data: rows } = await supabase.from('products').select(FULL).in('id', ids)
      const byId = new Map(((rows || []) as unknown as Product[]).map(p => [p.id, p]))
      return { items: ids.flatMap(id => byId.get(id) ?? []), total: enough.length }
    }
    const [{ data }, { count }] = await Promise.all([
      sorted(filtered(FULL)).range(from, to),
      filtered('id', { count: 'exact', head: true }),
    ])
    return { items: (data || []) as unknown as Product[], total: count || 0 }
  }

  const [{ items, total }, { data: brands }, { data: sizes }] = await Promise.all([
    fetchPage(),
    supabase.from('brands').select('*').order('name'),
    supabase.from('sizes').select('*').order('width'),
  ])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="fade-in">
      <div className="page-header">
        <div>
          <h1>Catálogo de Pisos</h1>
          <p>{total} {total === 1 ? 'piso' : 'pisos'}{metros > 0 ? ` con ${metros} m² o más en existencia` : ' encontrados'}</p>
        </div>
        {isAdmin && <Link href="/pisos/nuevo" className="btn btn-primary"><Plus size={16} /> Nuevo Piso</Link>}
      </div>

      <Suspense fallback={<div className="filters-bar" style={{ height: '42px' }} />}>
        <ProductFilters
          brands={brands || []}
          sizes={sizes || []}
        />
      </Suspense>

      {items.length > 0 ? (
        <>
          <div className="product-grid">
            {items.map((p, i) => (
              <ScrollReveal key={p.id} delay={(i % 4) * 70}>
                <ProductCard product={p} priority={i < 8} showM2={metros > 0} />
              </ScrollReveal>
            ))}
          </div>
          <Suspense fallback={null}>
            <Pagination page={page} totalPages={totalPages} />
          </Suspense>
        </>
      ) : (
        <div className="empty-state">
          <div className="empty-state-icon"><SearchX size={32} strokeWidth={1.6} /></div>
          <h3>No se encontraron pisos</h3>
          <p>{metros > 0 ? 'Prueba con menos metros o quita algún color' : 'Intenta cambiar los filtros'}{isAdmin ? ' o agrega un nuevo producto' : ''}</p>
          {isAdmin && <Link href="/pisos/nuevo" className="btn btn-primary"><Plus size={16} /> Agregar Piso</Link>}
        </div>
      )}
    </div>
  )
}

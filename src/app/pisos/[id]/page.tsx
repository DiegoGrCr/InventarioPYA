import { createServerSupabaseClient } from '@/lib/supabase/server'
import { isAdminSession } from '@/lib/auth'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { piecePrice as calcPiecePrice, boxPrice as calcBoxPrice } from '@/lib/pricing'
import { formatPrice, getMaterialLabel } from '@/lib/utils'
import { Pencil, Layers, Ruler, Info, FileText } from 'lucide-react'
import ProductBodegaStockControl from '@/components/products/ProductBodegaStockControl'
import DeleteProductBtn from '@/components/products/DeleteProductBtn'
import CalculatorButton from '@/components/detail/CalculatorButton'
import ProductCalculator from '@/components/products/ProductCalculator'
import ShareButton from '@/components/ShareButton'
import DetailGallery from '@/components/detail/DetailGallery'
import { DetailTopBar, DetailHeading, PriceCard, Collapsible, SpecList } from '@/components/detail/DetailParts'

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const isAdmin = await isAdminSession()
  const supabase = await createServerSupabaseClient()

  const [{ data: item }, { data: bodegaStock }] = await Promise.all([
    supabase.from('products').select('*, brand:brands(*), size:sizes(*)').eq('id', id).single(),
    supabase.from('product_bodega_stock').select('bodega, stock').eq('product_id', id).order('bodega'),
  ])

  if (!item) notFound()

  const brand = item.brand as { id: string; name: string } | null
  const size = item.size as { label: string; width: number | null; height: number | null } | null
  const isPieza = item.sale_unit === 'pieza'
  const stockUnit = isPieza ? 'piezas' : 'cajas'

  // Precio principal según cómo se vende: por pieza o por m²
  const mainPrice = isPieza && item.price_per_box ? item.price_per_box : item.price_per_sqm
  const mainUnit = isPieza && item.price_per_box ? 'pieza' : 'm²'
  // Datos de la presentación: lo primero que pregunta el cliente después del precio
  // Precio de una sola pieza: en venta por caja se reparte el precio de la caja
  // entre sus piezas; en venta por pieza sin precio capturado se calcula desde el m²
  // Pieza: área real de la pieza (ancho × alto) × precio por m².
  // Caja: m² registrados por caja × precio por m².
  const pricing = { ...item, width: size?.width ?? null, height: size?.height ?? null }
  const piecePrice = calcPiecePrice(pricing)
  const boxPrice = calcBoxPrice(pricing)

  const priceFacts = [
    { label: isPieza ? 'm² por pieza' : 'm² por caja', value: item.sqm_per_box, unit: 'm²' },
    { label: 'Piezas por caja', value: item.pieces_per_box, unit: 'pzs' },
    // Si el precio grande ya es por pieza, no se repite aquí
    { label: 'Precio por pieza', value: piecePrice && mainUnit !== 'pieza' ? formatPrice(piecePrice) : null },
    { label: 'Precio por caja', value: boxPrice ? formatPrice(boxPrice) : null },
    { label: 'Precio por m²', value: mainUnit !== 'm²' && item.price_per_sqm ? formatPrice(item.price_per_sqm) : null },
  ]

  const specHint = [brand?.name, item.finish, item.pieces_per_box ? `${item.pieces_per_box} pzs/caja` : null].filter(Boolean).join(' · ')

  return (
    <div className="fade-in detail-page">
      <DetailTopBar
        backHref="/pisos"
        crumbs={[
          { label: 'Pisos', href: '/pisos' },
          ...(brand ? [{ label: brand.name, href: `/pisos?brand_id=${brand.id}` }] : []),
          { label: item.name },
        ]}
      >
        <ShareButton title={item.name} />
        {isAdmin && (
          <>
            <Link href={`/pisos/${id}/editar`} className="btn btn-secondary" aria-label="Editar"><Pencil size={15} /> <span className="btn-label">Editar</span></Link>
            <DeleteProductBtn productId={id} />
          </>
        )}
      </DetailTopBar>

      <div className="detail-layout">
        <DetailGallery
          src={item.image_url}
          extra={item.extra_images}
          alt={item.name}
          badge={size?.label}
          placeholder={<Layers size={72} strokeWidth={1} />}
        />

        <div className="detail-info">
          <DetailHeading
            eyebrow={brand?.name}
            eyebrowHref={brand ? `/pisos?brand_id=${brand.id}` : undefined}
            title={item.name}
            chips={
              <>
                {size && <span className="detail-chip is-size"><Ruler size={14} /> {size.label}</span>}
                {item.material && <span className="detail-chip">{getMaterialLabel(item.material)}</span>}
                {item.finish && <span className="detail-chip">{item.finish}</span>}
              </>
            }
            meta={item.sku ? `SKU ${item.sku}` : null}
          />

          <PriceCard
            price={mainPrice}
            unit={mainUnit}
            facts={priceFacts}
            action={item.sqm_per_box ? (
              <CalculatorButton title={[item.name, size?.label].filter(Boolean).join(' · ')}>
                <ProductCalculator
                  saleUnit={item.sale_unit ?? 'caja'}
                  sqmPerBox={item.sqm_per_box}
                  piecesPerBox={item.pieces_per_box}
                  pricePerSqm={item.price_per_sqm}
                  pricePerBox={item.price_per_box}
                  sizeWidth={size?.width ?? null}
                  sizeHeight={size?.height ?? null}
                />
              </CalculatorButton>
            ) : null}
          >
            <ProductBodegaStockControl productId={item.id} initialStock={bodegaStock || []} total={item.stock} unit={stockUnit} />
          </PriceCard>

          <Collapsible title="Detalles del producto" icon={<Info size={16} />} hint={specHint}>
            <SpecList
              rows={[
                { label: 'Marca', value: brand?.name },
                { label: 'Material', value: item.material ? getMaterialLabel(item.material) : null },
                { label: 'Medida', value: size?.label },
                { label: 'Acabado', value: item.finish },
                { label: 'Color', value: item.color },
                { label: 'Piezas por caja', value: item.pieces_per_box },
                { label: isPieza ? 'm² por pieza' : 'm² por caja', value: item.sqm_per_box },
                { label: 'Se vende por', value: isPieza ? 'Pieza' : 'Caja' },
                { label: 'SKU', value: item.sku },
              ]}
            />
          </Collapsible>

          {item.description && (
            <Collapsible title="Descripción" icon={<FileText size={16} />}>
              <p className="collapsible-text">{item.description}</p>
            </Collapsible>
          )}
        </div>
      </div>
    </div>
  )
}

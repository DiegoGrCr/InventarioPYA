import { createServerSupabaseClient } from '@/lib/supabase/server'
import { isAdminSession } from '@/lib/auth'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { getCategoryLabel } from '@/lib/utils'
import { Pencil, Droplets, PaintBucket, Info, FileText } from 'lucide-react'
import AccessoryBodegaStockControl from '@/components/accessories/AccessoryBodegaStockControl'
import DeleteAccessoryBtn from '@/components/accessories/DeleteAccessoryBtn'
import ShareButton from '@/components/ShareButton'
import DetailGallery from '@/components/detail/DetailGallery'
import { DetailTopBar, DetailHeading, PriceCard, Collapsible, SpecList } from '@/components/detail/DetailParts'

export default async function AccesorioDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const isAdmin = await isAdminSession()
  const supabase = await createServerSupabaseClient()

  const [{ data: acc }, { data: bodegaStock }] = await Promise.all([
    supabase.from('accessories').select('*').eq('id', id).single(),
    supabase.from('accessory_bodega_stock').select('bodega, stock').eq('accessory_id', id).order('bodega'),
  ])

  if (!acc) notFound()

  const PlaceholderIcon = acc.category === 'adhesivo' ? Droplets : PaintBucket
  const category = getCategoryLabel(acc.category)
  // El peso se captura a veces solo como número ("20"): se muestra con su unidad
  const weight = acc.weight ? (/^\d+(\.\d+)?$/.test(String(acc.weight).trim()) ? `${acc.weight} kg` : acc.weight) : null
  const specHint = [acc.brand, weight, acc.color].filter(Boolean).join(' · ')

  return (
    <div className="fade-in detail-page">
      <DetailTopBar
        backHref="/complementos"
        crumbs={[{ label: 'Adhesivos', href: '/complementos' }, { label: acc.name }]}
      >
        <ShareButton title={acc.name} />
        {isAdmin && (
          <>
            <Link href={`/complementos/${id}/editar`} className="btn btn-secondary" aria-label="Editar"><Pencil size={15} /> <span className="btn-label">Editar</span></Link>
            <DeleteAccessoryBtn accessoryId={id} />
          </>
        )}
      </DetailTopBar>

      <div className="detail-layout">
        <DetailGallery
          src={acc.image_url}
          alt={acc.name}
          badge={weight}
          placeholder={<PlaceholderIcon size={72} strokeWidth={1} />}
        />

        <div className="detail-info">
          <DetailHeading
            eyebrow={acc.brand}
            title={acc.name}
            chips={
              <>
                {weight && <span className="detail-chip is-size">{weight}</span>}
                <span className="detail-chip">{category}</span>
                {acc.color && <span className="detail-chip">{acc.color}</span>}
              </>
            }
            meta={acc.sku ? `SKU ${acc.sku}` : null}
          />

          <PriceCard price={acc.price}>
            <AccessoryBodegaStockControl accessoryId={acc.id} initialStock={bodegaStock || []} total={acc.stock} unit="bultos" />
          </PriceCard>

          <Collapsible title="Detalles del producto" icon={<Info size={16} />} hint={specHint}>
            <SpecList
              rows={[
                { label: 'Categoría', value: category },
                { label: 'Marca', value: acc.brand },
                { label: 'Peso', value: weight },
                { label: 'Color', value: acc.color },
                { label: 'SKU', value: acc.sku },
              ]}
            />
          </Collapsible>

          {acc.description && (
            <Collapsible title="Descripción" icon={<FileText size={16} />}>
              <p className="collapsible-text">{acc.description}</p>
            </Collapsible>
          )}
        </div>
      </div>
    </div>
  )
}

import { createServerSupabaseClient } from '@/lib/supabase/server'
import { isAdminSession } from '@/lib/auth'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Pencil, Wrench, Info, FileText, MessageSquare } from 'lucide-react'
import ValvuleriaBodegaStockControl from '@/components/valvuleria/ValvuleriaBodegaStockControl'
import DeleteValvuleriaBtn from '@/components/valvuleria/DeleteValvuleriaBtn'
import ShareButton from '@/components/ShareButton'
import DetailGallery from '@/components/detail/DetailGallery'
import { DetailTopBar, DetailHeading, PriceCard, Collapsible, SpecList } from '@/components/detail/DetailParts'

export default async function ValvuleriaDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const isAdmin = await isAdminSession()
  const supabase = await createServerSupabaseClient()

  const [{ data: item }, { data: bodegaStock }] = await Promise.all([
    supabase.from('valvuleria').select('*').eq('id', id).single(),
    supabase.from('valvuleria_bodega_stock').select('bodega, stock').eq('valvuleria_id', id).order('bodega'),
  ])

  if (!item) notFound()

  return (
    <div className="fade-in detail-page">
      <DetailTopBar
        backHref="/valvuleria"
        crumbs={[{ label: 'Valvulería', href: '/valvuleria' }, { label: item.name }]}
      >
        <ShareButton title={item.name} />
        {isAdmin && (
          <>
            <Link href={`/valvuleria/${id}/editar`} className="btn btn-secondary" aria-label="Editar"><Pencil size={15} /> <span className="btn-label">Editar</span></Link>
            <DeleteValvuleriaBtn valvuleriaId={id} />
          </>
        )}
      </DetailTopBar>

      <div className="detail-layout">
        <DetailGallery
          src={item.image_url}
          alt={item.name}
          placeholder={<Wrench size={72} strokeWidth={1} />}
        />

        <div className="detail-info">
          <DetailHeading
            eyebrow={item.brand}
            title={item.name}
            meta={item.sku ? `SKU ${item.sku}` : null}
          />

          <PriceCard price={item.price}>
            <ValvuleriaBodegaStockControl valvuleriaId={item.id} initialStock={bodegaStock || []} total={item.stock} unit="unidades" />
          </PriceCard>

          {/* Comentarios de control: visibles de inmediato porque suelen ser avisos para el mostrador */}
          {item.comments && (
            <Collapsible title="Comentarios" icon={<MessageSquare size={16} />} defaultOpen>
              <p className="collapsible-text">{item.comments}</p>
            </Collapsible>
          )}

          <Collapsible title="Detalles del producto" icon={<Info size={16} />} hint={[item.brand, item.sku ? `SKU ${item.sku}` : null].filter(Boolean).join(' · ')}>
            <SpecList
              rows={[
                { label: 'Marca', value: item.brand },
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

import { createServerSupabaseClient } from '@/lib/supabase/server'
import { isAdminSession } from '@/lib/auth'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Pencil, Toilet, Info, FileText } from 'lucide-react'
import BanoStockControl from '@/components/banos/BanoStockControl'
import DeleteBanoBtn from '@/components/banos/DeleteBanoBtn'
import ShareButton from '@/components/ShareButton'
import DetailGallery from '@/components/detail/DetailGallery'
import { DetailTopBar, DetailHeading, PriceCard, Collapsible, SpecList } from '@/components/detail/DetailParts'

export default async function BanoDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const isAdmin = await isAdminSession()
  const supabase = await createServerSupabaseClient()

  const { data: bano } = await supabase
    .from('bano_products')
    .select('*')
    .eq('id', id)
    .single()

  if (!bano) notFound()

  const specHint = [bano.brand, bano.model ? `Mod. ${bano.model}` : null, bano.color].filter(Boolean).join(' · ')

  return (
    <div className="fade-in detail-page">
      <DetailTopBar
        backHref="/banos"
        crumbs={[{ label: 'Baños', href: '/banos' }, { label: bano.name }]}
      >
        <ShareButton title={bano.name} />
        {isAdmin && (
          <>
            <Link href={`/banos/${id}/editar`} className="btn btn-secondary" aria-label="Editar"><Pencil size={15} /> <span className="btn-label">Editar</span></Link>
            <DeleteBanoBtn banoId={id} />
          </>
        )}
      </DetailTopBar>

      <div className="detail-layout">
        <DetailGallery
          src={bano.image_url}
          alt={bano.name}
          badge={bano.model ? `Mod. ${bano.model}` : null}
          placeholder={<Toilet size={72} strokeWidth={1} />}
        />

        <div className="detail-info">
          <DetailHeading
            eyebrow={bano.brand}
            title={bano.name}
            chips={
              <>
                {bano.model && <span className="detail-chip is-size">Mod. {bano.model}</span>}
                {bano.color && <span className="detail-chip">{bano.color}</span>}
              </>
            }
          />

          <PriceCard price={bano.price} unit="pieza">
            <BanoStockControl banoId={bano.id} initialStock={bano.stock} locations={bano.bodegas} />
          </PriceCard>

          <Collapsible title="Detalles del producto" icon={<Info size={16} />} hint={specHint}>
            <SpecList
              rows={[
                { label: 'Marca', value: bano.brand },
                { label: 'Modelo', value: bano.model },
                { label: 'Color', value: bano.color },
              ]}
            />
          </Collapsible>

          {bano.description && (
            <Collapsible title="Descripción" icon={<FileText size={16} />}>
              <p className="collapsible-text">{bano.description}</p>
            </Collapsible>
          )}
        </div>
      </div>
    </div>
  )
}

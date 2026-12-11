'use client'

import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createProduct, updateProduct, findProductsByName } from '@/actions/products'
import { uploadImage } from '@/actions/uploads'
import { getPastedImage, prepareImage } from '@/lib/imageClipboard'
import { sizeAreaM2 } from '@/lib/pricing'
import SizeSelect from '@/components/management/SizeSelect'
import { Brand, Size, Product, WAREHOUSES } from '@/lib/types'
import { Camera, Loader2, Save, CheckCircle, AlertTriangle } from 'lucide-react'

type NameMatch = { id: string; name: string; brand: { name: string } | null; size: { label: string } | null }

interface ProductFormProps {
  brands: Brand[]
  sizes: Size[]
  product?: Product
  bodegaStock?: { bodega: string; stock: number }[]
}

export default function ProductForm({ brands, sizes, product, bodegaStock = [] }: ProductFormProps) {
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<string | null>(product?.image_url || null)
  const [imageUrl, setImageUrl] = useState<string | null>(product?.image_url || null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [pricePerSqm, setPricePerSqm] = useState(product?.price_per_sqm?.toString() || '')
  const [sqmPerBox, setSqmPerBox] = useState(product?.sqm_per_box?.toString() || '')
  const [piecesPerBox, setPiecesPerBox] = useState(product?.pieces_per_box?.toString() || '')
  const [saleUnit, setSaleUnit] = useState(product?.sale_unit || 'caja')
  const isPieza = saleUnit === 'pieza'
  const [pieceArea, setPieceArea] = useState<number | null>(() => {
    const sz = sizes.find(x => x.id === product?.size_id)
    return sz ? sizeAreaM2(sz.width, sz.height) : null
  })
  // Al elegir medida: guarda el área real de la pieza y, si se vende por
  // pieza y aún no hay m² por pieza, lo llena con esa área.
  const handleSizeChange = (sz: Size | null) => {
    const area = sz ? sizeAreaM2(sz.width, sz.height) : null
    setPieceArea(area)
    if (area && isPieza && !sqmPerBox) setSqmPerBox(String(Math.round(area * 10000) / 10000))
  }

  const initialBodegaMap = Object.fromEntries(bodegaStock.map(b => [b.bodega, b.stock]))
  const [bodegaEnabled, setBodegaEnabled] = useState<Record<string, boolean>>(
    Object.fromEntries(WAREHOUSES.map(w => [w, w in initialBodegaMap]))
  )
  const [bodegaQty, setBodegaQty] = useState<Record<string, string>>(
    Object.fromEntries(WAREHOUSES.map(w => [w, initialBodegaMap[w]?.toString() || '']))
  )
  const totalStock = WAREHOUSES.reduce((sum, w) => sum + (bodegaEnabled[w] ? parseInt(bodegaQty[w]) || 0 : 0), 0)

  const [nameMatches, setNameMatches] = useState<NameMatch[]>([])
  const nameCheckTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleNameChange = (value: string) => {
    if (nameCheckTimeout.current) clearTimeout(nameCheckTimeout.current)
    nameCheckTimeout.current = setTimeout(async () => {
      const matches = await findProductsByName(value, product?.id)
      setNameMatches(matches as unknown as NameMatch[])
    }, 400)
  }

  const computedPricePerBox = pricePerSqm && sqmPerBox && parseFloat(pricePerSqm) > 0 && parseFloat(sqmPerBox) > 0
    ? (parseFloat(pricePerSqm) * parseFloat(sqmPerBox)).toFixed(2)
    : null

  // Para pieza: precio de la caja completa del proveedor = precio/pieza × piezas/caja
  // Precio por pieza (venta por caja) = área real de la pieza × precio por m²
  const computedPiecePrice = !isPieza && pieceArea && parseFloat(pricePerSqm) > 0
    ? (pieceArea * parseFloat(pricePerSqm)).toFixed(2)
    : null
  const computedSupplierBoxPrice = isPieza && computedPricePerBox && piecesPerBox && parseFloat(piecesPerBox) > 0
    ? (parseFloat(computedPricePerBox) * parseFloat(piecesPerBox)).toFixed(2)
    : null

  const processImageFile = async (file: File) => {
    // Show local preview immediately
    const reader = new FileReader()
    reader.onloadend = () => setPreview(reader.result as string)
    reader.readAsDataURL(file)

    setUploading(true)
    setUploadError('')
    try {
      const result = await uploadImage(await prepareImage(file), 'pisos')
      if ('error' in result) {
        setUploadError(result.error)
        setPreview(null)
        setImageUrl(product?.image_url || null)
      } else {
        setImageUrl(result.url)
      }
    } catch {
      setUploadError('Error al conectar con el servidor de imágenes')
      setPreview(null)
      setImageUrl(product?.image_url || null)
    } finally {
      setUploading(false)
    }
  }

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) processImageFile(file)
  }

  // Permite pegar una imagen copiada (Ctrl+V) en vez de solo seleccionar un
  // archivo — si el portapapeles no trae una imagen, no hace nada y el pegado
  // normal (ej. en un campo de texto) sigue funcionando igual.
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (uploading) return
      const file = getPastedImage(e)
      if (!file) return
      e.preventDefault()
      processImageFile(file)
    }
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploading])

  const handleRemoveImage = () => {
    setPreview(null)
    setImageUrl(null)
    setUploadError('')
    const input = formRef.current?.querySelector('input[name=image_file]') as HTMLInputElement
    if (input) input.value = ''
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (uploading) return
    setLoading(true)
    setError('')

    const formData = new FormData(formRef.current!)
    const result = product
      ? await updateProduct(product.id, formData)
      : await createProduct(formData)

    if (result.error) {
      setError(result.error)
      setLoading(false)
    } else {
      router.push('/pisos')
      router.refresh()
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="form-card">
      {/* Hidden input carries the Supabase URL to the server action */}
      <input type="hidden" name="image_url" value={imageUrl || ''} />

      {error && <div style={{ padding: '12px', background: 'var(--danger-light)', color: 'var(--danger)', borderRadius: 'var(--radius-sm)', marginBottom: '20px', fontSize: '14px' }}>{error}</div>}

      <div className="form-group">
        <label className="form-label">Foto del piso</label>
        {uploadError && (
          <div style={{ padding: '8px 12px', background: 'var(--danger-light)', color: 'var(--danger)', borderRadius: 'var(--radius-sm)', marginBottom: '8px', fontSize: '13px' }}>
            {uploadError}
          </div>
        )}
        {preview ? (
          <div className="image-preview">
            <img src={preview} alt="Preview" />
            {uploading && (
              <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 'var(--radius)', color: '#fff', fontSize: '14px' }}>
                ⏳ Subiendo...
              </div>
            )}
            {!uploading && <button type="button" className="image-preview-remove" onClick={handleRemoveImage}>✕</button>}
          </div>
        ) : (
          <label className="image-upload" style={{ cursor: uploading ? 'wait' : 'pointer' }}>
            <div className="image-upload-icon">{uploading ? <Loader2 size={32} className="spin" /> : <Camera size={32} />}</div>
            <p>{uploading ? 'Subiendo imagen...' : 'Click para subir, o pega con Ctrl+V'}</p>
            <small>Copia la foto (o haz una captura) y pega aquí con Ctrl+V</small>
            <input
              type="file"
              name="image_file"
              accept="image/*"
              onChange={handleImageChange}
              disabled={uploading}
              style={{ display: 'none' }}
            />
          </label>
        )}
      </div>

      <div className="form-group">
        <label className="form-label">Nombre del piso *</label>
        <input
          type="text"
          name="name"
          className="form-input"
          required
          defaultValue={product?.name || ''}
          placeholder="Ej: Mármol Gris Brillante"
          onChange={e => handleNameChange(e.target.value)}
        />
        {nameMatches.length > 0 && (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', padding: '8px 12px', background: 'var(--warning-light)', color: 'var(--warning)', borderRadius: 'var(--radius-sm)', marginTop: '8px', fontSize: '13px' }}>
            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>
              Ya existe {nameMatches.length === 1 ? 'un piso' : `${nameMatches.length} pisos`} con este nombre: {' '}
              {nameMatches.map((m, i) => (
                <span key={m.id}>
                  {i > 0 && ', '}
                  <strong>{m.name}</strong>
                  {(m.brand || m.size) && ` (${[m.brand?.name, m.size?.label].filter(Boolean).join(' · ')})`}
                </span>
              ))}
              . Puedes continuar si es intencional (ej. otra medida o marca).
            </span>
          </div>
        )}
      </div>

      <div className="form-row">
        <div className="form-group">
          <label className="form-label">Material *</label>
          <select name="material" className="form-select" required defaultValue={product?.material || ''}>
            <option value="">Seleccionar...</option>
            <option value="ceramica">Cerámica</option>
            <option value="porcelana">Porcelana</option>
          </select>
        </div>
        <div className="form-group">
          <label className="form-label">Marca</label>
          <select name="brand_id" className="form-select" defaultValue={product?.brand_id || ''}>
            <option value="">Sin marca</option>
            {brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
      </div>

      <div className="form-row-3">
        <div className="form-group">
          <label className="form-label">Medida</label>
          <SizeSelect sizes={sizes} defaultValue={product?.size_id} onChange={handleSizeChange} />
        </div>
        <div className="form-group">
          <label className="form-label">SKU</label>
          <input type="text" name="sku" className="form-input" defaultValue={product?.sku || ''} placeholder="Código único" />
        </div>
        <div className="form-group">
          <label className="form-label">Se vende por</label>
          <select name="sale_unit" className="form-select" value={saleUnit} onChange={e => setSaleUnit(e.target.value as 'caja' | 'pieza')}>
            <option value="caja">Caja</option>
            <option value="pieza">Pieza individual</option>
          </select>
        </div>
      </div>

      <div className="form-row">
        <div className="form-group">
          <label className="form-label">Piezas/caja</label>
          <input
            type="number"
            name="pieces_per_box"
            className="form-input"
            min="1"
            value={piecesPerBox}
            onChange={e => setPiecesPerBox(e.target.value)}
            placeholder="8"
          />
          {isPieza && <small style={{ color: 'var(--text-muted)', fontSize: '12px', marginTop: '4px', display: 'block' }}>Piezas que trae la caja del proveedor</small>}
        </div>
        <div className="form-group">
          <label className="form-label">{isPieza ? 'm² por pieza' : 'm²/caja'}</label>
          <input
            type="number"
            name="sqm_per_box"
            className="form-input"
            min="0"
            step="0.01"
            value={sqmPerBox}
            onChange={e => setSqmPerBox(e.target.value)}
            placeholder="1.44"
          />
        </div>
      </div>

      <div className="form-row-3">
        <div className="form-group">
          <label className="form-label">Precio/m² (MXN)</label>
          <input
            type="number"
            name="price_per_sqm"
            className="form-input"
            min="0"
            step="0.01"
            value={pricePerSqm}
            onChange={e => setPricePerSqm(e.target.value)}
            placeholder="250.00"
          />
          {computedPricePerBox && (
            <small style={{ color: 'var(--text-muted)', fontSize: '12px', marginTop: '4px', display: 'block' }}>
              = ${computedPricePerBox} {isPieza ? '/pieza' : '/caja'}
            </small>
          )}
          {computedPiecePrice && (
            <small style={{ color: 'var(--text-muted)', fontSize: '12px', marginTop: '2px', display: 'block' }}>
              = ${computedPiecePrice} /pieza ({Math.round(pieceArea! * 10000) / 10000} m² por pieza)
            </small>
          )}
          {computedSupplierBoxPrice && (
            <small style={{ color: 'var(--text-muted)', fontSize: '12px', marginTop: '2px', display: 'block' }}>
              = ${computedSupplierBoxPrice} /caja ({piecesPerBox} piezas)
            </small>
          )}
        </div>
        <div className="form-group">
          <label className="form-label">Acabado</label>
          <input type="text" name="finish" className="form-input" defaultValue={product?.finish || ''} placeholder="Mate, Brillante..." />
        </div>
        <div className="form-group">
          <label className="form-label">Color</label>
          <input type="text" name="color" className="form-input" defaultValue={product?.color || ''} placeholder="Gris, Beige..." />
        </div>
      </div>

      <div className="form-group">
        <label className="form-label">Stock por bodega</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {WAREHOUSES.map(w => (
            <div key={w} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <label className="checkbox-pill" style={{ minWidth: '180px' }}>
                <input
                  type="checkbox"
                  checked={bodegaEnabled[w]}
                  onChange={e => setBodegaEnabled(prev => ({ ...prev, [w]: e.target.checked }))}
                />
                {w}
              </label>
              {bodegaEnabled[w] && (
                <>
                  <input type="hidden" name="bodega_nombre" value={w} />
                  <input
                    type="number"
                    name="bodega_stock"
                    className="form-input"
                    min="0"
                    style={{ maxWidth: '120px' }}
                    placeholder={isPieza ? 'Piezas' : 'Cajas'}
                    value={bodegaQty[w]}
                    onChange={e => setBodegaQty(prev => ({ ...prev, [w]: e.target.value }))}
                  />
                </>
              )}
            </div>
          ))}
        </div>
        <div className="form-hint" style={{ marginTop: '8px' }}>
          Stock total: <strong style={{ color: 'var(--text)' }}>{totalStock} {isPieza ? 'piezas' : 'cajas'}</strong>
        </div>
      </div>

      <div className="form-group">
        <label className="form-label">Descripción</label>
        <textarea name="description" className="form-textarea" defaultValue={product?.description || ''} placeholder="Características del piso..." />
      </div>

      <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
        <button type="submit" className="btn btn-primary" disabled={loading || uploading}>
          {loading ? <><Loader2 size={15} className="spin" /> Guardando...</> : uploading ? <><Loader2 size={15} className="spin" /> Subiendo imagen...</> : product ? <><Save size={15} /> Actualizar</> : <><CheckCircle size={15} /> Crear Producto</>}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => router.back()}>Cancelar</button>
      </div>
    </form>
  )
}

'use client'

import { useEffect, useRef, useState } from 'react'
import { Camera, Loader2, Plus, X } from 'lucide-react'
import { uploadImage } from '@/actions/uploads'
import { getPastedImage, prepareImage } from '@/lib/imageClipboard'
import { MAX_CARAS, fotoUrl } from '@/lib/fotos'

interface Photo { key: string; preview: string; url: string | null }

interface PhotoFieldsProps {
  label: string
  folder: string
  initialUrl?: string | null
  initialExtras?: string[] | null
  onUploadingChange: (uploading: boolean) => void
}

// Foto principal y, opcionalmente, más caras del mismo modelo. La primera de la
// lista es la principal (image_url); las demás van en extra_images.
export default function PhotoFields({ label, folder, initialUrl, initialExtras, onUploadingChange }: PhotoFieldsProps) {
  const [photos, setPhotos] = useState<Photo[]>(() =>
    [initialUrl, ...(initialExtras || [])].filter((u): u is string => !!u).map(u => ({ key: u, preview: fotoUrl(u, 400), url: u }))
  )
  const [error, setError] = useState('')
  const nextKey = useRef(0)
  const uploading = photos.some(p => !p.url)
  const hadExtras = (initialExtras?.length || 0) > 0

  useEffect(() => { onUploadingChange(uploading) }, [uploading, onUploadingChange])

  const addFiles = async (files: File[]) => {
    const room = MAX_CARAS - photos.length
    setError(files.length > room ? `Se pueden guardar hasta ${MAX_CARAS} caras por modelo.` : '')
    const added = files.slice(0, Math.max(0, room)).map(file => ({
      file, key: `nueva-${nextKey.current++}`, preview: URL.createObjectURL(file),
    }))
    setPhotos(prev => [...prev, ...added.map(a => ({ key: a.key, preview: a.preview, url: null }))])

    for (const { file, key } of added) {
      const result = await prepareImage(file)
        .then(ready => uploadImage(ready, folder))
        .catch(() => ({ error: 'No se pudo subir la foto. Revisa la conexión e intenta de nuevo.' }))
      if ('error' in result) {
        setError(result.error)
        setPhotos(prev => prev.filter(p => p.key !== key))
      } else {
        setPhotos(prev => prev.map(p => p.key === key ? { ...p, url: result.url } : p))
      }
    }
  }

  // Ctrl+V: la primera imagen es la foto principal y las siguientes, otras caras.
  // Si el portapapeles no trae imagen, el pegado normal de texto sigue igual.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = getPastedImage(e)
      if (!file) return
      e.preventDefault()
      addFiles([file])
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  })

  const picker = (
    <input
      type="file"
      accept="image/*"
      multiple
      style={{ display: 'none' }}
      onChange={e => {
        const files = Array.from(e.target.files || [])
        e.target.value = ''
        if (files.length > 0) addFiles(files)
      }}
    />
  )

  const [main, ...extras] = photos

  return (
    <div className="form-group">
      <span className="form-label">{label}</span>
      <input type="hidden" name="image_url" value={main?.url || ''} />
      {(hadExtras || extras.length > 0) && <input type="hidden" name="extra_images_sent" value="1" />}
      {extras.map(p => p.url && <input key={p.key} type="hidden" name="extra_images" value={p.url} />)}

      {error && <div className="photos-error" role="alert">{error}</div>}

      {photos.length === 0 ? (
        <label className="image-upload" style={{ cursor: 'pointer' }}>
          <div className="image-upload-icon"><Camera size={32} /></div>
          <p>Click para subir, o pega con Ctrl+V</p>
          <small>Foto o captura de pantalla; si pesa mucho se reduce sola</small>
          {picker}
        </label>
      ) : (
        <>
          <ul className="photos">
            {photos.map((p, i) => (
              <li key={p.key}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.preview}
                  alt={i === 0 ? 'Foto principal' : `Cara ${i + 1}`}
                  onError={e => { if (p.url && e.currentTarget.src !== p.url) e.currentTarget.src = p.url }}
                />
                <span className="photos-tag">{i === 0 ? 'Principal' : `Cara ${i + 1}`}</span>
                {p.url ? (
                  <button type="button" onClick={() => setPhotos(prev => prev.filter(x => x.key !== p.key))} aria-label={i === 0 ? 'Quitar foto principal' : `Quitar cara ${i + 1}`}>
                    <X size={15} />
                  </button>
                ) : (
                  <span className="photos-busy"><Loader2 size={22} className="spin" /> Subiendo</span>
                )}
              </li>
            ))}
            {photos.length < MAX_CARAS && (
              <li>
                <label className="photos-add"><Plus size={22} /> Agregar otra cara{picker}</label>
              </li>
            )}
          </ul>
          <div className="form-hint">Las otras caras son opcionales. Puedes elegir varias a la vez o pegarlas con Ctrl+V. Si quitas la principal, la siguiente ocupa su lugar.</div>
        </>
      )}
    </div>
  )
}

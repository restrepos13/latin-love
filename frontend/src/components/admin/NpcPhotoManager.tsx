import { useEffect, useRef, useState } from 'react'
import { api } from '../../lib/api'
import type { Photo } from '../../types'

// Antes solo se podían subir fotos AL CREAR un bot — para quitar o cambiar
// una sola foto de un personaje ya existente había que borrarlo entero y
// volver a crearlo. Este componente reusa los mismos endpoints
// (POST/GET/DELETE /admin/npcs/:id/photos) desde el editor del personaje
// destacado y desde la galería de bots decorativos.
export function NpcPhotoManager({ npcId }: { npcId: string }) {
  const [photos, setPhotos] = useState<Photo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  function load() {
    setError(null)
    api
      .get<Photo[]>(`/admin/npcs/${npcId}/photos`)
      .then((res) => setPhotos(res.data))
      .catch(() => setError('No se pudieron cargar las fotos.'))
  }

  useEffect(load, [npcId])

  async function handleUpload(fileList: FileList | null) {
    const file = fileList?.[0]
    if (!file) return
    setIsUploading(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append('photo', file)
      await api.post(`/admin/npcs/${npcId}/photos`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      load()
    } catch {
      setError('No se pudo subir la foto.')
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleDelete(photoId: string) {
    if (!window.confirm('¿Quitar esta foto?')) return
    setDeletingId(photoId)
    setError(null)
    try {
      await api.delete(`/admin/npcs/${npcId}/photos/${photoId}`)
      setPhotos((current) => current?.filter((photo) => photo.id !== photoId) ?? current)
    } catch {
      setError('No se pudo quitar la foto.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div>
      {error && <p className="mb-2 text-xs text-red-500">{error}</p>}
      {photos === null ? (
        <p className="text-xs text-gray-400">Cargando fotos...</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {photos.map((photo) => (
            <div key={photo.id} className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-lg">
              <img src={photo.url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
              {photo.isPrimary && (
                <span className="absolute bottom-0.5 left-0.5 rounded bg-black/60 px-1 text-[9px] font-semibold text-white">
                  Principal
                </span>
              )}
              <button
                type="button"
                onClick={() => handleDelete(photo.id)}
                disabled={deletingId === photo.id}
                aria-label="Quitar foto"
                className="absolute top-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-xs text-white opacity-0 transition group-hover:opacity-100 disabled:opacity-100"
              >
                {deletingId === photo.id ? '…' : '✕'}
              </button>
            </div>
          ))}
          <label className="flex h-20 w-20 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-gray-300 text-gray-400 hover:border-gray-400 hover:text-gray-500">
            <span className="text-lg leading-none">{isUploading ? '…' : '+'}</span>
            <span className="text-[10px] font-medium">Agregar</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              disabled={isUploading}
              onChange={(event) => handleUpload(event.target.files)}
            />
          </label>
        </div>
      )}
    </div>
  )
}

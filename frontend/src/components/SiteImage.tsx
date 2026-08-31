import { useState } from 'react'
import { PhotoPlaceholder } from './PhotoPlaceholder'

type Tone = 'brand' | 'rose' | 'slate' | 'sand' | 'sunset' | 'night'

/**
 * Imagen del embudo público (landing y registro) con degradado de respaldo.
 *
 * Existe para que las fotos se puedan poner sin tocar código: apunta a un
 * archivo dentro de `public/img/landing/`, y si ese archivo todavía no está,
 * cae al degradado de siempre en vez de mostrar el icono de imagen rota. Así
 * el sitio se ve igual que hoy mientras falten archivos, y en el momento en que
 * aparezcan con el nombre correcto empiezan a salir solos.
 *
 * `public/` y no `src/assets/` a propósito: un import de Vite falla el build si
 * el archivo no existe, lo que obligaría a editar el código cada vez que se
 * agrega o quita una foto. Estos son assets de marketing estáticos, así que
 * viajan con el bundle y no tienen nada que ver con S3, que es para las fotos
 * que suben los usuarios.
 */
export function SiteImage({
  src,
  alt,
  tone = 'brand',
  className = '',
  objectPosition,
  fit = 'cover',
}: {
  /** Nombre del archivo dentro de public/img/landing/, ej. "hero-1.jpg". */
  src: string
  /** Vacío cuando la imagen es puramente decorativa (se marca aria-hidden). */
  alt: string
  tone?: Tone
  className?: string
  /** Para encuadres donde la cara no debe quedar centrada. */
  objectPosition?: string
  /**
   * `cover` recorta para llenar (fotos dentro de una caja); `contain` muestra
   * la imagen entera (recortes con fondo transparente, que no se deben cortar).
   * Va como prop y no como clase suelta porque entre `object-cover` y
   * `object-contain` gana el orden del CSS generado, no el del atributo: pasar
   * las dos deja el resultado a merced de cómo Tailwind ordene las utilidades.
   */
  fit?: 'cover' | 'contain'
}) {
  const [failed, setFailed] = useState(false)

  if (failed) return <PhotoPlaceholder tone={tone} className={className} />

  return (
    <img
      src={`/img/landing/${src}`}
      alt={alt}
      aria-hidden={alt === '' ? true : undefined}
      onError={() => setFailed(true)}
      loading="lazy"
      className={`${fit === 'contain' ? 'object-contain' : 'object-cover'} ${className}`}
      style={objectPosition ? { objectPosition } : undefined}
    />
  )
}

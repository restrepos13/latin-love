import { SiteImage } from './SiteImage'

type Tone = 'brand' | 'rose' | 'slate'

// Tarjeta de perfil estática para ilustraciones de marketing (portada,
// "Cómo funciona", "Más que un match") — no confundir con el SwipeCard real
// e interactivo de Descubrir (./SwipeCard.tsx), que sí arrastra y navega.
//
// Sin `relative` en la base a propósito: algunos llamadores pasan
// `absolute inset-0` (tarjetas apiladas unas sobre otras), y al chocar las
// dos utilidades de posición ganaba `relative` por el orden del CSS
// generado, no por el del atributo. Cada llamador declara su propia
// posición; la franja del nombre funciona igual, porque `absolute` también
// crea bloque contenedor.
export function ProfilePreviewCard({
  name,
  location,
  tags,
  bio,
  tone,
  photo,
  compact = false,
  className = '',
}: {
  name: string
  location?: string
  tags?: string[]
  bio?: string
  tone: Tone
  photo: string
  compact?: boolean
  className?: string
}) {
  return (
    <div className={`overflow-hidden rounded-2xl shadow-xl ${className}`}>
      {/* La franja con el nombre tapa el tercio inferior, así que el encuadre
          se ancla arriba para que la cara no quede cubierta. */}
      <SiteImage
        src={photo}
        alt=""
        tone={tone}
        className="absolute inset-0 h-full w-full"
        objectPosition="center 30%"
      />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-3">
        <p className={`font-bold text-white ${compact ? 'text-xs' : 'text-sm'}`}>{name}</p>
        {location && <p className="text-[11px] text-white/80">📍 {location}</p>}
        {tags && (
          <div className="mt-1 flex flex-wrap gap-1">
            {tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-white/25 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
        {bio && <p className="mt-2 line-clamp-3 text-[11px] leading-snug text-white/90">{bio}</p>}
      </div>
    </div>
  )
}

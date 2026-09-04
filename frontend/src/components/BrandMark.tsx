import { useId } from 'react'

interface HeartArrowGlyphProps {
  gradientId: string
  light: boolean
}

// El corazón con la flecha reemplaza la "o" de "Love" (como en el logo real de la marca) en
// vez de ir como ícono aparte — por eso usa unidades `em`: escala junto con el texto que lo
// rodea sin importar el tamaño de fuente que le pase cada pantalla.
function HeartArrowGlyph({ gradientId, light }: HeartArrowGlyphProps) {
  const shaftColor = light ? '#ffffff' : '#1f2937'
  const featherColor = light ? '#fecdd3' : '#fda4af'

  return (
    <svg viewBox="0 0 20 20" className="mx-[0.03em] inline-block h-[0.78em] w-[0.78em] translate-y-[0.05em]" aria-hidden="true">
      {!light && (
        <defs>
          <linearGradient id={gradientId} x1="3" y1="2" x2="14" y2="17" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#9f1239" />
            <stop offset="1" stopColor="#e11d48" />
          </linearGradient>
        </defs>
      )}
      <path
        d="M10 17C10 17 2 11.5 2 6.5C2 3.5 4.5 2 7 2C8.7 2 10 3.5 10 3.5C10 3.5 11.3 2 13 2C15.5 2 18 3.5 18 6.5C18 11.5 10 17 10 17Z"
        fill={light ? '#ffffff' : `url(#${gradientId})`}
      />
      {/* pluma, en la cola de la flecha */}
      <path
        d="M18 2L14 3M18 2L17 6"
        stroke={featherColor}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      {/* asta */}
      <path d="M2 18L18 2" stroke={shaftColor} strokeWidth="1.6" strokeLinecap="round" fill="none" />
      {/* punta, en la cabeza de la flecha */}
      <path
        d="M2 18L6 17M2 18L3 14"
        stroke={shaftColor}
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  )
}

interface BrandMarkProps {
  className?: string
  // Para fondos oscuros (ver Footer.tsx) — corazón y asta en blanco en vez del
  // degradado rosa/rojo, que ahí se ve apagado sobre el fondo vinotinto.
  variant?: 'default' | 'light'
}

export function BrandMark({ className = '', variant = 'default' }: BrandMarkProps) {
  const gradientId = useId()

  return (
    <span
      aria-label="Latin-love.com"
      // dir="ltr" fijo: bajo un documento RTL, el flex de los tres trozos de
      // abajo (texto/glifo/texto) invierte su orden visual como cualquier
      // otro `inline-flex` — un wordmark de marca no debe reordenarse nunca,
      // sin importar el idioma activo.
      dir="ltr"
      // whitespace-nowrap: el logo se partía en dos líneas en pantallas
      // estrechas ("l" caía sola debajo) y se solapaba con los botones de la
      // cabecera. Los tres trozos —texto, glifo, texto— son items flex
      // independientes y podían repartirse entre líneas; una marca nunca debe
      // romperse, así que se fuerza a una sola línea.
      className={`inline-flex items-baseline whitespace-nowrap font-brand text-lg font-extrabold tracking-tight ${
        variant === 'light' ? 'text-white' : 'text-gray-900'
      } ${className}`}
    >
      <span aria-hidden="true" className="inline-flex flex-nowrap items-baseline">
        Latin-l
        <HeartArrowGlyph gradientId={gradientId} light={variant === 'light'} />
        ve.com
      </span>
    </span>
  )
}

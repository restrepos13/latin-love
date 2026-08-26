// El corazón con la flecha reemplaza la "o" de "Love" (como en el logo real de la marca) en
// vez de ir como ícono aparte — por eso usa unidades `em`: escala junto con el texto que lo
// rodea sin importar el tamaño de fuente que le pase cada pantalla.
function HeartArrowGlyph() {
  return (
    <svg viewBox="0 0 20 20" className="mx-[0.03em] inline-block h-[0.78em] w-[0.78em] translate-y-[0.05em]" aria-hidden="true">
      <path
        d="M10 17C10 17 2 11.5 2 6.5C2 3.5 4.5 2 7 2C8.7 2 10 3.5 10 3.5C10 3.5 11.3 2 13 2C15.5 2 18 3.5 18 6.5C18 11.5 10 17 10 17Z"
        className="fill-brand-600"
      />
      <path
        d="M2 18L18 2M18 2L14 3M18 2L17 6M2 18L6 17M2 18L3 14"
        stroke="#1f2937"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  )
}

export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <span
      aria-label="Latin-love.com"
      className={`inline-flex items-baseline font-brand text-lg font-extrabold tracking-tight text-gray-900 ${className}`}
    >
      <span aria-hidden="true" className="inline-flex items-baseline">
        Latin-l
        <HeartArrowGlyph />
        ve.com
      </span>
    </span>
  )
}

export function ChevronLeftIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M12 4l-6 6 6 6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function ChevronRightIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M8 4l6 6-6 6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

// Aproximación simple del ícono de Cupido de la marca (corazón + flecha) — dibujar un
// querubín detallado a mano en SVG no es confiable, esto es reconocible y mantenible.
export function CupidArrowIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M10 16.5C10 16.5 2.5 11.5 2.5 6.8C2.5 4.2 4.5 2.5 6.8 2.5C8.6 2.5 10 4 10 4C10 4 11.4 2.5 13.2 2.5C15.5 2.5 17.5 4.2 17.5 6.8C17.5 11.5 10 16.5 10 16.5Z"
        fill="currentColor"
      />
      <path d="M1.5 18.5L16 4" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
      <path
        d="M16 4L12.5 4.5M16 4L15.5 7.5"
        stroke="white"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M1.5 18.5L4 17.8M1.5 18.5L2.2 16"
        stroke="white"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

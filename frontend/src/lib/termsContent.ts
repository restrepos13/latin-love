// Borrador de Términos y Condiciones — contenido razonable para lanzar el
// mecanismo de aceptación, pero es un borrador. Antes de producción real
// necesita revisión de un abogado (jurisdicción, manejo de datos personales,
// límites de responsabilidad reales, etc.). No se referencia esto dentro del
// modal a propósito: la comunicación de "esto es un borrador" es hacia el
// equipo, no hacia el usuario final, que debe ver un documento normal.

export interface TermsSection {
  heading: string
  body: string
}

export const TERMS_LAST_UPDATED = '26 de agosto de 2026'

export const TERMS_SECTIONS: TermsSection[] = [
  {
    heading: '1. Aceptación de los términos',
    body: 'Al crear una cuenta en Latin-love.com aceptas estos Términos y Condiciones en su totalidad. Si no estás de acuerdo con alguna parte, no debes usar la aplicación.',
  },
  {
    heading: '2. Elegibilidad',
    body: 'Debes tener al menos 18 años para usar Latin-love.com. Al registrarte, confirmas que cumples con este requisito y que la información que nos das es verdadera.',
  },
  {
    heading: '3. Tu cuenta',
    body: 'Eres responsable de mantener la confidencialidad de tu contraseña y de toda la actividad que ocurra en tu cuenta. Cada persona puede tener solo una cuenta. Nos reservamos el derecho de pedir verificación adicional si sospechamos que una cuenta no representa a una persona real.',
  },
  {
    heading: '4. Normas de conducta',
    body: 'Al usar Latin-love.com te comprometes a tratar a otros usuarios con respeto. No está permitido: acosar, amenazar o intimidar a otras personas; enviar contenido sexual no solicitado; suplantar la identidad de alguien más; usar la app con fines comerciales no autorizados o para estafar, pedir dinero o información financiera a otros usuarios; ni publicar contenido ilegal, discriminatorio o que incite al odio.',
  },
  {
    heading: '5. Contenido que compartes',
    body: 'Mantienes todos los derechos sobre las fotos, tu biografía y cualquier otro contenido que subas. Al publicarlo en Latin-love.com nos das permiso para mostrarlo dentro de la aplicación a otros usuarios, únicamente con ese fin. Eres responsable de que el contenido que subas te pertenezca y no infrinja los derechos de nadie más.',
  },
  {
    heading: '6. Tu seguridad',
    body: 'Latin-love.com verifica tu correo electrónico, pero no realiza una verificación de identidad completa de los usuarios. Usa el sentido común: conoce gente nueva en lugares públicos, no compartas información financiera con alguien que acabas de conocer, y repórtanos cualquier comportamiento sospechoso.',
  },
  {
    heading: '7. Reportes y suspensión de cuentas',
    body: 'Puedes reportar a cualquier usuario que incumpla estas normas. Nos reservamos el derecho de suspender o eliminar cuentas que violen estos Términos, sin previo aviso en casos graves.',
  },
  {
    heading: '8. Privacidad',
    body: 'El manejo de tu información personal se rige por nuestra Política de Privacidad. Usamos tus datos para operar la aplicación, mostrarte perfiles compatibles y mejorar la experiencia — nunca los vendemos a terceros.',
  },
  {
    heading: '9. Cambios a estos términos',
    body: 'Podemos actualizar estos Términos ocasionalmente. Si hacemos cambios importantes, te lo haremos saber dentro de la aplicación.',
  },
  {
    heading: '10. Contacto',
    body: 'Si tienes preguntas sobre estos Términos, puedes escribirnos a través de los canales de soporte dentro de la aplicación.',
  },
]
